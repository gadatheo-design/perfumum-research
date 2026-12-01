/**
 * Lecture d'une colonne dont le contenu est du JSON.
 *
 * Selon le type de la colonne, mysql2 ne rend pas la même chose :
 *   - colonne JSON : la valeur est DÉJÀ décodée (objet, tableau, nombre…) ;
 *   - colonne TEXT ou VARCHAR : une chaîne, à décoder.
 * Appliquer `JSON.parse` sans regarder plantait dans le premier cas
 * (« Unexpected end of JSON input » sur un tableau vide, « [object Object] is
 * not valid JSON » sur un objet), et une chaîne mal formée faisait tomber
 * toute la réponse. Ces deux fonctions acceptent les deux formes ; une valeur
 * absente ou illisible donne la valeur de repli, jamais une exception.
 *
 * À réserver à la LECTURE pour affichage. Là où une valeur illisible doit
 * arrêter l'opération (restauration d'un état, réponse d'un modèle), garder
 * un `JSON.parse` explicite.
 */

export function readJsonColumn<T = unknown>(value: unknown, fallback: T | null = null): T | null {
  if (value === null || value === undefined) return fallback;
  if (typeof value !== "string") return value as T;
  if (value.trim() === "") return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Comme readJsonColumn, pour une colonne censée contenir une liste. */
export function readJsonList<T = unknown>(value: unknown): T[] {
  const parsed = readJsonColumn<unknown>(value);
  return Array.isArray(parsed) ? (parsed as T[]) : [];
}
