/**
 * Lot R1, partie 1 : « Pourquoi ce lien ? ».
 *
 * relations.pourquoi(a, b) rend toutes les lignes de la vue relations qui relient deux objets,
 * dans les deux sens. Chaque ligne dit sa relation, son sigle de provenance et son statut, sa
 * preuve (l'article, quand il y en a un), son origine (la table et la ligne), et des détails lus
 * dans la ligne d'origine, par liste blanche : ce module tient cette liste, l'ordre des lignes et
 * leur regroupement par sigle. Le volet (client/src/components/PourquoiCeLien.tsx) et le serveur
 * (server/db/pourquoiCeLien.ts) la lisent ici, nulle part ailleurs.
 *
 * Un visiteur ne reçoit que les champs « pour tous » ; une table réservée (notes de Ted) ne lui
 * donne rien, et ses lignes ne lui sont jamais montrées.
 */
import { RANG_DE_PROVENANCE, lireProvenance, type Provenance } from "./provenance";

/** Lignes par appel : 50 par défaut, 100 au plus. */
export const POURQUOI_LIMITE_DEFAUT = 50;
export const POURQUOI_LIMITE_MAX = 100;
/** Un texte de détail est coupé à 300 caractères ; un extrait de la littérature, à une phrase de 320 (lot L3). */
export const TEXTE_MAX = 300;

/** Tous les types d'objet de la vue relations. Les types réservés ne sont acceptés que pour l'administration. */
export const TYPES_DE_LA_VUE = [
  "plante",
  "molécule",
  "recette",
  "matière",
  "tabac",
  "article",
  "variété",
  "terroir",
  "région",
  "accord",
  "civilisation",
  "énoncé",
  "document",
  "lieu-période",
  "rareté",
  // Lot S1 : ce sur quoi porte un énoncé.
  "axe",
  "thème",
] as const;
export type TypeDeLaVue = (typeof TYPES_DE_LA_VUE)[number];

type ListeBlanche = { tous: readonly string[]; admin: readonly string[]; reservee?: true };

/**
 * Les détails lus dans la ligne d'origine, table par table : « tous » pour un visiteur, « admin »
 * en plus pour l'administration. Une table réservée (reservee) ne donne rien à un visiteur.
 */
export const DETAILS_PAR_TABLE: Record<string, ListeBlanche> = {
  plant_molecules: { tous: ["percentage_min", "percentage_max", "percentage_typical", "percentage", "role", "is_signature", "source"], admin: ["notes"] },
  litterature_liens: {
    tous: ["methode", "source", "relation", "reference_wikidata", "statut", "cree_le", "extrait"],
    admin: ["motif", "detail", "lot_id", "cout_usd", "modifie_par"],
  },
  molecules_recettes: { tous: ["proportion", "role"], admin: ["notes"] },
  recette_raw_materials: { tous: ["role", "dosage", "dosage_unit", "percentage"], admin: ["notes"] },
  raw_materials: { tous: ["plant_part"], admin: [] },
  plante_rattachements: { tous: ["type"], admin: ["raison", "origine", "cree_le"] },
  tabac_molecule_links: { tous: ["concentration"], admin: ["notes"] },
  bibliography_entity_links: { tous: ["link_type", "relevance_score"], admin: ["notes", "created_by", "created_at"] },
  bibliography_cross_citations: { tous: ["data_source", "fetched_at"], admin: [] },
  molecule_synergies: { tous: ["type"], admin: [] },
  molecular_interactions: { tous: ["synergy_type", "compatibility_score"], admin: [] },
  molecular_transformations: {
    tous: ["transformation_type", "temperature_min", "temperature_max", "temperature_optimal", "yield_percent", "source_reference"],
    admin: [],
  },
  pyrolysis_transformations: { tous: ["temperature_range", "mechanism", "toxicity_level"], admin: [] },
  // Les notes de Ted : jamais pour un visiteur.
  lieux_periodes: { tous: [], admin: ["cree_le", "import_id"], reservee: true },
  rapprochements_proposes: { tous: [], admin: ["champ", "methode", "indice", "statut", "confiance", "decide_le"], reservee: true },
  enonce_entree_liens: { tous: [], admin: ["cree_le", "import_id"], reservee: true },
  enonce_document_liens: { tous: [], admin: ["cree_le", "import_id"], reservee: true },
  document_entree_liens: { tous: [], admin: ["cree_le", "import_id"], reservee: true },
  rarete_molecules: { tous: [], admin: ["marqueur_brut", "type", "commentaire", "a_regarder"], reservee: true },
  // Lot S1 : l'énoncé d'un bout du lien (pas une table d'origine de la vue). Pour un visiteur, un énoncé public seulement.
  enonces: {
    tous: ["assertion", "statut", "echelle", "niveau_preuve", "confiance", "date_verification"],
    admin: ["cle", "sujet", "predicat", "objet", "type_relation", "justification", "methode", "publique", "publie_le"],
  },
};

/** Les tables d'origine réservées à l'administration : jamais lues pour un visiteur. */
export const TABLES_DE_LA_VUE_RESERVEES: readonly string[] = Object.entries(DETAILS_PAR_TABLE)
  .filter(([, l]) => l.reservee)
  .map(([t]) => t);

/** Les champs de détail d'une table pour ce public ; rien pour une table inconnue. */
export function champsDesDetails(table: string, admin: boolean): string[] {
  const l = DETAILS_PAR_TABLE[table];
  if (!l) return [];
  if (l.reservee && !admin) return [];
  return admin ? [...l.tous, ...l.admin] : [...l.tous];
}

/** Le libellé d'un champ de détail, pour le volet. */
export const LIBELLES_DES_DETAILS: Record<string, string> = {
  percentage_min: "teneur minimale (%)",
  percentage_max: "teneur maximale (%)",
  percentage_typical: "teneur typique (%)",
  percentage: "teneur (%)",
  role: "rôle",
  is_signature: "molécule signature",
  source: "source",
  notes: "note",
  methode: "méthode",
  relation: "relation",
  reference_wikidata: "référence Wikidata",
  statut: "statut",
  cree_le: "créé le",
  extrait: "extrait",
  motif: "motif",
  detail: "détail",
  lot_id: "lot",
  cout_usd: "coût (USD)",
  modifie_par: "modifié par (compte)",
  proportion: "proportion (%)",
  dosage: "dosage",
  dosage_unit: "unité",
  plant_part: "partie de la plante",
  type: "type",
  raison: "raison",
  origine: "origine",
  concentration: "concentration",
  link_type: "nature du lien",
  relevance_score: "pertinence",
  created_by: "créé par (compte)",
  created_at: "créé le",
  data_source: "source des citations",
  fetched_at: "relevé le",
  synergy_type: "type de synergie",
  compatibility_score: "note de compatibilité",
  transformation_type: "type de transformation",
  temperature_min: "température minimale (°C)",
  temperature_max: "température maximale (°C)",
  temperature_optimal: "température optimale (°C)",
  yield_percent: "rendement (%)",
  source_reference: "référence",
  temperature_range: "plage de température",
  mechanism: "mécanisme",
  toxicity_level: "toxicité",
  import_id: "import",
  champ: "champ",
  indice: "indice",
  confiance: "confiance",
  decide_le: "décidé le",
  marqueur_brut: "marqueur (texte du paquet)",
  commentaire: "commentaire",
  a_regarder: "à regarder",
  assertion: "affirmation",
  echelle: "échelle",
  niveau_preuve: "niveau de preuve",
  date_verification: "date de vérification",
  cle: "clé",
  sujet: "sujet",
  predicat: "prédicat",
  objet: "objet",
  type_relation: "type de relation",
  justification: "justification",
  publique: "public",
  publie_le: "publié ou masqué le",
};

/** Une note attachée à un détail : ce qu'il ne faut pas en conclure. */
const NOTES_DES_DETAILS: Record<string, Record<string, string>> = {
  molecular_transformations: { source_reference: "référence non vérifiée" },
};

/** Une longueur propre à un champ : l'extrait d'un lien de la littérature est une phrase de 320 caractères au plus (lot L3). */
export const EXTRAIT_MAX = 320;
const LONGUEURS_PARTICULIERES: Record<string, Record<string, number>> = {
  litterature_liens: { extrait: EXTRAIT_MAX },
};

export type Detail = { champ: string; valeur: string | number | boolean; note?: string };

function couper(texte: string, max: number): string {
  return texte.length > max ? `${texte.slice(0, max - 1).trimEnd()}…`.slice(0, max) : texte;
}

function valeurDuDetail(v: unknown, max: number): string | number | boolean | null {
  if (v === null || v === undefined) return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString().slice(0, 10);
  if (typeof v === "number" || typeof v === "boolean") return v;
  if (typeof v === "bigint") return Number(v);
  if (typeof v === "object") return couper(JSON.stringify(v), max);
  const t = String(v).trim();
  return t ? couper(t, max) : null;
}

/**
 * Les détails d'une ligne d'origine, dans l'ordre de la liste blanche, pour ce public : les champs
 * absents ou vides sont écartés, un texte est coupé à 300 caractères (l'extrait d'un lien de la
 * littérature à 320 : le serveur l'a déjà réduit à une phrase), une date rendue AAAA-MM-JJ.
 */
export function presenterDetails(table: string, ligne: Record<string, unknown>, admin: boolean): Detail[] {
  const details: Detail[] = [];
  for (const champ of champsDesDetails(table, admin)) {
    const valeur = valeurDuDetail(ligne[champ], LONGUEURS_PARTICULIERES[table]?.[champ] ?? TEXTE_MAX);
    if (valeur === null) continue;
    const note = NOTES_DES_DETAILS[table]?.[champ];
    details.push(note ? { champ, valeur, note } : { champ, valeur });
  }
  return details;
}

/** Ce que l'ordre et le regroupement lisent d'une ligne. */
type Ordonnable = { sigle: string; preuve: { annee: number | null } | null; origine: { table: string; ligne: string } };

const rang = (s: string) => RANG_DE_PROVENANCE.indexOf(lireProvenance(s));

/**
 * L'ordre du volet : le sigle le plus fort d'abord (V, N, L, B, H, P), puis la preuve la plus
 * récente ; une ligne sans preuve, ou dont l'article n'a pas d'année, après les autres ; à égalité,
 * l'origine (table, ligne), pour un ordre stable d'une page à l'autre.
 */
export function ordonnerLignes<T extends Ordonnable>(lignes: readonly T[]): T[] {
  const annee = (l: T) => l.preuve?.annee ?? null;
  return [...lignes].sort((a, b) => {
    const r = rang(a.sigle) - rang(b.sigle);
    if (r) return r;
    const ya = annee(a);
    const yb = annee(b);
    if (ya !== yb) {
      if (ya === null) return 1;
      if (yb === null) return -1;
      return yb - ya;
    }
    return a.origine.table.localeCompare(b.origine.table) || a.origine.ligne.localeCompare(b.origine.ligne, "fr", { numeric: true });
  });
}

/** Les lignes du volet, groupées par sigle, dans l'ordre des sigles. */
export function grouperParSigle<T extends { sigle: string }>(lignes: readonly T[]): Array<{ sigle: Provenance; lignes: T[] }> {
  const groupes = new Map<Provenance, T[]>();
  for (const l of lignes) {
    const s = lireProvenance(l.sigle);
    (groupes.get(s) ?? groupes.set(s, []).get(s)!).push(l);
  }
  return [...groupes.entries()].sort(([a], [b]) => rang(a) - rang(b)).map(([sigle, ls]) => ({ sigle, lignes: ls }));
}

/** Les sigles présents, du plus fort au plus faible : la légende ne montre qu'eux. */
export function siglesPresents(lignes: ReadonlyArray<{ sigle: string }>): Provenance[] {
  return [...new Set(lignes.map(l => lireProvenance(l.sigle)))].sort((a, b) => rang(a) - rang(b));
}

/** Un objet d'un bout du lien. */
export interface BoutDuLien {
  type: string;
  id: number;
  nom: string | null;
  adresse: string | null;
}

/** La preuve d'une ligne : l'article attaché au lien (litterature_liens). */
export interface PreuveDuLien {
  id: number;
  titre: string;
  annee: number | null;
  revue: string | null;
  doi: string | null;
  adresse: string;
}

export interface LignePourquoi {
  relation: string;
  /** Vu de a : « sortant » si a est le premier objet de la ligne, « entrant » sinon. */
  sens: "sortant" | "entrant";
  libelle: string;
  sigle: Provenance;
  statut: string;
  etabli: boolean;
  preuve: PreuveDuLien | null;
  origine: { table: string; ligne: string };
  details: Detail[];
}

export interface Pourquoi {
  /** Faux tant que la migration du lot N4 n'est pas jouée : rien à lire. */
  vue: boolean;
  a: BoutDuLien;
  b: BoutDuLien;
  total: number;
  offset: number;
  nextOffset: number | null;
  parSigle: Partial<Record<Provenance, number>>;
  sigles: Provenance[];
  lignes: LignePourquoi[];
  /** Lot S1 : l'énoncé de l'un des deux bouts, et ses détails par liste blanche. */
  enonce?: { id: number; details: Detail[] } | null;
}
