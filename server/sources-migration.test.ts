/**
 * Lot L2, étape 1 : la migration des sources de Ted, lue sans base.
 *
 * - elle ne fait que créer des tables nouvelles (aucune table du schéma réel
 *   du 14.11 n'est créée, modifiée, remplie ni supprimée) ;
 * - ses clés étrangères ne visent que ses propres tables ;
 * - le retour arrière supprime exactement ces tables, enfants d'abord ;
 * - le schéma Drizzle décrit les mêmes tables et les mêmes colonnes.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import * as sourcesTed from "../drizzle/schema-modules/sources-ted";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-11-lot-l2-sources-de-ted.sql");
const RETOUR = path.join(DOSSIER, "2026-12-11-lot-l2-sources-de-ted-retour.sql");
const SCHEMA_REEL = path.join(root, "deploy/schema/schema-2026-11-14.sql");

const TABLES_ATTENDUES = [
  "sources_imports",
  "sources_import_journal",
  "archive_valeurs",
  "documents_travail",
  "document_entree_liens",
  "entrees_notion",
  "enonces",
  "enonce_document_liens",
  "enonce_entree_liens",
  "termes",
  "lieux_periodes",
  "theme_axe",
  "rapprochements_proposes",
];

/** Le SQL sans ses commentaires, découpé en instructions. */
function instructions(fichier: string): string[] {
  return fs
    .readFileSync(fichier, "utf8")
    .split("\n")
    .filter(ligne => !ligne.trim().startsWith("--"))
    .join("\n")
    .split(";")
    .map(instruction => instruction.trim())
    .filter(Boolean);
}

type TableSql = { nom: string; colonnes: string[]; references: string[] };

function tablesCreees(fichier: string): TableSql[] {
  return instructions(fichier).map(instruction => {
    const entete = instruction.match(/^CREATE TABLE IF NOT EXISTS `([a-z_]+)` \(/);
    if (!entete) throw new Error(`Instruction inattendue : ${instruction.slice(0, 80)}`);
    const colonnes = [...instruction.matchAll(/^\s{2}`([a-z_]+)` /gm)].map(m => m[1]);
    const references = [...instruction.matchAll(/REFERENCES `([a-z_]+)`/g)].map(m => m[1]);
    return { nom: entete[1], colonnes, references };
  });
}

const tablesDrizzle = Object.values(sourcesTed)
  .filter((valeur): valeur is MySqlTable => typeof valeur === "object" && valeur !== null && Symbol.for("drizzle:Name") in valeur)
  .map(table => getTableConfig(table));

describe("migration du lot L2 : sources de Ted", () => {
  const creees = tablesCreees(MIGRATION);

  it("ne contient que des CREATE TABLE IF NOT EXISTS, pour les treize tables attendues", () => {
    expect(creees.map(t => t.nom).sort()).toEqual([...TABLES_ATTENDUES].sort());
  });

  it("ne crée aucune table qui existe déjà dans le schéma réel du 14.11", () => {
    const reel = fs.readFileSync(SCHEMA_REEL, "utf8");
    const existantes = new Set([...reel.matchAll(/CREATE TABLE `([a-z0-9_]+)`/g)].map(m => m[1]));
    expect(creees.filter(t => existantes.has(t.nom)).map(t => t.nom)).toEqual([]);
  });

  it("ne pose de clé étrangère que vers ses propres tables", () => {
    const propres = new Set(creees.map(t => t.nom));
    const dehors = creees.flatMap(t => t.references.filter(r => !propres.has(r)).map(r => `${t.nom} → ${r}`));
    expect(dehors).toEqual([]);
  });

  it("le retour arrière supprime exactement ces tables, et une table avant celle qu'elle vise", () => {
    const retour = instructions(RETOUR);
    const supprimees = retour.map(instruction => {
      const m = instruction.match(/^DROP TABLE IF EXISTS `([a-z_]+)`$/);
      if (!m) throw new Error(`Instruction inattendue dans le retour : ${instruction}`);
      return m[1];
    });
    expect([...supprimees].sort()).toEqual([...TABLES_ATTENDUES].sort());
    for (const table of creees) {
      for (const visee of table.references) {
        expect(supprimees.indexOf(table.nom), `${table.nom} avant ${visee}`).toBeLessThan(supprimees.indexOf(visee));
      }
    }
  });

  it("le schéma Drizzle décrit les mêmes tables, avec les mêmes colonnes", () => {
    // Une migration plus récente peut ajouter une colonne à une de ces tables (lot N4 :
    // lieux_periodes.parent_id) : le schéma Drizzle la décrit aussi.
    const ajoutees = new Map<string, string[]>();
    for (const f of fs.readdirSync(DOSSIER).filter(f => f.endsWith(".sql") && !f.endsWith("-retour.sql") && f > path.basename(MIGRATION))) {
      for (const m of fs.readFileSync(path.join(DOSSIER, f), "utf8").matchAll(/ALTER TABLE `([a-z_]+)` ADD COLUMN IF NOT EXISTS `([a-z_]+)`/g)) {
        ajoutees.set(m[1], [...(ajoutees.get(m[1]) ?? []), m[2]]);
      }
    }
    const drizzle = Object.fromEntries(tablesDrizzle.map(t => [t.name, t.columns.map(c => c.name).sort()]));
    const sql = Object.fromEntries(creees.map(t => [t.nom, [...t.colonnes, ...(ajoutees.get(t.nom) ?? [])].sort()]));
    expect(drizzle).toEqual(sql);
  });

  it("entrees_notion porte la publication d'une fiche créée par l'import : masquée par défaut, date et auteur", () => {
    const sql = instructions(MIGRATION).find(i => i.includes("CREATE TABLE IF NOT EXISTS `entrees_notion`"))!;
    expect(sql).toMatch(/^\s{2}`publique` tinyint\(1\) NOT NULL DEFAULT '0',$/m);
    expect(sql).toMatch(/^\s{2}`publiee_le` timestamp NULL DEFAULT NULL,$/m);
    expect(sql).toMatch(/^\s{2}`publiee_par` int DEFAULT NULL,$/m);
    const drizzle = tablesDrizzle.find(t => t.name === "entrees_notion")!;
    const publique = drizzle.columns.find(c => c.name === "publique")!;
    expect(publique.notNull).toBe(true);
    expect(publique.default).toBe(0);
    expect(drizzle.columns.find(c => c.name === "publiee_le")?.notNull).toBe(false);
    expect(drizzle.columns.find(c => c.name === "publiee_par")?.notNull).toBe(false);
  });

  it("drizzle/schema.ts exporte le module", () => {
    const barrel = fs.readFileSync(path.join(root, "drizzle/schema.ts"), "utf8");
    expect(barrel).toContain('export * from "./schema-modules/sources-ted";');
  });

  it("la base de test applique les migrations du dossier, sans les retours", () => {
    const chargeur = fs.readFileSync(path.join(root, "deploy/test-db/load.mjs"), "utf8");
    expect(chargeur).toContain("deploy/schema/migrations");
    expect(chargeur).toMatch(/-retour\.sql/);
  });
});
