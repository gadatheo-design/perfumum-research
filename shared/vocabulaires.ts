/**
 * Essai SKOS (29.12) : lire des vocabulaires externes depuis l'explorateur. Ce fichier porte les types, les
 * règles de comparaison d'une graphie, le chemin écrit dans l'adresse (`voc=`) et les phrases.
 *
 * Trois sortes de liens, jamais confondues : ce que la source déclare ; ce que PERFUMUM envisage (une
 * décision datée, réversible) ; ce qu'un énoncé affirme. Un lien d'un vocabulaire n'est ni une composition
 * ni une émission : aucune fonction d'ici n'en déduit une.
 */
import { contient, plierLeLatin } from "./formes";

export const PHRASE_DE_PORTEE = "Ces liens rangent des mots et des odorants. Ils ne disent ni ce qu'une matière contient, ni ce qu'elle émet, et ne remplissent aucun champ d'une fiche.";
export const PHRASE_DE_LA_GRAPHIE = "Une même graphie est un point de départ : elle n'établit pas que les concepts sont les mêmes.";

/** Écrite dans le bandeau du site d'essai ; sans elle, la page ne demande rien au serveur. */
export const MARQUE_DES_VOCABULAIRES = "vocabulaires externes";

// ——— Désigner un concept ———

/** Un concept dans l'adresse : la clé de son vocabulaire et son nom local, « flavornet:aromatic_smoke ». */
const REF = /^[a-z]{2,20}:[A-Za-z0-9_.-]{1,80}$/;
export const estUneRef = (t: string): boolean => REF.test(t);
export const CHEMIN_MAX = 12;

/** Le chemin lu dans l'adresse ; il s'arrête à la première étape qui ne se lit pas. */
export function lireChemin(t: string | null | undefined): string[] {
  const etapes = (t ?? "").split(">").slice(0, CHEMIN_MAX);
  const fin = etapes.findIndex(e => !estUneRef(e));
  return fin < 0 ? etapes : etapes.slice(0, fin);
}
export const ecrireChemin = (chemin: readonly string[]): string => chemin.join(">");

/** Le chemin après un choix ; au-delà de la longueur permise, le départ et le premier choix restent. */
export const avancer = (chemin: readonly string[], ref: string): string[] =>
  chemin[chemin.length - 1] === ref ? [...chemin] : chemin.length < CHEMIN_MAX ? [...chemin, ref] : [...chemin.slice(0, 2), ...chemin.slice(3), ref];

// ——— Chercher des lettres ———

export const REGLES = ["chaîne identique", "forme entière, casse ignorée", "forme entière, casse et accents ignorés", "translittération", "fragment"] as const;
export type Regle = (typeof REGLES)[number];
export const DIRE_LA_REGLE: Readonly<Record<Regle, string>> = {
  "chaîne identique": "le libellé est exactement la graphie cherchée",
  "forme entière, casse ignorée": "le libellé entier, majuscules et minuscules confondues",
  "forme entière, casse et accents ignorés": "le libellé entier, une fois ôtés la casse et les accents des lettres latines : une ressemblance d'écriture, pas un synonyme",
  "translittération": "le libellé entier égale une translittération déjà écrite dans un registre de PERFUMUM",
  fragment: "les lettres se suivent quelque part dans le libellé, même au milieu d'un autre mot",
};

const enMinuscules = (t: string) => t.normalize("NFC").toLowerCase();

/** La première règle, de la plus stricte à la plus large, par laquelle `libelle` répond à `q` ; null sinon. */
export function regleDe(libelle: string, q: string, translitterations: readonly string[] = []): Regle | null {
  if (!q.trim()) return null;
  if (libelle === q) return "chaîne identique";
  if (enMinuscules(libelle) === enMinuscules(q)) return "forme entière, casse ignorée";
  if (plierLeLatin(libelle) === plierLeLatin(q)) return "forme entière, casse et accents ignorés";
  if (translitterations.some(t => t.trim() && plierLeLatin(t.trim()) === plierLeLatin(libelle))) return "translittération";
  return contient(libelle, q) ? "fragment" : null;
}

// ——— Lire un concept ———

export interface Libelle {
  texte: string;
  /** Null : le fichier ne dit pas la langue. */
  langue: string | null;
  sorte: "préféré" | "alternatif";
}

export const LANGUE_DE_LECTURE = "fr";
/** Le libellé à montrer : préféré en français, sinon en anglais, sinon le premier ; `repli` dit que ce n'est pas du français. */
export function libelleAMontrer(libelles: readonly Libelle[]): (Libelle & { repli: boolean }) | null {
  const preferes = libelles.filter(l => l.sorte === "préféré");
  const choisi = preferes.find(l => l.langue === LANGUE_DE_LECTURE) ?? preferes.find(l => l.langue === "en") ?? preferes[0] ?? libelles[0];
  return choisi ? { ...choisi, repli: choisi.langue !== LANGUE_DE_LECTURE } : null;
}

/** Où une affirmation est écrite : le fichier, sa ligne, à la révision gardée. */
export interface Provenance {
  fichier: string;
  ligne: number;
  adresse: string;
}

export interface ConceptCourt {
  ref: string;
  uri: string;
  vocabulaire: string;
  /** Ce que range ce vocabulaire : un objet ou une matière, un geste, un descripteur… */
  nature: string;
  libelle: (Libelle & { repli: boolean }) | null;
  /** Les parents directs, en clair : « Aromatic ». */
  parents: string[];
}

export type Sens = "sortant" | "entrant";
/** Un lien déclaré par la source, dans le sens où elle l'écrit ; `aussi` : la même relation, écrite à l'inverse. */
export interface LienDeclare {
  sens: Sens;
  /** « skos:related ». */
  verbe: string;
  uri: string;
  /** Null : la cible n'est dans aucun fichier ouvert. */
  concept: ConceptCourt | null;
  provenance: Provenance;
  aussi: Provenance | null;
  /** Le lien est contredit par la source elle-même : gardé, mais on ne le suit pas. */
  suspension: { motif: string; auteur: string; date: string } | null;
}

export interface FicheConcept extends ConceptCourt {
  schema: string | null;
  revision: string;
  droits: string;
  source: Provenance;
  libelles: Libelle[];
  definitions: Array<{ texte: string; langue: string | null }>;
  liens: LienDeclare[];
  /** Les identifiants d'une substance, tels que la source les écrit. */
  identifiants: { cas: string | null; qid: string | null };
  /** Le même numéro final, dans d'autres vocabulaires : d'autres concepts. */
  memeNumero: ConceptCourt[];
  /** Le même mot, forme entière, ailleurs dans la sélection. */
  memeMot: FicheComparee[];
}
export interface FicheComparee extends ConceptCourt {
  definition: string | null;
  droits: string;
  regle: Regle;
  libelleTrouve: Libelle;
}

export const DIRE_LE_VERBE: Readonly<Record<string, string>> = {
  "skos:broader": "est rangé sous",
  "skos:narrower": "range sous lui",
  "skos:related": "est associé à",
  "skos:closeMatch": "est proche de (déclaré par la source)",
  "skos:exactMatch": "est équivalent à (déclaré par la source)",
  "owl:sameAs": "est la même chose que (déclaré par la source)",
  "skos:member": "a pour membre",
};

// ——— Garder un mot d'un classement à l'autre ———

export interface Repartition<T> {
  conserves: T[];
  apparus: T[];
  quittes: T[];
}
export function repartir<T>(avant: readonly T[], apres: readonly T[], cle: (x: T) => string): Repartition<T> {
  const [a, b] = [new Set(avant.map(cle)), new Set(apres.map(cle))];
  return { conserves: apres.filter(x => a.has(cle(x))), apparus: apres.filter(x => !a.has(cle(x))), quittes: avant.filter(x => !b.has(cle(x))) };
}
export interface Passage {
  /** Null : les deux concepts ne portent pas le même mot. */
  mot: string | null;
  de: ConceptCourt;
  vers: ConceptCourt;
  /** Les voisins que la source déclare, comparés par URI. */
  voisins: Repartition<ConceptCourt>;
  /** Calculé : les autres descripteurs de ces voisins, comparés par leur mot. Deux concepts différents peuvent porter le même. */
  mots: Repartition<string>;
}

// ——— L'identité d'une fiche locale ———

export type EtatDIdentite = "vérifiée" | "contredite" | "nom seulement";
export interface Preuve {
  propriete: "CAS" | "Wikidata";
  fiche: string | null;
  source: string | null;
  accord: boolean | null;
}
export interface Identite {
  etat: EtatDIdentite;
  preuves: Preuve[];
}
const net = (t: string | null | undefined) => t?.trim() || null;
const qidDe = (t: string | null | undefined) => net(t)?.match(/Q\d+$/)?.[0] ?? null;
/** Un identifiant qui concorde, aucun qui contredit : vérifiée. Le nom ne suffit jamais. */
export function comparerLIdentite(fiche: { cas: string | null; qid: string | null }, source: { cas: string | null; qid: string | null }): Identite {
  const preuve = (propriete: Preuve["propriete"], a: string | null, b: string | null): Preuve => ({ propriete, fiche: a, source: b, accord: a && b ? a === b : null });
  const preuves = [preuve("CAS", net(fiche.cas), net(source.cas)), preuve("Wikidata", qidDe(fiche.qid), qidDe(source.qid))];
  return { etat: preuves.some(p => p.accord === false) ? "contredite" : preuves.some(p => p.accord) ? "vérifiée" : "nom seulement", preuves };
}

export interface FicheLocale {
  id: number;
  nom: string;
  adresse: string;
  identite: Identite;
}
export interface DepartDUneMolecule {
  concept: ConceptCourt;
  identite: Identite;
}

// ——— Les décisions de rapprochement ———

export const FORMAT_DES_RAPPROCHEMENTS = "perfumum-rapprochements/1";
export const SENS_DU_RAPPROCHEMENT = ["de l'emploi vers le concept", "du concept vers l'emploi", "réciproque"] as const;
export const LIENS_DU_RAPPROCHEMENT = ["glose", "équivalent approximatif", "rapprochement fonctionnel", "skos:closeMatch", "skos:exactMatch"] as const;
export const STATUTS_DU_RAPPROCHEMENT = ["proposé", "retenu", "suspendu", "retiré"] as const;

/** Ce que PERFUMUM envisage entre un emploi local et un concept ; sans cible, la mention reste. */
export interface Rapprochement {
  id: string;
  emploi: { type: string; id: string | null; graphie: string; langue: string | null; source: string | null };
  cible: string | null;
  sens: (typeof SENS_DU_RAPPROCHEMENT)[number] | null;
  lien: (typeof LIENS_DU_RAPPROCHEMENT)[number] | null;
  portee: string;
  /** Ce qui reste inconnu et ne doit pas être rempli par le rapprochement. */
  inconnu: string | null;
  auteur: string;
  date: string;
  motif: string;
  statut: (typeof STATUTS_DU_RAPPROCHEMENT)[number];
  /** La révision du vocabulaire lue pour décider ; null sans cible. */
  revision: string | null;
}
/** Un lien écrit par la source et contredit par elle : gardé, montré, jamais suivi. */
export interface LienSuspendu {
  sujet: string;
  verbe: string;
  cible: string;
  auteur: string;
  date: string;
  motif: string;
  revision: string;
}

const texte = (v: unknown): string | null => (typeof v === "string" && v.trim() ? v : null);
/**
 * Lit une décision, ou dit pourquoi elle est refusée. `closeMatch` et `exactMatch` sont symétriques
 * (SKOS, règle S44) : une glose qui ne vaut que dans un sens ne s'écrit pas ainsi.
 */
export function lireRapprochement(v: unknown): { lu: Rapprochement } | { refus: string } {
  const o = (v && typeof v === "object" ? v : {}) as Record<string, unknown>;
  const e = (o.emploi && typeof o.emploi === "object" ? o.emploi : {}) as Record<string, unknown>;
  const dans = <T extends string>(l: readonly T[], x: unknown) => ((l as readonly unknown[]).includes(x) ? (x as T) : null);
  const [id, graphie, portee, auteur, date, motif] = [texte(o.id), texte(e.graphie), texte(o.portee), texte(o.auteur), texte(o.date), texte(o.motif)];
  if (!id) return { refus: "une décision n'a pas d'identifiant" };
  const manque = Object.entries({ "emploi.graphie": graphie, portee, auteur, date, motif }).find(([, x]) => !x);
  if (manque) return { refus: `${id} : « ${manque[0]} » manque` };
  const [cible, sens, lien, statut, revision] = [texte(o.cible), dans(SENS_DU_RAPPROCHEMENT, o.sens), dans(LIENS_DU_RAPPROCHEMENT, o.lien), dans(STATUTS_DU_RAPPROCHEMENT, o.statut), texte(o.revision)];
  if (!statut) return { refus: `${id} : statut inconnu` };
  if (cible && (!sens || !lien || !revision)) return { refus: `${id} : une cible demande un sens, un lien et une révision` };
  if (!cible && (o.sens || o.lien)) return { refus: `${id} : un sens ou un lien sans cible` };
  if (lien?.startsWith("skos:") && sens !== "réciproque") return { refus: `${id} : ${lien} est symétrique, et le sens écrit ne l'est pas` };
  return { lu: { id, emploi: { type: texte(e.type) ?? "mention", id: texte(e.id), graphie: graphie!, langue: texte(e.langue), source: texte(e.source) }, cible, sens, lien, portee: portee!, inconnu: texte(o.inconnu), auteur: auteur!, date: date!, motif: motif!, statut, revision } };
}

// ——— Ce que le serveur rend ———

export interface VocabulaireOuvert {
  cle: string;
  titre: string;
  nature: string;
  revision: string;
  droits: string;
  concepts: number;
  libelles: number;
  /** Il ne sert qu'à résoudre des renvois : la recherche ne le lit pas. */
  renvoisSeulement: boolean;
}
export interface ResultatDansLesVocabulaires {
  q: string;
  /** D'où viennent les translittérations essayées. */
  translitterations: Array<{ texte: string; source: string }>;
  regles: Array<{ regle: Regle; total: number; concepts: Array<ConceptCourt & { libelleTrouve: Libelle }> }>;
  vocabulaires: string[];
  rapprochements: RapprochementMontre[];
}
export type RapprochementMontre = Rapprochement & { concept: ConceptCourt | null };
