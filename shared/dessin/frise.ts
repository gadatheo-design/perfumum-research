/**
 * Lot R4 : la frise des témoins. Une ligne du temps des articles qui soutiennent les marques de la
 * figure (année la plus ancienne à la plus récente, graduée tous les 5 ans), un point par témoin,
 * d'aire proportionnelle au nombre de marques qu'il soutient. Les témoins sans année sont comptés à
 * part. Un article qui traite de la fiche sans soutenir de marque est un cercle vide.
 */
import { etatInitial, lire, lireRelations, type EtatDeLecture, type Lecture } from "./etat";
import type { SpecLisible } from "./spec";
import { echapper, element, n, texte } from "./svg";
import { TEXTE, largeurDuTexte } from "./tailles";
import { TRAITS } from "./traits";
import { VARIABLE_ACTIVE, VARIABLE_ENCRE, VARIABLE_FOND, VARIABLE_DU_TEXTE_NEUTRE, VARIABLE_DU_TRAIT_NEUTRE, couleur } from "./teintes";

export const REGLE_DE_LA_FRISE =
  "Un point par article témoin, placé à son année ; son aire suit le nombre de marques qu'il soutient. Un cercle vide : un article qui traite de la fiche sans soutenir de marque.";

const encre = couleur(VARIABLE_ENCRE);
const gris = couleur(VARIABLE_DU_TEXTE_NEUTRE);
const filet = couleur(VARIABLE_DU_TRAIT_NEUTRE);

export interface OptionsDeLaFrise {
  /** Lot X2, la ligne des années : les articles parus après cette année pâlissent, un curseur la marque. */
  jusque?: number | null;
}

/** L'opacité d'un article que la ligne des années n'a pas encore atteint. */
const OPACITE_D_APRES = 0.22;

/** Le corps de la frise, à poser dans un SVG (planche) ou seul (figure). */
export function corpsDeLaFrise(lecture: Pick<Lecture, "temoins">, largeur: number, prefixe: string, options: OptionsDeLaFrise = {}): { contenu: string; hauteur: number } {
  const jusque = options.jusque ?? null;
  const visibles = lecture.temoins.filter(t => !t.masque);
  const dates = visibles.filter(t => t.temoin.annee !== null);
  const sansDate = visibles.length - dates.length;
  const parts: string[] = [];
  const marge = 12;
  const pied = TEXTE.pied;

  if (!visibles.length) {
    const h = 34;
    parts.push(element("path", { d: `M${marge} 4h${n(largeur - 2 * marge)}v14h${n(-(largeur - 2 * marge))}Z`, style: `fill:url(#${prefixe}-hachures);stroke:${filet};stroke-width:0.6` }));
    parts.push(texte(marge, 28, "Aucun article ne soutient une marque de cette fiche.", { taille: pied, couleur: gris }));
    return { contenu: parts.join(""), hauteur: h };
  }

  const reserve = sansDate ? largeurDuTexte(`${sansDate} sans date`, pied) + 16 : 0;
  const x0 = marge + 6;
  const x1 = largeur - marge - 6 - reserve;
  const annees = dates.map(t => t.temoin.annee as number);
  const min = annees.length ? Math.min(...annees) : 2000;
  const max = annees.length ? Math.max(...annees) : 2000;
  const debut = Math.floor((min - 1) / 5) * 5;
  const fin = Math.ceil((max + 1) / 5) * 5;
  const x = (a: number) => x0 + ((a - debut) / Math.max(1, fin - debut)) * (x1 - x0);

  const maxMarques = Math.max(1, ...dates.map(t => t.temoin.marques));
  const k = Math.min(2, 8 / Math.sqrt(maxMarques));
  const rayon = (m: number) => (m > 0 ? Math.max(1.8, Math.sqrt(m) * k) : 2.2);

  // Empiler les témoins d'une même année, les plus porteurs d'abord.
  const parAnnee = new Map<number, typeof dates>();
  for (const t of dates) (parAnnee.get(t.temoin.annee as number) ?? parAnnee.set(t.temoin.annee as number, []).get(t.temoin.annee as number)!).push(t);
  let hauteurPile = 0;
  for (const pile of parAnnee.values()) hauteurPile = Math.max(hauteurPile, pile.reduce((s, t) => s + 2 * rayon(t.temoin.marques) + 1.5, 0));
  const plafond = 120;
  const tassement = hauteurPile > plafond ? plafond / hauteurPile : 1;
  const yAxe = 8 + Math.min(plafond, hauteurPile);

  parts.push(element("line", { x1: x0, y1: yAxe, x2: x1, y2: yAxe, style: `stroke:${filet};stroke-width:1` }));
  const pas = x(5) - x(0);
  const saut = Math.max(1, Math.ceil(34 / Math.max(1, pas)));
  for (let a = debut, i = 0; a <= fin; a += 5, i++) {
    parts.push(element("line", { x1: x(a), y1: yAxe, x2: x(a), y2: yAxe + 4, style: `stroke:${filet};stroke-width:1` }));
    if (i % saut === 0) parts.push(texte(x(a), yAxe + 12, String(a), { taille: TEXTE.annexe, couleur: gris, ancre: "middle" }));
  }

  for (const [annee, pile] of [...parAnnee.entries()].sort((a, b) => a[0] - b[0])) {
    pile.sort((a, b) => b.temoin.marques - a.temoin.marques || a.temoin.id - b.temoin.id);
    let y = yAxe - 3;
    for (const t of pile) {
      const r = rayon(t.temoin.marques);
      y -= r * tassement;
      const titre = `${t.temoin.titre} — ${annee}${t.temoin.revue ? ` — ${t.temoin.revue}` : ""} — ${t.temoin.marques} marque${t.temoin.marques > 1 ? "s" : ""}${t.exclu ? " — exclu du calcul" : ""}`;
      let style: string;
      if (t.exclu || !t.actif) style = `fill:none;stroke:${gris};stroke-width:0.8;stroke-dasharray:1 1.5`;
      else if (t.temoin.marques === 0) {
        const tirets = t.temoin.traite ? TRAITS[t.temoin.traite].tirets : null;
        style = `fill:none;stroke:${encre};stroke-width:0.9${tirets ? ";stroke-dasharray:1.5 1" : ""}`;
      } else style = `fill:${encre};fill-opacity:0.72;stroke:none`;
      parts.push(
        element(
          "circle",
          { cx: x(annee), cy: y, r, class: "temoin", "data-temoin": t.temoin.id, "data-adresse": t.temoin.adresse, "data-annee": annee, opacity: jusque !== null && annee > jusque ? OPACITE_D_APRES : null, style },
          `<title>${echapper(titre)}</title>`
        )
      );
      y -= r * tassement + 1.5 * tassement;
    }
  }
  if (sansDate) parts.push(texte(largeur - marge, yAxe, `${sansDate} sans date`, { taille: pied, couleur: gris, ancre: "end", classe: jusque !== null ? "sans-date apres" : "sans-date" }));
  // Le curseur de la ligne des années : un filet de la couleur d'action, à l'année atteinte.
  if (jusque !== null) {
    const xc = Math.max(x0, Math.min(x1, x(jusque + 0.5)));
    parts.push(element("line", { x1: xc, y1: 2, x2: xc, y2: yAxe + 4, class: "curseur-des-annees", "data-jusque": jusque, style: `stroke:${couleur(VARIABLE_ACTIVE)};stroke-width:1.2;pointer-events:none` }));
    parts.push(texte(xc, yAxe + 12, String(jusque), { taille: TEXTE.annexe, couleur: couleur(VARIABLE_ACTIVE), poids: 600, ancre: "middle", halo: couleur(VARIABLE_FOND), classe: "annee-du-curseur" }));
  }
  const h = yAxe + 22;
  parts.push(texte(marge, h, REGLE_DE_LA_FRISE, { taille: TEXTE.annexe, couleur: gris }));
  return { contenu: parts.join(""), hauteur: h + 10 };
}

/** Les motifs partagés par les dessins : les hachures. */
export function defsDuDessin(prefixe: string): string {
  return (
    `<defs>` +
    element(
      "pattern",
      { id: `${prefixe}-hachures`, width: 5, height: 5, patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" },
      element("line", { x1: 0, y1: 0, x2: 0, y2: 5, style: `stroke:${gris};stroke-width:0.9;stroke-opacity:0.55` })
    ) +
    `</defs>`
  );
}

/** Le style des figures du site : survol à la couleur d'action. Portée limitée à la classe des dessins. */
export const STYLE_DES_DESSINS =
  `<style>.dessin-r4 [data-marque],.dessin-r4 [data-autres],.dessin-r4 [data-couronne],.dessin-r4 .temoin{cursor:pointer}` +
  `.dessin-r4 [data-marque]:hover line.trait,.dessin-r4 [data-autres]:hover path{stroke:${couleur(VARIABLE_ACTIVE)}}` +
  `.dessin-r4 .temoin:hover{stroke:${couleur(VARIABLE_ACTIVE)};stroke-width:1.5}` +
  // Lot X2 : un article visé ou gardé s'allume ; les autres pâlissent, par des classes.
  `.dessin-r4 .temoin.allume{stroke:${couleur(VARIABLE_ACTIVE)};stroke-width:2}.dessin-r4 .temoin.pale{opacity:0.25}.dessin-r4 .sans-date.apres{opacity:0.4}</style>`;

/** La frise seule, dans son SVG. */
export function dessinerFrise(spec: SpecLisible, largeur = 720, etat?: EtatDeLecture, options: OptionsDeLaFrise = {}): string {
  const e = etat ?? etatInitial(spec);
  const lecture = spec.figure === "relations" ? lireRelations(spec, e) : lire(spec, e);
  const prefixe = `fr${spec.centre.id}`;
  const l = Math.round(Math.max(240, Math.min(960, largeur)));
  const { contenu, hauteur } = corpsDeLaFrise(lecture, l, prefixe, options);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg"${` class="dessin-r4 frise" width="${l}" height="${n(hauteur)}" viewBox="0 0 ${l} ${n(hauteur)}" role="img" aria-label="${echapper(`Frise des témoins de ${spec.centre.nom}`)}"`}>` +
    STYLE_DES_DESSINS +
    defsDuDessin(prefixe) +
    contenu +
    `</svg>`
  );
}

