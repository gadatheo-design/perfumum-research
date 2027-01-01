/**
 * Lot R4, la grammaire des figures : les traits.
 *
 * La provenance est dans le trait, un seul jeu pour tout le site (shared/provenance.ts : V, N, L, B,
 * H, P, D). La teinte, elle, dit l'échelle (teintes.ts). Un lien proposé (P) ou déduit (D) a un trait
 * pointillé, de couleur atténuée : il ne se lit jamais comme établi.
 */
import { PROVENANCES, STATUT_DE_PROVENANCE, LEGENDE_DE_PROVENANCE, type Provenance } from "../provenance";
import { VARIABLE_ACTIVE, VARIABLE_DU_TEXTE_NEUTRE, VARIABLE_FOND, couleur } from "./teintes";

export interface Trait {
  sigle: Provenance;
  /** Épaisseur du trait, en pixels. */
  epaisseur: number;
  /** Motif de tirets (`stroke-dasharray`), ou null pour un trait plein. */
  tirets: string | null;
  /** Couleur atténuée (P, D). */
  attenue: boolean;
  /** Couleur d'action au lieu de la teinte de l'échelle (N, les énoncés). */
  action: boolean;
  /** Le trait en mots, pour la légende et la page « Lire une figure ». */
  dessin: string;
}

export const TRAITS: Record<Provenance, Trait> = {
  V: { sigle: "V", epaisseur: 2.4, tirets: null, attenue: false, action: false, dessin: "plein, épais" },
  L: { sigle: "L", epaisseur: 1.1, tirets: null, attenue: false, action: false, dessin: "plein, fin" },
  B: { sigle: "B", epaisseur: 1.1, tirets: "4 3", attenue: false, action: false, dessin: "tirets courts" },
  H: { sigle: "H", epaisseur: 1, tirets: "9 4", attenue: false, action: false, dessin: "tirets longs" },
  P: { sigle: "P", epaisseur: 1, tirets: "1.5 3", attenue: true, action: false, dessin: "pointillé, couleur atténuée" },
  D: { sigle: "D", epaisseur: 1, tirets: "1 3.5", attenue: true, action: false, dessin: "pointillé espacé, couleur atténuée" },
  N: { sigle: "N", epaisseur: 1.6, tirets: null, attenue: false, action: true, dessin: "plein, couleur d'action" },
};

/** L'opacité d'une couleur atténuée. */
export const OPACITE_ATTENUEE = 0.55;

/** Une marque qui n'a plus aucun appui dans la lecture (toutes ses lignes exclues). */
export const TRAIT_SANS_APPUI = { epaisseur: 0.8, tirets: "0.6 1.6", opacite: 0.8, dessin: "pointillé gris : sans appui dans cette lecture" } as const;

/** Les sigles dans l'ordre de la légende, du plus fort au plus faible. */
export const ORDRE_DES_TRAITS: readonly Provenance[] = PROVENANCES;

export const sigleEnToutesLettres = (sigle: Provenance): string => `${STATUT_DE_PROVENANCE[sigle]} (${sigle})`;
export const legendeDuTrait = (sigle: Provenance): string => LEGENDE_DE_PROVENANCE[sigle];

/** Le style d'un trait : la couleur est celle de l'échelle, sauf pour N (couleur d'action). */
export function styleDuTrait(sigle: Provenance, teinte: string): string {
  const t = TRAITS[sigle];
  const parts = [`stroke:${t.action ? couleur(VARIABLE_ACTIVE) : teinte}`, `stroke-width:${t.epaisseur}`, "stroke-linecap:butt"];
  if (t.tirets) parts.push(`stroke-dasharray:${t.tirets}`);
  if (t.attenue) parts.push(`stroke-opacity:${OPACITE_ATTENUEE}`);
  return parts.join(";");
}

export function styleSansAppui(): string {
  return [
    `stroke:${couleur(VARIABLE_DU_TEXTE_NEUTRE)}`,
    `stroke-width:${TRAIT_SANS_APPUI.epaisseur}`,
    `stroke-dasharray:${TRAIT_SANS_APPUI.tirets}`,
    `stroke-opacity:${TRAIT_SANS_APPUI.opacite}`,
    "stroke-linecap:butt",
  ].join(";");
}

// ——— Lot X2, la corolle : le corps d'une marque ———

/**
 * Dans la corolle, une marque est pleine ou creuse. Pleine : une source ou une validation la porte
 * (V, L). Creuse, contour plein : elle est dans la base, sans source liée (B, N) ; H a un contour en
 * tirets. Creuse, contour pointillé atténué : proposée ou calculée (P, D). Le portrait et les anneaux
 * gardent « plein = établi » : ne pas les aligner sans une décision de Ted.
 */
export interface Contour {
  sigle: Provenance;
  plein: boolean;
  /** Le contour : « plein », « tirets » ou « pointillé ». */
  contour: "plein" | "tirets" | "pointillé";
  attenue: boolean;
  /** Le corps en mots, pour la légende et la page « Lire une figure ». */
  dessin: string;
}

export const CONTOURS: Record<Provenance, Contour> = {
  V: { sigle: "V", plein: true, contour: "plein", attenue: false, dessin: "pleine" },
  L: { sigle: "L", plein: true, contour: "plein", attenue: false, dessin: "pleine" },
  B: { sigle: "B", plein: false, contour: "plein", attenue: false, dessin: "creuse, contour plein" },
  H: { sigle: "H", plein: false, contour: "tirets", attenue: false, dessin: "creuse, contour en tirets" },
  N: { sigle: "N", plein: false, contour: "plein", attenue: false, dessin: "creuse, contour plein, couleur d'action" },
  P: { sigle: "P", plein: false, contour: "pointillé", attenue: true, dessin: "creuse, contour pointillé atténué" },
  D: { sigle: "D", plein: false, contour: "pointillé", attenue: true, dessin: "creuse, contour pointillé atténué" },
};

export const PLEIN_ET_CREUX =
  "Une marque pleine : une source ou une validation la porte (V, L). Creuse, contour plein : elle est dans la base, sans source liée (B, N) ; H a un contour en tirets. Creuse, contour pointillé atténué : proposée ou calculée (P, D).";

/**
 * Lot X2b : une marque garde sa direction, donc deux marques pleines d'un même cercle peuvent se
 * recouvrir quand le curseur des années s'arrête en chemin. Un liseré de la couleur du fond, peint sous
 * le plein, les détache : il ne se voit que hors de la marque. Le style seulement : ni la place, ni le
 * rayon, ni la teinte ne changent, et une marque creuse ou sans appui n'en porte pas.
 */
export const LISERE = "Un liseré de la couleur du fond détache chaque marque pleine : deux marques qui se recouvrent restent deux marques.";

/** L'épaisseur du trait du liseré : 0,32 × rayon, de 0,4 à 1,4 px. */
export const epaisseurDuLisere = (rayon: number) => Math.round(Math.min(1.4, Math.max(0.4, rayon * 0.32)) * 100) / 100;

/** L'épaisseur d'un contour : une petite marque garde un creux. */
const epaisseurDuContour = (rayon: number) => Math.round(Math.min(1.1, Math.max(0.5, rayon * 0.42)) * 100) / 100;

/** Le style du corps d'une marque de la corolle, pour un rayon donné. */
export function styleDeLaMarque(sigle: Provenance, teinte: string, rayon: number): string {
  const c = CONTOURS[sigle];
  const t = TRAITS[sigle].action ? couleur(VARIABLE_ACTIVE) : teinte;
  if (c.plein) return `fill:${t};stroke:${couleur(VARIABLE_FOND)};stroke-width:${epaisseurDuLisere(rayon)};paint-order:stroke`;
  const e = epaisseurDuContour(rayon);
  const parts = [`fill:${couleur(VARIABLE_FOND)}`, `stroke:${t}`, `stroke-width:${e}`];
  const u = Math.round(Math.max(1, rayon) * 100) / 100;
  if (c.contour === "tirets") parts.push(`stroke-dasharray:${Math.round(u * 110) / 100} ${Math.round(u * 70) / 100}`);
  if (c.contour === "pointillé") parts.push(`stroke-dasharray:${Math.round(u * 40) / 100} ${Math.round(u * 55) / 100}`);
  if (c.attenue) parts.push(`stroke-opacity:${OPACITE_ATTENUEE}`);
  return parts.join(";");
}

/** Une marque sans appui dans cette lecture : creuse, en pointillé gris. */
export const styleDeLaMarqueSansAppui = (): string => `fill:${couleur(VARIABLE_FOND)};${styleSansAppui()}`;
