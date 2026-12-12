/**
 * Lot L2, étape 1 : la migration des sources de Ted, sur la base de test.
 *
 * Après `pnpm test:db:load`, les treize tables existent (la migration est
 * jouée après le semis des lignes synthétiques : elles y naissent vides,
 * comme sur la vraie base). Le retour arrière les retire sans toucher au
 * reste ; la migration se rejoue sans erreur. Cet essai-là se fait dans une
 * base jetable à part (`perfumum_l2_retour_test`, schéma réel du 14.11) :
 * les autres suites, qui tournent en parallèle, écrivent dans les tables de
 * la base de test.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm exec vitest run \
 *   --config vitest.integration.config.ts server/sources-migration-base.test.ts
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..");
const MIGRATION = path.join(root, "deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql");
const RETOUR = path.join(root, "deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted-retour.sql");

const TABLES = [
  "archive_valeurs",
  "document_entree_liens",
  "documents_travail",
  "enonce_document_liens",
  "enonce_entree_liens",
  "enonces",
  "entrees_notion",
  "lieux_periodes",
  "rapprochements_proposes",
  "sources_import_journal",
  "sources_imports",
  "termes",
  "theme_axe",
];

function baseDeTest(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant");
  const nom = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/_test$/.test(nom)) throw new Error(`Refus : « ${nom} » n'est pas une base de test.`);
  return url;
}

const BASE_JETABLE = "perfumum_l2_retour_test";
const SCHEMA_REEL = path.join(root, "deploy/schema/schema-2026-11-14.sql");

async function avecConnexion<T>(fn: (conn: mysql.Connection) => Promise<T>, base?: string): Promise<T> {
  // Connexion à part, multi-instructions, pour jouer les fichiers SQL tels quels.
  const url = new URL(baseDeTest());
  if (base) url.pathname = `/${base}`;
  const conn = await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
  try {
    return await fn(conn);
  } finally {
    await conn.end();
  }
}

async function tablesPresentes(conn: mysql.Connection): Promise<string[]> {
  const [rows] = await conn.query(
    "SELECT table_name AS t FROM information_schema.tables WHERE table_schema = DATABASE() AND table_name IN (?) ORDER BY table_name",
    [TABLES]
  );
  return (rows as { t: string }[]).map(r => r.t);
}

async function nombreDeTables(conn: mysql.Connection): Promise<number> {
  const [rows] = await conn.query(
    "SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()"
  );
  return Number((rows as { n: number }[])[0].n);
}

describe("migration du lot L2 sur la base de test", () => {
  it("les treize tables existent après le chargement de la base de test", async () => {
    await avecConnexion(async conn => {
      expect(await tablesPresentes(conn)).toEqual(TABLES);
    });
  });

  it("sur le schéma réel, la migration crée les treize tables ; le retour les retire, elles seules ; elle se rejoue", async () => {
    await avecConnexion(async conn => {
      await conn.query(`DROP DATABASE IF EXISTS \`${BASE_JETABLE}\``);
      await conn.query(`CREATE DATABASE \`${BASE_JETABLE}\``);
    });
    await avecConnexion(async conn => {
      await conn.query("SET FOREIGN_KEY_CHECKS=0;\n" + fs.readFileSync(SCHEMA_REEL, "utf8"));
      await conn.query("SET FOREIGN_KEY_CHECKS=1");
      const reel = await nombreDeTables(conn);
      await conn.query(fs.readFileSync(MIGRATION, "utf8"));
      expect(await tablesPresentes(conn)).toEqual(TABLES);
      const avant = await nombreDeTables(conn);
      expect(avant).toBe(reel + TABLES.length);
      await conn.query(fs.readFileSync(RETOUR, "utf8"));
      expect(await tablesPresentes(conn)).toEqual([]);
      expect(await nombreDeTables(conn)).toBe(avant - TABLES.length);
      await conn.query(fs.readFileSync(MIGRATION, "utf8"));
      await conn.query(fs.readFileSync(MIGRATION, "utf8"));
      expect(await tablesPresentes(conn)).toEqual(TABLES);
      expect(await nombreDeTables(conn)).toBe(avant);
    }, BASE_JETABLE);
    await avecConnexion(async conn => {
      await conn.query(`DROP DATABASE IF EXISTS \`${BASE_JETABLE}\``);
    });
  }, 120_000);
});
