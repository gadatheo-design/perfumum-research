/**
 * Lot N1, étape 0 : la carte des références (deploy/nettoyage/references.json)
 * et la liste des tables lues (docs/donnees/tables-lues-par-main.tsv), sans base.
 *
 * - les deux fichiers sont à jour de leurs outils ;
 * - toute colonne du schéma qui, par son nom, peut désigner une fiche (plante,
 *   molécule, recette, matière, article, tabac, terroir, tradition) est dans
 *   la carte, ou écartée avec sa raison ;
 * - les tables nommées par le brief y sont ;
 * - la carte humaine (docs/donnees/carte-des-references.md) nomme chaque
 *   référence de la carte.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { texteDeLaCarte, FICHIER as CARTE } from "../tools/carte-des-references";
import { fabriquer as tablesLues, FICHIER as TABLES_LUES } from "../tools/tables-lues";
// @ts-expect-error — module .mjs sans déclarations de types
import { tablesDuDepot } from "../deploy/nettoyage/schema-sql.mjs";

const racine = path.resolve(import.meta.dirname, "..");
const lire = (f: string) => readFileSync(path.join(racine, f), "utf8");
type Ref = { genre: string; table: string; colonne?: string; colonneId?: string; colonneType?: string; cible?: string; action: string; categorie: string };
const carte = JSON.parse(lire(CARTE)) as {
  references: Ref[];
  horsCarte: Array<{ table: string; colonne: string }>;
  codesInternes: Array<{ table: string; colonne: string }>;
  doublons: Array<{ table: string; cle: string[]; symetrique: boolean }>;
};
const tables = tablesDuDepot(racine) as Map<string, { colonnes: Array<{ nom: string; type: string }> }>;

const dansLaCarte = new Set<string>();
for (const r of carte.references) {
  if (r.colonne) dansLaCarte.add(`${r.table}.${r.colonne}`);
  if (r.colonneId) dansLaCarte.add(`${r.table}.${r.colonneId}`);
}
const ecartees = new Set([...carte.horsCarte, ...carte.codesInternes].map(x => `${x.table}.${x.colonne}`));

describe("carte des références", () => {
  it("references.json est à jour (pnpm carte-des-references)", () => {
    expect(lire(CARTE)).toBe(texteDeLaCarte());
  });

  it("tables-lues-par-main.tsv est à jour (pnpm tables-lues)", () => {
    expect(lire(TABLES_LUES)).toBe(tablesLues());
  });

  it("toute colonne entière qui peut désigner une fiche est dans la carte ou écartée", () => {
    const oubliees: string[] = [];
    for (const [t, table] of tables) {
      for (const c of table.colonnes) {
        if (!/int/.test(c.type)) continue;
        if (!/(molec|plant|recet|recipe|raw_?mat|biblio|tabac|terroir|civilis|terpene)/i.test(c.nom)) continue;
        if (!/(_id|Id|_terroir)$/.test(c.nom)) continue;
        const k = `${t}.${c.nom}`;
        if (!dansLaCarte.has(k) && !ecartees.has(k)) oubliees.push(k);
      }
    }
    expect(oubliees).toEqual([]);
  });

  it("toute colonne « …_ids » est dans la carte (identifiants rangés en texte) ou écartée", () => {
    const oubliees: string[] = [];
    for (const [t, table] of tables) {
      for (const c of table.colonnes) {
        if (!/_ids$/.test(c.nom)) continue;
        const k = `${t}.${c.nom}`;
        if (!dansLaCarte.has(k) && !ecartees.has(k)) oubliees.push(k);
      }
    }
    expect(oubliees).toEqual([]);
  });

  it("tout couple « type + identifiant d'entité » est dans la carte ou écarté", () => {
    const oubliees: string[] = [];
    for (const [t, table] of tables) {
      const noms = new Set(table.colonnes.map(c => c.nom));
      for (const c of table.colonnes) {
        const m = /^(.*(?:entity|entite))_type$/.exec(c.nom);
        if (!m) continue;
        const id = [`${m[1]}_id`].find(x => noms.has(x));
        if (id && !dansLaCarte.has(`${t}.${id}`) && !ecartees.has(`${t}.${id}`)) oubliees.push(`${t}.${id}`);
      }
    }
    expect(oubliees).toEqual([]);
  });

  it("les tables du brief y sont, et les colonnes à code interne n'y sont pas", () => {
    for (const t of ["pyrfume_olfactory_descriptors", "molecules_recettes", "bibliography_entity_links", "molecule_analytical_methods", "citations", "tps_molecule_links"]) {
      expect(carte.references.some(r => r.table === t && r.action === "retirer"), t).toBe(true);
    }
    for (const k of ["lost_molecules.molecule_id", "lost_molecules.linked_molecule_id", "biotech_molecules.molecule_id"]) {
      expect(dansLaCarte.has(k), k).toBe(false);
      expect(ecartees.has(k), k).toBe(true);
    }
    for (const t of ["citations", "olfactive_emissions", "descriptor_molecule_links", "molecule_plant_sources", "descriptor_plant_links", "raw_material_molecules", "molecule_synergies"]) {
      expect(carte.doublons.some(d => d.table === t), t).toBe(true);
    }
    expect(carte.doublons.find(d => d.table === "molecule_synergies")?.symetrique).toBe(true);
  });

  it("les journaux et les tables de travail des lots L2 et L3 ne sont jamais à retirer", () => {
    const touchees = carte.references.filter(
      r => r.action !== "compter" && (r.table === "analytics_events" || r.table === "archive_valeurs" || /^(sources_|litterature_)/.test(r.table))
    );
    expect(touchees).toEqual([]);
    expect(carte.doublons.filter(d => /^(sources_|litterature_)|^analytics_events$|^plant_molecules$/.test(d.table))).toEqual([]);
  });

  it("la carte humaine nomme chaque référence", () => {
    const md = lire("docs/donnees/carte-des-references.md");
    const absentes = [...dansLaCarte].filter(k => !md.includes(`\`${k}\``));
    expect(absentes).toEqual([]);
  });

  it("aucune donnée de la base ni adresse dans les fichiers du lot (dépôt public)", () => {
    const fichiers = [
      ...readdirSync(path.join(racine, "deploy/nettoyage"), { recursive: true, withFileTypes: true })
        .filter(f => f.isFile())
        .map(f => path.relative(racine, path.join(f.parentPath, f.name))),
      "server/nettoyage-base.test.ts",
      "docs/donnees/carte-des-references.md",
    ];
    for (const f of fichiers) {
      const texte = lire(f);
      expect(texte, f).not.toMatch(/mysql:\/\/|tidbcloud|\.render\.com|@[a-z0-9-]+\.[a-z]{2,}/i);
    }
    // La carte ne porte que des noms de tables, de colonnes et de types, et des raisons.
    const valeurs: string[] = [];
    const parcourir = (x: unknown) => {
      if (typeof x === "string") valeurs.push(x);
      else if (Array.isArray(x)) x.forEach(parcourir);
      else if (x && typeof x === "object") Object.values(x).forEach(parcourir);
    };
    parcourir(carte);
    expect(valeurs.filter(v => /https?:/.test(v))).toEqual([]);
  });
});
