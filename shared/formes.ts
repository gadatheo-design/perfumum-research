/**
 * Lot X1 : les noms donnés à un objet. Une forme est une graphie, telle qu'une colonne de la base la
 * porte, avec la source où elle se lit.
 *
 * L'écriture est détectée d'après les lettres, et la page le dit. La langue ne l'est jamais : « latin »
 * est une écriture, pas une langue ; عود s'écrit de même en arabe et en persan. Elle vaut ce que la
 * colonne dit d'elle-même (un nom latin, un nom anglais), sinon « non renseignée ».
 *
 * Le jeu local privé (JEU_LOCAL_PRIVE) est un fichier de formes que Ted dépose sur le site d'essai.
 * Il ne sort jamais de là : ni base, ni dépôt, ni adresse, ni export ordinaire.
 */
import { OBJETS } from "./objets";

export const ECRITURES = ["latine", "han", "arabe", "devanagari", "grecque", "autre"] as const;
export type Ecriture = (typeof ECRITURES)[number];

const LETTRES: ReadonlyArray<[Ecriture, RegExp]> = [
  ["latine", /\p{Script=Latin}/u],
  ["han", /\p{Script=Han}/u],
  ["arabe", /\p{Script=Arabic}/u],
  ["devanagari", /\p{Script=Devanagari}/u],
  ["grecque", /\p{Script=Greek}/u],
];

/** L'écriture de la plupart des lettres ; à égalité, celle de la première. Sans lettre : « autre ». */
export function detecterEcriture(graphie: string): Ecriture {
  const comptes = new Map<Ecriture, number>();
  for (const c of graphie) {
    if (!/\p{L}/u.test(c)) continue;
    const e = LETTRES.find(([, r]) => r.test(c))?.[0] ?? "autre";
    comptes.set(e, (comptes.get(e) ?? 0) + 1);
  }
  let gardee: Ecriture = "autre";
  let max = 0;
  for (const [e, n] of comptes) if (n > max) [gardee, max] = [e, n];
  return gardee;
}

export const LANGUE_NON_RENSEIGNEE = "non renseignée";
export const LATIN_SCIENTIFIQUE = "latin scientifique";

/** Une forme lue dans la base : relevée, ni établie ni proposée. */
export interface Forme {
  graphie: string;
  ecriture: Ecriture;
  langue: string;
  /** La colonne ou l'énoncé où elle se lit, en toutes lettres. */
  source: string;
  statut: "relevée";
  /** Où la lire à sa place : la carte d'un énoncé, la fiche source. Absent : la fiche elle-même. */
  passage: { type: string; id: number; adresse: string | null } | null;
}

export const forme = (graphie: string, langue: string, source: string, passage: Forme["passage"] = null): Forme => ({
  graphie,
  ecriture: detecterEcriture(graphie),
  langue,
  source,
  statut: "relevée",
  passage,
});

// ——— Le jeu local privé ———

export const FORMAT_DU_JEU_PRIVE = "perfumum-formes/1";
export const STATUTS_DU_JEU_PRIVE = ["établie", "proposée", "de travail"] as const;
export const MENTION_DU_JEU_PRIVE = "jeu local privé (non publié)";

export interface FormePrivee {
  graphie: string;
  ecriture: string | null;
  langue: string | null;
  translitteration: string | null;
  sens: string | null;
  traduction: { texte: string | null; auteur: string | null; statut: string | null } | null;
  source: { type: string | null; reference: string | null; lieu: string | null; periode: string | null } | null;
  cible: { type: string; id: number } | null;
  statut: (typeof STATUTS_DU_JEU_PRIVE)[number];
}

type Lu = Record<string, unknown>;
const estObjet = (v: unknown): v is Lu => typeof v === "object" && v !== null && !Array.isArray(v);

/**
 * Lit le fichier du jeu privé : la liste elle-même, ou { format, formes }. Un fichier mal formé est
 * refusé en entier. L'erreur dit le rang et le champ, jamais la valeur : elle finit dans un journal.
 */
export function lireJeuPrive(texte: string): FormePrivee[] {
  let lu: unknown;
  try {
    lu = JSON.parse(texte);
  } catch {
    throw new Error("Jeu local privé : le fichier n'est pas du JSON.");
  }
  if (estObjet(lu) && lu.format !== FORMAT_DU_JEU_PRIVE) throw new Error(`Jeu local privé : format attendu « ${FORMAT_DU_JEU_PRIVE} ».`);
  const liste = Array.isArray(lu) ? lu : estObjet(lu) ? lu.formes : null;
  if (!Array.isArray(liste)) throw new Error("Jeu local privé : une liste de formes est attendue.");
  return liste.map((v, i) => {
    const refuser = (champ: string): never => {
      throw new Error(`Jeu local privé : forme ${i + 1}, champ « ${champ} » mal formé.`);
    };
    if (!estObjet(v)) return refuser("(objet)");
    const mot = (o: Lu, cle: string, champ = cle): string | null => {
      const t = o[cle];
      if (t === undefined || t === null) return null;
      return typeof t === "string" ? t : refuser(champ);
    };
    const bloc = (cle: string): Lu | null => {
      const o = v[cle];
      if (o === undefined || o === null) return null;
      return estObjet(o) ? o : refuser(cle);
    };
    const graphie = mot(v, "graphie");
    if (!graphie?.trim() || graphie.length > 500) return refuser("graphie");
    const statut = v.statut as FormePrivee["statut"];
    if (!STATUTS_DU_JEU_PRIVE.includes(statut)) return refuser("statut");
    const cible = bloc("cible");
    if (cible && (typeof cible.type !== "string" || !OBJETS[cible.type] || !Number.isSafeInteger(cible.id) || (cible.id as number) < 1)) return refuser("cible");
    const [traduction, source] = [bloc("traduction"), bloc("source")];
    return {
      graphie,
      ecriture: mot(v, "ecriture"),
      langue: mot(v, "langue"),
      translitteration: mot(v, "translitteration"),
      sens: mot(v, "sens"),
      traduction: traduction && { texte: mot(traduction, "texte", "traduction.texte"), auteur: mot(traduction, "auteur", "traduction.auteur"), statut: mot(traduction, "statut", "traduction.statut") },
      source: source && { type: mot(source, "type", "source.type"), reference: mot(source, "reference", "source.reference"), lieu: mot(source, "lieu", "source.lieu"), periode: mot(source, "periode", "source.periode") },
      cible: cible && { type: cible.type as string, id: cible.id as number },
      statut,
    };
  });
}

/** Sans casse ni accents, pour l'écriture latine seulement ; toute autre graphie se compare telle quelle. */
export function pourComparer(t: string): string {
  return detecterEcriture(t) === "latine" ? t.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase() : t;
}
export const porteLaGraphie = (texte: string | null | undefined, q: string): boolean => !!texte && (detecterEcriture(q) === "latine" ? texte.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase() : texte).includes(pourComparer(q));

// ——— Un nom latin sans son auteur ———

const GENRE = /^×?[A-Z][a-zà-ÿë-]+$/;
const EPITHETE = /^×?[a-zà-ÿë][a-zà-ÿë-]*$/;
const RANG = /^(subsp|ssp|var|subvar|f|forma|nothosubsp|nothovar)\.$/;
const HYBRIDE = new Set(["×", "x"]);

/**
 * « Zorbalia fictiva (L.) Aut. » → « Zorbalia fictiva » ; null pour un genre seul, « sp. », ou un texte
 * qui n'est pas un nom latin. L'orthographe n'est pas corrigée : deux graphies d'une même épithète
 * restent deux noms. (La même lecture que nomSansAuteur, deploy/nettoyage/n3b-commun.mjs ; un test veille.)
 */
export function nomLatinSansAuteur(nom: string | null | undefined): string | null {
  const mots = String(nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (!GENRE.test(mots[0] ?? "")) return null;
  const garde = [mots[0]];
  for (let i = 1; i < mots.length; i++) {
    const m = mots[i];
    if (HYBRIDE.has(m)) garde.push("×");
    else if (/^(ex|et|in|sp|spp)\.?$/.test(m)) break;
    else if (EPITHETE.test(m)) garde.push(m);
    else if (RANG.test(m) && EPITHETE.test(mots[i + 1] ?? "")) garde.push(m);
    else break;
  }
  return garde.some((m, i) => i > 0 && m !== "×" && !RANG.test(m)) ? garde.join(" ") : null;
}

/** Une liste JSON de textes, telle que la base la rend (déjà décodée, ou en texte). */
export function listeDeTextes(v: unknown): string[] {
  let lu = v;
  if (typeof v === "string") {
    try {
      lu = JSON.parse(v);
    } catch {
      return v.trim() ? [v.trim()] : [];
    }
  }
  if (typeof lu === "string") return lu.trim() ? [lu.trim()] : [];
  return Array.isArray(lu) ? [...new Set(lu.filter((x): x is string => typeof x === "string").map(x => x.trim()).filter(Boolean))] : [];
}
