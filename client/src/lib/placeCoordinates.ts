/**
 * Position des lieux écrits en toutes lettres dans la base.
 *
 * Trois cartes placent leurs marqueurs d'après un nom de lieu, pas d'après
 * des coordonnées :
 *
 *   CarteVarietes           plant_varieties.country_of_origin
 *   SourcingHub             extended_suppliers.country
 *   GhostVarietiesExplorer  ghost_varieties.last_documented_location
 *
 * Chaque carte garde sa table (elles n'ont pas le même grain : pays, régions,
 * lieux-dits), mais toutes cherchent de la même façon : sans tenir compte de
 * la casse, des accents ni des espaces, et en passant par une table de
 * synonymes qui ramène les variantes d'un pays (« Colombia », « États-Unis »)
 * à la clé unique de la table (« Colombie », « USA »).
 *
 * Un lieu absent n'a pas de marqueur. Pour qu'il en ait un : ajouter sa
 * valeur à server/test-support/lieux-de-la-base.ts (le test échoue), puis
 * ici une entrée ou un synonyme. La position d'un pays est son centre : elle
 * est approximative, et la carte le dit.
 */

export type PlacePosition = { lat: number; lng: number };
export type CountryPosition = PlacePosition & { zoom: number };

/** Forme de comparaison : minuscules, sans accents, espaces réduits. */
function normalizePlace(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[\u2019']/g, "'")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Variantes d'écriture d'un pays → clé des tables ci-dessous. Les clés sont
 * comparées sous leur forme normalisée : « etats-unis » suffit pour
 * « États-Unis ».
 */
const COUNTRY_SYNONYMS: Record<string, string> = {
  // Relevées dans la base le 03.12.2026
  "Colombia": "Colombie",
  "Mexico": "Mexique",
  "Jamaica": "Jamaïque",
  "South Africa": "Afrique du Sud",
  "Thailand": "Thaïlande",
  "Macédoine du Nord": "Macédoine",
  "États-Unis": "USA",
  "Dominican Republic": "République dominicaine",
  "Lebanon": "Liban",
  // Autres écritures courantes des mêmes pays
  "North Macedonia": "Macédoine",
  "United States": "USA",
  "United States of America": "USA",
  "États-Unis d'Amérique": "USA",
  "Italy": "Italie",
  "Netherlands": "Pays-Bas",
  "Bulgaria": "Bulgarie",
  "Cyprus": "Chypre",
  "Israel": "Israël",
  "Nepal": "Népal",
};

type Lookup<T> = { exact: Map<string, T>; synonyms: Map<string, T> };

function buildLookup<T>(table: Record<string, T>): Lookup<T> {
  const exact = new Map<string, T>();
  for (const [name, position] of Object.entries(table)) exact.set(normalizePlace(name), position);
  const synonyms = new Map<string, T>();
  for (const [variant, key] of Object.entries(COUNTRY_SYNONYMS)) {
    const position = exact.get(normalizePlace(key));
    if (position) synonyms.set(normalizePlace(variant), position);
  }
  return { exact, synonyms };
}

function find<T>(lookup: Lookup<T>, name: string): T | null {
  const key = normalizePlace(name);
  if (!key) return null;
  return lookup.exact.get(key) ?? lookup.synonyms.get(key) ?? null;
}

// ── CarteVarietes : pays et régions d'origine des variétés ──────────────────

export const VARIETY_COUNTRY_COORDINATES: Record<string, CountryPosition> = {
  // Asie du Sud
  "Inde": { lat: 20.5937, lng: 78.9629, zoom: 5 },
  "Kerala, Inde": { lat: 10.8505, lng: 76.2711, zoom: 7 },
  "Himachal Pradesh, Inde": { lat: 31.1048, lng: 77.1734, zoom: 7 },
  "Manipur, Inde": { lat: 24.6637, lng: 93.9063, zoom: 8 },
  "Nagaland, Inde": { lat: 26.1584, lng: 94.5624, zoom: 8 },
  "Meghalaya, Inde": { lat: 25.4670, lng: 91.3662, zoom: 8 },
  
  // Asie du Sud-Est
  "Thaïlande": { lat: 15.8700, lng: 100.9925, zoom: 6 },
  "Nord Thaïlande": { lat: 18.7883, lng: 98.9853, zoom: 7 },
  "Cambodge": { lat: 12.5657, lng: 104.9910, zoom: 6 },
  "Laos": { lat: 19.8563, lng: 102.4955, zoom: 6 },
  "Vietnam": { lat: 14.0583, lng: 108.2772, zoom: 6 },
  
  // Asie Centrale / Moyen-Orient
  "Afghanistan": { lat: 33.9391, lng: 67.7100, zoom: 6 },
  "Hindu Kush, Afghanistan": { lat: 35.0, lng: 71.0, zoom: 7 },
  "Nord Afghanistan": { lat: 36.5, lng: 68.0, zoom: 7 },
  "Sud Afghanistan": { lat: 31.5, lng: 65.5, zoom: 7 },
  "Pakistan": { lat: 30.3753, lng: 69.3451, zoom: 6 },
  "Pakistan (KPK)": { lat: 34.9526, lng: 72.3311, zoom: 7 },
  "Vallée de Swat, Pakistan": { lat: 35.2227, lng: 72.3528, zoom: 8 },
  "Ouzbékistan": { lat: 41.3775, lng: 64.5853, zoom: 6 },
  "Tadjikistan": { lat: 38.8610, lng: 71.2761, zoom: 6 },
  "Turkménistan": { lat: 38.9697, lng: 59.5563, zoom: 6 },
  
  // Afrique
  "Afrique du Sud": { lat: -30.5595, lng: 22.9375, zoom: 5 },
  "Eswatini": { lat: -26.5225, lng: 31.4659, zoom: 8 },
  "Malawi": { lat: -13.2543, lng: 34.3015, zoom: 6 },
  "Tanzanie": { lat: -6.3690, lng: 34.8888, zoom: 6 },
  "Éthiopie": { lat: 9.1450, lng: 40.4897, zoom: 5 },
  "RD Congo": { lat: -4.0383, lng: 21.7587, zoom: 5 },
  "Nigeria": { lat: 9.0820, lng: 8.6753, zoom: 5 },
  "Sénégal": { lat: 14.4974, lng: -14.4524, zoom: 6 },
  
  // Amérique Centrale et du Sud
  "Mexique": { lat: 23.6345, lng: -102.5528, zoom: 5 },
  "Guerrero, Mexique": { lat: 17.4392, lng: -99.5451, zoom: 7 },
  "Oaxaca, Mexique": { lat: 17.0732, lng: -96.7266, zoom: 7 },
  "Michoacán, Mexique": { lat: 19.5665, lng: -101.7068, zoom: 7 },
  "Colombie": { lat: 4.5709, lng: -74.2973, zoom: 5 },
  "Panama": { lat: 8.5380, lng: -80.7821, zoom: 7 },
  "Jamaïque": { lat: 18.1096, lng: -77.2975, zoom: 8 },
  "Brésil": { lat: -14.2350, lng: -51.9253, zoom: 4 },
  "Pérou": { lat: -9.1900, lng: -75.0152, zoom: 5 },
  "Venezuela": { lat: 6.4238, lng: -66.5897, zoom: 5 },
  
  // Amérique du Nord
  "USA": { lat: 37.0902, lng: -95.7129, zoom: 4 },
  "Hawaï, USA": { lat: 19.8968, lng: -155.5828, zoom: 7 },
  "Maui, Hawaï, USA": { lat: 20.7984, lng: -156.3319, zoom: 9 },
  "Big Island, Hawaï, USA": { lat: 19.5429, lng: -155.6659, zoom: 8 },
  "Virginie, USA": { lat: 37.4316, lng: -78.6569, zoom: 6 },
  "Kentucky, USA": { lat: 37.8393, lng: -84.2700, zoom: 6 },
  "Louisiane, USA": { lat: 30.9843, lng: -91.9623, zoom: 6 },
  "Maryland, USA": { lat: 39.0458, lng: -76.6413, zoom: 7 },
  "Connecticut, USA": { lat: 41.6032, lng: -73.0877, zoom: 7 },
  
  // Méditerranée / Europe
  "Grèce": { lat: 39.0742, lng: 21.8243, zoom: 6 },
  "Grèce (Thrace)": { lat: 41.1172, lng: 25.4082, zoom: 8 },
  "Turquie": { lat: 38.9637, lng: 35.2433, zoom: 5 },
  "Syrie": { lat: 34.8021, lng: 38.9968, zoom: 6 },
  "Chypre": { lat: 35.1264, lng: 33.4299, zoom: 8 },
  "Macédoine": { lat: 41.5124, lng: 21.7453, zoom: 7 },
  
  // Caraïbes
  "Cuba": { lat: 21.5218, lng: -77.7812, zoom: 6 },
  "Syrie/Chypre": { lat: 35.5, lng: 35.0, zoom: 6 },
  "Grèce/Turquie": { lat: 39.5, lng: 27.0, zoom: 6 },
  "Venezuela/Virginie": { lat: 20.0, lng: -70.0, zoom: 4 },
  "Cuba/Connecticut": { lat: 25.0, lng: -75.0, zoom: 5 },

  // Ajoutés le 03.12.2026 : pays présents dans la base, absents de la table
  "Angola": { lat: -11.2027, lng: 17.8739, zoom: 5 },
  "Bulgarie": { lat: 42.7339, lng: 25.4858, zoom: 6 },
  "France": { lat: 46.2276, lng: 2.2137, zoom: 5 },
  "Italie": { lat: 41.8719, lng: 12.5674, zoom: 5 },
  "Liban": { lat: 33.8547, lng: 35.8623, zoom: 8 },
  "Pays-Bas": { lat: 52.1326, lng: 5.2913, zoom: 7 },
  "République dominicaine": { lat: 18.7357, lng: -70.1627, zoom: 7 },
};

const varietyLookup = buildLookup(VARIETY_COUNTRY_COORDINATES);

/**
 * Position d'une variété d'après son pays d'origine. Cherche la valeur
 * entière (« Kerala, Inde »), puis, pour « région, pays », chacune des deux
 * parties : une région inconnue retombe sur son pays.
 */
export function varietyCountryPosition(value: string | null | undefined): CountryPosition | null {
  if (!value) return null;
  const whole = find(varietyLookup, value);
  if (whole) return whole;
  const parts = value.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  return find(varietyLookup, parts[0]) ?? find(varietyLookup, parts[parts.length - 1]);
}

// ── SourcingHub : pays des fournisseurs ─────────────────────────────────────

export const SUPPLIER_COUNTRY_COORDINATES: Record<string, PlacePosition> = {
  "Suisse": { lat: 46.8182, lng: 8.2275 },
  "France": { lat: 46.2276, lng: 2.2137 },
  "Allemagne": { lat: 51.1657, lng: 10.4515 },
  "USA": { lat: 37.0902, lng: -95.7129 },
  "Belgique": { lat: 50.5039, lng: 4.4699 },
  "Royaume-Uni": { lat: 55.3781, lng: -3.4360 },
  "Pays-Bas": { lat: 52.1326, lng: 5.2913 },
  "Espagne": { lat: 40.4637, lng: -3.7492 },
  "Italie": { lat: 41.8719, lng: 12.5674 },
  "Inde": { lat: 20.5937, lng: 78.9629 },
  "Brésil": { lat: -14.2350, lng: -51.9253 },
  "Maroc": { lat: 31.7917, lng: -7.0926 },
  "Turquie": { lat: 38.9637, lng: 35.2433 },
  "Bulgarie": { lat: 42.7339, lng: 25.4858 },
  "Grèce": { lat: 39.0742, lng: 21.8243 },
  "Égypte": { lat: 26.8206, lng: 30.8025 },
  "Madagascar": { lat: -18.7669, lng: 46.8691 },
  "Indonésie": { lat: -0.7893, lng: 113.9213 },
  "Sri Lanka": { lat: 7.8731, lng: 80.7718 },
  "Chine": { lat: 35.8617, lng: 104.1954 },
  "Japon": { lat: 36.2048, lng: 138.2529 },
  "Canada": { lat: 56.1304, lng: -106.3468 },
  "Australie": { lat: -25.2744, lng: 133.7751 },
  "Afrique du Sud": { lat: -30.5595, lng: 22.9375 },
  // Ajoutés le 03.12.2026 : pays présents dans la base, absents de la table
  "Chypre": { lat: 35.1264, lng: 33.4299 },
  "Israël": { lat: 31.0461, lng: 34.8516 },
  "Népal": { lat: 28.3949, lng: 84.124 },
};

const supplierLookup = buildLookup(SUPPLIER_COUNTRY_COORDINATES);

/** Position d'un fournisseur d'après son pays. */
export function supplierCountryPosition(value: string | null | undefined): PlacePosition | null {
  return value ? find(supplierLookup, value) : null;
}

// ── GhostVarietiesExplorer : dernier lieu documenté ─────────────────────────

export const GHOST_LOCATION_COORDINATES: Record<string, PlacePosition> = {
  "Grasse, France": { lat: 43.6590, lng: 6.9230 },
  "Taif, Arabie Saoudite": { lat: 21.2703, lng: 40.4158 },
  "San Andrés Tuxtla, Mexique": { lat: 18.4491, lng: -95.2128 },
  "Hindu Kush, Afghanistan": { lat: 35.0000, lng: 71.0000 },
  "Plateau de Valensole, France": { lat: 43.8333, lng: 5.9833 },
  "Reggio de Calabre, Italie": { lat: 38.1157, lng: 15.6492 },
  "Garrigues provençales, France": { lat: 43.8000, lng: 4.3500 },
  "Dhofar, Oman": { lat: 17.0000, lng: 54.0000 },
  // Ajoutés le 03.12.2026 : lieux présents dans la base, absents de la table
  "Vallée de la Bekaa, Liban": { lat: 33.8463, lng: 35.902 },
  "Virginie, États-Unis": { lat: 37.4316, lng: -78.6569 },
};

const ghostLookup = buildLookup(GHOST_LOCATION_COORDINATES);

/**
 * Position d'une variété fantôme d'après son dernier lieu documenté. Le lieu
 * est cherché tel quel, puis avec son pays ramené à la clé de la table
 * (« Virginie, USA » pour « Virginie, États-Unis »). Pas de repli sur le pays
 * seul : ces lieux sont précis, un centre de pays les placerait à tort.
 */
export function ghostLocationPosition(value: string | null | undefined): PlacePosition | null {
  if (!value) return null;
  const whole = find(ghostLookup, value);
  if (whole) return whole;
  const parts = value.split(",").map(part => part.trim()).filter(Boolean);
  if (parts.length < 2) return null;
  const place = normalizePlace(parts.slice(0, -1).join(", "));
  const country = canonicalCountry(parts[parts.length - 1]);
  for (const [name, position] of Object.entries(GHOST_LOCATION_COORDINATES)) {
    const nameParts = name.split(",").map(part => part.trim());
    if (nameParts.length < 2) continue;
    if (normalizePlace(nameParts.slice(0, -1).join(", ")) === place && canonicalCountry(nameParts[nameParts.length - 1]) === country) {
      return position;
    }
  }
  return null;
}

/** Clé unique d'un pays, sous forme normalisée. */
function canonicalCountry(name: string): string {
  const key = normalizePlace(name);
  for (const [variant, canonical] of Object.entries(COUNTRY_SYNONYMS)) {
    if (normalizePlace(variant) === key) return normalizePlace(canonical);
  }
  return key;
}
