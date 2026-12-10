/**
 * Catalogue des recettes (lot P) : les filtres et les tris de la page
 * Recettes, appliqués par le serveur.
 *
 * Avant le lot P, la page recevait toutes les recettes (avec leur radar) et
 * les filtrait dans le navigateur. Les conditions sont reprises telles
 * quelles ; seul l'endroit où elles tournent a changé.
 */
import { comparerNaturel } from "./ordreNaturel";
import { getGammeFromCategory, type Gamme } from "./gammes";

export const TRIS_RECETTES = ["recent", "name-asc", "name-desc", "intensity-asc", "intensity-desc"] as const;
export type TriRecettes = (typeof TRIS_RECETTES)[number];

/** Ce que les filtres et les tris lisent d'une recette. */
export interface RecetteCatalogueRow {
  id: number;
  name: string | null;
  category: string | null;
  formula?: string | null;
  intensity?: number | null;
}

export interface RecetteCatalogueFilters {
  /** Cherché dans le nom, sans casse. */
  search?: string;
  gamme?: Gamme;
  /** Catégorie exacte (la page l'appelle « famille »). */
  family?: string;
  /**
   * Code de prototype (C1 à C4), cherché dans la formule. Pas « prototype » :
   * le serveur refuse cette clé dans une requête (garde contre la pollution de prototype).
   */
  prototypeCode?: string;
}

/** Vrai si la recette passe les filtres. Comme avant, une recette sans nom ne passe jamais. */
export function matchesRecette(recette: RecetteCatalogueRow, filters: RecetteCatalogueFilters): boolean {
  if (!recette.name?.toLowerCase().includes((filters.search ?? "").toLowerCase())) return false;
  if (filters.gamme && getGammeFromCategory(recette.category) !== filters.gamme) return false;
  if (filters.family && recette.category !== filters.family) return false;
  if (filters.prototypeCode && !recette.formula?.includes(filters.prototypeCode)) return false;
  return true;
}

/** Ordre de la page : les plus récentes d'abord par défaut, sinon par nom ou par intensité. */
export function compareRecettes(sort: TriRecettes): (a: RecetteCatalogueRow, b: RecetteCatalogueRow) => number {
  switch (sort) {
    case "name-asc":
      return (a, b) => comparerNaturel(a.name, b.name) || a.id - b.id;
    case "name-desc":
      return (a, b) => comparerNaturel(b.name, a.name) || b.id - a.id;
    case "intensity-asc":
      return (a, b) => (a.intensity || 0) - (b.intensity || 0);
    case "intensity-desc":
      return (a, b) => (b.intensity || 0) - (a.intensity || 0);
    case "recent":
    default:
      return (a, b) => b.id - a.id;
  }
}
