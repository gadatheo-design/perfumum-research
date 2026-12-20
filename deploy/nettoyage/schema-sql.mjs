/**
 * Lot N1 : lit la structure des tables dans les fichiers de schéma du dépôt
 * (deploy/schema/schema-2026-11-14.sql, puis les migrations de
 * deploy/schema/migrations/, sans les fichiers « -retour.sql »), sans base.
 *
 * Sert à fabriquer et à vérifier la carte des références
 * (tools/carte-des-references.ts, server/nettoyage-carte.test.ts).
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

export const SCHEMA_DE_BASE = "deploy/schema/schema-2026-11-14.sql";
export const DOSSIER_MIGRATIONS = "deploy/schema/migrations";

/** Fichiers de schéma, dans l'ordre où la base de test les joue. */
export function fichiersDeSchema(racine) {
  const migrations = readdirSync(path.join(racine, DOSSIER_MIGRATIONS))
    .filter(f => f.endsWith(".sql") && !f.endsWith("-retour.sql"))
    .sort()
    .map(f => path.join(DOSSIER_MIGRATIONS, f));
  return [SCHEMA_DE_BASE, ...migrations];
}

/**
 * Tables lues dans un texte SQL : { nom, colonnes: [{nom, type, nulle}],
 * primaire: [..], uniques: [[..]], etrangeres: [{colonne, table, cible}] }.
 */
export function lireTables(sql) {
  const tables = new Map();
  const re = /CREATE TABLE (?:IF NOT EXISTS )?`([^`]+)` \(\n([\s\S]*?)\n\)[^;]*;/g;
  let m;
  while ((m = re.exec(sql))) {
    const table = { nom: m[1], colonnes: [], primaire: [], uniques: [], etrangeres: [] };
    for (const brute of m[2].split("\n")) {
      const ligne = brute.trim();
      const col = /^`([^`]+)` ([a-z]+(?:\([^)]*\))?(?: unsigned)?)(.*)$/.exec(ligne);
      if (col) {
        table.colonnes.push({ nom: col[1], type: col[2].toLowerCase(), nulle: !/\bNOT NULL\b/.test(col[3]) });
        continue;
      }
      const cols = s => [...s.matchAll(/`([^`]+)`/g)].map(x => x[1]);
      const pk = /^PRIMARY KEY \(([^)]*)\)/.exec(ligne);
      if (pk) table.primaire = cols(pk[1]);
      const uq = /^UNIQUE KEY `[^`]+` \(([^)]*)\)/.exec(ligne);
      if (uq) table.uniques.push(cols(uq[1]));
      const fk = /FOREIGN KEY \(`([^`]+)`\) REFERENCES `([^`]+)` \(`([^`]+)`\)/.exec(ligne);
      if (fk) table.etrangeres.push({ colonne: fk[1], table: fk[2], cible: fk[3] });
    }
    tables.set(table.nom, table);
  }
  return tables;
}

/**
 * Colonnes ajoutées ou changées par une migration (lot N4 : provenance, plants.nature,
 * lieux_periodes.parent_id, colonnes d'identifiants de pyrolysis_transformations) :
 * « ALTER TABLE `t` ADD COLUMN [IF NOT EXISTS] `c` type … ; » et « ALTER TABLE `t` MODIFY `c` type … ; ».
 * Les tables sont prises dans `tables`, dans l'ordre où la base de test joue les fichiers.
 */
export function appliquerModifications(tables, sql) {
  const re = /ALTER TABLE `([^`]+)` (ADD COLUMN(?: IF NOT EXISTS)?|MODIFY(?: COLUMN)?) `([^`]+)` ([a-z]+(?:\([^)]*\))?(?: unsigned)?)([^;]*);/g;
  let m;
  while ((m = re.exec(sql))) {
    const table = tables.get(m[1]);
    if (!table) continue;
    const colonne = { nom: m[3], type: m[4].toLowerCase(), nulle: !/\bNOT NULL\b/.test(m[5]) };
    const i = table.colonnes.findIndex(c => c.nom === colonne.nom);
    if (i >= 0) table.colonnes[i] = colonne;
    else if (m[2].startsWith("ADD")) table.colonnes.push(colonne);
  }
  return tables;
}

/** Toutes les tables du schéma du dépôt (schéma de base, puis migrations). */
export function tablesDuDepot(racine) {
  const toutes = new Map();
  for (const f of fichiersDeSchema(racine)) {
    const sql = readFileSync(path.join(racine, f), "utf8");
    for (const [nom, t] of lireTables(sql)) toutes.set(nom, t);
    appliquerModifications(toutes, sql);
  }
  return toutes;
}
