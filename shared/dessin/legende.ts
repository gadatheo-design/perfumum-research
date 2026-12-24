/**
 * Lot R4 : les échantillons de la légende, dessinés par la grammaire (un trait, une teinte), pour la
 * page « Lire une figure » et la légende des figures. Aucune page n'écrit un trait elle-même.
 */
import type { Provenance } from "../provenance";
import { element, echapper } from "./svg";
import { TRAITS, styleDuTrait, styleSansAppui } from "./traits";
import { VARIABLE_ENCRE, VARIABLE_DU_TRAIT_NEUTRE, couleur, teinteDe, type Echelle } from "./teintes";

/** Un trait de provenance, horizontal, dans la teinte d'une échelle (l'encre par défaut). */
export function dessinerTrait(sigle: Provenance, echelle?: Echelle, largeur = 44): string {
  const teinte = echelle ? teinteDe(echelle) : couleur(VARIABLE_ENCRE);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 trait" width="${largeur}" height="12" viewBox="0 0 ${largeur} 12" role="img" aria-label="${echapper(`trait ${sigle} : ${TRAITS[sigle].dessin}`)}">` +
    element("line", { x1: 2, y1: 6, x2: largeur - 2, y2: 6, style: styleDuTrait(sigle, teinte) }) +
    `</svg>`
  );
}

export function dessinerTraitSansAppui(largeur = 44): string {
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 trait" width="${largeur}" height="12" viewBox="0 0 ${largeur} 12" role="img" aria-label="trait sans appui">` +
    element("line", { x1: 2, y1: 6, x2: largeur - 2, y2: 6, style: styleSansAppui() }) +
    `</svg>`
  );
}

/** La teinte d'une échelle : un arc d'anneau. */
export function dessinerTeinte(echelle: Echelle, taille = 28): string {
  const r = taille / 2 - 4;
  const c = taille / 2;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" class="dessin-r4 teinte" width="${taille}" height="${taille}" viewBox="0 0 ${taille} ${taille}" role="img" aria-label="${echapper(`teinte de l'échelle ${echelle}`)}">` +
    element("circle", { cx: c, cy: c, r, style: `fill:${teinteDe(echelle)};fill-opacity:0.12;stroke:${teinteDe(echelle)};stroke-width:3` }) +
    element("circle", { cx: c, cy: c, r: r - 3, style: `fill:none;stroke:${couleur(VARIABLE_DU_TRAIT_NEUTRE)};stroke-width:0.6` }) +
    `</svg>`
  );
}
