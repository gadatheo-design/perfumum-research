/**
 * Lot N4d : la migration du 21.12, lue sans base.
 *
 * - deux tables nouvelles : rarete_molecules (mentions de molécules des fiches RAR, provenance
 *   « N » par défaut, clé unique) et raretes_masquees (sur le modèle de plantes_masquees) ;
 * - aucune clé étrangère vers les tables du site, aucune écriture de données ;
 * - la vue relations : celle du lot N4, branche par branche, plus une branche « rareté mentionne
 *   molécule » limitée aux mentions reliées ;
 * - le retour remet la vue du lot N4 telle quelle, puis retire les deux tables, et rien d'autre ;
 * - le schéma Drizzle suit le SQL colonne par colonne.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { getTableConfig } from "drizzle-orm/mysql-core";
import { rareteMolecules, raretesMasquees } from "../drizzle/schema-modules/raretes";
import { PROVENANCES, STATUT_DE_PROVENANCE } from "../shared/provenance";

const DOSSIER = path.resolve(import.meta.dirname, "../deploy/schema/migrations");
const MIGRATION = path.join(DOSSIER, "2026-12-21-lot-n4d-raretes.sql");
const RETOUR = path.join(DOSSIER, "2026-12-21-lot-n4d-raretes-retour.sql");
const MIGRATION_N4 = path.join(DOSSIER, "2026-12-20-lot-n4-relations.sql");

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
const vueDe = (f: string) => instructions(f).find(i => i.startsWith("CREATE OR REPLACE VIEW `relations`"))!;
const branches = (vue: string) => vue.slice(vue.indexOf(" AS\n") + 4).split(/\nUNION ALL\n/).map(b => b.trim());

/** Les colonnes d'un CREATE TABLE : nom → définition. */
function colonnes(f: string, table: string): Map<string, string> {
  const creation = instructions(f).find(i => i.startsWith("CREATE TABLE IF NOT EXISTS `" + table + "`"));
  if (!creation) throw new Error(`${table} : pas de CREATE TABLE`);
  return new Map(
    [...creation.matchAll(/^\s{2}`([a-z_]+)` (.+?),?$/gm)].map(m => [m[1], m[2]] as [string, string])
  );
}

describe("migration du lot N4d", () => {
  it("existe, avec son retour arrière", () => {
    expect(fs.existsSync(MIGRATION)).toBe(true);
    expect(fs.existsSync(RETOUR)).toBe(true);
  });

  it("crée rarete_molecules : les colonnes du brief, provenance « N » par défaut, clé unique", () => {
    const c = colonnes(MIGRATION, "rarete_molecules");
    expect([...c.keys()]).toEqual([
      "id", "cle", "aromatic_rarity_id", "molecule_id", "molecule_texte", "marqueur_brut", "type", "commentaire",
      "a_regarder", "etiquettes", "provenance", "import_id", "cree_le", "modifie_le",
    ]);
    expect(c.get("aromatic_rarity_id")).toBe("int NOT NULL");
    expect(c.get("molecule_id")).toBe("int DEFAULT NULL");
    expect(c.get("etiquettes")).toBe("json DEFAULT NULL");
    const provenance = c.get("provenance")!;
    expect([...provenance.matchAll(/'([^']*)'/g)].map(m => m[1])).toEqual([...PROVENANCES, "N"]);
    expect(provenance).toMatch(/NOT NULL DEFAULT 'N'$/);
    const sql = sansCommentaires(MIGRATION);
    expect(sql).toMatch(/UNIQUE KEY `rarete_molecules_cle_uq` \(`cle`\)/);
    expect(sql).toMatch(/KEY `rarete_molecules_rarete_idx` \(`aromatic_rarity_id`\)/);
    expect(sql).toMatch(/KEY `rarete_molecules_molecule_idx` \(`molecule_id`\)/);
  });

  it("crée raretes_masquees sur le modèle de plantes_masquees", () => {
    const c = colonnes(MIGRATION, "raretes_masquees");
    expect([...c.entries()]).toEqual([
      ["aromatic_rarity_id", "int NOT NULL"],
      ["raison", "text NOT NULL"],
      ["origine", "varchar(100) NOT NULL"],
      ["masquee_le", "timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP"],
    ]);
    expect(sansCommentaires(MIGRATION)).toMatch(/PRIMARY KEY \(`aromatic_rarity_id`\)/);
  });

  it("ni clé étrangère, ni écriture de données", () => {
    const sql = sansCommentaires(MIGRATION);
    expect(sql).not.toMatch(/FOREIGN KEY|REFERENCES/i);
    // « ON UPDATE CURRENT_TIMESTAMP » (modifie_le) n'est pas une écriture.
    expect(sql.replace(/ON UPDATE CURRENT_TIMESTAMP/g, "")).not.toMatch(/\b(DELETE|UPDATE|INSERT|DROP|TRUNCATE|ALTER)\b/i);
    expect(instructions(MIGRATION).filter(i => !/^(CREATE TABLE IF NOT EXISTS|CREATE OR REPLACE VIEW)/.test(i))).toEqual([]);
  });

  it("la vue : celle du lot N4, plus une branche « rareté mentionne molécule » pour les mentions reliées", () => {
    const n4 = branches(vueDe(MIGRATION_N4));
    const n4d = branches(vueDe(MIGRATION));
    expect(n4d.slice(0, n4.length)).toEqual(n4);
    expect(n4d).toHaveLength(n4.length + 1);
    const derniere = n4d[n4d.length - 1];
    expect(derniere).toMatch(/^SELECT 'rareté', t\.`aromatic_rarity_id`, 'mentionne', 'molécule', t\.`molecule_id`,/);
    expect(derniere).toMatch(/CAST\(t\.`provenance` AS CHAR\(1\)\) COLLATE utf8mb4_bin/);
    expect(derniere).toMatch(/'rarete_molecules', CAST\(t\.`id` AS CHAR\)\n\s*FROM `rarete_molecules` t\n\s*WHERE t\.`molecule_id` IS NOT NULL$/);
    const elt = derniere.split("\n").find(l => l.includes("ELT(FIELD(")) ?? "";
    const chaines = [...elt.matchAll(/'([^']*)'/g)].map(m => m[1]);
    expect(chaines).toEqual([...PROVENANCES, ...PROVENANCES.map(p => STATUT_DE_PROVENANCE[p])]);
    // Les colonnes de la vue ne changent pas.
    const entete = (f: string) => /VIEW `relations` \(([^)]*)\)/.exec(vueDe(f))![1];
    expect(entete(MIGRATION)).toBe(entete(MIGRATION_N4));
  });

  it("le retour remet la vue du lot N4 telle quelle, puis retire les deux tables, et rien d'autre", () => {
    expect(vueDe(RETOUR)).toBe(vueDe(MIGRATION_N4));
    const autres = instructions(RETOUR).filter(i => !i.startsWith("CREATE OR REPLACE VIEW `relations`"));
    expect(autres).toEqual(["DROP TABLE IF EXISTS `raretes_masquees`", "DROP TABLE IF EXISTS `rarete_molecules`"]);
    // La vue d'abord : sans elle, retirer rarete_molecules laisserait une vue qui la lit.
    const texte = sansCommentaires(RETOUR);
    expect(texte.indexOf("CREATE OR REPLACE VIEW")).toBeLessThan(texte.indexOf("DROP TABLE"));
  });

  it("le schéma Drizzle suit le SQL", () => {
    for (const [table, nom] of [[rareteMolecules, "rarete_molecules"], [raretesMasquees, "raretes_masquees"]] as const) {
      const config = getTableConfig(table);
      expect(config.name).toBe(nom);
      const sql = colonnes(MIGRATION, nom);
      expect(config.columns.map(c => c.name)).toEqual([...sql.keys()]);
      for (const c of config.columns) {
        expect(c.notNull, `${nom}.${c.name}`).toBe(/NOT NULL/.test(sql.get(c.name)!));
      }
    }
    const provenance = getTableConfig(rareteMolecules).columns.find(c => c.name === "provenance") as unknown as { enumValues: string[]; default: unknown };
    expect(provenance.enumValues).toEqual([...PROVENANCES]);
    expect(provenance.default).toBe("N");
    expect(fs.readFileSync(path.resolve(import.meta.dirname, "../drizzle/schema.ts"), "utf8")).toContain('export * from "./schema-modules/raretes";');
  });
});
