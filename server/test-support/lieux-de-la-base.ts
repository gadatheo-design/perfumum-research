/**
 * Lieux présents dans la vraie base et que les cartes ne savaient pas placer.
 *
 * Relevé du 03.12.2026 sur la copie de la base du 14.11 (mêmes données que
 * TiDB), par le responsable du projet : ce fichier ne contient que des noms
 * de pays et de lieux, aucune donnée de la base.
 *
 * server/lieux-des-cartes.test.ts vérifie que chacune de ces valeurs trouve
 * sa position. Quand une nouvelle valeur apparaît dans la base (requête 4 de
 * docs/RAPPORT-LOT-A.md), elle s'ajoute ici, puis dans
 * client/src/lib/placeCoordinates.ts.
 */

/** plant_varieties.country_of_origin — CarteVarietes : 35 variétés sur 96 sans marqueur. */
export const VARIETY_COUNTRIES_IN_DATABASE = [
  "Angola",
  "Bulgarie",
  "Colombia",
  "Dominican Republic",
  "France",
  "Italie",
  "Jamaica",
  "Lebanon",
  "Macédoine du Nord",
  "Mexico",
  "Pays-Bas",
  "South Africa",
  "Thailand",
  "États-Unis",
] as const;

/** Variantes d'un pays que la carte connaissait déjà : même position attendue. */
export const VARIETY_COUNTRY_VARIANTS: ReadonlyArray<readonly [variant: string, known: string]> = [
  ["Colombia", "Colombie"],
  ["Mexico", "Mexique"],
  ["Jamaica", "Jamaïque"],
  ["South Africa", "Afrique du Sud"],
  ["Thailand", "Thaïlande"],
  ["Macédoine du Nord", "Macédoine"],
  ["États-Unis", "USA"],
];

/** extended_suppliers.country — SourcingHub. */
export const SUPPLIER_COUNTRIES_IN_DATABASE = ["Chypre", "Israël", "Népal"] as const;

/** ghost_varieties.last_documented_location — GhostVarietiesExplorer. */
export const GHOST_LOCATIONS_IN_DATABASE = ["Vallée de la Bekaa, Liban", "Virginie, États-Unis"] as const;

/**
 * geographic_zones.coordinates — PatrimoineMenace. Deux formes coexistent :
 * 8 zones sur 15 sont une liste de { lat, lng } ; 7 sont un objet
 * { type: "Polygon", coordinates: [[[a, b], …]] } dont les paires sont dans
 * l'ordre [latitude, longitude] — l'inverse de la norme GeoJSON. Les débuts
 * ci-dessous sont ceux de la base ; la suite du contour est fictive.
 */
export const ZONE_AS_POINT_LIST = [
  { lat: 43, lng: 5 },
  { lat: 44, lng: 5 },
  { lat: 44, lng: 7 },
  { lat: 43, lng: 7 },
];

export const ZONE_AS_POLYGON_OBJECTS = [
  {
    name: "Méditerranée occidentale",
    firstPoint: { lat: 36, lng: -6 },
    coordinates: { type: "Polygon", coordinates: [[[36, -6], [44, -6], [44, 10], [36, 10], [36, -6]]] },
  },
  {
    name: "Sumatra",
    firstPoint: { lat: 1, lng: 98 },
    coordinates: { type: "Polygon", coordinates: [[[1, 98], [5, 98], [5, 104], [-5, 104], [1, 98]]] },
  },
] as const;
