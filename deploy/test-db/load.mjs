#!/usr/bin/env node
/**
 * Prépare la base de test : schéma réel + quelques lignes synthétiques.
 *
 *   DATABASE_URL=mysql://user:pass@127.0.0.1:3306/perfumum_test node deploy/test-db/load.mjs
 *
 * 1. VIDE la base désignée (tables et vues), puis charge le schéma réel :
 *    deploy/schema/schema-2026-11-14.sql (structure de la base au 14.11.2026 :
 *    293 tables, 3 vues, clés étrangères et index ; fabriqué par
 *    deploy/schema/fabriquer-schema.py). TEST_DB_SCHEMA impose un autre fichier.
 * 2. Sème TEST_DB_ROWS lignes (3 par défaut) dans chaque table, à partir des
 *    types lus dans information_schema : aucune donnée réelle.
 * 3. Ajoute quelques cas particuliers (doublon, identifiant absent).
 * 4. Joue les migrations de deploy/schema/migrations/ (ordre des noms, sans
 *    les fichiers « -retour.sql ») : les tables qu'elles créent restent
 *    vides, comme sur la vraie base au moment où la migration y est jouée.
 *
 * Garde-fou : le nom de la base doit se terminer par « _test ». Ce script
 * efface tout ; il ne doit jamais pouvoir viser une base réelle.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..", "..");
const url = process.env.DATABASE_URL;
if (!url) {
  console.error("DATABASE_URL manquant.");
  process.exit(2);
}
const dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
if (!/_test$/.test(dbName)) {
  console.error(`Refus : la base « ${dbName} » ne se termine pas par « _test ».`);
  process.exit(2);
}

const candidates = [
  process.env.TEST_DB_SCHEMA,
  "deploy/schema/schema-2026-11-14.sql",
].filter(Boolean);
const schemaFile = candidates.map(f => path.resolve(root, f)).find(existsSync);
if (!schemaFile) {
  console.error(`Aucun schéma trouvé (${candidates.join(", ")}).`);
  process.exit(2);
}
const ROWS = Math.max(1, Number(process.env.TEST_DB_ROWS) || 3);

const conn = await mysql.createConnection({ uri: url, multipleStatements: true });
const q = name => "`" + name.replaceAll("`", "``") + "`";

// ── 1. Schéma ────────────────────────────────────────────────────────────────
await conn.query("SET FOREIGN_KEY_CHECKS=0");
const [views] = await conn.query(
  "SELECT table_name AS name FROM information_schema.views WHERE table_schema = ?",
  [dbName]
);
for (const v of views) await conn.query(`DROP VIEW IF EXISTS ${q(v.name)}`);
const [old] = await conn.query(
  "SELECT table_name AS name FROM information_schema.tables WHERE table_schema = ? AND table_type = 'BASE TABLE'",
  [dbName]
);
for (const t of old) await conn.query(`DROP TABLE IF EXISTS ${q(t.name)}`);
await conn.query("SET FOREIGN_KEY_CHECKS=0;\n" + readFileSync(schemaFile, "utf8"));
// Le fichier de schéma peut rétablir le contrôle des clés étrangères en fin
// de chargement : on le coupe de nouveau, les lignes synthétiques étant
// semées table par table, sans ordre de dépendance.
await conn.query("SET FOREIGN_KEY_CHECKS=0");

// ── 2. Lignes synthétiques ───────────────────────────────────────────────────
const [cols] = await conn.query(
  `SELECT table_name AS t, column_name AS c, data_type AS type, column_type AS full,
          character_maximum_length AS len, numeric_precision AS prec, numeric_scale AS scale,
          extra, generation_expression AS gen
     FROM information_schema.columns
    WHERE table_schema = ?
      AND table_name IN (SELECT table_name FROM information_schema.tables
                          WHERE table_schema = ? AND table_type = 'BASE TABLE')
    ORDER BY table_name, ordinal_position`,
  [dbName, dbName]
);

/** Valeurs plausibles pour les colonnes dont le code interprète le contenu. */
function byName(col, n) {
  const c = col.c.toLowerCase();
  if (/(^|_)smiles$/.test(c)) return ["CCO", "CC(C)=CCCC(C)=CC=O", "CC1=CCC(CC1)C(C)=C"][(n - 1) % 3];
  if (/qid$/.test(c)) return `Q${1000 + n}`;
  if (/^cas(_number)?$/.test(c)) return `${100 + n}-0${n}-${n}`;
  if (/inchi_?key$/.test(c)) return `AAAAAAAAAAAAAA-BBBBBBBBBB-${String.fromCharCode(64 + n)}`;
  if (/email/.test(c)) return `personne${n}@exemple.test`;
  if (/(url|link|href)$/.test(c)) return `https://exemple.test/${col.t}/${n}`;
  if (/^doi$/.test(c)) return `10.0000/exemple.${n}`;
  if (/latin_name|scientific_name/.test(c)) return `Exemplum fictum${n}`;
  if (/^(iso_)?country_code$/.test(c)) return ["FR", "CO", "BF"][(n - 1) % 3];
  if (/color|couleur/.test(c) && col.len && col.len <= 9) return "#6366f1";
  return null;
}

function value(col, n) {
  const named = ["varchar", "char", "text", "mediumtext", "longtext"].includes(col.type)
    ? byName(col, n)
    : null;
  switch (col.type) {
    case "int":
    case "bigint":
    case "smallint":
    case "mediumint":
      return n;
    case "tinyint":
      return n % 2;
    case "decimal":
    case "float":
    case "double": {
      // Reste dans la précision déclarée (ex. decimal(3,2) : 9,99 au plus).
      const max = col.prec != null ? 10 ** (col.prec - (col.scale ?? 0)) - 1 : 1000;
      return Math.min(n, max);
    }
    case "timestamp":
    case "datetime":
      return `2026-01-0${n} 12:00:00`;
    case "date":
      return `2026-01-0${n}`;
    case "year":
      return 2020 + n;
    case "time":
      return "12:00:00";
    case "json":
      return "[]";
    case "enum":
    case "set": {
      const options = [...col.full.matchAll(/'((?:[^']|'')*)'/g)].map(m => m[1].replaceAll("''", "'"));
      return options[(n - 1) % options.length];
    }
    case "varchar":
    case "char":
    case "text":
    case "mediumtext":
    case "longtext":
    case "tinytext": {
      const text = named ?? `${col.c}-${n}`;
      if (!col.len || text.length <= col.len) return text;
      return String(n).slice(0, col.len);
    }
    case "blob":
    case "longblob":
    case "mediumblob":
    case "varbinary":
    case "binary":
      return Buffer.from([n]);
    default:
      return null;
  }
}

const tables = new Map();
for (const col of cols) {
  if (col.gen) continue; // colonne calculée
  if (!tables.has(col.t)) tables.set(col.t, []);
  tables.get(col.t).push(col);
}

let seeded = 0;
const failures = [];
for (const [table, columns] of tables) {
  if (table === "__drizzle_migrations") continue;
  const names = columns.map(c => q(c.c)).join(", ");
  const marks = columns.map(() => "?").join(", ");
  for (let n = 1; n <= ROWS; n++) {
    try {
      await conn.query(
        `INSERT INTO ${q(table)} (${names}) VALUES (${marks})`,
        columns.map(c => value(c, n))
      );
      seeded++;
    } catch (error) {
      failures.push(`${table} (ligne ${n}) : ${error.message}`);
    }
  }
}

// ── 3. Cas particuliers ──────────────────────────────────────────────────────
// Situations normales dans la base réelle que le semis uniforme ne produit
// pas, et qui ont déjà fait planter des procédures. Chaque cas recopie une
// ligne semée (`from`) en changeant quelques colonnes.
const SPECIAL_CASES = [
  // Deux molécules de même nom (moleculeManager.getDuplicateGroups), dont une
  // sans QID Wikidata, ni numéro CAS, ni SMILES.
  { table: "molecules", from: 1, set: { id: ROWS + 1, wikidata_qid: null, smiles: null, cas_number: null } },
];
for (const special of SPECIAL_CASES) {
  const columns = tables.get(special.table);
  if (!columns) continue;
  const known = columns;
  try {
    await conn.query(
      `INSERT INTO ${q(special.table)} (${known.map(c => q(c.c)).join(", ")}) VALUES (${known.map(() => "?").join(", ")})`,
      known.map(c => (c.c in special.set ? special.set[c.c] : value(c, special.from)))
    );
    seeded++;
  } catch (error) {
    failures.push(`${special.table} (cas particulier) : ${error.message}`);
  }
}

await conn.query("SET FOREIGN_KEY_CHECKS=1");

// ── 4. Migrations ────────────────────────────────────────────────────────────
// Après le semis : une table créée par une migration naît vide.
const migrationsDir = path.resolve(root, "deploy/schema/migrations");
const migrations = existsSync(migrationsDir)
  ? readdirSync(migrationsDir).filter(f => f.endsWith(".sql") && !f.endsWith("-retour.sql")).sort()
  : [];
for (const file of migrations) {
  await conn.query(readFileSync(path.join(migrationsDir, file), "utf8"));
}
await conn.end();

console.log(
  `Schéma : ${path.relative(root, schemaFile)} — ${tables.size} tables, ${seeded} lignes semées dans « ${dbName} ».`
);
if (migrations.length) console.log(`Migrations jouées : ${migrations.join(", ")}.`);
if (failures.length) {
  console.error(`${failures.length} insertion(s) refusée(s) :\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
