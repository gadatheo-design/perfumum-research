/**
 * Lots N4a et N4b : la migration du 20.12, lue sans base.
 *
 * - la colonne provenance, la même énumération (V, N, L, B, H, P, D), « B » par défaut, sur les
 *   neuf tables de liens du brief ;
 * - deux identifiants de molécule, indexés, sur pyrolysis_transformations ;
 * - molecule_synergies.type facultatif, mêmes valeurs dans le même ordre ;
 * - plants.nature (espèce, variété, matière), lieux_periodes.parent_id, indexés ;
 * - la vue relations : ses colonnes, une branche par source du brief ; aucune écriture de données ;
 * - le retour arrière défait tout cela, et seulement cela ;
 * - le schéma Drizzle et shared/provenance.ts suivent le SQL ;
 * - le chargeur de la base de test retire « IF NOT EXISTS » des ALTER pour MySQL, pas pour TiDB.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import { plantMolecules, plants } from "../drizzle/schema-modules/plants";
import { moleculeSynergies, moleculesRecettes } from "../drizzle/schema-modules/molecules";
import { recetteRawMaterials } from "../drizzle/schema-modules/recettes";
import { molecularInteractions, pyrolysisTransformations } from "../drizzle/schema-modules/tobacco-cannabis";
import { molecularTransformations } from "../drizzle/schema-modules/molecular-transformations";
import { tabacMoleculeLinks } from "../drizzle/schema-modules/shadow-tables";
import { lieuxPeriodes } from "../drizzle/schema-modules/sources-ted";
import { NATURES_DE_PLANTE, PROVENANCES, STATUT_DE_PROVENANCE } from "../shared/provenance";
// @ts-expect-error module JavaScript sans types
import { migrationPourLeServeur } from "../deploy/test-db/adapter-migration.mjs";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-20-lot-n4-relations.sql");
const RETOUR = path.join(DOSSIER, "2026-12-20-lot-n4-relations-retour.sql");
const SCHEMA = fs.readFileSync(path.join(root, "deploy/schema/schema-2026-11-14.sql"), "utf8");

const sansCommentaires = (f: string) =>
  fs
    .readFileSync(f, "utf8")
    .split("\n")
    .filter(l => !l.trim().startsWith("--"))
    .join("\n");
const instructions = (f: string) =>
  sansCommentaires(f)
    .split(/;\s*(?:\n|$)/)
    .map(i => i.trim())
    .filter(Boolean);
const valeursEnum = (definition: string) => [...definition.matchAll(/'([^']*)'/g)].map(m => m[1]);
function enumDuSchema(table: string, colonne: string): string[] {
  const bloc = new RegExp("CREATE TABLE `" + table + "` \\(\\n([\\s\\S]*?)\\n\\)").exec(SCHEMA)?.[1] ?? "";
  const ligne = bloc.split("\n").find(l => l.trim().startsWith("`" + colonne + "` enum("));
  if (!ligne) throw new Error(`${table}.${colonne} : pas une énumération du schéma`);
  return valeursEnum(ligne.slice(0, ligne.indexOf(")")));
}

export const TABLES_PROVENANCE = [
  "plant_molecules",
  "molecules_recettes",
  "recette_raw_materials",
  "bibliography_entity_links",
  "molecule_synergies",
  "molecular_interactions",
  "molecular_transformations",
  "pyrolysis_transformations",
  "tabac_molecule_links",
];

/** Les sources de la vue, dans l'ordre du brief (2.3). */
const SOURCES_DE_LA_VUE = [
  "plant_molecules",
  "litterature_liens",
  "molecules_recettes",
  "recette_raw_materials",
  "raw_materials",
  "plante_rattachements",
  "tabac_molecule_links",
  "bibliography_entity_links",
  "bibliography_cross_citations",
  "molecule_synergies",
  "molecular_interactions",
  "molecular_interactions",
  "molecular_interactions",
  "molecular_transformations",
  "pyrolysis_transformations",
  "lieux_periodes",
  "rapprochements_proposes",
  "enonce_entree_liens",
  "enonce_document_liens",
  "document_entree_liens",
];

describe("migration des lots N4a et N4b", () => {
  it("existe, avec son retour arrière", () => {
    expect(fs.existsSync(MIGRATION)).toBe(true);
    expect(fs.existsSync(RETOUR)).toBe(true);
  });

  it("ajoute la provenance (V, N, L, B, H, P, D ; « B » par défaut) aux neuf tables de liens", () => {
    const ajouts = instructions(MIGRATION).filter(i => /ADD COLUMN IF NOT EXISTS `provenance`/.test(i));
    expect(ajouts.map(a => /^ALTER TABLE `([a-z_]+)`/.exec(a)?.[1])).toEqual(TABLES_PROVENANCE);
    for (const a of ajouts) {
      expect(valeursEnum(a.slice(a.indexOf("enum(")))).toEqual([...PROVENANCES, "B"]);
      expect(a).toMatch(/NOT NULL DEFAULT 'B'$/);
    }
    // Chaque table existe dans le schéma de base, sans colonne provenance.
    for (const t of TABLES_PROVENANCE) {
      const bloc = new RegExp("CREATE TABLE `" + t + "` \\(\\n([\\s\\S]*?)\\n\\)").exec(SCHEMA)?.[1];
      expect(bloc, t).toBeDefined();
      expect(bloc).not.toMatch(/`provenance`/);
    }
  });

  it("ajoute à pyrolysis_transformations deux identifiants de molécule indexés, et rien d'autre de neuf", () => {
    const sql = instructions(MIGRATION).join("\n");
    expect(sql).toMatch(/ALTER TABLE `pyrolysis_transformations` ADD COLUMN IF NOT EXISTS `source_molecule_id` int DEFAULT NULL/);
    expect(sql).toMatch(/ALTER TABLE `pyrolysis_transformations` ADD COLUMN IF NOT EXISTS `product_molecule_id` int DEFAULT NULL/);
    expect(sql).toMatch(/ADD INDEX IF NOT EXISTS `pyrolysis_transformations_source_idx` \(`source_molecule_id`\)/);
    expect(sql).toMatch(/ADD INDEX IF NOT EXISTS `pyrolysis_transformations_product_idx` \(`product_molecule_id`\)/);
    const colonnes = [...sql.matchAll(/ALTER TABLE `([a-z_]+)` ADD COLUMN IF NOT EXISTS `([a-z_]+)`/g)].map(m => `${m[1]}.${m[2]}`);
    expect(colonnes.filter(c => !c.endsWith(".provenance")).sort()).toEqual(
      ["lieux_periodes.parent_id", "plants.nature", "pyrolysis_transformations.product_molecule_id", "pyrolysis_transformations.source_molecule_id"].sort()
    );
  });

  it("rend molecule_synergies.type facultatif, valeurs gardées dans le même ordre", () => {
    const modif = instructions(MIGRATION).find(i => i.startsWith("ALTER TABLE `molecule_synergies` MODIFY `type` enum("));
    expect(modif).toBeDefined();
    expect(valeursEnum(modif!)).toEqual(enumDuSchema("molecule_synergies", "type"));
    expect(modif).toMatch(/DEFAULT NULL$/);
    expect(modif).not.toMatch(/NOT NULL/);
  });

  it("plants.nature (espèce, variété, matière) et lieux_periodes.parent_id, indexés", () => {
    const sql = instructions(MIGRATION).join("\n");
    const nature = /ALTER TABLE `plants` ADD COLUMN IF NOT EXISTS `nature` (enum\([^)]*\)) DEFAULT NULL/.exec(sql);
    expect(nature).not.toBeNull();
    expect(valeursEnum(nature![1])).toEqual([...NATURES_DE_PLANTE]);
    expect(sql).toMatch(/ALTER TABLE `plants` ADD INDEX IF NOT EXISTS `plants_nature_idx` \(`nature`\)/);
    expect(sql).toMatch(/ALTER TABLE `lieux_periodes` ADD COLUMN IF NOT EXISTS `parent_id` int DEFAULT NULL/);
    expect(sql).toMatch(/ALTER TABLE `lieux_periodes` ADD INDEX IF NOT EXISTS `lieux_periodes_parent_idx` \(`parent_id`\)/);
  });

  it("crée la vue relations : ses colonnes, une branche par source, aucun lien D, aucune écriture", () => {
    const vue = instructions(MIGRATION).find(i => i.startsWith("CREATE OR REPLACE VIEW `relations`"));
    expect(vue).toBeDefined();
    const colonnes = /VIEW `relations` \(([^)]*)\)/.exec(vue!)![1].split(",").map(c => c.trim().replace(/`/g, ""));
    expect(colonnes).toEqual(["a_type", "a_id", "relation", "b_type", "b_id", "provenance", "statut", "preuve_type", "preuve_id", "table_origine", "ligne_origine"]);
    const branches = vue!.split(/\bUNION ALL\b/);
    expect(branches).toHaveLength(SOURCES_DE_LA_VUE.length);
    expect(branches.map(b => /FROM `([a-z_]+)` t/.exec(b)?.[1])).toEqual(SOURCES_DE_LA_VUE);
    // Le statut d'une colonne provenance se lit avec les libellés de shared/provenance.ts, dans l'ordre des sigles.
    for (const b of branches.filter(b => /CAST\(t\.`provenance`/.test(b))) {
      const ligne = b.split("\n").find(l => l.includes("ELT(FIELD(")) ?? "";
      const chaines = [...ligne.matchAll(/'([^']*)'/g)].map(m => m[1]);
      expect(chaines.slice(0, PROVENANCES.length)).toEqual([...PROVENANCES]);
      expect(chaines.slice(PROVENANCES.length)).toEqual(PROVENANCES.map(p => STATUT_DE_PROVENANCE[p]));
    }
    // Aucune branche ne pose une provenance « D ».
    expect(branches.some(b => /'D', 'déduit'|IF\([^)]*'D'/.test(b))).toBe(false);
    expect(sansCommentaires(MIGRATION)).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP|TRUNCATE)\b/i);
    expect(instructions(MIGRATION).filter(i => !/^(ALTER TABLE|CREATE OR REPLACE VIEW)/.test(i))).toEqual([]);
  });

  it("le retour arrière défait la vue et chaque colonne ajoutée, et seulement cela", () => {
    const sql = sansCommentaires(RETOUR);
    expect(sql).toMatch(/DROP VIEW IF EXISTS `relations`/);
    const retirees = [...sql.matchAll(/ALTER TABLE `([a-z_]+)` DROP COLUMN IF EXISTS `([a-z_]+)`/g)].map(m => `${m[1]}.${m[2]}`).sort();
    const ajoutees = [...sansCommentaires(MIGRATION).matchAll(/ALTER TABLE `([a-z_]+)` ADD COLUMN IF NOT EXISTS `([a-z_]+)`/g)].map(m => `${m[1]}.${m[2]}`).sort();
    expect(retirees).toEqual(ajoutees);
    const index = [...sql.matchAll(/DROP INDEX IF EXISTS `([a-z_]+)`/g)].map(m => m[1]).sort();
    expect(index).toEqual([...sansCommentaires(MIGRATION).matchAll(/ADD INDEX IF NOT EXISTS `([a-z_]+)`/g)].map(m => m[1]).sort());
    expect(sql).toMatch(/ALTER TABLE `molecule_synergies` MODIFY `type` enum\([^)]*\) NOT NULL;/);
    expect(sql).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP TABLE|TRUNCATE)\b/i);
  });

  it("le schéma Drizzle suit le SQL", () => {
    const cols = (t: MySqlTable) => getTableConfig(t).columns;
    for (const t of [plantMolecules, moleculesRecettes, recetteRawMaterials, moleculeSynergies, molecularInteractions, molecularTransformations, pyrolysisTransformations, tabacMoleculeLinks]) {
      const p = cols(t).find(c => c.name === "provenance") as unknown as { enumValues: string[]; notNull: boolean; default: unknown };
      expect(p, getTableConfig(t).name).toBeDefined();
      expect(p.enumValues).toEqual([...PROVENANCES]);
      expect(p.notNull).toBe(true);
      expect(p.default).toBe("B");
    }
    const nature = cols(plants).find(c => c.name === "nature") as unknown as { enumValues: string[]; notNull: boolean };
    expect(nature.enumValues).toEqual([...NATURES_DE_PLANTE]);
    expect(nature.notNull).toBe(false);
    expect(cols(lieuxPeriodes).find(c => c.name === "parent_id")?.notNull).toBe(false);
    expect(cols(moleculeSynergies).find(c => c.name === "type")?.notNull).toBe(false);
    // pyrolysis_transformations : la déclaration suit la table réelle, colonnes ajoutées comprises.
    const bloc = /CREATE TABLE `pyrolysis_transformations` \(\n([\s\S]*?)\n\)/.exec(SCHEMA)![1];
    const reelles = [...bloc.matchAll(/^\s{2}`([a-z_]+)` /gm)].map(m => m[1]);
    expect(cols(pyrolysisTransformations).map(c => c.name)).toEqual([...reelles, "source_molecule_id", "product_molecule_id", "provenance"]);
  });

  it("le chargeur de la base de test retire « IF NOT EXISTS » des ALTER sur MySQL, pas sur TiDB", () => {
    const sql = "ALTER TABLE `t` ADD COLUMN IF NOT EXISTS `c` int;\nALTER TABLE `t` ADD INDEX IF NOT EXISTS `i` (`c`);\nCREATE TABLE IF NOT EXISTS `u` (id int);";
    expect(migrationPourLeServeur(sql, "8.0.40")).toBe("ALTER TABLE `t` ADD COLUMN `c` int;\nALTER TABLE `t` ADD INDEX `i` (`c`);\nCREATE TABLE IF NOT EXISTS `u` (id int);");
    expect(migrationPourLeServeur(sql, "8.0.11-TiDB-v8.5.0")).toBe(sql);
  });
});
