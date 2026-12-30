/**
 * Lot N3d, C9 : une valeur vidée (n3-defauts.mjs) se dit « non renseigné » ; une page ne la
 * remplace jamais par l'ancien défaut (15 / 45 / 120 min, 50 sur le radar, « NE »).
 */
export const NON_RENSEIGNE = "Non renseigné";
const DUREE_ABSENTE = "durée non renseignée";

type Recette = { dureeTeteMin?: number | null; dureeCoeurMin?: number | null; dureeFondMin?: number | null };
export type DureesDesNotes = { tete: number | null; coeur: number | null; fond: number | null };

const nombre = (v: unknown): number | null => (v === null || v === undefined || v === "" || !Number.isFinite(Number(v)) ? null : Number(v));

/** Les durées des notes d'une recette, ou null si aucune n'est renseignée. */
export function dureesDesNotes(recette: Recette): DureesDesNotes | null {
  const d = { tete: nombre(recette.dureeTeteMin), coeur: nombre(recette.dureeCoeurMin), fond: nombre(recette.dureeFondMin) };
  return d.tete === null && d.coeur === null && d.fond === null ? null : d;
}

/**
 * Les plages affichées sous chaque note : tête de 0 à sa durée, cœur à la suite, fond ensuite.
 * Une plage qui dépend d'une durée absente est dite « durée non renseignée ».
 */
export function plagesDesNotes(d: DureesDesNotes | null): { tete: string; coeur: string; fond: string } {
  const tete = d?.tete ?? null;
  const coeur = d?.coeur ?? null;
  return {
    tete: tete === null ? DUREE_ABSENTE : `0–${tete} min`,
    coeur: tete === null || coeur === null ? DUREE_ABSENTE : `${tete}–${tete + coeur} min`,
    fond: tete === null || coeur === null || d?.fond === null || d?.fond === undefined ? DUREE_ABSENTE : `${tete + coeur} min et plus`,
  };
}

/**
 * Lot D2a : volatilité et intensité des molécules. Aucune n'a de source, et celles qui restent mêlent
 * deux échelles (0–10 et 0–100) : le nombre s'affiche tel qu'il est enregistré, sans unité ni jauge.
 */
export const SANS_SOURCE = "sans source";
export const valeurOuNull = nombre;

export function valeurSansSource(v: unknown): string {
  const n = nombre(v);
  return n === null ? NON_RENSEIGNE : `${n} (${SANS_SOURCE})`;
}

/** Une masse molaire vidée, ou jamais renseignée : jamais 0. */
export function masseMolaire(v: unknown): string {
  const n = nombre(v);
  return n === null || n <= 0 ? NON_RENSEIGNE : `${n} g/mol`;
}
