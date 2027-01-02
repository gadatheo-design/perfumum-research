/**
 * Lot N5a, partie F : deploy/nettoyage/n5/n5-tables-non-lues.tsv, sans base. Le fichier est tiré du
 * dépôt par `pnpm tables-lues` (tools/tables-lues.ts) ; le script du Shell le lit dans l'image.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { fabriquer, FICHIER_N5, tablesNonLues } from "../tools/tables-lues";

const racine = path.resolve(import.meta.dirname, "..");
const lignes = readFileSync(path.join(racine, FICHIER_N5), "utf8")
  .trim()
  .split("\n")
  .slice(1)
  .map(l => l.split("\t"));
const tables = new Set(lignes.map(l => l[0]));

describe("lot N5a, F : les tables que le code ne lit pas", () => {
  it("le fichier est à jour (pnpm tables-lues)", () => {
    expect(readFileSync(path.join(racine, FICHIER_N5), "utf8")).toBe(tablesNonLues(fabriquer()));
  });

  it("les tables nommées par la demande y sont", () => {
    for (const t of ["research_content", "citizen_observations", "partner_institutions", "scent_blends", "tissue_culture_lines", "impact_metrics", "genome_samples", "trade_routes"]) {
      expect(tables.has(t), t).toBe(true);
    }
    expect([...tables].filter(t => t.startsWith("perfumum_")).length).toBeGreaterThan(5);
  });

  it("une table qu'un fichier de server/ lit, ou que Drizzle déclare, n'y est pas", () => {
    for (const t of ["plants", "molecules", "litterature_file", "leaf_economies", "curated_journeys"]) expect(tables.has(t), t).toBe(false);
  });

  it("chaque ligne dit comment c'est établi", () => {
    for (const [t, , etabli] of lignes) {
      expect(etabli, t).toMatch(/^aucun export mysqlTable dans drizzle\/ ; aucun FROM, JOIN ni lecture Drizzle dans server\//);
    }
  });
});
