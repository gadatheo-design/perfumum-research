/**
 * Lot N2 : la migration des identités (fusions, clés, rattachements), lue sans base.
 *
 * - elle ne crée que trois tables nouvelles, sans clé étrangère ;
 * - le retour arrière les supprime, et elles seules ;
 * - le schéma Drizzle décrit les mêmes tables et les mêmes colonnes.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig, type MySqlTable } from "drizzle-orm/mysql-core";
import * as nettoyage from "../drizzle/schema-modules/nettoyage";

const root = path.resolve(import.meta.dirname, "..");
const DOSSIER = path.join(root, "deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-15-lot-n2-identites.sql");
const RETOUR = path.join(DOSSIER, "2026-12-15-lot-n2-identites-retour.sql");
const TABLES = ["fusions", "nettoyage_cles", "plante_rattachements"];

const sansCommentaires = (f: string) =>
  fs
    .readFileSync(f, "utf8")
    .split("\n")
    .filter(l => !l.trim().startsWith("--"))
    .join("\n");

function tablesCreees() {
  return sansCommentaires(MIGRATION)
    .split(";")
    .map(i => i.trim())
    .filter(Boolean)
    .map(i => {
      const entete = i.match(/^CREATE TABLE IF NOT EXISTS `([a-z_0-9]+)` \(/);
      if (!entete) throw new Error(`Instruction inattendue : ${i.slice(0, 80)}`);
      return { nom: entete[1], colonnes: [...i.matchAll(/^\s{2}`([a-z_0-9]+)` /gm)].map(m => m[1]), sql: i };
    });
}

describe("migration du lot N2 : identités", () => {
  const creees = tablesCreees();

  it("ne crée que les trois tables du lot, sans clé étrangère", () => {
    expect(creees.map(t => t.nom).sort()).toEqual([...TABLES].sort());
    for (const t of creees) expect(t.sql).not.toMatch(/REFERENCES|FOREIGN KEY/);
  });

  it("ne crée aucune table qui existe déjà", () => {
    const existantes = new Set(
      [path.join(root, "deploy/schema/schema-2026-11-14.sql"), ...fs.readdirSync(DOSSIER).filter(f => f.endsWith(".sql") && !f.includes("2026-12-15")).map(f => path.join(DOSSIER, f))]
        .flatMap(f => [...fs.readFileSync(f, "utf8").matchAll(/CREATE TABLE (?:IF NOT EXISTS )?`([a-z0-9_]+)`/g)].map(m => m[1]))
    );
    expect(creees.filter(t => existantes.has(t.nom)).map(t => t.nom)).toEqual([]);
  });

  it("le retour arrière supprime ces tables, et elles seules", () => {
    const supprimees = [...sansCommentaires(RETOUR).matchAll(/DROP TABLE IF EXISTS `([a-z_0-9]+)`/g)].map(m => m[1]);
    expect(supprimees.sort()).toEqual([...TABLES].sort());
    expect(sansCommentaires(RETOUR)).not.toMatch(/\b(DELETE|UPDATE|ALTER|INSERT)\b/i);
  });

  it("une fiche n'est absorbée qu'une fois ; une plante n'a qu'un rattachement", () => {
    expect(creees.find(t => t.nom === "fusions")!.sql).toMatch(/UNIQUE KEY `fusions_absorbe_uq` \(`table_nom`, `absorbe_id`\)/);
    expect(creees.find(t => t.nom === "plante_rattachements")!.sql).toMatch(/UNIQUE KEY `plante_rattachements_plante_uq` \(`plant_id`\)/);
  });

  it("le schéma Drizzle suit le SQL, colonne par colonne", () => {
    const drizzle = Object.values(nettoyage)
      .filter((v): v is MySqlTable => typeof v === "object" && v !== null && Symbol.for("drizzle:Name") in v)
      .map(t => getTableConfig(t))
      // Le module décrit aussi plantes_masquees, née de la migration du lot N3d (son propre test).
      .filter(t => t.name !== "plantes_masquees");
    expect(drizzle.map(t => t.name).sort()).toEqual([...TABLES].sort());
    for (const t of creees) {
      expect(drizzle.find(d => d.name === t.nom)!.columns.map(c => c.name), t.nom).toEqual(t.colonnes);
    }
  });
});
