/**
 * Lot R4, la grammaire des figures : les teintes.
 *
 * Une teinte dit l'échelle, jamais la certitude (la certitude est dans le trait : traits.ts). Les
 * teintes sont les variables du thème du site (client/src/index.css) : une figure est juste en thème
 * clair et en thème sombre. Dans la page, un dessin écrit `var(--…)` ; à l'export, les valeurs
 * calculées remplacent les variables (export.ts).
 *
 * Aucune figure n'écrit une couleur ailleurs (server/dessin-grammaire.test.ts).
 */

/** Les cinq échelles, du centre vers l'extérieur : le rayon est l'échelle. */
export const ECHELLES = ["moléculaire", "matière", "objet", "corps", "espace"] as const;
export type Echelle = (typeof ECHELLES)[number];

export const VARIABLE_D_ECHELLE: Record<Echelle, string> = {
  moléculaire: "--foreground",
  matière: "--gamme-civilisations",
  objet: "--gamme-volcanique",
  corps: "--gamme-biolab",
  espace: "--gamme-petrichor",
};

/** Le neutre : anneaux, absences, textes secondaires. */
export const VARIABLE_DU_TRAIT_NEUTRE = "--border";
export const VARIABLE_DU_TEXTE_NEUTRE = "--muted-foreground";
/** L'élément actif, survolé, choisi ; et le trait N (administration). */
export const VARIABLE_ACTIVE = "--primary";
/** L'encre et le fond du site. */
export const VARIABLE_ENCRE = "--foreground";
export const VARIABLE_FOND = "--background";

/** Toutes les variables qu'un dessin peut écrire : l'export les résout toutes. */
export const VARIABLES_DU_DESSIN: readonly string[] = [
  ...new Set([
    ...Object.values(VARIABLE_D_ECHELLE),
    VARIABLE_DU_TRAIT_NEUTRE,
    VARIABLE_DU_TEXTE_NEUTRE,
    VARIABLE_ACTIVE,
    VARIABLE_ENCRE,
    VARIABLE_FOND,
  ]),
];

export const couleur = (variable: string): string => `var(${variable})`;
export const teinteDe = (echelle: Echelle): string => couleur(VARIABLE_D_ECHELLE[echelle]);

/** « Moléculaire » : le nom d'une échelle en tête de phrase. */
export const nomDEchelle = (echelle: Echelle): string => echelle.charAt(0).toUpperCase() + echelle.slice(1);

/** Une échelle écrite par Ted (« Moléculaire », « matière »…) ; null si elle n'en est pas une. */
export function lireEchelle(texte: unknown): Echelle | null {
  const t = String(texte ?? "").trim().toLowerCase();
  return (ECHELLES as readonly string[]).includes(t) ? (t as Echelle) : null;
}
