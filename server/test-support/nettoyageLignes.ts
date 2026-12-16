/**
 * Lots N1 et N2 : écrire des lignes inventées dans la base de test en copiant
 * une ligne existante de la table (toutes les colonnes obligatoires sont donc
 * remplies), avec les valeurs données ; les colonnes uniques non données
 * reçoivent un jeton. Aucune donnée réelle : la ligne copiée vient de la base
 * de test synthétique.
 */
import type { PoolConnection } from "mysql2/promise";

export type Ligne = Record<string, unknown>;

export async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [r] = await conn.query(sql, params);
  return r as Ligne[];
}

export async function cloner(conn: PoolConnection, table: string, valeurs: Ligne, base = 9_800_000): Promise<void> {
  await conn.query("DROP TEMPORARY TABLE IF EXISTS nettoyage_tmp");
  await conn.query(`CREATE TEMPORARY TABLE nettoyage_tmp AS SELECT * FROM \`${table}\` LIMIT 1`);
  const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM nettoyage_tmp")) as unknown as [[{ n: number }]];
  if (!Number(n)) throw new Error(`table ${table} vide : rien à copier`);
  const uniques = await lignes(
    conn,
    `SELECT DISTINCT s.COLUMN_NAME AS c, c.DATA_TYPE AS d FROM information_schema.STATISTICS s
       JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA = s.TABLE_SCHEMA AND c.TABLE_NAME = s.TABLE_NAME AND c.COLUMN_NAME = s.COLUMN_NAME
      WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = ? AND s.NON_UNIQUE = 0`,
    [table]
  );
  const jeton = `t-${Math.random().toString(36).slice(2, 10)}`;
  const tout: Ligne = {};
  for (const u of uniques) {
    if (String(u.c) in valeurs) continue;
    tout[String(u.c)] = /char|text/.test(String(u.d)) ? `${jeton}-${u.c}` : /int/.test(String(u.d)) ? base + Math.floor(Math.random() * 90_000) : null;
  }
  Object.assign(tout, valeurs);
  for (const [c, v] of Object.entries(tout)) await conn.query(`UPDATE nettoyage_tmp SET \`${c}\` = ?`, [v]);
  await conn.query(`INSERT INTO \`${table}\` SELECT * FROM nettoyage_tmp`);
  await conn.query("DROP TEMPORARY TABLE nettoyage_tmp");
}
