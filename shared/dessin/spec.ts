/**
 * Lot R4 : la spécification d'une figure, un JSON que les rendus lisent (le dessin dans la page ;
 * plus tard un générateur hors site). Elle est rendue par `figures.portrait` (server/db/portrait.ts)
 * et ne porte aucun score : des lignes, des témoins, des sigles.
 */
import type { Provenance } from "../provenance";
import type { Echelle } from "./teintes";
import type { Forme, FormePrivee } from "../formes";

/** Un détail de marque, lu par liste blanche et déjà présenté (texte coupé à 300 caractères). */
export interface DetailDeMarque {
  cle: string;
  libelle: string;
  valeur: string;
}

/** Une ligne de la table jumelle : ce que la planche imprime, ce que l'export contient. */
export interface LigneDessinee {
  table: string;
  ligne: string;
  provenance: Provenance;
  /** La clé de la marque qu'elle soutient ; vide pour un article qui traite de la fiche ouverte. */
  marque: string;
  groupe: string;
  /** L'article qui la soutient (ligne L ou V, lien « traite de », appui d'un énoncé), ou null. */
  temoin: number | null;
}

/** D'où vient une ligne. */
export interface SourceDeLigne {
  table: string;
  sigle: Provenance;
  /** Ce que la ligne dit de sa source (« LOTUS », « lien automatique ») : on compte par elle. */
  source: string;
  /** La même, avec ce qui la précise : la part, la notice. */
  texte: string;
}

/** Par où un axe ou un thème est relié : un lien direct, un thème qui l'emporte, un calcul. */
export type Voie = "direct" | "thème" | "calculé";

export interface Marque {
  /** Unique dans la spécification : « <groupe>|<type>:<id> ». */
  cle: string;
  type: string;
  id: number | string;
  nom: string;
  adresse: string | null;
  /** Le sigle le plus fort de ses lignes. */
  sigle: Provenance;
  statut: string;
  etabli: boolean;
  /** Nombre d'articles qui la soutiennent. */
  preuves: number;
  /** Les articles qui la soutiennent. */
  temoins: number[];
  /** La ligne la plus forte. */
  origine: { table: string; ligne: string };
  details: DetailDeMarque[];
  /** Lot X1 : la phrase de lecture, « sujet — relation — objet, d'après source » (shared/phrases.ts). */
  phrase?: string;
  /** Lot X1 : d'où viennent ses lignes, les plus fortes d'abord, cinq au plus. */
  sources?: SourceDeLigne[];
  /** Lot X1 : pour une fiche plante, plants.nature telle quelle (null : non précisée). */
  nature?: string | null;
  /** Lot X1, administration seulement : l'objet n'est pas public. */
  prive?: true;
  /** Lot X1 : pour un axe ou un thème, la voie la plus directe, et tous ses chemins en toutes lettres. */
  voie?: Voie;
  chemins?: string[];
  /** Lot X1 : une molécule d'une matière, portée aussi par l'espèce rattachée. Une lecture, pas un lien. */
  aussiSurLeTaxon?: boolean;
  /** L'objet est-il relié à la fiche ouverte dans la vue relations (volet « pourquoi ce lien ? ») ? */
  dansLaVue: boolean;
}

export interface ListeDuGroupe {
  /** La phrase qui dit ce qu'est la liste (« N de ses M molécules ont une odeur décrite… »). */
  phrase: string;
  total: number;
  elements: Array<{ id: number | string; nom: string; adresse: string | null }>;
}

export interface Groupe {
  /** La clé de la convention (shared/echelles.ts). */
  cle: string;
  libelle: string;
  regle: string;
  /** « marques » : une marque par objet ; « liste » : une mention et une liste, pas de marque. */
  genre: "marques" | "liste";
  /** Ce que dit la figure quand le groupe est vide (« aucune expérience olfactive »). */
  absence: string;
  total: number;
  parSigle: Partial<Record<Provenance, number>>;
  marques: Marque[];
  offset: number;
  nextOffset: number | null;
  /** Une couche calculée (D) : éteinte par défaut, un geste l'allume. */
  calculee?: true;
  allumee?: boolean;
  /** Pour une couche calculée : ce qu'elle compte, en une phrase (« 3 recettes nomment cette plante dans leur texte (calculé) »). */
  mention?: string;
  liste?: ListeDuGroupe;
}

export interface Couronne {
  echelle: Echelle;
  libelle: string;
  /** Marques des groupes qui ne sont pas des couches calculées. */
  total: number;
  parSigle: Partial<Record<Provenance, number>>;
  groupes: Groupe[];
  lacune: { phrase: string } | null;
  /** Ce qui n'est pas une marque mais se dit (« profil olfactif en prose, sans auteur »). */
  voile: string[];
}

export interface TemoinDuPortrait {
  id: number;
  annee: number | null;
  titre: string;
  revue: string | null;
  adresse: string;
  /** Nombre de marques qu'il soutient. */
  marques: number;
  /** Le sigle de son lien « traite de » vers la fiche ouverte, s'il en a un. */
  traite: Provenance | null;
}

export interface EnonceAuBord {
  id: number;
  cle: string;
  sigle: "V" | "P";
}

export interface SpecPortrait {
  figure: "portrait";
  version: 1;
  /** L'heure du serveur à la lecture (ISO 8601). */
  instantane: string;
  centre: {
    type: "plante";
    id: number;
    nom: string;
    nomLatin: string | null;
    nature: string;
    adresse: string;
    /** Administration seulement. */
    masquee?: boolean;
  };
  couronnes: Couronne[];
  temoins: TemoinDuPortrait[];
  regles: { convention: string; disposition: string; couchesCalculees: string[] };
  lignes: LigneDessinee[];
  /** Les énoncés sans échelle renseignée, « au bord » (publics pour un visiteur). */
  bord?: { enonces: EnonceAuBord[] };
}

export const cleDeMarque = (groupe: string, type: string, id: number | string): string => `${groupe}|${type}:${id}`;

// ——— Lot X1 : la spécification de l'explorateur (relations.sousGraphe) ———

/** Une marque d'un groupe de relations ; son échelle, si elle n'est pas celle du groupe (un énoncé). */
export interface MarqueDeRelation extends Marque {
  echelle?: Echelle | null;
}

/** Les marques d'un groupe, rangées par ce que leurs lignes disent de leur source. */
export interface SourceDuGroupe {
  source: string;
  /** Les objets qu'elle porte ; un objet compte une fois par source. */
  total: number;
  /** Les marques servies, par leur clé. */
  marques: string[];
}

export interface GroupeDeRelations extends Groupe {
  marques: MarqueDeRelation[];
  /** Vrai : la lecture elle-même a été tronquée ; son total se dit « au moins N ». La pagination n'est pas un plafond. */
  plafonne: boolean;
  /** Le groupe des noms : les formes lues, `total` les compte toutes. */
  formes?: { total: number; lues: Forme[] };
  parSource?: SourceDuGroupe[];
  /** L'échelle qui le teinte ; null : le neutre du thème. */
  echelle: Echelle | null;
  /** Faux : la catégorie n'est pas dans la sélection ; ses comptes sont là, pas ses marques. */
  choisi: boolean;
  /** Vrai pour les articles qui traitent de la fiche : des témoins, déjà comptés comme tels dans l'empreinte. */
  temoins?: true;
}

export interface ObjetDuSecondSaut {
  type: string;
  id: number;
  nom: string;
  adresse: string | null;
  /** Par quelles marques du premier rang, parmi les marques développées (40 au plus). */
  via: Array<{ cle: string }>;
  /** Nombre de chemins : les objets du premier rang par lesquels il est atteint. */
  n: number;
  /** Le sigle le plus faible du chemin ; quand il y en a plusieurs, celui du meilleur chemin. */
  sigle: Provenance;
}

export interface SecondSaut {
  categorie: string;
  relation: string;
  /** « 597 plantes partagent au moins une molécule avec cette fiche ». */
  phrase: string;
  /** Les marques du premier rang dont le détail est donné, sur toutes celles qui sont comptées. */
  developpees: { nombre: number; total: number };
  /** Tous les objets atteints ; `objets` en porte 400 au plus. */
  total: number;
  objets: ObjetDuSecondSaut[];
}

export type TypeDeCentre = "plante" | "molécule" | "article" | "énoncé" | "lieu-période";

export interface SpecRelations {
  figure: "relations";
  version: 1;
  instantane: string;
  /** L'empreinte des lignes servies : elle change quand la donnée change, pas quand la lecture change. */
  empreinte?: string;
  centre: {
    type: TypeDeCentre;
    id: number;
    nom: string;
    nomLatin: string | null;
    /** La nature d'une plante, le CAS d'une molécule, l'année d'un article, le statut d'un énoncé. */
    nature: string;
    adresse: string;
    /** Administration seulement. */
    masquee?: boolean;
    /** Administration seulement : l'objet ouvert n'est pas public. */
    prive?: true;
    /** Ce que la fiche écrit d'elle-même (type de matière, partie, origine, QID). */
    details?: DetailDeMarque[];
  };
  groupes: GroupeDeRelations[];
  /** Site d'essai seulement : les formes du jeu local privé qui visent ce centre. Hors des comptes, de l'empreinte et des exports. */
  essaiPrive?: FormePrivee[];
  second?: SecondSaut;
  temoins: TemoinDuPortrait[];
  lignes: LigneDessinee[];
  regles: {
    convention: string;
    disposition: string;
    couchesCalculees: string[];
    /** Les plafonds appliqués, en phrases. */
    plafonds: string[];
    /** Les tables sans date que le filtre « depuis » garde entières. */
    sansDate: string[];
  };
}

/** Ce que les commandes de lecture savent lire. */
export type SpecLisible = SpecPortrait | SpecRelations;
