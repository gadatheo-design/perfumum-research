/**
 * Lot N4a : une relation, une table. Les tables en double sont vidées par les scripts de
 * deploy/nettoyage/ et restent dans le schéma jusqu'au lot des tables ; le code lit la table
 * gardée. Ce test lit docs/donnees/tables-lues-par-main.tsv (tenu à jour par
 * server/nettoyage-carte.test.ts) : hors des scripts de nettoyage, aucun fichier ne lit ni
 * n'écrit une table vidée.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

/** Table vidée → table gardée qui la remplace. */
const TABLES_VIDEES_N4: Record<string, string> = {
  recette_molecules: "molecules_recettes",
  molecule_recettes: "molecules_recettes",
  olfactive_emissions: "plant_molecules, tabac_molecule_links",
  molecule_plant_sources: "plant_molecules",
  raw_material_plants: "raw_materials.plant_id",
  reference_citations: "bibliography_cross_citations",
  terpene_synergies: "molecule_synergies",
  transformation_recipe_impacts: "un calcul : les transformations des molécules de la recette",
};

function tablesLues(): Map<string, { lisent: string[]; ecrivent: string[] }> {
  const texte = readFileSync(path.resolve(import.meta.dirname, "..", "docs/donnees/tables-lues-par-main.tsv"), "utf8");
  const [entete, ...lignes] = texte.trim().split("\n").map(l => l.split("\t"));
  const col = (nom: string) => entete.indexOf(nom);
  const liste = (v: string | undefined) => (v ? v.split(", ").filter(Boolean) : []);
  return new Map(
    lignes.map(l => [l[0], { lisent: liste(l[col("fichiers_qui_lisent")]), ecrivent: liste(l[col("fichiers_qui_ecrivent")]) }])
  );
}

describe("lot N4a : aucune lecture ni écriture d'une table vidée hors des scripts de nettoyage", () => {
  const carte = tablesLues();
  for (const [table, gardee] of Object.entries(TABLES_VIDEES_N4)) {
    it(`${table} (remplacée par ${gardee})`, () => {
      const usage = carte.get(table);
      expect(usage, `${table} absente de tables-lues-par-main.tsv`).toBeDefined();
      const horsNettoyage = [...usage!.lisent, ...usage!.ecrivent].filter(f => !f.startsWith("deploy/nettoyage/"));
      expect(horsNettoyage).toEqual([]);
    });
  }
});
