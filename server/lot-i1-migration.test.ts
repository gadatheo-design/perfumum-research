/**
 * Lot I1 : la migration du 28.12, lue sans base.
 *
 * - trois colonnes facultatives sur enonces, un index sur litterature_liens ; rien d'autre qu'un ajout ;
 * - aucune écriture de données, la vue relations n'est pas refaite ;
 * - un retour arrière qui retire exactement ces quatre ajouts ;
 * - le schéma Drizzle suit.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { enonces } from "../drizzle/schema-modules/sources-ted";
import { litteratureLiens } from "../drizzle/schema-modules/litterature";

const DOSSIER = path.resolve(import.meta.dirname, "../deploy/schema/migrations");
const instructions = (f: string) =>
  fs
    .readFileSync(path.join(DOSSIER, f), "utf8")
    .split("\n")
    .filter(l => !l.trim().startsWith("--"))
    .join("\n")
    .split(/;\s*(?:\n|$)/)
    .map(i => i.trim())
    .filter(Boolean);

describe("migration du lot I1", () => {
  it("n'ajoute que trois colonnes facultatives et un index, une instruction à la fois", () => {
    expect(instructions("2026-12-28-lot-i1-import.sql")).toEqual([
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `nature_du_lien` varchar(100) DEFAULT NULL",
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `portee` text DEFAULT NULL",
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `reference_verifiee` text DEFAULT NULL",
      "ALTER TABLE `litterature_liens` ADD INDEX IF NOT EXISTS `litterature_liens_entite2_idx` (`entite_type`, `entite_id2`)",
    ]);
  });

  it("le retour arrière retire l'index, puis les trois colonnes", () => {
    expect(instructions("2026-12-28-lot-i1-import-retour.sql")).toEqual([
      "ALTER TABLE `litterature_liens` DROP INDEX IF EXISTS `litterature_liens_entite2_idx`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `reference_verifiee`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `portee`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `nature_du_lien`",
    ]);
  });

  it("le schéma Drizzle suit", () => {
    const e = getTableConfig(enonces);
    const colonne = (n: string) => e.columns.find(c => c.name === n)!;
    for (const [nom, type] of [["nature_du_lien", "varchar(100)"], ["portee", "text"], ["reference_verifiee", "text"]])
      expect([colonne(nom).getSQLType(), colonne(nom).notNull], nom).toEqual([type, false]);
    expect(getTableConfig(litteratureLiens).indexes.map(i => i.config.name)).toContain("litterature_liens_entite2_idx");
  });
});
