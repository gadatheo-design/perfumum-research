/**
 * Lot R4 : la spécification d'une figure, un JSON que les rendus lisent (le dessin dans la page ;
 * plus tard un générateur hors site). Elle est rendue par `figures.portrait` (server/db/portrait.ts)
 * et ne porte aucun score : des lignes, des témoins, des sigles.
 */
import type { Provenance } from "../provenance";
import type { Echelle } from "./teintes";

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
