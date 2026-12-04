/**
 * Fond de carte : un seul endroit pour l'adresse des tuiles et l'attribution.
 *
 * Par défaut, les tuiles standard d'OpenStreetMap. Leur politique d'usage
 * (https://operations.osmfoundation.org/policies/tiles/) demande :
 *   - l'attribution « © OpenStreetMap contributors », visible sur la carte,
 *     avec un lien vers la page de licence ;
 *   - l'adresse https://tile.openstreetmap.org/{z}/{x}/{y}.png, sans
 *     sous-domaine ;
 *   - de laisser le navigateur envoyer son en-tête Referer et tenir compte
 *     du cache : ne rien y changer ;
 *   - aucun téléchargement en masse ni préchargement de zones.
 * Ce service est gratuit et sans garantie : l'adresse se change à la
 * construction pour passer à un autre fournisseur sans toucher au code.
 *
 *   VITE_MAP_TILES_URL    modèle d'adresse des tuiles ({z}, {x}, {y}, et
 *                         {s} ou {r} si le fournisseur les utilise)
 *   VITE_MAP_ATTRIBUTION  attribution affichée sur la carte (HTML)
 *
 * Ces variables sont lues par Vite au moment de la construction, pas au
 * démarrage du serveur.
 */

export const DEFAULT_MAP_TILES_URL = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";

export const DEFAULT_MAP_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> contributors';

/** Zoom maximal servi par les tuiles standard d'OpenStreetMap. */
export const MAP_TILES_MAX_ZOOM = 19;

export type MapTilesConfig = {
  url: string;
  attribution: string;
  maxZoom: number;
  /** Faux quand l'adresse vient de VITE_MAP_TILES_URL. */
  isDefault: boolean;
};

type TilesEnv = { VITE_MAP_TILES_URL?: string; VITE_MAP_ATTRIBUTION?: string };

/**
 * Une adresse de tuiles est acceptée si elle est en http(s) et porte les
 * trois repères {z}, {x} et {y}. Sinon on revient au défaut : une carte
 * grise serait pire qu'un réglage ignoré.
 */
export function isValidTilesUrl(value: string): boolean {
  return /^https?:\/\/[^\s]+$/.test(value) && ["{z}", "{x}", "{y}"].every(mark => value.includes(mark));
}

export function resolveMapTiles(env: TilesEnv): MapTilesConfig {
  const url = (env.VITE_MAP_TILES_URL ?? "").trim();
  const attribution = (env.VITE_MAP_ATTRIBUTION ?? "").trim();
  const custom = isValidTilesUrl(url);
  return {
    url: custom ? url : DEFAULT_MAP_TILES_URL,
    // Sans attribution fournie, on garde celle d'OpenStreetMap : la plupart
    // des fournisseurs de tuiles servent ses données et l'exigent aussi.
    attribution: attribution || DEFAULT_MAP_ATTRIBUTION,
    maxZoom: MAP_TILES_MAX_ZOOM,
    isDefault: !custom,
  };
}

export const MAP_TILES: MapTilesConfig = resolveMapTiles(
  ((import.meta as unknown as { env?: TilesEnv }).env ?? {}) as TilesEnv
);

/** Nom d'hôte du fond de carte, pour l'afficher (page d'état des services). */
export function mapTilesHost(config: MapTilesConfig = MAP_TILES): string {
  try {
    return new URL(config.url.replace(/\{[a-z]\}/g, "a")).hostname.replace(/^a\./, "");
  } catch {
    return config.url;
  }
}
