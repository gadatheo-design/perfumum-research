/**
 * Géocodage : d'un nom de lieu à ses coordonnées.
 *
 * Le relais cartographique de Manus (Google Geocoding) est remplacé par
 * Nominatim, le service de recherche d'OpenStreetMap. Sa politique d'usage
 * (https://operations.osmfoundation.org/policies/nominatim/) est appliquée
 * ici, pas chez les appelants :
 *
 *   - une requête par seconde au plus : toutes les requêtes du serveur
 *     passent par une seule file, espacées de 1,1 s ;
 *   - un en-tête User-Agent qui identifie l'application : OUTBOUND_USER_AGENT
 *     (server/_core/env.ts) ;
 *   - pas de géocodage en masse : les appelants traitent GEOCODE_BATCH_LIMIT
 *     lieux au plus par requête web (voir geographicOrigins.geocodeBatch) ;
 *   - ne pas redemander ce qu'on sait déjà : une réponse est gardée en
 *     mémoire le temps de vie du serveur. Rien n'est ajouté en base : le
 *     résultat utile (latitude, longitude) est écrit par l'appelant dans la
 *     ligne géocodée.
 *
 * Réglages :
 *   GEOCODING_PROVIDER  "nominatim" (défaut) ou "disabled"
 *   NOMINATIM_URL       autre serveur Nominatim (auto-hébergé, par exemple) ;
 *                       défaut https://nominatim.openstreetmap.org
 *
 * Données © OpenStreetMap contributors, licence ODbL : l'écran qui affiche un
 * résultat doit le mentionner.
 */
import { TRPCError } from "@trpc/server";
import { OUTBOUND_USER_AGENT } from "./env";
import { outboundSignal } from "./outbound";

export type GeocodingProviderName = "nominatim" | "disabled";

export const DEFAULT_NOMINATIM_URL = "https://nominatim.openstreetmap.org";

/** Lieux traités au plus par requête web. */
export const GEOCODE_BATCH_LIMIT = 20;

/** Écart minimal entre deux requêtes : 1 s exigée, 100 ms de marge. */
export const NOMINATIM_MIN_INTERVAL_MS = 1100;

export const GEOCODING_DISABLED_MESSAGE = "Géocodage désactivé sur cette installation";

export const GEOCODING_ATTRIBUTION = "Géocodage : Nominatim. Données © OpenStreetMap contributors (ODbL).";

export function getGeocodingProvider(): GeocodingProviderName {
  const raw = (process.env.GEOCODING_PROVIDER ?? "nominatim").trim().toLowerCase();
  return raw === "disabled" ? "disabled" : "nominatim";
}

export function getNominatimBaseUrl(): string {
  const raw = (process.env.NOMINATIM_URL ?? "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s]+$/.test(raw) ? raw : DEFAULT_NOMINATIM_URL;
}

/** Erreur tRPC typée si le géocodage est désactivé : jamais une erreur 500. */
export function assertGeocodingAvailable(): void {
  if (getGeocodingProvider() === "disabled") {
    throw new TRPCError({ code: "PRECONDITION_FAILED", message: GEOCODING_DISABLED_MESSAGE });
  }
}

export type GeocodeResult = {
  latitude: number;
  longitude: number;
  displayName: string;
};

/** Le service a répondu autre chose qu'un résultat : quota, panne, réseau. */
export class GeocodingUnavailableError extends Error {
  constructor(
    message: string,
    readonly status?: number
  ) {
    super(message);
    this.name = "GeocodingUnavailableError";
  }
}

// ── File unique : une requête à la fois, espacées ──────────────────────────

/** Remplaçables par les tests ; en service, l'horloge et l'attente réelles. */
export const geocodingClock = {
  now: () => Date.now(),
  sleep: (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)),
};

let queue: Promise<unknown> = Promise.resolve();
let lastRequestEndedAt = 0;

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const wait = lastRequestEndedAt + NOMINATIM_MIN_INTERVAL_MS - geocodingClock.now();
    if (lastRequestEndedAt > 0 && wait > 0) await geocodingClock.sleep(wait);
    try {
      return await task();
    } finally {
      lastRequestEndedAt = geocodingClock.now();
    }
  });
  // La file continue même si une requête échoue.
  queue = run.catch(() => undefined);
  return run;
}

// ── Mémoire des réponses ───────────────────────────────────────────────────

const CACHE_MAX_ENTRIES = 500;
const cache = new Map<string, GeocodeResult | null>();

function cacheKey(query: string): string {
  return query.trim().toLowerCase().replace(/\s+/g, " ");
}

function remember(key: string, value: GeocodeResult | null): void {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  cache.set(key, value);
}

/** Pour les tests : vide la mémoire et remet la file à zéro. */
export function resetGeocodingForTests(): void {
  cache.clear();
  queue = Promise.resolve();
  lastRequestEndedAt = 0;
}

type NominatimPlace = { lat?: string; lon?: string; display_name?: string };

async function requestNominatim(query: string): Promise<GeocodeResult | null> {
  const url = new URL(`${getNominatimBaseUrl()}/search`);
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  url.searchParams.set("accept-language", "fr");

  let response: Response;
  try {
    response = await fetch(url, {
      headers: { "User-Agent": OUTBOUND_USER_AGENT, Accept: "application/json" },
      signal: outboundSignal(),
    });
  } catch (error) {
    throw new GeocodingUnavailableError(
      `Service de géocodage injoignable (${error instanceof Error ? error.message : "erreur réseau"})`
    );
  }
  if (!response.ok) {
    throw new GeocodingUnavailableError(
      response.status === 429 || response.status === 403
        ? "Le service de géocodage refuse la requête (quota dépassé ou accès bloqué)"
        : `Le service de géocodage a répondu ${response.status}`,
      response.status
    );
  }

  const places = (await response.json()) as NominatimPlace[];
  const place = Array.isArray(places) ? places[0] : undefined;
  if (!place) return null;
  const latitude = Number(place.lat);
  const longitude = Number(place.lon);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  return { latitude, longitude, displayName: place.display_name ?? "" };
}

/**
 * Cherche un lieu. Renvoie null si le service ne connaît pas ce lieu, et
 * lève GeocodingUnavailableError s'il ne répond pas ou refuse la requête.
 */
export async function geocodePlace(query: string): Promise<GeocodeResult | null> {
  const key = cacheKey(query);
  if (!key) return null;
  if (cache.has(key)) return cache.get(key) ?? null;

  return enqueue(async () => {
    // Une requête identique a pu aboutir pendant l'attente dans la file.
    if (cache.has(key)) return cache.get(key) ?? null;
    const result = await requestNominatim(query.trim());
    remember(key, result);
    return result;
  });
}

/** Adresse cherchée pour une origine géographique : région et pays, sinon son nom. */
export function searchAddressFor(origin: {
  name?: string | null;
  region?: string | null;
  country?: string | null;
}): string {
  return [origin.region, origin.country].filter(Boolean).join(", ") || origin.name || "";
}
