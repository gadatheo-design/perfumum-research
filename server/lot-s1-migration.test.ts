/**
 * Lot S1 : la migration du 24.12, lue sans base.
 *
 * - trois colonnes sur enonces, trois index ; rien d'autre qu'un ajout ;
 * - la vue relations, celle du lot N4d à une branche près (porte_sur : axe et thème) ;
 * - aucune écriture de données ; un retour arrière qui remet la vue du lot N4d ;
 * - le schéma Drizzle suit.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { enonces, rapprochementsProposes } from "../drizzle/schema-modules/sources-ted";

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
const vue = (f: string) => instructions(f).find(i => i.startsWith("CREATE OR REPLACE VIEW `relations`"))!;
const branches = (f: string) => vue(f).split(/\nUNION ALL\n/);

const N4D = "2026-12-21-lot-n4d-raretes.sql";
const S1 = "2026-12-24-lot-s1-enonces.sql";
const RETOUR = "2026-12-24-lot-s1-enonces-retour.sql";

describe("migration du lot S1", () => {
  it("n'ajoute que des colonnes et des index, une instruction à la fois, puis refait la vue", () => {
    expect(instructions(S1).slice(0, -1)).toEqual([
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `publique` tinyint(1) NOT NULL DEFAULT '0'",
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `publie_le` datetime DEFAULT NULL",
      "ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `publie_par` int DEFAULT NULL",
      "ALTER TABLE `enonces` ADD INDEX IF NOT EXISTS `enonces_publique_idx` (`publique`)",
      "ALTER TABLE `enonces` ADD INDEX IF NOT EXISTS `enonces_objet_ref_idx` (`objet_type`, `objet_ref_id`)",
      "ALTER TABLE `rapprochements_proposes` ADD INDEX IF NOT EXISTS `rapprochements_proposes_cible_idx` (`cible_type`, `cible_id`)",
    ]);
    expect(instructions(S1).at(-1)).toMatch(/^CREATE OR REPLACE VIEW `relations`/);
    expect(instructions(S1).join("\n")).not.toMatch(/\b(INSERT|UPDATE|DELETE|DROP|TRUNCATE)\b/);
  });

  it("la vue : les branches du lot N4d, une seule change", () => {
    const avant = branches(N4D);
    const apres = branches(S1);
    expect(apres).toHaveLength(avant.length);
    const changees = apres.filter((b, i) => b !== avant[i]);
    expect(changees).toHaveLength(1);
    expect(changees[0]).toContain("'porte_sur'");
    expect(changees[0]).toContain("WHEN 'Axe' THEN 'axe' WHEN 'Thème' THEN 'thème'");
    expect(changees[0]).toContain("t.`cible_type` IN ('Taxon', 'Molécule', 'Lieu-période', 'Axe', 'Thème')");
  });

  it("le retour arrière remet la vue du lot N4d, puis retire les index et les colonnes", () => {
    expect(vue(RETOUR)).toBe(vue(N4D));
    expect(instructions(RETOUR).slice(1)).toEqual([
      "ALTER TABLE `rapprochements_proposes` DROP INDEX IF EXISTS `rapprochements_proposes_cible_idx`",
      "ALTER TABLE `enonces` DROP INDEX IF EXISTS `enonces_objet_ref_idx`",
      "ALTER TABLE `enonces` DROP INDEX IF EXISTS `enonces_publique_idx`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `publie_par`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `publie_le`",
      "ALTER TABLE `enonces` DROP COLUMN IF EXISTS `publique`",
    ]);
  });

  it("le schéma Drizzle suit", () => {
    const e = getTableConfig(enonces);
    const colonne = (n: string) => e.columns.find(c => c.name === n)!;
    expect([colonne("publique").getSQLType(), colonne("publique").notNull]).toEqual(["boolean", true]);
    expect([colonne("publie_le").getSQLType(), colonne("publie_le").notNull]).toEqual(["datetime", false]);
    expect([colonne("publie_par").getSQLType(), colonne("publie_par").notNull]).toEqual(["int", false]);
    expect(e.indexes.map(i => i.config.name)).toEqual(expect.arrayContaining(["enonces_publique_idx", "enonces_objet_ref_idx"]));
    expect(getTableConfig(rapprochementsProposes).indexes.map(i => i.config.name)).toContain("rapprochements_proposes_cible_idx");
  });
});
