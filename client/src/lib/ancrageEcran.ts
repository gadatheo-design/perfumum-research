/**
 * Garder un élément fixe sur l'écran quand la page est plus large que lui
 * (lot E, retouches de l'étape 7 ; point 22 du rapport).
 *
 * Sur téléphone, Chromium ancre un élément `position: fixed` à la fenêtre de
 * mise en page. Tant que la page tient dans l'écran, c'est l'écran. Dès
 * qu'un contenu dépasse par la droite, cette fenêtre s'agrandit à la largeur
 * de la page, et sa hauteur suit : pour une page de 490 px sur un écran de
 * 390 × 844, elle fait 490 × 1061. Une barre `bottom: 0` s'étire alors sur
 * 490 px et se pose à 1061 px, sous le bas de l'écran : on ne la voit plus.
 *
 * Ce que l'écran montre vraiment, c'est la fenêtre visuelle
 * (`window.visualViewport`) : `ancrageALEcran` rend la place de son bord bas
 * dans la fenêtre de mise en page, ou `null` quand les deux se confondent —
 * la feuille de style suffit alors, et rien n'est écrit sur l'élément.
 */

/** Les deux fenêtres du navigateur, telles que `window` et `window.visualViewport` les donnent. */
export type Fenetres = {
  /** `window.innerWidth` et `window.innerHeight` : la fenêtre de mise en page, où s'ancre un élément fixe. */
  miseEnPage: { largeur: number; hauteur: number };
  /** `window.visualViewport` : ce que l'écran montre, et où dans la fenêtre de mise en page. */
  vue: { largeur: number; hauteur: number; decalageGauche: number; decalageHaut: number; echelle: number };
};

/** Où poser un élément fixe pour qu'il occupe le bas de l'écran : `left`, `bottom` et `width`, en pixels CSS. */
export type AncrageALEcran = { left: number; bottom: number; width: number };

/**
 * L'écart, en pixels d'écran, à partir duquel la fenêtre de mise en page est tenue pour agrandie. Une barre de
 * défilement d'ordinateur (15 à 17 px) n'en est pas un ; un zoom des doigts non plus, l'écart se mesure à l'échelle 1.
 */
const ECART_MINIMAL = 20;

const arrondi = (valeur: number) => Math.round(valeur * 10) / 10;

export function ancrageALEcran({ miseEnPage, vue }: Fenetres): AncrageALEcran | null {
  if (miseEnPage.largeur - vue.largeur * vue.echelle <= ECART_MINIMAL) return null;
  return {
    left: arrondi(vue.decalageGauche),
    bottom: arrondi(miseEnPage.hauteur - vue.decalageHaut - vue.hauteur),
    width: arrondi(vue.largeur),
  };
}

export function memeAncrage(a: AncrageALEcran | null, b: AncrageALEcran | null): boolean {
  if (a === null || b === null) return a === b;
  return a.left === b.left && a.bottom === b.bottom && a.width === b.width;
}
