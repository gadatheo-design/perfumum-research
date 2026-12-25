/**
 * Lot X1 : la sélection de l'explorateur, et son adresse.
 *
 * Tout ce qu'une vue montre tient dans la sélection : le centre, les catégories, les sigles, la
 * profondeur, le rendu, l'état de lecture (shared/dessin/etat.ts, tel quel), les épingles, la date.
 * Le codec l'écrit dans la requête de l'adresse, lisible et stable ; une clé absente vaut la valeur par
 * défaut, une valeur inconnue est ignorée. L'adresse ne porte ni session, ni nom de compte.
 *
 *   ?cat=contient:sortant:molécule&sig=V,L,B&prof=2&dev=contient:sortant:molécule>contient:entrant:plante
 *   &rendu=graphe&ex=t12,sH&al=recettes_nommant&masq=m<marque>,g<groupe>,t12&ep=plante:4&depuis=2026-12-20
 *
 * `al` : les couches calculées allumées (éteintes par défaut). L'historique des commandes n'est pas
 * dans l'adresse : une adresse rechargée rend la même lecture, pas les pas qui y ont mené.
 */
import type { EtatDeLecture } from "./dessin/etat";
import type { SpecRelations, TypeDeCentre } from "./dessin/spec";
import { MARQUES_DE_RELATION_MAX } from "./dessin/relations";
import { OBJETS, adresseDUnObjet } from "./objets";
import { PROVENANCES, type Provenance } from "./provenance";

export const TYPES_DE_CENTRE = ["plante", "molécule", "article", "énoncé"] as const satisfies readonly TypeDeCentre[];
export const RENDUS = ["liste", "graphe", "frise", "portrait"] as const;
export type Rendu = (typeof RENDUS)[number];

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
}

/** Les couches calculées (D) de chaque centre : éteintes à l'ouverture. */
export const COUCHES_CALCULEES: Record<TypeDeCentre, readonly string[]> = {
  plante: ["recettes_nommant", "traditions_nommant"],
  "molécule": [],
  article: ["autres_articles"],
  "énoncé": ["meme_objet_relie", "meme_sujet_ecrit"],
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
  rendu: "liste",
  lecture: lectureVide(centre.type),
  epingles: [],
  depuis: null,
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

const CLES_DE_L_ADRESSE = ["cat", "sig", "prof", "dev", "rendu", "ex", "al", "masq", "ep", "depuis"] as const;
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

function parametres(s: Selection): Array<[string, string]> {
  const r: Array<[string, string]> = [];
  const { exclus, masques } = s.lecture;
  if (s.categories.length) r.push(["cat", s.categories.join(",")]);
  if (!memes(s.sigles, SIGLES_PAR_DEFAUT)) r.push(["sig", PROVENANCES.filter(p => s.sigles.includes(p)).join(",") || "aucun"]);
  if (s.profondeur === 2) r.push(["prof", "2"]);
  if (s.developper) r.push(["dev", `${s.developper.categorie}>${s.developper.relation}`]);
  if (s.rendu !== "liste") r.push(["rendu", s.rendu]);
  const ex = [...exclus.temoins.map(t => `t${t}`), ...exclus.sigles.map(x => `s${x}`)];
  if (ex.length) r.push(["ex", ex.join(",")]);
  const allumees = COUCHES_CALCULEES[s.centre.type].filter(c => !exclus.couches.includes(c));
  if (allumees.length) r.push(["al", allumees.join(",")]);
  const masq = [...masques.marques.map(m => `m${m}`), ...masques.groupes.map(g => `g${g}`), ...masques.temoins.map(t => `t${t}`)];
  if (masq.length) r.push(["masq", masq.join(",")]);
  if (s.epingles.length) r.push(["ep", s.epingles.map(e => `${e.type}:${e.id}`).join(",")]);
  if (s.depuis) r.push(["depuis", s.depuis]);
  return r;
}

/** La requête de l'adresse, sans « ? » ; vide pour la sélection par défaut. `autres` : ce que la page y garde. */
export function ecrireSelection(s: Selection, autres = ""): string {
  const gardes = autres
    .replace(/^\?/, "")
    .split("&")
    .filter(p => p && !(CLES_DE_L_ADRESSE as readonly string[]).includes(p.split("=")[0]) && p.split("=")[0] !== "centre");
  return [...gardes, ...parametres(s).map(([k, v]) => `${k}=${ecrire(v)}`)].join("&");
}

/** L'adresse complète d'une vue : la page de l'objet, ou l'explorateur en plein écran. */
export function adresseDeLaSelection(s: Selection, pleinEcran = false): string {
  const q = ecrireSelection(s);
  if (pleinEcran) return `/explorer?centre=${s.centre.type}:${s.centre.id}${q ? `&${q}` : ""}`;
  return `${adresseDUnObjet(s.centre.type, s.centre.id)}${q ? `?${q}` : ""}`;
}

const liste = (t: string | null) => uniques((t ?? "").split(",").map(x => x.trim()).filter(Boolean));

/** Lit la sélection d'une requête d'adresse ; ce qui n'est pas reconnu est ignoré. */
export function lireSelection(requete: string, centre: Selection["centre"]): Selection {
  const p = new URLSearchParams(requete);
  const s = selectionParDefaut(centre);
  s.categories = liste(p.get("cat")).filter(estCleDeGroupe).slice(0, 40);
  if (p.has("sig")) {
    const lus = liste(p.get("sig")).filter((x): x is Provenance => (PROVENANCES as readonly string[]).includes(x) && x !== "D");
    if (lus.length || p.get("sig") === "aucun") s.sigles = PROVENANCES.filter(x => lus.includes(x));
  }
  if (p.get("prof") === "2") s.profondeur = 2;
  const [categorie, relation, reste] = (p.get("dev") ?? "").split(">");
  if (categorie && relation && reste === undefined && estCleDeGroupe(categorie) && Object.values(RELATIONS_A_SUIVRE).some(l => l.includes(relation))) s.developper = { categorie, relation };
  const rendu = p.get("rendu") as Rendu;
  if (RENDUS.includes(rendu) && (rendu !== "portrait" || centre.type === "plante")) s.rendu = rendu;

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
  const depuis = p.get("depuis");
  if (dateValide(depuis)) s.depuis = depuis;
  return s;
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
 * La sélection d'arrivée quand on ouvre un objet : mêmes sigles, même profondeur, même rendu, même
 * date, mêmes épingles ; les catégories qui existent pour le type d'arrivée, sinon toutes ; une lecture
 * neuve (les exclusions portaient sur les lignes de l'autre fiche).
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
    rendu: s.rendu === "portrait" && centre.type !== "plante" ? "liste" : s.rendu,
    epingles: s.epingles.map(e => ({ ...e })),
    depuis: s.depuis,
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

export const exporterExploration = (spec: SpecRelations, selection: Selection): string =>
  JSON.stringify({ format: FORMAT_DE_L_EXPLORATION, spec, selection } satisfies ExportDExploration, null, 2);

/** Relit un export ; redonnés à dessinerGraphe, la spécification et l'état de lecture redessinent la même figure. */
export function lireExportDExploration(texte: string): ExportDExploration {
  const e = JSON.parse(texte) as ExportDExploration;
  if (e?.format !== FORMAT_DE_L_EXPLORATION || e.spec?.figure !== "relations" || !e.selection?.lecture) throw new Error("Ce fichier n'est pas un export de l'explorateur.");
  return e;
}

const NOMS_SANS_ACCENT: Record<TypeDeCentre, string> = { plante: "plante", "molécule": "molecule", article: "article", "énoncé": "enonce" };
/** « relations-plante-12-2026-12-25.svg ». */
export const nomDuFichierDExploration = (spec: SpecRelations, extension: "svg" | "json"): string =>
  `relations-${NOMS_SANS_ACCENT[spec.centre.type]}-${spec.centre.id}-${spec.instantane.slice(0, 10)}.${extension}`;
