/**
 * Lot R4, la grammaire des figures : les traits.
 *
 * La provenance est dans le trait, un seul jeu pour tout le site (shared/provenance.ts : V, N, L, B,
 * H, P, D). La teinte, elle, dit l'échelle (teintes.ts). Un lien proposé (P) ou déduit (D) a un trait
 * pointillé, de couleur atténuée : il ne se lit jamais comme établi.
 */
import { PROVENANCES, STATUT_DE_PROVENANCE, LEGENDE_DE_PROVENANCE, type Provenance } from "../provenance";
import { VARIABLE_ACTIVE, VARIABLE_DU_TEXTE_NEUTRE, couleur } from "./teintes";

export interface Trait {
  sigle: Provenance;
  /** Épaisseur du trait, en pixels. */
  epaisseur: number;
  /** Motif de tirets (`stroke-dasharray`), ou null pour un trait plein. */
  tirets: string | null;
  /** Couleur atténuée (P, D). */
  attenue: boolean;
  /** Couleur d'action au lieu de la teinte de l'échelle (N, administration seulement). */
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
  N: { sigle: "N", epaisseur: 1.6, tirets: null, attenue: false, action: true, dessin: "plein, couleur d'action (administration seulement)" },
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
