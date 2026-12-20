/**
 * Lot N4 : une migration écrite pour TiDB, jouée sur la base de test.
 *
 * TiDB connaît « ALTER TABLE … ADD COLUMN IF NOT EXISTS » et « ADD INDEX IF NOT EXISTS », qui
 * rendent une migration rejouable (deploy/schema/migrations/2026-12-20-lot-n4-relations.sql) ;
 * MySQL 8, celui de la base de test et de l'intégration continue, ne les connaît pas. Sur MySQL, le
 * chargeur retire ces deux « IF NOT EXISTS » (et eux seuls) avant de jouer le fichier : la base
 * de test naît vide de ces colonnes, la migration n'y passe qu'une fois. Sur TiDB, rien ne change.
 */
const ALTER_IF_NOT_EXISTS = /(\bADD\s+(?:COLUMN|INDEX|KEY))\s+IF\s+NOT\s+EXISTS\b/gi;

/** Le texte d'une migration tel qu'il se joue sur ce serveur (`version` : SELECT VERSION()). */
export function migrationPourLeServeur(sql, version) {
  if (/tidb/i.test(String(version ?? ""))) return sql;
  return sql.replace(ALTER_IF_NOT_EXISTS, "$1");
}
