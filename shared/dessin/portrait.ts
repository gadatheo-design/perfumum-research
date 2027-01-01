/**
 * Lot R4 : le portrait aux cinq échelles, une fonction pure. `dessinerPortrait(spec, taille, etat)`
 * rend une chaîne SVG ; même spécification, même état, même chaîne.
 *
 * Le centre est la fiche ouverte. Cinq anneaux concentriques : le rayon est l'échelle (moléculaire
 * au centre, espace à l'extérieur), la teinte celle de l'échelle. Dans chaque anneau, une marque par
 * objet lié : un trait court, radial, dont la forme dit la provenance (traits.ts) et dont la longueur
 * grandit avec le nombre de témoins (1 à 7 et plus : jamais une teneur). L'angle ne veut rien dire :
 * les marques sont rangées par groupe, puis comme la lecture complète les range (nombre de témoins,
 * puis nom), pour qu'un retrait ne déplace rien. Une couronne sans marque appuyée est hachurée, avec
 * sa phrase de lacune.
 */
import { STATUT_DE_PROVENANCE, type Provenance } from "../provenance";
import { etatInitial, lire, type CouronneLue, type EtatDeLecture, type Lecture, type MarqueLue, empreinteAffichee } from "./etat";
import { STYLE_DES_DESSINS, corpsDeLaFrise, defsDuDessin } from "./frise";
import type { LigneDessinee, SpecPortrait } from "./spec";
import { anneau, arc, dateDInstantane, echapper, element, n, point, texte } from "./svg";
import { TEXTE, couper, enLignes, largeurDuTexte, resoudreTaille, type Taille } from "./tailles";
import {
  VARIABLE_ACTIVE,
  VARIABLE_DU_TEXTE_NEUTRE,
  VARIABLE_DU_TRAIT_NEUTRE,
  VARIABLE_ENCRE,
  VARIABLE_FOND,
  couleur,
  nomDEchelle,
  teinteDe,
  type Echelle,
} from "./teintes";
import { ORDRE_DES_TRAITS, TRAIT_SANS_APPUI, styleDuTrait, styleSansAppui } from "./traits";

export const REGLE_DE_DISPOSITION =
  "Le rayon est l'échelle ; l'angle ne veut rien dire : les marques sont rangées par nombre de témoins puis par nom.";
export const REGLE_DE_LONGUEUR = "Longueur du trait : nombre de témoins (articles), de 1 à 7 et plus ; jamais une teneur ni une solidité.";
export const REGLE_DES_NOMS = "Au plus douze noms par couronne, les marques les plus attestées, quand la place le permet ; les autres au survol et dans la liste.";

/** Le pas minimal entre deux marques, en pixels ; au-delà, les moins attestées sont fondues. */
export const PAS_MINIMAL = 1.2;
export const NOMS_PAR_COURONNE = 12;
export const TEMOINS_POUR_LA_LONGUEUR_PLEINE = 7;
const ECART_ENTRE_GROUPES = 3;
const PLACES_DU_SEGMENT = 8;
const BANDE_MIN = 18;
/** Le plus grand écart, en radians, entre un nom et sa marque (un filet les relie). */
const DECALAGE_MAX_D_UN_NOM = 0.35;

const encre = couleur(VARIABLE_ENCRE);
const gris = couleur(VARIABLE_DU_TEXTE_NEUTRE);
const filet = couleur(VARIABLE_DU_TRAIT_NEUTRE);
const fond = couleur(VARIABLE_FOND);
const action = couleur(VARIABLE_ACTIVE);

const pluriel = (k: number, mot: string, motPluriel = `${mot}s`) => `${k} ${k > 1 ? motPluriel : mot}`;

export function dessinerPortrait(spec: SpecPortrait, taille: Taille = "figure", etat?: EtatDeLecture): string {
  const e = etat ?? etatInitial(spec);
  const lecture = lire(spec, e);
  const t = resoudreTaille(taille);
  const prefixe = `po${spec.centre.id}${t.nom.charAt(0)}`;
  if (t.nom === "vignette") return vignette(spec, lecture, prefixe);
  if (t.nom === "figure") {
    const corps = corpsDuPortrait(spec, lecture, t.largeur, prefixe, true);
    return envelopper(t.largeur, corps.hauteur, `portrait figure`, `Portrait aux cinq échelles de ${spec.centre.nom}`, prefixe, corps.contenu);
  }
  return planche(spec, lecture, e, t.largeur, prefixe);
}

export function envelopper(largeur: number, hauteur: number, classe: string, libelle: string, prefixe: string, contenu: string): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 ${classe}" width="${n(largeur)}" height="${n(hauteur)}" viewBox="0 0 ${n(largeur)} ${n(hauteur)}" role="img" aria-label="${echapper(libelle)}">` +
    STYLE_DES_DESSINS +
    defsDuDessin(prefixe) +
    contenu +
    `</svg>`
  );
}

/** Une couronne a-t-elle au moins une marque avec appui ? (masquer ne change rien.) */
const pleine = (c: CouronneLue) => c.avecAppui > 0;

// ——— La vignette : cinq arcs, sans texte ———

function vignette(spec: SpecPortrait, lecture: Lecture, prefixe: string): string {
  const parts: string[] = [];
  const c = 18;
  parts.push(element("circle", { cx: c, cy: c, r: 3, style: `fill:none;stroke:${filet};stroke-width:1` }));
  lecture.couronnes.forEach((cl, k) => {
    const r = 5.85 + k * 2.7;
    const style = pleine(cl) ? `fill:none;stroke:${teinteDe(cl.echelle)};stroke-width:2.2` : `fill:none;stroke:url(#${prefixe}-hachures);stroke-width:2.2`;
    parts.push(element("circle", { cx: c, cy: c, r, style, "data-echelle": cl.echelle, "data-pleine": pleine(cl) ? "1" : "0" }));
  });
  const etat = lecture.couronnes.map(cl => `${cl.echelle} ${pleine(cl) ? "pleine" : "hachurée"}`).join(", ");
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 portrait vignette" width="36" height="36" viewBox="0 0 36 36" role="img" aria-label="${echapper(`Vignette du portrait de ${spec.centre.nom} : ${etat}`)}">` +
    `<defs>${element(
      "pattern",
      { id: `${prefixe}-hachures`, width: 2, height: 2, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
      element("line", { x1: 0, y1: 0, x2: 0, y2: 2, style: `stroke:${gris};stroke-width:0.8` })
    )}</defs>` +
    parts.join("") +
    `</svg>`
  );
}

// ——— La figure ———

export interface Placee {
  ml: MarqueLue;
  angle: number;
  longueur: number;
}

interface Geometrie {
  cx: number;
  cy: number;
  rc: number;
  r1: (k: number) => number;
  bande: number;
}

function geometrie(lecture: Lecture, cote: number): Geometrie {
  const cx = cote / 2;
  const cy = cote / 2;
  const R = cote / 2 - 6;
  const rc = Math.min(62, Math.max(34, cote * 0.12));
  const visibles = (c: CouronneLue) => c.groupes.filter(g => g.dessine && !g.masque && g.groupe.genre === "marques").map(g => g.marques.filter(m => !m.masquee).length).filter(Boolean);
  const v0 = visibles(lecture.couronnes[0]);
  const places0 = v0.reduce((s, k) => s + k, 0) + Math.max(0, v0.length - 1) * ECART_ENTRE_GROUPES;
  const besoin = (places0 * PAS_MINIMAL) / (2 * Math.PI - 0.6) - 3;
  const bas = rc + 6;
  const haut = Math.max(bas, R - 5 * BANDE_MIN);
  const rIn0 = Math.min(haut, Math.max(bas, besoin));
  const bande = (R - rIn0) / 5;
  return { cx, cy, rc, r1: k => rIn0 + k * bande, bande };
}

function corpsDuPortrait(spec: SpecPortrait, lecture: Lecture, cote: number, prefixe: string, avecPied: boolean): { contenu: string; hauteur: number } {
  const g = geometrie(lecture, cote);
  const parts: string[] = [];
  const notes: Array<{ echelle: Echelle | null; texte: string }> = [];

  lecture.couronnes.forEach((cl, k) => {
    const r = dessinerCouronne(cl, k, g, prefixe);
    parts.push(r.contenu);
    for (const t of r.notes) notes.push({ echelle: cl.echelle, texte: t });
  });
  parts.push(centre(spec, g));

  let y = cote + 4;
  if (avecPied) {
    const pied = piedDeFigure(spec, lecture, cote, y, g, notes);
    parts.push(pied.contenu);
    y = pied.y;
  }
  return { contenu: parts.join(""), hauteur: y + 6 };
}

function longueurs(bande: number) {
  const min = Math.max(3, bande * 0.2);
  const max = bande >= 30 ? bande * 0.55 : bande * 0.75;
  return { min, max, de: (temoins: number) => min + ((max - min) * Math.min(temoins, TEMOINS_POUR_LA_LONGUEUR_PLEINE)) / TEMOINS_POUR_LA_LONGUEUR_PLEINE };
}

export function titreDeMarque(ml: MarqueLue): string {
  const m = ml.marque;
  const sigle = ml.sigle ? `${STATUT_DE_PROVENANCE[ml.sigle]} (${ml.sigle})` : "sans appui dans cette lecture";
  // Un énoncé dit aussi le sigle de son pont vers la fiche, à l'écran comme dans l'export.
  const pont = m.type === "énoncé" ? m.details.find(d => d.cle === "pont") : undefined;
  return `${m.nom} — ${m.type} — ${sigle}${pont ? ` — pont ${pont.valeur}` : ""} — ${pluriel(ml.temoins.length, "témoin")} — origine : ${m.origine.table} n° ${m.origine.ligne}`;
}

function dessinerCouronne(cl: CouronneLue, k: number, g: Geometrie, prefixe: string): { contenu: string; notes: string[] } {
  const parts: string[] = [];
  const notes: string[] = [];
  const r1 = g.r1(k);
  const r2 = r1 + g.bande;
  const rm = r1 + g.bande / 2;
  const rb = r1 + 2.5;
  const teinte = teinteDe(cl.echelle);
  const L = longueurs(g.bande);

  // La bande : teinte très claire si la couronne a une marque appuyée, hachures sinon.
  parts.push(
    element("path", {
      d: anneau(g.cx, g.cy, r1, r2),
      "fill-rule": "evenodd",
      style: pleine(cl) ? `fill:${teinte};fill-opacity:0.06;stroke:none` : `fill:url(#${prefixe}-hachures);stroke:none`,
      "data-bande": cl.echelle,
    })
  );
  parts.push(element("circle", { cx: g.cx, cy: g.cy, r: r1, style: `fill:none;stroke:${filet};stroke-width:0.6` }));
  if (k === 4) parts.push(element("circle", { cx: g.cx, cy: g.cy, r: r2, style: `fill:none;stroke:${filet};stroke-width:0.6` }));

  // Le libellé de l'anneau, en haut : une fenêtre sans marque.
  const libelle = `${nomDEchelle(cl.echelle)} · ${cl.avecAppui}`;
  const lt = largeurDuTexte(libelle, TEXTE.echelle) + 10;
  const fenetre = Math.min(Math.PI / 2.5, (lt + 6) / rm);
  parts.push(
    `<g data-couronne="${echapper(cl.echelle)}">` +
      `<title>${echapper(`${nomDEchelle(cl.echelle)} : la liste de ses marques`)}</title>` +
      element("rect", { x: g.cx - lt / 2, y: g.cy - rm - 7, width: lt, height: 14, rx: 3, style: `fill:${fond};stroke:${filet};stroke-width:0.6` }) +
      texte(g.cx, g.cy - rm, libelle, { taille: TEXTE.echelle, couleur: teinte, poids: 600, ancre: "middle" }) +
      `</g>`
  );

  // Les marques à dessiner : groupes dessinés, non masqués ; marques non masquées.
  const groupes = cl.groupes.filter(gl => gl.dessine && !gl.masque && gl.groupe.genre === "marques").map(gl => gl.marques.filter(m => !m.masquee)).filter(l => l.length);
  const total = groupes.reduce((s, l) => s + l.length, 0);
  const debut = fenetre / 2;
  const disponible = 2 * Math.PI - fenetre;
  const capacite = Math.floor((disponible * rb) / PAS_MINIMAL);
  let ecarts = Math.max(0, groupes.length - 1) * ECART_ENTRE_GROUPES;
  let gardees: Set<MarqueLue> | null = null;
  let autres = 0;
  if (total + ecarts > capacite) {
    const place = Math.max(0, capacite - ecarts - PLACES_DU_SEGMENT);
    const rang = groupes.flat().map((ml, i) => ({ ml, i }));
    rang.sort((a, b) => b.ml.temoins.length - a.ml.temoins.length || Number(b.ml.appui) - Number(a.ml.appui) || a.i - b.i);
    gardees = new Set(rang.slice(0, place).map(x => x.ml));
    autres = total - gardees.size;
  }
  const sequences = groupes.map(l => (gardees ? l.filter(m => gardees!.has(m)) : l)).filter(l => l.length);
  ecarts = Math.max(0, sequences.length - 1) * ECART_ENTRE_GROUPES;
  const places = sequences.reduce((s, l) => s + l.length, 0) + ecarts + (autres ? PLACES_DU_SEGMENT : 0);
  const pas = Math.min(disponible / Math.max(1, places), Math.PI / 12);

  const placees: Placee[] = [];
  let i = 0;
  sequences.forEach((seq, gi) => {
    if (gi > 0) i += ECART_ENTRE_GROUPES;
    for (const ml of seq) {
      placees.push({ ml, angle: debut + (i + 0.5) * pas, longueur: L.de(ml.temoins.length) });
      i++;
    }
  });
  const epaisseurDuClic = Math.min(7, Math.max(2, pas * rb));
  for (const p of placees) {
    const [x1, y1] = point(g.cx, g.cy, rb, p.angle);
    const [x2, y2] = point(g.cx, g.cy, rb + p.longueur, p.angle);
    const style = p.ml.appui && p.ml.sigle ? styleDuTrait(p.ml.sigle, teinte) : styleSansAppui();
    parts.push(
      `<g data-marque="${echapper(p.ml.marque.cle)}"${p.ml.appui ? "" : ' data-sans-appui="1"'}>` +
        `<title>${echapper(titreDeMarque(p.ml))}</title>` +
        element("line", { x1, y1, x2, y2, class: "clic", style: `stroke:transparent;stroke-width:${n(epaisseurDuClic)}` }) +
        element("line", { x1, y1, x2, y2, class: "trait", style }) +
        `</g>`
    );
  }

  // « Et N autres » : les moins attestées, fondues en un segment qui ouvre la liste.
  if (autres) {
    const a = debut + (i + (sequences.length ? ECART_ENTRE_GROUPES / 2 : 0)) * pas;
    const b = Math.min(debut + disponible - pas / 2, a + PLACES_DU_SEGMENT * pas);
    parts.push(
      `<g data-autres="${echapper(cl.echelle)}"><title>${echapper(`et ${autres} autres : la liste de la couronne`)}</title>` +
        element("path", { d: arc(g.cx, g.cy, rb + L.min / 2, a, b), style: `fill:none;stroke:${teinte};stroke-width:${n(Math.max(3, L.min))};stroke-opacity:0.35` }) +
        `</g>`
    );
    notes.push(`et ${autres} autres marques, les moins attestées, fondues en un segment : dans la liste.`);
  }

  // Les noms des marques les plus attestées.
  if (g.bande >= 30) parts.push(nomsDesMarques(placees, g, rb, r2, debut, disponible, pas));

  // Ce qui se dit sans marque.
  if (!pleine(cl)) notes.push(cl.couronne.lacune?.phrase ?? "aucune marque n'a d'appui dans cette lecture.");
  for (const v of cl.couronne.voile) notes.push(v);
  for (const gl of cl.groupes) {
    if (gl.groupe.genre === "liste" && gl.groupe.liste && gl.groupe.liste.total > 0) notes.push(gl.groupe.liste.phrase);
    if (gl.groupe.calculee && !gl.dessine && gl.groupe.total > 0) notes.push(`${gl.groupe.mention ?? `${gl.groupe.total} : ${gl.groupe.libelle}`} — couche calculée, éteinte.`);
  }
  return { contenu: parts.join(""), notes };
}

export function nomsDesMarques(placees: Placee[], g: { cx: number; cy: number }, rb: number, r2: number, debut: number, disponible: number, pas: number): string {
  const fs = TEXTE.marque;
  const rL = r2 - fs * 0.75 - 1.5;
  let candidats = placees
    .map((p, i) => ({ p, i }))
    .filter(x => x.p.ml.appui)
    .sort((a, b) => b.p.ml.temoins.length - a.p.ml.temoins.length || a.i - b.i)
    .slice(0, NOMS_PAR_COURONNE);
  const largeur = (p: Placee) => (largeurDuTexte(couper(p.ml.marque.nom, 18), fs) + 5) / rL;
  let angles: number[] = [];
  for (;;) {
    const parAngle = [...candidats].sort((a, b) => a.p.angle - b.p.angle);
    angles = [];
    let ok = true;
    parAngle.forEach((c, j) => {
      const w = largeur(c.p);
      const min = j === 0 ? debut + w / 2 : angles[j - 1] + (largeur(parAngle[j - 1].p) + w) / 2;
      angles.push(Math.max(c.p.angle, min));
      if (angles[j] + w / 2 > debut + disponible) ok = false;
    });
    if (ok || !candidats.length) {
      candidats = parAngle;
      break;
    }
    candidats = candidats.slice(0, -1);
  }
  const parts: string[] = [];
  candidats.forEach((c, j) => {
    const a = angles[j];
    // Un nom qu'il faudrait trop éloigner de sa marque n'est pas écrit : il reste au survol et dans la liste.
    if (Math.abs(a - c.p.angle) > DECALAGE_MAX_D_UN_NOM) return;
    const [x, y] = point(g.cx, g.cy, rL, a);
    const deg = (a * 180) / Math.PI;
    const rotation = deg > 90 && deg < 270 ? deg - 180 : deg;
    if (Math.abs(a - c.p.angle) > pas * 1.5) {
      // Un filet relie le nom déplacé au bout de sa marque.
      const [lx1, ly1] = point(g.cx, g.cy, rb + c.p.longueur + 1, c.p.angle);
      const [lx2, ly2] = point(g.cx, g.cy, rL - fs * 0.6, a);
      parts.push(element("line", { x1: lx1, y1: ly1, x2: lx2, y2: ly2, style: `stroke:${filet};stroke-width:0.5` }));
    }
    parts.push(texte(x, y, couper(c.p.ml.marque.nom, 18), { taille: fs, couleur: encre, ancre: "middle", rotation, classe: "nom-de-marque", data: { nom: c.p.ml.marque.cle } }));
  });
  return parts.join("");
}

function centre(spec: SpecPortrait, g: Geometrie): string {
  const c = spec.centre;
  const max = Math.max(6, Math.floor((1.8 * g.rc) / (TEXTE.nom * 0.56)));
  const lignes: Array<{ t: string; taille: number; couleur: string; poids?: number; italique?: boolean; h: number }> = [];
  for (const l of enLignes(c.nom, max).slice(0, 2)) lignes.push({ t: l, taille: TEXTE.nom, couleur: encre, poids: 600, h: 15 });
  if (c.nomLatin)
    for (const l of enLignes(c.nomLatin, Math.max(6, Math.floor((1.8 * g.rc) / (TEXTE.latin * 0.56)))).slice(0, 2))
      lignes.push({ t: l, taille: TEXTE.latin, couleur: encre, italique: true, h: 14 });
  lignes.push({ t: c.nature, taille: TEXTE.secondaire, couleur: gris, h: 12 });
  lignes.push({ t: `fiche n° ${c.id}`, taille: TEXTE.secondaire, couleur: gris, h: 12 });
  if (c.masquee) lignes.push({ t: "masquée", taille: TEXTE.secondaire, couleur: action, poids: 600, h: 12 });
  const total = lignes.reduce((s, l) => s + l.h, 0);
  let y = g.cy - total / 2;
  const parts = [element("circle", { cx: g.cx, cy: g.cy, r: g.rc, style: `fill:${fond};stroke:${filet};stroke-width:1` })];
  for (const l of lignes) {
    parts.push(texte(g.cx, y + l.h / 2, l.t, { taille: l.taille, couleur: l.couleur, poids: l.poids, italique: l.italique, ancre: "middle" }));
    y += l.h;
  }
  return `<g data-centre="${echapper(`${c.type}:${c.id}`)}"><title>${echapper(`La fiche ouverte : ${c.nom}`)}</title>${parts.join("")}</g>`;
}

function piedDeFigure(spec: SpecPortrait, lecture: Lecture, largeur: number, y0: number, g: Geometrie, notes: Array<{ echelle: Echelle | null; texte: string }>): { contenu: string; y: number } {
  const parts: string[] = [];
  const x0 = 12;
  const max = Math.floor((largeur - 24) / (TEXTE.pied * 0.56));
  let y = y0 + 8;
  const ligne = (t: string, o: { couleur?: string; poids?: number } = {}) => {
    for (const l of enLignes(t, max)) {
      parts.push(texte(x0, y, l, { taille: TEXTE.pied, couleur: o.couleur ?? gris, poids: o.poids }));
      y += 14;
    }
  };
  ligne(spec.regles.disposition || REGLE_DE_DISPOSITION, { couleur: encre });
  ligne(REGLE_DES_NOMS);

  // L'échelle des longueurs.
  const L = longueurs(g.bande);
  y += 4;
  let x = x0;
  for (const t of [1, 3, 5, 7]) {
    const h = L.de(t);
    parts.push(element("line", { x1: x + 4, y1: y + 6, x2: x + 4, y2: y + 6 - h, style: `stroke:${encre};stroke-width:1.1` }));
    parts.push(texte(x + 9, y + 2, t === 7 ? "7 et plus" : String(t), { taille: TEXTE.annexe, couleur: gris }));
    x += t === 7 ? 52 : 26;
  }
  y += Math.max(14, L.max - 2);
  ligne(REGLE_DE_LONGUEUR);

  // Les sigles présents.
  const legende = legendeDesSigles(lecture.couronnes.flatMap(c => c.groupes.filter(gl => gl.dessine && !gl.masque).flatMap(gl => gl.marques.filter(m => !m.masquee))), x0, y, largeur);
  parts.push(legende.contenu);
  y = legende.y;

  // Ce qui se dit sans marque, couronne par couronne.
  for (const note of notes) ligne(`${note.echelle ? `${nomDEchelle(note.echelle)} — ` : ""}${note.texte}`);
  if (spec.bord?.enonces.length) ligne(`Au bord : ${pluriel(spec.bord.enonces.length, "énoncé")} sans échelle renseignée : ${spec.bord.enonces.map(e => `${e.cle} (pont ${e.sigle})`).join(", ")}.`);
  if (lecture.masquees) ligne(`${pluriel(lecture.masquees, "marque masquée", "marques masquées")}, ${lecture.masquees > 1 ? "comptées" : "comptée"}.`);
  return { contenu: parts.join(""), y };
}

/** La légende des sigles présents parmi des marques dessinées. */
export function legendeDesSigles(marques: MarqueLue[], x0: number, y0: number, largeur: number): { contenu: string; y: number } {
  const parts: string[] = [];
  let y = y0;
  const presents = new Set<Provenance>();
  let sansAppui = false;
  for (const m of marques)
    if (m.appui && m.sigle) presents.add(m.sigle);
    else sansAppui = true;
  const entrees: Array<{ style: string; texte: string }> = ORDRE_DES_TRAITS.filter(s => presents.has(s)).map(s => ({ style: styleDuTrait(s, encre), texte: `${s} ${STATUT_DE_PROVENANCE[s]}` }));
  if (sansAppui) entrees.push({ style: styleSansAppui(), texte: TRAIT_SANS_APPUI.dessin });
  let x = x0;
  for (const e of entrees) {
    const w = 30 + largeurDuTexte(e.texte, TEXTE.annexe) + 14;
    // Lot X2 : `x` était redéclaré ici, et la légende ne passait jamais à la ligne sur un écran étroit.
    if (x > x0 && x + w > largeur - 12) {
      x = x0;
      y += 14;
    }
    parts.push(element("line", { x1: x, y1: y, x2: x + 24, y2: y, style: e.style }));
    parts.push(texte(x + 30, y, e.texte, { taille: TEXTE.annexe, couleur: encre }));
    x += w;
  }
  if (entrees.length) y += 18;
  return { contenu: parts.join(""), y };
}

// ——— La planche : l'export ———

function planche(spec: SpecPortrait, lecture: Lecture, etat: EtatDeLecture, largeur: number, prefixe: string): string {
  const marge = 20;
  const interieur = largeur - 2 * marge;
  const parts: string[] = [];
  let y = marge + 10;
  parts.push(texte(marge, y, `Portrait aux cinq échelles — ${spec.centre.nom}`, { taille: TEXTE.titre, couleur: encre, poids: 600 }));
  y += 20;
  if (spec.centre.nomLatin) {
    parts.push(texte(marge, y, spec.centre.nomLatin, { taille: TEXTE.latin, couleur: encre, italique: true }));
    y += 16;
  }
  parts.push(texte(marge, y, `Instantané du ${dateDInstantane(spec.instantane)} — fiche n° ${spec.centre.id}, ${spec.centre.adresse}`, { taille: TEXTE.secondaire, couleur: gris, classe: "date-de-l-instantane" }));
  y += 15;
  const parSigle = ORDRE_DES_TRAITS.map(s => [s, lecture.couronnes.reduce((t, c) => t + (c.parSigle[s] ?? 0), 0)] as const).filter(([, k]) => k > 0);
  const temoins = lecture.temoins.filter(t => t.actif).length;
  const comptes = `${pluriel(lecture.avecAppui, "marque")} avec appui${parSigle.length ? ` (${parSigle.map(([s, k]) => `${s} ${k}`).join(", ")})` : ""} ; ${pluriel(temoins, "témoin")} ; ${pluriel(spec.lignes.length, "ligne")} dans la table jumelle.`;
  parts.push(texte(marge, y, comptes, { taille: TEXTE.secondaire, couleur: encre }));
  y += 15;
  for (const c of lecture.couronnes) {
    parts.push(texte(marge, y, `${nomDEchelle(c.echelle)} : ${pluriel(c.avecAppui, "marque")} avec appui${c.sansAppui ? `, ${c.sansAppui} sans appui` : ""}${c.masquees ? `, ${c.masquees} masquées (comptées)` : ""}`, { taille: TEXTE.annexe, couleur: gris }));
    y += 12;
  }
  const changee = etat.exclus.temoins.length + etat.exclus.sigles.length + etat.masques.marques.length + etat.masques.groupes.length + etat.masques.temoins.length + etat.historique.length > 0;
  parts.push(
    texte(
      marge,
      y,
      changee
        ? `Lecture : ${etat.exclus.temoins.length} témoin(s) et ${etat.exclus.sigles.length} sigle(s) exclus, ${etat.masques.marques.length + etat.masques.groupes.length + etat.masques.temoins.length} masque(s) ; empreinte ${empreinteAffichee(lecture)}.`
        : `Lecture complète ; empreinte ${empreinteAffichee(lecture)}.`,
      { taille: TEXTE.annexe, couleur: gris }
    )
  );
  y += 10;

  const corps = corpsDuPortrait(spec, lecture, interieur, prefixe, true);
  parts.push(`<g transform="translate(${marge} ${n(y)})">${corps.contenu}</g>`);
  y += corps.hauteur + 6;

  parts.push(texte(marge, y, "Les témoins", { taille: TEXTE.secondaire, couleur: encre, poids: 600 }));
  y += 8;
  const frise = corpsDeLaFrise(lecture, interieur, prefixe);
  parts.push(`<g transform="translate(${marge} ${n(y)})">${frise.contenu}</g>`);
  y += frise.hauteur + 10;

  // L'annexe : la table jumelle, une ligne par ligne de la spécification, avec son état.
  parts.push(texte(marge, y, "Annexe : les lignes de la figure (table, ligne, sigle, marque, état dans cette lecture)", { taille: TEXTE.secondaire, couleur: encre, poids: 600 }));
  y += 14;
  const annexe = annexeDesLignes(spec.lignes, lecture.couronnes.flatMap(c => c.groupes.flatMap(g => g.marques)), etat, marge, y, interieur);
  parts.push(annexe.contenu);
  y = annexe.y + marge;
  return envelopper(largeur, y, "portrait planche", `Planche du portrait aux cinq échelles de ${spec.centre.nom}`, prefixe, parts.join(""));
}

/** La table jumelle d'une planche : une ligne par ligne de la spécification, avec son état dans la lecture. */
export function annexeDesLignes(lignes: LigneDessinee[], lues: MarqueLue[], etat: EtatDeLecture, marge: number, y0: number, interieur: number): { contenu: string; y: number } {
  const parts: string[] = [];
  let y = y0;
  const noms = new Map<string, string>();
  const marques = new Map<string, MarqueLue>();
  for (const m of lues) {
    noms.set(m.marque.cle, m.marque.nom);
    marques.set(m.marque.cle, m);
  }
  const exclT = new Set(etat.exclus.temoins);
  const exclS = new Set<string>(etat.exclus.sigles);
  const exclC = new Set(etat.exclus.couches);
  const etatDeLaLigne = (l: LigneDessinee) => {
    if (exclC.has(l.groupe)) return "couche éteinte";
    if (exclS.has(l.provenance)) return "sigle exclu";
    if (l.temoin !== null && exclT.has(l.temoin)) return "témoin exclu";
    const m = marques.get(l.marque);
    if (m?.masquee) return "masquée, comptée";
    return "dessinée";
  };
  const colonne = interieur / 2;
  const max = Math.floor((colonne - 8) / (TEXTE.annexe * 0.56));
  const hauteurDeLigne = 11;
  const parColonne = Math.ceil(lignes.length / 2);
  lignes.forEach((l, i) => {
    const col = i < parColonne ? 0 : 1;
    const rang = col ? i - parColonne : i;
    const quoi = l.marque ? (noms.get(l.marque) ?? l.marque) : "la fiche ouverte (traite de)";
    const t = couper(`${l.table} · ${l.ligne} · ${l.provenance} · ${quoi}${l.temoin !== null ? ` · article ${l.temoin}` : ""} · ${etatDeLaLigne(l)}`, max);
    parts.push(texte(marge + col * colonne, y + rang * hauteurDeLigne, t, { taille: TEXTE.annexe, couleur: gris, classe: "ligne-annexe" }));
  });
  if (!lignes.length) parts.push(texte(marge, y, "Aucune ligne : la base ne relie rien à cette fiche.", { taille: TEXTE.annexe, couleur: gris }));
  y += Math.max(1, parColonne) * hauteurDeLigne;
  return { contenu: parts.join(""), y };
}
