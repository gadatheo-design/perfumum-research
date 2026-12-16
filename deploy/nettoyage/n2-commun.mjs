/**
 * Lot N2 : ce que partagent les scripts n2-*.mjs.
 *
 * - les décisions de Ted, rangées telles quelles dans deploy/nettoyage/n2/
 *   (fichiers séparés par des tabulations, une ligne d'en-tête) ;
 * - les clés E01 à E18 des fiches d'espèce créées par le lot, lues dans
 *   nettoyage_cles ;
 * - la trace des fusions (table fusions).
 */
import { readFileSync } from "node:fs";

export const DOSSIER = new URL("./n2/", import.meta.url);
export const CLE_E = /^E\d{2}$/;

/** Lit un fichier de l'annexe : une ligne par décision, champs nommés par l'en-tête. */
export function lireTsv(nom) {
  const texte = readFileSync(new URL(nom, DOSSIER), "utf8").replace(/\r/g, "");
  const [tete, ...corps] = texte.split("\n").filter(l => l.trim() !== "");
  const entetes = tete.split("\t");
  return corps.map(l => {
    const champs = l.split("\t");
    return Object.fromEntries(entetes.map((e, i) => [e, (champs[i] ?? "").trim()]));
  });
}

/** Options d'un script n2 : --liste (défaut), --appliquer, --json, --famille=…, --paquet=N, --fond (si permises). */
export function lireOptionsN2(argv, permises = []) {
  const options = { appliquer: false, json: false, famille: null, paquet: null, fond: false, inconnues: [] };
  for (const a of argv) {
    if (a === "--liste") continue;
    else if (a === "--appliquer") options.appliquer = true;
    else if (a === "--json") options.json = true;
    else if (a.startsWith("--famille=") && permises.includes("--famille")) options.famille = a.slice("--famille=".length);
    else if (/^--paquet=[1-9]\d*$/.test(a) && permises.includes("--paquet")) options.paquet = Number(a.slice("--paquet=".length));
    else if (a === "--fond" && permises.includes("--fond")) options.fond = true;
    else options.inconnues.push(a);
  }
  return options;
}

/** La fiche qu'une clé E désigne (nettoyage_cles), ou null. */
export async function ficheDeCle(conn, cle) {
  const [[l]] = await conn.query("SELECT table_nom, ligne_id FROM nettoyage_cles WHERE cle = ?", [cle]);
  return l ? { table: l.table_nom, id: Number(l.ligne_id) } : null;
}

/**
 * Lit une valeur de l'annexe qui désigne une fiche : un identifiant, ou une
 * clé E01 à E18. Rend { id, cle, motif } (id null et motif si introuvable).
 */
export async function resoudre(conn, valeur, table = "plants") {
  const v = String(valeur ?? "").trim();
  if (!v) return { id: null, cle: null, motif: null };
  if (CLE_E.test(v)) {
    const f = await ficheDeCle(conn, v);
    if (!f) return { id: null, cle: v, motif: `clé ${v} absente de nettoyage_cles : lancer d'abord n2-creations` };
    if (f.table !== table) return { id: null, cle: v, motif: `clé ${v} : fiche de ${f.table}, pas de ${table}` };
    return { id: f.id, cle: v, motif: null };
  }
  const n = Number(v);
  if (!Number.isInteger(n) || n <= 0) return { id: null, cle: null, motif: `« ${v} » n'est ni un identifiant ni une clé E` };
  return { id: n, cle: null, motif: null };
}

/** La fiche qui a absorbé `id` (table fusions), ou null. */
export async function absorbeePar(conn, table, id) {
  const [[f]] = await conn.query("SELECT garde_id FROM fusions WHERE table_nom = ? AND absorbe_id = ? ORDER BY id DESC LIMIT 1", [table, id]);
  return f ? Number(f.garde_id) : null;
}

/** Suit les fusions jusqu'à la fiche qui reste (au plus 20 sauts). */
export async function suivreFusions(conn, table, id) {
  let courant = Number(id);
  for (let i = 0; i < 20; i++) {
    const g = await absorbeePar(conn, table, courant);
    if (g === null || g === courant) return courant;
    courant = g;
  }
  return courant;
}

export async function existe(conn, table, id) {
  const [[l]] = await conn.query(`SELECT 1 AS un FROM \`${table}\` WHERE id = ?`, [id]);
  return !!l;
}
