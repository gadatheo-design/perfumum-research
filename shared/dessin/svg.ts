/**
 * Lot R4 : petits outils d'écriture SVG, sans dépendance. Tout texte passe par `echapper` ; tout
 * nombre par `n` (deux décimales au plus : même spécification, même chaîne).
 */
import { POLICE } from "./tailles";

export function echapper(texte: unknown): string {
  return String(texte ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function n(x: number): string {
  const r = Math.round(x * 100) / 100;
  return Object.is(r, -0) ? "0" : String(r);
}

export function attributs(a: Record<string, string | number | null | undefined | false>): string {
  return Object.entries(a)
    .filter(([, v]) => v !== null && v !== undefined && v !== false)
    .map(([k, v]) => ` ${k}="${typeof v === "number" ? n(v) : echapper(v)}"`)
    .join("");
}

export function element(nom: string, a: Record<string, string | number | null | undefined | false>, contenu?: string): string {
  return contenu === undefined ? `<${nom}${attributs(a)}/>` : `<${nom}${attributs(a)}>${contenu}</${nom}>`;
}

/** Un texte : sa taille, son poids, son italique, sa couleur sont dans le style. */
export function texte(
  x: number,
  y: number,
  contenu: string,
  o: { taille: number; couleur: string; poids?: number; italique?: boolean; ancre?: "start" | "middle" | "end"; rotation?: number; classe?: string; data?: Record<string, string | number>; halo?: string }
): string {
  const style = [`font-family:${POLICE}`, `font-size:${n(o.taille)}px`, `fill:${o.couleur}`];
  // Un halo de la couleur du fond : le texte reste lisible sur un trait ou une marque.
  if (o.halo) style.push(`stroke:${o.halo}`, "stroke-width:3px", "stroke-linejoin:round", "paint-order:stroke");
  if (o.poids) style.push(`font-weight:${o.poids}`);
  if (o.italique) style.push("font-style:italic");
  const data = Object.fromEntries(Object.entries(o.data ?? {}).map(([k, v]) => [`data-${k}`, v]));
  return element(
    "text",
    {
      x,
      y,
      "text-anchor": o.ancre ?? "start",
      "dominant-baseline": "central",
      transform: o.rotation ? `rotate(${n(o.rotation)} ${n(x)} ${n(y)})` : null,
      class: o.classe ?? null,
      style: style.join(";"),
      ...data,
    },
    echapper(contenu)
  );
}

/** Point d'un cercle : l'angle part du haut et tourne dans le sens des aiguilles d'une montre. */
export function point(cx: number, cy: number, r: number, angle: number): [number, number] {
  return [cx + r * Math.sin(angle), cy - r * Math.cos(angle)];
}

/** Un anneau plein (deux cercles, règle evenodd). */
export function anneau(cx: number, cy: number, r1: number, r2: number): string {
  const c = (r: number) => `M${n(cx - r)} ${n(cy)}a${n(r)} ${n(r)} 0 1 0 ${n(2 * r)} 0a${n(r)} ${n(r)} 0 1 0 ${n(-2 * r)} 0Z`;
  return `${c(r2)}${c(r1)}`;
}

/** Un arc de cercle, de l'angle a à l'angle b (b > a). */
export function arc(cx: number, cy: number, r: number, a: number, b: number): string {
  const [x1, y1] = point(cx, cy, r, a);
  const [x2, y2] = point(cx, cy, r, b);
  const grand = b - a > Math.PI ? 1 : 0;
  return `M${n(x1)} ${n(y1)}A${n(r)} ${n(r)} 0 ${grand} 1 ${n(x2)} ${n(y2)}`;
}

/** FNV-1a, 32 bits, en hexadécimal : une empreinte courte et stable. */
export function empreinteCourte(texte: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < texte.length; i++) {
    h ^= texte.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(16).padStart(8, "0");
}

/** Une date d'instantané, écrite sans dépendre de la langue de la machine : « 24.12.2026, 13 h 31 (UTC) ». */
export function dateDInstantane(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const p = (x: number) => String(x).padStart(2, "0");
  return `${p(d.getUTCDate())}.${p(d.getUTCMonth() + 1)}.${d.getUTCFullYear()}, ${d.getUTCHours()} h ${p(d.getUTCMinutes())} (UTC)`;
}
