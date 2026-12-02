/**
 * moleculePlantSources.add : l'insertion ne nomme que des colonnes qui
 * existent dans la base. Vérifié sur le SQL généré, sans rien écrire.
 *
 * Drizzle nomme dans un INSERT toutes les colonnes déclarées de la table. La
 * déclaration nommait une colonne `references` ; dans la base, elle s'appelle
 * `refs`. Toute insertion aurait été refusée (erreur 1054).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { drizzle } from "drizzle-orm/mysql2";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { moleculePlantSources } from "../drizzle/schema";

/** Colonnes de molecule_plant_sources dans le schéma réel du 14.11. */
function realColumns(): string[] {
  const schema = fs.readFileSync(
    path.resolve(import.meta.dirname, "..", "deploy/schema/schema-2026-11-14.sql"),
    "utf8"
  );
  const start = schema.indexOf("CREATE TABLE `molecule_plant_sources` (");
  expect(start).toBeGreaterThan(-1);
  const body = schema.slice(start, schema.indexOf("ENGINE=", start));
  return [...body.matchAll(/^\s+`([^`]+)` /gm)].map(m => m[1]);
}

describe("moleculePlantSources.add", () => {
  // Aucune connexion : l'instance ne sert qu'à construire le texte de la requête.
  const db = drizzle.mock();
  // Les champs que la procédure accepte (server/routers/molecule-plant-sources.ts).
  const input = {
    moleculeId: 1,
    plantId: 2,
    plantPart: "feuille",
    percentageInPlant: "1.5",
    percentageInOil: "30",
    variability: "stable" as const,
    isMainSource: 1,
    isPrimarySource: 1,
    bestExtractionMethod: "distillation",
    extractionYield: "0.8",
    notes: "essai",
  };

  it("le SQL de l'insertion ne nomme plus `references`", () => {
    const { sql } = db.insert(moleculePlantSources).values(input).toSQL();
    expect(sql).toMatch(/^insert into `molecule_plant_sources`/);
    expect(sql).not.toContain("`references`");
  });

  it("toutes les colonnes nommées existent dans le schéma réel", () => {
    const { sql } = db.insert(moleculePlantSources).values(input).toSQL();
    const named = [...sql.slice(0, sql.indexOf(") values")).matchAll(/`([^`]+)`/g)].map(m => m[1]).slice(1);
    const real = realColumns();
    expect(named.length).toBeGreaterThan(5);
    expect(named.filter(column => !real.includes(column))).toEqual([]);
  });

  it("la déclaration et la base ont les mêmes colonnes", () => {
    const declared = getTableConfig(moleculePlantSources).columns.map(c => c.name).sort();
    expect(declared).toEqual(realColumns().sort());
  });
});
