/**
 * Lot N4b : la provenance d'un lien, et ce qu'elle dit de lui.
 *
 * Chaque lien enregistré (plant_molecules, molecules_recettes, recette_raw_materials,
 * bibliography_entity_links, molecule_synergies, molecular_interactions,
 * molecular_transformations, pyrolysis_transformations, tabac_molecule_links) porte une colonne
 * `provenance` (migration 2026-12-20-lot-n4-relations.sql). La vue `relations` la reprend, et son
 * statut se lit dans la provenance.
 *
 * Un lien D (déduit par calcul) n'est jamais enregistré : la page qui le calcule le marque comme
 * calculé. Un lien P (proposé) ou D n'est jamais présenté comme établi.
 */

export const PROVENANCES = ["V", "N", "L", "B", "H", "P", "D"] as const;
export type Provenance = (typeof PROVENANCES)[number];

/** La valeur par défaut de la colonne : un lien présent dans la base, sans preuve attachée. */
export const PROVENANCE_PAR_DEFAUT: Provenance = "B";

/** Le statut que dit chaque sigle (la colonne `statut` de la vue relations). */
export const STATUT_DE_PROVENANCE: Record<Provenance, string> = {
  V: "validé",
  N: "écrit par Ted",
  L: "lu dans une source",
  B: "présent dans la base",
  H: "hérité, à vérifier",
  P: "proposé",
  D: "déduit",
};

/** La légende d'un sigle, pour un visiteur. */
export const LEGENDE_DE_PROVENANCE: Record<Provenance, string> = {
  V: "validé par Ted",
  N: "écrit par Ted (import de ses notes)",
  L: "lu dans une source, avec son article (LOTUS)",
  B: "présent dans la base, sans preuve attachée",
  H: "hérité : posé en masse ou converti d'un texte, à vérifier",
  P: "proposé par un algorithme, en attente",
  D: "déduit par calcul, jamais enregistré comme un fait",
};

/** Un lien établi : ni proposé (P), ni déduit (D). */
export const estEtabli = (p: string | null | undefined): boolean => p !== "P" && p !== "D";

/** Un sigle connu, ou la valeur par défaut. */
export function lireProvenance(p: unknown): Provenance {
  const s = String(p ?? "").trim().toUpperCase();
  return (PROVENANCES as readonly string[]).includes(s) ? (s as Provenance) : PROVENANCE_PAR_DEFAUT;
}

/**
 * Qui écrit un lien, et la provenance qu'il pose (lot N4b, 2.1) : un formulaire d'administration
 * (Ted) 'V' ; l'application de LOTUS 'L' ; l'import des notes de Ted 'N' ; une proposition 'P' ;
 * un script de nettoyage garde la provenance de la ligne d'origine.
 */
export const PROVENANCE_DE_L_ECRITURE = {
  formulaireAdministration: "V",
  lotus: "L",
  notesDeTed: "N",
  proposition: "P",
} as const satisfies Record<string, Provenance>;

/** La nature d'une plante (plants.nature) ; vide : non précisée. */
export const NATURES_DE_PLANTE = ["espèce", "variété", "matière"] as const;
export type NatureDePlante = (typeof NATURES_DE_PLANTE)[number];
