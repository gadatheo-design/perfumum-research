/**
 * Lot X2 : ce qui bouge et ce qui se vise dans la corolle, en fonctions pures.
 *
 *   - `interpolerLesScenes(a, b, t)` : l'image entre deux scènes ; t = 0 rend a, t = 1 rend b. Une
 *     marque présente avant et après va de son ancienne place à la nouvelle, en angle et en distance
 *     autour du centre, pas en ligne droite ; lent, rapide, lent. Une marque qui entre paraît à sa
 *     place sur les derniers 40 % ; une marque qui sort s'efface sur les premiers 30 %. Le
 *     déplacement dit « c'est le même objet », et rien d'autre ;
 *   - `dessinerLaVisee` : l'anneau, la pastille et les traits d'une marque visée ou gardée ;
 *   - `dessinerLeDepart`, `imageDeDepart`, `dessinerLAttente` : changer de centre, en deux temps ;
 *   - les phrases du bandeau et de la ligne des années, l'ordre du clavier, la recherche.
 *
 * Le composant qui joue ces images (client/src/lib/lecteurDeLaCorolle.ts) ne pose que `transform`,
 * `opacity`, `r`, `cx`, `cy` et `d` : tout style reste ici.
 */
import { comparerNaturel, sansAccents } from "../ordreNaturel";
import { cheminDeLaPointe, cheminDuLosange, cheminDuTrait, enMarge, geometrieDeLaCorolle, groupesDeLaCorolle, pointDUnePlace, type GeometrieDeLaCorolle, type PlaceDeMarque, type SceneDeLaCorolle } from "./corolle";
import { etendueDesAnnees, lectureJusquEn, lireRelations, type EtatDeLecture, type LectureDesRelations } from "./etat";
import { defsDuDessin } from "./frise";
import type { SpecRelations } from "./spec";
import { echapper, element, n, point, texte } from "./svg";
import { TEXTE, couper, largeurDuTexte } from "./tailles";
import { VARIABLE_ACTIVE, VARIABLE_DU_TEXTE_NEUTRE, VARIABLE_DU_TRAIT_NEUTRE, VARIABLE_ENCRE, VARIABLE_FOND, couleur } from "./teintes";

const TAU = Math.PI * 2;
const borne = (x: number) => Math.max(0, Math.min(1, x));
const pluriel = (k: number, mot: string, motPluriel = `${mot}s`) => `${k} ${k > 1 ? motPluriel : mot}`;
const encre = couleur(VARIABLE_ENCRE);
const gris = couleur(VARIABLE_DU_TEXTE_NEUTRE);
const filet = couleur(VARIABLE_DU_TRAIT_NEUTRE);
const fond = couleur(VARIABLE_FOND);
const action = couleur(VARIABLE_ACTIVE);

// ——— Le mouvement de continuité ———

/** Les durées, en millisecondes : une lecture (sigle, témoin, masque), un pas d'année, un secteur ou une page, un changement de centre. */
export const DUREES = { lecture: 520, annee: 340, secteur: 850, centre: 600 } as const;
/** Rejouer les années : un pas toutes les 160 ms ; mouvement éteint, dix ans toutes les 900 ms. */
export const REJOUER = { pas: 160, pasSansMouvement: 900, anneesSansMouvement: 10, etapes: 75 } as const;
/** Un passage plus vieux n'est plus un voyage. */
export const AGE_MAX_D_UN_PASSAGE = 8000;

/** L'écart d'angle le plus court de a à b, signé. */
export const plusCourt = (a: number, b: number): number => ((((b - a + Math.PI) % TAU) + TAU) % TAU) - Math.PI;
/** Lent, rapide, lent. */
export const doux = (x: number): number => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

export interface MarqueEnMouvement {
  cle: string;
  angle: number;
  distance: number;
  rayon: number;
  opacite: number;
  /** Elle est dans les deux scènes, elle entre, ou elle sort. */
  presence: "reste" | "entre" | "sort";
}

export interface ImageDeLaCorolle {
  marques: MarqueEnMouvement[];
  /** L'opacité du décor d'avant (secteurs, noms) et de celui d'après : ils s'effacent puis reviennent, sans se déplacer. */
  decor: { ancien: number; nouveau: number };
  /** L'empreinte du décor vers lequel l'image va. */
  empreinte: string;
}

const estUneScene = (x: SceneDeLaCorolle | ImageDeLaCorolle): x is SceneDeLaCorolle => "geometrie" in x;

/** Une scène, comme une image immobile. */
export const imageDUneScene = (scene: SceneDeLaCorolle): ImageDeLaCorolle => ({
  marques: scene.marques.map(p => ({ cle: p.cle, angle: p.angle, distance: p.distance, rayon: p.rayon, opacite: p.opacite, presence: "reste" })),
  decor: { ancien: 0, nouveau: 1 },
  empreinte: scene.decor,
});

/**
 * L'image entre a et b, à l'instant t (de 0 à 1). `a` est une scène, ou l'image où un mouvement en
 * cours s'est arrêté : un changement pendant un mouvement repart des places en cours.
 */
export function interpolerLesScenes(a: SceneDeLaCorolle | ImageDeLaCorolle, b: SceneDeLaCorolle, t: number): ImageDeLaCorolle {
  const depart = estUneScene(a) ? imageDUneScene(a) : a;
  const u = borne(t);
  if (u >= 1) return imageDUneScene(b);
  const d = doux(u);
  const avant = new Map(depart.marques.map(m => [m.cle, m]));
  const apres = new Set(b.marques.map(p => p.cle));
  const marques: MarqueEnMouvement[] = [];
  for (const p of b.marques) {
    const m = avant.get(p.cle);
    if (!m) {
      marques.push({ cle: p.cle, angle: p.angle, distance: p.distance, rayon: p.rayon, opacite: p.opacite * borne((u - 0.6) / 0.4), presence: "entre" });
      continue;
    }
    marques.push({
      cle: p.cle,
      angle: m.angle + plusCourt(m.angle, p.angle) * d,
      distance: m.distance + (p.distance - m.distance) * d,
      rayon: m.rayon + (p.rayon - m.rayon) * d,
      opacite: m.opacite + (p.opacite - m.opacite) * d,
      presence: "reste",
    });
  }
  for (const m of depart.marques) if (!apres.has(m.cle)) marques.push({ ...m, opacite: m.opacite * borne(1 - u / 0.3), presence: "sort" });
  const meme = depart.empreinte === b.decor;
  const decor = meme
    ? { ancien: depart.decor.ancien * borne(1 - u / 0.45), nouveau: depart.decor.nouveau + (1 - depart.decor.nouveau) * d }
    : { ancien: Math.max(depart.decor.ancien, depart.decor.nouveau) * borne(1 - u / 0.45), nouveau: borne((u - 0.55) / 0.45) };
  return { marques, decor, empreinte: b.decor };
}

/** Ce que le lecteur pose sur une marque en mouvement : des attributs de géométrie, aucun style. */
export interface PoseDeMarque {
  cx: string;
  cy: string;
  r: string;
  opacite: string;
  /** Le corps d'un énoncé. */
  losange: string;
  trait: string;
  pointe: (sens: "vers la marque" | "vers le centre") => string;
}

export function poseDUneMarque(g: GeometrieDeLaCorolle, m: MarqueEnMouvement): PoseDeMarque {
  const [x, y] = pointDUnePlace(g, m);
  return { cx: n(x), cy: n(y), r: n(m.rayon), opacite: n(m.opacite), losange: cheminDuLosange(x, y, m.rayon), trait: cheminDuTrait(g, m), pointe: sens => cheminDeLaPointe(g, m, sens) };
}

/** Une opacité, écrite comme le dessin l'écrit. */
export const ecrireOpacite = (x: number): string => n(borne(x));

// ——— Changer de centre, en deux temps ———

/** Ce que la page retient entre le départ et l'arrivée (client/src/lib/passage.ts), en mémoire vive seulement. */
export interface Passage {
  de: { type: string; id: number | string; nom: string };
  vers: { type: string; id: number | string; nom: string };
  /** L'angle de la marque choisie, dans la figure quittée. */
  angle: number;
  /** Sa distance au centre, en part du rayon du bord. */
  part: number;
  /** L'heure du départ, en millisecondes. */
  heure: number;
}

/** Un passage vise-t-il ce centre, depuis moins de huit secondes ? */
export const passageValable = (p: Passage | null, centre: { type: string; id: number | string }, maintenant: number): p is Passage => arriveeValable(p, centre, maintenant);

/**
 * Lot X2b : la même règle pour ce que la page retient d'un « Mettre au centre », avec ou sans voyage :
 * ce centre-là, et moins de huit secondes.
 */
export function arriveeValable<T extends { vers: { type: string; id: number | string }; heure: number }>(a: T | null, centre: { type: string; id: number | string }, maintenant: number): a is T {
  return a !== null && a.vers.type === centre.type && String(a.vers.id) === String(centre.id) && maintenant - a.heure >= 0 && maintenant - a.heure < AGE_MAX_D_UN_PASSAGE;
}

/** Ce qu'il faut retenir en quittant une scène par une de ses marques. */
export function passageDepuis(scene: SceneDeLaCorolle, cle: string, heure: number): Passage | null {
  const p = scene.marques.find(m => m.cle === cle);
  if (!p) return null;
  return { de: { type: scene.centre.type, id: scene.centre.id, nom: scene.centre.nom }, vers: { type: p.type, id: p.id, nom: p.nom }, angle: p.angle, part: p.distance / scene.geometrie.R, heure };
}

const RAYON_D_UN_POINT = 3.4;
const styleDuCoeur = `fill:${fond};stroke:${filet};stroke-width:1`;
const styleDuPoint = `fill:${fond};stroke:${encre};stroke-width:1.1`;

/**
 * Le départ (A), à l'instant t : la marque choisie vient au centre et devient le cœur, avec son nom ;
 * l'ancien cœur part du centre vers le point opposé (même angle + 180°, même distance) et rapetisse
 * jusqu'à une marque, son nom au-dessus. La page fait glisser le reste d'un bloc (`glissementDuDepart`).
 */
export function dessinerLeDepart(scene: SceneDeLaCorolle, cle: string, t: number): string {
  const g = scene.geometrie;
  const p = scene.marques.find(m => m.cle === cle);
  if (!p) return "";
  const d = doux(borne(t));
  const [mx, my] = pointDUnePlace(g, p);
  const [gx, gy] = glissementDuDepart(scene, cle, t);
  const nouveau = { x: mx + gx, y: my + gy, r: p.rayon + (g.r0 - p.rayon) * d };
  const ancien = { x: g.cx + gx, y: g.cy + gy, r: g.r0 + (RAYON_D_UN_POINT - g.r0) * d };
  const lettres = (largeur: number, taille: number) => Math.max(4, Math.floor(largeur / (taille * 0.56)));
  return (
    element("circle", { cx: ancien.x, cy: ancien.y, r: ancien.r, style: styleDuCoeur, "data-ancien-coeur": "1" }) +
    texte(ancien.x, ancien.y - ancien.r - 8, couper(scene.centre.nom, 28), { taille: TEXTE.secondaire, couleur: gris, ancre: "middle", halo: fond }) +
    element("circle", { cx: nouveau.x, cy: nouveau.y, r: nouveau.r, style: styleDuCoeur, "data-nouveau-coeur": "1" }) +
    `<g opacity="${n(borne((d - 0.35) / 0.65))}">${texte(nouveau.x, nouveau.y, couper(p.nom, lettres(1.75 * g.r0, TEXTE.secondaire)), { taille: TEXTE.secondaire, couleur: encre, poids: 600, ancre: "middle" })}</g>`
  );
}

/** De combien la vue glisse au départ : la marque choisie arrive au centre. */
export function glissementDuDepart(scene: SceneDeLaCorolle, cle: string, t: number): [number, number] {
  const g = scene.geometrie;
  const p = scene.marques.find(m => m.cle === cle);
  if (!p) return [0, 0];
  const d = doux(borne(t));
  const [mx, my] = pointDUnePlace(g, p);
  return [(g.cx - mx) * d, (g.cy - my) * d];
}

/** Le glissement du départ, tel qu'il s'écrit dans `transform`. */
export function transformDuDepart(scene: SceneDeLaCorolle, cle: string, t: number): string {
  const [x, y] = glissementDuDepart(scene, cle, t);
  return `translate(${n(x)} ${n(y)})`;
}

/** Au départ, ce qui n'est ni la marque choisie ni le cœur s'efface sur la première moitié. */
export const opaciteDuDepart = (t: number): number => borne(1 - borne(t) / 0.5);

/** À l'arrivée, le point d'un ancien centre sans marque s'efface sur les premiers 30 %, comme une marque qui sort. */
export const opaciteDuPointDuPassage = (t: number): number => borne(1 - borne(t) / 0.3);

/** La marque de l'ancien centre dans la nouvelle figure, s'il en a une : la première, dans l'ordre des secteurs. */
export const marqueDeLAncienCentre = (scene: SceneDeLaCorolle, passage: Passage): PlaceDeMarque | null =>
  scene.marques.find(m => m.type === passage.de.type && String(m.id) === String(passage.de.id)) ?? null;

/**
 * L'arrivée (B) : l'image d'où part la nouvelle figure. La marque de l'ancien centre part du point
 * opposé et rejoint sa place le long du cercle, l'angle par le plus court ; les autres paraissent à
 * leur place, les noms en dernier (`interpolerLesScenes` depuis cette image).
 */
export function imageDeDepart(scene: SceneDeLaCorolle, passage: Passage): ImageDeLaCorolle {
  const p = marqueDeLAncienCentre(scene, passage);
  return {
    marques: p ? [{ cle: p.cle, angle: passage.angle + Math.PI, distance: passage.part * scene.geometrie.R, rayon: RAYON_D_UN_POINT, opacite: 1, presence: "reste" }] : [],
    decor: { ancien: 0, nouveau: 0 },
    empreinte: "",
  };
}

/** Le point de l'ancien centre, au point opposé, son nom au-dessus : en attendant la lecture, et quand il n'a pas de marque à rejoindre. */
export function pointDuPassage(g: GeometrieDeLaCorolle, passage: Passage): string {
  const [x, y] = point(g.cx, g.cy, passage.part * g.R, passage.angle + Math.PI);
  return (
    element("circle", { cx: x, cy: y, r: RAYON_D_UN_POINT, style: styleDuPoint, "data-point-du-passage": `${passage.de.type}:${passage.de.id}` }) +
    texte(x, y - RAYON_D_UN_POINT - 8, couper(passage.de.nom, 28), { taille: TEXTE.secondaire, couleur: gris, ancre: "middle", halo: fond, classe: "nom-du-passage" })
  );
}

/** En attendant la lecture, le cadre montre le cœur et le point d'où l'on vient. */
export function dessinerLAttente(largeur: number, passage: Passage): string {
  const g = geometrieDeLaCorolle(largeur);
  const prefixe = "coattente";
  const lettres = Math.max(4, Math.floor((1.75 * g.r0) / (TEXTE.secondaire * 0.56)));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 corolle attente" width="${n(g.largeur)}" height="${n(g.hauteur)}" viewBox="0 0 ${n(g.largeur)} ${n(g.hauteur)}" role="img" aria-label="${echapper(`${passage.vers.nom} : lecture des relations`)}">` +
    defsDuDessin(prefixe) +
    element("circle", { cx: g.cx, cy: g.cy, r: g.R, style: `fill:none;stroke:${filet};stroke-width:0.8` }) +
    element("circle", { cx: g.cx, cy: g.cy, r: g.r0, style: styleDuCoeur }) +
    texte(g.cx, g.cy, couper(passage.vers.nom, lettres), { taille: TEXTE.secondaire, couleur: encre, poids: 600, ancre: "middle" }) +
    pointDuPassage(g, passage) +
    `</svg>`
  );
}

// ——— Viser, garder, chercher ———

export interface Visee {
  /** La marque visée (survol, flèches). */
  visee: string | null;
  /** La marque gardée (clic, toucher, Entrée). */
  gardee: string | null;
  /** Les marques qu'un article visé ou gardé soutient : un trait les relie au cœur. */
  reliees: readonly string[];
  /** Les marques que la recherche a trouvées : cerclées. */
  cerclees: readonly string[];
}

/** La pastille coupe son nom à tant de signes. */
export const SIGNES_DE_LA_PASTILLE = 34;

export const VISEE_VIDE: Visee = { visee: null, gardee: null, reliees: [], cerclees: [] };

/** L'anneau, la pastille et les traits de visée : un fragment SVG, à poser dans la couche `data-visee`. */
export function dessinerLaVisee(scene: SceneDeLaCorolle, v: Visee): string {
  const g = scene.geometrie;
  const places = new Map(scene.marques.map(p => [p.cle, p]));
  const parts: string[] = [];
  const contour = (p: PlaceDeMarque, ecart: number, epaisseur: number) => {
    const [x, y] = pointDUnePlace(g, p);
    return p.forme === "losange"
      ? element("path", { d: cheminDuLosange(x, y, p.rayon + ecart), style: `fill:none;stroke:${action};stroke-width:${epaisseur}` })
      : element("circle", { cx: x, cy: y, r: p.rayon + ecart, style: `fill:none;stroke:${action};stroke-width:${epaisseur}` });
  };
  for (const cle of v.cerclees) {
    const p = places.get(cle);
    if (p) parts.push(`<g data-cerclee="${echapper(cle)}">${contour(p, 2.4, 1)}</g>`);
  }
  for (const cle of v.reliees) {
    const p = places.get(cle);
    if (p) parts.push(element("path", { d: cheminDuTrait(g, p), "data-reliee": cle, style: `fill:none;stroke:${action};stroke-width:1;stroke-opacity:0.7` }) + contour(p, 1.6, 0.8));
  }
  const pastille = (p: PlaceDeMarque) => {
    const [x, y] = pointDUnePlace(g, p);
    // Le même nom que la marge : d'un énoncé, l'objet ; « … » quand le nom commence par celui du centre. Le bandeau garde le nom entier.
    const t = couper(enMarge(p.type, p.nom, scene.centre.nom), SIGNES_DE_LA_PASTILLE);
    const w = largeurDuTexte(t, TEXTE.pastille) + 12;
    const cx = Math.max(w / 2 + 4, Math.min(g.largeur - w / 2 - 4, x));
    const cy = y - p.rayon - 15 < 10 ? y + p.rayon + 15 : y - p.rayon - 15;
    return (
      element("rect", { x: cx - w / 2, y: cy - 9, width: w, height: 18, rx: 4, style: `fill:${fond};stroke:${action};stroke-width:0.8` }) +
      texte(cx, cy, t, { taille: TEXTE.pastille, couleur: encre, ancre: "middle", classe: "pastille" })
    );
  };
  const marquer = (cle: string, visee: boolean) => {
    const p = places.get(cle);
    if (!p) return;
    const morceaux: string[] = [];
    if (p.trait || visee) morceaux.push(element("path", { d: cheminDuTrait(g, p), style: `fill:none;stroke:${action};stroke-width:${visee ? 2.4 : 1.6};stroke-linecap:butt` }));
    // Le trait d'une transformation visée coule dans son sens : le seul mouvement en boucle, et il cesse dès qu'on ne la vise plus.
    if (visee && p.trait?.pointe) {
      morceaux.push(element("path", { d: cheminDuTrait(g, p), class: `coule${p.trait.pointe === "vers le centre" ? " vers-le-centre" : ""}`, style: `fill:none;stroke:${fond};stroke-width:1.2;stroke-dasharray:4 8` }));
      morceaux.push(element("path", { d: cheminDeLaPointe(g, p, p.trait.pointe), style: `fill:${action};stroke:none` }));
    }
    morceaux.push(contour(p, 3, 1.6), pastille(p));
    parts.push(`<g data-${visee ? "marque-visee" : "marque-gardee"}="${echapper(cle)}">${morceaux.join("")}</g>`);
  };
  if (v.gardee && v.gardee !== v.visee) marquer(v.gardee, false);
  if (v.visee) marquer(v.visee, true);
  return parts.join("");
}

/** Les marques dessinées d'une lecture, par clé. */
const marquesDesSecteurs = (lecture: LectureDesRelations) => groupesDeLaCorolle(lecture).secteurs.flatMap(g => g.marques.filter(m => !m.masquee));

/** Les autres marques que les mêmes articles rapportent. Cela ne dit rien d'un lien entre elles. */
export function marquesDesMemesArticles(lecture: LectureDesRelations, cle: string): string[] {
  const toutes = marquesDesSecteurs(lecture);
  const siens = new Set(toutes.find(m => m.marque.cle === cle)?.temoins ?? []);
  if (!siens.size) return [];
  return toutes.filter(m => m.marque.cle !== cle && m.temoins.some(t => siens.has(t))).map(m => m.marque.cle);
}

/** Les marques qu'un article soutient. */
export const marquesDUnArticle = (lecture: LectureDesRelations, article: number): string[] =>
  marquesDesSecteurs(lecture).filter(m => m.temoins.includes(article)).map(m => m.marque.cle);

export const PHRASE_DES_MEMES_ARTICLES = "Cela ne dit rien d'un lien entre eux.";

/** « 22 articles, de 1963 à 2010 » : les articles d'une marque, et leurs années. */
export function phraseDesArticles(annees: Array<number | null>): string {
  if (!annees.length) return "aucun article";
  const dates = annees.filter((a): a is number => a !== null);
  const sans = annees.length - dates.length;
  const [min, max] = [Math.min(...dates), Math.max(...dates)];
  const quand = !dates.length ? "sans date" : min === max ? String(min) : `de ${min} à ${max}`;
  return `${pluriel(annees.length, "article")}, ${quand}${sans && dates.length ? `, dont ${sans} sans date` : ""}`;
}

/** « Restés clairs : 29 autres objets rapportés par ces mêmes articles. Cela ne dit rien d'un lien entre eux. » */
export const phraseDesMemesArticles = (k: number): string =>
  k ? `Restés clairs : ${k} ${k > 1 ? "autres objets rapportés" : "autre objet rapporté"} par ces mêmes articles. ${PHRASE_DES_MEMES_ARTICLES}` : "Aucun autre objet n'est rapporté par ces mêmes articles.";

/** La phrase qui suit le curseur des années. */
export function phraseDesAnnees(spec: SpecRelations, etat: EtatDeLecture, annee: number | null): string {
  const entiere = lireRelations(spec, etat);
  const rapportes = (l: LectureDesRelations) => marquesDesSecteurs(l).filter(m => m.temoins.length > 0).length;
  const total = rapportes(entiere);
  const sansDate = entiere.temoins.filter(t => t.actif && t.temoin.annee === null).length;
  const suite = "Les liens sans article n'ont pas de date : ils restent au bord.";
  if (annee === null) {
    const actifs = entiere.temoins.filter(t => t.actif).length;
    return `Toutes les années : ${pluriel(actifs, "article")}, ${pluriel(total, "objet rapporté", "objets rapportés")}. ${suite}`;
  }
  const lue = lectureJusquEn(spec, etat, annee);
  const actifs = lue.temoins.filter(t => t.actif).length;
  return `Jusqu'en ${annee} : ${pluriel(actifs, "article")}, ${pluriel(rapportes(lue), "objet rapporté", "objets rapportés")} sur ${total}. ${suite}${sansDate ? ` ${sansDate > 1 ? `${sansDate} articles sans date ne comptent` : "1 article sans date ne compte"} qu'à la fin.` : ""}`;
}

/** Les années que le curseur parcourt : de la première à la dernière ; au bout, toutes les années (null). */
export function anneesDuCurseur(spec: SpecRelations): { debut: number; fin: number } | null {
  const e = etendueDesAnnees(spec);
  return e ? { debut: e.debut, fin: e.fin } : null;
}

/** Le pas de « Rejouer les années » : un soixante-quinzième de l'étendue, un an au moins ; dix ans, mouvement éteint. */
export const pasDeRejeu = (debut: number, fin: number, mouvement: boolean): number => (mouvement ? Math.max(1, Math.round((fin - debut) / REJOUER.etapes)) : REJOUER.anneesSansMouvement);

/** L'ordre du clavier : par catégorie, puis par témoins, puis par nom. */
export function ordreDeParcours(scene: SceneDeLaCorolle): string[] {
  const rang = new Map(scene.secteurs.map((s, i) => [s.cle, i]));
  return [...scene.marques].sort((a, b) => rang.get(a.secteur)! - rang.get(b.secteur)! || b.articles - a.articles || comparerNaturel(a.nom, b.nom) || (a.cle < b.cle ? -1 : 1)).map(p => p.cle);
}

/** La marque suivante au clavier : `pas` de +1 ou −1 dans l'ordre ; `secteur` de +1 ou −1 : la première marque de la catégorie voisine. */
export function marqueVoisine(scene: SceneDeLaCorolle, cle: string | null, saut: { pas?: 1 | -1; secteur?: 1 | -1 }): string | null {
  const ordre = ordreDeParcours(scene);
  if (!ordre.length) return null;
  const i = cle === null ? -1 : ordre.indexOf(cle);
  if (saut.secteur) {
    const secteurs = scene.secteurs.map(s => s.cle);
    const ici = i < 0 ? (saut.secteur > 0 ? -1 : 0) : secteurs.indexOf(scene.marques.find(p => p.cle === cle)!.secteur);
    const vers = secteurs[(ici + saut.secteur + secteurs.length) % secteurs.length];
    const places = new Map(scene.marques.map(p => [p.cle, p]));
    return ordre.find(c => places.get(c)!.secteur === vers) ?? null;
  }
  const pas = saut.pas ?? 1;
  return ordre[i < 0 ? (pas > 0 ? 0 : ordre.length - 1) : (i + pas + ordre.length) % ordre.length];
}

/** Chercher dans la figure : les marques dont le nom contient le texte, sans casse ni accents ; les plus attestées d'abord. */
export function chercherDansLaCorolle(scene: SceneDeLaCorolle, cherche: string): string[] {
  const q = sansAccents(cherche).toLowerCase().trim();
  if (!q) return [];
  return [...scene.marques]
    .filter(p => sansAccents(p.nom).toLowerCase().includes(q))
    .sort((a, b) => b.articles - a.articles || comparerNaturel(a.nom, b.nom) || (a.cle < b.cle ? -1 : 1))
    .map(p => p.cle);
}
