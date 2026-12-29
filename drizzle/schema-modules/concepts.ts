/**
 * Lot V1 : le vocabulaire du projet. Tables créées par
 * deploy/schema/migrations/2026-12-30-lot-v1-vocabulaire.sql ; ce module les décrit pour le typage.
 */
import { char, index, int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const concepts = mysqlTable("concepts", {
  id: int("id").autoincrement().primaryKey(),
  /** Permanente : elle fait l'adresse de la page et l'URI de l'export. */
  cle: varchar("cle", { length: 100 }).notNull(),
  definition: text("definition"),
  definitionSource: varchar("definition_source", { length: 191 }),
  note: text("note"),
  categorie: varchar("categorie", { length: 100 }),
  statut: mysqlEnum("statut", ["brouillon", "publié", "retiré"]).notNull().default("brouillon"),
  remplacePar: varchar("remplace_par", { length: 100 }),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  cleUq: uniqueIndex("concepts_cle_uq").on(table.cle),
}));

export const conceptLibelles = mysqlTable("concept_libelles", {
  id: int("id").autoincrement().primaryKey(),
  conceptId: int("concept_id").notNull(),
  forme: varchar("forme", { length: 255 }).notNull(),
  /** Vide : non renseignée. */
  langue: varchar("langue", { length: 20 }),
  genre: mysqlEnum("genre", ["préféré", "synonyme", "caché"]).notNull(),
  source: varchar("source", { length: 191 }),
}, table => ({
  conceptIdx: index("concept_libelles_concept_idx").on(table.conceptId),
}));

export const conceptLiens = mysqlTable("concept_liens", {
  id: int("id").autoincrement().primaryKey(),
  conceptId: int("concept_id").notNull(),
  type: mysqlEnum("type", ["plus_large", "associé", "alignement_exact", "alignement_proche", "alignement_plus_large"]).notNull(),
  cibleConceptId: int("cible_concept_id"),
  cibleUri: varchar("cible_uri", { length: 500 }),
  provenance: mysqlEnum("provenance", ["V", "N", "L", "B", "H", "P", "D"]).notNull(),
  origine: varchar("origine", { length: 50 }).notNull(),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  conceptIdx: index("concept_liens_concept_idx").on(table.conceptId),
  cibleIdx: index("concept_liens_cible_idx").on(table.cibleConceptId),
}));

export const conceptOrigines = mysqlTable("concept_origines", {
  id: int("id").autoincrement().primaryKey(),
  conceptId: int("concept_id").notNull(),
  tableNom: varchar("table_nom", { length: 64 }).notNull(),
  ligneId: int("ligne_id").notNull(),
  empreinte: char("empreinte", { length: 40 }).notNull(),
}, table => ({
  ligneUq: uniqueIndex("concept_origines_ligne_uq").on(table.tableNom, table.ligneId),
  conceptIdx: index("concept_origines_concept_idx").on(table.conceptId),
}));
