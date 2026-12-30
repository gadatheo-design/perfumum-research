/**
 * Lot X1, parcours 2 : une forme, c'est-à-dire un nom tel qu'il est écrit dans une colonne de la base.
 *
 * Une graphie reste intacte : rien ici ne la translittère, ne la découpe ni ne la corrige. L'écriture est
 * détectée, d'après les caractères, et se dit détectée. La langue n'est jamais devinée : elle vient de la
 * colonne (« nom latin » : latin scientifique ; « nom anglais » : anglais) ou elle est « non renseignée ».
 *
 * La comparaison (`contient`) ignore la casse et les accents des lettres latines, et d'elles seules : une
 * lettre grecque, un signe arabe, un caractère han se comparent tels quels.
 */
import type { MotsTrouves } from "./lexique";

export const ECRITURES = ["latine", "han", "arabe", "devanagari", "grecque", "cyrillique", "arménienne", "hangul", "kana", "hébraïque", "thaïe", "autre"] as const;
export type Ecriture = (typeof ECRITURES)[number];

const SCRIPTS: ReadonlyArray<readonly [Ecriture, RegExp]> = [
  ["latine", /\p{Script=Latin}/u],
  ["han", /\p{Script=Han}/u],
  ["arabe", /\p{Script=Arabic}/u],
  ["devanagari", /\p{Script=Devanagari}/u],
  ["grecque", /\p{Script=Greek}/u],
  ["cyrillique", /\p{Script=Cyrillic}/u],
  ["arménienne", /\p{Script=Armenian}/u],
  ["hangul", /\p{Script=Hangul}/u],
  // « ー » allonge une voyelle des deux syllabaires ; Unicode ne le range dans aucun.
  ["kana", /[\p{Script=Hiragana}\p{Script=Katakana}ー]/u],
  ["hébraïque", /\p{Script=Hebrew}/u],
  ["thaïe", /\p{Script=Thai}/u],
];

export const REGLE_DE_L_ECRITURE =
  "L'écriture est détectée d'après l'alphabet de chaque lettre (Unicode) : la plus représentée d'abord, la première rencontrée à égalité, puis les autres. Elle ne dit rien de la langue.";

/** Les écritures d'une chaîne, la plus représentée d'abord ; « autre » sans lettre reconnue. Jamais vide. */
export function ecrituresDe(graphie: string): Ecriture[] {
  const comptes = new Map<Ecriture, number>();
  for (const c of graphie) {
    if (!/\p{L}/u.test(c)) continue;
    const e = SCRIPTS.find(([, motif]) => motif.test(c))?.[0] ?? "autre";
    comptes.set(e, (comptes.get(e) ?? 0) + 1);
  }
  // Le tri est stable : à égalité, l'ordre de la chaîne reste.
  const rangees = [...comptes].sort((a, b) => b[1] - a[1]).map(([e]) => e);
  return rangees.length ? rangees : ["autre"];
}

/** « latine », ou « latine, avec grecque » pour une chaîne mêlée. */
export const direLesEcritures = (e: readonly string[]): string => (e.length > 1 ? `${e[0]}, avec ${e.slice(1).join(" et ")}` : e[0]);

// ——— Comparer ———

/** Une lettre latine et ses signes. */
const LETTRE_LATINE = /\p{Script=Latin}\p{M}*/gu;
export const aDesLettresLatines = (t: string): boolean => /\p{Script=Latin}/u.test(t);

const SANS_ACCENT = /^[\x00-\x7f]*$/;
/** La même chaîne, ses lettres latines en minuscules et sans accents ; tout le reste à l'identique. */
export const plierLeLatin = (t: string): string => SANS_ACCENT.test(t) ? t.toLowerCase() : t.replace(LETTRE_LATINE, c => c.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase());

export const contient = (valeur: string, cherche: string): boolean => plierLeLatin(valeur).includes(plierLeLatin(cherche));

// ——— Une forme relevée ———

export const LANGUE_NON_RENSEIGNEE = "non renseignée";
const LATIN = "latin scientifique";

/** Les colonnes où une forme est lue ; `langue` : seulement ce que la colonne dit d'elle-même. */
export const COLONNES_DES_FORMES = {
  "plants.name": { libelle: "nom de la fiche plante", langue: LANGUE_NON_RENSEIGNEE },
  "plants.latin_name": { libelle: "nom latin de la fiche plante", langue: LATIN },
  "plants.synonyms": { libelle: "synonymes de la fiche plante, import botanique", langue: LATIN },
  "raw_materials.name": { libelle: "nom de la préparation", langue: LANGUE_NON_RENSEIGNEE },
  "molecules.name": { libelle: "nom de la fiche molécule", langue: LANGUE_NON_RENSEIGNEE },
  "molecules.name_en": { libelle: "nom anglais de la fiche molécule", langue: "anglais" },
  "molecules.pubchem_synonyms": { libelle: "synonymes importés de PubChem", langue: LANGUE_NON_RENSEIGNEE },
  "enonces.sujet": { libelle: "sujet écrit de l'énoncé", langue: LANGUE_NON_RENSEIGNEE },
  "enonces.objet": { libelle: "objet écrit de l'énoncé", langue: LANGUE_NON_RENSEIGNEE },
  "enonces.assertion": { libelle: "affirmation de l'énoncé", langue: LANGUE_NON_RENSEIGNEE },
} as const;
export type ColonneDeForme = keyof typeof COLONNES_DES_FORMES;

export interface ObjetNomme {
  type: string;
  id: number;
  nom: string;
  adresse: string | null;
}

export interface Forme {
  /** Telle que stockée. */
  graphie: string;
  /** Détectées, la plus représentée d'abord. */
  ecritures: Ecriture[];
  langue: string;
  source: { colonne: ColonneDeForme; libelle: string; /** Où la lire : la fiche, la préparation, l'énoncé. */ objet: ObjetNomme };
  /** Ce qu'elle nomme ; null quand rien ne le dit. */
  cible: ObjetNomme | null;
  statut: "relevée";
}

export const formeDe = (graphie: string, colonne: ColonneDeForme, objet: ObjetNomme, cible: ObjetNomme | null = objet): Forme => ({
  graphie,
  ecritures: ecrituresDe(graphie),
  langue: COLONNES_DES_FORMES[colonne].langue,
  source: { colonne, libelle: COLONNES_DES_FORMES[colonne].libelle, objet },
  cible,
  statut: "relevée",
});

// ——— Chercher une graphie ———

export const RECHERCHE_MAX = 80;
export const RESULTATS_PAR_GROUPE = 20;
/** La graphie sans les espaces de ses bords : copiées par mégarde, elles donnaient une fausse absence. */
export const rogner = (t: string): string => t.trim();
/** Une graphie se cherche sans ses espaces de bord : ni vide, 80 caractères au plus. */
export const estCherchable = (t: string): boolean => rogner(t) !== "" && [...rogner(t)].length <= RECHERCHE_MAX;

/** Rien dans la base, quand le corpus des mots ne peut pas être lu ; puis rien ni dans l'un ni dans l'autre. */
export const AUCUN_MOT_NI_FICHE = "Aucun mot du corpus, aucune fiche, aucune préparation, aucune molécule, aucun énoncé public ne porte cette graphie.";
export const AUCUNE_FICHE = "Aucune fiche, aucune préparation, aucune molécule, aucun énoncé public ne porte cette graphie.";

export interface FormeTrouvee {
  colonne: ColonneDeForme;
  libelle: string;
  graphie: string;
  ecritures: Ecriture[];
  langue: string;
}
export interface ResultatDeRecherche extends ObjetNomme {
  /** « matière (fiche plante) », « espèce », « préparation »… */
  nature: string;
  trouvees: FormeTrouvee[];
  /** Les formes trouvées au-delà de celles qui sont rendues. */
  autres: number;
}
export interface GroupeDeResultats {
  cle: string;
  libelle: string;
  /** Tous ceux du groupe ; `resultats` n'en rend que les premiers. */
  total: number;
  resultats: ResultatDeRecherche[];
}
export interface Recherche {
  /** La graphie reçue, sans ses espaces de bord. */
  q: string;
  ecritures: Ecriture[];
  regle: string;
  /** Les résultats de la base qui portent la graphie comme mot ou comme début de mot (tous, sans lettre latine). */
  total: number;
  groupes: GroupeDeResultats[];
  /** Lettres latines : ceux dont aucune forme ne la porte autrement que dans un mot plus long. Jamais additionnés à `total`. */
  dansUnMotPlusLong: { total: number; groupes: GroupeDeResultats[] };
  /** Parcours 3 : les mots du corpus, à part, jamais additionnés à la base. Absent si le corpus est indisponible. */
  mots?: MotsTrouves;
  /** Le jeu local privé, à part : jamais compté. Absent sans la variable. */
  jeuLocal?: FormePrivee[];
}

// ——— Le jeu local privé ———

export const TITRE_DU_JEU_LOCAL = "jeu local privé (non publié)";
export const FORMAT_DES_FORMES = "perfumum-formes/1";

/** Une ligne du fichier, telle qu'écrite. */
export interface FormePrivee {
  graphie: string;
  /** Écrite dans le fichier ; à défaut, détectée (`detectee`). */
  ecriture: string;
  detectee: boolean;
  langue: string | null;
  translitteration: string | null;
  sens: string | null;
  traduction: { texte: string | null; auteur: string | null; statut: string | null } | null;
  source: { type: string | null; reference: string | null; lieu: string | null; periode: string | null } | null;
  cible: { type: string; id: number } | null;
  statut: string | null;
}
