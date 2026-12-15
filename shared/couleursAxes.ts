/**
 * Les couleurs des axes de recherche (finitions L3, 15.12) : une palette pour tous les axes, la
 * même d'une page à l'autre. Elles étaient écrites en dur, pour AX1 à AX6 seulement, dans
 * BibliographiePage.tsx et ReseauAxes.tsx ; AX11 et AX12 prenaient la couleur par défaut.
 *
 * AX1 à AX6 gardent leur couleur. AX7 à AX12 ont la leur. Un axe que la palette ne nomme pas
 * reçoit une couleur de COMPLEMENTS d'après son numéro (ou son code) : toujours la même.
 */
export const COULEUR_AXE_PAR_DEFAUT = "#888888";

const COULEURS: Record<string, string> = {
  AX1: "#4CAF50",
  AX2: "#2196F3",
  AX3: "#FF9800",
  AX4: "#9C27B0",
  AX5: "#00BCD4",
  AX6: "#795548",
  AX7: "#E91E63",
  AX8: "#3F51B5",
  AX9: "#009688",
  AX10: "#F44336",
  AX11: "#673AB7",
  AX12: "#827717",
};

/** Pour les axes au-delà de la palette : des couleurs lisibles sous un texte blanc. */
const COMPLEMENTS = ["#5D4037", "#1565C0", "#AD1457", "#2E7D32", "#EF6C00", "#4527A0", "#00838F", "#6D4C41"];

export function couleurAxe(code: string | null | undefined): string {
  const c = (code ?? "").trim().toUpperCase();
  if (!c) return COULEUR_AXE_PAR_DEFAUT;
  if (COULEURS[c]) return COULEURS[c];
  const numero = /^AX(\d+)$/.exec(c);
  let rang: number;
  if (numero) rang = Number(numero[1]);
  else {
    rang = 0;
    for (const ch of c) rang = (rang * 31 + ch.charCodeAt(0)) >>> 0;
  }
  return COMPLEMENTS[rang % COMPLEMENTS.length];
}
