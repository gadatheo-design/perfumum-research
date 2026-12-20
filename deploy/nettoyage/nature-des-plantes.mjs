/**
 * Lot N4b, 2.2 : la nature d'une plante (plants.nature), tirée des rattachements et des clés E.
 *
 * - « matière » : la plante est rattachée comme matiere_de (plante_rattachements) ;
 * - « variété » : elle est rattachée comme variete_de ;
 * - « espèce » : elle porte une clé E (nettoyage_cles), ou elle est la cible d'un rattachement sans
 *   être elle-même rattachée (une cible qui est une variété reste une variété) ;
 * - sinon NULL : « non précisée ».
 *
 * Une seule règle, lue par n4-provenance.mjs (toute la base), par n2-rattachements.mjs et le moteur
 * (fusionner.mjs : fusion, suppression, report, déplacement), qui tiennent la nature à jour, et par
 * controle-integrite.mjs, qui vérifie l'accord. Chaque nature changée est archivée d'abord
 * (archive_valeurs, la colonne et l'id). Sans la colonne (migration du lot N4 pas jouée) : rien.
 */
import { lireStructure } from "./commun.mjs";

export const NATURES = ["espèce", "variété", "matière"];
/** La forme d'une clé E (CLE_E de n2-commun.mjs, que ce module n'importe pas : fusionner.mjs le lit). */
export const CLE_E_SQL = "^E[0-9]{2,3}$";

/** L'expression SQL de la nature attendue de la plante `alias`, selon les tables présentes. */
export function natureAttendueSql(structure, alias = "p") {
  const r = structure.has("plante_rattachements");
  const k = structure.has("nettoyage_cles");
  const rattachee = type => (r ? `EXISTS (SELECT 1 FROM plante_rattachements r WHERE r.plant_id = ${alias}.id AND r.type = '${type}')` : "FALSE");
  const espece = [
    k ? `EXISTS (SELECT 1 FROM nettoyage_cles k WHERE k.table_nom = 'plants' AND k.ligne_id = ${alias}.id AND k.cle REGEXP '${CLE_E_SQL}')` : null,
    r ? `EXISTS (SELECT 1 FROM plante_rattachements r WHERE r.espece_id = ${alias}.id)` : null,
  ].filter(Boolean);
  return `CASE
    WHEN ${rattachee("matiere_de")} THEN 'matière'
    WHEN ${rattachee("variete_de")} THEN 'variété'
    WHEN ${espece.length ? espece.join(" OR ") : "FALSE"} THEN 'espèce'
    ELSE NULL END`;
}

/**
 * Les plantes dont plants.nature n'est pas la nature attendue (toutes, ou celles de `ids`).
 * Rend null sans la colonne.
 */
export async function ecartsDeNature(conn, ids = null) {
  const structure = await lireStructure(conn);
  if (!structure.get("plants")?.includes("nature")) return null;
  if (ids !== null) {
    ids = [...new Set(ids.map(Number).filter(Number.isSafeInteger))];
    if (!ids.length) return [];
  }
  const attendue = natureAttendueSql(structure, "p");
  const [rows] = await conn.query(
    `SELECT p.id, p.name, p.nature, ${attendue} AS attendue
       FROM plants p
      WHERE NOT (CAST(p.nature AS CHAR) <=> (${attendue}))${ids !== null ? " AND p.id IN (?)" : ""}
      ORDER BY p.id`,
    ids !== null ? [ids] : []
  );
  return rows.map(r => ({ id: Number(r.id), name: r.name, nature: r.nature ?? null, attendue: r.attendue ?? null }));
}

/** Les comptes par nature (toutes les plantes). */
export async function comptesDeNature(conn) {
  const structure = await lireStructure(conn);
  if (!structure.get("plants")?.includes("nature")) return null;
  const [rows] = await conn.query(`SELECT CAST(nature AS CHAR) AS nature, COUNT(*) AS n FROM plants GROUP BY CAST(nature AS CHAR)`);
  return Object.fromEntries(rows.map(r => [r.nature ?? "non précisée", Number(r.n)]));
}

/**
 * Écrit la nature attendue des plantes `ids` (toutes si null) qui ne la portent pas, l'ancienne
 * valeur archivée d'abord. Dans la transaction de l'appelant. Rend les écarts écrits (null sans la
 * colonne).
 */
export async function tenirNatureAJour(conn, ids, { raison, origine }) {
  const ecarts = await ecartsDeNature(conn, ids);
  if (ecarts === null) return null;
  for (const e of ecarts) {
    await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
       SELECT 'plants', id, NULL, JSON_OBJECT('id', id, 'nature', CAST(nature AS CHAR)), ?, ? FROM plants WHERE id = ?`,
      [`${raison} : nature ${e.nature ?? "non précisée"} → ${e.attendue ?? "non précisée"}`.slice(0, 255), origine, e.id]
    );
    const [r] = await conn.query(`UPDATE plants SET nature = ? WHERE id = ? AND CAST(nature AS CHAR) <=> ?`, [e.attendue, e.id, e.nature]);
    if (r.affectedRows !== 1) throw new Error(`plants ${e.id} : la nature a changé pendant le script ; arrêt.`);
  }
  return ecarts;
}

/** Les plantes dont la nature peut changer quand la fiche `id` change : elle, son espèce, ce qui lui est rattaché. */
export async function plantesVoisines(conn, id) {
  const structure = await lireStructure(conn);
  if (!structure.has("plante_rattachements")) return [Number(id)];
  const [rows] = await conn.query(
    `SELECT espece_id AS v FROM plante_rattachements WHERE plant_id = ? UNION SELECT plant_id FROM plante_rattachements WHERE espece_id = ?`,
    [id, id]
  );
  return [Number(id), ...rows.map(r => Number(r.v))];
}

