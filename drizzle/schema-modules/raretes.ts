/**
 * Lot N4d : les fiches RAR (aromatic_rarities) et leurs mentions de molécules, tirées des notes
 * de Ted ; les fiches RAR cachées du site public.
 *
 * Ces tables sont créées par une migration explicite :
 *   deploy/schema/migrations/2026-12-21-lot-n4d-raretes.sql
 * (retour arrière : …-retour.sql). Ce module les décrit pour le typage ;
 * server/sources-n4d-migration.test.ts vérifie qu'il suit le SQL colonne par colonne.
 * Aucune clé étrangère vers une table existante (deploy/nettoyage/references.json les décrit).
 */
import { index, int, json, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
import { PROVENANCES } from "../../shared/provenance";

/** Une molécule mentionnée par une fiche RAR : reliée (molecule_id) ou nommée seulement (« à relier »). */
export const rareteMolecules = mysqlTable("rarete_molecules", {
  id: int("id").autoincrement().primaryKey(),
  cle: varchar("cle", { length: 191 }).notNull(),
  aromaticRarityId: int("aromatic_rarity_id").notNull(),
  moleculeId: int("molecule_id"),
  moleculeTexte: varchar("molecule_texte", { length: 500 }),
  marqueurBrut: text("marqueur_brut"),
  type: varchar("type", { length: 100 }),
  commentaire: text("commentaire"),
  aRegarder: text("a_regarder"),
  etiquettes: json("etiquettes"),
  /** N : écrit par Ted (import de ses notes). */
  provenance: mysqlEnum("provenance", PROVENANCES).default("N").notNull(),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  cleUq: uniqueIndex("rarete_molecules_cle_uq").on(table.cle),
  rareteIdx: index("rarete_molecules_rarete_idx").on(table.aromaticRarityId),
  moleculeIdx: index("rarete_molecules_molecule_idx").on(table.moleculeId),
}));

/** Une fiche RAR cachée de toute réponse publique (server/db/raretesMasquees.ts) : « fiche à compléter ». */
export const raretesMasquees = mysqlTable("raretes_masquees", {
  aromaticRarityId: int("aromatic_rarity_id").primaryKey(),
  raison: text("raison").notNull(),
  origine: varchar("origine", { length: 100 }).notNull(),
  masqueeLe: timestamp("masquee_le").defaultNow().notNull(),
});
