#!/usr/bin/env node
/**
 * Lot N5a, partie F : les tables que le code du site ne lit pas. Lecture seule : rien n'est retiré,
 * aucune table n'est supprimée (c'est un autre lot).
 *
 * La liste vient de deploy/nettoyage/n5/n5-tables-non-lues.tsv, que `pnpm tables-lues` tire du
 * dépôt : les tables qui n'ont ni export Drizzle ni lecture SQL dans server/ (le code n'est pas dans
 * l'image, la liste si). Pour chacune, ce script donne le nombre de lignes et la dernière date
 * d'écriture quand une colonne de date existe (d'abord une colonne de mise à jour, sinon de
 * création). Il nomme aussi les tables de la base que le schéma du dépôt ne connaît pas.
 *
 * Usage (Shell de Render) :
 *   node deploy/nettoyage/n5-tables-non-lues.mjs [--liste] [--json]
 */
import { fileURLToPath } from "node:url";
import { lancer, nb, ouvrir, q } from "./commun.mjs";
import { ligneFinale, lireAnnexe } from "./n5-commun.mjs";
import { tablesDuDepot } from "./schema-sql.mjs";

const RACINE = fileURLToPath(new URL("../../", import.meta.url));

/** L'ordre de préférence d'une colonne de date : mise à jour, puis création, puis toute autre. */
const rangDeLaDate = nom => (/(updated|modifi|mis_a_jour|maj\b|last_)/i.test(nom) ? 0 : /(created|cree|ajout|import|date_creation)/i.test(nom) ? 1 : 2);

export const lireListe = () => lireAnnexe("n5-tables-non-lues.tsv");

/** `tables` remplace la liste de l'annexe (tests). */
export async function executer(conn, { tables = null } = {}) {
  const liste = tables ?? lireListe().map(l => l.table);
  const [colonnes] = await conn.query(
    `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, DATA_TYPE AS d FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION`
  );
  const [bases] = await conn.query("SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_TYPE = 'BASE TABLE'");
  const dansLaBase = new Set(bases.map(b => String(b.t)));
  const dates = new Map();
  for (const c of colonnes) {
    if (!["date", "datetime", "timestamp"].includes(String(c.d).toLowerCase())) continue;
    (dates.get(c.t) ?? dates.set(c.t, []).get(c.t)).push(String(c.c));
  }
  const sortie = { tables: [], absentes: [], inconnuesDuDepot: [], aEcrire: 0, ecrites: 0 };
  for (const t of liste) {
    if (!dansLaBase.has(t)) {
      sortie.absentes.push(t);
      continue;
    }
    const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM ${q(t)}`);
    const l = { table: t, lignes: Number(n), colonneDeDate: null, derniere: null };
    const candidates = [...(dates.get(t) ?? [])].sort((a, b) => rangDeLaDate(a) - rangDeLaDate(b));
    if (candidates.length) {
      l.colonneDeDate = candidates[0];
      const [[{ d }]] = await conn.query(`SELECT MAX(${q(candidates[0])}) AS d FROM ${q(t)}`);
      l.derniere = d ? new Date(d).toISOString().slice(0, 10) : null;
    }
    sortie.tables.push(l);
  }
  const duDepot = new Set(tablesDuDepot(RACINE).keys());
  sortie.inconnuesDuDepot = [...dansLaBase].filter(t => !duDepot.has(t)).sort();
  return sortie;
}

export function decrire(r) {
  const L = ["Lecture seule : rien n'est écrit, rien n'est retiré.", ""];
  const remplies = r.tables.filter(t => t.lignes > 0);
  L.push(`Tables sans export Drizzle ni lecture dans server/ : ${nb(r.tables.length + r.absentes.length)} ; dans la base ${nb(r.tables.length)}, dont ${nb(remplies.length)} remplies et ${nb(r.tables.length - remplies.length)} vides.`, "");
  L.push("table\tlignes\tdernière écriture\tcolonne de date");
  for (const t of [...r.tables].sort((a, b) => b.lignes - a.lignes || (a.table < b.table ? -1 : 1))) {
    L.push(`${t.table}\t${nb(t.lignes)}\t${t.derniere ?? (t.colonneDeDate ? "—" : "pas de colonne de date")}\t${t.colonneDeDate ?? ""}`);
  }
  if (r.absentes.length) L.push("", `Absentes de la base (dans le schéma du dépôt seulement) : ${r.absentes.join(", ")}`);
  L.push("", `Tables de la base que le schéma du dépôt ne connaît pas : ${r.inconnuesDuDepot.length ? r.inconnuesDuDepot.join(", ") : "aucune"}`);
  L.push("", ligneFinale(r.aEcrire, r.ecrites));
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const inconnues = argv.filter(a => !["--liste", "--json"].includes(a));
  if (inconnues.length) {
    console.error(`Options inconnues : ${inconnues.join(" ")} (ce script ne fait que lire : --liste, --json)`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn);
    console.log(argv.includes("--json") ? JSON.stringify(r, null, 2) : decrire(r));
    return 0;
  } finally {
    await conn.end();
  }
});
