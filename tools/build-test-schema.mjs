#!/usr/bin/env node
/**
 * Reconstruit un schéma MySQL 8 (CREATE TABLE) à partir de l'inventaire
 * information_schema relevé en lecture seule sur la base réelle le 23.10.2026
 * (recovery-proof/2026-10-23-v0.1/database/information-schema/).
 *
 * Sert de schéma de la base de test tant que l'export
 * deploy/schema/schema-2026-11-14.sql n'est pas versionné : dès que ce
 * fichier existe, deploy/test-db/load.mjs le charge à la place.
 *
 * Fidèle : tables, colonnes, ordre, types (enum compris), NULL/NOT NULL,
 * valeurs par défaut, AUTO_INCREMENT, clés primaires, contraintes d'unicité,
 * interclassement des tables.
 * Écart : préfixe sur les clés uniques de plus de 3 072 octets (limite InnoDB).
 * Absent : clés étrangères (139, écartées pour pouvoir semer quelques lignes
 * par table sans ordre imposé), index secondaires non uniques (l'inventaire
 * n'en donne pas la composition), les 3 vues (non relevées).
 *
 * Usage : node tools/build-test-schema.mjs
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const src = path.join(root, "recovery-proof/2026-10-23-v0.1/database/information-schema");
const matrixPath = path.join(
  root,
  "recovery-preparation/2026-10-23-phase-1b/inventory/table-recovery-matrix.json"
);
const out = path.join(root, "deploy/schema/schema-2026-10-23-inventaire.sql");

/** Lecteur CSV minimal (guillemets doublés, virgules et retours dans les champs). */
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else quoted = false;
      } else field += c;
    } else if (c === '"') quoted = true;
    else if (c === ",") {
      row.push(field);
      field = "";
    } else if (c === "\n") {
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else if (c !== "\r") field += c;
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  const [header, ...body] = rows;
  return body
    .filter(r => r.length === header.length)
    .map(r => Object.fromEntries(header.map((h, i) => [h, r[i]])));
}

const columns = parseCsv(readFileSync(path.join(src, "columns.csv"), "utf8"));
const constraints = parseCsv(readFileSync(path.join(src, "constraints.csv"), "utf8"));
const collations = new Map(
  JSON.parse(readFileSync(matrixPath, "utf8")).map(t => [t.table_reelle, t.collation])
);

const q = name => "`" + name.replaceAll("`", "``") + "`";
const lit = value => "'" + value.replaceAll("\\", "\\\\").replaceAll("'", "''") + "'";

const NUMERIC = new Set(["int", "bigint", "tinyint", "decimal", "float", "double", "smallint"]);
const NO_LITERAL_DEFAULT = new Set(["text", "json", "blob", "longtext", "mediumtext"]);

function columnDdl(c) {
  let ddl = `  ${q(c.column_name)} ${c.column_type}`;
  ddl += c.is_nullable === "NO" ? " NOT NULL" : " NULL";
  const def = c.column_default;
  if (def !== "") {
    if (/^CURRENT_TIMESTAMP/i.test(def)) ddl += ` DEFAULT ${def}`;
    else if (NO_LITERAL_DEFAULT.has(c.data_type)) ddl += ` DEFAULT (${lit(def)})`;
    else if (NUMERIC.has(c.data_type) && /^-?\d+(\.\d+)?$/.test(def)) ddl += ` DEFAULT ${def}`;
    else ddl += ` DEFAULT ${lit(def)}`;
  }
  if (/auto_increment/i.test(c.extra)) ddl += " AUTO_INCREMENT";
  if (/on update CURRENT_TIMESTAMP/i.test(c.extra)) ddl += " ON UPDATE CURRENT_TIMESTAMP";
  return ddl;
}

const byTable = new Map();
for (const c of columns) {
  if (!byTable.has(c.table_name)) byTable.set(c.table_name, []);
  byTable.get(c.table_name).push(c);
}

const keys = new Map(); // table -> Map(constraint -> {type, cols})
for (const k of constraints) {
  if (k.constraint_type === "FOREIGN KEY") continue;
  if (!keys.has(k.table_name)) keys.set(k.table_name, new Map());
  const t = keys.get(k.table_name);
  if (!t.has(k.constraint_name)) t.set(k.constraint_name, { type: k.constraint_type, cols: [] });
  t.get(k.constraint_name).cols.push(k.column_name);
}

const parts = [
  "-- Schéma de la base de test PERFUMUM, reconstruit par tools/build-test-schema.mjs",
  "-- à partir de l'inventaire information_schema du 23.10.2026 (base réelle, lecture seule).",
  "-- Ne pas modifier à la main. Limites : voir l'en-tête du générateur.",
  "SET NAMES utf8mb4;",
  "SET FOREIGN_KEY_CHECKS=0;",
  "",
];

for (const table of [...byTable.keys()].sort()) {
  const cols = byTable.get(table).sort((a, b) => Number(a.ordinal_position) - Number(b.ordinal_position));
  const lines = cols.map(columnDdl);
  for (const [name, key] of keys.get(table) ?? []) {
    const list = key.cols.map(q).join(", ");
    // InnoDB limite une clé à 3 072 octets (768 caractères utf8mb4), et TEXT
    // ne s'indexe pas sans longueur : préfixe sur les colonnes longues.
    const budget = Math.floor(768 / key.cols.length);
    const prefixOf = name => {
      const col = cols.find(c => c.column_name === name);
      if (NO_LITERAL_DEFAULT.has(col.data_type)) return Math.min(191, budget);
      const m = /^varchar\((\d+)\)/.exec(col.column_type);
      return m && Number(m[1]) > budget ? budget : null;
    };
    const listWithPrefix = key.cols
      .map(c => (prefixOf(c) ? `${q(c)}(${prefixOf(c)})` : q(c)))
      .join(", ");
    if (key.type === "PRIMARY KEY") lines.push(`  PRIMARY KEY (${list})`);
    else lines.push(`  UNIQUE KEY ${q(name)} (${listWithPrefix})`);
  }
  const collation = collations.get(table) ?? "utf8mb4_bin";
  parts.push(
    `CREATE TABLE ${q(table)} (\n${lines.join(",\n")}\n) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=${collation};`,
    ""
  );
}
parts.push("SET FOREIGN_KEY_CHECKS=1;", "");

mkdirSync(path.dirname(out), { recursive: true });
writeFileSync(out, parts.join("\n"));
console.log(`${byTable.size} tables écrites dans ${path.relative(root, out)}`);
