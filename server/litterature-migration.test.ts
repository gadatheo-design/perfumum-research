/**
 * Lot L3, étape 1 : la migration des liens de littérature, lue sans base.
 *
 * - elle ne fait que créer des tables nouvelles (aucune table du schéma réel
 *   du 14.11 ni du lot L2 n'est créée, modifiée, remplie ni supprimée) ;
 * - ses clés étrangères ne visent que ses propres tables ;
 * - le retour arrière supprime exactement ces tables, enfants d'abord ;
 * - le schéma Drizzle décrit les mêmes tables et les mêmes colonnes ;
 * - un lien est unique par entité, fiche et méthode ; il dit sa méthode, sa
 *   source, sa relation, son statut, son lot, sa date et son coût.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import * as litterature from "../drizzle/schema-modules/litterature";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-12-lot-l3-liens-litterature.sql");
const RETOUR = path.join(DOSSIER, "2026-12-12-lot-l3-liens-litterature-retour.sql");
const SCHEMA_REEL = path.join(root, "deploy/schema/schema-2026-11-14.sql");
const MIGRATION_L2 = path.join(DOSSIER, "2026-12-11-lot-l2-sources-de-ted.sql");

const TABLES_DU_LOT_L3 = [
  "litterature_lots",
  "litterature_lot_journal",
  "litterature_liens",
  "litterature_fiches",
  "litterature_lotus_lectures",
  "litterature_lotus_enonces",
  "litterature_file",
  "litterature_reglages",
  "litterature_jugements",
];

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

type TableSql = { nom: string; colonnes: string[]; references: string[]; sql: string };

function tablesCreees(fichier: string): TableSql[] {
  return instructions(fichier).map(instruction => {
    const entete = instruction.match(/^CREATE TABLE IF NOT EXISTS `([a-z_0-9]+)` \(/);
    if (!entete) throw new Error(`Instruction inattendue : ${instruction.slice(0, 80)}`);
    const colonnes = [...instruction.matchAll(/^\s{2}`([a-z_0-9]+)` /gm)].map(m => m[1]);
    const references = [...instruction.matchAll(/REFERENCES `([a-z_0-9]+)`/g)].map(m => m[1]);
    return { nom: entete[1], colonnes, references, sql: instruction };
  });
}

const tablesDrizzle = Object.values(litterature)
  .filter((valeur): valeur is MySqlTable => typeof valeur === "object" && valeur !== null && Symbol.for("drizzle:Name") in valeur)
  .map(table => getTableConfig(table));

describe("migration du lot L3 : liens de littérature", () => {
  const creees = tablesCreees(MIGRATION);

  it("ne contient que des CREATE TABLE IF NOT EXISTS, pour les neuf tables attendues", () => {
    expect(creees.map(t => t.nom).sort()).toEqual([...TABLES_DU_LOT_L3].sort());
  });

  it("ne crée aucune table qui existe déjà (schéma réel du 14.11, lot L2)", () => {
    const existantes = new Set([
      ...[...fs.readFileSync(SCHEMA_REEL, "utf8").matchAll(/CREATE TABLE `([a-z0-9_]+)`/g)].map(m => m[1]),
      ...[...fs.readFileSync(MIGRATION_L2, "utf8").matchAll(/CREATE TABLE IF NOT EXISTS `([a-z0-9_]+)`/g)].map(m => m[1]),
    ]);
    expect(creees.filter(t => existantes.has(t.nom)).map(t => t.nom)).toEqual([]);
  });

  it("ne pose de clé étrangère que vers ses propres tables", () => {
    const propres = new Set(creees.map(t => t.nom));
    const dehors = creees.flatMap(t => t.references.filter(r => !propres.has(r)).map(r => `${t.nom} → ${r}`));
    expect(dehors).toEqual([]);
  });

  it("le retour arrière supprime exactement ces tables, et une table avant celle qu'elle vise", () => {
    const supprimees = instructions(RETOUR).map(instruction => {
      const m = instruction.match(/^DROP TABLE IF EXISTS `([a-z_0-9]+)`$/);
      if (!m) throw new Error(`Instruction inattendue dans le retour : ${instruction}`);
      return m[1];
    });
    expect([...supprimees].sort()).toEqual([...TABLES_DU_LOT_L3].sort());
    for (const table of creees) {
      for (const visee of table.references) {
        if (visee === table.nom) continue;
        expect(supprimees.indexOf(table.nom), `${table.nom} avant ${visee}`).toBeLessThan(supprimees.indexOf(visee));
      }
    }
  });

  it("le schéma Drizzle décrit les mêmes tables, avec les mêmes colonnes", () => {
    const drizzle = Object.fromEntries(tablesDrizzle.map(t => [t.name, t.columns.map(c => c.name).sort()]));
    const sql = Object.fromEntries(creees.map(t => [t.nom, [...t.colonnes].sort()]));
    expect(drizzle).toEqual(sql);
  });

  it("un lien dit son entité, sa fiche, sa méthode, sa source, sa relation, son extrait, son statut, son lot, sa date et son coût", () => {
    const liens = creees.find(t => t.nom === "litterature_liens")!;
    for (const colonne of [
      "entite_type", "entite_id", "entite_id2", "bibliography_entry_id",
      "methode", "source", "relation",
      "extrait", "position", "autres_entites", "acces_ouvert", "licence",
      "plant_id", "molecule_id", "couple_cree", "reference_wikidata",
      "statut", "lot_id", "cree_le", "cout_usd",
    ]) {
      expect(liens.colonnes, colonne).toContain(colonne);
    }
    expect(liens.sql).toMatch(/UNIQUE KEY `litterature_liens_uq` \(`entite_type`, `entite_id`, `entite_id2`, `bibliography_entry_id`, `methode`\)/);
    expect(liens.sql).toMatch(/^\s{2}`statut` varchar\(20\) NOT NULL,$/m);
  });

  it("un jugement porte sur un seul lien ; une fiche créée garde sa provenance", () => {
    const jugements = creees.find(t => t.nom === "litterature_jugements")!;
    expect(jugements.sql).toMatch(/UNIQUE KEY `litterature_jugements_lien_uq` \(`lien_id`\)/);
    const fiches = creees.find(t => t.nom === "litterature_fiches")!;
    for (const colonne of ["bibliography_entry_id", "methode", "lot_id", "openalex_id", "doi", "cree_le"]) {
      expect(fiches.colonnes, colonne).toContain(colonne);
    }
    expect(fiches.sql).toMatch(/UNIQUE KEY `litterature_fiches_entree_uq` \(`bibliography_entry_id`\)/);
  });

  it("drizzle/schema.ts exporte le module", () => {
    const barrel = fs.readFileSync(path.join(root, "drizzle/schema.ts"), "utf8");
    expect(barrel).toContain('export * from "./schema-modules/litterature";');
  });
});
