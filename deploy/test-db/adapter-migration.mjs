/**
 * Lot N4 : une migration écrite pour TiDB, jouée sur la base de test.
 *
 * TiDB connaît « ALTER TABLE … ADD COLUMN IF NOT EXISTS » et « ADD INDEX IF NOT EXISTS », qui
 * rendent une migration rejouable (deploy/schema/migrations/2026-12-20-lot-n4-relations.sql) ;
 * MySQL 8, celui de la base de test et de l'intégration continue, ne les connaît pas. Sur MySQL, le
 * chargeur retire ces deux « IF NOT EXISTS » (et eux seuls) avant de jouer le fichier : la base
 * de test naît vide de ces colonnes, la migration n'y passe qu'une fois. Sur TiDB, rien ne change.
 *
 * Lot I1 : TiDB 8.5.0 rejoue « ADD INDEX IF NOT EXISTS » en laissant un second index, sans nom. Une
 * migration y retire donc son index (« DROP INDEX IF EXISTS », seul dans son ALTER) avant de
 * l'ajouter ; MySQL 8 ne connaît pas cette écriture, et n'a rien à retirer : l'instruction est ôtée.
 */
const ALTER_IF_NOT_EXISTS = /(\bADD\s+(?:COLUMN|INDEX|KEY))\s+IF\s+NOT\s+EXISTS\b/gi;

const ALTER_DROP_INDEX_IF_EXISTS = /^[ \t]*ALTER\s+TABLE\s+\S+\s+DROP\s+INDEX\s+IF\s+EXISTS\s+[^\s,;]+[ \t]*(?:;[ \t]*\n?|$)/gim;

/** Le texte d'une migration tel qu'il se joue sur ce serveur (`version` : SELECT VERSION()). */
export function migrationPourLeServeur(sql, version) {
  if (/tidb/i.test(String(version ?? ""))) return sql;
  return sql.replace(ALTER_IF_NOT_EXISTS, "$1").replace(ALTER_DROP_INDEX_IF_EXISTS, "");
}
