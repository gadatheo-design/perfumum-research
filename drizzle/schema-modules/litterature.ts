/**
 * Lot L3 : liens automatiques de la littérature, d'après le pilote.
 *
 * Ces tables sont créées par une migration explicite :
 *   deploy/schema/migrations/2026-12-12-lot-l3-liens-litterature.sql
 * (retour arrière : …-retour.sql). Ce module les décrit pour le typage ;
 * server/litterature-migration.test.ts vérifie qu'il suit le SQL colonne par
 * colonne. Aucune clé étrangère vers une table existante.
 */
import { char, decimal, index, int, json, mysqlTable, text, timestamp, tinyint, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const litteratureLots = mysqlTable("litterature_lots", {
  id: int("id").autoincrement().primaryKey(),
  nature: varchar("nature", { length: 30 }).notNull(),
  methode: char("methode", { length: 1 }),
  entiteType: varchar("entite_type", { length: 20 }),
  entiteId: int("entite_id"),
  etat: varchar("etat", { length: 20 }).notNull(),
  comptes: json("comptes"),
  coutUsd: decimal("cout_usd", { precision: 10, scale: 4 }).default("0.0000").notNull(),
  appelsOpenalex: int("appels_openalex").default(0).notNull(),
  note: text("note"),
  creePar: int("cree_par"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  finiLe: timestamp("fini_le"),
}, table => ({
  natureIdx: index("litterature_lots_nature_idx").on(table.nature, table.creeLe),
}));

export const litteratureLotJournal = mysqlTable("litterature_lot_journal", {
  id: int("id").autoincrement().primaryKey(),
  lotId: int("lot_id").notNull().references(() => litteratureLots.id),
  rang: int("rang").notNull(),
  action: varchar("action", { length: 30 }).notNull(),
  objet: varchar("objet", { length: 30 }).notNull(),
  cle: varchar("cle", { length: 191 }),
  detail: text("detail"),
}, table => ({
  lotIdx: index("litterature_lot_journal_lot_idx").on(table.lotId, table.rang),
}));

export const litteratureLiens = mysqlTable("litterature_liens", {
  id: int("id").autoincrement().primaryKey(),
  entiteType: varchar("entite_type", { length: 20 }).notNull(),
  entiteId: int("entite_id").notNull(),
  entiteId2: int("entite_id2").default(0).notNull(),
  bibliographyEntryId: int("bibliography_entry_id").notNull(),
  methode: char("methode", { length: 1 }).notNull(),
  source: varchar("source", { length: 20 }).notNull(),
  relation: varchar("relation", { length: 30 }).notNull(),
  extrait: text("extrait"),
  position: varchar("position", { length: 60 }),
  autresEntites: text("autres_entites"),
  accesOuvert: tinyint("acces_ouvert"),
  licence: varchar("licence", { length: 100 }),
  plantId: int("plant_id"),
  moleculeId: int("molecule_id"),
  coupleCree: tinyint("couple_cree").default(0).notNull(),
  referenceWikidata: varchar("reference_wikidata", { length: 20 }),
  statut: varchar("statut", { length: 20 }).notNull(),
  motif: varchar("motif", { length: 100 }),
  detail: text("detail"),
  lotId: int("lot_id").notNull().references(() => litteratureLots.id),
  coutUsd: decimal("cout_usd", { precision: 10, scale: 6 }).default("0.000000").notNull(),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le"),
  modifiePar: int("modifie_par"),
}, table => ({
  uq: uniqueIndex("litterature_liens_uq").on(table.entiteType, table.entiteId, table.entiteId2, table.bibliographyEntryId, table.methode),
  entiteIdx: index("litterature_liens_entite_idx").on(table.entiteType, table.entiteId, table.statut),
  /** Lot I1 : les couples lus depuis leur second côté (les plantes d'une molécule). */
  entite2Idx: index("litterature_liens_entite2_idx").on(table.entiteType, table.entiteId2),
  planteIdx: index("litterature_liens_plante_idx").on(table.plantId, table.methode),
  moleculeIdx: index("litterature_liens_molecule_idx").on(table.moleculeId, table.methode),
  ficheIdx: index("litterature_liens_fiche_idx").on(table.bibliographyEntryId),
  lotIdx: index("litterature_liens_lot_idx").on(table.lotId),
  methodeIdx: index("litterature_liens_methode_idx").on(table.methode, table.statut),
}));

export const litteratureFiches = mysqlTable("litterature_fiches", {
  id: int("id").autoincrement().primaryKey(),
  bibliographyEntryId: int("bibliography_entry_id").notNull(),
  methode: char("methode", { length: 1 }).notNull(),
  lotId: int("lot_id").notNull().references(() => litteratureLots.id),
  doi: varchar("doi", { length: 100 }),
  openalexId: varchar("openalex_id", { length: 20 }),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  entreeUq: uniqueIndex("litterature_fiches_entree_uq").on(table.bibliographyEntryId),
  lotIdx: index("litterature_fiches_lot_idx").on(table.lotId),
}));

export const litteratureLotusLectures = mysqlTable("litterature_lotus_lectures", {
  id: int("id").autoincrement().primaryKey(),
  lotId: int("lot_id").notNull().references(() => litteratureLots.id),
  plantId: int("plant_id").notNull(),
  planteQid: varchar("plante_qid", { length: 20 }).notNull(),
  etat: varchar("etat", { length: 20 }).notNull(),
  enonces: int("enonces").default(0).notNull(),
  erreur: varchar("erreur", { length: 500 }),
  luLe: timestamp("lu_le").defaultNow().notNull(),
}, table => ({
  uq: uniqueIndex("litterature_lotus_lectures_uq").on(table.lotId, table.plantId),
}));

export const litteratureLotusEnonces = mysqlTable("litterature_lotus_enonces", {
  id: int("id").autoincrement().primaryKey(),
  lotId: int("lot_id").notNull().references(() => litteratureLots.id),
  plantId: int("plant_id").notNull(),
  composeQid: varchar("compose_qid", { length: 20 }).notNull(),
  composeNom: varchar("compose_nom", { length: 255 }),
  inchikey: varchar("inchikey", { length: 30 }),
  referenceQid: varchar("reference_qid", { length: 20 }).default("").notNull(),
  doi: varchar("doi", { length: 100 }),
  titre: varchar("titre", { length: 500 }),
  annee: int("annee"),
  moleculeId: int("molecule_id").notNull(),
  rapprochePar: varchar("rapproche_par", { length: 30 }).notNull(),
}, table => ({
  uq: uniqueIndex("litterature_lotus_enonces_uq").on(table.lotId, table.plantId, table.composeQid, table.referenceQid, table.moleculeId),
  moleculeIdx: index("litterature_lotus_enonces_molecule_idx").on(table.lotId, table.moleculeId),
}));

export const litteratureFile = mysqlTable("litterature_file", {
  id: int("id").autoincrement().primaryKey(),
  entiteType: varchar("entite_type", { length: 20 }).notNull(),
  entiteId: int("entite_id").notNull(),
  rang: int("rang").notNull(),
  origine: varchar("origine", { length: 30 }).notNull(),
  etat: varchar("etat", { length: 20 }).default("en attente").notNull(),
  lotId: int("lot_id"),
  coutUsd: decimal("cout_usd", { precision: 10, scale: 4 }).default("0.0000").notNull(),
  note: varchar("note", { length: 500 }),
  ajouteLe: timestamp("ajoute_le").defaultNow().notNull(),
  traiteLe: timestamp("traite_le"),
}, table => ({
  entiteUq: uniqueIndex("litterature_file_entite_uq").on(table.entiteType, table.entiteId),
  rangIdx: index("litterature_file_rang_idx").on(table.etat, table.rang),
}));

export const litteratureReglages = mysqlTable("litterature_reglages", {
  cle: varchar("cle", { length: 64 }).primaryKey(),
  valeur: varchar("valeur", { length: 255 }).notNull(),
  modifiePar: int("modifie_par"),
  modifieLe: timestamp("modifie_le").defaultNow().notNull(),
});

export const litteratureJugements = mysqlTable("litterature_jugements", {
  id: int("id").autoincrement().primaryKey(),
  lienId: int("lien_id").notNull().references(() => litteratureLiens.id),
  methode: char("methode", { length: 1 }).notNull(),
  juste: tinyint("juste").notNull(),
  note: varchar("note", { length: 500 }),
  jugePar: int("juge_par"),
  jugeLe: timestamp("juge_le").defaultNow().notNull(),
}, table => ({
  lienUq: uniqueIndex("litterature_jugements_lien_uq").on(table.lienId),
  methodeIdx: index("litterature_jugements_methode_idx").on(table.methode),
}));
