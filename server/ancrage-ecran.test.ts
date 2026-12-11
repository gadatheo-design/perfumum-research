/**
 * La barre du bas reste sur l'écran quand la page est plus large que lui
 * (lot E, retouches de l'étape 7 ; point 22 du rapport).
 *
 * Les nombres de ce test sont ceux que Chromium donne sur un téléphone de
 * 390 × 844 : `window.innerWidth`, `window.innerHeight` et
 * `window.visualViewport`. Le garde-fou vérifie la barre elle-même.
 */
import { describe, expect, it } from "vitest";
import { ancrageALEcran, memeAncrage } from "../client/src/lib/ancrageEcran";

const vue = (partiel: Partial<{ largeur: number; hauteur: number; decalageGauche: number; decalageHaut: number; echelle: number }> = {}) => ({
  largeur: 390,
  hauteur: 844,
  decalageGauche: 0,
  decalageHaut: 0,
  echelle: 1,
  ...partiel,
});

describe("ancrageALEcran", () => {
  it("la page tient dans l'écran : rien à écrire, la feuille de style suffit", () => {
    expect(ancrageALEcran({ miseEnPage: { largeur: 390, hauteur: 844 }, vue: vue() })).toBeNull();
  });

  it("une page de 490 px : la barre revient au bas de l'écran, à sa largeur", () => {
    // La fenêtre de mise en page fait 490 × 1061 : `bottom: 0` poserait la barre à 1061 px, 217 px sous l'écran.
    expect(ancrageALEcran({ miseEnPage: { largeur: 490, hauteur: 1061 }, vue: vue() })).toEqual({ left: 0, bottom: 217, width: 390 });
  });

  it("le doigt a fait glisser la page : la barre suit l'écran", () => {
    expect(ancrageALEcran({ miseEnPage: { largeur: 800, hauteur: 1732 }, vue: vue({ decalageGauche: 410, decalageHaut: 300 }) })).toEqual({ left: 410, bottom: 588, width: 390 });
  });

  it("la page est dézoomée pour tenir dans l'écran : la barre prend toute la largeur montrée", () => {
    expect(ancrageALEcran({ miseEnPage: { largeur: 800, hauteur: 1732 }, vue: vue({ largeur: 800, hauteur: 1731.3, echelle: 0.4875 }) })).toEqual({ left: 0, bottom: 0.7, width: 800 });
  });

  it("un zoom des doigts sur une page qui tient dans l'écran n'ancre rien", () => {
    expect(ancrageALEcran({ miseEnPage: { largeur: 390, hauteur: 844 }, vue: vue({ largeur: 195, hauteur: 422, decalageGauche: 100, decalageHaut: 200, echelle: 2 }) })).toBeNull();
  });

  it("la barre de défilement d'un ordinateur n'ancre rien", () => {
    expect(ancrageALEcran({ miseEnPage: { largeur: 1000, hauteur: 700 }, vue: vue({ largeur: 985, hauteur: 700 }) })).toBeNull();
  });

  it("memeAncrage compare deux ancrages, absents compris", () => {
    expect(memeAncrage(null, null)).toBe(true);
    expect(memeAncrage(null, { left: 0, bottom: 0, width: 390 })).toBe(false);
    expect(memeAncrage({ left: 0, bottom: 217, width: 390 }, { left: 0, bottom: 217, width: 390 })).toBe(true);
    expect(memeAncrage({ left: 0, bottom: 217, width: 390 }, { left: 1, bottom: 217, width: 390 })).toBe(false);
  });
});
