/**
 * Ordre alphabétique naturel dans un `ORDER BY`, et recherche sans casse ni
 * accents dans un `LIKE` (lot P). Voir shared/ordreNaturel.ts.
 *
 * Les colonnes de la base sont en utf8mb4_bin : l'ordre et la comparaison y
 * suivent les codes de caractères. La collation est donc demandée dans la
 * requête, sans toucher au schéma. utf8mb4_unicode_ci est acceptée par
 * MySQL 8 et par TiDB 8.5 (essai du lot P, docs/RAPPORT-LOT-P.md) ; sur TiDB
 * elle demande le « nouveau cadre de collations », actif par défaut
 * (deploy/verifier-tidb.mjs le vérifie sur la base déployée).
 *
 * La collation s'écrit deux fois, sur la colonne et sur la clé entière.
 * TiDB 8.5.0 l'oublie quand elle n'est écrite qu'à la fin, que la colonne
 * triée figure dans la sélection et que la requête porte un LIMIT : la liste
 * sort alors dans l'ordre des codes de caractères, sans erreur. MySQL 8 trie
 * bien dans les deux écritures (server/ordre-naturel-base.test.ts).
 */
import { sql, type SQL } from "drizzle-orm";
import type { AnyColumn } from "drizzle-orm";
import { LETTRES_GRECQUES } from "../../shared/ordreNaturel";

/** Collation insensible à la casse et aux accents, commune à MySQL 8 et à TiDB. */
export const COLLATION_NATURELLE = "utf8mb4_unicode_ci";

/**
 * Texte SQL de la clé de tri naturelle d'une expression : lettres grecques
 * remplacées par leur nom, puis collation insensible à la casse et aux accents.
 * `expression` est un nom de colonne écrit dans le code, jamais une saisie.
 */
export function cleNaturelleSql(expression: string): string {
  let key = `${expression} COLLATE ${COLLATION_NATURELLE}`;
  for (const [letter, name] of LETTRES_GRECQUES) key = `REPLACE(${key}, '${letter}', '${name}')`;
  return `${key} COLLATE ${COLLATION_NATURELLE}`;
}

/** `ORDER BY` naturel sur une colonne Drizzle. */
export function ordreNaturel(column: AnyColumn | SQL): SQL {
  let key: SQL = sql`${column} COLLATE ${sql.raw(COLLATION_NATURELLE)}`;
  for (const [letter, name] of LETTRES_GRECQUES) key = sql`REPLACE(${key}, ${sql.raw(`'${letter}'`)}, ${sql.raw(`'${name}'`)})`;
  return sql`${key} COLLATE ${sql.raw(COLLATION_NATURELLE)}`;
}

/** Motif `LIKE` « contient », jokers de la saisie neutralisés. */
export function motifContient(text: string): string {
  return `%${text.replace(/[\\%_]/g, character => `\\${character}`)}%`;
}

/** Motif `LIKE` « commence par ». */
export function motifCommencePar(text: string): string {
  return `${text.replace(/[\\%_]/g, character => `\\${character}`)}%`;
}
