/**
 * Lot N4c : des propositions entre les énoncés de Ted et les fiches du site, par le nom contenu.
 *
 * Le générateur du lot L2 (./rapprochements.ts) ne propose qu'à égalité : le champ entier, ou
 * une parenthèse, doit être le nom de la fiche. Ici, un nom suffit s'il est écrit dans le champ,
 * en mots entiers (« … , linalol, myrcène … »). Pour chaque énoncé et chaque champ (sujet, objet) :
 *
 *   1. un champ déjà relié (<champ>_ref_id) ou qui a un rapprochement accepté est passé ;
 *   2. le type du côté se lit dans type_relation : Taxon → les binômes des plantes, Molécule →
 *      les noms de molécules, Contexte (ou Lieu-période) → les lieux-périodes ; Entrée, Terme ou
 *      sans type → rien (les articles ont leurs liens ; les titres des termes et des thèmes sont
 *      de longues phrases) ;
 *   3. le texte est normalisé comme par normaliserTitre (accents, casse, ponctuation) ; un nom
 *      est « contenu » s'il apparaît en mots entiers ; de deux noms qui se chevauchent, seul le
 *      plus long reste ;
 *   4. les noms : le binôme d'une plante (deux mots, trois pour un hybride ; ni le genre seul, ni
 *      « sp. »), qui vise la fiche d'espèce, sinon une fiche publique non rattachée, jamais une
 *      matière, une variété ni une fiche masquée ; le nom ou le nom anglais d'une molécule (4
 *      lettres au moins ; toutes les fiches de ce nom, côte à côte ; pas les synonymes PubChem) ;
 *      le nom d'un lieu-période, et ce nom sans sa parenthèse ;
 *   5. au plus 5 propositions par champ, dans l'ordre du texte ; l'indice dit ce qui reste ;
 *   6. chaque proposition entre par INSERT IGNORE (méthode « nom contenu », statut « Candidate ») :
 *      une paire déjà proposée, rejetée comprise, ne l'est jamais deux fois, et elle est comptée à
 *      part.
 *
 * Lot N4e, côté Molécule seulement (binômes et lieux-périodes gardent la règle ci-dessus) : un nom
 * de molécule ne se trouve qu'en mots chimiques entiers (motsChimiques, chercherMolecules) :
 * tirets, parenthèses, crochets et virgules à l'intérieur d'un mot en font partie ; des
 * descripteurs en tête (stéréo, puis une lettre grecque) s'enlèvent avant la comparaison ; la
 * lettre grecque fait partie du nom (α = alpha…) ; une fiche à descripteur stéréo n'est visée que
 * si le texte porte le même, et la plus précise l'emporte ; ni un dérivé, ni un isomère nommé par
 * une lettre, ni un nom précédé d'un substituant écrit à part. Le --liste montre aussi les
 * propositions « nom contenu » encore en attente que cette règle ne ferait plus, avec leur raison.
 *
 * Rien n'est accepté d'office : Ted décide dans /admin/sources/rapprochements. Le texte des
 * énoncés ne sort que dans le --liste du script (deploy/nettoyage/n4c-propositions.mjs).
 */
import type { PoolConnection } from "mysql2/promise";
import { normaliserTitre } from "./paquet";
import {
  PROPOSITIONS_PAR_CHAMP,
  avecLeReste,
  insererProposition,
  libelleDePlante,
  typesDesCotes,
  type CibleProposee,
  type TypeObjet,
} from "./rapprochements";

type Ligne = Record<string, any>;
type Champ = "sujet" | "objet";

export const METHODE_NOM_CONTENU = "nom contenu";
/** Une molécule se cherche dans un texte libre si son nom a au moins tant de lettres. */
export const LETTRES_MIN_MOLECULE = 4;
/** Le --liste montre le texte d'un champ coupé à tant de caractères. */
export const TEXTE_MAX = 120;
const CHAMPS: Champ[] = ["sujet", "objet"];

// ── Les noms ─────────────────────────────────────────────────────────────────

type Entree = { nom: string; forme: string; mots: string[]; cibles: CibleProposee[]; masquees: number[]; sansEspece: number[] };
export type NomTrouve = { nom: string; forme: string; debut: number; fin: number; cibles: CibleProposee[]; masquees: number[]; sansEspece: number[] };

/** Les noms cherchés, rangés par leur premier mot (forme normalisée). */
export class IndexDeNoms {
  readonly parPremierMot = new Map<string, Entree[]>();
  private readonly parForme = new Map<string, Entree>();

  private entree(nom: string, forme: string): Entree | null {
    if (forme.length < 2) return null;
    let e = this.parForme.get(forme);
    if (!e) {
      e = { nom, forme, mots: forme.split(" "), cibles: [], masquees: [], sansEspece: [] };
      this.parForme.set(forme, e);
      const l = this.parPremierMot.get(e.mots[0]) ?? [];
      l.push(e);
      this.parPremierMot.set(e.mots[0], l);
    }
    return e;
  }

  /** Un nom qui vise une fiche ; la forme est normalisée par défaut. */
  ajouter(nom: string, cible: CibleProposee, forme = normaliserTitre(nom)) {
    const e = this.entree(nom, forme);
    if (e && !e.cibles.some(c => c.table === cible.table && c.id === cible.id)) e.cibles.push(cible);
  }

  /** Un binôme qui ne vise aucune fiche proposable : connu seulement d'une fiche masquée, ou d'une matière ou d'une variété. */
  noter(nom: string, forme: string, quoi: "masquees" | "sansEspece", ids: number[]) {
    const e = this.entree(nom, forme);
    if (e) for (const id of ids) if (!e[quoi].includes(id)) e[quoi].push(id);
  }
}

export const indexDeNoms = () => new IndexDeNoms();

/**
 * Les noms de l'index écrits dans un texte, en mots entiers, dans l'ordre du texte, chacun une
 * fois. Quand deux noms se chevauchent, le plus long reste (« acétate de linalyle », pas
 * « linalyle ») ; à longueur égale, le premier.
 */
export function nomsContenus(texte: string | null | undefined, index: IndexDeNoms): NomTrouve[] {
  const mots = normaliserTitre(texte).split(" ").filter(Boolean);
  const tous: NomTrouve[] = [];
  for (let i = 0; i < mots.length; i++) {
    for (const e of index.parPremierMot.get(mots[i]) ?? []) {
      if (i + e.mots.length > mots.length) continue;
      let egal = true;
      for (let k = 1; k < e.mots.length && egal; k++) egal = mots[i + k] === e.mots[k];
      if (egal) tous.push({ nom: e.nom, forme: e.forme, debut: i, fin: i + e.mots.length, cibles: e.cibles, masquees: e.masquees, sansEspece: e.sansEspece });
    }
  }
  tous.sort((a, b) => b.fin - b.debut - (a.fin - a.debut) || a.debut - b.debut);
  const gardes: NomTrouve[] = [];
  for (const t of tous) if (!gardes.some(g => t.debut < g.fin && g.debut < t.fin)) gardes.push(t);
  gardes.sort((a, b) => a.debut - b.debut);
  const vus = new Set<string>();
  return gardes.filter(g => (vus.has(g.forme) ? false : (vus.add(g.forme), true)));
}

/** Une molécule se cherche dans un texte libre si son nom a au moins 4 lettres (« THC » non). */
export const assezDeLettres = (nom: unknown) => (normaliserTitre(nom).match(/\p{L}/gu) ?? []).length >= LETTRES_MIN_MOLECULE;

/** Ce qui suit un genre sans être une épithète. */
const PAS_UNE_EPITHETE = new Set(["sp", "spp", "ssp", "subsp", "var", "cf", "aff", "sect", "ser", "nothosubsp", "forma", "cv", "x", "des", "del", "les", "the", "and", "aux", "sur"]);
const estGenre = (m: string | undefined) => !!m && /^\p{Lu}\p{Ll}+$/u.test(m);
const estEpithete = (m: string | undefined) =>
  !!m && /^\p{Ll}[\p{Ll}-]*\p{Ll}$/u.test(m) && m.replace(/-/g, "").length >= 3 && !PAS_UNE_EPITHETE.has(m);

/**
 * Le binôme d'un nom latin : genre et épithète (« Zorbalia fictiva L. » → « Zorbalia
 * fictiva ») ; un hybride compte trois mots (« Mentha x piperita »), cherché écrit « x » ou
 * « × » (normaliserTitre efface le « × »). Ni le genre seul, ni « sp. », ni un nom qui n'est pas
 * latin : null.
 */
export function binomeDe(latin: string | null | undefined): { ecrit: string; formes: string[] } | null {
  if (!latin) return null;
  let mots = String(latin).replace(/×/g, " × ").trim().split(/\s+/).filter(Boolean);
  if (mots[0] === "×") mots = mots.slice(1); // nothogenre
  const [genre, deuxieme, troisieme] = mots;
  if (!estGenre(genre)) return null;
  if (deuxieme === "x" || deuxieme === "×") {
    if (!estEpithete(troisieme)) return null;
    return {
      ecrit: `${genre} ${deuxieme} ${troisieme}`,
      formes: [...new Set([normaliserTitre(`${genre} x ${troisieme}`), normaliserTitre(`${genre} ${troisieme}`)])],
    };
  }
  if (!estEpithete(deuxieme)) return null;
  const ecrit = `${genre} ${deuxieme}`;
  return { ecrit, formes: [normaliserTitre(ecrit)] };
}

/** Les fiches trouvées dans un champ, dans l'ordre du texte, chacune une fois, coupées au plafond. */
export function repartirAuPlafond(trouves: NomTrouve[], plafond = PROPOSITIONS_PAR_CHAMP) {
  const toutes: Array<{ nom: string; forme: string; cible: CibleProposee }> = [];
  for (const t of trouves) {
    for (const cible of t.cibles) {
      if (!toutes.some(x => x.cible.table === cible.table && x.cible.id === cible.id)) toutes.push({ nom: t.nom, forme: t.forme, cible });
    }
  }
  return { gardees: toutes.slice(0, plafond), nonProposees: toutes.slice(plafond), reste: Math.max(0, toutes.length - plafond), trouvees: toutes.length };
}

/** « "<nom>" dans le sujet », et ce qui reste au-delà du plafond. */
export const indiceNomContenu = (nom: string, champ: Champ, reste: number) =>
  avecLeReste(`"${nom}" dans ${champ === "sujet" ? "le sujet" : "l'objet"}`, reste);

// ── Les molécules : des noms chimiques entiers (lot N4e) ────────────────────

/**
 * Pourquoi un nom de molécule trouvé n'est pas proposé, ou pourquoi une proposition en attente
 * ne serait plus faite par la règle actuelle.
 */
export const RAISONS_HORS_REGLE = {
  coupe: "mot chimique coupé : le nom n'est qu'une partie d'un nom chimique plus long",
  descripteurAbsent: "descripteur stéréo absent du texte",
  descripteurDifferent: "descripteur stéréo différent",
  grecqueDifferente: "lettre grecque différente",
  plusPrecise: "une fiche plus précise l'emporte",
  plusLong: "un nom plus long l'emporte",
  derive: "dérivé : le nom est suivi d'un mot de dérivé (acétate, oxyde, ester…)",
  isomere: "isomère nommé par une lettre",
  substituant: "substituant écrit à part : le nom est précédé d'un mot en « yl », « yle » ou « oyl »",
  fiche: "fiche absente, ou sans ce nom",
  masquee: "fiche masquée du site public",
  introuvable: "le nom de la fiche ne se trouve plus dans le champ",
  autre: "la règle actuelle ne la propose plus sur ce champ",
} as const;
export type RaisonHorsRegle = (typeof RAISONS_HORS_REGLE)[keyof typeof RAISONS_HORS_REGLE];

/** Un mot du texte, coupé aux espaces, aux apostrophes et aux barres obliques. */
export type MotChimique = {
  /** Le mot tel qu'écrit, sans la ponctuation qui l'entoure. */
  mot: string;
  /** Les descripteurs stéréo en tête, normalisés (« (-) », « d », « trans »…). */
  stereo: string[];
  /** La lettre grecque en tête, en lettre grecque (« β »), ou null. */
  grecque: string | null;
  /** Le reste du mot, normalisé (accents, casse, tirets), comparé aux noms des fiches. */
  base: string;
  /** Une ponctuation de liste (ou un signe isolé) sépare ce mot du suivant. */
  coupeApres: boolean;
};

const GRECQUES: Record<string, string> = { α: "α", alpha: "α", β: "β", beta: "β", γ: "γ", gamma: "γ", δ: "δ", delta: "δ" };
const GRECQUE = "α|β|γ|δ|alpha|beta|gamma|delta";
const RE_GRECQUE_SEULE = new RegExp(`^(?:${GRECQUE})$`, "iu");
const RE_GRECQUE_EN_TETE = new RegExp(`^(${GRECQUE})-(?=.)`, "iu");
/**
 * Un descripteur stéréo en tête, suivi d'un tiret : (+), (−), (±), (R), (S), (E), (Z), avec des
 * locants ((6E), (3Z,6E)), D, L, cis, trans ; et leurs écritures courantes : d, l, DL, et R, S, E,
 * Z sans parenthèses (« E-β-X » = « (E)-β-X »).
 */
const RE_STEREO_EN_TETE = /^(\((?:[+\-±]|\d*[RSEZrsez](?:,\d*[RSEZrsez])*)\)|[DLdl]|DL|dl|[RSEZ]|[Cc]is|CIS|[Tt]rans|TRANS)-(?=.)/u;
const PONCTUATION_DE_LISTE = /^[,;:.…]+$/u;
/** Ce qui entoure un mot sans en faire partie : ponctuation de liste, guillemets, points d'exclamation. */
const AVANT = /^[«"“„‘'`]+/u;
const APRES = /[,;:.…!?»"”’'`]+$/u;
const MOTS_DE_DERIVE = new Set(["acetate", "acetates", "oxyde", "oxydes", "oxide", "oxides", "epoxyde", "epoxydes", "epoxide", "epoxides", "ester", "esters", "glucoside", "glucosides", "glycoside", "glycosides"]);
const CONJONCTIONS = new Set(["et", "ou", "and", "or"]);

/** Accents, casse et écritures d'un même signe (tirets, moins, prime) : la forme comparée. */
function normaliserMot(mot: string): string {
  return mot
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[\u2010\u2011\u2012\u2013\u2212\uFE63\uFF0D]/g, "-")
    .replace(/[\u2032\u02B9\u00B4]/g, "'")
    .toLowerCase();
}

const occurrences = (texte: string, c: string) => texte.split(c).length - 1;

/**
 * Le mot sans la ponctuation qui l'entoure, ni les parenthèses (ou crochets) qui l'enveloppent
 * tout entier ou qu'il laisse ouvertes ; et ce qui a été retiré devant et derrière.
 */
function sansEnveloppe(mot: string): { mot: string; devant: string; derriere: string } {
  let m = mot;
  let devant = "";
  let derriere = "";
  for (let encore = true; encore && m; ) {
    encore = false;
    for (const [o, f] of [["(", ")"], ["[", "]"]] as const) {
      if (m.endsWith(f) && occurrences(m, f) > occurrences(m, o)) {
        derriere = f + derriere;
        m = m.slice(0, -1);
        encore = true;
      }
      if (m.startsWith(o) && occurrences(m, o) > occurrences(m, f)) {
        devant += o;
        m = m.slice(1);
        encore = true;
      }
      if (m.startsWith(o) && m.endsWith(f) && m.length > 2) {
        // Enveloppe tout le mot si la parenthèse ouverte au début ne se ferme qu'à la fin.
        let prof = 0;
        let toutLeMot = true;
        for (let i = 0; i < m.length - 1; i++) {
          if (m[i] === o) prof++;
          else if (m[i] === f) prof--;
          if (prof === 0) {
            toutLeMot = false;
            break;
          }
        }
        if (toutLeMot) {
          devant += o;
          derriere = f + derriere;
          m = m.slice(1, -1);
          encore = true;
        }
      }
    }
    const a = AVANT.exec(m)?.[0] ?? "";
    const z = APRES.exec(m.slice(a.length))?.[0] ?? "";
    if (a || z) {
      devant += a;
      derriere = z + derriere;
      m = m.slice(a.length, m.length - z.length);
      encore = true;
    }
  }
  return { mot: m, devant, derriere };
}

/** Les descripteurs en tête d'un mot (stéréo, puis une lettre grecque), et le reste. */
function analyserMot(mot: string): Pick<MotChimique, "stereo" | "grecque" | "base"> {
  let reste = mot;
  const stereo: string[] = [];
  for (let m = RE_STEREO_EN_TETE.exec(reste); m; m = RE_STEREO_EN_TETE.exec(reste)) {
    // Une seule écriture : « d » = « D », « R » = « (R) », « (6e) » = « (6E) » ; « cis » et « trans » en minuscules.
    const d = m[1];
    stereo.push(/^(cis|trans)$/iu.test(d) ? d.toLowerCase() : /^[RSEZ]$/u.test(d) ? `(${d})` : d.toUpperCase());
    reste = reste.slice(m[0].length);
  }
  let grecque: string | null = null;
  const g = RE_GRECQUE_EN_TETE.exec(reste);
  if (g) {
    grecque = GRECQUES[g[1].toLowerCase()] ?? null;
    reste = reste.slice(g[0].length);
  }
  return { stereo, grecque, base: normaliserMot(reste) };
}

/**
 * Le texte en mots chimiques : coupé aux espaces, aux apostrophes et aux barres obliques ; chaque
 * mot perd la ponctuation de liste qui l'entoure et les parenthèses qui l'enveloppent tout entier ;
 * les tirets, parenthèses, crochets et virgules qui restent à l'intérieur en font partie. Une
 * lettre grecque isolée (« β pinène ») se joint au mot qui la suit.
 */
export function motsChimiques(texte: string | null | undefined): MotChimique[] {
  // Le signe moins, le tiret insécable et le demi-cadratin s'écrivent « - » (« (−)-X » = « (-)-X »).
  const brut = String(texte ?? "")
    .replace(/[\u2010\u2011\u2012\u2013\u2212\uFE63\uFF0D]/g, "-")
    .split(/[\s'’ʼ/]+/u);
  const mots: MotChimique[] = [];
  const COUPE = /[,;:.…!?]/u;
  for (const b of brut) {
    if (!b) continue;
    const { mot, devant, derriere } = sansEnveloppe(b);
    if (!mot || !/[\p{L}\p{N}]/u.test(mot)) {
      // Un signe isolé (« ; », « — », « & ») sépare ce qui l'entoure.
      if (mots.length) mots[mots.length - 1].coupeApres = true;
      continue;
    }
    if (COUPE.test(devant) && mots.length) mots[mots.length - 1].coupeApres = true;
    mots.push({ mot, ...analyserMot(mot), coupeApres: COUPE.test(derriere) });
  }
  // Une lettre grecque isolée se joint au mot qui la suit (« β pinène » = « β-pinène »).
  const joints: MotChimique[] = [];
  for (let i = 0; i < mots.length; i++) {
    const m = mots[i];
    const suivant = mots[i + 1];
    if (RE_GRECQUE_SEULE.test(m.mot) && !m.coupeApres && suivant && !suivant.grecque && /^\p{L}/u.test(suivant.mot)) {
      joints.push({ ...suivant, mot: `${m.mot}-${suivant.mot}`, stereo: [...m.stereo, ...suivant.stereo], grecque: GRECQUES[m.mot.toLowerCase()] });
      i++;
    } else joints.push(m);
  }
  return joints;
}

/** Les mots d'un nom de fiche ; « X β » (lettre grecque à la fin) vaut « β-X ». */
function motsDuNom(nom: string): MotChimique[] {
  const mots = motsChimiques(nom);
  const dernier = mots[mots.length - 1];
  if (mots.length >= 2 && RE_GRECQUE_SEULE.test(dernier.mot) && !mots[mots.length - 2].grecque) {
    const avant = mots[mots.length - 2];
    return [...mots.slice(0, -2), { ...avant, mot: `${dernier.mot}-${avant.mot}`, grecque: GRECQUES[dernier.mot.toLowerCase()] }];
  }
  return mots;
}

/** La forme d'un nom : ses descripteurs et sa base, mot par mot ; deux fiches de même forme vont ensemble. */
const formeDe = (mots: MotChimique[]) =>
  mots.map(m => [...m.stereo, ...(m.grecque ? [m.grecque] : []), m.base].join("-")).join(" ");

type EntreeMolecule = { nom: string; forme: string; mots: MotChimique[]; cibles: CibleProposee[] };

/** Les noms de molécules cherchés, rangés par la base de leur premier mot. */
export class IndexDeMolecules {
  readonly parPremiereBase = new Map<string, EntreeMolecule[]>();
  private readonly parForme = new Map<string, EntreeMolecule>();

  /** Un nom qui vise une fiche. */
  ajouter(nom: string, cible: CibleProposee) {
    const mots = motsDuNom(nom);
    if (!mots.length) return;
    const forme = formeDe(mots);
    let e = this.parForme.get(forme);
    if (!e) {
      e = { nom, forme, mots, cibles: [] };
      this.parForme.set(forme, e);
      const l = this.parPremiereBase.get(mots[0].base) ?? [];
      l.push(e);
      this.parPremiereBase.set(mots[0].base, l);
    }
    if (!e.cibles.some(c => c.table === cible.table && c.id === cible.id)) e.cibles.push(cible);
  }
}

export const indexDeMolecules = () => new IndexDeMolecules();

/** Un nom de molécule trouvé mais non proposé, et pourquoi. */
export type MoleculeEcartee = { nom: string; cible: CibleProposee; debut: number; raison: RaisonHorsRegle };

/**
 * Une fiche face aux mots du texte à sa place : sa précision (100 par lettre grecque commune, 1
 * par descripteur stéréo commun), ou la raison pour laquelle elle n'est pas visée.
 */
function accordDesDescripteurs(e: EntreeMolecule, texte: MotChimique[], aLaPlace: EntreeMolecule[]): number | RaisonHorsRegle {
  let precision = 0;
  for (let k = 0; k < e.mots.length; k++) {
    const m = e.mots[k];
    const t = texte[k];
    if (m.grecque && m.grecque !== t.grecque) return RAISONS_HORS_REGLE.grecqueDifferente;
    // « β-X » ne vise « X » que si aucune fiche « β-X » n'est à cette place.
    if (!m.grecque && t.grecque && aLaPlace.some(x => x.mots[k].grecque === t.grecque)) return RAISONS_HORS_REGLE.plusPrecise;
    if (m.grecque) precision += 100;
    for (const d of m.stereo) {
      if (!t.stereo.includes(d)) return t.stereo.length ? RAISONS_HORS_REGLE.descripteurDifferent : RAISONS_HORS_REGLE.descripteurAbsent;
      precision++;
    }
  }
  return precision;
}

/**
 * Les noms de molécules écrits dans un texte, en mots chimiques entiers (lot N4e), dans l'ordre
 * du texte, chacun une fois ; et ceux qui sont trouvés mais écartés, avec leur raison.
 *
 * 1. un nom couvre des mots entiers (descripteurs en tête enlevés), sans ponctuation de liste
 *    entre ses mots ; de deux noms qui se chevauchent, le plus long reste ;
 * 2. à une même place : une fiche à lettre grecque n'est visée que si le texte porte la même ; un
 *    texte « β-X » vise une fiche « X » seulement si aucune fiche « β-X » n'est à cette place ;
 *    une fiche à descripteur stéréo n'est visée que si le texte porte le même ; la plus précise
 *    l'emporte (même lettre grecque, puis le plus de descripteurs en commun) ;
 * 3. ni un dérivé (suivi d'acétate, oxyde, ester…), ni un isomère (suivi d'une majuscule seule),
 *    ni un nom précédé d'un mot en « yl », « yle » ou « oyl » sans ponctuation de liste entre eux.
 */
export function chercherMolecules(texte: string | null | undefined, index: IndexDeMolecules): { trouves: NomTrouve[]; ecartes: MoleculeEcartee[] } {
  const mots = motsChimiques(texte);
  const ecartes: MoleculeEcartee[] = [];
  const ecarter = (e: EntreeMolecule, debut: number, raison: RaisonHorsRegle) => {
    for (const cible of e.cibles) ecartes.push({ nom: e.nom, cible, debut, raison });
  };

  // 1. Les places : une suite de mots dont les bases sont celles d'un nom.
  type Place = { debut: number; fin: number; entrees: EntreeMolecule[] };
  const places = new Map<string, Place>();
  for (let i = 0; i < mots.length; i++) {
    for (const e of index.parPremiereBase.get(mots[i].base) ?? []) {
      const n = e.mots.length;
      if (i + n > mots.length) continue;
      let egal = true;
      for (let k = 1; k < n && egal; k++) egal = mots[i + k].base === e.mots[k].base && !mots[i + k - 1].coupeApres;
      if (!egal) continue;
      const cle = `${i}:${i + n}`;
      const p = places.get(cle) ?? { debut: i, fin: i + n, entrees: [] };
      p.entrees.push(e);
      places.set(cle, p);
    }
  }
  const parLongueur = [...places.values()].sort((a, b) => b.fin - b.debut - (a.fin - a.debut) || a.debut - b.debut);
  const gardees: Place[] = [];
  for (const p of parLongueur) {
    const plusLongue = gardees.find(g => p.debut < g.fin && g.debut < p.fin);
    if (plusLongue) for (const e of p.entrees) ecarter(e, p.debut, RAISONS_HORS_REGLE.plusLong);
    else gardees.push(p);
  }
  gardees.sort((a, b) => a.debut - b.debut);

  const trouves: NomTrouve[] = [];
  const vus = new Set<string>();
  for (const p of gardees) {
    const texteDeLaPlace = mots.slice(p.debut, p.fin);
    // 2. Lettre grecque et descripteurs stéréo, mot par mot.
    const visables: Array<{ e: EntreeMolecule; precision: number }> = [];
    for (const e of p.entrees) {
      const r = accordDesDescripteurs(e, texteDeLaPlace, p.entrees);
      if (typeof r === "string") ecarter(e, p.debut, r);
      else visables.push({ e, precision: r });
    }
    const meilleure = Math.max(-1, ...visables.map(v => v.precision));
    for (const v of visables) if (v.precision < meilleure) ecarter(v.e, p.debut, RAISONS_HORS_REGLE.plusPrecise);
    const retenues = visables.filter(v => v.precision === meilleure).map(v => v.e);
    if (!retenues.length) continue;

    // 3. Dérivé, isomère, substituant écrit à part.
    const apres = p.fin < mots.length && !mots[p.fin - 1].coupeApres ? mots[p.fin] : null;
    const avant = p.debut > 0 && !mots[p.debut - 1].coupeApres ? mots[p.debut - 1] : null;
    let raison: RaisonHorsRegle | null = null;
    if (apres && MOTS_DE_DERIVE.has(apres.base)) raison = RAISONS_HORS_REGLE.derive;
    else if (apres && /^\p{Lu}$/u.test(apres.mot)) raison = RAISONS_HORS_REGLE.isomere;
    else if (avant && !CONJONCTIONS.has(avant.base) && /(?:yl|yle|oyl)$/u.test(avant.base)) raison = RAISONS_HORS_REGLE.substituant;
    if (raison) {
      for (const e of retenues) ecarter(e, p.debut, raison);
      continue;
    }
    for (const e of retenues) {
      if (vus.has(e.forme)) continue;
      vus.add(e.forme);
      trouves.push({ nom: e.nom, forme: e.forme, debut: p.debut, fin: p.fin, cibles: e.cibles, masquees: [], sansEspece: [] });
    }
  }
  // Une fiche proposée ailleurs dans le texte n'est pas « écartée ».
  const proposees = new Set(trouves.flatMap(t => t.cibles.map(c => `${c.table}:${c.id}`)));
  return { trouves, ecartes: ecartes.filter(x => !proposees.has(`${x.cible.table}:${x.cible.id}`)) };
}

/** Les noms de molécules proposables d'un texte (voir chercherMolecules). */
export const moleculesContenues = (texte: string | null | undefined, index: IndexDeMolecules) => chercherMolecules(texte, index).trouves;

// ── Les fiches du site ───────────────────────────────────────────────────────

type Index = {
  plantes: IndexDeNoms;
  molecules: IndexDeMolecules;
  lieux: IndexDeNoms;
  masquees: Set<number>;
  /** Les noms de chaque molécule (nom, nom anglais), pour dire pourquoi une proposition ne serait plus faite. */
  nomsDesMolecules: Map<number, string[]>;
};

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

async function aLaTable(conn: PoolConnection, table: string): Promise<boolean> {
  const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table]);
  return Number(n) > 0;
}

async function aLaColonne(conn: PoolConnection, table: string, colonne: string): Promise<boolean> {
  const [{ n }] = await lignes(
    conn,
    "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    [table, colonne]
  );
  return Number(n) > 0;
}

async function lireIndex(conn: PoolConnection): Promise<Index> {
  if (!(await aLaColonne(conn, "plants", "nature"))) {
    throw new Error("plants.nature est absente : jouer d'abord la migration du lot N4 (deploy/schema/migrations/2026-12-20-lot-n4-relations.sql).");
  }
  const masquees = new Set(
    (await aLaTable(conn, "plantes_masquees")) ? (await lignes(conn, "SELECT plant_id FROM plantes_masquees")).map(r => Number(r.plant_id)) : []
  );
  const rattachees = new Set(
    (await aLaTable(conn, "plante_rattachements")) ? (await lignes(conn, "SELECT plant_id FROM plante_rattachements")).map(r => Number(r.plant_id)) : []
  );
  const ix: Index = { plantes: indexDeNoms(), molecules: indexDeMolecules(), lieux: indexDeNoms(), masquees, nomsDesMolecules: new Map() };

  // Les plantes, par binôme : la fiche d'espèce, sinon une fiche publique non rattachée.
  const parForme = new Map<string, { nom: string; fiches: Ligne[] }>();
  for (const p of await lignes(conn, "SELECT id, name, latin_name, genus, species, CAST(nature AS CHAR) AS nature FROM plants ORDER BY id")) {
    const binomes = [binomeDe(p.latin_name), p.genus && p.species ? binomeDe(`${p.genus} ${p.species}`) : null].filter(b => b !== null);
    for (const b of binomes) {
      for (const forme of b.formes) {
        const g = parForme.get(forme) ?? { nom: b.ecrit, fiches: [] };
        if (!g.fiches.some(f => f.id === p.id)) g.fiches.push(p);
        parForme.set(forme, g);
      }
    }
  }
  for (const [forme, { nom, fiches }] of parForme) {
    const especes = fiches.filter(f => f.nature === "espèce");
    const libres = fiches.filter(f => f.nature == null && !rattachees.has(Number(f.id)));
    const visibles = (l: Ligne[]) => l.filter(f => !masquees.has(Number(f.id)));
    const cibles = visibles(especes).length ? visibles(especes) : visibles(libres);
    if (cibles.length) {
      for (const f of cibles) ix.plantes.ajouter(nom, { type: "Taxon", table: "plants", id: Number(f.id), libelle: libelleDePlante(f) }, forme);
    } else if (especes.length || libres.length) {
      ix.plantes.noter(nom, forme, "masquees", [...especes, ...libres].map(f => Number(f.id)));
    } else {
      ix.plantes.noter(nom, forme, "sansEspece", fiches.map(f => Number(f.id)));
    }
  }

  // Les molécules : nom et nom anglais, 4 lettres au moins, en mots chimiques entiers (lot N4e) ;
  // pas les synonymes PubChem.
  for (const m of await lignes(conn, "SELECT id, name, name_en FROM molecules ORDER BY id")) {
    const cible: CibleProposee = { type: "Molécule", table: "molecules", id: Number(m.id), libelle: String(m.name ?? "") };
    const noms = [m.name, m.name_en].filter(nom => nom && assezDeLettres(nom)).map(nom => String(nom).trim());
    for (const nom of noms) ix.molecules.ajouter(nom, cible);
    ix.nomsDesMolecules.set(cible.id, noms);
  }

  // Les lieux-périodes : le nom, puis le nom sans sa parenthèse.
  for (const l of await lignes(conn, "SELECT id, nom FROM lieux_periodes ORDER BY id")) {
    const cible: CibleProposee = { type: "Lieu-période", table: "lieux_periodes", id: Number(l.id), libelle: String(l.nom ?? "") };
    const nom = String(l.nom ?? "").trim();
    ix.lieux.ajouter(nom, cible);
    const sans = nom.replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
    if (sans && sans !== nom) ix.lieux.ajouter(sans, cible);
  }
  return ix;
}

/** Ce qu'on cherche pour un côté, d'après son type ; null : rien n'est cherché. */
function chercheurDuCote(ix: Index, type: TypeObjet | null): ((texte: unknown) => { trouves: NomTrouve[]; ecartes: MoleculeEcartee[] }) | null {
  const parNoms = (index: IndexDeNoms) => (texte: unknown) => ({ trouves: nomsContenus(texte as string | null, index), ecartes: [] });
  if (type === "Taxon") return parNoms(ix.plantes);
  if (type === "Molécule") return texte => chercherMolecules(texte as string | null, ix.molecules); // lot N4e
  if (type === "Contexte" || type === "Lieu-période") return parNoms(ix.lieux);
  return null; // Entrée, Terme, ou un côté sans type connu
}

/**
 * Pourquoi une proposition « nom contenu » en attente ne serait plus faite sur son champ : la
 * raison d'un nom trouvé mais écarté, sinon ce que dit l'ancienne règle (mots normalisés) : si elle
 * trouve encore le nom, il n'est qu'une partie d'un mot chimique plus long.
 */
function raisonHorsRegle(ix: Index, texte: unknown, cible: CibleProposee, ecartes: MoleculeEcartee[], tableDuCote: string): RaisonHorsRegle {
  if (cible.table !== tableDuCote) return RAISONS_HORS_REGLE.autre;
  if (cible.table !== "molecules") return cible.table === "plants" && ix.masquees.has(cible.id) ? RAISONS_HORS_REGLE.masquee : RAISONS_HORS_REGLE.autre;
  const ecart = ecartes.find(e => e.cible.id === cible.id);
  if (ecart) return ecart.raison;
  const noms = ix.nomsDesMolecules.get(cible.id);
  if (!noms?.length) return RAISONS_HORS_REGLE.fiche;
  const ancien = indexDeNoms();
  for (const nom of noms) ancien.ajouter(nom, cible);
  return nomsContenus(texte as string | null, ancien).length ? RAISONS_HORS_REGLE.coupe : RAISONS_HORS_REGLE.introuvable;
}

const TABLE_DU_COTE: Partial<Record<string, string>> = { Taxon: "plants", Molécule: "molecules", Contexte: "lieux_periodes", "Lieu-période": "lieux_periodes" };

// ── Proposer ─────────────────────────────────────────────────────────────────

type OuDansLEnonce = { enonceId: number; cle: string; champ: Champ };
export type PropositionNomContenu = OuDansLEnonce & { texte: string; nom: string; forme: string; cible: CibleProposee; indice: string };
export type Justesse = { methode: string; acceptees: number; rejetees: number; enAttente: number; justesse: number | null };

type EnAttenteHorsRegle = OuDansLEnonce & { cible: CibleProposee; cibleCle: string; indice: string | null; raison: RaisonHorsRegle };

export type RapportNomContenu = {
  appliquer: boolean;
  entre: [number, number] | null;
  enonces: number;
  champs: { relies: number; acceptes: number; examines: Record<string, number>; sansRecherche: Record<string, number> };
  propositions: PropositionNomContenu[];
  dejaProposees: Array<OuDansLEnonce & { nom: string; cibleCle: string; cible: CibleProposee; statut: string; methode: string }>;
  binomesMasques: Array<OuDansLEnonce & { nom: string; fiches: number[] }>;
  binomesSansEspece: Array<OuDansLEnonce & { nom: string; fiches: number[] }>;
  plafonnes: Array<OuDansLEnonce & { trouvees: number; proposees: number; nonProposees: Array<{ nom: string; cible: CibleProposee }> }>;
  /** Les noms de molécules trouvés mais écartés par la règle du lot N4e (dérivé, descripteur…). */
  ecartees: Array<OuDansLEnonce & MoleculeEcartee>;
  /** Les propositions « nom contenu » en attente que la règle actuelle ne ferait plus (lot N4e). */
  enAttenteHorsRegle: EnAttenteHorsRegle[];
  ecrites: number;
  comptes: ReturnType<typeof compter>;
  justesse: Justesse[];
};

const plus = (o: Record<string, number>, k: string, n = 1) => {
  o[k] = (o[k] ?? 0) + n;
};

function compter(r: Omit<RapportNomContenu, "comptes" | "justesse">, sansLien: Set<number>, masquees: Set<number>) {
  const parType: Record<string, number> = {};
  const parChamp = new Map<string, number>();
  for (const p of r.propositions) {
    plus(parType, p.cible.type);
    parChamp.set(`${p.enonceId}:${p.champ}`, (parChamp.get(`${p.enonceId}:${p.champ}`) ?? 0) + 1);
  }
  const plafonnes = new Set(r.plafonnes.map(p => `${p.enonceId}:${p.champ}`));
  const enonces = new Set(r.propositions.map(p => p.enonceId));
  const dejaProposeesParStatut: Record<string, number> = {};
  for (const d of r.dejaProposees) plus(dejaProposeesParStatut, d.statut);
  const champs = [...parChamp.entries()];
  return {
    propositions: r.propositions.length,
    parType,
    parMethode: (r.propositions.length ? { [METHODE_NOM_CONTENU]: r.propositions.length } : {}) as Record<string, number>,
    champs: parChamp.size,
    surUnSujet: r.propositions.filter(p => p.champ === "sujet").length,
    surUnObjet: r.propositions.filter(p => p.champ === "objet").length,
    enonces: enonces.size,
    enoncesSansLien: [...enonces].filter(e => sansLien.has(e)).length,
    nomsDistincts: new Set(r.propositions.map(p => p.forme)).size,
    champsAUneProposition: champs.filter(([k, n]) => n === 1 && !plafonnes.has(k)).length,
    champsDeDeuxACinq: champs.filter(([k, n]) => n > 1 && !plafonnes.has(k)).length,
    champsPlafonnes: champs.filter(([k]) => plafonnes.has(k)).length,
    fichesMasqueesVisees: r.propositions.filter(p => p.cible.table === "plants" && masquees.has(p.cible.id)).length,
    termes: r.propositions.filter(p => p.cible.type === "Terme").length,
    themes: r.propositions.filter(p => p.cible.table === "thematic_axes").length,
    dejaProposeesParStatut,
  };
}

/**
 * Cherche les noms contenus dans le sujet et l'objet des énoncés et propose les fiches visées.
 * Sans `appliquer`, n'écrit rien. `entre` borne les identifiants d'énoncé (tests, essais).
 */
export async function proposerParNomContenu(
  conn: PoolConnection,
  o: { appliquer?: boolean; entre?: [number, number] | null } = {}
): Promise<RapportNomContenu> {
  const appliquer = o.appliquer === true;
  const entre = o.entre ?? null;
  const ix = await lireIndex(conn);
  const borne = entre ? " AND objet_id BETWEEN ? AND ?" : "";
  const enonces = await lignes(
    conn,
    `SELECT id, cle, sujet, objet, type_relation, sujet_ref_id, objet_ref_id FROM enonces${entre ? " WHERE id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  );
  const existantes = new Map<string, { statut: string; methode: string }>();
  const enAttente = new Map<string, Array<{ cible: CibleProposee; cibleCle: string; indice: string | null }>>();
  const acceptes = new Set<string>();
  for (const r of await lignes(
    conn,
    `SELECT objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, indice, statut, methode FROM rapprochements_proposes WHERE objet_table = 'enonces'${borne} ORDER BY id`,
    entre ?? []
  )) {
    existantes.set(`${r.objet_id}:${r.champ}:${r.cible_cle}`, { statut: String(r.statut), methode: String(r.methode) });
    if (r.statut === "Acceptée") acceptes.add(`${r.objet_id}:${r.champ}`);
    if (r.statut === "Candidate" && r.methode === METHODE_NOM_CONTENU) {
      const champ = `${r.objet_id}:${r.champ}`;
      const cible: CibleProposee = { type: r.cible_type, table: String(r.cible_cle).split(":")[0], id: Number(r.cible_id), libelle: String(r.cible_libelle ?? "") };
      enAttente.set(champ, [...(enAttente.get(champ) ?? []), { cible, cibleCle: String(r.cible_cle), indice: r.indice ?? null }]);
    }
  }

  const r: Omit<RapportNomContenu, "comptes" | "justesse"> = {
    appliquer,
    entre,
    enonces: enonces.length,
    champs: { relies: 0, acceptes: 0, examines: {}, sansRecherche: {} },
    propositions: [],
    dejaProposees: [],
    binomesMasques: [],
    binomesSansEspece: [],
    plafonnes: [],
    ecartees: [],
    enAttenteHorsRegle: [],
    ecrites: 0,
  };
  const sansLien = new Set<number>();

  if (appliquer) await conn.beginTransaction();
  try {
    for (const e of enonces) {
      const enonceId = Number(e.id);
      const types = typesDesCotes(e.type_relation);
      if (e.sujet_ref_id == null && e.objet_ref_id == null && !acceptes.has(`${enonceId}:sujet`) && !acceptes.has(`${enonceId}:objet`)) sansLien.add(enonceId);
      for (const [i, champ] of CHAMPS.entries()) {
        if (e[`${champ}_ref_id`] != null) {
          r.champs.relies++;
          continue;
        }
        if (acceptes.has(`${enonceId}:${champ}`)) {
          r.champs.acceptes++;
          continue;
        }
        const type = types[i];
        const chercher = chercheurDuCote(ix, type);
        if (!chercher) {
          plus(r.champs.sansRecherche, type ?? "sans type");
          continue;
        }
        plus(r.champs.examines, type ?? "sans type");
        const ou: OuDansLEnonce = { enonceId, cle: String(e.cle), champ };
        const { trouves, ecartes } = chercher(e[champ]);
        for (const x of ecartes) r.ecartees.push({ ...ou, ...x });
        // Les propositions en attente que la règle actuelle ne ferait plus sur ce champ.
        const visees = new Set(trouves.flatMap(t => t.cibles.map(c => `${c.table}:${c.id}`)));
        for (const a of enAttente.get(`${enonceId}:${champ}`) ?? []) {
          if (visees.has(a.cibleCle)) continue;
          r.enAttenteHorsRegle.push({ ...ou, ...a, raison: raisonHorsRegle(ix, e[champ], a.cible, ecartes, TABLE_DU_COTE[type ?? ""] ?? "") });
        }
        for (const t of trouves) {
          if (t.cibles.length) continue;
          if (t.masquees.length) r.binomesMasques.push({ ...ou, nom: t.nom, fiches: t.masquees });
          else if (t.sansEspece.length) r.binomesSansEspece.push({ ...ou, nom: t.nom, fiches: t.sansEspece });
        }
        const { gardees, nonProposees, reste, trouvees } = repartirAuPlafond(trouves);
        if (reste > 0) r.plafonnes.push({ ...ou, trouvees, proposees: gardees.length, nonProposees: nonProposees.map(n => ({ nom: n.nom, cible: n.cible })) });
        for (const g of gardees) {
          const cibleCle = `${g.cible.table}:${g.cible.id}`;
          const deja = existantes.get(`${enonceId}:${champ}:${cibleCle}`);
          if (deja) {
            r.dejaProposees.push({ ...ou, nom: g.nom, cibleCle, cible: g.cible, statut: deja.statut, methode: deja.methode });
            continue;
          }
          const indice = indiceNomContenu(g.nom, champ, reste);
          r.propositions.push({ ...ou, texte: String(e[champ] ?? ""), nom: g.nom, forme: g.forme, cible: g.cible, indice });
          if (appliquer && (await insererProposition(conn, { enonceId, champ, cible: g.cible, methode: METHODE_NOM_CONTENU, indice }))) r.ecrites++;
        }
      }
    }
    if (appliquer) await conn.commit();
  } catch (erreur) {
    if (appliquer) await conn.rollback();
    throw erreur;
  }
  return { ...r, comptes: compter(r, sansLien, ix.masquees), justesse: await justesseParMethode(conn, entre) };
}

// ── La justesse ──────────────────────────────────────────────────────────────

/**
 * Par méthode, les propositions sur les énoncés acceptées, rejetées ou en attente ; la justesse
 * est acceptées / (acceptées + rejetées), vide tant que rien n'est décidé.
 */
export async function justesseParMethode(conn: PoolConnection, entre: [number, number] | null = null): Promise<Justesse[]> {
  const rows = await lignes(
    conn,
    `SELECT methode, statut, COUNT(*) AS n FROM rapprochements_proposes
      WHERE objet_table = 'enonces'${entre ? " AND objet_id BETWEEN ? AND ?" : ""}
      GROUP BY methode, statut`,
    entre ?? []
  );
  const parMethode = new Map<string, Justesse>();
  for (const l of rows) {
    const methode = String(l.methode);
    const j = parMethode.get(methode) ?? { methode, acceptees: 0, rejetees: 0, enAttente: 0, justesse: null };
    const n = Number(l.n);
    if (l.statut === "Acceptée") j.acceptees += n;
    else if (l.statut === "Rejetée") j.rejetees += n;
    else j.enAttente += n;
    parMethode.set(methode, j);
  }
  return [...parMethode.values()]
    .map(j => ({ ...j, justesse: j.acceptees + j.rejetees ? j.acceptees / (j.acceptees + j.rejetees) : null }))
    .sort((a, b) => a.methode.localeCompare(b.methode, "fr"));
}

// ── Le --liste ───────────────────────────────────────────────────────────────

const couper = (t: unknown, max = TEXTE_MAX) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};
const liste = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "aucun";
const fiche = (c: CibleProposee) => `${c.type} ${c.table}:${c.id} ${c.libelle}`;
const ou = (x: OuDansLEnonce) => `${x.cle} · ${x.champ}`;
const pourcent = (x: number) => `${Math.round(x * 1000) / 10} %`.replace(".", ",");

/** Ce que le script affiche : pour Ted seul, dans le Shell (le texte des champs y figure). */
export function decrireNomContenu(r: RapportNomContenu): string {
  const c = r.comptes;
  const L: string[] = [];
  L.push("=== Propositions « nom contenu » : des énoncés de Ted aux fiches du site (lot N4c) ===", "");
  L.push(`Énoncés lus : ${r.enonces}${r.entre ? ` (identifiants ${r.entre[0]} à ${r.entre[1]})` : ""}.`);
  L.push(`Champs passés : reliés ${r.champs.relies}, avec un rapprochement accepté ${r.champs.acceptes}.`);
  L.push(`Champs examinés, par type du côté : ${liste(r.champs.examines)} ; sans recherche : ${liste(r.champs.sansRecherche)}.`, "");
  L.push(
    `${c.propositions} propositions ${r.appliquer ? `nouvelles (écrites : ${r.ecrites})` : "à écrire"}, statut « Candidate » ; par type : ${liste(c.parType)} ; par méthode : ${liste(c.parMethode)}.`
  );
  L.push(`  sur ${c.champs} champs (${c.surUnSujet} propositions sur un sujet, ${c.surUnObjet} sur un objet) de ${c.enonces} énoncés, dont ${c.enoncesSansLien} encore sans aucun lien ;`);
  L.push(`  ${c.nomsDistincts} noms distincts ; ${c.champsAUneProposition} champs à une seule proposition, ${c.champsDeDeuxACinq} à deux à cinq, ${c.champsPlafonnes} plafonnés à ${PROPOSITIONS_PAR_CHAMP} ;`);
  L.push(`  fiches masquées visées : ${c.fichesMasqueesVisees} ; termes : ${c.termes} ; thèmes : ${c.themes}.`, "");

  if (r.propositions.length) {
    L.push("Une ligne par proposition : énoncé · champ · nom trouvé → fiche visée ; texte du champ :");
    for (const p of r.propositions) L.push(`  ${ou(p)} · « ${p.nom} » → ${fiche(p.cible)} ; « ${couper(p.texte)} »`);
    L.push("");
  }
  L.push(`Paires déjà proposées, jamais reproposées : ${r.dejaProposees.length}${r.dejaProposees.length ? ` (${liste(c.dejaProposeesParStatut)})` : ""}.`);
  for (const d of r.dejaProposees) L.push(`  ${ou(d)} · « ${d.nom} » → ${fiche(d.cible)} : ${d.statut} (méthode « ${d.methode} »)`);
  L.push(`Binômes connus seulement par une fiche masquée, listés et non proposés : ${r.binomesMasques.length}.`);
  for (const b of r.binomesMasques) L.push(`  ${ou(b)} · « ${b.nom} » : fiche(s) ${b.fiches.join(", ")}`);
  L.push(`Binômes portés seulement par une matière ou une variété, non proposés : ${r.binomesSansEspece.length}.`);
  for (const b of r.binomesSansEspece) L.push(`  ${ou(b)} · « ${b.nom} » : fiche(s) ${b.fiches.join(", ")}`);
  L.push(`Champs plafonnés à ${PROPOSITIONS_PAR_CHAMP} propositions : ${r.plafonnes.length}.`);
  for (const p of r.plafonnes) {
    L.push(`  ${ou(p)} : ${p.trouvees} fiches trouvées, ${p.proposees} proposées ; non proposées : ${p.nonProposees.map(n => `« ${n.nom} » ${n.cible.table}:${n.cible.id}`).join(", ")}`);
  }
  const parRaison: Record<string, number> = {};
  for (const x of r.ecartees) plus(parRaison, x.raison);
  L.push(`Noms de molécules trouvés mais écartés par la règle (lot N4e) : ${r.ecartees.length}${r.ecartees.length ? ` (${liste(parRaison)})` : ""}.`);
  L.push("");
  L.push(
    `Propositions « ${METHODE_NOM_CONTENU} » en attente que la règle actuelle ne ferait plus : ${r.enAttenteHorsRegle.length}. Rien n'y est rejeté d'office : à décider dans /admin/sources/rapprochements.`
  );
  for (const h of r.enAttenteHorsRegle) L.push(`  ${ou(h)} → ${fiche(h.cible)}${h.indice ? ` (indice « ${h.indice} »)` : ""} : ${h.raison}`);
  L.push("", "Justesse par méthode (décisions de Ted ; justesse = acceptées / (acceptées + rejetées)) :");
  if (!r.justesse.length) L.push("  aucune proposition sur les énoncés.");
  for (const j of r.justesse) {
    L.push(
      `  ${j.methode} : acceptées ${j.acceptees}, rejetées ${j.rejetees}, en attente ${j.enAttente} ; justesse ${j.justesse === null ? "— (rien de décidé)" : `${pourcent(j.justesse)} (${j.acceptees} / ${j.acceptees + j.rejetees})`}`
    );
  }
  L.push("", r.appliquer ? `Écrit : ${r.ecrites} propositions « Candidate ». À décider dans /admin/sources/rapprochements, filtre « ${METHODE_NOM_CONTENU} ».` : "Rien n'a été écrit (--appliquer pour écrire).");
  return L.join("\n");
}
