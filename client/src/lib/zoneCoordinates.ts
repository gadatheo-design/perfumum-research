/**
 * Contour d'une zone géographique (`geographic_zones.coordinates`).
 *
 * La colonne contient deux formes, toutes deux lues ici :
 *
 *   1. une liste de points :  [{ "lat": 43, "lng": 5 }, …]
 *   2. un objet « Polygon » : { "type": "Polygon",
 *                               "coordinates": [[[36, -6], [44, -6], …]] }
 *
 * ATTENTION — dans la seconde forme, les paires de la base sont dans l'ordre
 * [latitude, longitude]. C'est l'inverse de la norme GeoJSON, dont elles
 * empruntent pourtant l'enveloppe : « Méditerranée occidentale » commence par
 * [36, -6], « Sumatra » par [1, 98]. Elles sont lues telles qu'elles sont
 * écrites. Ne pas « corriger » l'ordre ici : les polygones partiraient au
 * mauvais endroit. La normalisation des données viendra par un script
 * deploy/ avec archive ; ce fichier changera en même temps.
 *
 * Aucune dépendance à Leaflet : le résultat est une liste de contours, chacun
 * une liste de [latitude, longitude], que L.polygon() accepte tel quel
 * (le premier contour est le bord, les suivants des trous).
 */

export type ZoneRing = [lat: number, lng: number][];

function toPoint(lat: unknown, lng: unknown): [number, number] | null {
  if (lat === null || lat === undefined || lat === "" || lng === null || lng === undefined || lng === "") return null;
  const latitude = Number(lat);
  const longitude = Number(lng);
  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) return null;
  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) return null;
  return [latitude, longitude];
}

/** Un contour se dessine à partir de trois points. */
function keepRing(points: ([number, number] | null)[]): ZoneRing[] {
  const ring = points.filter((point): point is [number, number] => point !== null);
  return ring.length >= 3 ? [ring] : [];
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * Les contours à dessiner pour une zone. Liste vide si la valeur est absente
 * ou illisible : la zone n'est alors pas dessinée, plutôt que mal dessinée.
 */
export function zoneRings(coordinates: unknown): ZoneRing[] {
  let value = coordinates;
  // La colonne JSON arrive parfois en texte, selon le pilote.
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      return [];
    }
  }

  // Forme 1 : liste de { lat, lng }.
  if (Array.isArray(value)) {
    return keepRing(value.map(point => (isObject(point) ? toPoint(point.lat, point.lng) : null)));
  }

  // Forme 2 : objet Polygon, paires [latitude, longitude].
  if (isObject(value) && value.type === "Polygon" && Array.isArray(value.coordinates)) {
    return value.coordinates.flatMap(ring =>
      Array.isArray(ring) ? keepRing(ring.map(pair => (Array.isArray(pair) ? toPoint(pair[0], pair[1]) : null))) : []
    );
  }

  return [];
}
