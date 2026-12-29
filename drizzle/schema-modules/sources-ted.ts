/**
 * Lot L2 : les sources de Ted (documents de travail, énoncés, termes,
 * lieux-périodes), le journal des imports et l'archive des valeurs remplacées.
 *
 * Ces tables sont créées par une migration explicite :
 *   deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql
 * (retour arrière : …-retour.sql). Ce module les décrit pour le typage ;
 * server/sources-migration.test.ts vérifie qu'il suit le SQL colonne par
 * colonne. Aucune clé étrangère vers une table existante.
 */
import { boolean, date, datetime, decimal, index, int, json, mediumtext, mysqlTable, text, timestamp, tinyint, uniqueIndex, varchar, char } from "drizzle-orm/mysql-core";

export const sourcesImports = mysqlTable("sources_imports", {
  id: int("id").autoincrement().primaryKey(),
  empreinte: char("empreinte", { length: 64 }).notNull(),
  format: varchar("format", { length: 40 }).notNull(),
  paquetCreeLe: varchar("paquet_cree_le", { length: 40 }),
  paquetOrigine: varchar("paquet_origine", { length: 255 }),
  nomFichier: varchar("nom_fichier", { length: 255 }),
  statut: varchar("statut", { length: 20 }).notNull(),
  comptes: json("comptes"),
  appliquePar: int("applique_par"),
  debut: timestamp("debut").defaultNow().notNull(),
  fin: timestamp("fin"),
}, table => ({
  empreinteIdx: index("sources_imports_empreinte_idx").on(table.empreinte),
}));

export const sourcesImportJournal = mysqlTable("sources_import_journal", {
  id: int("id").autoincrement().primaryKey(),
  importId: int("import_id").notNull().references(() => sourcesImports.id),
  rang: int("rang").notNull(),
  action: varchar("action", { length: 20 }).notNull(),
  objet: varchar("objet", { length: 20 }).notNull(),
  cle: varchar("cle", { length: 191 }),
  detail: text("detail"),
}, table => ({
  importIdx: index("sources_import_journal_import_idx").on(table.importId, table.rang),
}));

export const archiveValeurs = mysqlTable("archive_valeurs", {
  id: int("id").autoincrement().primaryKey(),
  tableNom: varchar("table_nom", { length: 64 }).notNull(),
  ligneId: int("ligne_id"),
  ligneCle: varchar("ligne_cle", { length: 191 }),
  valeurs: json("valeurs").notNull(),
  raison: varchar("raison", { length: 255 }).notNull(),
  origine: varchar("origine", { length: 100 }).notNull(),
  importId: int("import_id"),
  archiveLe: timestamp("archive_le").defaultNow().notNull(),
}, table => ({
  ligneIdx: index("archive_valeurs_ligne_idx").on(table.tableNom, table.ligneId),
}));

export const documentsTravail = mysqlTable("documents_travail", {
  id: int("id").autoincrement().primaryKey(),
  notionId: varchar("notion_id", { length: 64 }).notNull(),
  titre: varchar("titre", { length: 500 }).notNull(),
  type: varchar("type", { length: 100 }),
  nature: varchar("nature", { length: 100 }),
  rubrique: varchar("rubrique", { length: 255 }),
  ligneDeLaBase: varchar("ligne_de_la_base", { length: 255 }),
  pourquoi: text("pourquoi"),
  texteMarkdown: mediumtext("texte_markdown"),
  indicesOrigine: json("indices_origine"),
  /** ted | ia | mixte | inconnue ; vide à l'import, Ted le remplit. */
  origine: varchar("origine", { length: 20 }),
  /** Quand l'origine est « ia » ou « mixte » : laquelle. */
  origineIa: varchar("origine_ia", { length: 100 }),
  /** a_classer | integre | exclu */
  statut: varchar("statut", { length: 20 }).notNull().default("a_classer"),
  public: tinyint("public").notNull().default(0),
  paquetOrigine: varchar("paquet_origine", { length: 255 }),
  importId: int("import_id"),
  importeLe: timestamp("importe_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  notionIdUq: uniqueIndex("documents_travail_notion_id_uq").on(table.notionId),
  statutIdx: index("documents_travail_statut_idx").on(table.statut),
}));

export const documentEntreeLiens = mysqlTable("document_entree_liens", {
  id: int("id").autoincrement().primaryKey(),
  documentId: int("document_id").notNull().references(() => documentsTravail.id),
  bibliographyEntryId: int("bibliography_entry_id").notNull(),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  uq: uniqueIndex("document_entree_liens_uq").on(table.documentId, table.bibliographyEntryId),
  entreeIdx: index("document_entree_liens_entree_idx").on(table.bibliographyEntryId),
}));

export const entreesNotion = mysqlTable("entrees_notion", {
  id: int("id").autoincrement().primaryKey(),
  bibliographyEntryId: int("bibliography_entry_id").notNull(),
  clePaquet: varchar("cle_paquet", { length: 20 }),
  methode: varchar("methode", { length: 40 }).notNull(),
  creeeParImport: tinyint("creee_par_import").notNull().default(0),
  /** doi | titre | id_sur_le_site | creation */
  rapprocheePar: varchar("rapprochee_par", { length: 20 }),
  doi: varchar("doi", { length: 255 }),
  titre: varchar("titre", { length: 1000 }),
  auteurs: text("auteurs"),
  annee: int("annee"),
  type: varchar("type", { length: 100 }),
  url: varchar("url", { length: 1000 }),
  origine: varchar("origine", { length: 255 }),
  titreOpenalex: varchar("titre_openalex", { length: 1000 }),
  anneeOpenalex: int("annee_openalex"),
  statutDoi: varchar("statut_doi", { length: 100 }),
  aRegarder: text("a_regarder"),
  idSurLeSite: varchar("id_sur_le_site", { length: 50 }),
  /**
   * Fiche créée par l'import : masquée de toute lecture publique tant que
   * publique = 0 (décision de Ted, 11.12). Sans effet sur une fiche reliée.
   */
  publique: tinyint("publique").notNull().default(0),
  publieeLe: timestamp("publiee_le"),
  publieePar: int("publiee_par"),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  entreeUq: uniqueIndex("entrees_notion_entree_uq").on(table.bibliographyEntryId),
  masqueesIdx: index("entrees_notion_masquees_idx").on(table.creeeParImport, table.publique),
}));

export const enonces = mysqlTable("enonces", {
  id: int("id").autoincrement().primaryKey(),
  cle: varchar("cle", { length: 191 }).notNull(),
  assertion: text("assertion").notNull(),
  sujet: text("sujet"),
  predicat: varchar("predicat", { length: 255 }),
  objet: text("objet"),
  typeRelation: varchar("type_relation", { length: 100 }),
  /** Candidate | Canonique | À vérifier | Rejetée (valeurs de Ted). */
  statut: varchar("statut", { length: 30 }).notNull().default("Candidate"),
  /** Primaire | Secondaire | Tertiaire */
  niveauPreuve: varchar("niveau_preuve", { length: 30 }),
  /** Haute | Moyenne | Basse ; vide pour ce que propose une méthode automatique. */
  confiance: varchar("confiance", { length: 30 }),
  dateVerification: date("date_verification", { mode: "string" }),
  dateVerificationTexte: varchar("date_verification_texte", { length: 100 }),
  justification: text("justification"),
  conditions: text("conditions"),
  mecanisme: text("mecanisme"),
  typeTransformation: varchar("type_transformation", { length: 255 }),
  entreeAvantTransformation: text("entree_avant_transformation"),
  entreeApresTransformation: text("entree_apres_transformation"),
  produitsEmissions: text("produits_emissions"),
  effetOlfactif: text("effet_olfactif"),
  echelle: varchar("echelle", { length: 255 }),
  reversibilite: varchar("reversibilite", { length: 255 }),
  processusCentral: varchar("processus_central", { length: 255 }),
  etiquettes: json("etiquettes"),
  sourcesTexte: text("sources_texte"),
  /** notion | lotus | texte | ia | saisie */
  methode: varchar("methode", { length: 20 }).notNull(),
  /** Entrée | Contexte | Terme | Lieu-période | Taxon | Molécule */
  sujetType: varchar("sujet_type", { length: 20 }),
  sujetRefId: int("sujet_ref_id"),
  objetType: varchar("objet_type", { length: 20 }),
  objetRefId: int("objet_ref_id"),
  sujetSurLeSite: varchar("sujet_sur_le_site", { length: 500 }),
  objetSurLeSite: varchar("objet_sur_le_site", { length: 500 }),
  extrait: text("extrait"),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
  statutModifieLe: timestamp("statut_modifie_le"),
  // Lot S1 (migration 2026-12-24-lot-s1-enonces.sql) : public ou non, le dernier geste et son auteur.
  // publie_par = 0 : la règle du 24.12 ; publique = 0 avec publie_par renseigné : masqué à la main.
  publique: boolean("publique").notNull().default(false),
  publieLe: datetime("publie_le"),
  publiePar: int("publie_par"),
  // Lot I1 (migration 2026-12-28-lot-i1-import.sql) : ce que le paquet en dit.
  /** attesté | déduit | co-mention | calculé | proposé ; une autre valeur est gardée et signalée. */
  natureDuLien: varchar("nature_du_lien", { length: 100 }),
  portee: text("portee"),
  referenceVerifiee: text("reference_verifiee"),
}, table => ({
  cleUq: uniqueIndex("enonces_cle_uq").on(table.cle),
  statutIdx: index("enonces_statut_idx").on(table.statut),
  typeRelationIdx: index("enonces_type_relation_idx").on(table.typeRelation),
  publiqueIdx: index("enonces_publique_idx").on(table.publique),
  objetRefIdx: index("enonces_objet_ref_idx").on(table.objetType, table.objetRefId),
}));

export const enonceDocumentLiens = mysqlTable("enonce_document_liens", {
  id: int("id").autoincrement().primaryKey(),
  enonceId: int("enonce_id").notNull().references(() => enonces.id),
  documentId: int("document_id").notNull().references(() => documentsTravail.id),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  uq: uniqueIndex("enonce_document_liens_uq").on(table.enonceId, table.documentId),
  documentIdx: index("enonce_document_liens_document_idx").on(table.documentId),
}));

export const enonceEntreeLiens = mysqlTable("enonce_entree_liens", {
  id: int("id").autoincrement().primaryKey(),
  enonceId: int("enonce_id").notNull().references(() => enonces.id),
  bibliographyEntryId: int("bibliography_entry_id").notNull(),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  uq: uniqueIndex("enonce_entree_liens_uq").on(table.enonceId, table.bibliographyEntryId),
  entreeIdx: index("enonce_entree_liens_entree_idx").on(table.bibliographyEntryId),
}));

export const termes = mysqlTable("termes", {
  id: int("id").autoincrement().primaryKey(),
  cle: varchar("cle", { length: 191 }).notNull(),
  titre: varchar("titre", { length: 255 }).notNull(),
  type: varchar("type", { length: 100 }),
  statut: varchar("statut", { length: 30 }),
  axes: json("axes"),
  contextes: json("contextes"),
  molecules: json("molecules"),
  resume: text("resume"),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  cleUq: uniqueIndex("termes_cle_uq").on(table.cle),
}));

export const lieuxPeriodes = mysqlTable("lieux_periodes", {
  id: int("id").autoincrement().primaryKey(),
  cle: varchar("cle", { length: 191 }).notNull(),
  nom: varchar("nom", { length: 255 }).notNull(),
  type: varchar("type", { length: 100 }),
  coordonneesTexte: varchar("coordonnees_texte", { length: 255 }),
  latitude: decimal("latitude", { precision: 10, scale: 7 }),
  longitude: decimal("longitude", { precision: 10, scale: 7 }),
  debutTexte: varchar("debut_texte", { length: 100 }),
  debutAnnee: int("debut_annee"),
  finTexte: varchar("fin_texte", { length: 100 }),
  finAnnee: int("fin_annee"),
  echelle: varchar("echelle", { length: 100 }),
  etiquettes: json("etiquettes"),
  resume: text("resume"),
  importId: int("import_id"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
  // Le lieu-période qui contient celui-ci (lot N4a, 1.2 g ; migration 2026-12-20-lot-n4-relations.sql).
  // L'import des notes de Ted ne l'écrit jamais.
  parentId: int("parent_id"),
}, table => ({
  cleUq: uniqueIndex("lieux_periodes_cle_uq").on(table.cle),
  parentIdx: index("lieux_periodes_parent_idx").on(table.parentId),
}));

export const themeAxe = mysqlTable("theme_axe", {
  id: int("id").autoincrement().primaryKey(),
  thematicAxisId: int("thematic_axis_id").notNull(),
  researchAxisId: int("research_axis_id").notNull(),
  source: varchar("source", { length: 255 }),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
  modifieLe: timestamp("modifie_le").defaultNow().onUpdateNow().notNull(),
}, table => ({
  themeUq: uniqueIndex("theme_axe_theme_uq").on(table.thematicAxisId),
  axeIdx: index("theme_axe_axe_idx").on(table.researchAxisId),
}));

export const rapprochementsProposes = mysqlTable("rapprochements_proposes", {
  id: int("id").autoincrement().primaryKey(),
  /** enonces | bibliography_entries */
  objetTable: varchar("objet_table", { length: 40 }).notNull(),
  objetId: int("objet_id").notNull(),
  /** sujet | objet | doi ; lot S1 : contexte (axe, thème, lieu-période), appui (article) */
  champ: varchar("champ", { length: 20 }).notNull(),
  /** Entrée | Contexte | Terme | Lieu-période | Taxon | Molécule | DOI ; lot S1 : Axe | Thème | Article */
  cibleType: varchar("cible_type", { length: 20 }).notNull(),
  cibleId: int("cible_id"),
  cibleCle: varchar("cible_cle", { length: 191 }).notNull(),
  cibleLibelle: varchar("cible_libelle", { length: 500 }),
  methode: varchar("methode", { length: 40 }).notNull(),
  indice: text("indice"),
  /** Candidate | Acceptée | Rejetée */
  statut: varchar("statut", { length: 20 }).notNull().default("Candidate"),
  confiance: varchar("confiance", { length: 20 }),
  justification: text("justification"),
  decideLe: timestamp("decide_le"),
  decidePar: int("decide_par"),
  creeLe: timestamp("cree_le").defaultNow().notNull(),
}, table => ({
  uq: uniqueIndex("rapprochements_proposes_uq").on(table.objetTable, table.objetId, table.champ, table.cibleCle),
  statutIdx: index("rapprochements_proposes_statut_idx").on(table.statut),
  cibleIdx: index("rapprochements_proposes_cible_idx").on(table.cibleType, table.cibleId),
}));
