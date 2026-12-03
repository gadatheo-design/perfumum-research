/**
 * État des services dont dépendent certaines fonctions du site.
 *
 * Une seule source pour trois usages : la page d'administration « État des
 * services », les bandeaux des pages dont une fonction est désactivée, et
 * les gardes des procédures (assertStorageAvailable ici, assertLlmAvailable
 * et assertGeocodingAvailable à côté).
 *
 * Rien de secret ici : des noms de fournisseurs et des états, jamais une
 * clé, une adresse de base ou un chemin de disque. La procédure qui renvoie
 * cette liste (system.services) est publique pour que toute page puisse
 * griser un bouton.
 */
import { TRPCError } from "@trpc/server";
import { getStorageProvider } from "../storage";
import { getLlmAvailability } from "./aiAvailability";
import { ENV } from "./env";
import { getGeocodingProvider, getNominatimBaseUrl } from "./geocoding";
import { getNotificationProvider } from "./notification";
import { PLATFORM } from "./platform";

export type ServiceKey = "llm" | "imageGeneration" | "notifications" | "storage" | "maps" | "geocoding";

/**
 * active       : la fonction marche ;
 * disabled     : désactivée par choix (variable à « disabled », ou fonction
 *                absente du code) ;
 * unconfigured : un fournisseur est choisi mais ses réglages manquent.
 */
export type ServiceState = "active" | "disabled" | "unconfigured";

export type ServiceStatus = {
  key: ServiceKey;
  label: string;
  provider: string;
  state: ServiceState;
  /** Phrase destinée à la personne qui administre le site. */
  detail: string;
  /** Variable d'environnement qui choisit le fournisseur, s'il y en a une. */
  variable: string | null;
};

export const STORAGE_DISABLED_MESSAGE = "Envoi de fichiers désactivé sur cette installation";
export const STORAGE_UNCONFIGURED_MESSAGE = "Envoi de fichiers non configuré sur cette installation";

function hasManusRelay(): boolean {
  return Boolean(ENV.forgeApiUrl.trim() && ENV.forgeApiKey.trim());
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

function llmStatus(): ServiceStatus {
  const availability = getLlmAvailability();
  const base = { key: "llm" as const, label: "Modèle de langage (IA)", provider: availability.provider, variable: "LLM_PROVIDER" };
  if (availability.available) {
    return { ...base, state: "active", detail: `Modèle : ${availability.model}.` };
  }
  return availability.reason === "disabled"
    ? {
        ...base,
        state: "disabled",
        detail:
          "Classification, enrichissement et liaison automatiques sont désactivés : les boutons sont grisés et les procédures répondent PRECONDITION_FAILED.",
      }
    : { ...base, state: "unconfigured", detail: "Un fournisseur est choisi, mais sa clé n'est pas définie." };
}

function imageGenerationStatus(): ServiceStatus {
  return {
    key: "imageGeneration",
    label: "Génération d'images (IA)",
    provider: "aucun",
    state: "disabled",
    detail:
      "Aucune fonction de génération d'images dans le code : le module qui appelait le service de Manus a été retiré, sans appelant. Les images de variétés sont des fichiers envoyés (voir « Stockage des fichiers »).",
    variable: null,
  };
}

function notificationsStatus(): ServiceStatus {
  const provider = getNotificationProvider();
  const base = { key: "notifications" as const, label: "Notifications", provider, variable: "NOTIFICATION_PROVIDER" };
  if (provider === "disabled") {
    return { ...base, state: "disabled", detail: "Les notifications ne sont pas envoyées : elles sont écrites dans le journal du serveur." };
  }
  return hasManusRelay()
    ? { ...base, state: "active", detail: "Envoyées par le service de Manus." }
    : { ...base, state: "unconfigured", detail: "Le service de Manus est choisi, mais son adresse ou sa clé manque." };
}

function storageStatus(): ServiceStatus {
  const provider = getStorageProvider();
  const base = { key: "storage" as const, label: "Stockage des fichiers", provider, variable: "STORAGE_PROVIDER" };
  switch (provider) {
    case "disabled":
      return {
        ...base,
        state: "disabled",
        detail:
          "Aucun fichier ne peut être envoyé, et les fichiers enregistrés ne sont pas servis sous /files/. Pour l'activer : STORAGE_PROVIDER=local ou s3.",
      };
    case "local":
      return { ...base, state: "active", detail: "Fichiers écrits sur le disque du serveur (STORAGE_LOCAL_DIR) et servis sous /files/." };
    case "s3":
      return process.env.S3_BUCKET
        ? { ...base, state: "active", detail: "Fichiers écrits dans un stockage S3 ou compatible et servis sous /files/." }
        : { ...base, state: "unconfigured", detail: "S3 est choisi, mais S3_BUCKET n'est pas défini." };
    default:
      return hasManusRelay()
        ? { ...base, state: "active", detail: "Fichiers envoyés au stockage de Manus." }
        : { ...base, state: "unconfigured", detail: "Le stockage de Manus est choisi, mais son adresse ou sa clé manque." };
  }
}

function mapsStatus(): ServiceStatus {
  return {
    key: "maps",
    label: "Cartes",
    provider: "leaflet",
    state: "active",
    detail:
      "Cartes Leaflet. Le fond de carte est choisi à la construction du site (VITE_MAP_TILES_URL, VITE_MAP_ATTRIBUTION) ; par défaut, les tuiles d'OpenStreetMap.",
    variable: "VITE_MAP_TILES_URL",
  };
}

function geocodingStatus(): ServiceStatus {
  const provider = getGeocodingProvider();
  const base = { key: "geocoding" as const, label: "Géocodage", provider, variable: "GEOCODING_PROVIDER" };
  return provider === "disabled"
    ? { ...base, state: "disabled", detail: "La recherche de coordonnées est désactivée." }
    : {
        ...base,
        state: "active",
        detail: `Nominatim (${hostOf(getNominatimBaseUrl())}) : une requête par seconde, 20 lieux au plus par appel.`,
      };
}

export function getServicesStatus(): { platform: string; services: ServiceStatus[] } {
  return {
    platform: PLATFORM,
    services: [
      llmStatus(),
      imageGenerationStatus(),
      notificationsStatus(),
      storageStatus(),
      mapsStatus(),
      geocodingStatus(),
    ],
  };
}

/** À appeler en première ligne d'une procédure qui enregistre un fichier. */
export function assertStorageAvailable(): void {
  const status = storageStatus();
  if (status.state === "active") return;
  throw new TRPCError({
    code: "PRECONDITION_FAILED",
    message: status.state === "disabled" ? STORAGE_DISABLED_MESSAGE : STORAGE_UNCONFIGURED_MESSAGE,
  });
}
