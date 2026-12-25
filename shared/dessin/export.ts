/**
 * Lot R4 : les exports d'une figure.
 *
 *   - `exporterSvg(svg, variablesResolues)` : les variables du thème (`var(--…)`) sont remplacées par
 *     leurs valeurs calculées (getComputedStyle dans la page), converties en sRGB : un fichier exporté
 *     ne contient aucun « var( ». Une variable absente prend la valeur du thème clair du site.
 *   - `exporterJson(spec, etat)` : la spécification et l'état de lecture ; redonnés à
 *     `dessinerPortrait`, ils redessinent la même figure.
 */
import type { EtatDeLecture } from "./etat";
import type { SpecPortrait } from "./spec";

/** Les valeurs du thème clair (client/src/index.css, :root) : le repli d'une variable non résolue. */
export const VALEURS_DU_THEME_CLAIR: Record<string, string> = {
  "--foreground": "oklch(0.15 0.01 0)",
  "--background": "oklch(1 0 0)",
  "--primary": "oklch(0.55 0.18 270)",
  "--border": "oklch(0.90 0.005 0)",
  "--muted-foreground": "oklch(0.50 0.01 0)",
  "--gamme-civilisations": "oklch(0.65 0.15 60)",
  "--gamme-volcanique": "oklch(0.50 0.18 25)",
  "--gamme-biolab": "oklch(0.68 0.20 330)",
  "--gamme-petrichor": "oklch(0.55 0.12 160)",
};

function nombre(t: string, pourcent: number): number {
  const s = t.trim();
  return s.endsWith("%") ? (parseFloat(s) / 100) * pourcent : parseFloat(s);
}

/** oklch(L C H [/ A]) → #rrggbb ou rgba(r, g, b, a) ; toute autre couleur passe telle quelle. */
export function convertirCouleur(valeur: string): string {
  const v = valeur.trim();
  const m = /^oklch\(\s*([^\s/]+)\s+([^\s/]+)\s+([^\s/]+)\s*(?:\/\s*([^\s)]+)\s*)?\)$/i.exec(v);
  if (!m) return v;
  const L = nombre(m[1], 1);
  const C = nombre(m[2], 0.4);
  const H = m[3] === "none" ? 0 : (parseFloat(m[3]) * Math.PI) / 180;
  const A = m[4] === undefined ? 1 : nombre(m[4], 1);
  const a = C * Math.cos(H);
  const b = C * Math.sin(H);
  const l_ = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m_ = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s_ = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const lin = [
    4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.707614701 * s_,
  ];
  const rgb = lin.map(x => {
    const c = x <= 0.0031308 ? 12.92 * x : 1.055 * Math.pow(Math.max(0, x), 1 / 2.4) - 0.055;
    return Math.round(Math.min(1, Math.max(0, c)) * 255);
  });
  if (A < 1) return `rgba(${rgb.join(", ")}, ${Math.round(A * 1000) / 1000})`;
  return `#${rgb.map(x => x.toString(16).padStart(2, "0")).join("")}`;
}

/** Remplace chaque `var(--…)` par sa valeur résolue ; ajoute la déclaration XML. */
export function exporterSvg(svg: string, variablesResolues: Record<string, string> = {}): string {
  const resolu = svg.replace(/var\(\s*(--[a-z0-9-]+)\s*(?:,\s*([^)]*))?\)/gi, (_, nom: string, repli?: string) => {
    const valeur = (variablesResolues[nom] ?? "").trim() || VALEURS_DU_THEME_CLAIR[nom] || (repli ?? "").trim() || "#000000";
    return convertirCouleur(valeur);
  });
  return resolu.startsWith("<?xml") ? resolu : `<?xml version="1.0" encoding="UTF-8"?>\n${resolu}`;
}

export const FORMAT_DE_L_EXPORT = "perfumum-figure/1";

export interface ExportJson {
  format: typeof FORMAT_DE_L_EXPORT;
  spec: SpecPortrait;
  etat: EtatDeLecture;
}

export function exporterJson(spec: SpecPortrait, etat: EtatDeLecture): string {
  const e: ExportJson = { format: FORMAT_DE_L_EXPORT, spec, etat };
  return JSON.stringify(e, null, 2);
}

/** Relit un export JSON ; lève une erreur si ce n'en est pas un. */
export function lireExportJson(texte: string): ExportJson {
  const e = JSON.parse(texte) as ExportJson;
  if (e?.format !== FORMAT_DE_L_EXPORT || e.spec?.figure !== "portrait" || !e.etat) throw new Error("Ce fichier n'est pas un export de figure PERFUMUM.");
  return e;
}

/** Un nom de fichier sans caractère gênant : « portrait-3030020-2026-12-24.svg ». */
export function nomDeFichier(spec: SpecPortrait, extension: "svg" | "json"): string {
  const jour = spec.instantane.slice(0, 10);
  return `portrait-${spec.centre.id}-${jour}.${extension}`;
}
