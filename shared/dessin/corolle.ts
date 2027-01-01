/**
 * Lot X2 : le graphe en corolle, pour une fiche plante ou molécule. Une scène, puis un dessin, deux
 * fonctions pures :
 *
 *   - `sceneDeLaCorolle(spec, etat, largeur, { ouvert, jusque })` rend les places : pour chaque marque
 *     dessinée, sa clé, son angle, sa distance au centre, son rayon, son style ; et les secteurs, les
 *     cercles, les noms de marge ;
 *   - `dessinerCorolle(spec, taille, etat, options)` rend la chaîne SVG, bâtie de la scène. Même
 *     entrée, même chaîne.
 *
 * L'angle est la catégorie : un secteur par catégorie, dans l'ordre de la spécification, dans le sens
 * des aiguilles, à partir du haut. La distance est le nombre d'articles : chaque cercle double ce
 * nombre. Une marque garde sa direction : sa place d'angle se calcule sur les témoins de la
 * spécification, pas sur ceux de la lecture ; exclure un témoin, un sigle, ou reculer dans les années
 * ne change que sa distance.
 *
 * Le second saut n'a pas de place ici, et un article n'a pas d'articles : les anneaux
 * (graphe.ts) restent pour eux (`corolleConvient`).
 */
import { PROVENANCES, STATUT_DE_PROVENANCE, type Provenance } from "../provenance";
import { empreinteAfficheeDe, etatInitial, lectureJusquEn, type EtatDeLecture, type GroupeDeRelationsLu, type LectureDesRelations, type MarqueLue } from "./etat";
import { corpsDeLaFrise } from "./frise";
import { REGLE_DES_ANNEAUX, REGLE_DU_GRAPHE, descriptionDuGraphe, dessinerGraphe } from "./graphe";
import { annexeDesLignes, envelopper } from "./portrait";
import type { SpecRelations, TypeDeCentre } from "./spec";
import { arc, dateDInstantane, echapper, element, empreinteCourte, n, point, texte } from "./svg";
import { LARGEUR_DE_LA_PLANCHE, LARGEUR_DE_LA_VIGNETTE, LARGEUR_MAX_DE_LA_COROLLE, LARGEUR_MIN_DE_LA_FIGURE, TEXTE, couper, enLignes, largeurDuTexte, type Taille } from "./tailles";
import { VARIABLE_ACTIVE, VARIABLE_DU_TEXTE_NEUTRE, VARIABLE_DU_TRAIT_NEUTRE, VARIABLE_ENCRE, VARIABLE_FOND, couleur, teinteDe, type Echelle } from "./teintes";
import { CONTOURS, ORDRE_DES_TRAITS, TRAIT_SANS_APPUI, styleDeLaMarque, styleDeLaMarqueSansAppui, styleDuTrait } from "./traits";

export const REGLE_DE_LA_COROLLE =
  "L'angle est la catégorie. Plus un objet est près du centre, plus d'articles le relient à la fiche : chaque cercle double leur nombre. Ce n'est ni une teneur, ni une solidité : une molécule très étudiée a plus d'articles.";
export const NOTE_DES_RANGS = "Quand la place manque, les marques d'un même cercle se serrent sur deux ou trois rangs : le rang ne veut rien dire.";
/** Les règles de la corolle, en phrases, pour la page « Lire une figure ». */
export const REGLES_DE_LA_COROLLE: readonly string[] = [
  "Un secteur par catégorie qui a au moins une marque, dans l'ordre de la convention, dans le sens des aiguilles d'une montre, à partir du haut ; sa largeur suit son nombre de marques. Le vide du haut porte le nom des cercles.",
  "Chaque cercle double le nombre d'articles : aucun (au bord), 1, 2, 4, 8, 16, 32 et plus. Les mêmes cercles sur toutes les fiches.",
  "Une marque garde sa direction : exclure un article ou un sigle, ou reculer dans les années, ne change que sa distance au centre.",
  NOTE_DES_RANGS,
  "Un trait va du cœur à la marque quand un article au moins la relie à la fiche, quand le lien est validé, ou pour une transformation, dont la pointe dit le sens. Sa forme dit la provenance, comme partout.",
  "Les articles eux-mêmes ne sont pas des marques : ils sont sur la ligne des années, sous le dessin, et dans la liste.",
  "Une catégorie vide est une loge en pointillé, à la fin du tour. Ce qui n'est pas dessiné est compté au bord, en hachures.",
  "Une marque sans appui dans la lecture reste au bord, plus petite, en pointillé gris.",
];
/** Les trois mouvements permis ou exclus, pour la page « Lire une figure ». */
export const LES_TROIS_MOUVEMENTS: ReadonlyArray<{ nom: string; regle: string }> = [
  { nom: "Processus", regle: "une dynamique documentée, ou simulée et déclarée. Ici, les années où les articles paraissent, et le sens d'une transformation quand on la regarde." },
  {
    nom: "Continuité",
    regle: "quand la lecture change, un objet qui reste va de son ancienne place à la nouvelle. Le déplacement dit « c'est le même objet », et rien d'autre : ni sa durée, ni son trajet, ni sa vitesse ne portent une donnée.",
  },
  { nom: "Décor", regle: "exclu. Rien ne bouge tout seul, rien ne tourne en boucle, aucune animation d'entrée." },
];

/** Les cercles : le nombre d'articles, son nom. Chaque cercle double le nombre, de 1 à 32 et plus. */
export const CERCLES: ReadonlyArray<{ articles: number; nom: string; court: string }> = [
  { articles: 0, nom: "aucun", court: "0" },
  { articles: 1, nom: "1 article", court: "1" },
  { articles: 2, nom: "2", court: "2" },
  { articles: 4, nom: "4", court: "4" },
  { articles: 8, nom: "8", court: "8" },
  { articles: 16, nom: "16", court: "16" },
  { articles: 32, nom: "32 et +", court: "32+" },
];
const NIVEAU_MAX = 5;
/** Jusqu'à quatorze marques, une catégorie garde son ordre et montre tous ses noms. */
export const PETIT_SECTEUR = 14;
/** Les noms de marge d'une grande catégorie : les plus attestées d'abord. */
export const NOMS_D_UN_SECTEUR = 26;
export const NOMS_D_UN_SECTEUR_OUVERT = 64;
/** Sous cette largeur, pas de noms en marge : des boutons de catégorie au-dessus du dessin. */
export const LARGEUR_DES_NOMS_DE_MARGE = 600;
/** L'écart entre deux noms d'une colonne de marge. */
export const PAS_DES_NOMS = 15.5;
/** Au-delà de ce nombre de traits d'un même style, leur opacité baisse. */
export const TRAITS_SANS_PALIR = 70;
const OPACITE_D_UN_TRAIT = 0.75;
const OPACITE_MIN_D_UN_TRAIT = 0.3;
/** Ces catégories ne sont pas des secteurs : leurs marques sont des articles, sur la ligne des années. */
export const CATEGORIES_D_ARTICLES: readonly string[] = ["traite_de:entrant:article", "notices_du_couple", "notices_d_un_autre_couple"];

const TAU = Math.PI * 2;
const rad = (d: number) => (d * Math.PI) / 180;
const borne = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const niveau = (k: number) => Math.min(NIVEAU_MAX, Math.log2(k));
const classeDe = (k: number) => (k >= 16 ? 5 : k >= 8 ? 4 : k >= 4 ? 3 : k >= 2 ? 2 : k);
const pluriel = (k: number, mot: string, motPluriel = `${mot}s`) => `${k} ${k > 1 ? motPluriel : mot}`;
const nombre = (k: number) => String(k).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

const encre = couleur(VARIABLE_ENCRE);
const gris = couleur(VARIABLE_DU_TEXTE_NEUTRE);
const filet = couleur(VARIABLE_DU_TRAIT_NEUTRE);
const fond = couleur(VARIABLE_FOND);
const action = couleur(VARIABLE_ACTIVE);

// ——— Quand la corolle convient ———

/** La corolle dessine une fiche plante ou molécule, tant qu'aucun second saut n'est dessiné. */
export const corolleConvient = (spec: Pick<SpecRelations, "centre" | "second">): boolean =>
  (spec.centre.type === "plante" || spec.centre.type === "molécule") && !(spec.second && spec.second.objets.length);

/** La règle de disposition du rendu « Graphe », selon le dessin que la page fera. */
export const regleDeDisposition = (type: TypeDeCentre, second: boolean): string =>
  (type === "plante" || type === "molécule") && !second ? REGLE_DE_LA_COROLLE : `${REGLE_DU_GRAPHE} ${REGLE_DES_ANNEAUX}`;

// ——— La scène ———

export interface OptionsDeLaCorolle {
  /** La clé de la catégorie ouverte : elle prend 84 % de l'angle. */
  ouvert?: string | null;
  /** La ligne des années : les articles parus après cette année, ou sans année, ne comptent pas. */
  jusque?: number | null;
}

export interface GeometrieDeLaCorolle {
  largeur: number;
  /** La hauteur du disque et de ses marges ; le pied vient dessous. */
  hauteur: number;
  etroit: boolean;
  marge: number;
  /** Le rayon du bord : les marques sans article. */
  R: number;
  /** Le rayon du cœur. */
  r0: number;
  /** Le rayon du cercle « 32 et + ». */
  rIn: number;
  /** L'écart entre deux cercles. */
  pas: number;
  cx: number;
  cy: number;
}

export interface TraitDeMarque {
  style: string;
  opacite: number;
  /** La pointe d'une transformation : vers la marque (sortant) ou vers le centre (entrant). */
  pointe: "vers la marque" | "vers le centre" | null;
}

export interface PlaceDeMarque {
  cle: string;
  secteur: string;
  type: string;
  id: number | string;
  nom: string;
  /** En radians, à partir du haut, dans le sens des aiguilles d'une montre. */
  angle: number;
  distance: number;
  rayon: number;
  opacite: number;
  /** Les témoins actifs de la lecture, et ceux de la spécification. */
  articles: number;
  articlesDeLaSpec: number;
  /** Le rang sur un cercle où la place manque : 0 sur le cercle même. */
  rang: number;
  sigle: Provenance | null;
  appui: boolean;
  forme: "disque" | "losange";
  style: string;
  trait: TraitDeMarque | null;
  /** Le rayon de la zone qui répond au pointeur. */
  prise: number;
  voie: string | null;
}

export interface SecteurDeLaCorolle {
  cle: string;
  libelle: string;
  /** Le nom court, pour la marge et les boutons. */
  court: string;
  numero: number;
  a0: number;
  a1: number;
  /** L'angle d'une place. */
  pas: number;
  teinte: string;
  echelle: Echelle | null;
  total: number;
  dessinees: number;
  /** Les marques que la page n'a pas chargées : comptées au bord, en hachures. */
  autres: number;
  /** Le début du segment hachuré, s'il y en a un. */
  debutDesAutres: number | null;
  petit: boolean;
  ouvert: boolean;
  calculee: boolean;
  /** Le plus grand nombre de rangs d'un de ses cercles. */
  rangs: number;
}

export interface NomDeMarge {
  genre: "tete" | "nom";
  texte: string;
  /** La marque nommée, ou la catégorie d'un titre ; « vides » pour les loges vides. */
  cle: string;
  x: number;
  y: number;
  ancre: "start" | "end";
  couleur: string;
  /** Le filet du bord au nom. */
  filet: string | null;
}

export interface SceneDeLaCorolle {
  centre: { type: TypeDeCentre; id: number; nom: string; nature: string };
  geometrie: GeometrieDeLaCorolle;
  secteurs: SecteurDeLaCorolle[];
  /** Les catégories vides, réunies à la fin : une loge chacune. */
  vides: { a0: number; a1: number; loges: Array<{ cle: string; libelle: string; absence: string; a0: number; a1: number }> } | null;
  cercles: Array<{ articles: number; nom: string; rayon: number }>;
  marques: PlaceDeMarque[];
  noms: NomDeMarge[];
  /** Le plus grand nombre de rangs d'un cercle : au-delà de 1, le pied le dit. */
  rangs: number;
  /** L'empreinte du décor (secteurs, loges, noms) : égale, le décor ne s'efface pas d'une scène à l'autre. */
  decor: string;
  ouvert: string | null;
  jusque: number | null;
}

/** Où tient un disque dans la largeur donnée. */
export function geometrieDeLaCorolle(largeur: number): GeometrieDeLaCorolle {
  const etroit = largeur < LARGEUR_DES_NOMS_DE_MARGE;
  const marge = etroit ? 16 : borne(largeur * 0.215, 138, 215);
  const R = Math.min((largeur - 2 * marge) / 2, 300);
  const r0 = borne(R * 0.185, 32, 50);
  const rIn = r0 + (etroit ? 12 : 20);
  return { largeur, hauteur: 2 * R + 52, etroit, marge, R, r0, rIn, pas: (R - rIn) / (NIVEAU_MAX + 1), cx: largeur / 2, cy: R + 26 };
}

/** La distance au centre d'une marque que `k` articles relient à la fiche. */
export const distanceDe = (g: GeometrieDeLaCorolle, k: number): number => (k ? g.R - g.pas * (1 + niveau(k)) : g.R);

const visibles = (g: GroupeDeRelationsLu) => g.marques.filter(m => !m.masquee);

/** Les catégories que la corolle range en secteurs, celles qu'elle dit vides, et celles dont les marques sont des articles. */
export function groupesDeLaCorolle(lecture: LectureDesRelations): { secteurs: GroupeDeRelationsLu[]; vides: GroupeDeRelationsLu[]; articles: GroupeDeRelationsLu[] } {
  const choisis = lecture.groupes.filter(g => g.groupe.choisi && g.dessine && g.groupe.genre === "marques");
  const dArticles = (g: GroupeDeRelationsLu) => g.groupe.temoins === true || CATEGORIES_D_ARTICLES.includes(g.groupe.cle);
  const siens = choisis.filter(g => !dArticles(g));
  return { secteurs: siens.filter(g => !g.masque && visibles(g).length > 0), vides: siens.filter(g => g.groupe.total === 0), articles: choisis.filter(g => dArticles(g) && g.groupe.total > 0) };
}

/** « Molécules qu'elle contient » → « Molécules » ; à défaut, le libellé. */
const nomCourt = (libelle: string): string => libelle.split(/\s+(?:qui|dont|auxquels|auxquelles|sur lesquel\S*)\s|\s+qu['’]/)[0].trim() || libelle;

/** Des rangs d'angle où chaque classe se répartit sur tout le secteur : deux marques proches du centre ne se touchent pas. */
function repartir(ms: MarqueLue[]): Map<MarqueLue, number> {
  const N = ms.length;
  const libre: boolean[] = Array(N).fill(true);
  const rang = new Map<MarqueLue, number>();
  const par: MarqueLue[][] = [[], [], [], [], [], []];
  for (const m of ms) par[classeDe(m.marque.temoins.length)].push(m);
  for (let k = 5; k >= 1; k--)
    par[k].forEach((m, j) => {
      let v = Math.floor(((j + 0.5) * N) / par[k].length);
      for (let d = 0; d <= N; d++) {
        if (libre[v + d]) {
          v += d;
          break;
        }
        if (libre[v - d]) {
          v -= d;
          break;
        }
      }
      libre[v] = false;
      rang.set(m, v);
    });
  let v = 0;
  for (const m of par[0]) {
    while (!libre[v]) v++;
    libre[v] = false;
    rang.set(m, v);
  }
  return rang;
}

interface SecteurEnCours {
  g: GroupeDeRelationsLu;
  ms: MarqueLue[];
  autres: number;
  places: number;
  petit: boolean;
  pas: number;
  a0: number;
  a1: number;
  rang: Map<MarqueLue, number>;
  rayon: number;
  rangs: number;
}

/** Les secteurs : l'ordre de la spécification, une largeur qui suit le nombre de marques ; les catégories vides, ensemble, à la fin. */
function ranger(lecture: LectureDesRelations, ouvert: string | null, etroit: boolean) {
  const { secteurs, vides } = groupesDeLaCorolle(lecture);
  const S: SecteurEnCours[] = secteurs.map(g => {
    const ms = visibles(g);
    const autres = Math.max(0, g.groupe.total - g.groupe.offset - g.groupe.marques.length);
    return { g, ms, autres, places: ms.length + (autres ? Math.max(3, Math.round(ms.length * 0.07)) : 0), petit: ms.length <= PETIT_SECTEUR, pas: 0, a0: 0, a1: 0, rang: new Map(), rayon: 0, rangs: 1 };
  });
  const tete = rad(etroit ? 22 : 17);
  const pad = rad(S.length > 12 ? 1.6 : 2.6);
  const largeurVide = vides.length ? Math.min(rad(30), vides.length * rad(1.9)) : 0;
  const dispo = TAU - tete - S.length * pad - (vides.length ? largeurVide + pad : 0);
  const o = ouvert === null ? undefined : S.find(s => s.g.groupe.cle === ouvert);
  if (o) {
    const reste = S.filter(s => s !== o);
    const q = reste.reduce((t, s) => t + Math.sqrt(s.places), 0);
    const part = reste.length ? 0.16 : 0;
    for (const s of S) s.pas = (s === o ? dispo * (1 - part) : (dispo * part * Math.sqrt(s.places)) / q) / s.places;
  } else {
    const p = S.filter(s => s.petit).reduce((t, s) => t + s.places, 0);
    const g = S.filter(s => !s.petit).reduce((t, s) => t + s.places, 0);
    let a = p ? Math.min(rad(3.5), (dispo * 0.5) / p) : 0;
    let b = g ? (dispo - a * p) / g : 0;
    if (!g) a = p ? dispo / p : 0;
    else if (b > a) a = b = dispo / (p + g);
    for (const s of S) s.pas = s.petit ? a : b;
  }
  let t = tete / 2 + (S.length ? pad / 2 : 0);
  for (const s of S) {
    s.a0 = t;
    s.a1 = t + s.pas * s.places;
    t = s.a1 + pad;
    s.rang = s.petit ? new Map(s.ms.map((m, j) => [m, j])) : repartir(s.ms);
  }
  return { S, vides, v0: t, v1: t + largeurVide, ouvert: o ? o.g.groupe.cle : null };
}

/** Combien de rangs, quelle taille de marque, pour un pas d'angle donné à ce rayon. */
function gabarit(pas: number, r: number): { rangs: number; r: number } {
  const s = pas * r;
  const rangs = s >= 6.4 ? 1 : s >= 3.3 ? 2 : 3;
  return { rangs, r: borne(s * rangs * 0.43, 1.5, 4.4) };
}

const teinteDuGroupe = (e: Echelle | null) => (e ? teinteDe(e) : gris);
/** La teinte d'une marque : la sienne, sinon celle de sa catégorie ; un énoncé sans échelle prend la couleur d'action. */
const teinteDeLaMarque = (ml: MarqueLue) => (ml.echelle ? teinteDe(ml.echelle) : ml.marque.type === "énoncé" ? action : gris);

/** Une transformation et son sens, d'après la clé de la catégorie. */
function transformation(cle: string): TraitDeMarque["pointe"] {
  const [relation, sens] = cle.split(":");
  if (relation !== "se_transforme_en") return null;
  return sens === "entrant" ? "vers le centre" : "vers la marque";
}

/**
 * Le nom d'une marque dans la corolle. Dans la spécification, le `nom` d'un énoncé est sa clé ; sa phrase
 * est dans le détail « affirmation ». La corolle, et elle seule, le nomme par sa phrase quand elle existe :
 * la spécification, la liste, les anneaux et l'export gardent la clé.
 */
export function nomDeLaMarque(marque: { type: string; nom: string; details?: ReadonlyArray<{ cle: string; valeur: string }> }): string {
  if (marque.type !== "énoncé") return marque.nom;
  const phrase = marque.details?.find(d => d.cle === "affirmation")?.valeur.trim();
  return phrase ? phrase : marque.nom;
}

/**
 * Le nom en marge, et dans la pastille (lot X2b) ; d'un énoncé « sujet — objet », l'objet : le sujet est
 * déjà au centre. Un nom qui commence par celui du centre perd ce début.
 */
export function enMarge(type: string, nom: string, centre: string): string {
  if (type === "énoncé" && nom.includes(" — ")) return nom.split(" — ").slice(1).join(" — ");
  if (nom.startsWith(`${centre} `) && nom.length > centre.length + 3) return `… ${nom.slice(centre.length + 1)}`;
  return nom;
}

/** Un nom systématique : long, ou qui commence par un chiffre, un crochet ou « CID ». Il ne s'écrit qu'à trois témoins ou plus. */
export const estSystematique = (type: string, nom: string): boolean => type === "molécule" && ([...nom].length > 26 || /^[[(]*\d|^CID |[[\]]|\(\d/.test(nom));

/** Écarte des hauteurs voulues sans changer leur ordre (moindres carrés, blocs réunis). */
function ecarter(v: number[], h: number, min: number, max: number): number[] {
  const b: Array<{ s: number; n: number }> = [];
  v.forEach((y, i) => {
    b.push({ s: y - i * h, n: 1 });
    while (b.length > 1 && b[b.length - 2].s / b[b.length - 2].n > b[b.length - 1].s / b[b.length - 1].n) {
      const z = b.pop()!;
      b[b.length - 1].s += z.s;
      b[b.length - 1].n += z.n;
    }
  });
  const r: number[] = [];
  for (const z of b) for (let k = 0; k < z.n; k++) r.push(z.s / z.n + r.length * h);
  for (let i = r.length - 1, lim = max; i >= 0; i--, lim -= h) r[i] = Math.min(r[i], lim);
  for (let i = 0, lim = min; i < r.length; i++, lim += h) r[i] = Math.max(r[i], lim);
  return r;
}

interface Etiquette {
  genre: "tete" | "nom";
  t: string;
  /** La fin d'un titre, qui n'est jamais coupée : « · » et le nombre de la catégorie. */
  fin?: string;
  cle: string;
  coul: string;
  th: number;
  bloc?: number;
  cote: 1 | -1;
  y0: number;
  pr: number;
  sansFilet?: boolean;
}

function nomsDeMarge(g: GeometrieDeLaCorolle, P: ReturnType<typeof ranger>, places: Map<string, PlaceDeMarque>, centre: string, courts: Map<string, string>): NomDeMarge[] {
  if (g.etroit) return [];
  const h = PAS_DES_NOMS;
  const items: Etiquette[] = [];
  const bord = g.R + 9;
  const hauteurDe = (th: number) => g.cy - (bord + 6) * Math.cos(th);
  const poser = (o: Omit<Etiquette, "th" | "cote" | "y0">, th: number) => {
    const d = ((th % TAU) + TAU) % TAU;
    items.push({ ...o, th: d, cote: d < Math.PI ? 1 : -1, y0: hauteurDe(d) });
  };
  for (const s of P.S) {
    const cle = s.g.groupe.cle;
    const coul = teinteDuGroupe(s.g.groupe.echelle);
    const titre = courts.get(cle)!;
    const fin = ` · ${nombre(s.g.groupe.total)}`;
    const ferme = P.ouvert !== null && cle !== P.ouvert;
    const milieu = (s.a0 + s.a1) / 2;
    if (ferme) {
      poser({ genre: "tete", t: titre, fin, coul, cle, pr: 100 }, milieu);
      continue;
    }
    const angleDe = (m: MarqueLue) => places.get(m.marque.cle)!.angle;
    if (s.petit && s.a1 - s.a0 < 1.5) {
      const cote = milieu < Math.PI ? 1 : -1;
      const ths = s.ms.map(angleDe);
      const haut = ths.length ? (cote > 0 ? Math.min(...ths) : Math.max(...ths)) : milieu;
      items.push({ genre: "tete", t: titre, fin, coul, cle, th: milieu, bloc: milieu, cote, y0: hauteurDe(haut) - h, pr: 100, sansFilet: ths.length > 0 });
      s.ms.forEach((m, i) => items.push({ genre: "nom", t: enMarge(m.marque.type, nomDeLaMarque(m.marque), centre), cle: m.marque.cle, coul: encre, th: angleDe(m), bloc: milieu, cote, y0: hauteurDe(angleDe(m)), pr: 60 - i * 0.001 }));
    } else {
      // Le titre d'une grande catégorie se lit en haut de son secteur : au début à droite, à la fin à gauche.
      const cote = s.a0 < Math.PI - 0.2 ? 1 : -1;
      const th = cote > 0 ? s.a0 + Math.min(rad(3), (s.a1 - s.a0) / 2) : s.a1 - Math.min(rad(3), (s.a1 - s.a0) / 2);
      items.push({ genre: "tete", t: titre, fin, coul, cle, th, bloc: cote > 0 ? s.a0 - 1e-3 : s.a1 + 1e-3, cote, y0: hauteurDe(th) - 12, pr: 100 });
      const k = P.ouvert === cle ? NOMS_D_UN_SECTEUR_OUVERT : NOMS_D_UN_SECTEUR;
      const rangDe = new Map(s.ms.map((m, i) => [m, i] as const));
      const temoins = (m: MarqueLue) => m.marque.temoins.length;
      const nommees = s.ms
        .filter(m => s.petit || !estSystematique(m.marque.type, m.marque.nom) || temoins(m) >= 3)
        .sort((a, b) => temoins(b) - temoins(a) || rangDe.get(a)! - rangDe.get(b)!)
        .slice(0, k);
      for (const m of nommees)
        poser({ genre: "nom", t: enMarge(m.marque.type, nomDeLaMarque(m.marque), centre), cle: m.marque.cle, coul: encre, pr: temoins(m) >= 2 ? 20 + Math.min(20, temoins(m)) : 5 - rangDe.get(m)! * 0.001 }, angleDe(m));
    }
  }
  if (P.vides.length) poser({ genre: "tete", t: "Vides", fin: ` · ${P.vides.length}`, coul: gris, cle: "vides", pr: 100 }, (P.v0 + P.v1) / 2);

  const sortie: NomDeMarge[] = [];
  const max = g.marge - 28;
  for (const cote of [1, -1] as const) {
    let l = items.filter(i => i.cote === cote);
    const cap = Math.floor((g.hauteur - 6) / h);
    if (l.length > cap) {
      const garde = new Set([...l].sort((a, b) => b.pr - a.pr).slice(0, cap));
      l = l.filter(i => garde.has(i));
    }
    // De haut en bas : à droite dans le sens de l'angle, à gauche à rebours ; le titre d'un bloc avant ses noms.
    const tour = (i: Etiquette) => cote * (i.bloc ?? i.th);
    l.sort((a, b) => tour(a) - tour(b) || (a.genre === "tete" ? -1 : 0) - (b.genre === "tete" ? -1 : 0) || cote * (a.th - b.th));
    const ys = ecarter(l.map(i => i.y0), h, 8, g.hauteur - 8);
    l.forEach((i, k) => {
      const y = ys[k];
      const x = g.cx + cote * (g.R + 26);
      const [dx, dy] = point(g.cx, g.cy, bord, i.th);
      const coude = g.cx + cote * (g.R + 18);
      const taille = TEXTE.marge;
      const lettres = Math.max(3, Math.floor(max / (taille * (i.genre === "tete" ? 0.6 : 0.56))));
      sortie.push({
        genre: i.genre,
        // Un titre trop long perd la fin de son nom, jamais son nombre.
        texte: i.fin ? `${couper(i.t, Math.max(2, lettres - [...i.fin].length))}${i.fin}` : couper(i.t, lettres),
        cle: i.cle,
        x,
        y,
        ancre: cote > 0 ? "start" : "end",
        couleur: i.coul,
        filet: i.sansFilet ? null : `M${n(dx)} ${n(dy)}L${n(coude)} ${n(y)}L${n(x - cote * 3)} ${n(y)}`,
      });
    });
  }
  return sortie;
}

/** La scène : où est chaque marque, dans quel secteur, sur quel cercle. */
export function sceneDeLaCorolle(spec: SpecRelations, etat: EtatDeLecture | undefined, largeur: number, options: OptionsDeLaCorolle = {}): SceneDeLaCorolle {
  const e = etat ?? etatInitial(spec);
  const jusque = options.jusque ?? null;
  return sceneDUneLecture(spec, lectureJusquEn(spec, e, jusque), largeur, options.ouvert ?? null, jusque);
}

function sceneDUneLecture(spec: SpecRelations, lecture: LectureDesRelations, largeur: number, ouvert: string | null, jusque: number | null): SceneDeLaCorolle {
  const g = geometrieDeLaCorolle(largeur);
  const P = ranger(lecture, ouvert, g.etroit);
  const marques: PlaceDeMarque[] = [];
  const places = new Map<string, PlaceDeMarque>();
  let rangs = 1;
  for (const s of P.S) {
    const f = gabarit(s.pas, g.R);
    // Les rangs du bord et ceux du cercle « 1 » ne se touchent pas : la marque rapetisse plutôt.
    f.r = Math.max(1.2, Math.min(f.r, f.rangs === 3 ? (g.pas - 1.8) / 8 : f.rangs === 2 ? (g.pas - 0.9) / 5 : g.pas / 2 - 1));
    const pas = 2 * f.r + 0.6;
    s.rayon = f.r;
    s.rangs = f.rangs;
    // Les marques qui ont le même nombre d'articles (deux ou plus) partagent un cercle. Trop proches, elles s'écartent en
    // angle : dans un secteur, l'angle n'est qu'un rang. La place se décide sur les témoins de la spécification, pour
    // qu'un objet garde sa direction.
    const temoins = (m: MarqueLue) => m.marque.temoins.length;
    const hauts = s.ms.filter(m => temoins(m) >= 2).sort((x, y) => s.rang.get(x)! - s.rang.get(y)!);
    const parCercle = new Map<number, MarqueLue[]>();
    for (const m of hauts) {
      const k = Math.min(temoins(m), 2 ** NIVEAU_MAX);
      if (!parCercle.has(k)) parCercle.set(k, []);
      parCercle.get(k)!.push(m);
    }
    // Moins que le pas d'un rang (2 r + 0,6) : deux rangs d'un même cercle ne se gênent pas.
    const ecart = 2 * f.r + 0.5;
    const place = new Map<MarqueLue, { a: number; k: number; ro: number }>();
    for (const [k, l] of parCercle) {
      const ro = distanceDe(g, k);
      // Un cercle saturé prend des rangs.
      const K = Math.max(1, Math.min(3, Math.ceil((l.length * ecart) / (s.pas * ro * s.places))));
      s.rangs = Math.max(s.rangs, K);
      l.forEach((m, i) => {
        const r = [0, 1, -1][i % K];
        place.set(m, { a: s.rang.get(m)! + 0.5, k: r, ro: ro + r * pas });
      });
    }
    // Deux marques dont les cercles se touchent (15 et 16 articles) s'écartent en angle elles aussi : chacune prend la
    // place libre la plus proche de son rang, les plus attestées d'abord.
    const besoin = (x: { ro: number }, y: { ro: number }) => {
      const d = Math.abs(x.ro - y.ro);
      return d >= ecart ? 0 : Math.sqrt(ecart * ecart - d * d) / (s.pas * Math.min(x.ro, y.ro));
    };
    const posees: Array<{ a: number; k: number; ro: number }> = [];
    const [min, max] = [0.5, Math.max(0.5, s.ms.length - 0.5)];
    /** La place libre la plus proche de `a0`, pour une marque à la distance `ro` ; null si le cercle est plein. */
    const placeLibre = (a0: number, ro: number): number | null => {
      const voisines = posees.map(q => ({ q, e: besoin({ ro }, q) })).filter(v => v.e > 0);
      const chercher = (sens: 1 | -1): number | null => {
        let a = a0;
        for (let tour = 0; tour <= voisines.length; tour++) {
          const genent = voisines.filter(v => Math.abs(a - v.q.a) < v.e - 1e-9);
          if (!genent.length) return a >= min - 1e-9 && a <= max + 1e-9 ? a : null;
          a = sens > 0 ? Math.max(...genent.map(v => v.q.a + v.e)) : Math.min(...genent.map(v => v.q.a - v.e));
        }
        return null;
      };
      const [apres, avant] = [chercher(1), chercher(-1)];
      if (apres !== null && (avant === null || apres - a0 <= a0 - avant)) return apres;
      return avant;
    };
    for (const m of [...hauts].sort((x, y) => temoins(y) - temoins(x) || s.rang.get(x)! - s.rang.get(y)!)) {
      const p = place.get(m)!;
      const cercle = p.ro - p.k * pas;
      // Son rang d'abord ; un cercle plein prend un rang de plus.
      for (const k of [p.k, ...[0, 1, -1].filter(x => x !== p.k)]) {
        const a = placeLibre(p.a, cercle + k * pas);
        if (a === null) continue;
        p.a = a;
        p.k = k;
        p.ro = cercle + k * pas;
        if (k !== 0) s.rangs = Math.max(s.rangs, 2);
        break;
      }
      posees.push(p);
    }
    rangs = Math.max(rangs, s.rangs);
    const cle = s.g.groupe.cle;
    const pointe = transformation(cle);
    for (const m of s.ms) {
      const j = s.rang.get(m)!;
      const ici = place.get(m);
      const angle = s.a0 + (ici ? ici.a : j + 0.5) * s.pas;
      const k = j % f.rangs;
      const auBord = g.R - k * pas;
      const articles = m.temoins.length;
      const appui = m.appui && m.sigle !== null;
      const distance = !appui ? auBord : articles >= 2 ? distanceDe(g, articles) + (ici ? ici.k : 0) * pas : articles === 1 ? distanceDe(g, 1) + (k - (f.rangs - 1) / 2) * pas : auBord;
      const rayon = appui ? f.r : Math.max(1.2, f.r * 0.7);
      const teinte = teinteDeLaMarque(m);
      const aUnTrait = appui && (articles > 0 || m.sigle === "V" || pointe !== null);
      const p: PlaceDeMarque = {
        cle: m.marque.cle,
        secteur: cle,
        type: m.marque.type,
        id: m.marque.id,
        nom: nomDeLaMarque(m.marque),
        angle,
        distance,
        rayon,
        opacite: appui ? 1 : 0.85,
        articles,
        articlesDeLaSpec: temoins(m),
        rang: appui && articles >= 2 ? (ici ? ici.k : 0) : k,
        sigle: m.sigle,
        appui,
        forme: m.marque.type === "énoncé" ? "losange" : "disque",
        style: appui ? styleDeLaMarque(m.sigle!, teinte, rayon) : styleDeLaMarqueSansAppui(),
        trait: aUnTrait ? { style: styleDuTrait(m.sigle!, teinte), opacite: OPACITE_D_UN_TRAIT, pointe } : null,
        prise: Math.max(rayon + 1, Math.min(6, (s.pas * distance) / 2)),
        voie: m.marque.voie ?? null,
      };
      marques.push(p);
      places.set(p.cle, p);
    }
  }
  // Au-delà de 70 traits d'un même style, leur opacité baisse.
  const parStyle = new Map<string, number>();
  for (const p of marques) if (p.trait) parStyle.set(p.trait.style, (parStyle.get(p.trait.style) ?? 0) + 1);
  for (const p of marques) {
    const k = p.trait ? parStyle.get(p.trait.style)! : 0;
    if (p.trait && k > TRAITS_SANS_PALIR) p.trait.opacite = Math.max(OPACITE_MIN_D_UN_TRAIT, (OPACITE_D_UN_TRAIT * TRAITS_SANS_PALIR) / k);
  }

  // Le nom court d'une catégorie, s'il la distingue des autres ; sinon son libellé.
  const courts = new Map<string, string>();
  const compte = new Map<string, number>();
  for (const s of P.S) compte.set(nomCourt(s.g.groupe.libelle), (compte.get(nomCourt(s.g.groupe.libelle)) ?? 0) + 1);
  for (const s of P.S) courts.set(s.g.groupe.cle, compte.get(nomCourt(s.g.groupe.libelle)) === 1 ? nomCourt(s.g.groupe.libelle) : s.g.groupe.libelle);

  const secteurs: SecteurDeLaCorolle[] = P.S.map((s, i) => ({
    cle: s.g.groupe.cle,
    libelle: s.g.groupe.libelle,
    court: courts.get(s.g.groupe.cle)!,
    numero: i + 1,
    a0: s.a0,
    a1: s.a1,
    pas: s.pas,
    teinte: teinteDuGroupe(s.g.groupe.echelle),
    echelle: s.g.groupe.echelle,
    total: s.g.groupe.total,
    dessinees: s.ms.length,
    autres: s.autres,
    debutDesAutres: s.autres ? s.a0 + (s.ms.length + 0.5) * s.pas : null,
    petit: s.petit,
    ouvert: P.ouvert === s.g.groupe.cle,
    calculee: s.g.groupe.calculee === true,
    rangs: s.rangs,
  }));
  const part = P.vides.length ? (P.v1 - P.v0) / P.vides.length : 0;
  const vides = P.vides.length
    ? { a0: P.v0, a1: P.v1, loges: P.vides.map((v, i) => ({ cle: v.groupe.cle, libelle: v.groupe.libelle, absence: v.groupe.absence, a0: P.v0 + i * part + part * 0.08, a1: P.v0 + (i + 1) * part - part * 0.08 })) }
    : null;
  const noms = nomsDeMarge(g, P, places, spec.centre.nom, courts);
  return {
    centre: { type: spec.centre.type, id: spec.centre.id, nom: spec.centre.nom, nature: spec.centre.nature },
    geometrie: g,
    secteurs,
    vides,
    cercles: CERCLES.map(c => ({ articles: c.articles, nom: c.nom, rayon: distanceDe(g, c.articles) })),
    marques,
    noms,
    rangs,
    decor: empreinteCourte(JSON.stringify([largeur, secteurs.map(s => [s.cle, n(s.a0), n(s.a1), s.total, s.autres, s.ouvert]), vides?.loges.map(l => l.cle) ?? [], noms.map(x => [x.cle, n(x.y), x.ancre, x.texte])])),
    ouvert: P.ouvert,
    jusque,
  };
}

// ——— Ce que la page lit dans une scène ———

/** Le point d'une place, sur la page. */
export const pointDUnePlace = (g: Pick<GeometrieDeLaCorolle, "cx" | "cy">, p: { angle: number; distance: number }): [number, number] => point(g.cx, g.cy, p.distance, p.angle);

/** Le trait d'une marque : du bord du cœur au bord de la marque. */
export function cheminDuTrait(g: Pick<GeometrieDeLaCorolle, "cx" | "cy" | "r0">, p: { angle: number; distance: number; rayon: number }): string {
  const [x0, y0] = point(g.cx, g.cy, g.r0 + 1, p.angle);
  const [x1, y1] = point(g.cx, g.cy, Math.max(g.r0 + 1, p.distance - p.rayon), p.angle);
  return `M${n(x0)} ${n(y0)}L${n(x1)} ${n(y1)}`;
}

/** La pointe d'une transformation, dans son sens. */
export function cheminDeLaPointe(g: Pick<GeometrieDeLaCorolle, "cx" | "cy" | "r0">, p: { angle: number; distance: number; rayon: number }, sens: NonNullable<TraitDeMarque["pointe"]>): string {
  const versLaMarque = sens === "vers la marque";
  const bout = versLaMarque ? Math.max(g.r0 + 7, p.distance - p.rayon - 0.5) : g.r0 + 2;
  const base = bout + (versLaMarque ? -5.5 : 5.5);
  const [x, y] = point(g.cx, g.cy, bout, p.angle);
  const d = 2.4 / Math.max(1, base);
  const [x1, y1] = point(g.cx, g.cy, base, p.angle - d);
  const [x2, y2] = point(g.cx, g.cy, base, p.angle + d);
  return `M${n(x)} ${n(y)}L${n(x1)} ${n(y1)}L${n(x2)} ${n(y2)}Z`;
}

/** Un losange (un énoncé), autour de son point. */
export function cheminDuLosange(x: number, y: number, rayon: number): string {
  const r = rayon * 1.25;
  return `M${n(x)} ${n(y - r)}L${n(x + r)} ${n(y)}L${n(x)} ${n(y + r)}L${n(x - r)} ${n(y)}Z`;
}

/** La marque la plus proche d'un point de la page, à `max` pixels près (un toucher). */
export function marqueLaPlusProche(scene: SceneDeLaCorolle, x: number, y: number, max = 24): PlaceDeMarque | null {
  let pres: PlaceDeMarque | null = null;
  let d2 = max * max;
  for (const p of scene.marques) {
    const [px, py] = pointDUnePlace(scene.geometrie, p);
    const d = (px - x) ** 2 + (py - y) ** 2;
    if (d <= d2) {
      d2 = d;
      pres = p;
    }
  }
  return pres;
}

/** Le secteur où tombe un point de la page, ou null (le cœur, les marges, un vide). */
export function secteurDUnPoint(scene: SceneDeLaCorolle, x: number, y: number): SecteurDeLaCorolle | null {
  const g = scene.geometrie;
  const d = Math.hypot(x - g.cx, y - g.cy);
  if (d < g.r0 || d > g.R + 8) return null;
  const a = (Math.atan2(x - g.cx, g.cy - y) + TAU) % TAU;
  return scene.secteurs.find(s => a >= s.a0 && a <= s.a1) ?? null;
}

// ——— Le dessin ———

/** Une part d'anneau, de l'angle a à l'angle b, du rayon r1 au rayon r2. */
function part(cx: number, cy: number, r1: number, r2: number, a: number, b: number): string {
  const [x1, y1] = point(cx, cy, r2, a);
  const [x2, y2] = point(cx, cy, r2, b);
  const [x3, y3] = point(cx, cy, r1, b);
  const [x4, y4] = point(cx, cy, r1, a);
  const grand = b - a > Math.PI ? 1 : 0;
  return `M${n(x1)} ${n(y1)}A${n(r2)} ${n(r2)} 0 ${grand} 1 ${n(x2)} ${n(y2)}L${n(x3)} ${n(y3)}A${n(r1)} ${n(r1)} 0 ${grand} 0 ${n(x4)} ${n(y4)}Z`;
}

/** Le survol, la visée et le mouvement d'une transformation : le style de la corolle, dans le SVG. */
export const STYLE_DE_LA_COROLLE =
  `<style>.dessin-r4.corolle [data-marque],.dessin-r4.corolle [data-secteur],.dessin-r4.corolle [data-loges-vides],.dessin-r4.corolle [data-autres]{cursor:pointer}` +
  `.dessin-r4.corolle .pale{opacity:0.14}.dessin-r4.corolle .noms .pale{opacity:0.3}` +
  `.dessin-r4.corolle [data-visee]{pointer-events:none}` +
  `@keyframes corolle-coule{to{stroke-dashoffset:-12}}` +
  `[data-mouvement="1"] .dessin-r4.corolle .coule{animation:corolle-coule 0.9s linear infinite}` +
  `[data-mouvement="1"] .dessin-r4.corolle .coule.vers-le-centre{animation-direction:reverse}` +
  `@media (prefers-reduced-motion:reduce){.dessin-r4.corolle .coule{animation:none !important}}</style>`;

/** Le nom du centre, trois lignes au plus : la taille descend jusqu'à 8,5 px pour qu'il tienne entier. */
function coeur(scene: SceneDeLaCorolle): string {
  const g = scene.geometrie;
  const { nom, nature, type, id } = scene.centre;
  const largeur = 1.75 * g.r0;
  const entier = nom.split(/\s+/).filter(Boolean).join(" ");
  let taille: number = TEXTE.coeurMin;
  let lignes: string[] = [];
  for (const t of [TEXTE.coeur, 11, 10, 9.25, TEXTE.coeurMin]) {
    const max = Math.max(4, Math.floor(largeur / (t * 0.56)));
    const l = enLignes(nom, max);
    taille = t;
    lignes = l.slice(0, 3);
    if (l.length <= 3 && l.join(" ") === entier) break;
    // À la plus petite taille, ce qui ne tient pas est coupé, et le dit.
    if (t === TEXTE.coeurMin && l.length > 3) lignes[2] = couper(`${lignes[2]} …`, max);
  }
  const dessous = nature && lignes.length <= 2 && largeurDuTexte(nature, TEXTE.annexe) <= largeur ? nature : null;
  const pas = taille + 2;
  const hauteur = lignes.length * pas + (dessous ? 11 : 0);
  let y = g.cy - hauteur / 2 + pas / 2;
  const parts = [element("circle", { cx: g.cx, cy: g.cy, r: g.r0, style: `fill:${fond};stroke:${filet};stroke-width:1` })];
  for (const l of lignes) {
    parts.push(texte(g.cx, y, l, { taille, couleur: encre, poids: 600, ancre: "middle" }));
    y += pas;
  }
  if (dessous) parts.push(texte(g.cx, y - pas / 2 + 6, dessous, { taille: TEXTE.annexe, couleur: gris, ancre: "middle", classe: "nature-du-centre" }));
  return `<g data-centre="${echapper(`${type}:${id}`)}"><title>${echapper(`L'objet ouvert : ${nom}`)}</title>${parts.join("")}</g>`;
}

/** Le corps d'une marque, à sa place. */
function corpsDeMarque(g: GeometrieDeLaCorolle, p: PlaceDeMarque): string {
  const [x, y] = pointDUnePlace(g, p);
  const corps = p.forme === "losange" ? element("path", { d: cheminDuLosange(x, y, p.rayon), class: "marque", style: p.style }) : element("circle", { cx: x, cy: y, r: p.rayon, class: "marque", style: p.style });
  return (
    `<g data-marque="${echapper(p.cle)}"${p.appui ? "" : ' data-sans-appui="1"'}${p.voie ? ` data-voie="${echapper(p.voie)}"` : ""}${p.opacite < 1 ? ` opacity="${n(p.opacite)}"` : ""}>` +
    element("circle", { cx: x, cy: y, r: p.prise, class: "clic", style: "fill:transparent;stroke:none" }) +
    corps +
    `</g>`
  );
}

/** Le disque : secteurs, loges, cercles, noms, traits, marques, cœur. `prefixe` : celui des motifs du SVG. */
export function disqueDeLaCorolle(scene: SceneDeLaCorolle, prefixe: string): string {
  const g = scene.geometrie;
  const decor: string[] = [];
  const r1 = g.r0 + 4;
  const r2 = g.R + 7;
  scene.secteurs.forEach((s, k) => {
    decor.push(
      `<g data-secteur="${echapper(s.cle)}"${s.ouvert ? ' data-ouvert="1"' : ""}><title>${echapper(`${s.libelle} : ${nombre(s.total)}`)}</title>` +
        element("path", { d: part(g.cx, g.cy, r1, r2, s.a0, s.a1), style: `fill:${s.teinte};fill-opacity:${k % 2 ? 0.1 : 0.06};stroke:none` }) +
        `</g>`
    );
    if (s.autres && s.debutDesAutres !== null)
      decor.push(
        `<g data-autres="${echapper(s.cle)}"><title>${echapper(`et ${nombre(s.autres)} autres : la liste « ${s.libelle} »`)}</title>` +
          element("path", { d: arc(g.cx, g.cy, g.R, s.debutDesAutres, s.a1 - s.pas * 0.5), style: `fill:none;stroke:url(#${prefixe}-hachures);stroke-width:7` }) +
          element("path", { d: arc(g.cx, g.cy, g.R, s.debutDesAutres, s.a1 - s.pas * 0.5), style: `fill:none;stroke:${s.teinte};stroke-width:7;stroke-opacity:0.18` }) +
          `</g>`
      );
  });
  if (scene.vides)
    decor.push(
      `<g data-loges-vides="${scene.vides.loges.length}"><title>${echapper(scene.vides.loges.map(l => `${l.libelle} : ${l.absence}`).join(" ; "))}</title>` +
        scene.vides.loges.map(l => element("path", { d: part(g.cx, g.cy, r1, r2, l.a0, l.a1), style: `fill:transparent;stroke:${gris};stroke-width:0.7;stroke-dasharray:1.6 2`, "data-loge-vide": l.cle })).join("") +
        `</g>`
    );
  // Les cercles, et leur nom dans le vide du haut.
  const cercles: string[] = [];
  for (const c of scene.cercles) cercles.push(element("circle", { cx: g.cx, cy: g.cy, r: c.rayon, style: `fill:none;stroke:${filet};stroke-width:${c.articles === 0 ? 0.8 : 0.5};pointer-events:none`, "data-cercle": c.articles }));
  const tete = scene.secteurs.length ? scene.secteurs[0].a0 : rad(8);
  scene.cercles.forEach((c, i) => {
    const corde = 2 * c.rayon * Math.sin(Math.min(tete, Math.PI / 2));
    const nom = largeurDuTexte(c.nom, TEXTE.cercle) + 4 <= corde ? c.nom : CERCLES[i].court;
    cercles.push(texte(g.cx, g.cy - c.rayon, nom, { taille: TEXTE.cercle, couleur: gris, ancre: "middle", halo: fond, classe: "nom-de-cercle" }));
  });
  // Sur un écran étroit, pas de nom en marge : un numéro au bord de chaque secteur, que le pied reprend.
  if (g.etroit)
    for (const s of scene.secteurs) {
      const [x, y] = point(g.cx, g.cy, g.R + 9.5, (s.a0 + s.a1) / 2);
      decor.push(texte(x, y, String(s.numero), { taille: TEXTE.annexe, couleur: s.teinte, poids: 600, ancre: "middle", halo: fond, classe: "numero-de-secteur", data: { secteur: s.cle } }));
    }

  const noms = scene.noms.map(x => {
    const data: Record<string, string> = x.genre === "tete" ? (x.cle === "vides" ? { "loges-vides": "titre" } : { secteur: x.cle }) : { nom: x.cle };
    return (
      (x.filet ? element("path", { d: x.filet, style: `fill:none;stroke:${filet};stroke-width:0.5`, class: "filet", ...(x.genre === "nom" ? { "data-filet": x.cle } : {}) }) : "") +
      texte(x.x, x.y, x.texte, { taille: TEXTE.marge, couleur: x.couleur, poids: x.genre === "tete" ? 600 : undefined, ancre: x.ancre, classe: x.genre === "tete" ? "titre-de-secteur" : "nom-de-marge", data })
    );
  });

  const traits: string[] = [];
  for (const p of scene.marques) {
    if (!p.trait) continue;
    traits.push(element("path", { d: cheminDuTrait(g, p), class: "trait", "data-trait": p.cle, opacity: p.trait.opacite, style: `fill:none;${p.trait.style};pointer-events:none` }));
    if (p.trait.pointe) traits.push(element("path", { d: cheminDeLaPointe(g, p, p.trait.pointe), class: "pointe", "data-pointe": p.cle, "data-sens": p.trait.pointe, opacity: Math.min(1, p.trait.opacite + 0.2), style: `fill:${p.sigle && CONTOURS[p.sigle].attenue ? gris : encre};stroke:none;pointer-events:none` }));
  }

  return (
    `<g class="decor">${decor.join("")}${cercles.join("")}</g>` +
    `<g class="noms">${noms.join("")}</g>` +
    `<g class="traits">${traits.join("")}</g>` +
    `<g class="marques">${scene.marques.map(p => corpsDeMarque(g, p)).join("")}</g>` +
    coeur(scene) +
    `<g data-visee="1"></g>`
  );
}

/** La légende des sigles présents : le corps de la marque, son trait, son nom. Elle passe à la ligne. */
function legendeDeLaCorolle(scene: SceneDeLaCorolle, x0: number, y0: number, largeur: number): { contenu: string; y: number } {
  const presents = new Set<Provenance>();
  let sansAppui = false;
  for (const p of scene.marques)
    if (p.appui && p.sigle) presents.add(p.sigle);
    else sansAppui = true;
  const entrees: Array<{ corps: string; trait: string | null; texte: string }> = ORDRE_DES_TRAITS.filter(s => presents.has(s)).map(s => ({
    corps: styleDeLaMarque(s, encre, 3.4),
    trait: styleDuTrait(s, encre),
    texte: `${s} ${STATUT_DE_PROVENANCE[s]}, ${CONTOURS[s].dessin}`,
  }));
  if (sansAppui) entrees.push({ corps: styleDeLaMarqueSansAppui(), trait: null, texte: TRAIT_SANS_APPUI.dessin });
  const parts: string[] = [];
  let x = x0;
  let y = y0;
  for (const e of entrees) {
    const w = 34 + largeurDuTexte(e.texte, TEXTE.annexe) + 14;
    if (x > x0 && x + w > largeur - 12) {
      x = x0;
      y += 14;
    }
    if (e.trait) parts.push(element("line", { x1: x, y1: y, x2: x + 18, y2: y, style: e.trait }));
    parts.push(element("circle", { cx: x + 24, cy: y, r: 3.4, style: e.corps }));
    parts.push(texte(x + 32, y, e.texte, { taille: TEXTE.annexe, couleur: encre }));
    x += w;
  }
  if (entrees.length) y += 18;
  return { contenu: parts.join(""), y };
}

/** Le pied : la règle, les comptes, ce qui n'est pas dessiné, les catégories vides, la légende des sigles. */
function pied(spec: SpecRelations, lecture: LectureDesRelations, scene: SceneDeLaCorolle, y0: number): { contenu: string; y: number } {
  const g = scene.geometrie;
  const parts: string[] = [];
  const x0 = 12;
  let y = y0;
  const max = Math.floor((g.largeur - 24) / (TEXTE.pied * 0.56));
  const ligne = (t: string, coul = gris) => {
    for (const l of enLignes(t, max)) {
      parts.push(texte(x0, y, l, { taille: TEXTE.pied, couleur: coul }));
      y += 14;
    }
  };
  const { secteurs, vides, articles } = groupesDeLaCorolle(lecture);
  ligne(REGLE_DE_LA_COROLLE, encre);
  if (scene.jusque !== null) ligne(`Lecture arrêtée à ${scene.jusque} : les articles parus après ne comptent pas.`, encre);
  for (const s of scene.secteurs) {
    const lu = secteurs.find(x => x.groupe.cle === s.cle)!;
    const t = `${g.etroit ? `${s.numero} · ` : ""}${s.libelle} : ${pluriel(lu.avecAppui, "marque")}${lu.sansAppui ? `, ${lu.sansAppui} sans appui, au bord` : ""}${s.calculee ? " (calculé, non établi)" : ""}${s.echelle ? ` — ${s.echelle}` : ""}`;
    parts.push(`<g data-compte-du-secteur="${echapper(s.cle)}">`);
    ligne(t, s.teinte);
    parts.push(`</g>`);
    if (s.autres) ligne(`${s.court} : ${nombre(s.dessinees)} dessinées sur ${nombre(s.total)}. Les ${nombre(s.autres)} autres, les moins attestées, sont comptées au bord.`);
  }
  if (!scene.secteurs.length) ligne("Aucune marque à dessiner dans cette lecture.", encre);
  if (scene.rangs > 1) ligne(NOTE_DES_RANGS);
  for (const a of articles) ligne(`${a.groupe.libelle} : ${nombre(a.groupe.total)}, sur la ligne des années et dans la liste ; un article n'est pas une marque du dessin.`);
  y += 2;
  const legende = legendeDeLaCorolle(scene, x0, y, g.largeur);
  parts.push(legende.contenu);
  y = legende.y;
  if (vides.length) ligne(`Loges vides, en pointillé : ${vides.map(v => (v.groupe.absence ? `${v.groupe.libelle} (${v.groupe.absence})` : v.groupe.libelle)).join(" ; ")}.`);
  for (const gl of lecture.groupes) if (gl.groupe.calculee && !gl.dessine && gl.groupe.choisi && gl.groupe.total > 0) ligne(`${gl.groupe.mention ?? gl.groupe.libelle} — couche calculée, éteinte.`);
  if (lecture.masquees) ligne(`${pluriel(lecture.masquees, "marque masquée", "marques masquées")}, ${lecture.masquees > 1 ? "comptées" : "comptée"}.`);
  return { contenu: parts.join(""), y: y + 4 };
}

function corpsDeLaCorolle(spec: SpecRelations, lecture: LectureDesRelations, scene: SceneDeLaCorolle, prefixe: string): { contenu: string; hauteur: number } {
  const p = pied(spec, lecture, scene, scene.geometrie.hauteur + 12);
  return { contenu: disqueDeLaCorolle(scene, prefixe) + `<g class="pied">${p.contenu}</g>`, hauteur: p.y };
}

/** La corolle en mots, pour qui ne la voit pas. */
export function descriptionDeLaCorolle(scene: SceneDeLaCorolle): string {
  const avecArticle = scene.marques.filter(p => p.articles > 0).length;
  return `${pluriel(scene.secteurs.length, "catégorie")}, ${pluriel(scene.marques.length, "marque")}, dont ${avecArticle} ${avecArticle > 1 ? "reliées" : "reliée"} par un article au moins${scene.vides ? ` ; ${pluriel(scene.vides.loges.length, "catégorie vide", "catégories vides")}` : ""}`;
}

/** La largeur d'une corolle : celle du conteneur, de 280 à 1 000 pixels. */
function largeurDeLaCorolle(taille: Taille | undefined): { nom: "vignette" | "figure" | "planche"; largeur: number } {
  if (taille === "vignette") return { nom: "vignette", largeur: LARGEUR_DE_LA_VIGNETTE };
  if (taille === "planche") return { nom: "planche", largeur: LARGEUR_DE_LA_PLANCHE };
  const voulue = typeof taille === "object" && Number.isFinite(taille.largeur) ? taille.largeur : 720;
  return { nom: "figure", largeur: Math.round(borne(voulue, LARGEUR_MIN_DE_LA_FIGURE, LARGEUR_MAX_DE_LA_COROLLE)) };
}

export function dessinerCorolle(spec: SpecRelations, taille: Taille = "figure", etat?: EtatDeLecture, options: OptionsDeLaCorolle = {}): string {
  const e = etat ?? etatInitial(spec);
  const t = largeurDeLaCorolle(taille);
  const prefixe = `co${spec.centre.id}${t.nom.charAt(0)}`;
  const jusque = options.jusque ?? null;
  const lecture = lectureJusquEn(spec, e, jusque);
  if (t.nom === "vignette") return vignette(spec, lecture, prefixe);
  const scene = sceneDUneLecture(spec, lecture, t.largeur, options.ouvert ?? null, jusque);
  if (t.nom === "figure") return figure(spec, lecture, scene, prefixe);
  return planche(spec, lecture, scene, e, prefixe);
}

function figure(spec: SpecRelations, lecture: LectureDesRelations, scene: SceneDeLaCorolle, prefixe: string): string {
  const corps = corpsDeLaCorolle(spec, lecture, scene, prefixe);
  return envelopper(scene.geometrie.largeur, corps.hauteur, "corolle figure", `Corolle des relations de ${spec.centre.nom} : ${descriptionDeLaCorolle(scene)}`, prefixe, STYLE_DE_LA_COROLLE + corps.contenu);
}

/**
 * La figure et sa scène, calculées une fois : la page a besoin des deux (le dessin à monter, les
 * places pour viser et pour le mouvement). `svg` est la chaîne de `dessinerCorolle` à cette largeur.
 */
export function figureDeLaCorolle(spec: SpecRelations, largeur: number, etat?: EtatDeLecture, options: OptionsDeLaCorolle = {}): { svg: string; scene: SceneDeLaCorolle; lecture: LectureDesRelations } {
  const t = largeurDeLaCorolle({ nom: "figure", largeur });
  const jusque = options.jusque ?? null;
  const lecture = lectureJusquEn(spec, etat ?? etatInitial(spec), jusque);
  const scene = sceneDUneLecture(spec, lecture, t.largeur, options.ouvert ?? null, jusque);
  return { svg: figure(spec, lecture, scene, `co${spec.centre.id}f`), scene, lecture };
}

/** Le dessin du rendu « Graphe » : la corolle pour une plante ou une molécule sans second saut, les anneaux sinon. */
export function dessinerLeGraphe(spec: SpecRelations, taille: Taille = "figure", etat?: EtatDeLecture, options: OptionsDeLaCorolle = {}): string {
  return corolleConvient(spec) ? dessinerCorolle(spec, taille, etat, options) : dessinerGraphe(spec, taille, etat);
}

/** La vignette : les secteurs en parts teintées, sans marque ni texte. */
function vignette(spec: SpecRelations, lecture: LectureDesRelations, prefixe: string): string {
  const P = ranger(lecture, null, true);
  const c = LARGEUR_DE_LA_VIGNETTE / 2;
  const parts = [element("circle", { cx: c, cy: c, r: 3, style: `fill:${encre};stroke:none` })];
  for (const s of P.S) parts.push(element("path", { d: part(c, c, 5, 16.5, s.a0, s.a1), style: `fill:${teinteDuGroupe(s.g.groupe.echelle)};fill-opacity:0.75;stroke:none`, "data-secteur": s.g.groupe.cle }));
  if (P.vides.length || !P.S.length) {
    const [a, b] = P.S.length ? [P.v0, P.v1] : [0.15, TAU - 0.15];
    parts.push(element("path", { d: part(c, c, 5, 16.5, a, b), style: `fill:url(#${prefixe}-hachures);stroke:none`, "data-absences": P.vides.length }));
  }
  const mots = `${pluriel(P.S.length, "catégorie")}${P.vides.length ? `, ${pluriel(P.vides.length, "vide")}` : ""}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 corolle vignette" width="36" height="36" viewBox="0 0 36 36" role="img" aria-label="${echapper(`Vignette de la corolle de ${spec.centre.nom} : ${mots}`)}">` +
    `<defs>${element("pattern", { id: `${prefixe}-hachures`, width: 2, height: 2, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, element("line", { x1: 0, y1: 0, x2: 0, y2: 2, style: `stroke:${gris};stroke-width:0.8` }))}</defs>` +
    parts.join("") +
    `</svg>`
  );
}

/** La planche : titre, date de l'instantané, comptes, empreinte ; la corolle avec ses noms ; la frise ; l'annexe des lignes. */
function planche(spec: SpecRelations, lecture: LectureDesRelations, scene: SceneDeLaCorolle, etat: EtatDeLecture, prefixe: string): string {
  const largeur = LARGEUR_DE_LA_PLANCHE;
  const marge = 20;
  const interieur = largeur - 2 * marge;
  const max = Math.floor(interieur / (TEXTE.secondaire * 0.56));
  const parts: string[] = [];
  let y = marge + 10;
  const ecrire = (t: string, taille: number, h: number, o: { couleur?: string; poids?: number } = {}) => {
    parts.push(texte(marge, y, t, { taille, couleur: o.couleur ?? encre, poids: o.poids }));
    y += h;
  };
  ecrire(couper(`Relations — ${spec.centre.nom}`, Math.floor(interieur / (TEXTE.titre * 0.56))), TEXTE.titre, 20, { poids: 600 });
  parts.push(texte(marge, y, `Instantané du ${dateDInstantane(spec.instantane)} — ${spec.centre.type} n° ${spec.centre.id}, ${spec.centre.adresse}`, { taille: TEXTE.secondaire, couleur: gris, classe: "date-de-l-instantane" }));
  y += 15;
  const parSigle = PROVENANCES.filter(s => lecture.parSigle[s]).map(s => `${s} ${lecture.parSigle[s]}`);
  ecrire(`${descriptionDuGraphe(lecture)}${parSigle.length ? ` (${parSigle.join(", ")})` : ""} ; ${pluriel(spec.lignes.length, "ligne")} dans la table jumelle.`, TEXTE.secondaire, 14);
  const { exclus, masques } = etat;
  ecrire(
    `Lecture : ${pluriel(exclus.temoins.length, "témoin exclu", "témoins exclus")}, ${pluriel(exclus.sigles.length, "sigle exclu", "sigles exclus")}, ${pluriel(masques.marques.length + masques.groupes.length + masques.temoins.length, "masque")} ; empreinte ${empreinteAfficheeDe(spec, etat)}.`,
    TEXTE.annexe,
    11,
    { couleur: gris }
  );
  for (const p of [...spec.regles.plafonds, ...(spec.regles.sansDate.length ? [`Sans date, donc gardées entières : ${spec.regles.sansDate.join(", ")}.`] : [])])
    for (const l of enLignes(p, max)) ecrire(l, TEXTE.annexe, 11, { couleur: gris });
  y += 4;
  const corps = corpsDeLaCorolle(spec, lecture, scene, prefixe);
  parts.push(`<g transform="translate(0 ${n(y)})">${corps.contenu}</g>`);
  y += corps.hauteur + 10;
  ecrire("Les témoins", TEXTE.secondaire, 8, { poids: 600 });
  const frise = corpsDeLaFrise(lecture, interieur, prefixe);
  parts.push(`<g transform="translate(${marge} ${n(y)})">${frise.contenu}</g>`);
  y += frise.hauteur + 10;
  ecrire("Annexe : les lignes de la figure (table, ligne, sigle, marque, état dans cette lecture)", TEXTE.secondaire, 14, { poids: 600 });
  const annexe = annexeDesLignes(spec.lignes, lecture.groupes.flatMap(x => x.marques), etat, marge, y, interieur);
  parts.push(annexe.contenu);
  return envelopper(largeur, annexe.y + marge, "corolle planche", `Planche des relations de ${spec.centre.nom}`, prefixe, STYLE_DE_LA_COROLLE + parts.join(""));
}

