/**
 * Lots N3d (C6) et C10 : les fiches de plantes masquées (table plantes_masquees, migration
 * 2026-12-19-lot-n3d-categories.sql). Une fiche masquée reste dans la base ; les lectures
 * publiques l'excluent (server/db/plantesMasquees.ts), l'administration la voit.
 *
 * Masquer n'écrit qu'une ligne de plantes_masquees (raison, origine) et ne change pas la fiche ;
 * démasquer archive cette ligne (archive_valeurs) avant de la retirer. Chaque script ne démasque que
 * les lignes qu'il a posées (la raison commence par sa marque : « C6 », « C10 », « C2 »…).
 */
import { q } from "./commun.mjs";

export const TABLE_MASQUES = "plantes_masquees";

/** La table existe-t-elle (migration jouée) ? */
export async function tableDesMasques(conn) {
  const [[r]] = await conn.query(
    "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
    [TABLE_MASQUES]
  );
  return Number(r.n) > 0;
}

/** Les fiches masquées : Map id → { raison, origine, masquee_le }. */
export async function lireMasques(conn) {
  const [r] = await conn.query(`SELECT plant_id, raison, origine, masquee_le FROM ${q(TABLE_MASQUES)}`);
  return new Map(r.map(x => [Number(x.plant_id), { raison: x.raison, origine: x.origine, masquee_le: x.masquee_le }]));
}

/** Masque une fiche (rien si elle l'est déjà) ; rend true si une ligne est écrite. */
export async function masquer(conn, id, raison, origine) {
  const [r] = await conn.query(`INSERT IGNORE INTO ${q(TABLE_MASQUES)} (plant_id, raison, origine) VALUES (?, ?, ?)`, [id, raison, origine]);
  return r.affectedRows === 1;
}

/** Démasque une fiche : la ligne de plantes_masquees est archivée, puis retirée. */
export async function demasquer(conn, id, raison, origine) {
  const [a] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
     SELECT ?, plant_id, NULL, JSON_OBJECT('plant_id', plant_id, 'raison', raison, 'origine', origine, 'masquee_le', masquee_le), ?, ?
       FROM ${q(TABLE_MASQUES)} WHERE plant_id = ?`,
    [TABLE_MASQUES, String(raison).slice(0, 255), origine, id]
  );
  if (a.affectedRows !== 1) throw new Error(`plantes_masquees ${id} : ${a.affectedRows} lignes archivées pour une ; arrêt.`);
  const [d] = await conn.query(`DELETE FROM ${q(TABLE_MASQUES)} WHERE plant_id = ?`, [id]);
  if (d.affectedRows !== 1) throw new Error(`plantes_masquees ${id} : ${d.affectedRows} lignes retirées pour une ; arrêt.`);
}
