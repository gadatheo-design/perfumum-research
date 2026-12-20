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

/** Ce qu'une page montre d'un sigle : son statut, sa légende, et s'il est établi (jamais pour P ni D). */
export interface SiglePresente {
  sigle: Provenance;
  statut: string;
  legende: string;
  etabli: boolean;
  /** Le texte du survol et de l'aide vocale ; « non établi » pour P et D. */
  titre: string;
}

export function presenterSigle(p: unknown): SiglePresente {
  const sigle = lireProvenance(p);
  const etabli = estEtabli(sigle);
  const legende = LEGENDE_DE_PROVENANCE[sigle];
  return { sigle, statut: STATUT_DE_PROVENANCE[sigle], legende, etabli, titre: `${sigle} : ${legende}${etabli ? "" : " — non établi"}` };
}

/** Un sigle connu, ou la valeur par défaut. */
export function lireProvenance(p: unknown): Provenance {
  const s = String(p ?? "").trim().toUpperCase();
  return (PROVENANCES as readonly string[]).includes(s) ? (s as Provenance) : PROVENANCE_PAR_DEFAUT;
}

/**
 * Qui écrit un lien, et la provenance qu'il pose (lot N4b, 2.1) : un formulaire d'administration
 * (Ted) 'V' ; l'application de LOTUS 'L' ; l'import des notes de Ted 'N' ; une proposition d'un
 * algorithme 'P' ; l'import d'une base externe qui ne garde pas l'article 'B' (la règle de
 * n4-provenance.mjs pour les lignes déjà en base). Un script de nettoyage garde la provenance de la
 * ligne d'origine. L'inventaire, fichier par fichier : server/test-support/provenance-ecritures.ts.
 */
export const PROVENANCE_DE_L_ECRITURE = {
  formulaireAdministration: "V",
  lotus: "L",
  notesDeTed: "N",
  proposition: "P",
  importSansPreuve: "B",
} as const satisfies Record<string, Provenance>;

/**
 * Un formulaire ouvert à tout compte connecté : V quand un administrateur l'envoie (Ted), P pour un
 * autre compte (une proposition, en attente).
 */
export function provenanceDuFormulaire(user: { role?: string | null } | null | undefined): Provenance {
  return user?.role === "admin" ? "V" : "P";
}

/**
 * Deux lignes du même lien réunies (une fusion, un report) : la ligne gardée prend la provenance la
 * plus forte des deux. V, puis N, L, B, H, P ; D n'est jamais enregistré.
 */
export const RANG_DE_PROVENANCE: readonly Provenance[] = ["V", "N", "L", "B", "H", "P", "D"];
export function provenancePlusForte(a: unknown, b: unknown): Provenance {
  const pa = lireProvenance(a);
  const pb = lireProvenance(b);
  return RANG_DE_PROVENANCE.indexOf(pa) <= RANG_DE_PROVENANCE.indexOf(pb) ? pa : pb;
}

/** La nature d'une plante (plants.nature) ; vide : non précisée. */
export const NATURES_DE_PLANTE = ["espèce", "variété", "matière"] as const;
export type NatureDePlante = (typeof NATURES_DE_PLANTE)[number];

/** Des lignes à écrire, avec leur provenance (une ligne ou une liste). */
export function avecProvenance<T extends object>(lignes: T[], provenance: Provenance): Array<T & { provenance: Provenance }>;
export function avecProvenance<T extends object>(ligne: T, provenance: Provenance): T & { provenance: Provenance };
export function avecProvenance<T extends object>(lignes: T | T[], provenance: Provenance) {
  return Array.isArray(lignes) ? lignes.map(l => ({ ...l, provenance })) : { ...lignes, provenance };
}
