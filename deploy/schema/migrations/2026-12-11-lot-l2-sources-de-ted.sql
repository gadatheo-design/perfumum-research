-- PERFUMUM, lot L2 : accueillir les sources de Ted (documents de travail,
-- énoncés, termes, lieux-périodes), le journal des imports et l'archive des
-- valeurs remplacées.
--
-- Ce fichier CRÉE des tables. Il ne modifie, ne remplit ni ne supprime
-- aucune table existante. Il se rejoue sans effet (CREATE TABLE IF NOT EXISTS).
-- Retour arrière : 2026-12-11-lot-l2-sources-de-ted-retour.sql (supprime ces
-- tables ET leur contenu : exporter d'abord, voir docs/RAPPORT-LOT-L2.md).
--
-- Syntaxe commune à MySQL 8 et à TiDB 8.5. Aucune clé étrangère vers une
-- table existante : une fiche de bibliography_entries supprimée par
-- l'administration ne doit ni échouer à cause de ces tables, ni les vider en
-- cascade. Les clés étrangères relient seulement les nouvelles tables entre
-- elles.
--
-- Le schéma Drizzle correspondant : drizzle/schema-modules/sources-ted.ts
-- (server/sources-migration.test.ts compare les deux).

-- Un import appliqué : le paquet (par son empreinte), qui l'a appliqué, quand,
-- et ses comptes. Le détail ligne par ligne est dans sources_import_journal.
CREATE TABLE IF NOT EXISTS `sources_imports` (
  `id` int NOT NULL AUTO_INCREMENT,
  `empreinte` char(64) NOT NULL,
  `format` varchar(40) NOT NULL,
  `paquet_cree_le` varchar(40) DEFAULT NULL,
  `paquet_origine` varchar(255) DEFAULT NULL,
  `nom_fichier` varchar(255) DEFAULT NULL,
  `statut` varchar(20) NOT NULL,
  `comptes` json DEFAULT NULL,
  `applique_par` int DEFAULT NULL,
  `debut` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fin` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `sources_imports_empreinte_idx` (`empreinte`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `sources_import_journal` (
  `id` int NOT NULL AUTO_INCREMENT,
  `import_id` int NOT NULL,
  `rang` int NOT NULL,
  `action` varchar(20) NOT NULL,
  `objet` varchar(20) NOT NULL,
  `cle` varchar(191) DEFAULT NULL,
  `detail` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `sources_import_journal_import_idx` (`import_id`, `rang`),
  CONSTRAINT `sources_import_journal_import_fk` FOREIGN KEY (`import_id`) REFERENCES `sources_imports` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Valeurs d'origine copiées avant toute écriture qui les remplace (règle 7).
CREATE TABLE IF NOT EXISTS `archive_valeurs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `table_nom` varchar(64) NOT NULL,
  `ligne_id` int DEFAULT NULL,
  `ligne_cle` varchar(191) DEFAULT NULL,
  `valeurs` json NOT NULL,
  `raison` varchar(255) NOT NULL,
  `origine` varchar(100) NOT NULL,
  `import_id` int DEFAULT NULL,
  `archive_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `archive_valeurs_ligne_idx` (`table_nom`, `ligne_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Documents de travail de Ted : analyses, synthèses, fiches… Jamais publics
-- par défaut. L'origine (rédigé par Ted, IA, mixte, inconnue) reste vide à
-- l'import : Ted la remplit.
CREATE TABLE IF NOT EXISTS `documents_travail` (
  `id` int NOT NULL AUTO_INCREMENT,
  `notion_id` varchar(64) NOT NULL,
  `titre` varchar(500) NOT NULL,
  `type` varchar(100) DEFAULT NULL,
  `nature` varchar(100) DEFAULT NULL,
  `rubrique` varchar(255) DEFAULT NULL,
  `ligne_de_la_base` varchar(255) DEFAULT NULL,
  `pourquoi` text DEFAULT NULL,
  `texte_markdown` mediumtext DEFAULT NULL,
  `indices_origine` json DEFAULT NULL,
  `origine` varchar(20) DEFAULT NULL,
  `origine_ia` varchar(100) DEFAULT NULL,
  `statut` varchar(20) NOT NULL DEFAULT 'a_classer',
  `public` tinyint(1) NOT NULL DEFAULT '0',
  `paquet_origine` varchar(255) DEFAULT NULL,
  `import_id` int DEFAULT NULL,
  `importe_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `documents_travail_notion_id_uq` (`notion_id`),
  KEY `documents_travail_statut_idx` (`statut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Document ↔ Entrée (fiche de bibliography_entries).
CREATE TABLE IF NOT EXISTS `document_entree_liens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `document_id` int NOT NULL,
  `bibliography_entry_id` int NOT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `document_entree_liens_uq` (`document_id`, `bibliography_entry_id`),
  KEY `document_entree_liens_entree_idx` (`bibliography_entry_id`),
  CONSTRAINT `document_entree_liens_document_fk` FOREIGN KEY (`document_id`) REFERENCES `documents_travail` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Ce que le paquet dit d'une fiche de bibliography_entries, et si l'import
-- l'a créée (methode « Notion (Ted) ») ou seulement reliée. La fiche elle-même
-- n'est jamais réécrite.
-- Une fiche créée par l'import (creee_par_import = 1) reste masquée de toute
-- lecture publique tant que publique = 0 ; publiee_le et publiee_par disent
-- quand et par qui elle a été publiée. Une fiche seulement reliée n'est jamais
-- masquée.
CREATE TABLE IF NOT EXISTS `entrees_notion` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bibliography_entry_id` int NOT NULL,
  `cle_paquet` varchar(20) DEFAULT NULL,
  `methode` varchar(40) NOT NULL,
  `creee_par_import` tinyint(1) NOT NULL DEFAULT '0',
  `rapprochee_par` varchar(20) DEFAULT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `titre` varchar(1000) DEFAULT NULL,
  `auteurs` text DEFAULT NULL,
  `annee` int DEFAULT NULL,
  `type` varchar(100) DEFAULT NULL,
  `url` varchar(1000) DEFAULT NULL,
  `origine` varchar(255) DEFAULT NULL,
  `titre_openalex` varchar(1000) DEFAULT NULL,
  `annee_openalex` int DEFAULT NULL,
  `statut_doi` varchar(100) DEFAULT NULL,
  `a_regarder` text DEFAULT NULL,
  `id_sur_le_site` varchar(50) DEFAULT NULL,
  `publique` tinyint(1) NOT NULL DEFAULT '0',
  `publiee_le` timestamp NULL DEFAULT NULL,
  `publiee_par` int DEFAULT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `entrees_notion_entree_uq` (`bibliography_entry_id`),
  KEY `entrees_notion_masquees_idx` (`creee_par_import`, `publique`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Énoncés : le corpus canonique d'assertions de Ted. Les statuts du paquet
-- sont gardés tels quels (Candidate, Canonique, À vérifier, Rejetée).
CREATE TABLE IF NOT EXISTS `enonces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cle` varchar(191) NOT NULL,
  `assertion` text NOT NULL,
  `sujet` text DEFAULT NULL,
  `predicat` varchar(255) DEFAULT NULL,
  `objet` text DEFAULT NULL,
  `type_relation` varchar(100) DEFAULT NULL,
  `statut` varchar(30) NOT NULL DEFAULT 'Candidate',
  `niveau_preuve` varchar(30) DEFAULT NULL,
  `confiance` varchar(30) DEFAULT NULL,
  `date_verification` date DEFAULT NULL,
  `date_verification_texte` varchar(100) DEFAULT NULL,
  `justification` text DEFAULT NULL,
  `conditions` text DEFAULT NULL,
  `mecanisme` text DEFAULT NULL,
  `type_transformation` varchar(255) DEFAULT NULL,
  `entree_avant_transformation` text DEFAULT NULL,
  `entree_apres_transformation` text DEFAULT NULL,
  `produits_emissions` text DEFAULT NULL,
  `effet_olfactif` text DEFAULT NULL,
  `echelle` varchar(255) DEFAULT NULL,
  `reversibilite` varchar(255) DEFAULT NULL,
  `processus_central` varchar(255) DEFAULT NULL,
  `etiquettes` json DEFAULT NULL,
  `sources_texte` text DEFAULT NULL,
  `methode` varchar(20) NOT NULL,
  `sujet_type` varchar(20) DEFAULT NULL,
  `sujet_ref_id` int DEFAULT NULL,
  `objet_type` varchar(20) DEFAULT NULL,
  `objet_ref_id` int DEFAULT NULL,
  `sujet_sur_le_site` varchar(500) DEFAULT NULL,
  `objet_sur_le_site` varchar(500) DEFAULT NULL,
  `extrait` text DEFAULT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `statut_modifie_le` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enonces_cle_uq` (`cle`),
  KEY `enonces_statut_idx` (`statut`),
  KEY `enonces_type_relation_idx` (`type_relation`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `enonce_document_liens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enonce_id` int NOT NULL,
  `document_id` int NOT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enonce_document_liens_uq` (`enonce_id`, `document_id`),
  KEY `enonce_document_liens_document_idx` (`document_id`),
  CONSTRAINT `enonce_document_liens_enonce_fk` FOREIGN KEY (`enonce_id`) REFERENCES `enonces` (`id`),
  CONSTRAINT `enonce_document_liens_document_fk` FOREIGN KEY (`document_id`) REFERENCES `documents_travail` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE IF NOT EXISTS `enonce_entree_liens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `enonce_id` int NOT NULL,
  `bibliography_entry_id` int NOT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `enonce_entree_liens_uq` (`enonce_id`, `bibliography_entry_id`),
  KEY `enonce_entree_liens_entree_idx` (`bibliography_entry_id`),
  CONSTRAINT `enonce_entree_liens_enonce_fk` FOREIGN KEY (`enonce_id`) REFERENCES `enonces` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Termes de Ted. Clé : le titre normalisé (minuscules, sans accents).
CREATE TABLE IF NOT EXISTS `termes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cle` varchar(191) NOT NULL,
  `titre` varchar(255) NOT NULL,
  `type` varchar(100) DEFAULT NULL,
  `statut` varchar(30) DEFAULT NULL,
  `axes` json DEFAULT NULL,
  `contextes` json DEFAULT NULL,
  `molecules` json DEFAULT NULL,
  `resume` text DEFAULT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `termes_cle_uq` (`cle`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Lieux-périodes de Ted : coordonnées, début et fin. Le texte d'origine est
-- gardé à côté de la valeur lue (une année n'est pas toujours un nombre).
CREATE TABLE IF NOT EXISTS `lieux_periodes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cle` varchar(191) NOT NULL,
  `nom` varchar(255) NOT NULL,
  `type` varchar(100) DEFAULT NULL,
  `coordonnees_texte` varchar(255) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `debut_texte` varchar(100) DEFAULT NULL,
  `debut_annee` int DEFAULT NULL,
  `fin_texte` varchar(100) DEFAULT NULL,
  `fin_annee` int DEFAULT NULL,
  `echelle` varchar(100) DEFAULT NULL,
  `etiquettes` json DEFAULT NULL,
  `resume` text DEFAULT NULL,
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lieux_periodes_cle_uq` (`cle`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Un thème (thematic_axes) rangé sous un axe (research_axes). Écrit par
-- deploy/axes-ted.mjs après validation de Ted, jamais par l'import.
CREATE TABLE IF NOT EXISTS `theme_axe` (
  `id` int NOT NULL AUTO_INCREMENT,
  `thematic_axis_id` int NOT NULL,
  `research_axis_id` int NOT NULL,
  `source` varchar(255) DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `theme_axe_theme_uq` (`thematic_axis_id`),
  KEY `theme_axe_axe_idx` (`research_axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Rapprochements proposés par une méthode automatique : toujours
-- « Candidate » et sans confiance à la création ; Ted accepte ou rejette.
-- Rien n'est appliqué sans sa décision.
CREATE TABLE IF NOT EXISTS `rapprochements_proposes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `objet_table` varchar(40) NOT NULL,
  `objet_id` int NOT NULL,
  `champ` varchar(20) NOT NULL,
  `cible_type` varchar(20) NOT NULL,
  `cible_id` int DEFAULT NULL,
  `cible_cle` varchar(191) NOT NULL,
  `cible_libelle` varchar(500) DEFAULT NULL,
  `methode` varchar(40) NOT NULL,
  `indice` text DEFAULT NULL,
  `statut` varchar(20) NOT NULL DEFAULT 'Candidate',
  `confiance` varchar(20) DEFAULT NULL,
  `justification` text DEFAULT NULL,
  `decide_le` timestamp NULL DEFAULT NULL,
  `decide_par` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rapprochements_proposes_uq` (`objet_table`, `objet_id`, `champ`, `cible_cle`),
  KEY `rapprochements_proposes_statut_idx` (`statut`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
