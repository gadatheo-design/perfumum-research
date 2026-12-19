/**
 * Lot N2 (identités) : fusions, clés des fiches créées, rattachements ; lot N3d :
 * plantes masquées.
 *
 * Ces tables sont créées par des migrations explicites :
 *   deploy/schema/migrations/2026-12-15-lot-n2-identites.sql
 *   deploy/schema/migrations/2026-12-19-lot-n3d-categories.sql
 * (retour arrière : …-retour.sql). Ce module les décrit pour le typage ;
 * server/nettoyage-n2-migration.test.ts et server/nettoyage-n3d-migration.test.ts
 * vérifient qu'il suit le SQL colonne par colonne.
 */
import { index, int, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const fusions = mysqlTable("fusions", {
  id: int("id").autoincrement().primaryKey(),
  tableNom: varchar("table_nom", { length: 64 }).notNull(),
  gardeId: int("garde_id").notNull(),
  absorbeId: int("absorbe_id").notNull(),
  raison: text("raison").notNull(),
  origine: varchar("origine", { length: 100 }).notNull(),
  fusionneLe: timestamp("fusionne_le").defaultNow().notNull(),
}, table => ({
  absorbeUq: uniqueIndex("fusions_absorbe_uq").on(table.tableNom, table.absorbeId),
  gardeIdx: index("fusions_garde_idx").on(table.tableNom, table.gardeId),
}));

export const nettoyageCles = mysqlTable("nettoyage_cles", {
  cle: varchar("cle", { length: 20 }).primaryKey(),
  tableNom: varchar("table_nom", { length: 64 }).notNull(),
  ligneId: int("ligne_id").notNull(),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  ligneIdx: index("nettoyage_cles_ligne_idx").on(table.tableNom, table.ligneId),
}));

export const planteRattachements = mysqlTable("plante_rattachements", {
  id: int("id").autoincrement().primaryKey(),
  plantId: int("plant_id").notNull(),
  especeId: int("espece_id").notNull(),
  type: varchar("type", { length: 20 }).notNull(),
  raison: text("raison"),
  origine: varchar("origine", { length: 100 }).notNull(),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  planteUq: uniqueIndex("plante_rattachements_plante_uq").on(table.plantId),
  especeIdx: index("plante_rattachements_espece_idx").on(table.especeId),
}));

/** Lot N3d (C10) : une plante masquée de toute réponse publique (server/db/plantesMasquees.ts). */
export const plantesMasquees = mysqlTable("plantes_masquees", {
  plantId: int("plant_id").primaryKey(),
  raison: text("raison").notNull(),
  origine: varchar("origine", { length: 100 }).notNull(),
  masqueeLe: timestamp("masquee_le").defaultNow().notNull(),
});
