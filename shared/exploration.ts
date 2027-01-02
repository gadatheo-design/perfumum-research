/**
 * Lot X1 : la sélection de l'explorateur, et son adresse.
 *
 * Tout ce qu'une vue montre tient dans la sélection : le centre, les catégories, les sigles, la
 * profondeur, le rendu, l'état de lecture (shared/dessin/etat.ts, tel quel), les épingles, la date.
 * Le codec l'écrit dans la requête de l'adresse, lisible et stable ; une clé absente vaut la valeur par
 * défaut, une valeur inconnue est ignorée. L'adresse ne porte ni session, ni nom de compte.
 *
 *   ?cat=contient:sortant:molécule&sig=V,L,B&prof=2&dev=contient:sortant:molécule>contient:entrant:plante
 *   &rendu=frise&ex=t12,sH&al=recettes_nommant&masq=m<marque>,g<groupe>,t12&ep=plante:4&depuis=2026-12-20
 *
 * Le parcours 1 (25.12, soir) y ajoute la comparaison de deux fiches et ce qu'on y suit, et la fiche
 * plante d'où l'on vient quand le centre est une molécule :
 *   &cmp=plante:4|plante:5&rel=molécule&suivi=molécule:12 — &fiche=plante:4
 *
 * Le parcours 2 (27.12) y ajoute le rendu « dossier » d'une plante et « ma question », un texte libre que
 * rien n'interprète (&question=…) ; et, sans centre, la graphie cherchée : /explorer?q=…&question=…
 *
 * Le lot X2d (02.01) : le rendu par défaut dépend du centre (`renduParDefaut`) : le graphe pour une plante
 * et pour une molécule, la liste sinon. Pour elles, la liste s'écrit « rendu=liste ».
 *
 * `al` : les couches calculées allumées (éteintes par défaut). L'historique des commandes n'est pas
 * dans l'adresse : une adresse rechargée rend la même lecture, pas les pas qui y ont mené.
 */
import type { EtatDeLecture } from "./dessin/etat";
import type { SpecRelations, TypeDeCentre } from "./dessin/spec";
import { MARQUES_DE_RELATION_MAX } from "./dessin/relations";
import { rogner } from "./formes";
import { OBJETS, adresseDUnObjet, adresseOuvrable } from "./objets";
import { PROVENANCES, type Provenance } from "./provenance";

export const TYPES_DE_CENTRE = ["plante", "molécule", "article", "énoncé", "lieu-période"] as const satisfies readonly TypeDeCentre[];
export const RENDUS = ["liste", "dossier", "graphe", "frise", "portrait"] as const;
/** Les rendus que seule une fiche plante a. */
export const RENDUS_D_UNE_PLANTE = ["dossier", "portrait"] as const;
export type Rendu = (typeof RENDUS)[number];
export const rendusDe = (type: TypeDeCentre): Rendu[] => RENDUS.filter(r => type === "plante" || !(RENDUS_D_UNE_PLANTE as readonly string[]).includes(r));
/**
 * Lot X2d : le rendu sur lequel s'ouvre « Explorer les relations ». Le graphe pour une plante et pour une
 * molécule (décision de Ted du 02.01) ; la liste pour un article, un énoncé, un lieu-période. C'est la seule
 * ligne qui le dise : la sélection par défaut, l'écriture de l'adresse et l'arrivée sur un objet la lisent.
 * Une clé « rendu » absente de l'adresse vaut ce rendu-là ; tout autre s'écrit, la liste d'une plante comprise.
 */
export const renduParDefaut = (type: TypeDeCentre): Rendu => (type === "plante" || type === "molécule" ? "graphe" : "liste");

/** Les sigles d'une sélection : ceux d'un visiteur, puis ceux que seule l'administration peut cocher. */
export const SIGLES_PAR_DEFAUT: readonly Provenance[] = ["V", "L", "B", "H"];
export const SIGLES_DE_L_ADMINISTRATION: readonly Provenance[] = ["P", "N"];

export interface ASuivre {
  categorie: string;
  relation: string;
}
export interface Epingle {
  type: string;
  id: number | string;
}

/** Un objet du site, par son type et son identifiant. */
export interface Reference {
  type: string;
  id: number;
}

/** Ce que l'on compare de deux fiches : la relation est le type des objets reliés. */
export const RELATIONS_A_COMPARER = ["molécule", "plante", "article", "énoncé", "axe"] as const;
export type RelationAComparer = (typeof RELATIONS_A_COMPARER)[number];
/** Les fiches qui se comparent. */
export const TYPES_COMPARABLES = ["plante", "molécule", "article", "énoncé"] as const;
export type TypeComparable = (typeof TYPES_COMPARABLES)[number];
const RELATIONS_PAR_TYPE: Record<TypeComparable, readonly RelationAComparer[]> = {
  plante: ["molécule", "article", "énoncé"],
  "molécule": ["plante", "article", "énoncé"],
  article: ["plante", "molécule", "énoncé", "axe"],
  "énoncé": ["plante", "molécule", "article", "axe"],
};
/** Les relations que deux types ont en commun, dans l'ordre : deux fiches ne se comparent que par elles. */
export const relationsComparables = (a: string, b: string): RelationAComparer[] =>
  RELATIONS_A_COMPARER.filter(r => RELATIONS_PAR_TYPE[a as TypeComparable]?.includes(r) && RELATIONS_PAR_TYPE[b as TypeComparable]?.includes(r));

export interface Comparaison {
  a: Reference;
  b: Reference;
  relation: RelationAComparer;
  /** L'objet suivi : il reste affiché, même quand il sort de ce que les deux fiches partagent. */
  suivi: Reference | null;
}

export interface Selection {
  centre: { type: TypeDeCentre; id: number };
  /** Clés de groupe ; vide : toutes. */
  categories: string[];
  sigles: Provenance[];
  profondeur: 1 | 2;
  developper: ASuivre | null;
  rendu: Rendu;
  lecture: EtatDeLecture;
  epingles: Epingle[];
  /** Une date (AAAA-MM-JJ) ; null : tout. */
  depuis: string | null;
  comparaison: Comparaison | null;
  /** Une molécule au centre : la fiche plante d'où l'on vient (« les notices de ce couple »). */
  fiche: number | null;
  /** « Ma question » : le texte du lecteur, tel quel ; il le suit d'une vue à l'autre. */
  question: string | null;
}

export const QUESTION_MAX = 200;
/** La question telle qu'écrite, coupée à 200 caractères ; null si elle est vide. */
export const lireQuestion = (t: string | null | undefined): string | null => (t && t.trim() ? [...t].slice(0, QUESTION_MAX).join("") : null);

/**
 * Pour qui l'adresse s'écrit. Un visiteur par défaut : aucun objet non public n'y entre, ni d'un type
 * réservé, ni de ceux que `nonPublics` nomme (« type:id »). Le serveur reste seul juge de ce qu'il rend.
 */
export interface Lecteur {
  admin: boolean;
  nonPublics?: ReadonlySet<string>;
}
export const VISITEUR: Lecteur = { admin: false };

/** Un lieu-période n'a pas de page mais son nom se dit : son adresse est celle de l'explorateur. */
export function sEcritDansLAdresse(o: { type: string; id: number | string }, lecteur: Lecteur): boolean {
  if (lecteur.nonPublics?.has(`${o.type}:${o.id}`)) return false;
  return lecteur.admin || o.type === "lieu-période" || OBJETS[o.type]?.nature !== "réservée";
}

/** Les couches calculées (D) de chaque centre : éteintes à l'ouverture. */
export const COUCHES_CALCULEES: Record<TypeDeCentre, readonly string[]> = {
  plante: ["fiches_equivalentes", "recettes_nommant", "traditions_nommant"],
  "molécule": [],
  article: ["autres_articles"],
  "énoncé": ["meme_objet_relie", "meme_sujet_ecrit"],
  "lieu-période": [],
};

export const lectureVide = (type: TypeDeCentre): EtatDeLecture => ({
  version: 1,
  masques: { marques: [], groupes: [], temoins: [] },
  exclus: { temoins: [], sigles: [], couches: [...COUCHES_CALCULEES[type]].sort() },
  historique: [],
});

export const selectionParDefaut = (centre: Selection["centre"]): Selection => ({
  centre,
  categories: [],
  sigles: [...SIGLES_PAR_DEFAUT],
  profondeur: 1,
  developper: null,
  rendu: renduParDefaut(centre.type),
  lecture: lectureVide(centre.type),
  epingles: [],
  depuis: null,
  comparaison: null,
  fiche: null,
  question: null,
});

// ——— Le second saut : les relations à suivre depuis un type d'objet ———

const P = "contient:entrant:plante";
const M = "contient:sortant:molécule";

/** Ce que l'on peut suivre depuis un objet du premier rang, par type ; la première est proposée d'abord. */
export const RELATIONS_A_SUIVRE: Readonly<Record<string, readonly string[]>> = {
  "molécule": [P, "contient:entrant:recette", "contient:entrant:tabac", "traite_de:entrant:article", "porte_sur:entrant:énoncé"],
  plante: [M, "traite_de:entrant:article", "issue_de:entrant:matière", "matiere_de:entrant:plante", "matiere_de:sortant:plante", "variete_de:entrant:plante", "variete_de:sortant:plante", "porte_sur:entrant:énoncé"],
  article: ["traite_de:sortant:plante", "traite_de:sortant:molécule", "traite_de:sortant:recette", "cite:sortant:article", "cite:entrant:article", "s_appuie_sur:entrant:énoncé"],
  "énoncé": ["porte_sur:sortant:plante", "porte_sur:sortant:molécule", "s_appuie_sur:sortant:article"],
  "matière": ["contient:entrant:recette", "issue_de:sortant:plante"],
  recette: [M, "contient:sortant:matière"],
  tabac: [M],
};

/** Le type d'objet au bout d'une clé « relation:sens:type ». */
export const typeDeLaCle = (cle: string): string => cle.split(":").slice(2).join(":");

/** Un second saut possible : la relation part bien d'un objet de la catégorie. `type` : celui de ses marques. */
export function secondSautPermis(dev: ASuivre, type: string): boolean {
  return (RELATIONS_A_SUIVRE[type] ?? []).includes(dev.relation);
}

// ——— Le codec ———

const CLES_DE_L_ADRESSE = ["cat", "sig", "prof", "dev", "rendu", "ex", "al", "masq", "ep", "depuis", "cmp", "rel", "suivi", "fiche", "question"] as const;
const CLE_DE_GROUPE = /^[\p{L}\d_ :.-]{1,80}$/u;
const estCleDeGroupe = (t: string) => CLE_DE_GROUPE.test(t);
const ID = /^[1-9]\d{0,9}$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

/** Une date qui existe au calendrier (pas le 31 février). */
export function dateValide(t: string | null | undefined): t is string {
  if (!t || !DATE.test(t)) return false;
  const d = new Date(`${t}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === t;
}

/** Échappe ce qui casserait la requête, et rien d'autre : l'adresse se lit. */
const ecrire = (t: string) => t.replace(/[%&#+"<\s]/g, c => encodeURIComponent(c));
const uniques = <T>(l: T[]): T[] => [...new Set(l)];
const trier = (l: string[]) => uniques(l).sort();
const memes = (a: readonly string[], b: readonly string[]) => a.length === b.length && [...a].sort().join() === [...b].sort().join();

const enReference = (o: { type: string; id: number | string }) => `${o.type}:${o.id}`;
/** L'objet que nomme une clé de marque, « groupe|type:id ». */
const objetDeLaMarque = (cle: string) => {
  const t = cle.slice(cle.indexOf("|") + 1);
  const i = t.lastIndexOf(":");
  return { type: t.slice(0, i), id: t.slice(i + 1) };
};

function parametres(s: Selection, lecteur: Lecteur): Array<[string, string]> {
  const permis = (o: { type: string; id: number | string }) => sEcritDansLAdresse(o, lecteur);
  const r: Array<[string, string]> = [];
  const { exclus, masques } = s.lecture;
  if (s.categories.length) r.push(["cat", s.categories.join(",")]);
  const sigles = lecteur.admin ? s.sigles : s.sigles.filter(x => !SIGLES_DE_L_ADMINISTRATION.includes(x));
  if (!memes(sigles, SIGLES_PAR_DEFAUT)) r.push(["sig", PROVENANCES.filter(p => sigles.includes(p)).join(",") || "aucun"]);
  if (s.profondeur === 2) r.push(["prof", "2"]);
  if (s.developper) r.push(["dev", `${s.developper.categorie}>${s.developper.relation}`]);
  if (s.rendu !== renduParDefaut(s.centre.type)) r.push(["rendu", s.rendu]);
  const ex = [...exclus.temoins.filter(id => permis({ type: "article", id })).map(t => `t${t}`), ...exclus.sigles.map(x => `s${x}`)];
  if (ex.length) r.push(["ex", ex.join(",")]);
  const allumees = COUCHES_CALCULEES[s.centre.type].filter(c => !exclus.couches.includes(c));
  if (allumees.length) r.push(["al", allumees.join(",")]);
  const masq = [...masques.marques.filter(m => permis(objetDeLaMarque(m))).map(m => `m${m}`), ...masques.groupes.map(g => `g${g}`), ...masques.temoins.filter(id => permis({ type: "article", id })).map(t => `t${t}`)];
  if (masq.length) r.push(["masq", masq.join(",")]);
  // Une épingle non publique reste dans le fil, même pour l'administration : elle ne sort pas dans une adresse.
  const epingles = s.epingles.filter(e => sEcritDansLAdresse(e, { ...lecteur, admin: false }));
  if (epingles.length) r.push(["ep", epingles.map(enReference).join(",")]);
  if (s.depuis) r.push(["depuis", s.depuis]);
  const c = s.comparaison;
  if (c && permis(c.a) && permis(c.b)) {
    r.push(["cmp", `${enReference(c.a)}|${enReference(c.b)}`], ["rel", c.relation]);
    if (c.suivi && permis(c.suivi)) r.push(["suivi", enReference(c.suivi)]);
  }
  if (s.question) r.push(["question", s.question]);
  if (s.fiche != null && permis({ type: "plante", id: s.fiche })) r.push(["fiche", `plante:${s.fiche}`]);
  return r;
}

/** La requête de l'adresse, sans « ? » ; vide pour la sélection par défaut. `autres` : ce que la page y garde. */
export function ecrireSelection(s: Selection, autres = "", lecteur: Lecteur = VISITEUR): string {
  const gardes = autres
    .replace(/^\?/, "")
    .split("&")
    .filter(p => p && !(CLES_DE_L_ADRESSE as readonly string[]).includes(p.split("=")[0]) && p.split("=")[0] !== "centre");
  return [...gardes, ...parametres(s, lecteur).map(([k, v]) => `${k}=${ecrire(v)}`)].join("&");
}

/** L'adresse complète d'une vue : la page de l'objet, ou l'explorateur en plein écran (un lieu-période n'a que lui). */
export function adresseDeLaSelection(s: Selection, pleinEcran = false, lecteur: Lecteur = VISITEUR): string {
  const q = ecrireSelection(s, "", lecteur);
  const page = pleinEcran ? `/explorer?centre=${enReference(s.centre)}` : adresseOuvrable(s.centre.type, s.centre.id)!;
  return `${page}${q ? `${page.includes("?") ? "&" : "?"}${q}` : ""}`;
}

/** L'adresse d'une recherche par une graphie, sans ses espaces de bord ; la question, telle quelle. */
export const adresseDeLaRecherche = (q: string, question: string | null = null): string => `/explorer?q=${ecrire(rogner(q))}${question ? `&question=${ecrire(question)}` : ""}`;

/** La fiche d'un mot du corpus ; la question du lecteur l'y suit. */
export const adresseDUnMot = (cle: string, question: string | null = null): string => `${adresseDUnObjet("mot", cle)}${question ? `?question=${ecrire(question)}` : ""}`;

/** La graphie cherchée et la question, lues dans l'adresse ; `q` perd ses espaces de bord, et rien d'autre. */
export function lireRecherche(requete: string): { q: string | null; question: string | null } {
  const p = new URLSearchParams(requete);
  const q = p.get("q");
  return { q: (q && rogner(q)) || null, question: lireQuestion(p.get("question")) };
}

const liste = (t: string | null) => uniques((t ?? "").split(",").map(x => x.trim()).filter(Boolean));

/** Une clé d'une adresse d'avant : les axes emportés par un thème sont dans le groupe des axes. */
const cleActuelle = (cle: string) => (cle === "axes_par_theme" ? "porte_sur:sortant:axe" : cle);

/** Lit la sélection d'une requête d'adresse ; ce qui n'est pas reconnu est ignoré. */
export function lireSelection(requete: string, centre: Selection["centre"]): Selection {
  const p = new URLSearchParams(requete);
  const s = selectionParDefaut(centre);
  s.categories = uniques(liste(p.get("cat")).filter(estCleDeGroupe).map(cleActuelle)).slice(0, 40);
  if (p.has("sig")) {
    const lus = liste(p.get("sig")).filter((x): x is Provenance => (PROVENANCES as readonly string[]).includes(x) && x !== "D");
    if (lus.length || p.get("sig") === "aucun") s.sigles = PROVENANCES.filter(x => lus.includes(x));
  }
  if (p.get("prof") === "2") s.profondeur = 2;
  const [categorie, relation, reste] = (p.get("dev") ?? "").split(">");
  if (categorie && relation && reste === undefined && estCleDeGroupe(categorie) && Object.values(RELATIONS_A_SUIVRE).some(l => l.includes(relation))) s.developper = { categorie, relation };
  const rendu = p.get("rendu") as Rendu;
  if (rendusDe(centre.type).includes(rendu)) s.rendu = rendu;

  const nombres = (l: string[], prefixe: string) => uniques(l.filter(x => x[0] === prefixe && ID.test(x.slice(1))).map(x => Number(x.slice(1)))).sort((a, b) => a - b);
  const ex = liste(p.get("ex"));
  const sigles = ex.filter(x => x[0] === "s").map(x => x.slice(1));
  s.lecture.exclus.temoins = nombres(ex, "t");
  s.lecture.exclus.sigles = trier(sigles.filter(x => (PROVENANCES as readonly string[]).includes(x))) as Provenance[];
  const allumees = liste(p.get("al"));
  s.lecture.exclus.couches = s.lecture.exclus.couches.filter(c => !allumees.includes(c));
  const masq = liste(p.get("masq"));
  s.lecture.masques.marques = trier(masq.filter(x => x[0] === "m" && x.includes("|") && x.length < 200).map(x => x.slice(1)));
  s.lecture.masques.groupes = trier(masq.filter(x => x[0] === "g" && estCleDeGroupe(x.slice(1))).map(x => x.slice(1)));
  s.lecture.masques.temoins = nombres(masq, "t");

  s.epingles = liste(p.get("ep")).flatMap(lireEpingle);
  s.question = lireQuestion(p.get("question"));
  const depuis = p.get("depuis");
  if (dateValide(depuis)) s.depuis = depuis;
  s.comparaison = lireComparaison(p);
  const fiche = lireReference(p.get("fiche"));
  if (centre.type === "molécule" && fiche?.type === "plante") s.fiche = fiche.id;
  return s;
}

/** « plante:4 » ; null si ce n'est pas un type déclaré et un identifiant entier. */
export function lireReference(t: string | null | undefined): Reference | null {
  const [e] = lireEpingle(t ?? "");
  return e && typeof e.id === "number" ? { type: e.type, id: e.id } : null;
}

function lireComparaison(p: URLSearchParams): Comparaison | null {
  const [ta, tb, reste] = (p.get("cmp") ?? "").split("|");
  const [a, b] = [lireReference(ta), lireReference(tb)];
  const comparable = (o: Reference | null): o is Reference => o !== null && (TYPES_COMPARABLES as readonly string[]).includes(o.type);
  if (reste !== undefined || !comparable(a) || !comparable(b) || (a.type === b.type && a.id === b.id)) return null;
  const relations = relationsComparables(a.type, b.type);
  if (!relations.length) return null;
  const lue = p.get("rel") as RelationAComparer;
  const suivi = lireReference(p.get("suivi"));
  return { a, b, relation: relations.includes(lue) ? lue : relations[0], suivi: suivi && (relations as string[]).includes(suivi.type) ? suivi : null };
}

/** « plante:4 » : un type déclaré (shared/objets.ts) et un identifiant. */
export function lireEpingle(t: string): Epingle[] {
  const i = t.lastIndexOf(":");
  const type = t.slice(0, i);
  const id = t.slice(i + 1);
  if (i < 1 || !id || id.length > 80 || !OBJETS[type]) return [];
  return [{ type, id: ID.test(id) ? Number(id) : id }];
}

/** Le centre écrit dans l'adresse de /explorer ; null s'il ne se lit pas. */
export function lireCentre(t: string | null): Selection["centre"] | null {
  const [type, id, reste] = (t ?? "").split(":");
  if (reste !== undefined || !(TYPES_DE_CENTRE as readonly string[]).includes(type) || !ID.test(id ?? "")) return null;
  return { type: type as TypeDeCentre, id: Number(id) };
}

export const estUnCentre = (type: string): type is TypeDeCentre => (TYPES_DE_CENTRE as readonly string[]).includes(type);

/** Les catégories qui existent toujours pour un centre, dans l'ordre : c'est ce que la page montre, vides comprises. */
export type CategoriesParCentre = Record<TypeDeCentre, readonly string[]>;

/**
 * La sélection d'arrivée quand on ouvre un objet : mêmes sigles, même profondeur, même rendu (celui par
 * défaut du centre d'arrivée quand il n'y existe pas), même date, mêmes épingles ; les catégories qui
 * existent pour le type d'arrivée, sinon toutes ; une lecture neuve (les exclusions portaient sur les
 * lignes de l'autre fiche).
 *
 * La comparaison suit vers une plante, une molécule, un article. Elle ne suit pas vers un énoncé ni un
 * lieu-période, sauf quand ce sont des énoncés que l'on compare : rien ne doit laisser croire que ce
 * détour a un lien avec la molécule suivie. « Retour » et le fil la rendent.
 */
export function selectionDArrivee(s: Selection, centre: Selection["centre"], categories: CategoriesParCentre): Selection {
  const connues = categories[centre.type];
  const gardees = s.categories.filter(c => connues.includes(c));
  const dev = s.developper && connues.includes(s.developper.categorie) && (!gardees.length || gardees.includes(s.developper.categorie)) ? s.developper : null;
  return {
    ...selectionParDefaut(centre),
    categories: gardees,
    sigles: [...s.sigles],
    profondeur: s.profondeur,
    developper: dev,
    rendu: rendusDe(centre.type).includes(s.rendu) ? s.rendu : renduParDefaut(centre.type),
    question: s.question,
    epingles: s.epingles.map(e => ({ ...e })),
    depuis: s.depuis,
    comparaison: s.comparaison && (["plante", "molécule", "article"].includes(centre.type) || (s.comparaison.relation === "énoncé" && centre.type === "énoncé")) ? { ...s.comparaison } : null,
    fiche: centre.type !== "molécule" ? null : s.centre.type === "plante" ? s.centre.id : (s.fiche ?? (s.comparaison?.a.type === "plante" ? s.comparaison.a.id : null)),
  };
}

/**
 * Coche ou décoche une catégorie parmi celles de la page (`cles`, dans l'ordre). Aucune n'est cochée : la
 * sélection revient à toutes, comme une adresse sans « cat ».
 */
export function basculerCategorie(s: Selection, cles: readonly string[], cle: string): Selection {
  const cochees = s.categories.length ? s.categories : cles;
  const gardees = cles.filter(c => (c === cle ? !cochees.includes(c) : cochees.includes(c)));
  return { ...s, categories: gardees.length === cles.length ? [] : gardees };
}

/** Ce que la procédure relations.sousGraphe reçoit : la sélection sans le rendu, la lecture ni les épingles. */
export function demandeDeLaSelection(s: Selection) {
  const deux = s.profondeur === 2 && s.developper;
  return {
    centre: s.centre,
    categories: s.categories,
    sigles: s.sigles,
    profondeur: deux ? (2 as const) : (1 as const),
    developper: deux ? s.developper : null,
    depuis: s.depuis,
    fiche: s.fiche,
    limite: MARQUES_DE_RELATION_MAX,
  };
}

// ——— L'export JSON : la spécification et la sélection ———

export const FORMAT_DE_L_EXPLORATION = "perfumum-exploration/1";
export interface ExportDExploration {
  format: typeof FORMAT_DE_L_EXPLORATION;
  spec: SpecRelations;
  selection: Selection;
}

/** Le jeu local privé n'y entre jamais. */
export const exporterExploration = ({ jeuLocal: _prive, ...spec }: SpecRelations, selection: Selection): string =>
  JSON.stringify({ format: FORMAT_DE_L_EXPLORATION, spec, selection } satisfies ExportDExploration, null, 2);

/** Relit un export ; redonnés à dessinerGraphe, la spécification et l'état de lecture redessinent la même figure. */
export function lireExportDExploration(texte: string): ExportDExploration {
  const e = JSON.parse(texte) as ExportDExploration;
  if (e?.format !== FORMAT_DE_L_EXPLORATION || e.spec?.figure !== "relations" || !e.selection?.lecture) throw new Error("Ce fichier n'est pas un export de l'explorateur.");
  return e;
}

const NOMS_SANS_ACCENT: Record<TypeDeCentre, string> = { plante: "plante", "molécule": "molecule", article: "article", "énoncé": "enonce", "lieu-période": "lieu-periode" };
/** « relations-plante-12-2026-12-25.svg ». */
export const nomDuFichierDExploration = (spec: SpecRelations, extension: "svg" | "json"): string =>
  `relations-${NOMS_SANS_ACCENT[spec.centre.type]}-${spec.centre.id}-${spec.instantane.slice(0, 10)}.${extension}`;
