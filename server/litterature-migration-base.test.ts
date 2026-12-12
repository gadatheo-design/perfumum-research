/**
 * Lot L3, étape 1 : la migration des liens de littérature, sur la base de test.
 *
 * Après `pnpm test:db:load`, les neuf tables existent. Le retour arrière les
 * retire sans toucher au reste ; la migration se rejoue sans erreur. Cet
 * essai-là se fait dans une base jetable à part (`perfumum_l3_retour_test`,
 * schéma réel du 14.11 puis migration du lot L2), parce que les autres suites
 * écrivent en parallèle dans la base de test.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import mysql from "mysql2/promise";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-12-lot-l3-liens-litterature.sql");
const RETOUR = path.join(DOSSIER, "2026-12-12-lot-l3-liens-litterature-retour.sql");
const MIGRATION_L2 = path.join(DOSSIER, "2026-12-11-lot-l2-sources-de-ted.sql");
const SCHEMA_REEL = path.join(root, "deploy/schema/schema-2026-11-14.sql");

const TABLES = [
  "litterature_fiches",
  "litterature_file",
  "litterature_jugements",
  "litterature_liens",
  "litterature_lot_journal",
  "litterature_lots",
  "litterature_lotus_enonces",
  "litterature_lotus_lectures",
  "litterature_reglages",
];

function baseDeTest(): string {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant");
  const nom = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/_test$/.test(nom)) throw new Error(`Refus : « ${nom} » n'est pas une base de test.`);
  return url;
}

const BASE_JETABLE = "perfumum_l3_retour_test";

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
  return (rows as { t: string }[]).map(r => r.t).sort();
}

async function nombreDeTables(conn: mysql.Connection): Promise<number> {
  const [rows] = await conn.query("SELECT COUNT(*) AS n FROM information_schema.tables WHERE table_schema = DATABASE()");
  return Number((rows as { n: number }[])[0].n);
}

describe("migration du lot L3 sur la base de test", () => {
  it("les neuf tables existent après le chargement de la base de test", async () => {
    await avecConnexion(async conn => {
      expect(await tablesPresentes(conn)).toEqual(TABLES);
    });
  });

  it("sur le schéma réel et le lot L2, la migration crée les neuf tables ; le retour les retire, elles seules ; elle se rejoue", async () => {
    await avecConnexion(async conn => {
      await conn.query(`DROP DATABASE IF EXISTS \`${BASE_JETABLE}\``);
      await conn.query(`CREATE DATABASE \`${BASE_JETABLE}\``);
    });
    await avecConnexion(async conn => {
      await conn.query("SET FOREIGN_KEY_CHECKS=0;\n" + fs.readFileSync(SCHEMA_REEL, "utf8"));
      await conn.query("SET FOREIGN_KEY_CHECKS=1");
      await conn.query(fs.readFileSync(MIGRATION_L2, "utf8"));
      const avantL3 = await nombreDeTables(conn);
      await conn.query(fs.readFileSync(MIGRATION, "utf8"));
      expect(await tablesPresentes(conn)).toEqual(TABLES);
      const avant = await nombreDeTables(conn);
      expect(avant).toBe(avantL3 + TABLES.length);
      await conn.query(fs.readFileSync(RETOUR, "utf8"));
      expect(await tablesPresentes(conn)).toEqual([]);
      expect(await nombreDeTables(conn)).toBe(avantL3);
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
