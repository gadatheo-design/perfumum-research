/**
 * Lot X1 : le graphe rayonnant de l'explorateur, une fonction pure. `dessinerGraphe(spec, taille,
 * etat)` rend une chaîne SVG ; même spécification, même état, même chaîne. Aucun moteur de forces :
 * chaque place se calcule d'un rang.
 *
 * Le centre est l'objet ouvert. Un anneau par catégorie dessinée, dans l'ordre de la convention ; son
 * épaisseur dit le nombre de marques. Dans l'anneau, une marque par objet, rangée par nombre de
 * témoins puis par nom ; un trait du centre à la marque, dont la forme dit la provenance (traits.ts)
 * et la teinte l'échelle de la catégorie. Une marque sans appui est hachurée. Les catégories vides
 * sont des arcs hachurés, au bord, chacun avec sa phrase d'absence. Le second saut est l'anneau
 * extérieur : un point et un compte par objet atteint, relié aux marques par lesquelles il passe.
 */
import { STATUT_DE_PROVENANCE, estEtabli } from "../provenance";
import { empreinteAfficheeDe, etatInitial, lireRelations, type EtatDeLecture, type GroupeDeRelationsLu, type LectureDesRelations, type MarqueLue } from "./etat";
import { corpsDeLaFrise } from "./frise";
import { NOMS_PAR_COURONNE, PAS_MINIMAL, annexeDesLignes, envelopper, legendeDesSigles, nomsDesMarques, titreDeMarque, type Placee } from "./portrait";
import type { SpecRelations } from "./spec";
import { anneau, arc, dateDInstantane, echapper, element, n, point, texte } from "./svg";
import { LARGEUR_DE_LA_VIGNETTE, TEXTE, couper, enLignes, resoudreTaille, type Taille } from "./tailles";
import { VARIABLE_DU_TEXTE_NEUTRE, VARIABLE_DU_TRAIT_NEUTRE, VARIABLE_ENCRE, VARIABLE_FOND, couleur, nomDEchelle, teinteDe, type Echelle } from "./teintes";
import { ORDRE_DES_TRAITS, styleDuTrait, styleSansAppui } from "./traits";

export const REGLE_DU_GRAPHE = "Le rayon est la catégorie, l'angle ne veut rien dire ; aucune distance n'est signifiante.";
export const REGLE_DES_ANNEAUX = "L'épaisseur d'un anneau dit son nombre de marques ; une marque par objet, rangée par nombre de témoins puis par nom.";
/** Les objets du second saut que la figure dessine ; les autres sont dans la table. */
export const OBJETS_DESSINES_DU_SECOND_SAUT = 40;

const encre = couleur(VARIABLE_ENCRE);
const gris = couleur(VARIABLE_DU_TEXTE_NEUTRE);
const filet = couleur(VARIABLE_DU_TRAIT_NEUTRE);
const fond = couleur(VARIABLE_FOND);

const PLACES_DU_SEGMENT = 8;
const ANNEAU_MIN = 9;
const BANDE_DES_ABSENCES = 9;
/** En dessous, un anneau est trop étroit pour des noms : ils passent en pied. Au-dessus de la seconde, ils s'écrivent en rayons. */
const BANDE_DES_NOMS = 24;
const BANDE_DES_NOMS_RAYONNANTS = 44;
const pluriel = (k: number, mot: string, motPluriel = `${mot}s`) => `${k} ${k > 1 ? motPluriel : mot}`;
const teinteOuNeutre = (e: Echelle | null) => (e ? teinteDe(e) : gris);

const visibles = (g: GroupeDeRelationsLu) => g.marques.filter(m => !m.masquee);
/** Les catégories que le graphe dessine en anneau, et celles qu'il dit vides. */
export function groupesDuGraphe(lecture: LectureDesRelations): { anneaux: GroupeDeRelationsLu[]; vides: GroupeDeRelationsLu[] } {
  const choisis = lecture.groupes.filter(g => g.groupe.choisi && g.dessine && g.groupe.genre === "marques");
  return { anneaux: choisis.filter(g => !g.masque && visibles(g).length > 0), vides: choisis.filter(g => g.groupe.total === 0) };
}

/** Le graphe en mots, pour qui ne le voit pas : « 7 groupes, 141 marques, 22 témoins ». */
export function descriptionDuGraphe(lecture: LectureDesRelations): string {
  const { anneaux, vides } = groupesDuGraphe(lecture);
  const marques = anneaux.reduce((t, g) => t + g.avecAppui, 0);
  const temoins = lecture.temoins.filter(t => t.actif).length;
  return `${pluriel(anneaux.length, "groupe")}, ${pluriel(marques, "marque")}, ${pluriel(temoins, "témoin")}${vides.length ? ` ; ${pluriel(vides.length, "catégorie vide", "catégories vides")}` : ""}`;
}

export function dessinerGraphe(spec: SpecRelations, taille: Taille = "figure", etat?: EtatDeLecture): string {
  const e = etat ?? etatInitial(spec);
  const lecture = lireRelations(spec, e);
  const t = resoudreTaille(taille);
  const prefixe = `gr${spec.centre.id}${t.nom.charAt(0)}`;
  if (t.nom === "vignette") return vignette(spec, lecture, prefixe);
  if (t.nom === "figure") {
    const corps = corpsDuGraphe(spec, lecture, t.largeur, prefixe);
    return envelopper(t.largeur, corps.hauteur, "graphe figure", `Graphe des relations de ${spec.centre.nom} : ${descriptionDuGraphe(lecture)}`, prefixe, corps.contenu);
  }
  return planche(spec, lecture, e, t.largeur, prefixe);
}

function vignette(spec: SpecRelations, lecture: LectureDesRelations, prefixe: string): string {
  const { anneaux, vides } = groupesDuGraphe(lecture);
  const c = LARGEUR_DE_LA_VIGNETTE / 2;
  const parts = [element("circle", { cx: c, cy: c, r: 2.4, style: `fill:${encre};stroke:none` })];
  const pas = Math.min(3, 12 / Math.max(1, anneaux.length + (vides.length ? 1 : 0)));
  anneaux.forEach((g, k) => parts.push(element("circle", { cx: c, cy: c, r: 4.6 + k * pas, style: `fill:none;stroke:${teinteOuNeutre(g.groupe.echelle)};stroke-width:${n(pas * 0.7)}`, "data-anneau": g.groupe.cle })));
  if (vides.length || !anneaux.length) parts.push(element("circle", { cx: c, cy: c, r: 4.6 + anneaux.length * pas, style: `fill:none;stroke:url(#${prefixe}-hachures);stroke-width:${n(pas * 0.7)}`, "data-absences": vides.length }));
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 graphe vignette" width="36" height="36" viewBox="0 0 36 36" role="img" aria-label="${echapper(`Vignette du graphe de ${spec.centre.nom} : ${descriptionDuGraphe(lecture)}`)}">` +
    `<defs>${element("pattern", { id: `${prefixe}-hachures`, width: 2, height: 2, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" }, element("line", { x1: 0, y1: 0, x2: 0, y2: 2, style: `stroke:${gris};stroke-width:0.8` }))}</defs>` +
    parts.join("") +
    `</svg>`
  );
}

/** Au survol : la phrase de lecture, puis ses témoins. */
const titreDansLeGraphe = (ml: MarqueLue): string => {
  const { phrase, voie, chemins, aussiSurLeTaxon } = ml.marque;
  const base = phrase && ml.appui ? `${phrase} — ${pluriel(ml.temoins.length, "témoin")}` : titreDeMarque(ml);
  return [base, voie && `voie : ${voie}${chemins?.length ? ` (${chemins.join(" ; ")})` : ""}`, aussiSurLeTaxon && "aussi sur le taxon"].filter(Boolean).join(" — ");
};

interface Repere {
  x: number;
  y: number;
  ml: MarqueLue;
}

function corpsDuGraphe(spec: SpecRelations, lecture: LectureDesRelations, cote: number, prefixe: string): { contenu: string; hauteur: number } {
  const { anneaux, vides } = groupesDuGraphe(lecture);
  const c = { cx: cote / 2, cy: cote / 2 };
  const R = cote / 2 - 6;
  const rc = Math.min(56, Math.max(32, cote * 0.1));
  const second = spec.second && spec.second.objets.length ? spec.second : null;
  const bandeSecond = second ? Math.max(18, cote * 0.05) : 0;
  const rAbsences = R - bandeSecond;
  const rFin = rAbsences - (vides.length ? BANDE_DES_ABSENCES + 3 : 0);
  const disponible = rFin - rc - 6;
  const base = Math.min(ANNEAU_MIN, disponible / Math.max(1, anneaux.length));
  const reste = Math.max(0, disponible - base * anneaux.length);
  const compte = (g: GroupeDeRelationsLu) => Math.max(1, g.groupe.total);
  const somme = anneaux.reduce((t, g) => t + compte(g), 0);

  const traits: string[] = [];
  const dessus: string[] = [];
  const legende: Array<{ numero: number; g: GroupeDeRelationsLu }> = [];
  const notes: string[] = [];
  const nomsEnPied = new Map<string, string[]>();
  const reperes = new Map<string, Repere>();

  let r1 = rc + 6;
  anneaux.forEach((g, k) => {
    const bande = base + (reste * compte(g)) / Math.max(1, somme);
    const r2 = r1 + bande;
    // Les noms demandent de la place au-dessus des marques ; un anneau étroit les donne en pied.
    const rm = r1 + bande * (bande >= BANDE_DES_NOMS ? 0.4 : 0.5);
    const teinte = teinteOuNeutre(g.groupe.echelle);
    traits.push(element("path", { d: anneau(c.cx, c.cy, r1, r2), "fill-rule": "evenodd", style: `fill:${teinte};fill-opacity:${k % 2 ? 0.09 : 0.05};stroke:none`, "data-anneau": g.groupe.cle }));
    traits.push(element("circle", { cx: c.cx, cy: c.cy, r: r2, style: `fill:none;stroke:${filet};stroke-width:0.5` }));
    legende.push({ numero: k + 1, g });

    const fenetre = Math.min(Math.PI / 3, 22 / rm);
    const debut = fenetre / 2;
    const tour = 2 * Math.PI - fenetre;
    const lues = visibles(g);
    const capacite = Math.max(1, Math.floor((tour * rm) / PAS_MINIMAL));
    const pasChargees = Math.max(0, g.groupe.total - g.groupe.offset - g.groupe.marques.length);
    const coupe = lues.length > capacite || pasChargees > 0;
    const gardees = lues.slice(0, coupe ? Math.min(lues.length, Math.max(1, capacite - PLACES_DU_SEGMENT)) : lues.length);
    const autres = lues.length - gardees.length + pasChargees;
    const places = gardees.length + (autres ? PLACES_DU_SEGMENT : 0);
    const pas = tour / Math.max(1, places);
    const rayon = Math.min(3, Math.max(0.6, (pas * rm) / 2.4), bande / 2 - 0.5);
    const placees: Placee[] = gardees.map((ml, i) => ({ ml, angle: debut + (i + 0.5) * pas, longueur: rayon }));
    for (const p of placees) {
      const [x, y] = point(c.cx, c.cy, rm, p.angle);
      const [x0, y0] = point(c.cx, c.cy, rc, p.angle);
      const [xb, yb] = point(c.cx, c.cy, rm - rayon, p.angle);
      const t = teinteOuNeutre(p.ml.echelle);
      const trait = p.ml.appui && p.ml.sigle ? styleDuTrait(p.ml.sigle, t) : styleSansAppui();
      const etabli = p.ml.sigle !== null && estEtabli(p.ml.sigle);
      const corps = !p.ml.appui ? `fill:url(#${prefixe}-hachures);${styleSansAppui()}` : etabli ? `fill:${t};stroke:none` : `fill:${fond};${trait}`;
      reperes.set(p.ml.marque.cle, { x, y, ml: p.ml });
      dessus.push(
        `<g data-marque="${echapper(p.ml.marque.cle)}"${p.ml.appui ? "" : ' data-sans-appui="1"'}${p.ml.marque.voie ? ` data-voie="${p.ml.marque.voie}"` : ""}>` +
          `<title>${echapper(titreDansLeGraphe(p.ml))}</title>` +
          element("line", { x1: x0, y1: y0, x2: xb, y2: yb, class: "trait", style: `${trait};opacity:0.4;pointer-events:none` }) +
          element("circle", { cx: x, cy: y, r: Math.max(rayon, Math.min(6, (pas * rm) / 2)), class: "clic", style: "fill:transparent;stroke:none" }) +
          element("circle", { cx: x, cy: y, r: rayon, class: "marque", style: corps }) +
          (p.ml.marque.aussiSurLeTaxon ? element("circle", { cx: x, cy: y, r: Math.max(0.4, rayon / 3), style: `fill:${fond};stroke:none`, "data-aussi-sur-le-taxon": 1 }) : "") +
          `</g>`
      );
    }
    if (autres) {
      const a = debut + (gardees.length + 0.5) * pas;
      const b = debut + tour - 0.5 * pas;
      dessus.push(
        `<g data-autres="${echapper(g.groupe.cle)}"><title>${echapper(`et ${autres} autres : la liste « ${g.groupe.libelle} »`)}</title>` +
          element("path", { d: arc(c.cx, c.cy, rm, a, b), style: `fill:none;stroke:${teinte};stroke-width:${n(Math.max(3, rayon * 2))};stroke-opacity:0.35` }) +
          `</g>`
      );
      notes.push(`Anneau ${k + 1} : et ${autres} autres, les moins attestées, en un segment ; la liste les donne.`);
    }
    if (bande >= BANDE_DES_NOMS_RAYONNANTS) dessus.push(nomsRayonnants(placees, c, rm, r2, debut, tour));
    else if (bande >= BANDE_DES_NOMS) dessus.push(nomsDesMarques(placees, c, rm, r2, debut, tour, pas));
    if (bande < BANDE_DES_NOMS || (bande >= BANDE_DES_NOMS_RAYONNANTS && placeDUnRayon(rm, r2) < 14))
      nomsEnPied.set(g.groupe.cle, placees.filter(p => p.ml.appui).slice(0, NOMS_PAR_COURONNE).map(p => couper(p.ml.marque.nom, 28)));
    dessus.push(
      `<g data-groupe-du-graphe="${echapper(g.groupe.cle)}"><title>${echapper(`${k + 1} : ${g.groupe.libelle}, ${pluriel(g.avecAppui, "marque")}`)}</title>` +
        element("circle", { cx: c.cx, cy: c.cy - (r1 + r2) / 2, r: Math.min(6.5, bande / 2), style: `fill:${fond};stroke:${filet};stroke-width:0.5` }) +
        texte(c.cx, c.cy - (r1 + r2) / 2, String(k + 1), { taille: Math.min(TEXTE.annexe, bande - 1), couleur: teinte, poids: 600, ancre: "middle" }) +
        `</g>`
    );
    r1 = r2;
  });

  // Les catégories vides : des arcs hachurés, chacun avec sa phrase.
  const partDuVide = (2 * Math.PI) / Math.max(1, vides.length);
  vides.forEach((g, i) => {
    const marge = vides.length > 1 ? Math.min(0.03, partDuVide / 6) : 0.01;
    const [a, b] = [i * partDuVide + marge, (i + 1) * partDuVide - marge];
    dessus.push(
      `<g data-absence="${echapper(g.groupe.cle)}"><title>${echapper(`${g.groupe.libelle} : ${g.groupe.absence}`)}</title>` +
        element("path", { d: arc(c.cx, c.cy, rAbsences - BANDE_DES_ABSENCES / 2, a, b), style: `fill:none;stroke:url(#${prefixe}-hachures);stroke-width:${BANDE_DES_ABSENCES - 2}` }) +
        `</g>`
    );
  });

  if (second) {
    const s = dessinerSecondSaut(second, reperes, c, R, bandeSecond);
    traits.push(s.liens);
    dessus.push(s.objets);
  }

  const parts = [...traits, ...dessus, centre(spec, c, rc)];
  let y = cote + 12;
  const x0 = 12;
  const max = Math.floor((cote - 24) / (TEXTE.pied * 0.56));
  const ligne = (t: string, coul = gris) => {
    for (const l of enLignes(t, max)) {
      parts.push(texte(x0, y, l, { taille: TEXTE.pied, couleur: coul }));
      y += 14;
    }
  };
  ligne(REGLE_DU_GRAPHE, encre);
  ligne(REGLE_DES_ANNEAUX);
  for (const { numero, g } of legende) {
    const t = `${numero} · ${g.groupe.libelle} : ${pluriel(g.avecAppui, "marque")}${g.sansAppui ? `, ${g.sansAppui} sans appui` : ""}${g.groupe.total > g.groupe.marques.length ? ` chargées, sur ${g.groupe.total}` : ""}${g.groupe.calculee ? " (calculé, non établi)" : ""}${g.groupe.echelle ? ` — ${nomDEchelle(g.groupe.echelle).toLowerCase()}` : ""}`;
    ligne(t, teinteOuNeutre(g.groupe.echelle));
    const noms = nomsEnPied.get(g.groupe.cle);
    if (noms?.length) ligne(`${noms.join(", ")}${visibles(g).length > noms.length ? "…" : ""}`);
  }
  if (!anneaux.length) ligne("Aucune marque à dessiner dans cette lecture.", encre);
  y += 2;
  const sigles = legendeDesSigles(anneaux.flatMap(visibles), x0, y, cote);
  parts.push(sigles.contenu);
  y = sigles.y;
  if (vides.length) ligne(`Au bord, hachuré : ${vides.map(g => g.groupe.absence || g.groupe.libelle).join(", ")}.`);
  for (const t of notes) ligne(t);
  if (anneaux.some(g => g.marques.some(m => m.marque.aussiSurLeTaxon))) ligne("Un point au cœur d'une molécule : elle a aussi une ligne sur le taxon rattaché. Une trace de lecture, pas un lien.");
  for (const g of lecture.groupes) if (g.groupe.calculee && !g.dessine && g.groupe.choisi && g.groupe.total > 0) ligne(`${g.groupe.mention ?? g.groupe.libelle} — couche calculée, éteinte.`);
  if (second) {
    const dessines = Math.min(second.objets.length, OBJETS_DESSINES_DU_SECOND_SAUT);
    ligne(`Second saut : ${second.phrase} ; ${dessines < second.total ? `les ${dessines} premières places sont dessinées` : "toutes les places sont dessinées"}. Le nombre est celui des chemins ; il est compté dans la base, une exclusion n'y change rien.`);
    if (second.developpees.nombre < second.developpees.total) ligne(`Les filets partent des ${second.developpees.nombre} marques les plus attestées, sur ${second.developpees.total} comptées.`);
  }
  if (lecture.masquees) ligne(`${pluriel(lecture.masquees, "marque masquée", "marques masquées")}, ${lecture.masquees > 1 ? "comptées" : "comptée"}.`);
  return { contenu: parts.join(""), hauteur: y + 4 };
}

/** Le nombre de lettres qu'un nom en rayon peut prendre ; trop peu, les noms sont aussi en pied. */
const placeDUnRayon = (rm: number, r2: number) => Math.floor((r2 - rm - 17) / (TEXTE.marque * 0.56));

/** Les noms des marques les plus attestées, en rayons au-delà de leur marque ; un filet relie ce qui s'écarte. */
function nomsRayonnants(placees: Placee[], c: { cx: number; cy: number }, rm: number, r2: number, debut: number, tour: number): string {
  const r0 = rm + 14;
  const place = placeDUnRayon(rm, r2);
  const ecart = (TEXTE.marque + 1.5) / r0;
  const parts: string[] = [];
  let dernier = debut - ecart;
  for (const p of placees.filter(x => x.ml.appui).slice(0, NOMS_PAR_COURONNE)) {
    const a = Math.max(p.angle, dernier + ecart);
    if (a > debut + tour) break;
    dernier = a;
    const [x, y] = point(c.cx, c.cy, r0, a);
    const [x1, y1] = point(c.cx, c.cy, rm + p.longueur + 1, p.angle);
    const [x2, y2] = point(c.cx, c.cy, r0 - 2, a);
    const deg = (a * 180) / Math.PI;
    const aGauche = deg > 180;
    parts.push(element("line", { x1, y1, x2, y2, style: `stroke:${filet};stroke-width:0.5` }));
    parts.push(texte(x, y, couper(p.ml.marque.nom, place), { taille: TEXTE.marque, couleur: encre, ancre: aGauche ? "end" : "start", rotation: aGauche ? deg + 90 : deg - 90, classe: "nom-de-marque", data: { nom: p.ml.marque.cle } }));
  }
  return parts.join("");
}

function dessinerSecondSaut(second: NonNullable<SpecRelations["second"]>, reperes: Map<string, Repere>, c: { cx: number; cy: number }, R: number, bande: number): { liens: string; objets: string } {
  const objets = second.objets.slice(0, OBJETS_DESSINES_DU_SECOND_SAUT);
  const autres = second.total - objets.length;
  const pas = (2 * Math.PI) / (objets.length + (autres ? 2 : 0));
  const rm = R - bande + 5;
  const place = Math.floor((Math.min(pas, Math.PI / 6) * R) / (TEXTE.marque * 0.56)) - 1;
  const liens: string[] = [];
  const points: string[] = [];
  objets.forEach((o, i) => {
    const angle = (i + 0.5) * pas;
    const [x, y] = point(c.cx, c.cy, rm, angle);
    const par = o.via.map(v => reperes.get(v.cle)).filter((r): r is Repere => !!r && r.ml.appui);
    if (par.length) liens.push(element("path", { d: par.map(r => `M${n(r.x)} ${n(r.y)}L${n(x)} ${n(y)}`).join(""), style: `fill:none;stroke:${gris};stroke-width:0.4;stroke-opacity:0.22;pointer-events:none`, "data-filets": `${o.type}:${o.id}` }));
    const etabli = estEtabli(o.sigle);
    const deg = (angle * 180) / Math.PI;
    const [tx, ty] = point(c.cx, c.cy, R - bande * 0.3, angle);
    const compte = String(o.n);
    const libelle = i < NOMS_PAR_COURONNE && place - compte.length >= 7 ? `${couper(o.nom, place - compte.length)} ${compte}` : compte;
    const noms = o.via.slice(0, 12).map(v => reperes.get(v.cle)?.ml.marque.nom).filter(Boolean);
    points.push(
      `<g data-second="${echapper(`${o.type}:${o.id}`)}"><title>${echapper(`${o.nom} — ${o.type} — ${pluriel(o.n, "chemin")} — ${STATUT_DE_PROVENANCE[o.sigle]} (${o.sigle})${etabli ? "" : ", non établi"}${noms.length ? ` — par ${noms.join(", ")}${o.n > noms.length ? "…" : ""}` : ""}`)}</title>` +
        element("circle", { cx: x, cy: y, r: 2.6, style: etabli ? `fill:${encre};stroke:none` : `fill:${fond};${styleDuTrait(o.sigle, encre)}` }) +
        texte(tx, ty, libelle, { taille: TEXTE.marque, couleur: encre, ancre: "middle", rotation: deg > 90 && deg < 270 ? deg - 180 : deg }) +
        `</g>`
    );
  });
  if (autres)
    points.push(
      `<g data-autres="second"><title>${echapper(`et ${autres} autres : la table du second saut`)}</title>` +
        element("path", { d: arc(c.cx, c.cy, rm, objets.length * pas + 0.02, 2 * Math.PI - 0.02), style: `fill:none;stroke:${gris};stroke-width:5;stroke-opacity:0.4` }) +
        `</g>`
    );
  return { liens: liens.join(""), objets: points.join("") };
}

function centre(spec: SpecRelations, g: { cx: number; cy: number }, rc: number): string {
  const max = Math.max(6, Math.floor((1.75 * rc) / (TEXTE.secondaire * 0.56)));
  const lignes = [
    ...enLignes(spec.centre.nom, max).slice(0, 3).map(t => ({ t, couleur: encre, poids: 600 as number | undefined })),
    { t: couper(spec.centre.nature || spec.centre.type, max), couleur: gris, poids: undefined },
    { t: `n° ${spec.centre.id}`, couleur: gris, poids: undefined },
  ];
  const parts = [element("circle", { cx: g.cx, cy: g.cy, r: rc, style: `fill:${fond};stroke:${filet};stroke-width:1` })];
  lignes.forEach((l, i) => parts.push(texte(g.cx, g.cy + (i - (lignes.length - 1) / 2) * 12, l.t, { taille: TEXTE.secondaire, couleur: l.couleur, poids: l.poids, ancre: "middle" })));
  return `<g data-centre="${echapper(`${spec.centre.type}:${spec.centre.id}`)}"><title>${echapper(`L'objet ouvert : ${spec.centre.nom}`)}</title>${parts.join("")}</g>`;
}

// ——— La planche : l'export ———

function planche(spec: SpecRelations, lecture: LectureDesRelations, etat: EtatDeLecture, largeur: number, prefixe: string): string {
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
  const parSigle = ORDRE_DES_TRAITS.filter(s => lecture.parSigle[s]).map(s => `${s} ${lecture.parSigle[s]}`);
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
  const corps = corpsDuGraphe(spec, lecture, interieur, prefixe);
  parts.push(`<g transform="translate(${marge} ${n(y)})">${corps.contenu}</g>`);
  y += corps.hauteur + 10;

  if (spec.second?.objets.length) {
    ecrire(couper(`Le second saut : ${spec.second.phrase}`, max), TEXTE.secondaire, 14, { poids: 600 });
    const lignes = spec.second.objets.map(o => `${o.nom} · ${o.type} ${o.id} · ${pluriel(o.n, "chemin")} · ${o.sigle}`);
    const parColonne = Math.ceil(lignes.length / 2);
    const colonne = interieur / 2;
    lignes.forEach((l, i) =>
      parts.push(texte(marge + (i < parColonne ? 0 : colonne), y + (i % parColonne) * 11, couper(l, Math.floor((colonne - 8) / (TEXTE.annexe * 0.56))), { taille: TEXTE.annexe, couleur: gris, classe: "ligne-du-second-saut" }))
    );
    y += parColonne * 11 + 6;
    if (spec.second.total > lignes.length) ecrire(`Et ${spec.second.total - lignes.length} autres, au-delà du plafond.`, TEXTE.annexe, 13, { couleur: gris });
  }

  ecrire("Les témoins", TEXTE.secondaire, 8, { poids: 600 });
  const frise = corpsDeLaFrise(lecture, interieur, prefixe);
  parts.push(`<g transform="translate(${marge} ${n(y)})">${frise.contenu}</g>`);
  y += frise.hauteur + 10;
  ecrire("Annexe : les lignes de la figure (table, ligne, sigle, marque, état dans cette lecture)", TEXTE.secondaire, 14, { poids: 600 });
  const annexe = annexeDesLignes(spec.lignes, lecture.groupes.flatMap(g => g.marques), etat, marge, y, interieur);
  parts.push(annexe.contenu);
  return envelopper(largeur, annexe.y + marge, "graphe planche", `Planche des relations de ${spec.centre.nom}`, prefixe, parts.join(""));
}

