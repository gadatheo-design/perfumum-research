/**
 * Lots N3c et N3d : la migration du 19.12, lue sans base.
 *
 * - elle crée une seule table nouvelle, plantes_masquees (une ligne par plante masquée, sans
 *   clé étrangère), et ajoute une valeur à deux énumérations : « fumée » au rôle d'un couple
 *   plante–molécule (C8), « raw_material » au type d'entité d'un lien d'article (le report d'une
 *   fiche vers les matières premières, C1 et N3e) ;
 * - les deux énumérations gardent toutes leurs valeurs, dans le même ordre ;
 * - le retour arrière supprime la table, et elle seule (TiDB ne retire pas une valeur d'énumération) ;
 * - le schéma Drizzle décrit la table et la valeur « fumée » ;
 * - la carte des références range plantes_masquees parmi les tables de travail, et le lien
 *   d'article sait viser une matière première.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import * as nettoyage from "../drizzle/schema-modules/nettoyage";
import { plantMolecules } from "../drizzle/schema-modules/plants";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-19-lot-n3d-categories.sql");
const RETOUR = path.join(DOSSIER, "2026-12-19-lot-n3d-categories-retour.sql");
const SCHEMA = fs.readFileSync(path.join(root, "deploy/schema/schema-2026-11-14.sql"), "utf8");

const sansCommentaires = (f: string) =>
  fs
    .readFileSync(f, "utf8")
    .split("\n")
    .filter(l => !l.trim().startsWith("--"))
    .join("\n");
const instructions = (f: string) =>
  sansCommentaires(f)
    .split(";")
    .map(i => i.trim())
    .filter(Boolean);
const valeursEnum = (definition: string) => [...definition.matchAll(/'([^']*)'/g)].map(m => m[1]);
/** Les valeurs de l'énumération d'une colonne dans le schéma de base. */
function enumDuSchema(table: string, colonne: string): string[] {
  const bloc = new RegExp("CREATE TABLE `" + table + "` \\(\\n([\\s\\S]*?)\\n\\)").exec(SCHEMA)?.[1] ?? "";
  const ligne = bloc.split("\n").find(l => l.trim().startsWith("`" + colonne + "` enum("));
  if (!ligne) throw new Error(`${table}.${colonne} : pas une énumération du schéma`);
  return valeursEnum(ligne.slice(0, ligne.indexOf(")")));
}

describe("migration des lots N3c et N3d", () => {
  it("existe, avec son retour arrière", () => {
    expect(fs.existsSync(MIGRATION)).toBe(true);
    expect(fs.existsSync(RETOUR)).toBe(true);
  });

  it("crée la seule table plantes_masquees (une ligne par plante), sans clé étrangère", () => {
    const creations = instructions(MIGRATION).filter(i => /^CREATE TABLE/.test(i));
    expect(creations).toHaveLength(1);
    expect(creations[0]).toMatch(/^CREATE TABLE IF NOT EXISTS `plantes_masquees` \(/);
    expect(creations[0]).toMatch(/PRIMARY KEY \(`plant_id`\)/);
    expect(creations[0]).not.toMatch(/REFERENCES|FOREIGN KEY/);
    expect([...creations[0].matchAll(/^\s{2}`([a-z_]+)` /gm)].map(m => m[1])).toEqual(["plant_id", "raison", "origine", "masquee_le"]);
    expect(SCHEMA).not.toMatch(/CREATE TABLE `plantes_masquees`/);
  });

  it("ajoute « fumée » au rôle d'un couple et « raw_material » au lien d'article, toutes les valeurs gardées", () => {
    const alters = instructions(MIGRATION).filter(i => /^ALTER TABLE/.test(i));
    expect(alters).toHaveLength(2);
    const role = alters.find(a => a.startsWith("ALTER TABLE `plant_molecules` MODIFY `role` enum("));
    expect(role).toBeDefined();
    expect(valeursEnum(role!)).toEqual([...enumDuSchema("plant_molecules", "role"), "fumée"]);
    expect(role).toMatch(/DEFAULT NULL$/);
    const type = alters.find(a => a.startsWith("ALTER TABLE `bibliography_entity_links` MODIFY `entity_type` enum("));
    expect(type).toBeDefined();
    expect(valeursEnum(type!)).toEqual([...enumDuSchema("bibliography_entity_links", "entity_type"), "raw_material"]);
    expect(type).toMatch(/NOT NULL$/);
    // Rien d'autre : ni écriture de données, ni autre table.
    expect(instructions(MIGRATION).filter(i => !/^(CREATE TABLE|ALTER TABLE)/.test(i))).toEqual([]);
    expect(sansCommentaires(MIGRATION)).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP)\b/i);
  });

  it("le retour arrière supprime plantes_masquees, et elle seule", () => {
    const supprimees = [...sansCommentaires(RETOUR).matchAll(/DROP TABLE IF EXISTS `([a-z_0-9]+)`/g)].map(m => m[1]);
    expect(supprimees).toEqual(["plantes_masquees"]);
    expect(sansCommentaires(RETOUR)).not.toMatch(/\b(DELETE|UPDATE|ALTER|INSERT)\b/i);
  });

  it("le schéma Drizzle suit le SQL", () => {
    const drizzle = Object.values(nettoyage)
      .filter((v): v is MySqlTable => typeof v === "object" && v !== null && Symbol.for("drizzle:Name") in v)
      .map(t => getTableConfig(t));
    const t = drizzle.find(d => d.name === "plantes_masquees");
    expect(t?.columns.map(c => c.name)).toEqual(["plant_id", "raison", "origine", "masquee_le"]);
    const role = getTableConfig(plantMolecules).columns.find(c => c.name === "role") as unknown as { enumValues: string[] };
    expect(role.enumValues).toEqual([...enumDuSchema("plant_molecules", "role"), "fumée"]);
  });

  it("la carte des références connaît plantes_masquees (travail) et le lien d'article vers une matière", () => {
    const carte = JSON.parse(fs.readFileSync(path.join(root, "deploy/nettoyage/references.json"), "utf8")) as {
      references: Array<{ table: string; colonne?: string; categorie: string; types?: Record<string, string> }>;
    };
    const masque = carte.references.find(r => r.table === "plantes_masquees" && r.colonne === "plant_id");
    expect(masque?.categorie).toBe("travail");
    const lien = carte.references.find(r => r.table === "bibliography_entity_links" && r.types);
    expect(lien?.types?.raw_material).toBe("raw_materials");
  });
});
