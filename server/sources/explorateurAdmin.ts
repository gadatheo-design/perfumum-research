/**
 * Lot X1 : ce que l'explorateur lit des notes de Ted, pour l'administration seulement
 * (server/db/sousGraphe.ts, options.admin). Un visiteur passe par server/db/enoncesPublics.ts.
 * Lecture seule.
 */
import type { PoolConnection } from "mysql2/promise";
import type { EnonceDeLExplorateur } from "../db/enoncesPublics";
import { enoncesParFiche } from "./enoncesParFiche";

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Array<Record<string, any>>> {
  const [rows] = await conn.query(sql, params);
  return rows as Array<Record<string, any>>;
}

/** Tous les énoncés reliés à la fiche, avec le sigle de leur pont et les articles sur lesquels ils s'appuient. */
export async function enoncesDeLObjetPourLAdministration(conn: PoolConnection, type: "plante" | "molécule", id: number): Promise<EnonceDeLExplorateur[]> {
  const lus = await enoncesParFiche(conn, type === "plante" ? "plante" : "molecule", id);
  if (!lus.enonces.length) return [];
  const ids = lus.enonces.map(e => e.id);
  const textes = new Map((await lignes(conn, "SELECT id, assertion, publique FROM enonces WHERE id IN (?)", [ids])).map(r => [Number(r.id), r]));
  const ponts = await lignes(
    conn,
    `SELECT id, objet_id, statut FROM rapprochements_proposes
      WHERE objet_table = 'enonces' AND cible_type = ? AND cible_id = ? AND statut IN ('Acceptée', 'Candidate') ORDER BY id`,
    [type === "plante" ? "Taxon" : "Molécule", id]
  );
  return lus.enonces.map(e => ({
    ...e,
    assertion: String(textes.get(e.id)?.assertion ?? ""),
    publique: Number(textes.get(e.id)?.publique ?? 0) === 1,
    pontId: Number(ponts.find(p => Number(p.objet_id) === e.id && p.statut === (e.sigle === "V" ? "Acceptée" : "Candidate"))?.id ?? 0),
    articles: lus.articles.filter(a => a.enonces.some(x => x.id === e.id)).map(a => a.id),
  }));
}

const DATE: Readonly<Record<string, string>> = {
  rapprochements_proposes: "COALESCE(decide_le, cree_le)",
  enonce_entree_liens: "cree_le",
  enonce_document_liens: "cree_le",
  document_entree_liens: "cree_le",
  rarete_molecules: "cree_le",
};
const PAIRE: Readonly<Record<string, readonly [string, string]>> = {
  enonce_entree_liens: ["enonce_id", "bibliography_entry_id"],
  enonce_document_liens: ["enonce_id", "document_id"],
};

/** Parmi ces lignes, celles posées depuis la date. Une ligne se nomme par son identifiant, ou par sa paire « énoncé-article ». */
export async function datesDesLiensDesNotes(conn: PoolConnection, table: string, cles: string[], depuis: string): Promise<Set<string>> {
  const garde = new Set<string>();
  const ids = cles.filter(c => /^\d+$/.test(c)).map(Number);
  const paires = cles.filter(c => c.includes("-")).map(c => c.split("-").map(Number));
  if (ids.length) for (const r of await lignes(conn, `SELECT id FROM \`${table}\` WHERE id IN (?) AND ${DATE[table]} >= ?`, [ids, depuis])) garde.add(String(r.id));
  const p = PAIRE[table];
  if (paires.length && p) for (const r of await lignes(conn, `SELECT ${p[0]} AS a, ${p[1]} AS b FROM \`${table}\` WHERE (${p[0]}, ${p[1]}) IN (?) AND ${DATE[table]} >= ?`, [paires, depuis])) garde.add(`${r.a}-${r.b}`);
  return garde;
}
