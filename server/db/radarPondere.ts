/**
 * Moyenne radar d'une recette, en SQL (lot N4, 20.12).
 *
 * Les proportions par défaut ont été vidées (deploy/nettoyage/n4-recettes.mjs) :
 * une proportion vide est une dose inconnue. Jusqu'ici, la moyenne comptait
 * `COALESCE(mr.proportion, 1)` : une dose vide pesait 1 à côté de doses de 30,
 * ce qui revenait à l'effacer. Désormais :
 *
 *   - toutes les doses de la recette connues (et de somme positive) : moyenne
 *     pondérée par les doses ;
 *   - une dose manque : moyenne simple (pondération égale), et la colonne
 *     `ponderationEgale` le dit, pour que la page l'affiche ;
 *   - aucune molécule : 50, comme avant.
 *
 * Même règle que `ponderer()` (shared/dosesRecette.ts), lue par les pages.
 * Rien n'est écrit. Les requêtes lisent `molecules_recettes mr` et
 * `molecules m`, groupées par recette.
 */

/** Vrai pour une recette dont une dose manque, ou dont les doses font 0. */
const DOSES_INCOMPLETES = `(SUM(mr.molecule_id IS NOT NULL AND mr.proportion IS NULL) > 0 OR COALESCE(SUM(mr.proportion), 0) <= 0)`;

export const AXES_RADAR = [
  ["radar_intensity", "avgIntensity"],
  ["radar_freshness", "avgFreshness"],
  ["radar_warmth", "avgWarmth"],
  ["radar_sweetness", "avgSweetness"],
  ["radar_spiciness", "avgSpiciness"],
  ["radar_earthiness", "avgEarthiness"],
] as const;

export function moyenneRadarSql(colonne: (typeof AXES_RADAR)[number][0], alias: string): string {
  return `COALESCE(
      IF(${DOSES_INCOMPLETES},
        AVG(m.${colonne}),
        SUM(m.${colonne} * mr.proportion) / NULLIF(SUM(IF(m.${colonne} IS NULL, 0, mr.proportion)), 0)),
      50
    ) AS ${alias}`;
}

/** Les six moyennes, séparées par des virgules, prêtes pour un SELECT. */
export const MOYENNES_RADAR_SQL = AXES_RADAR.map(([colonne, alias]) => moyenneRadarSql(colonne, alias)).join(",\n    ");

/** 1 si la recette a des molécules et qu'une dose au moins manque : la page affiche « doses non documentées : pondération égale ». */
export const PONDERATION_EGALE_SQL = `(SUM(mr.molecule_id IS NOT NULL) > 0 AND ${DOSES_INCOMPLETES}) AS ponderationEgale`;
