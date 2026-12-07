/**
 * Colonnes DECIMAL de la base.
 *
 * Le pilote MySQL rend une colonne DECIMAL (et un SUM() ou un AVG() dessus)
 * en texte, pour ne perdre aucune décimale : « 12.50 », pas 12.5. Appeler
 * `.toFixed()` sur ce texte lève un TypeError et la page plante.
 *
 * Une valeur absente reste absente : `null`, jamais 0. C'est à la page de
 * dire « non renseigné ».
 */

/** Nombre lu dans une valeur de la base, ou `null` si elle est absente ou illisible. */
export function decimalToNumber(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/** `toFixed` qui accepte ce que rend la base ; `absent` pour une valeur non renseignée. */
export function formatDecimal(value: unknown, digits: number, absent = "—"): string {
  const parsed = decimalToNumber(value);
  return parsed === null ? absent : parsed.toFixed(digits);
}
