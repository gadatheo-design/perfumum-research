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
 * Base à l'échelle (lot P) : TEST_DB_ECHELLE=reelle sème le nombre de lignes
 * de deploy/test-db/echelle-reelle.json (7 473 molécules, 3 782 plantes,
 * 492 recettes…), toujours synthétiques, pour mesurer le poids des réponses
 * (pnpm mesure:reponses). Les identifiants de liaison y visent une ligne qui
 * existe. Les textes libres d'une ligne sont allongés jusqu'à la taille
 * moyenne d'une ligne réelle, quand le profil la donne (`octetsParLigne`,
 * deploy/test-db/taille-des-lignes.mjs). Sans cette variable, rien ne
 * change : trois lignes par table.
 *
 * À l'échelle, une table née d'une migration et absente du relevé reçoit un
 * volume projeté : litterature_liens, 30 liens par plante (lot L3,
 * deploy/test-db/projection-litterature.mjs).
 *
 * Couples LOTUS projetés (lot L3, 14.12) : avec TEST_DB_ECHELLE=reelle,
 * TEST_DB_COUPLES_FACTEUR=K porte plant_molecules à K fois le relevé, en
 * ajoutant des couples étiquetés « LOTUS (Wikidata) », comme ceux que crée
 * « Appliquer » de la méthode A (deploy/test-db/projection-couples.mjs).
 * Le profil relevé n'est pas touché. Sans la variable, rien ne change.
 *
 * Garde-fou : le nom de la base doit se terminer par « _test ». Ce script
 * efface tout ; il ne doit jamais pouvoir viser une base réelle.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { allongerLigne } from "./taille-des-lignes.mjs";
import { semerLitterature } from "./projection-litterature.mjs";
import { facteurDesCouples, semerCouples } from "./projection-couples.mjs";
import { migrationPourLeServeur } from "./adapter-migration.mjs";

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

// Base à l'échelle : nombre de lignes par table, lu dans un profil.
const SCALE_NAME = process.env.TEST_DB_ECHELLE;
let scale = null;
if (SCALE_NAME) {
  const scaleFile = path.resolve(import.meta.dirname, `echelle-${SCALE_NAME}.json`);
  if (!/^[a-z0-9-]+$/.test(SCALE_NAME) || !existsSync(scaleFile)) {
    console.error(`TEST_DB_ECHELLE=${SCALE_NAME} : profil deploy/test-db/echelle-${SCALE_NAME}.json introuvable.`);
    process.exit(2);
  }
  scale = JSON.parse(readFileSync(scaleFile, "utf8"));
}
/** Nombre de lignes semées dans une table. */
const rowsOf = table => (scale ? (scale.tables[table] ?? scale.autres) : ROWS);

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
  if (/inchi_?key$/.test(c)) return `AAAAAAAAAAAAAA-BBBBBBBBBB-${String.fromCharCode(65 + ((n - 1) % 26))}`;
  if (/email/.test(c)) return `personne${n}@exemple.test`;
  if (/(url|link|href)$/.test(c)) return `https://exemple.test/${col.t}/${n}`;
  if (/^doi$/.test(c)) return `10.0000/exemple.${n}`;
  if (/latin_name|scientific_name/.test(c)) return `Exemplum fictum${n}`;
  if (/^(iso_)?country_code$/.test(c)) return ["FR", "CO", "BF"][(n - 1) % 3];
  if (/color|couleur/.test(c) && col.len && col.len <= 9) return "#6366f1";
  // La page Molécules lit un nombre dans ce texte et ne garde que 0,0001 à 0,1 par défaut.
  if (c === "concentration") return `0.0${((n - 1) % 9) + 1}%`;
  return null;
}

/** Jour du mois, valable quel que soit le rang de la ligne. */
const day = n => String(((n - 1) % 28) + 1).padStart(2, "0");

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
      return `2026-01-${day(n)} 12:00:00`;
    case "date":
      return `2026-01-${day(n)}`;
    case "year":
      return 2020 + (n % 100);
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

// Base à l'échelle : un identifiant de liaison vise une ligne qui existe.
// La table visée vient de la clé étrangère, sinon du nom de la colonne.
const targets = new Map();
if (scale) {
  const [fks] = await conn.query(
    `SELECT table_name AS t, column_name AS c, referenced_table_name AS ref
       FROM information_schema.key_column_usage
      WHERE table_schema = ? AND referenced_table_name IS NOT NULL`,
    [dbName]
  );
  for (const fk of fks) targets.set(`${fk.t}.${fk.c}`, fk.ref);
}
// Base à l'échelle : une mesure (pourcentage, note, axe d'un radar) reste entre
// 1 et 100, comme dans la vraie base, au lieu de suivre le rang de la ligne.
// Les colonnes d'un index unique gardent le rang : elles doivent rester distinctes.
const uniques = new Set();
if (scale) {
  const [indexed] = await conn.query(
    `SELECT table_name AS t, column_name AS c
       FROM information_schema.statistics
      WHERE table_schema = ? AND non_unique = 0`,
    [dbName]
  );
  for (const index of indexed) uniques.add(`${index.t}.${index.c}`);
}
const MEASURES = ["int", "bigint", "smallint", "mediumint", "decimal", "float", "double"];
const BY_COLUMN_NAME = [
  [/^(plant|plante)(_id|Id)$/, "plants"],
  [/^molecule\d?(_id|Id)$|^molecule[12]_id$/, "molecules"],
  [/^(recette|recipe)(_id|Id)$/, "recettes"],
];
function scaledValue(col, n) {
  if (col.type === "int" && col.c !== "id" && /(_id|Id)$/.test(col.c)) {
    const target =
      targets.get(`${col.t}.${col.c}`) ?? BY_COLUMN_NAME.find(([pattern]) => pattern.test(col.c))?.[1];
    const rows = target && tables.has(target) ? rowsOf(target) : scale.autres;
    // Une table vide dans le profil (molecule_recettes) : la liaison vise la ligne 1.
    return rows > 0 ? ((n - 1) % rows) + 1 : 1;
  }
  if (MEASURES.includes(col.type) && col.c !== "id" && !uniques.has(`${col.t}.${col.c}`)) {
    return value(col, ((n - 1) % 100) + 1);
  }
  return value(col, n);
}

let seeded = 0;
const failures = [];
for (const [table, columns] of tables) {
  if (table === "__drizzle_migrations") continue;
  const names = columns.map(c => q(c.c)).join(", ");
  const marks = columns.map(() => "?").join(", ");
  if (scale) {
    // Par paquets : des dizaines de milliers de lignes, une requête pour 500.
    const rows = rowsOf(table);
    const cible = scale.octetsParLigne?.[table];
    // Colonnes laissées telles quelles : index unique, valeur que le code interprète.
    const ecartees = new Set(
      columns.filter(c => uniques.has(`${table}.${c.c}`) || byName(c, 1) !== null).map(c => c.c)
    );
    const ligne = n => {
      const values = columns.map(c => scaledValue(c, n));
      return cible ? allongerLigne(columns, values, cible, { ecartees }) : values;
    };
    for (let first = 1; first <= rows; first += 500) {
      const batch = [];
      for (let n = first; n < first + 500 && n <= rows; n++) batch.push(ligne(n));
      try {
        // IGNORE : une clé unique sur une colonne à peu de valeurs (booléen,
        // énumération) refuse les lignes suivantes ; le compte dit ce qui est entré.
        const [result] = await conn.query(`INSERT IGNORE INTO ${q(table)} (${names}) VALUES ?`, [batch]);
        seeded += result.affectedRows;
      } catch (error) {
        failures.push(`${table} (lignes ${first}…) : ${error.message}`);
        break;
      }
    }
    continue;
  }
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
  { table: "molecules", from: 1, set: { id: rowsOf("molecules") + 1, wikidata_qid: null, smiles: null, cas_number: null } },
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
// Une migration écrite pour TiDB (« ADD COLUMN IF NOT EXISTS ») se joue sur MySQL sans ces
// « IF NOT EXISTS », qu'il ne connaît pas (deploy/test-db/adapter-migration.mjs).
const [[{ version: versionServeur }]] = await conn.query("SELECT VERSION() AS version");
for (const file of migrations) {
  await conn.query(migrationPourLeServeur(readFileSync(path.join(migrationsDir, file), "utf8"), versionServeur));
}

// ── 5. Base à l'échelle : tables nées d'une migration, volume projeté ───────
// litterature_liens (lot L3) est hors du relevé : 30 liens synthétiques par
// plante (deploy/test-db/projection-litterature.mjs), pour peser l'onglet
// « Littérature » sur une table pleine. Sans TEST_DB_ECHELLE, elle reste vide.
let projetees = 0;
if (scale && migrations.length) {
  projetees = await semerLitterature(conn, {
    plantes: rowsOf("plants"),
    molecules: rowsOf("molecules"),
    fiches: rowsOf("bibliography_entries"),
  });
}
// plant_molecules multiplié par TEST_DB_COUPLES_FACTEUR (couples LOTUS projetés).
const facteurCouples = facteurDesCouples(process.env.TEST_DB_COUPLES_FACTEUR);
if (facteurCouples && !scale) {
  console.error("TEST_DB_COUPLES_FACTEUR ne vaut qu'avec TEST_DB_ECHELLE=reelle.");
  process.exit(1);
}
let couplesProjetes = 0;
if (scale && facteurCouples) {
  couplesProjetes = await semerCouples(conn, {
    facteur: facteurCouples,
    couplesReleves: rowsOf("plant_molecules"),
    plantes: rowsOf("plants"),
    molecules: rowsOf("molecules"),
  });
}
await conn.end();

console.log(
  `Schéma : ${path.relative(root, schemaFile)} — ${tables.size} tables, ${seeded} lignes semées dans « ${dbName} ».`
);
if (migrations.length) console.log(`Migrations jouées : ${migrations.join(", ")}.`);
if (projetees) console.log(`Base à l'échelle : ${projetees} liens de littérature projetés (30 par plante).`);
if (couplesProjetes)
  console.log(
    `Base à l'échelle : ${couplesProjetes} couples LOTUS projetés (plant_molecules × ${facteurCouples}).`
  );
if (failures.length) {
  console.error(`${failures.length} insertion(s) refusée(s) :\n  ${failures.join("\n  ")}`);
  process.exit(1);
}
