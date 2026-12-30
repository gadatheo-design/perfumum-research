/**
 * Lot N4b, 2.4 : les liens d'un objet, lus dans la vue relations (relations.voisins) et montrés
 * dans la section « Liens et provenance » des fiches plante, molécule et recette (lot R1 : et de la
 * page d'un article, /articles/:id).
 *
 * Un groupe réunit les liens d'une même relation, dans un même sens, vers un même type d'objet :
 * « contient:sortant:molécule » (les molécules d'une plante), « contient:entrant:plante » (les
 * plantes d'une molécule)… Pour chaque objet lié : son type, son identifiant, son nom, l'adresse
 * de sa fiche quand il en a une, le sigle le plus fort de ses lignes, son statut et le nombre de
 * preuves (les articles attachés au lien).
 */
import type { Provenance } from "./provenance";

/** Les objets dont la route rend les liens : les fiches publiques, la plante d'abord. */
export const TYPES_D_OBJET = ["plante", "molécule", "recette", "matière", "tabac", "article"] as const;
export type TypeDObjet = (typeof TYPES_D_OBJET)[number];

/** Les objets des notes de Ted : tables réservées, leurs liens ne vont qu'à l'administration. */
export const TYPES_RESERVES = ["document", "lieu-période"] as const;
/** Lot S1 : un énoncé est réservé, sauf s'il est public (enonces.publique = 1). */
export const TYPE_RESERVE_SAUF_PUBLIC = "énoncé";

export type Sens = "sortant" | "entrant";

/** Liens montrés par groupe : 10 par défaut, 100 au plus par appel. */
export const VOISINS_PAR_GROUPE_DEFAUT = 10;
export const VOISINS_PAR_GROUPE_MAX = 100;

export interface LienVoisin {
  type: string;
  id: number;
  nom: string | null;
  adresse: string | null;
  sigle: Provenance;
  statut: string;
  /** Faux pour un lien P (proposé) ; un lien D n'est jamais dans la vue. */
  etabli: boolean;
  preuves: number;
}

export interface GroupeDeVoisins {
  cle: string;
  relation: string;
  sens: Sens;
  type: string;
  libelle: string;
  total: number;
  parSigle: Partial<Record<Provenance, number>>;
  liens: LienVoisin[];
  offset: number;
  nextOffset: number | null;
}

export interface Voisins {
  /** Faux tant que la migration du lot N4 n'est pas jouée : rien à lire. */
  vue: boolean;
  objet: { type: TypeDObjet; id: number };
  groupes: GroupeDeVoisins[];
  /** Les sigles présents, du plus fort au plus faible : la légende ne montre qu'eux. */
  sigles: Provenance[];
}

const ADRESSES: Record<string, string> = {
  plante: "/plantes/",
  "molécule": "/molecules/",
  recette: "/recette/",
  "matière": "/matieres-premieres/",
  tabac: "/tabac/",
  // Lot R1 : la page d'une fiche de la bibliographie.
  article: "/articles/",
  // Lot S1 : la fiche d'un énoncé public (pour l'administration, la carte complète).
  "énoncé": "/enonces/",
  // Lot R4 : les objets des couronnes du portrait. Une variété ou une matière rattachée est une
  // fiche plante (« plante »). Le fil narratif, le parcours et la recette de cigarillo ont une
  // adresse par leur slug ou leur code, que l'appel donne à la place de l'identifiant.
  terroir: "/terroirs/",
  tradition: "/traditions-olfactives/",
  "fil narratif": "/fils-narratifs/",
  parcours: "/parcours-olfactif/",
  "recette de cigarillo": "/recettes-cigarillos/",
  // Lot X1, parcours 3 : un mot du corpus, par sa clé.
  mot: "/mots/",
};

/** Les types dont l'adresse se fait par un slug ou un code, pas par l'identifiant. */
export const ADRESSES_PAR_SLUG = new Set(["fil narratif", "parcours", "recette de cigarillo", "mot"]);

/**
 * L'adresse de la fiche d'un objet lié, ou null s'il n'a pas de fiche publique. Pour un fil narratif,
 * un parcours ou une recette de cigarillo, `id` est son slug ou son code.
 */
export function adresseDe(type: string, id: number | string): string | null {
  if (!ADRESSES[type] || id === null || id === undefined || id === "") return null;
  return `${ADRESSES[type]}${ADRESSES_PAR_SLUG.has(type) ? encodeURIComponent(String(id)) : id}`;
}

export function cleDuGroupe(relation: string, sens: Sens, type: string): string {
  return `${relation}:${sens}:${type}`;
}

const LIBELLES: Record<string, string> = {
  "contient:sortant:molécule": "Molécules qu'elle contient",
  "contient:sortant:matière": "Matières premières qu'elle contient",
  "contient:entrant:plante": "Plantes qui la contiennent",
  "contient:entrant:recette": "Recettes qui la contiennent",
  "contient:entrant:tabac": "Tabacs qui la contiennent",
  "issue_de:sortant:plante": "Plante d'origine",
  "issue_de:entrant:matière": "Matières premières qui en sont issues",
  "variete_de:sortant:plante": "Variété de",
  "variete_de:entrant:plante": "Ses variétés",
  "matiere_de:sortant:plante": "Matière tirée de",
  "matiere_de:entrant:plante": "Matières tirées de cette plante",
  "traite_de:entrant:article": "Articles qui en traitent",
  // Lot R1 : vus de l'article, sur sa page.
  "traite_de:sortant:plante": "Plantes dont il traite",
  "traite_de:sortant:molécule": "Molécules dont il traite",
  "traite_de:sortant:recette": "Recettes dont il traite",
  "traite_de:sortant:matière": "Matières premières dont il traite",
  "cite:sortant:article": "Articles cités",
  "cite:entrant:article": "Cité par",
  "synergie:sortant:molécule": "Synergies",
  "synergie:entrant:molécule": "Synergies",
  "interaction:sortant:molécule": "Interactions",
  "interaction:entrant:molécule": "Interactions",
  "se_transforme_en:sortant:molécule": "Se transforme en",
  "se_transforme_en:entrant:molécule": "Formée à partir de",
  "porte_sur:entrant:énoncé": "Énoncés du projet",
  "s_appuie_sur:entrant:énoncé": "Énoncés qui s'appuient sur cet article",
  "analyse:entrant:document": "Documents de travail qui l'analysent",
  // Lot N4d : les mentions de molécules des fiches RAR (notes de Ted, administration seulement).
  "mentionne:entrant:rareté": "Fiches RAR qui la mentionnent (notes de Ted)",
  "mentionne:sortant:molécule": "Molécules mentionnées (notes de Ted)",
};

/** Pour l'administration : le groupe réunit aussi les énoncés non publics et les ponts proposés. */
const LIBELLES_ADMIN: Record<string, string> = {
  "porte_sur:entrant:énoncé": "Énoncés des notes de Ted",
};

/** Le libellé d'un groupe ; « relation (type) » pour un groupe sans libellé. */
export function libelleDuGroupe(relation: string, sens: Sens, type: string, admin = false): string {
  const cle = cleDuGroupe(relation, sens, type);
  return (admin ? LIBELLES_ADMIN[cle] : undefined) ?? LIBELLES[cle] ?? `${relation} (${type})`;
}

/** L'ordre des groupes dans la section : la composition d'abord. */
export const ORDRE_DES_RELATIONS = [
  "contient",
  "issue_de",
  "matiere_de",
  "variete_de",
  "se_transforme_en",
  "synergie",
  "interaction",
  "traite_de",
  "cite",
  "situe_dans",
  "porte_sur",
  "s_appuie_sur",
  "analyse",
  "mentionne",
] as const;
