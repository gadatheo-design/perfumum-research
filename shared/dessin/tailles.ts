/**
 * Lot R4, la grammaire des figures : les trois tailles et la typographie.
 *
 * Un même générateur, trois paramètres :
 *   - la vignette : 36 pixels, sans texte, pour les listes ;
 *   - la figure : une section de page, la largeur du conteneur, 720 au plus ;
 *   - la planche : l'export, avec titre, date de l'instantané, comptes et la liste des lignes dessinées.
 *
 * Typographie : celle du site (Inter), les noms latins en italique, les sigles en lettres ; aucune
 * police à chasse fixe pour les chiffres, aucune majuscule espacée.
 */

export const LARGEUR_DE_LA_VIGNETTE = 36;
export const LARGEUR_MAX_DE_LA_FIGURE = 720;
export const LARGEUR_MIN_DE_LA_FIGURE = 280;
export const LARGEUR_DE_LA_PLANCHE = 760;
/** Lot X2 : la corolle porte ses noms en marge, elle prend plus de place que les autres figures. */
export const LARGEUR_MAX_DE_LA_COROLLE = 1000;

export type NomDeTaille = "vignette" | "figure" | "planche";
export type Taille = NomDeTaille | { nom: "figure"; largeur: number };

export interface TailleResolue {
  nom: NomDeTaille;
  largeur: number;
  texte: boolean;
}

export function resoudreTaille(taille: Taille | undefined): TailleResolue {
  if (taille === "vignette") return { nom: "vignette", largeur: LARGEUR_DE_LA_VIGNETTE, texte: false };
  if (taille === "planche") return { nom: "planche", largeur: LARGEUR_DE_LA_PLANCHE, texte: true };
  const voulue = typeof taille === "object" && Number.isFinite(taille.largeur) ? taille.largeur : LARGEUR_MAX_DE_LA_FIGURE;
  const largeur = Math.round(Math.min(LARGEUR_MAX_DE_LA_FIGURE, Math.max(LARGEUR_MIN_DE_LA_FIGURE, voulue)));
  return { nom: "figure", largeur, texte: true };
}

export const POLICE = "Inter, ui-sans-serif, system-ui, sans-serif";

/** Tailles de texte, en pixels. */
export const TEXTE = {
  titre: 18,
  nom: 13,
  latin: 11.5,
  echelle: 9.5,
  secondaire: 10,
  pied: 10,
  marque: 7.5,
  annexe: 8,
  /** Lot X2, la corolle : les noms en marge, le nom des cercles, le cœur (de 12 à 8,5 pour qu'il tienne). */
  marge: 11.5,
  cercle: 7.5,
  coeur: 12,
  coeurMin: 8.5,
  pastille: 11,
} as const;

/** Largeur approchée d'un texte en Inter (pas de mesure dans un module sans navigateur). */
export const largeurDuTexte = (texte: string, taille: number): number => [...texte].length * taille * 0.56;

/** Coupe un texte au nombre de caractères donné, avec « … ». */
export function couper(texte: string, max: number): string {
  const c = [...texte];
  return c.length <= max ? texte : `${c.slice(0, Math.max(1, max - 1)).join("").trimEnd()}…`;
}

/** Coupe un texte en lignes d'au plus `max` caractères, aux espaces. */
export function enLignes(texte: string, max: number): string[] {
  const lignes: string[] = [];
  let courante = "";
  for (const mot of texte.split(/\s+/).filter(Boolean)) {
    const essai = courante ? `${courante} ${mot}` : mot;
    if ([...essai].length > max && courante) {
      lignes.push(courante);
      courante = mot;
    } else courante = essai;
  }
  if (courante) lignes.push(courante);
  return lignes.map(l => couper(l, max));
}
