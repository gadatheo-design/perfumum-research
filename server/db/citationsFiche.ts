/**
 * Lot D2a : tout ce qui désigne une molécule ou une plante, et la seule façon de la supprimer.
 *
 * Le compte suit la carte des références du nettoyage (deploy/nettoyage/references.json), la même que
 * lit `referencesVers` (deploy/nettoyage/commun.mjs). Ce module-là ne s'importe pas ici : il lit la
 * carte à côté de son propre fichier, ce qui casse une fois le serveur empaqueté dans dist/. La carte
 * est donc importée, et empaquetée avec le serveur.
 */
import { TRPCError } from "@trpc/server";
import type { PoolConnection, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import carte from "../../deploy/nettoyage/references.json";
import { nomDeTable, type CitationsDUneFiche } from "../../shared/nomsDesTables";
import { withMysqlConnection } from "./mysqlPool";

export type TableDeFiche = "molecules" | "plants";
export const ORIGINE_SUPPRESSION = "administration-D2a";
const NOM: Record<TableDeFiche, string> = { molecules: "molécule", plants: "plante" };

interface Reference {
  genre: string;
  table: string;
  colonne?: string;
  cible?: string;
  colonneType?: string;
  colonneId?: string;
  types?: Record<string, string>;
  categorie: string;
}
const REFERENCES = carte.references as unknown as Reference[];
const q = (nom: string) => "`" + nom.replace(/`/g, "``") + "`";

/** Les identifiants d'une liste enregistrée en texte ou en JSON (même lecture que deploy/nettoyage). */
export function identifiantsDuTexte(valeur: unknown): number[] {
  let v = valeur;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return [];
    try {
      v = JSON.parse(s);
    } catch {
      v = s.split(/[\s,;]+/);
    }
  }
  if (v === null || v === undefined) return [];
  return (Array.isArray(v) ? v : [v]).flat(2).flatMap(x => {
    const brut = typeof x === "object" && x !== null ? (x.id ?? x.molecule_id ?? x.plant_id) : x;
    const n = Number(brut);
    return brut !== "" && brut !== null && Number.isInteger(n) && n > 0 ? [n] : [];
  });
}

async function colonnesPresentes(conn: PoolConnection): Promise<Map<string, Set<string>>> {
  const [lignes] = await conn.query<RowDataPacket[]>(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME IN (?)",
    [[...new Set(REFERENCES.map(r => r.table))]]
  );
  const tables = new Map<string, Set<string>>();
  for (const l of lignes) (tables.get(l.t) ?? tables.set(l.t, new Set()).get(l.t)!).add(l.c);
  return tables;
}

/** Tout ce qui désigne la fiche. Une ligne qui la désigne par deux colonnes compte une fois. */
export async function citationsDeLaFiche(conn: PoolConnection, cible: TableDeFiche, id: number): Promise<CitationsDUneFiche> {
  const structure = await colonnesPresentes(conn);
  const parTable = new Map<string, { journal: boolean; ou: string[]; params: unknown[]; textes: string[] }>();
  for (const r of REFERENCES) {
    const colonnes = structure.get(r.table);
    if (![r.colonne, r.colonneType, r.colonneId].every(c => !c || colonnes?.has(c)) || !colonnes) continue;
    const types = r.genre === "type" ? Object.entries(r.types!).filter(([, t]) => t === cible).map(([type]) => type) : [];
    if (r.genre === "type" ? !types.length : r.cible !== cible) continue;
    const t = parTable.get(r.table) ?? { journal: r.categorie === "journal", ou: [], params: [], textes: [] };
    parTable.set(r.table, t);
    if (r.genre === "texte") t.textes.push(r.colonne!);
    else if (r.genre === "type") {
      t.ou.push(`(${q(r.colonneType!)} IN (?) AND ${q(r.colonneId!)} = ?)`);
      t.params.push(types, id);
    } else {
      t.ou.push(`${q(r.colonne!)} = ?`);
      t.params.push(id);
    }
  }

  const sortie: CitationsDUneFiche = { citations: [], journaux: [], total: 0 };
  for (const [table, t] of parTable) {
    const cle = t.ou.length ? t.ou.join(" OR ") : "FALSE";
    let lignes: number;
    if (t.textes.length) {
      const [lues] = await conn.query<RowDataPacket[]>(
        `SELECT (${cle}) AS parCle, ${t.textes.map((c, i) => `${q(c)} AS v${i}`).join(", ")} FROM ${q(table)}
          WHERE ${cle} OR ${t.textes.map(c => `CAST(${q(c)} AS CHAR) LIKE ?`).join(" OR ")}`,
        [...t.params, ...t.params, ...t.textes.map(() => `%${id}%`)]
      );
      lignes = lues.filter(l => Number(l.parCle) === 1 || t.textes.some((_, i) => identifiantsDuTexte(l[`v${i}`]).includes(id))).length;
    } else {
      const [[c]] = await conn.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM ${q(table)} WHERE ${cle}`, t.params);
      lignes = Number(c.n);
    }
    if (lignes) (t.journal ? sortie.journaux : sortie.citations).push({ table, nom: nomDeTable(table), lignes });
  }
  for (const l of [sortie.citations, sortie.journaux]) l.sort((a, b) => b.lignes - a.lignes || (a.table < b.table ? -1 : 1));
  sortie.total = sortie.citations.reduce((s, c) => s + c.lignes, 0);
  return sortie;
}

export const lireCitations = (cible: TableDeFiche, id: number) => withMysqlConnection(conn => citationsDeLaFiche(conn, cible, id));

/** La phrase du refus : le compte, puis la liste. */
export function phraseDuRefus(cible: TableDeFiche, c: CitationsDUneFiche): string {
  const liste = c.citations.map(x => `${x.nom} : ${x.lignes}`).join(" ; ");
  return `Suppression refusée : ${c.total} ligne${c.total > 1 ? "s" : ""} désigne${c.total > 1 ? "nt" : ""} encore cette ${NOM[cible]} (${liste}). Une fiche citée se fusionne ou se retire par deploy/nettoyage (lot N2).`;
}

/**
 * Supprime une fiche que rien ne cite, archivée d'abord, dans une transaction. Refuse
 * (PRECONDITION_FAILED) tant qu'une ligne hors journaux la désigne : aucune option ne passe outre.
 */
export async function supprimerFiche(cible: TableDeFiche, id: number, userId: number | null): Promise<{ success: true; id: number; name: string }> {
  return withMysqlConnection(async conn => {
    await conn.beginTransaction();
    try {
      const [[fiche]] = await conn.query<RowDataPacket[]>(`SELECT name FROM ${cible} WHERE id = ? FOR UPDATE`, [id]);
      if (!fiche) throw new TRPCError({ code: "NOT_FOUND", message: `${cible === "molecules" ? "Molécule" : "Plante"} introuvable` });
      const c = await citationsDeLaFiche(conn, cible, id);
      if (c.total) throw new TRPCError({ code: "PRECONDITION_FAILED", message: phraseDuRefus(cible, c) });
      const [colonnes] = await conn.query<RowDataPacket[]>(
        "SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? ORDER BY ORDINAL_POSITION",
        [cible]
      );
      // JSON_OBJECT, comme deploy/nettoyage : `restituer` remet la ligne telle quelle.
      const [archive] = await conn.query<ResultSetHeader>(
        `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
         SELECT ?, id, NULL, JSON_OBJECT(${colonnes.map(l => `'${String(l.c).replace(/'/g, "''")}', ${q(String(l.c))}`).join(", ")}), ?, ? FROM ${cible} WHERE id = ?`,
        [cible, `D2a : supprimée depuis l'administration${userId ? ` (compte ${userId})` : ""}, aucune ligne ne la citait`, ORIGINE_SUPPRESSION, id]
      );
      const [retrait] = await conn.query<ResultSetHeader>(`DELETE FROM ${cible} WHERE id = ?`, [id]);
      if (archive.affectedRows !== 1 || retrait.affectedRows !== 1) throw new Error(`${cible} ${id} : archive ou retrait incomplet ; rien n'est supprimé.`);
      await conn.commit();
      return { success: true as const, id, name: String(fiche.name) };
    } catch (e) {
      await conn.rollback();
      throw e;
    }
  });
}
