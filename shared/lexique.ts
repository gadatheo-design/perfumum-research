/**
 * Lot M1 : les mots, en public. Les types et les libellés que partagent le serveur (server/lexique/)
 * et les pages (/mots, /mots/:cle, bloc d'une fiche plante).
 *
 * Le corpus est `research/mots/mots.json` (format « perfumum-mots/1 »). Il se corrige là, jamais ici :
 * ce fichier ne porte que ce que le corpus code par une clé ou un numéro sans le nommer (groupes,
 * facettes, lectures, statuts), repris de `research/mots/index.html`.
 */
export const FORMAT_DU_CORPUS = "perfumum-mots/1";
/** Longueur maximale d'une recherche. */
export const RECHERCHE_MAX = 80;
export const NON_RELU = "non relu";

export const GROUPES: Readonly<Record<number, string>> = {
  1: "Bois d'agar",
  2: "Oliban",
  3: "Isiriq",
  4: "Parfumer un vêtement",
  5: "Dire une odeur",
  6: "Le vêtement et la mémoire",
  7: "Traductions fautives",
};
export const nomDuGroupe = (n: number): string => GROUPES[n] ?? `Groupe ${n}`;

const FACETTES: Readonly<Record<string, string>> = { matiere: "matière", fumee: "fumée", gout: "goût" };
export const nomDeLaFacette = (f: string): string => FACETTES[f] ?? f;

const LECTURES: Readonly<Record<string, string>> = {
  entier: "lu en entier",
  passage: "passages lus",
  resume: "résumé lu",
  titre: "titre seul",
  recherche: "lu par un moteur de recherche",
};
export const direLaLecture = (l: string): string => LECTURES[l] ?? l;

/** Ce qu'un statut de lien veut dire ; il s'écrit toujours en toutes lettres. */
export const STATUTS_DE_LIEN = {
  constaté: "lu tel quel dans la source",
  rapporté: "la source l'affirme",
  contesté: "les sources ne s'accordent pas",
  fautif: "une traduction erronée, gardée comme telle",
  rapprochement: "proposé ici, aucune parenté affirmée",
} as const;
export type StatutDeLien = keyof typeof STATUTS_DE_LIEN;

/** Une traduction du corpus est « proposée » ; sinon le champ nomme son traducteur. */
export const direLaTraduction = (par: string): string =>
  !par || par.startsWith("proposée") ? "traduction proposée, à relire" : `traduction de ${par}`;

/** Les raisons d'un résultat de recherche, dans l'ordre où elles s'essaient et s'affichent. */
export const RAISONS = [
  "forme exacte",
  "autre graphie ou autre nom",
  "même mot, accents ou voyelles près",
  "variante de caractère",
  "translittération",
  "composé avec ce caractère",
  "autre langue, même chose désignée",
  "lien documenté",
  "mot de la définition",
] as const;
export type Raison = (typeof RAISONS)[number];

export const TYPES_D_OBJET_DES_MOTS = ["plante", "matière"] as const;
export type TypeDObjetDesMots = (typeof TYPES_D_OBJET_DES_MOTS)[number];

export interface MotCourt {
  cle: string;
  forme: string;
  langue: { code: string; nom: string };
  /** Code ISO 15924 : Arab, Hant, Deva… */
  ecriture: string;
  translitteration: string | null;
}
export interface MotDeLaListe extends MotCourt {
  facettes: string[];
  groupe: number;
}
/** La licence des textes de PERFUMUM ; ce qui est cité garde celle de sa source. */
export interface LicenceDesMots {
  nom: string;
  url: string;
  auteur: string;
}
export interface ListeDesMots {
  mots: MotDeLaListe[];
  /** L'ordre des colonnes de la grille. */
  facettes: string[];
  nombres: { mots: number; langues: number; ecritures: number; sources: number };
  consulteLe: string;
  avertissement: string;
  licence: LicenceDesMots & { couvre: string; neCouvrePas: string; citer: string };
}

export interface SourceDuMot {
  id: string;
  court: string;
  reference: string;
  url: string | null;
  licence: string;
  lecture: string;
  genre: string;
}
export interface ChoseDesignee {
  id: string;
  nom: string;
  classe: string;
  /** La fiche du site, ou null : pas de fiche, ou une fiche masquée. */
  adresse: string | null;
  gbif: string | null;
  qid: string | null;
}
export interface SensDuMot {
  definition: string;
  /** La définition de la source, telle quelle : sa licence interdit de la modifier. */
  original: string | null;
  /** `original` n'est qu'une partie de la définition de la source : la page écrit « extrait ». */
  originalExtrait: boolean;
  facettes: string[];
  source: string;
  lieu: string | null;
  designe: ChoseDesignee | null;
}
export interface LienDuMot {
  /** « sortant » : ce mot est le sujet du lien ; « entrant » : il en est l'objet. */
  sens: "sortant" | "entrant";
  type: string;
  statut: StatutDeLien;
  /** L'autre bout : un mot du corpus, ou un terme écrit entre parenthèses, « (tamoul) akil ». */
  autre: { mot: MotCourt } | { precision: string | null; forme: string };
  source: string;
  note: string | null;
}
export interface PassageDuMot {
  texte: string;
  langue: string;
  traduction: string | null;
  traductionPar: string | null;
  reference: string;
  source: string;
}
export interface MesureDuMot {
  recherche: string;
  travaux: number | null;
  sansNomLatin: number | null;
  humaines: number | null;
  contenu: string;
  homonymes: string | null;
  source: string;
  date: string;
}
export interface FicheDuMot extends MotDeLaListe {
  licence: LicenceDesMots;
  note: string | null;
  prudence: string | null;
  relecture: { etat: string; par: string | null; le: string | null };
  sens: SensDuMot[];
  formes: Array<{ graphie: string; ecriture: string; type: string; source: string }>;
  passages: PassageDuMot[];
  liens: LienDuMot[];
  /** Les autres mots qui désignent, au moins une fois, la même chose. */
  memesChoses: MotCourt[];
  mesures: MesureDuMot[];
  /** Les sources citées par cette fiche, chacune une fois, dans l'ordre où elles paraissent. */
  sources: SourceDuMot[];
}

export interface ResultatDeRecherche {
  mot: MotCourt;
  /** La précision qui accompagne la raison : la graphie trouvée, la chose désignée, le lien. */
  precision: string | null;
}
export interface GroupeDeResultats {
  raison: Raison;
  resultats: ResultatDeRecherche[];
}

export interface NomDUneFiche extends MotCourt {
  /** Ce que ce mot désigne aussi, hors de cette fiche. */
  designeAussi: string[];
}
