/**
 * Lot V1 : quels concepts d'Odeuropa portent un identifiant Wikidata. L'index
 * (deploy/glossaire/odeuropa-wikidata.tsv, fait par tools/odeuropa.ts) ne garde que l'identifiant et
 * l'adresse : aucun texte d'Odeuropa. Le rapprochement est calculé (D) à la lecture, jamais enregistré.
 */
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { withMysqlConnection } from "../db/mysqlPool";
import { logger } from "../_core/logger";
import { lireAdresseOdeuropa } from "../../shared/concepts";

export const INDEX_ODEUROPA = path.join("deploy", "glossaire", "odeuropa-wikidata.tsv");

let index: Map<string, string[]> | null = null;
function lireLIndex(): Map<string, string[]> {
  if (index) return index;
  index = new Map();
  const fichier = path.resolve(process.cwd(), INDEX_ODEUROPA);
  if (!existsSync(fichier)) {
    logger.warn("index d'Odeuropa absent : aucun lien vers ses vocabulaires", { fichier: INDEX_ODEUROPA });
    return index;
  }
  for (const ligne of readFileSync(fichier, "utf8").split(/\r?\n/)) {
    const [qid, uri] = ligne.split("\t");
    if (/^Q\d+$/.test(qid) && uri) index.set(qid, [...(index.get(qid) ?? []), uri.trim()]);
  }
  return index;
}

export function conceptsOdeuropaDuQid(qid: string | null | undefined) {
  return (qid ? (lireLIndex().get(qid) ?? []) : []).flatMap(uri => {
    const a = lireAdresseOdeuropa(uri);
    return a ? [{ uri, ...a }] : [];
  });
}

/** Le QID d'une plante ; pour une matière première, celui de la plante dont elle vient. */
export async function qidDeLaFiche(type: "plante" | "matière", id: number, masquees: ReadonlySet<number>): Promise<string | null> {
  const [ligne] = await withMysqlConnection(async conn => {
    const [rows] = await conn.query(
      type === "plante" ? "SELECT id, wikidata_qid AS qid FROM plants WHERE id = ?" : "SELECT p.id, p.wikidata_qid AS qid FROM raw_materials m JOIN plants p ON p.id = m.plant_id WHERE m.id = ?",
      [id]
    );
    return rows as Array<{ id: number; qid: string | null }>;
  });
  return ligne && !masquees.has(Number(ligne.id)) ? ligne.qid || null : null;
}
