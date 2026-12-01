-- PERFUMUM : structure de la base au 14.11.2026, sans aucune donnée.
-- Source : export Dumpling du 14.11.2026, 21 h 30 UTC (kit de récupération, SHA256SUMS vérifié).
-- Contenu : 293 tables, 3 vues ; clés primaires, index, clés étrangères.
-- Adaptations, identiques à la restauration MySQL 8 du 15.11.2026 (verdict conforme) :
--   SET NAMES binary retiré ; clés étrangères fk_N préfixées du nom de leur table ;
--   index sur varchar > 768 caractères limité à 768 ; vues : DEFINER=CURRENT_USER, nom de base retiré.
-- Les commentaires /*T![...] */ sont propres à TiDB ; MySQL les ignore.
-- À charger dans une base vide : mysql --database=<base_test> < schema-2026-11-14.sql

SET FOREIGN_KEY_CHECKS=0;
SET NAMES utf8mb4;

-- table __drizzle_migrations
CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=1404115;

-- table absorbe_profiles
CREATE TABLE `absorbe_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `prototype_id` int NOT NULL,
  `animalite` int NOT NULL DEFAULT '0',
  `boise` int NOT NULL DEFAULT '0',
  `soufre` int NOT NULL DEFAULT '0',
  `oxyde` int NOT NULL DEFAULT '0',
  `resineux` int NOT NULL DEFAULT '0',
  `balsamique` int NOT NULL DEFAULT '0',
  `epice` int NOT NULL DEFAULT '0',
  `terreux` int NOT NULL DEFAULT '0',
  `notes` text DEFAULT NULL,
  `created_at` varchar(255) NOT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table accord_civilisations
CREATE TABLE `accord_civilisations` (
  `accord_id` int NOT NULL,
  `civilisation_id` int NOT NULL,
  PRIMARY KEY (`accord_id`,`civilisation_id`) /*T![clustered_index] CLUSTERED */,
  KEY `accord_civilisations_accord_idx` (`accord_id`),
  KEY `accord_civilisations_civilisation_idx` (`civilisation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table accords
CREATE TABLE `accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `familyId` int DEFAULT NULL,
  `aromaticProfile` text DEFAULT NULL,
  `texture` enum('sec','humide','lactone','resine','pierre','air') DEFAULT NULL,
  `description` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `olfactiveProfile` text DEFAULT NULL,
  `emotionalResonance` text DEFAULT NULL,
  `status` enum('draft','pending','validated','rejected') DEFAULT 'validated',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `accords_familyId_families_id_fk` (`familyId`),
  CONSTRAINT `accords_familyId_families_id_fk` FOREIGN KEY (`familyId`) REFERENCES `families` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table analytical_methods
CREATE TABLE `analytical_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) DEFAULT NULL,
  `method_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `full_name` varchar(500) DEFAULT NULL,
  `category` varchar(50) DEFAULT 'other',
  `performance_score` int DEFAULT NULL,
  `resolution_score` int DEFAULT NULL,
  `sensitivity_score` int DEFAULT NULL,
  `detection_limit` varchar(100) DEFAULT NULL,
  `detection_limit_unit` varchar(50) DEFAULT NULL,
  `capabilities` json DEFAULT NULL,
  `modality` varchar(255) DEFAULT NULL,
  `sample_types` text DEFAULT NULL,
  `output` text DEFAULT NULL,
  `strengths` text DEFAULT NULL,
  `limitations` text DEFAULT NULL,
  `best_suited_for` json DEFAULT NULL,
  `typical_markers` text DEFAULT NULL,
  `sop_outline` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `description` text DEFAULT NULL,
  `technical_details` text DEFAULT NULL,
  `publication_count` int DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `analytical_methods_method_id_unique` (`method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table analytics_events
CREATE TABLE `analytics_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int DEFAULT NULL,
  `event_type` enum('molecule_view','recipe_view','terpene_view','pdf_export','favorite_add','favorite_remove','search_query') NOT NULL,
  `entity_type` varchar(50) DEFAULT NULL,
  `entity_id` int DEFAULT NULL,
  `metadata` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `event_type_idx` (`event_type`),
  KEY `entity_type_idx` (`entity_type`),
  KEY `created_at_idx` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5850001;

-- table api_enrichments
CREATE TABLE `api_enrichments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `api_type` enum('gbif','powo','ncbi','wikidata','itis') COLLATE utf8mb4_unicode_ci NOT NULL,
  `identifier` varchar(255) COLLATE utf8mb4_unicode_ci NOT NULL,
  `source_url` varchar(500) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `verified_by` varchar(255) COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_plant_api` (`plant_id`,`api_type`),
  KEY `idx_api_type` (`api_type`),
  KEY `idx_plant_id` (`plant_id`),
  CONSTRAINT `api_enrichments_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=600001;

-- table aromatic_accords
CREATE TABLE `aromatic_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accord_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category` enum('fumoir','hash','herbal','hybrid') NOT NULL,
  `top_notes` json DEFAULT NULL,
  `heart_notes` json DEFAULT NULL,
  `base_notes` json DEFAULT NULL,
  `formula` text DEFAULT NULL,
  `formula_json` json DEFAULT NULL,
  `terpene_profile` json DEFAULT NULL,
  `description` text DEFAULT NULL,
  `inspiration` text DEFAULT NULL,
  `target_effect` text DEFAULT NULL,
  `diffusion` enum('faible','moyenne','forte') DEFAULT 'moyenne',
  `tenacity` enum('fugace','modérée','tenace') DEFAULT 'modérée',
  `sillage` enum('intime','modéré','puissant') DEFAULT 'modéré',
  `key_interactions` json DEFAULT NULL,
  `usage_recommendations` text DEFAULT NULL,
  `dilution_recommendation` varchar(100) DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `aromatic_accords_category_idx` (`category`),
  UNIQUE KEY `accord_id` (`accord_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table aromatic_rarities
CREATE TABLE `aromatic_rarities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `rarity_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category` varchar(100) DEFAULT NULL,
  `geography` text DEFAULT NULL,
  `rarity_regime` varchar(100) DEFAULT NULL,
  `cultural_status` varchar(100) DEFAULT NULL,
  `source_type` varchar(100) DEFAULT NULL,
  `extractability` varchar(50) DEFAULT NULL,
  `key_molecules` text DEFAULT NULL,
  `absorbe_potential` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `references` text DEFAULT NULL,
  `temporal_behavior` varchar(50) DEFAULT NULL,
  `industrial_products` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `aromatic_rarities_rarity_id_unique` (`rarity_id`),
  KEY `aromatic_rarities_rarity_id_idx` (`rarity_id`),
  KEY `aromatic_rarities_category_idx` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table axis_connections
CREATE TABLE `axis_connections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_axis_id` int NOT NULL,
  `target_axis_id` int NOT NULL,
  `strength` int DEFAULT '1',
  `connection_type` enum('related','complementary','dependent','overlap') DEFAULT 'related',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_axis_connection` (`source_axis_id`,`target_axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table axis_reference_links
CREATE TABLE `axis_reference_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` int NOT NULL,
  `reference_id` int NOT NULL,
  `link_type` enum('primary_source','secondary_source','methodology','theoretical_basis','case_study','data_source','comparative','historical','review','other') DEFAULT 'secondary_source',
  `relevance_score` int DEFAULT '50',
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `notes` text DEFAULT NULL,
  `excerpt` text DEFAULT NULL,
  `page_numbers` varchar(100) DEFAULT NULL,
  `display_weight` int DEFAULT '1',
  `is_highlighted` tinyint(1) DEFAULT '0',
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_axis_reference` (`axis_id`,`reference_id`),
  KEY `axis_ref_link_axis_idx` (`axis_id`),
  KEY `axis_ref_link_ref_idx` (`reference_id`),
  KEY `axis_ref_link_type_idx` (`link_type`),
  CONSTRAINT `axis_reference_links_fk_1` FOREIGN KEY (`axis_id`) REFERENCES `research_axes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `axis_reference_links_fk_2` FOREIGN KEY (`reference_id`) REFERENCES `v3_references` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table axis_source_nez
CREATE TABLE `axis_source_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(100) NOT NULL,
  `source_id` varchar(100) NOT NULL,
  `confidence` decimal(3,2) NOT NULL DEFAULT '0.5',
  `evidence` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_axis_source` (`axis_id`,`source_id`),
  KEY `fk_2` (`source_id`),
  CONSTRAINT `axis_source_nez_fk_1` FOREIGN KEY (`axis_id`) REFERENCES `research_axis_nez` (`axis_id`) ON DELETE CASCADE,
  CONSTRAINT `axis_source_nez_fk_2` FOREIGN KEY (`source_id`) REFERENCES `source_article_nez` (`source_id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table bibliographie
CREATE TABLE `bibliographie` (
  `id` int NOT NULL AUTO_INCREMENT,
  `auteur` varchar(255) NOT NULL,
  `titre` varchar(500) NOT NULL,
  `type` enum('livre','article','anthologie','essai','projet_recherche','these','memoire','autre') NOT NULL,
  `idee_cle` text DEFAULT NULL,
  `application_perfumeum` text DEFAULT NULL,
  `statut` enum('lu','en_cours','a_lire') NOT NULL DEFAULT 'a_lire',
  `annee` int DEFAULT NULL,
  `editeur` varchar(255) DEFAULT NULL,
  `isbn` varchar(50) DEFAULT NULL,
  `url` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `chapitre_memoire` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table bibliography_author_links
CREATE TABLE `bibliography_author_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `author_id` int NOT NULL,
  `bibliography_entry_id` int DEFAULT NULL,
  `v3_reference_id` int DEFAULT NULL,
  `author_order` int NOT NULL DEFAULT '1',
  `role` varchar(50) DEFAULT 'author',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `bib_author_link_unique_entry` (`author_id`,`bibliography_entry_id`),
  UNIQUE KEY `bib_author_link_unique_v3ref` (`author_id`,`v3_reference_id`),
  KEY `bibliography_author_links_v3_reference_id_v3_references_id_fk` (`v3_reference_id`),
  KEY `bib_author_link_author_idx` (`author_id`),
  KEY `bib_author_link_entry_idx` (`bibliography_entry_id`),
  KEY `bib_author_link_v3ref_idx` (`v3_reference_id`),
  CONSTRAINT `bibliography_author_links_author_id_bibliography_authors_id_fk` FOREIGN KEY (`author_id`) REFERENCES `bibliography_authors` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `bibliography_author_links_v3_reference_id_v3_references_id_fk` FOREIGN KEY (`v3_reference_id`) REFERENCES `v3_references` (`id`) ON DELETE CASCADE ON UPDATE NO ACTION,
  CONSTRAINT `bal_bib_entry_fk` FOREIGN KEY (`bibliography_entry_id`) REFERENCES `bibliography_entries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table bibliography_authors
CREATE TABLE `bibliography_authors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(255) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) NOT NULL,
  `orcid` varchar(20) DEFAULT NULL,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `openalex_id` varchar(50) DEFAULT NULL,
  `affiliations` json DEFAULT NULL,
  `research_domains` json DEFAULT NULL,
  `name_variants` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `bib_author_orcid_idx` (`orcid`),
  KEY `bib_author_last_name_idx` (`last_name`),
  KEY `bib_author_wikidata_idx` (`wikidata_qid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table bibliography_axis_links
CREATE TABLE `bibliography_axis_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bibliography_id` int NOT NULL,
  `axis_id` int NOT NULL,
  `relevance` enum('primaire','secondaire','contextuelle') DEFAULT 'secondaire',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_bibliography_axis` (`bibliography_id`,`axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=4530001;

-- table bibliography_cross_citations
CREATE TABLE `bibliography_cross_citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_id` int NOT NULL,
  `target_doi` varchar(255) NOT NULL,
  `target_id` int DEFAULT NULL,
  `target_title` varchar(500) DEFAULT NULL,
  `target_authors` text DEFAULT NULL,
  `target_year` int DEFAULT NULL,
  `target_journal` varchar(255) DEFAULT NULL,
  `cited_by_count` int DEFAULT '0',
  `relation_type` enum('cites','is_cited_by','co_cited') NOT NULL DEFAULT 'cites',
  `data_source` varchar(50) NOT NULL DEFAULT 'crossref',
  `fetched_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `bcc_unique_citation_idx` (`source_id`,`target_doi`,`relation_type`),
  KEY `bcc_source_idx` (`source_id`),
  KEY `bcc_target_doi_idx` (`target_doi`),
  KEY `bcc_target_id_idx` (`target_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table bibliography_entity_links
CREATE TABLE `bibliography_entity_links` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `bibliography_id` bigint NOT NULL,
  `entity_type` enum('molecule','plant','variety','terroir','recette','region','accord','civilization') NOT NULL,
  `entity_id` bigint NOT NULL,
  `link_type` enum('primary_source','supporting','methodology','historical','genomic','chemical','ethnobotanical','conservation') DEFAULT 'supporting',
  `relevance_score` int DEFAULT '50',
  `notes` text DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_bibliography_entity` (`bibliography_id`,`entity_type`,`entity_id`),
  KEY `entity_type_idx` (`entity_type`,`entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=2147783648;

-- table bibliography_entries
CREATE TABLE `bibliography_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_key` varchar(100) NOT NULL,
  `entry_type` enum('article','book','inbook','incollection','inproceedings','conference','thesis','mastersthesis','phdthesis','techreport','manual','unpublished','misc','online','patent','standard','dataset','software') NOT NULL DEFAULT 'article',
  `title` varchar(500) NOT NULL,
  `authors` text DEFAULT NULL,
  `year` int DEFAULT NULL,
  `journal` varchar(255) DEFAULT NULL,
  `booktitle` varchar(255) DEFAULT NULL,
  `publisher` varchar(255) DEFAULT NULL,
  `volume` varchar(50) DEFAULT NULL,
  `number` varchar(50) DEFAULT NULL,
  `pages` varchar(50) DEFAULT NULL,
  `edition` varchar(50) DEFAULT NULL,
  `chapter` varchar(100) DEFAULT NULL,
  `doi` varchar(100) DEFAULT NULL,
  `isbn` varchar(20) DEFAULT NULL,
  `issn` varchar(20) DEFAULT NULL,
  `pmid` varchar(20) DEFAULT NULL,
  `arxiv_id` varchar(50) DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `abstract` text DEFAULT NULL,
  `keywords` json DEFAULT NULL,
  `language` varchar(50) DEFAULT 'en',
  `research_domain` enum('chimie_olfactive','botanique','ethnobotanique','histoire_parfumerie','neurologie_olfactive','extraction','formulation','reglementation','durabilite','tabac_cannabis','methodologie','autre') DEFAULT NULL,
  `relevance_score` int DEFAULT '50',
  `tags` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `annotation` text DEFAULT NULL,
  `pdf_url` varchar(500) DEFAULT NULL,
  `read_status` enum('unread','reading','read','to_review') DEFAULT 'unread',
  `linked_molecule_ids` json DEFAULT NULL,
  `linked_plant_ids` json DEFAULT NULL,
  `linked_recette_ids` json DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `bibliography_entries_entry_key_unique` (`entry_key`),
  KEY `bibliography_year_idx` (`year`),
  KEY `bibliography_type_idx` (`entry_type`),
  KEY `bibliography_domain_idx` (`research_domain`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=1020001;

-- table bibliography_sources
CREATE TABLE `bibliography_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_type` enum('scientific_paper','book','book_chapter','thesis','conference','patent','report','article','website','database','podcast','video','interview','archive','dataset','software','other') NOT NULL,
  `title` varchar(1000) NOT NULL,
  `authors` text DEFAULT NULL,
  `publication_year` int DEFAULT NULL,
  `publication_month` int DEFAULT NULL,
  `access_date` timestamp NULL DEFAULT NULL,
  `journal` varchar(500) DEFAULT NULL,
  `volume` varchar(50) DEFAULT NULL,
  `issue` varchar(50) DEFAULT NULL,
  `pages` varchar(100) DEFAULT NULL,
  `publisher` varchar(500) DEFAULT NULL,
  `edition` varchar(50) DEFAULT NULL,
  `language` varchar(50) DEFAULT 'fr',
  `doi` varchar(255) DEFAULT NULL,
  `isbn` varchar(20) DEFAULT NULL,
  `issn` varchar(20) DEFAULT NULL,
  `pmid` varchar(20) DEFAULT NULL,
  `arxiv_id` varchar(50) DEFAULT NULL,
  `url` varchar(2000) DEFAULT NULL,
  `abstract` text DEFAULT NULL,
  `keywords` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `quotes` text DEFAULT NULL,
  `relevance_score` int DEFAULT NULL,
  `relevant_axes` text DEFAULT NULL,
  `file_url` varchar(2000) DEFAULT NULL,
  `file_name` varchar(255) DEFAULT NULL,
  `citation_apa` text DEFAULT NULL,
  `citation_bibtex` text DEFAULT NULL,
  `is_verified` tinyint(1) NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `bibliography_source_type_idx` (`source_type`),
  KEY `bibliography_year_idx` (`publication_year`),
  KEY `bibliography_doi_idx` (`doi`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table biosynthetic_pathways
CREATE TABLE `biosynthetic_pathways` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `abbreviation` varchar(50) DEFAULT NULL,
  `location` enum('plastid','cytosol','mitochondria','both') NOT NULL,
  `main_products` text DEFAULT NULL,
  `key_enzymes` text DEFAULT NULL,
  `precursors` text DEFAULT NULL,
  `description` text DEFAULT NULL,
  `source_reference` varchar(500) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table biotech_molecules
CREATE TABLE `biotech_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` varchar(50) NOT NULL,
  `molecule_name` varchar(255) NOT NULL,
  `natural_source` varchar(255) DEFAULT NULL,
  `cas_number` varchar(20) DEFAULT NULL,
  `heterologous_genes` json DEFAULT NULL,
  `host_organism` varchar(100) DEFAULT NULL,
  `yield_mg_l` decimal(10,2) DEFAULT NULL,
  `purity_percent` decimal(5,2) DEFAULT NULL,
  `production_status` enum('research','pilot','commercial','discontinued') DEFAULT 'research',
  `advantages` json DEFAULT NULL,
  `limitations` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `bm_name_idx` (`molecule_name`),
  UNIQUE KEY `molecule_id` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table botanical_states
CREATE TABLE `botanical_states` (
  `id` int NOT NULL AUTO_INCREMENT,
  `state_id` varchar(30) NOT NULL,
  `plant_id` int NOT NULL,
  `stage_name` varchar(100) NOT NULL,
  `stage_code` varchar(10) DEFAULT NULL,
  `stage_order` int NOT NULL,
  `stage_type` enum('germination','vegetatif','floraison','fructification','senescence','dormance','autre') NOT NULL,
  `description` text DEFAULT NULL,
  `visual_characteristics` text DEFAULT NULL,
  `duration` varchar(100) DEFAULT NULL,
  `transition_conditions` json DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `dominant_notes` json DEFAULT NULL,
  `molecular_profile` json DEFAULT NULL,
  `recommended_use` json DEFAULT NULL,
  `harvest_recommendation` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `state_id` (`state_id`),
  KEY `botanical_states_plant_id_fk` (`plant_id`),
  CONSTRAINT `botanical_states_plant_id_fk` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table cannabis_landraces
CREATE TABLE `cannabis_landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `alternate_names` varchar(500) DEFAULT NULL,
  `type` enum('indica','sativa','hybrid') DEFAULT 'sativa',
  `origin` varchar(255) DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `altitude` varchar(100) DEFAULT NULL,
  `climate` varchar(100) DEFAULT NULL,
  `history` text DEFAULT NULL,
  `traditional_use` text DEFAULT NULL,
  `aromatic_profile` text DEFAULT NULL,
  `head_notes` varchar(255) DEFAULT NULL,
  `heart_notes` varchar(255) DEFAULT NULL,
  `base_notes` varchar(255) DEFAULT NULL,
  `effects` text DEFAULT NULL,
  `effect_type` enum('énergisant','relaxant','équilibré','méditatif','créatif') DEFAULT 'équilibré',
  `thc_range` varchar(50) DEFAULT NULL,
  `cbd_range` varchar(50) DEFAULT NULL,
  `total_terpene_content` varchar(50) DEFAULT NULL,
  `dominant_terpenes` json DEFAULT NULL,
  `secondary_terpenes` json DEFAULT NULL,
  `terpene_profile` json DEFAULT NULL,
  `flavor_profile` text DEFAULT NULL,
  `growing_difficulty` enum('facile','moyen','difficile','expert') DEFAULT 'moyen',
  `flowering_time` varchar(100) DEFAULT NULL,
  `yield_potential` varchar(100) DEFAULT NULL,
  `resistances` text DEFAULT NULL,
  `conservation_status` enum('commun','rare','menacé','en danger','disparu') DEFAULT 'commun',
  `genetic_purity` varchar(100) DEFAULT NULL,
  `descendants` text DEFAULT NULL,
  `cigarillo_potential` text DEFAULT NULL,
  `suggested_pairings` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `sources` text DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table cannabis_strains
CREATE TABLE `cannabis_strains` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `strain_type` varchar(100) DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `supplier` varchar(255) DEFAULT NULL,
  `technical_notes` text DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table chemical_families
CREATE TABLE `chemical_families` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('monoterpene','sesquiterpene','diterpene','triterpene','monoterpenoid','sesquiterpenoid','alcohol_aliphatic','alcohol_aromatic','alcohol_terpenic','aldehyde_aliphatic','aldehyde_aromatic','aldehyde_terpenic','ketone_aliphatic','ketone_aromatic','ketone_terpenic','ketone_macrocyclic','ester_aliphatic','ester_aromatic','ester_terpenic','ether_aliphatic','ether_aromatic','phenol','phenol_ether','lactone','lactone_macrocyclic','coumarin','musk_nitro','musk_polycyclic','musk_macrocyclic','musk_linear','nitrile','indole','pyrazine','pyridine','amine','sulfur_compound','thiophene','acid_carboxylic','acid_fatty','furan','heterocyclic_oxygen','heterocyclic_nitrogen','hydrocarbon_aromatic','hydrocarbon_aliphatic','oxide','acetals','anhydride','acides_gras','acides_aromatiques','esters','indoles','other') NOT NULL,
  `description` text DEFAULT NULL,
  `olfactiveRole` text DEFAULT NULL,
  `volatility` varchar(50) DEFAULT NULL,
  `polarity` varchar(50) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `subcategory` varchar(100) DEFAULT NULL,
  `molecular_weight_range` varchar(50) DEFAULT NULL,
  `typical_notes` text DEFAULT NULL,
  `example_molecules` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table chemotypes
CREATE TABLE `chemotypes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `plant_name` varchar(255) NOT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `dominant_molecule_id` int DEFAULT NULL,
  `dominant_molecule_name` varchar(255) NOT NULL,
  `dominant_percentage` decimal(5,2) DEFAULT NULL,
  `dominant_percentage_min` int DEFAULT NULL,
  `dominant_percentage_max` int DEFAULT NULL,
  `secondary_molecules` json DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `terroir` text DEFAULT NULL,
  `altitude` varchar(100) DEFAULT NULL,
  `climate` varchar(255) DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `olfactive_notes` json DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `therapeutic_properties` text DEFAULT NULL,
  `contraindications` text DEFAULT NULL,
  `toxicity` enum('faible','modérée','élevée') DEFAULT NULL,
  `perfumery_use` text DEFAULT NULL,
  `blending_notes` text DEFAULT NULL,
  `recommended_dilution` varchar(100) DEFAULT NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition') DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5250001;

-- table cigarillo_molecule_links
CREATE TABLE `cigarillo_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cigarillo_recipe_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `role` varchar(100) DEFAULT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `cml_recipe_idx` (`cigarillo_recipe_id`),
  KEY `cml_molecule_idx` (`molecule_id`),
  UNIQUE KEY `cml_unique` (`cigarillo_recipe_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table cigarillo_recipe_ingredients
CREATE TABLE `cigarillo_recipe_ingredients` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `ingredient_type` enum('cannabis','tabac','molecule','extract','other') NOT NULL,
  `ingredient_name` varchar(255) NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `quantity_per_kg` decimal(8,2) DEFAULT NULL,
  `aromatic_profile` text DEFAULT NULL,
  `justification` text DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `order` int DEFAULT '0',
  `landrace_id` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table cigarillo_recipes
CREATE TABLE `cigarillo_recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `collection` varchar(100) DEFAULT NULL,
  `concept` text DEFAULT NULL,
  `cannabis_component` varchar(255) DEFAULT NULL,
  `cannabis_profile` text DEFAULT NULL,
  `tobacco_component` varchar(255) DEFAULT NULL,
  `tobacco_profile` text DEFAULT NULL,
  `perfume_component` varchar(255) DEFAULT NULL,
  `perfume_profile` text DEFAULT NULL,
  `cannabis_percentage` decimal(5,2) DEFAULT NULL,
  `tobacco_percentage` decimal(5,2) DEFAULT NULL,
  `perfume_percentage` decimal(5,2) DEFAULT NULL,
  `expected_experience` text DEFAULT NULL,
  `maturation_days` int DEFAULT NULL,
  `maturation_method` varchar(100) DEFAULT NULL,
  `wrapper_leaf` varchar(100) DEFAULT NULL,
  `rolling_density` varchar(50) DEFAULT NULL,
  `resting_days` int DEFAULT NULL,
  `first_third` text DEFAULT NULL,
  `second_third` text DEFAULT NULL,
  `last_third` text DEFAULT NULL,
  `pairings_suggestions` text DEFAULT NULL,
  `target_audience` text DEFAULT NULL,
  `difficulty_level` enum('débutant','intermédiaire','avancé','expert') DEFAULT 'intermédiaire',
  `terpene_profile` json DEFAULT NULL,
  `full_composition` json DEFAULT NULL,
  `protocol_id` int DEFAULT NULL,
  `source_file` varchar(255) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table cinema_smellscapes
CREATE TABLE `cinema_smellscapes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `film_title` varchar(500) NOT NULL COMMENT 'Titre du film',
  `film_wikidata_qid` varchar(50) DEFAULT NULL COMMENT 'QID Wikidata du film (ex: Q12345)',
  `director` varchar(255) DEFAULT NULL COMMENT 'Réalisateur',
  `director_qid` varchar(50) DEFAULT NULL COMMENT 'QID Wikidata du réalisateur',
  `year` int DEFAULT NULL COMMENT 'Année de sortie',
  `country` varchar(255) DEFAULT NULL COMMENT 'Pays de production',
  `scene_description` text NOT NULL COMMENT 'Description de la scène ou séquence',
  `timestamp_scene` varchar(50) DEFAULT NULL COMMENT 'Timecode de la scène (ex: 00:34:12)',
  `smell_description` text NOT NULL COMMENT 'Description de l''occurrence olfactive',
  `smell_type` enum('explicit','implied','symbolic','atmospheric','narrative') DEFAULT 'atmospheric' COMMENT 'Type d''occurrence olfactive',
  `olfactory_notes` text DEFAULT NULL COMMENT 'Notes olfactives identifiées (molécules, accords)',
  `linked_molecule_ids` json DEFAULT NULL COMMENT 'IDs molécules PERFUMUM liées',
  `linked_plant_ids` json DEFAULT NULL COMMENT 'IDs plantes PERFUMUM liées',
  `linked_recipe_ids` json DEFAULT NULL COMMENT 'IDs recettes PERFUMUM liées',
  `filming_location` varchar(500) DEFAULT NULL COMMENT 'Lieu de tournage',
  `filming_location_qid` varchar(50) DEFAULT NULL COMMENT 'QID Wikidata du lieu',
  `cultural_context` text DEFAULT NULL COMMENT 'Contexte culturel et symbolique',
  `heritage_status` enum('active','endangered','lost','reconstructed') DEFAULT 'active' COMMENT 'Statut patrimonial de l''odeur',
  `research_notes` text DEFAULT NULL COMMENT 'Notes de recherche',
  `source_type` enum('film','documentary','archive','interview','academic') DEFAULT 'film',
  `tags` json DEFAULT NULL COMMENT 'Tags libres',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_film_qid` (`film_wikidata_qid`),
  KEY `idx_director_qid` (`director_qid`),
  KEY `idx_year` (`year`),
  KEY `idx_smell_type` (`smell_type`),
  KEY `idx_heritage_status` (`heritage_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001 COMMENT='Smellscapes du patrimoine cinématographique';

-- table citations
CREATE TABLE `citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entity_type` enum('molecule','recipe','prototype','accord') NOT NULL,
  `entity_id` int NOT NULL,
  `format` enum('apa','mla','chicago','bibtex') NOT NULL DEFAULT 'apa',
  `citation_text` text NOT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `url` varchar(512) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=1560001;

-- table citizen_observations
CREATE TABLE `citizen_observations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `obs_id` varchar(50) NOT NULL,
  `user_handle` varchar(100) DEFAULT NULL,
  `plant_guess` varchar(255) DEFAULT NULL,
  `lat` decimal(10,6) DEFAULT NULL,
  `lon` decimal(10,6) DEFAULT NULL,
  `obs_date` date DEFAULT NULL,
  `photo_url` varchar(500) DEFAULT NULL,
  `confidence_ai` decimal(3,2) DEFAULT NULL,
  `status` enum('submitted','pending_review','verified','rejected') DEFAULT 'submitted',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX5_IMMERSIVE_DEMOCRAT',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `co_status_idx` (`status`),
  UNIQUE KEY `obs_id` (`obs_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table civilizational_markers
CREATE TABLE `civilizational_markers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `civilization` varchar(255) NOT NULL,
  `period` varchar(255) DEFAULT NULL,
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `usage_type` enum('ritual','medical','commercial','funerary','cosmetic') NOT NULL,
  `historical_significance` text DEFAULT NULL,
  `trade_routes` json DEFAULT NULL,
  `archaeological_evidence` text DEFAULT NULL,
  `primary_sources` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `civilizational_markers_plant_idx` (`plant_id`),
  KEY `civilizational_markers_civilization_idx` (`civilization`),
  KEY `civilizational_markers_period_idx` (`period`),
  KEY `civilizational_markers_usage_idx` (`usage_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table civilizational_timeline
CREATE TABLE `civilizational_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `era` enum('prehistoire','antiquite','moyen_age','renaissance','moderne','contemporain') DEFAULT NULL,
  `precision` enum('exact','decennie','siecle','millenaire','estimation') DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `civilization` varchar(255) DEFAULT NULL,
  `modern_countries` json DEFAULT NULL,
  `coordinates` json DEFAULT NULL,
  `olfactive_elements` json DEFAULT NULL,
  `related_molecules` json DEFAULT NULL,
  `related_plants` json DEFAULT NULL,
  `related_traditions` json DEFAULT NULL,
  `event_type` enum('decouverte','commerce','rituel','innovation','extinction','migration','guerre','echange_culturel','legislation') DEFAULT NULL,
  `significance` enum('mineure','notable','majeure','revolutionnaire') DEFAULT NULL,
  `related_event_ids` json DEFAULT NULL,
  `trade_route_ids` json DEFAULT NULL,
  `sources` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `verified` tinyint DEFAULT '0',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table classification_reviews
CREATE TABLE `classification_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `ai_chemical_class` varchar(100) DEFAULT NULL,
  `ai_chemical_class_confidence` int DEFAULT NULL,
  `ai_chemical_class_reasoning` text DEFAULT NULL,
  `ai_olfactive_family` varchar(100) DEFAULT NULL,
  `ai_olfactive_family_confidence` int DEFAULT NULL,
  `ai_olfactive_family_reasoning` text DEFAULT NULL,
  `ai_suggested_olfactive_profile` text DEFAULT NULL,
  `ai_botanical_context_used` tinyint(1) DEFAULT '0',
  `status` enum('pending','approved','rejected','modified','skipped') NOT NULL DEFAULT 'pending',
  `manual_chemical_class` varchar(100) DEFAULT NULL,
  `manual_olfactive_family` varchar(100) DEFAULT NULL,
  `manual_olfactive_profile` text DEFAULT NULL,
  `review_notes` text DEFAULT NULL,
  `priority` enum('low','medium','high') DEFAULT 'medium',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `reviewed_by` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `review_molecule_idx` (`molecule_id`),
  KEY `review_status_idx` (`status`),
  KEY `review_priority_idx` (`priority`),
  KEY `review_confidence_idx` (`ai_chemical_class_confidence`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table classification_snapshots
CREATE TABLE `classification_snapshots` (
  `id` int NOT NULL AUTO_INCREMENT,
  `snapshot_date` timestamp NOT NULL,
  `total_molecules` int NOT NULL,
  `molecules_with_family` int NOT NULL,
  `molecules_with_chemical_class` int NOT NULL,
  `molecules_with_cas_number` int NOT NULL,
  `molecules_with_iupac_name` int NOT NULL,
  `molecules_with_formula` int NOT NULL,
  `molecules_with_olfactive_profile` int NOT NULL,
  `molecules_with_radar` int NOT NULL,
  `molecules_linked_to_recettes` int NOT NULL,
  `molecules_linked_to_plants` int NOT NULL,
  `plants_linked_to_terroirs` int NOT NULL,
  `overall_classification_rate` int NOT NULL,
  `overall_linking_rate` int NOT NULL,
  `total_recettes` int NOT NULL,
  `total_plants` int NOT NULL,
  `total_terroirs` int NOT NULL,
  `total_accords` int NOT NULL,
  `notes` text DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `snapshot_date_idx` (`snapshot_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=960001;

-- table climate_axis_matrix
CREATE TABLE `climate_axis_matrix` (
  `id` int NOT NULL AUTO_INCREMENT,
  `climate_axis` enum('vent','bois','peau','disparition') NOT NULL,
  `medium` enum('parfum','encens','espace') NOT NULL,
  `target_diffusion` enum('low','medium','high') DEFAULT 'medium',
  `target_persistence` enum('short','medium','long') DEFAULT 'medium',
  `volatility_bias` enum('top','heart','base') DEFAULT 'heart',
  `carrier_or_support` varchar(255) DEFAULT NULL,
  `safety_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `cam_axis_idx` (`climate_axis`),
  KEY `cam_medium_idx` (`medium`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table climate_studies
CREATE TABLE `climate_studies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `collection` varchar(255) DEFAULT NULL,
  `axis` varchar(255) DEFAULT NULL,
  `concept` text DEFAULT NULL,
  `zone` varchar(255) DEFAULT NULL,
  `altitude` varchar(100) DEFAULT NULL,
  `climate` text DEFAULT NULL,
  `key_moment` text DEFAULT NULL,
  `attack_description` text DEFAULT NULL,
  `heart_description` text DEFAULT NULL,
  `base_description` text DEFAULT NULL,
  `observed_supports` text DEFAULT NULL,
  `absorbe_reading` text DEFAULT NULL,
  `threshold_odor` enum('yes','no') DEFAULT 'no',
  `recommended_tests` text DEFAULT NULL,
  `head_translation` text DEFAULT NULL,
  `heart_translation` text DEFAULT NULL,
  `base_translation` text DEFAULT NULL,
  `ethical_position` text DEFAULT NULL,
  `status` enum('field_observation','lab_translation','completed') DEFAULT 'field_observation',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table curated_journeys
CREATE TABLE `curated_journeys` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `name_en` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `short_description` varchar(500) DEFAULT NULL,
  `theme` enum('geographic','olfactive','botanical','historical','seasonal','therapeutic','culinary','sacred','luxury','sustainable','custom') NOT NULL,
  `emoji` varchar(10) DEFAULT NULL,
  `cover_image_url` varchar(500) DEFAULT NULL,
  `color` varchar(20) DEFAULT NULL,
  `difficulty` enum('beginner','intermediate','advanced','expert') DEFAULT 'beginner',
  `estimated_duration` int DEFAULT NULL,
  `terroir_count` int DEFAULT '0',
  `plant_count` int DEFAULT '0',
  `molecule_count` int DEFAULT '0',
  `is_published` tinyint(1) DEFAULT '0',
  `is_featured` tinyint(1) DEFAULT '0',
  `sort_order` int DEFAULT '0',
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `journey_code_idx` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=3900001;

-- table data_quality_remediation_actions
CREATE TABLE `data_quality_remediation_actions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `case_id` int NOT NULL,
  `action_type` varchar(48) NOT NULL,
  `decision` varchar(24) NOT NULL,
  `rationale` text DEFAULT NULL,
  `snapshot` text DEFAULT NULL,
  `actor_user_id` int NOT NULL,
  `actor_name` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_quality_action_case` (`case_id`),
  KEY `idx_quality_action_actor` (`actor_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=480001;

-- table data_quality_remediation_cases
CREATE TABLE `data_quality_remediation_cases` (
  `id` int NOT NULL AUTO_INCREMENT,
  `case_type` varchar(48) NOT NULL,
  `entity_type` varchar(48) NOT NULL,
  `entity_id` int DEFAULT NULL,
  `group_key` varchar(512) NOT NULL,
  `severity` varchar(20) NOT NULL DEFAULT 'medium',
  `status` varchar(24) NOT NULL DEFAULT 'open',
  `title` varchar(500) NOT NULL,
  `current_value` text DEFAULT NULL,
  `proposed_value` text DEFAULT NULL,
  `evidence` text DEFAULT NULL,
  `source_url` varchar(1000) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_quality_case_type_status` (`case_type`,`status`),
  KEY `idx_quality_case_entity` (`entity_type`,`entity_id`),
  KEY `idx_quality_case_group` (`group_key`),
  UNIQUE KEY `uq_quality_case_type_group` (`case_type`,`group_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=450001;

-- table descriptor_link_audit_log
CREATE TABLE `descriptor_link_audit_log` (
  `id` int NOT NULL AUTO_INCREMENT,
  `link_type` varchar(20) NOT NULL,
  `link_id` int NOT NULL,
  `descriptor_id` varchar(100) NOT NULL,
  `archived_target_id` int DEFAULT NULL,
  `archived_target_name` varchar(500) DEFAULT NULL,
  `target_entity_id` int NOT NULL,
  `target_entity_name` varchar(500) NOT NULL,
  `suggestion_reason` varchar(255) DEFAULT NULL,
  `confidence` varchar(20) DEFAULT NULL,
  `actor_user_id` int NOT NULL,
  `actor_name` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_descriptor_link_audit_link` (`link_type`,`link_id`),
  KEY `idx_descriptor_link_audit_descriptor` (`descriptor_id`),
  KEY `idx_descriptor_link_audit_actor` (`actor_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table descriptor_molecule_links
CREATE TABLE `descriptor_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `descriptor_name` varchar(255) NOT NULL,
  `molecule_id` int DEFAULT NULL,
  `molecule_name` varchar(255) DEFAULT NULL,
  `iupac_name` varchar(500) DEFAULT NULL,
  `cas_number` varchar(50) DEFAULT NULL,
  `force_level` tinyint DEFAULT '3',
  `notes` text DEFAULT NULL,
  `source` varchar(100) DEFAULT 'pred-o3',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_descriptor_id` (`descriptor_id`),
  KEY `idx_molecule_id` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table descriptor_plant_links
CREATE TABLE `descriptor_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `descriptor_name` varchar(255) NOT NULL,
  `plant_id` int DEFAULT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `common_name` varchar(255) DEFAULT NULL,
  `force_level` tinyint DEFAULT '3',
  `notes` text DEFAULT NULL,
  `source` varchar(100) DEFAULT 'pred-o3',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_descriptor_id` (`descriptor_id`),
  KEY `idx_plant_id` (`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table entourage_rules
CREATE TABLE `entourage_rules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `rule_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `rule_type` enum('entourage','potentiation','modulation','stabilization','enhancement','contrast') NOT NULL,
  `primary_molecules` json DEFAULT NULL,
  `secondary_molecules` json DEFAULT NULL,
  `description` text NOT NULL,
  `mechanism` text DEFAULT NULL,
  `olfactive_result` text DEFAULT NULL,
  `applicable_to` json DEFAULT NULL,
  `scientific_basis` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `entourage_rules_type_idx` (`rule_type`),
  UNIQUE KEY `rule_id` (`rule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table europeana_bookmarks
CREATE TABLE `europeana_bookmarks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `europeana_id` varchar(500) NOT NULL,
  `theme` varchar(100) DEFAULT NULL,
  `title` varchar(500) NOT NULL,
  `creator` varchar(500) DEFAULT NULL,
  `date` varchar(100) DEFAULT NULL,
  `institution` varchar(500) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `europeana_url` varchar(1000) DEFAULT NULL,
  `thumbnail_url` varchar(1000) DEFAULT NULL,
  `thumbnail_url_large` varchar(1000) DEFAULT NULL,
  `iiif_manifest_url` varchar(1000) DEFAULT NULL,
  `rights` varchar(500) DEFAULT NULL,
  `rights_label` varchar(200) DEFAULT NULL,
  `media_type` varchar(50) DEFAULT NULL,
  `linked_plant_id` int DEFAULT NULL,
  `linked_molecule_id` int DEFAULT NULL,
  `research_notes` text DEFAULT NULL,
  `tags` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_europeana_id` (`europeana_id`(255)),
  KEY `idx_theme` (`theme`),
  KEY `idx_linked_plant` (`linked_plant_id`),
  KEY `idx_linked_molecule` (`linked_molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table evidence_bibliography_links
CREATE TABLE `evidence_bibliography_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `evidence_id` int NOT NULL,
  `bibliography_id` int NOT NULL,
  `link_type` enum('primary','secondary','methodology','context') DEFAULT 'primary',
  `match_method` enum('doi','title','manual','auto') DEFAULT 'manual',
  `match_score` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `verified` tinyint(1) DEFAULT '0',
  `verified_by` int DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_evidence_bibliography` (`evidence_id`,`bibliography_id`),
  KEY `evidence_bibliography_evidence_idx` (`evidence_id`),
  KEY `evidence_bibliography_bibliography_idx` (`bibliography_id`),
  KEY `evidence_bibliography_verified_by_fk` (`verified_by`),
  KEY `evidence_bibliography_created_by_fk` (`created_by`),
  CONSTRAINT `evidence_bibliography_evidence_fk` FOREIGN KEY (`evidence_id`) REFERENCES `molecule_evidence` (`id`) ON DELETE CASCADE,
  CONSTRAINT `evidence_bibliography_bibliography_fk` FOREIGN KEY (`bibliography_id`) REFERENCES `bibliography_entries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `evidence_bibliography_verified_by_fk` FOREIGN KEY (`verified_by`) REFERENCES `users` (`id`),
  CONSTRAINT `evidence_bibliography_created_by_fk` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table experimental_accord_civilisations
CREATE TABLE `experimental_accord_civilisations` (
  `experimentalAccordId` int NOT NULL,
  `civilisationId` int NOT NULL,
  PRIMARY KEY (`experimentalAccordId`,`civilisationId`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_2` (`civilisationId`),
  CONSTRAINT `experimental_accord_civilisations_fk_1` FOREIGN KEY (`experimentalAccordId`) REFERENCES `experimental_accords` (`id`) ON DELETE CASCADE,
  CONSTRAINT `experimental_accord_civilisations_fk_2` FOREIGN KEY (`civilisationId`) REFERENCES `traditions_olfactives` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table experimental_accords
CREATE TABLE `experimental_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `number` int NOT NULL,
  `olfactiveAxis` varchar(255) NOT NULL,
  `intention` varchar(255) NOT NULL,
  `baseTabac` text DEFAULT NULL,
  `resinExtract` text DEFAULT NULL,
  `sensoryModifier` text DEFAULT NULL,
  `conceptualNote` text DEFAULT NULL,
  `isExtreme` int NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table extended_supplier_materials
CREATE TABLE `extended_supplier_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` int NOT NULL,
  `plant_id` int DEFAULT NULL,
  `variety_id` int DEFAULT NULL,
  `terroir_id` int DEFAULT NULL,
  `product_name` varchar(255) NOT NULL,
  `product_type` varchar(100) DEFAULT NULL,
  `price_per_kg` decimal(10,2) DEFAULT NULL,
  `currency` varchar(3) DEFAULT 'EUR',
  `price_date` timestamp NULL DEFAULT NULL,
  `availability` enum('in_stock','on_order','seasonal','limited','discontinued','unknown') DEFAULT 'unknown',
  `minimum_quantity` varchar(50) DEFAULT NULL,
  `quality_grade` varchar(50) DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table extended_suppliers
CREATE TABLE `extended_suppliers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `legal_name` varchar(255) DEFAULT NULL,
  `supplier_type` enum('producer','distiller','trader','cooperative','laboratory','broker','other') NOT NULL,
  `country` varchar(100) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `website` varchar(500) DEFAULT NULL,
  `contact_person` varchar(255) DEFAULT NULL,
  `specialties` json DEFAULT NULL,
  `main_products` json DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `minimum_order` varchar(100) DEFAULT NULL,
  `lead_time` varchar(100) DEFAULT NULL,
  `payment_terms` varchar(255) DEFAULT NULL,
  `shipping_methods` json DEFAULT NULL,
  `quality_rating` enum('excellent','good','acceptable','poor','not_rated') DEFAULT 'not_rated',
  `reliability_rating` enum('excellent','good','acceptable','poor','not_rated') DEFAULT 'not_rated',
  `price_rating` enum('premium','competitive','standard','budget','not_rated') DEFAULT 'not_rated',
  `first_order_date` timestamp NULL DEFAULT NULL,
  `last_order_date` timestamp NULL DEFAULT NULL,
  `total_orders` int DEFAULT '0',
  `status` enum('active','inactive','blacklisted','prospect') DEFAULT 'active',
  `notes` text DEFAULT NULL,
  `internal_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `supplier_id` (`supplier_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table extraction_methods
CREATE TABLE `extraction_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `method_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `short_name` varchar(50) DEFAULT NULL,
  `category` enum('distillation','expression','extraction_solvant','co2_supercritique','enfleurage','maceration','hydrodistillation','percolation','other') NOT NULL,
  `description` text DEFAULT NULL,
  `principle` text DEFAULT NULL,
  `parameters` json DEFAULT NULL,
  `equipment` json DEFAULT NULL,
  `typical_yields` json DEFAULT NULL,
  `molecular_impact` text DEFAULT NULL,
  `preserved_molecules` json DEFAULT NULL,
  `degraded_molecules` json DEFAULT NULL,
  `advantages` json DEFAULT NULL,
  `disadvantages` json DEFAULT NULL,
  `best_for` json DEFAULT NULL,
  `not_recommended_for` json DEFAULT NULL,
  `cost_level` enum('low','medium','high','very_high') DEFAULT 'medium',
  `complexity_level` enum('simple','moderate','complex','expert') DEFAULT 'moderate',
  `notes` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `method_id` (`method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table extraction_tests
CREATE TABLE `extraction_tests` (
  `id` int NOT NULL AUTO_INCREMENT,
  `test_name` varchar(255) NOT NULL,
  `date` timestamp NOT NULL,
  `field_archive_id` int DEFAULT NULL,
  `material` text DEFAULT NULL,
  `solvent` enum('mct','alcohol_95','alcohol_70','water','other') NOT NULL,
  `ratio` varchar(100) DEFAULT NULL,
  `duration` int DEFAULT NULL,
  `result_smell` text DEFAULT NULL,
  `viable` enum('yes','no','maybe') DEFAULT 'maybe',
  `notes` text DEFAULT NULL,
  `observation_day_1` text DEFAULT NULL,
  `observation_day_7` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table families
CREATE TABLE `families` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('perfumeum12','biomineralis','petrichor','volcanique','solarmineralis','necrogeo','other') NOT NULL,
  `description` text DEFAULT NULL,
  `variationCount` int DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table field_archive_molecule_links
CREATE TABLE `field_archive_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `field_archive_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `detection_method` enum('gc_ms','headspace','sensory','hypothesis','literature','other') DEFAULT 'hypothesis',
  `concentration` varchar(50) DEFAULT NULL,
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_archive_molecule` (`field_archive_id`,`molecule_id`),
  KEY `archive_molecule_archive_idx` (`field_archive_id`),
  KEY `archive_molecule_molecule_idx` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table field_archives
CREATE TABLE `field_archives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `provisional_name` varchar(255) NOT NULL,
  `zone` varchar(255) DEFAULT NULL,
  `precise_location` varchar(255) DEFAULT NULL,
  `altitude` int DEFAULT NULL,
  `date` timestamp NULL DEFAULT NULL,
  `climate` text DEFAULT NULL,
  `material` text DEFAULT NULL,
  `dominant_smell` text DEFAULT NULL,
  `local_usage` text DEFAULT NULL,
  `personal_feeling` text DEFAULT NULL,
  `olfactive_hypothesis` text DEFAULT NULL,
  `test_performed` enum('yes','no','planned') DEFAULT 'no',
  `test_type` varchar(100) DEFAULT NULL,
  `status` enum('draft','in_progress','completed','archived') DEFAULT 'draft',
  `linked_collection_id` int DEFAULT NULL,
  `encounter_context` text DEFAULT NULL,
  `first_impression` text DEFAULT NULL,
  `evolution` text DEFAULT NULL,
  `persistence` text DEFAULT NULL,
  `material_origin` text DEFAULT NULL,
  `material_state` varchar(100) DEFAULT NULL,
  `symbolic_quantity` text DEFAULT NULL,
  `translation_hypothesis` text DEFAULT NULL,
  `what_to_keep` text DEFAULT NULL,
  `what_to_leave` text DEFAULT NULL,
  `personal_note` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table final_recipe_terp_profiles
CREATE TABLE `final_recipe_terp_profiles` (
  `final_recipe_id` int NOT NULL,
  `terp_profile_id` int NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  KEY `fk_1` (`final_recipe_id`),
  KEY `fk_2` (`terp_profile_id`),
  CONSTRAINT `final_recipe_terp_profiles_fk_1` FOREIGN KEY (`final_recipe_id`) REFERENCES `final_recipes` (`id`),
  CONSTRAINT `final_recipe_terp_profiles_fk_2` FOREIGN KEY (`terp_profile_id`) REFERENCES `terp_profiles` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table final_recipes
CREATE TABLE `final_recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `recipe_type` enum('parfum','encens','espace') NOT NULL,
  `function` text DEFAULT NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition','vent_bois_disparition') NOT NULL,
  `base` varchar(255) DEFAULT NULL,
  `concentrate` json DEFAULT NULL,
  `dilution` varchar(100) DEFAULT NULL,
  `rest_period` varchar(100) DEFAULT NULL,
  `form` text DEFAULT NULL,
  `combustion_time` varchar(100) DEFAULT NULL,
  `protocol` text DEFAULT NULL,
  `supports` text DEFAULT NULL,
  `expected_result` text DEFAULT NULL,
  `success_criteria` text DEFAULT NULL,
  `risks` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `usage` text DEFAULT NULL,
  `terp_profile_ids` json DEFAULT NULL,
  `is_radical` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `recipe_id` (`recipe_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table formulation_suggestions
CREATE TABLE `formulation_suggestions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `suggestion_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `base_molecule_id` int DEFAULT NULL,
  `base_molecule_name` varchar(255) DEFAULT NULL,
  `suggested_molecules` json DEFAULT NULL,
  `synergy_rules` json DEFAULT NULL,
  `expected_olfactive_profile` text DEFAULT NULL,
  `expected_effects` json DEFAULT NULL,
  `formulation_type` enum('parfum','encens','tabac_blend','cannabis_blend','hybrid') NOT NULL,
  `difficulty` enum('débutant','intermédiaire','avancé') DEFAULT 'intermédiaire',
  `technical_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `formulation_suggestions_type_idx` (`formulation_type`),
  KEY `formulation_suggestions_base_idx` (`base_molecule_id`),
  UNIQUE KEY `suggestion_id` (`suggestion_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table gcms_chromatograms
CREATE TABLE `gcms_chromatograms` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int DEFAULT NULL,
  `landrace_name` varchar(255) NOT NULL,
  `analysis_date` date DEFAULT NULL,
  `instrument` varchar(255) DEFAULT 'Agilent 7890B GC / 5977B MSD',
  `column_type` varchar(255) DEFAULT 'HP-5MS (30m x 0.25mm x 0.25μm)',
  `carrier_gas` varchar(50) DEFAULT 'Hélium',
  `flow_rate` decimal(5,2) DEFAULT '1.0',
  `injection_volume` decimal(5,2) DEFAULT '1.0',
  `split_ratio` varchar(50) DEFAULT '50:1',
  `oven_program` text DEFAULT NULL,
  `total_peaks` int DEFAULT NULL,
  `identified_peaks` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table gcms_peaks
CREATE TABLE `gcms_peaks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `chromatogram_id` int NOT NULL,
  `retention_time` decimal(6,3) NOT NULL,
  `peak_area` decimal(12,2) DEFAULT NULL,
  `peak_height` decimal(12,2) DEFAULT NULL,
  `compound_name` varchar(255) DEFAULT NULL,
  `cas_number` varchar(50) DEFAULT NULL,
  `match_quality` int DEFAULT NULL,
  `concentration_ppm` decimal(10,4) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`chromatogram_id`),
  CONSTRAINT `gcms_peaks_fk_1` FOREIGN KEY (`chromatogram_id`) REFERENCES `gcms_chromatograms` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table gene_terpene_links
CREATE TABLE `gene_terpene_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `gene_id` varchar(30) NOT NULL,
  `gene_name` varchar(100) NOT NULL,
  `subfamily` varchar(20) DEFAULT NULL,
  `terpene_class` varchar(50) DEFAULT NULL,
  `substrate` varchar(100) DEFAULT NULL,
  `terpene_product` varchar(100) NOT NULL,
  `olfactive_notes` text DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `molecule_id` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `gene_id` (`gene_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table genealogy_extended
CREATE TABLE `genealogy_extended` (
  `id` int NOT NULL AUTO_INCREMENT,
  `genealogy_id` int NOT NULL,
  `genetic_similarity` int DEFAULT NULL,
  `shared_markers` json DEFAULT NULL,
  `inherited_molecules` json DEFAULT NULL,
  `inherited_traits` json DEFAULT NULL,
  `crossing_method` enum('natural','controlled','backcross','selfing','mutation_induced','tissue_culture','unknown') DEFAULT NULL,
  `crossing_location` varchar(255) DEFAULT NULL,
  `crossing_documentation` text DEFAULT NULL,
  `validation_status` enum('confirmed','documented','inferred','hypothetical') NOT NULL DEFAULT 'documented',
  `validation_method` varchar(255) DEFAULT NULL,
  `validation_references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `ge_genealogy_idx` (`genealogy_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table genome_samples
CREATE TABLE `genome_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `population_code` varchar(50) DEFAULT NULL,
  `region` varchar(100) NOT NULL,
  `collection_method` enum('pollen','fallen_leaf','seed','tissue','herbarium_clip','other') NOT NULL,
  `non_destructive` tinyint(1) DEFAULT '1',
  `date_collected` date DEFAULT NULL,
  `storage` enum('silica_gel','-20C','-80C','LN2','room_temp','unknown') DEFAULT 'unknown',
  `permit_ref` varchar(100) DEFAULT NULL,
  `metadata` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX1_GENOMIC_CONSERVATION',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `gs_plant_idx` (`plant_latin_name`),
  KEY `gs_region_idx` (`region`),
  UNIQUE KEY `sample_id` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table genome_sequences
CREATE TABLE `genome_sequences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sequence_id` varchar(50) NOT NULL,
  `sample_id` varchar(50) NOT NULL,
  `gene_target` varchar(100) DEFAULT NULL,
  `sequence_type` enum('whole_genome','transcriptome','amplicon','targeted') DEFAULT 'targeted',
  `platform` varchar(100) DEFAULT NULL,
  `coverage` int DEFAULT NULL,
  `quality_score` int DEFAULT NULL,
  `accession_number` varchar(50) DEFAULT NULL,
  `deposit_date` date DEFAULT NULL,
  `data_file` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX1_GENOMIC_CONSERVATION',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `gseq_sample_idx` (`sample_id`),
  UNIQUE KEY `sequence_id` (`sequence_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table genomic_molecule_links
CREATE TABLE `genomic_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('biosynthesis','characterization','quantification','pathway','gene_association','regulation','evolution','application','other') DEFAULT 'characterization',
  `genomic_axis` enum('G1','G2','G3') NOT NULL,
  `relevance_score` int DEFAULT '50',
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `gene_names` json DEFAULT NULL,
  `pathway_name` varchar(255) DEFAULT NULL,
  `enzyme_names` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `excerpt` text DEFAULT NULL,
  `page_numbers` varchar(50) DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `genomic_mol_link_ref_idx` (`reference_id`),
  KEY `genomic_mol_link_mol_idx` (`molecule_id`),
  KEY `genomic_mol_link_axis_idx` (`genomic_axis`),
  UNIQUE KEY `unique_genomic_ref_mol` (`reference_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table genomic_plant_links
CREATE TABLE `genomic_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `link_type` enum('genome_sequencing','transcriptomics','metabolomics','phylogenetics','breeding','gene_editing','marker_development','comparative','other') DEFAULT 'genome_sequencing',
  `genomic_axis` enum('G1','G2','G3') NOT NULL,
  `relevance_score` int DEFAULT '50',
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `genome_version` varchar(100) DEFAULT NULL,
  `assembly_accession` varchar(100) DEFAULT NULL,
  `sequencing_method` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `excerpt` text DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `genomic_plant_link_ref_idx` (`reference_id`),
  KEY `genomic_plant_link_plant_idx` (`plant_id`),
  KEY `genomic_plant_link_axis_idx` (`genomic_axis`),
  UNIQUE KEY `unique_genomic_ref_plant` (`reference_id`,`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table geographic_origins
CREATE TABLE `geographic_origins` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) DEFAULT NULL,
  `terroir` text DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `altitude` int DEFAULT NULL,
  `climate` varchar(100) DEFAULT NULL,
  `soil_type` varchar(255) DEFAULT NULL,
  `harvest_period` varchar(255) DEFAULT NULL,
  `production_method` text DEFAULT NULL,
  `quality_indicators` text DEFAULT NULL,
  `historical_context` text DEFAULT NULL,
  `economic_importance` text DEFAULT NULL,
  `sustainability_notes` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5400001;

-- table geographic_zones
CREATE TABLE `geographic_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `region` varchar(255) NOT NULL,
  `zone_type` enum('threatened_concentration','sustainable_alternatives','biodiversity_hotspot','conservation_area') NOT NULL,
  `coordinates` json NOT NULL,
  `description` text DEFAULT NULL,
  `threat_level` enum('critical','high','medium','low','stable') DEFAULT 'medium',
  `species_count` int DEFAULT '0',
  `conservation_priority` enum('urgent','high','medium','low') DEFAULT 'medium',
  `overlay_color` varchar(7) DEFAULT '#FF0000',
  `overlay_opacity` decimal(3,2) DEFAULT '0.35',
  `sustainable_alternatives` text DEFAULT NULL,
  `conservation_efforts` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_zone_type` (`zone_type`),
  KEY `idx_threat_level` (`threat_level`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table gestion_agenda
CREATE TABLE `gestion_agenda` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `evenement` varchar(255) NOT NULL,
  `type` enum('rencontre','presentation','deadline','mentorat','terrain','laboratoire','autre') NOT NULL DEFAULT 'autre',
  `lieu` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `statut` enum('planifie','confirme','realise','annule') NOT NULL DEFAULT 'planifie',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table gestion_budget
CREATE TABLE `gestion_budget` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `description` varchar(255) NOT NULL,
  `montant` decimal(10,2) NOT NULL,
  `categorie` enum('materiel','deplacement','formation','documentation','laboratoire','autre') NOT NULL DEFAULT 'autre',
  `type` enum('depense','revenu') NOT NULL DEFAULT 'depense',
  `statut` enum('prevu','engage','paye') NOT NULL DEFAULT 'prevu',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table gestion_mentorat
CREATE TABLE `gestion_mentorat` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `duree` int NOT NULL,
  `mentor` varchar(255) DEFAULT NULL,
  `sujet` varchar(255) NOT NULL,
  `type` enum('technique','artistique','theorique','methodologique','administratif','autre') NOT NULL DEFAULT 'autre',
  `notes` text DEFAULT NULL,
  `actions_suivre` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table ghost_varieties
CREATE TABLE `ghost_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `scientific_name` varchar(255) DEFAULT NULL,
  `common_names` json DEFAULT NULL,
  `plant_family` varchar(255) DEFAULT NULL,
  `genus` varchar(255) DEFAULT NULL,
  `species` varchar(255) DEFAULT NULL,
  `cultivar` varchar(255) DEFAULT NULL,
  `variety_type` enum('rose','jasmine','tobacco','cannabis','lavender','citrus','aromatic_herb','resin_tree','other') NOT NULL,
  `conservation_status` enum('extinct','extinct_wild','critically_endangered','endangered','vulnerable','near_threatened','reconstructed','unknown') NOT NULL,
  `last_documented_year` int DEFAULT NULL,
  `last_documented_location` varchar(255) DEFAULT NULL,
  `peak_cultivation_period` varchar(255) DEFAULT NULL,
  `disappearance_causes` json DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `molecular_profile` json DEFAULT NULL,
  `reconstruction_attempts` json DEFAULT NULL,
  `historical_sources` json DEFAULT NULL,
  `description` text DEFAULT NULL,
  `historical_significance` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `ghost_varieties_type_idx` (`variety_type`),
  KEY `ghost_varieties_status_idx` (`conservation_status`),
  KEY `ghost_variety_name_idx` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table ghost_variety_images
CREATE TABLE `ghost_variety_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `url` text NOT NULL,
  `file_key` varchar(500) NOT NULL,
  `filename` varchar(255) DEFAULT NULL,
  `mime_type` varchar(50) DEFAULT NULL,
  `file_size` int DEFAULT NULL,
  `title` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `image_type` enum('botanical_illustration','photograph','herbarium','reconstruction','artistic','microscopy','other') DEFAULT 'botanical_illustration',
  `source` varchar(500) DEFAULT NULL,
  `attribution` text DEFAULT NULL,
  `year` int DEFAULT NULL,
  `license` varchar(100) DEFAULT NULL,
  `sort_order` int DEFAULT '0',
  `is_primary` tinyint(1) DEFAULT '0',
  `uploaded_by` int DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `gv_image_variety_idx` (`ghost_variety_id`),
  KEY `gv_image_sort_idx` (`ghost_variety_id`,`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table ghost_variety_molecule_links
CREATE TABLE `ghost_variety_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('dominant','characteristic','trace','reconstructed','historical','hypothetical','other') DEFAULT 'characteristic',
  `percentage` decimal(5,2) DEFAULT NULL,
  `min_percentage` decimal(5,2) DEFAULT NULL,
  `max_percentage` decimal(5,2) DEFAULT NULL,
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `source_type` enum('gc_ms_analysis','historical_text','reconstruction','comparative','expert_opinion','other') DEFAULT 'other',
  `notes` text DEFAULT NULL,
  `source_reference` text DEFAULT NULL,
  `analysis_year` int DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `gv_mol_link_variety_idx` (`ghost_variety_id`),
  KEY `gv_mol_link_molecule_idx` (`molecule_id`),
  UNIQUE KEY `unique_gv_molecule` (`ghost_variety_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table ghost_variety_plant_links
CREATE TABLE `ghost_variety_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `relationship_type` enum('parent_species','related_variety','hybrid_parent','descendant','comparison','reconstruction_base','other') DEFAULT 'parent_species',
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `genetic_similarity` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source_reference` text DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `gv_plant_link_variety_idx` (`ghost_variety_id`),
  KEY `gv_plant_link_plant_idx` (`plant_id`),
  UNIQUE KEY `unique_gv_plant` (`ghost_variety_id`,`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table glossary
CREATE TABLE `glossary` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term` varchar(255) NOT NULL,
  `definition` text NOT NULL,
  `category` enum('chimie','interaction','reaction','extraction','technique','molecule','concept','propriete','methodologie','formulation','protocole','dispositif','support','application','structure') NOT NULL,
  `context` text DEFAULT NULL,
  `examples` text DEFAULT NULL,
  `relatedTerms` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `term` (`term`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=150001;

-- table glossary_terms
CREATE TABLE `glossary_terms` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term` varchar(255) NOT NULL,
  `definition` text NOT NULL,
  `category` varchar(100) DEFAULT 'général',
  `letter` char(1) DEFAULT NULL,
  `source` varchar(255) DEFAULT 'Glossaire olfactif PERFUMUM',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_term` (`term`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table heritage_chemotypes_timeline
CREATE TABLE `heritage_chemotypes_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `period_code` varchar(50) NOT NULL,
  `period_name` varchar(255) NOT NULL,
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `region_code` varchar(50) DEFAULT NULL,
  `region_name` varchar(255) DEFAULT NULL,
  `chemotype_class` enum('alkaloid','cannabinoid','terpene','sesquiterpene','monoterpene','phenolic','flavonoid','other') DEFAULT NULL,
  `description` text DEFAULT NULL,
  `historical_context` text DEFAULT NULL,
  `evidence_count` int DEFAULT '0',
  `primary_sources` json DEFAULT NULL,
  `linked_molecule_ids` json DEFAULT NULL,
  `linked_main_molecule_ids` json DEFAULT NULL,
  `analytical_methods` json DEFAULT NULL,
  `color` varchar(20) DEFAULT '#6366f1',
  `display_order` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `heritage_timeline_period_idx` (`period_code`),
  KEY `heritage_timeline_region_idx` (`region_code`),
  KEY `heritage_timeline_chemotype_idx` (`chemotype_class`),
  KEY `heritage_timeline_year_idx` (`start_year`,`end_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table historic_cigarettes
CREATE TABLE `historic_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `name_original` varchar(255) DEFAULT NULL,
  `region` varchar(100) NOT NULL,
  `country` varchar(100) NOT NULL,
  `manufacturer` varchar(255) DEFAULT NULL,
  `creation_year` int DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  `format` varchar(100) DEFAULT NULL,
  `has_filter` tinyint(1) DEFAULT '1',
  `price_historical` varchar(100) DEFAULT NULL,
  `tobacco_composition` text DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `character_description` varchar(255) DEFAULT NULL,
  `dominant_notes` text DEFAULT NULL,
  `perfumery_score` decimal(3,1) DEFAULT NULL,
  `perfumery_applications` text DEFAULT NULL,
  `perfumery_approach` text DEFAULT NULL,
  `tier` int DEFAULT NULL,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table historical_cigarettes
CREATE TABLE `historical_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `brand_name` varchar(255) NOT NULL,
  `manufacturer` varchar(255) DEFAULT NULL,
  `country_of_origin` varchar(100) DEFAULT NULL,
  `years_active` varchar(50) DEFAULT NULL,
  `year_introduced` int DEFAULT NULL,
  `year_discontinued` int DEFAULT NULL,
  `tobacco_blend` text DEFAULT NULL,
  `tobacco_types` text DEFAULT NULL,
  `additives` text DEFAULT NULL,
  `flavor_profile` text DEFAULT NULL,
  `nicotine_content` decimal(5,2) DEFAULT NULL,
  `tar_content` decimal(5,2) DEFAULT NULL,
  `filter_type` varchar(100) DEFAULT NULL,
  `packaging_description` text DEFAULT NULL,
  `marketing_claims` text DEFAULT NULL,
  `historical_significance` text DEFAULT NULL,
  `discontinuation_reason` text DEFAULT NULL,
  `collector_value` varchar(100) DEFAULT NULL,
  `related_brands` text DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `image_url` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table historical_trade_routes
CREATE TABLE `historical_trade_routes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `alternative_names` json DEFAULT NULL,
  `description` text DEFAULT NULL,
  `start_point` varchar(255) DEFAULT NULL,
  `end_point` varchar(255) DEFAULT NULL,
  `waypoints` json DEFAULT NULL,
  `route_path` json DEFAULT NULL,
  `total_distance` int DEFAULT NULL,
  `active_from` int DEFAULT NULL,
  `active_to` int DEFAULT NULL,
  `peak_period` varchar(255) DEFAULT NULL,
  `traded_goods` json DEFAULT NULL,
  `olfactive_goods` json DEFAULT NULL,
  `related_molecules` json DEFAULT NULL,
  `related_plants` json DEFAULT NULL,
  `civilizations_involved` json DEFAULT NULL,
  `cultural_exchanges` json DEFAULT NULL,
  `route_type` enum('terrestre','maritime','fluviale','mixte') DEFAULT NULL,
  `importance` enum('locale','regionale','continentale','mondiale') DEFAULT NULL,
  `sources` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `map_url` varchar(500) DEFAULT NULL,
  `verified` tinyint DEFAULT '0',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table ifra_categories
CREATE TABLE `ifra_categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `name_fr` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `description_fr` text DEFAULT NULL,
  `examples` text DEFAULT NULL,
  `examples_fr` text DEFAULT NULL,
  `exposure_level` enum('very_high','high','medium','low','very_low') DEFAULT NULL,
  `skin_contact` enum('direct_prolonged','direct_brief','indirect','none') DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table ifra_restrictions
CREATE TABLE `ifra_restrictions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `ifra_amendment` varchar(20) DEFAULT NULL,
  `effective_date` timestamp NULL DEFAULT NULL,
  `category_1` decimal(6,4) DEFAULT NULL,
  `category_2` decimal(6,4) DEFAULT NULL,
  `category_3` decimal(6,4) DEFAULT NULL,
  `category_4` decimal(6,4) DEFAULT NULL,
  `category_5a` decimal(6,4) DEFAULT NULL,
  `category_5b` decimal(6,4) DEFAULT NULL,
  `category_5c` decimal(6,4) DEFAULT NULL,
  `category_5d` decimal(6,4) DEFAULT NULL,
  `category_6` decimal(6,4) DEFAULT NULL,
  `category_7a` decimal(6,4) DEFAULT NULL,
  `category_7b` decimal(6,4) DEFAULT NULL,
  `category_8` decimal(6,4) DEFAULT NULL,
  `category_9` decimal(6,4) DEFAULT NULL,
  `category_10a` decimal(6,4) DEFAULT NULL,
  `category_10b` decimal(6,4) DEFAULT NULL,
  `category_11a` decimal(6,4) DEFAULT NULL,
  `category_11b` decimal(6,4) DEFAULT NULL,
  `restriction_type` enum('prohibited','restricted','specification','no_restriction') DEFAULT 'no_restriction',
  `reason_for_restriction` text DEFAULT NULL,
  `alternative_suggestions` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`molecule_id`),
  CONSTRAINT `ifra_restrictions_fk_1` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table impact_metrics
CREATE TABLE `impact_metrics` (
  `id` int NOT NULL AUTO_INCREMENT,
  `year` int NOT NULL,
  `genomes_sequenced_target` int DEFAULT '0',
  `chemical_profiles_target` int DEFAULT '0',
  `documents_digitized_target` int DEFAULT '0',
  `citizen_contributors_target` int DEFAULT '0',
  `partners_target` int DEFAULT '0',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `year` (`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table installation_families
CREATE TABLE `installation_families` (
  `installationId` int NOT NULL,
  `familyId` int NOT NULL,
  KEY `installation_families_installationId_installations_id_fk` (`installationId`),
  KEY `installation_families_familyId_families_id_fk` (`familyId`),
  CONSTRAINT `installation_families_installationId_installations_id_fk` FOREIGN KEY (`installationId`) REFERENCES `installations` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `installation_families_familyId_families_id_fk` FOREIGN KEY (`familyId`) REFERENCES `families` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table installation_recettes
CREATE TABLE `installation_recettes` (
  `installationId` int NOT NULL,
  `recetteId` int NOT NULL,
  KEY `installation_recettes_installationId_installations_id_fk` (`installationId`),
  KEY `installation_recettes_recetteId_recettes_id_fk` (`recetteId`),
  CONSTRAINT `installation_recettes_installationId_installations_id_fk` FOREIGN KEY (`installationId`) REFERENCES `installations` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `installation_recettes_recetteId_recettes_id_fk` FOREIGN KEY (`recetteId`) REFERENCES `recettes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table installations
CREATE TABLE `installations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `concept` text DEFAULT NULL,
  `materials` text DEFAULT NULL,
  `diffusionMode` text DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `date` timestamp NULL DEFAULT NULL,
  `documentation` text DEFAULT NULL,
  `visitorExperience` text DEFAULT NULL,
  `theoreticalScope` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table inventory_entries
CREATE TABLE `inventory_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` varchar(30) NOT NULL,
  `raw_material_id` int NOT NULL,
  `purchase_date` timestamp NOT NULL,
  `supplier_id` int DEFAULT NULL,
  `supplier_name` varchar(255) DEFAULT NULL,
  `quantity` decimal(10,2) NOT NULL,
  `unit` enum('ml','g','kg','L','oz','lb') NOT NULL DEFAULT 'ml',
  `remaining_quantity` decimal(10,2) DEFAULT NULL,
  `price` decimal(10,2) NOT NULL,
  `currency` varchar(3) NOT NULL DEFAULT 'CHF',
  `price_per_unit` decimal(10,4) DEFAULT NULL,
  `batch_number` varchar(100) DEFAULT NULL,
  `expiration_date` timestamp NULL DEFAULT NULL,
  `storage_location` varchar(255) DEFAULT NULL,
  `storage_conditions` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `quality_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `inventory_raw_material_idx` (`raw_material_id`),
  KEY `inventory_supplier_idx` (`supplier_id`),
  KEY `inventory_purchase_date_idx` (`purchase_date`),
  UNIQUE KEY `entry_id` (`entry_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table journey_items
CREATE TABLE `journey_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `journey_id` int NOT NULL,
  `item_type` enum('terroir','plant','molecule') NOT NULL,
  `terroir_id` int DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `sort_order` int DEFAULT '0',
  `step_number` int DEFAULT NULL,
  `group_name` varchar(100) DEFAULT NULL,
  `context_description` text DEFAULT NULL,
  `is_highlight` tinyint(1) DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `journey_item_journey_idx` (`journey_id`),
  KEY `journey_item_type_idx` (`item_type`),
  KEY `journey_item_order_idx` (`journey_id`,`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=3870001;

-- table laboratoire
CREATE TABLE `laboratoire` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `botanicalName` varchar(255) DEFAULT NULL,
  `type` enum('huile_essentielle','absolu','resinoid','concrete','co2','teinture','poudre','alcoolat','autre') NOT NULL,
  `olfactiveFamily` text DEFAULT NULL,
  `note` enum('tete','coeur','fond','tete_coeur','coeur_fond') DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `extractionMethod` enum('distillation','extraction_solvant','co2_supercritique','co2_sous_critique','percolation_froide','expression','teinture','autre') DEFAULT NULL,
  `olfactiveProfile` text DEFAULT NULL,
  `character` text DEFAULT NULL,
  `supplier` varchar(255) DEFAULT NULL,
  `pricePerMl` int DEFAULT NULL,
  `stock` int DEFAULT NULL,
  `purchaseDate` timestamp NULL DEFAULT NULL,
  `status` enum('en_stock','a_commander','epuise') DEFAULT 'en_stock',
  `technicalNotes` text DEFAULT NULL,
  `manipulationNotes` text DEFAULT NULL,
  `maxTemperature` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=150001;

-- table laboratoire_molecules
CREATE TABLE `laboratoire_molecules` (
  `laboratoireId` int NOT NULL,
  `moleculeId` int NOT NULL,
  KEY `laboratoire_molecules_laboratoireId_laboratoire_id_fk` (`laboratoireId`),
  KEY `laboratoire_molecules_moleculeId_molecules_id_fk` (`moleculeId`),
  CONSTRAINT `laboratoire_molecules_laboratoireId_laboratoire_id_fk` FOREIGN KEY (`laboratoireId`) REFERENCES `laboratoire` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `laboratoire_molecules_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table laboratoire_recettes
CREATE TABLE `laboratoire_recettes` (
  `laboratoireId` int NOT NULL,
  `recetteId` int NOT NULL,
  KEY `laboratoire_recettes_laboratoireId_laboratoire_id_fk` (`laboratoireId`),
  KEY `laboratoire_recettes_recetteId_recettes_id_fk` (`recetteId`),
  CONSTRAINT `laboratoire_recettes_laboratoireId_laboratoire_id_fk` FOREIGN KEY (`laboratoireId`) REFERENCES `laboratoire` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `laboratoire_recettes_recetteId_recettes_id_fk` FOREIGN KEY (`recetteId`) REFERENCES `recettes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table landrace_pyrolysis_profiles
CREATE TABLE `landrace_pyrolysis_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_name` varchar(255) NOT NULL,
  `region` varchar(100) DEFAULT NULL,
  `cannabis_type` varchar(50) DEFAULT NULL,
  `dominant_terpene` varchar(100) DEFAULT NULL,
  `terpene_percentage` varchar(20) DEFAULT NULL,
  `pyrolysis_products` text DEFAULT NULL,
  `smoke_signature` text DEFAULT NULL,
  `toxicity_level` enum('low','moderate','moderate_high','high','very_high') DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table landrace_terpene_profiles
CREATE TABLE `landrace_terpene_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int DEFAULT NULL,
  `landrace_name` varchar(100) NOT NULL,
  `terpene_name` varchar(100) NOT NULL,
  `terpene_category` varchar(50) DEFAULT NULL,
  `concentration_ppm` decimal(10,4) DEFAULT NULL,
  `concentration_percent` decimal(8,6) DEFAULT NULL,
  `relative_abundance` decimal(5,2) DEFAULT NULL,
  `detection_method` varchar(50) DEFAULT 'GC-MS',
  `retention_time` decimal(8,4) DEFAULT NULL,
  `peak_area` decimal(15,2) DEFAULT NULL,
  `olfactory_contribution` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source_reference` varchar(255) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`landrace_id`),
  CONSTRAINT `landrace_terpene_profiles_fk_1` FOREIGN KEY (`landrace_id`) REFERENCES `tobacco_landraces` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table landrace_terpenes
CREATE TABLE `landrace_terpenes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int NOT NULL,
  `terpene_name` varchar(100) NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `percentage_range` varchar(50) DEFAULT NULL,
  `aromatic_notes` text DEFAULT NULL,
  `natural_sources` text DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table landraces
CREATE TABLE `landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `origin_country` varchar(100) NOT NULL,
  `origin_region` varchar(255) DEFAULT NULL,
  `native_terroir` int DEFAULT NULL,
  `historical_period` varchar(100) DEFAULT NULL,
  `cultural_significance` text DEFAULT NULL,
  `genetic_diversity` text DEFAULT NULL,
  `molecular_profile` json DEFAULT NULL,
  `aroma_characteristics` text DEFAULT NULL,
  `flavor_profile` text DEFAULT NULL,
  `growth_characteristics` text DEFAULT NULL,
  `yield_data` json DEFAULT NULL,
  `disease_resistance` text DEFAULT NULL,
  `climate_adaptation` text DEFAULT NULL,
  `modern_availability` varchar(100) DEFAULT NULL,
  `seed_banks` text DEFAULT NULL,
  `modern_substitutes` text DEFAULT NULL,
  `conservation_status` varchar(100) DEFAULT NULL,
  `studies_and_research` text DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table leaf_economies
CREATE TABLE `leaf_economies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(50) NOT NULL,
  `date` timestamp NULL DEFAULT NULL,
  `island` enum('san_andres','providencia','autre') DEFAULT NULL,
  `precise_location` varchar(255) DEFAULT NULL,
  `source_contact` text DEFAULT NULL,
  `category` enum('aromatique','tabac','cannabis') NOT NULL,
  `species` varchar(255) DEFAULT NULL,
  `claimed_variety` varchar(255) DEFAULT NULL,
  `used_part` enum('feuille','fleur','resine','tige','autre') DEFAULT NULL,
  `state` enum('frais','sec','rehydrate') DEFAULT NULL,
  `curing_treatment` enum('aucun','air_cured','flue_cured','sun_cured','autre') DEFAULT NULL,
  `extraction` enum('aucune','maceration_alcool','maceration_mct','distillation','headspace') DEFAULT NULL,
  `ratio_parameters` varchar(255) DEFAULT NULL,
  `duration` varchar(100) DEFAULT NULL,
  `odor_notes` text DEFAULT NULL,
  `climatic_axis` text DEFAULT NULL,
  `usage` text DEFAULT NULL,
  `analysis_available` int DEFAULT '0',
  `analysis_method` enum('gc_ms','hplc','autre') DEFAULT NULL,
  `top_molecules_list` text DEFAULT NULL,
  `top_molecule_1` varchar(255) DEFAULT NULL,
  `top_molecule_2` varchar(255) DEFAULT NULL,
  `top_molecule_3` varchar(255) DEFAULT NULL,
  `relative_percentages` text DEFAULT NULL,
  `absorbe_interpretation` text DEFAULT NULL,
  `status` enum('brut','a_analyser','analyse','traduction','archive') DEFAULT 'brut',
  `media_links` text DEFAULT NULL,
  `ethical_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `image_url` varchar(500) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `leaf_economies_sample_id_unique` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5280001;

-- table leaf_economy_molecules
CREATE TABLE `leaf_economy_molecules` (
  `leaf_economy_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  KEY `leaf_economy_molecules_leaf_economy_id_leaf_economies_id_fk` (`leaf_economy_id`),
  KEY `leaf_economy_molecules_molecule_id_molecules_id_fk` (`molecule_id`),
  CONSTRAINT `leaf_economy_molecules_leaf_economy_id_leaf_economies_id_fk` FOREIGN KEY (`leaf_economy_id`) REFERENCES `leaf_economies` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `leaf_economy_molecules_molecule_id_molecules_id_fk` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table lost_molecules
CREATE TABLE `lost_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` varchar(100) NOT NULL,
  `name` varchar(255) NOT NULL,
  `molecule_class` varchar(100) DEFAULT NULL,
  `formula` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `linked_molecule_id` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `lost_molecules_molecule_id_unique` (`molecule_id`),
  KEY `lost_molecules_class_idx` (`molecule_class`),
  KEY `lost_molecules_linked_idx` (`linked_molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table lost_varieties
CREATE TABLE `lost_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lost_variety_id` varchar(30) NOT NULL,
  `plant_id` int DEFAULT NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `historical_names` json DEFAULT NULL,
  `extinction_status` enum('extinct','extinct_in_wild','presumed_extinct','possibly_extinct','rediscovered') NOT NULL,
  `last_known_date` int DEFAULT NULL,
  `extinction_date` int DEFAULT NULL,
  `extinction_cause` enum('overexploitation','habitat_loss','climate_change','disease','hybridization','war_conflict','unknown') DEFAULT NULL,
  `extinction_details` text DEFAULT NULL,
  `historical_range` json DEFAULT NULL,
  `morphological_description` text DEFAULT NULL,
  `olfactive_description` text DEFAULT NULL,
  `therapeutic_uses` text DEFAULT NULL,
  `cultural_significance` text DEFAULT NULL,
  `hypothetical_molecular_profile` json DEFAULT NULL,
  `reconstruction_possibility` enum('possible','partial','unlikely','impossible') DEFAULT 'partial',
  `reconstruction_notes` text DEFAULT NULL,
  `closest_living_relatives` json DEFAULT NULL,
  `primary_sources` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `lv_plant_idx` (`plant_id`),
  KEY `lv_status_idx` (`extinction_status`),
  UNIQUE KEY `lost_variety_id` (`lost_variety_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table material_sources
CREATE TABLE `material_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `material_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `plant_part` enum('feuille','fleur','fruit','graine','ecorce','bois','racine','rhizome','resine','gomme','latex','mousse','lichen','algue','entier','secretion','autre') DEFAULT NULL,
  `extraction_method` enum('distillation_vapeur','expression_a_froid','extraction_solvant','co2_supercritique','enfleurage','maceration','percolation','hydrodistillation','autre') DEFAULT NULL,
  `yield_percentage` decimal(5,3) DEFAULT NULL,
  `quality_grade` enum('premium','standard','industriel') DEFAULT 'standard',
  `terroir_id` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `ms_material_idx` (`material_id`),
  KEY `ms_plant_idx` (`plant_id`),
  UNIQUE KEY `ms_unique_link` (`material_id`,`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table memory_olfaction_concepts
CREATE TABLE `memory_olfaction_concepts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `type` enum('phenomenon','brain_structure','memory_type','mechanism','disorder','therapy','ritual') NOT NULL,
  `definition` text DEFAULT NULL,
  `description` text DEFAULT NULL,
  `scientific_basis` text DEFAULT NULL,
  `historical_context` text DEFAULT NULL,
  `key_researchers` text DEFAULT NULL,
  `seminal_papers` text DEFAULT NULL,
  `illustration` varchar(1000) DEFAULT NULL,
  `diagrams` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `memory_concept_type_idx` (`type`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table milestones
CREATE TABLE `milestones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `type` enum('prototype','discovery','collaboration','publication','other') NOT NULL DEFAULT 'other',
  `molecule_id` int DEFAULT NULL,
  `user_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table modification_history
CREATE TABLE `modification_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `entity_type` enum('molecule','recette','accord','famille','matiere','prototype','synergie','tradition') NOT NULL,
  `entity_id` int NOT NULL,
  `operation` enum('create','update','delete') NOT NULL,
  `state_before` json DEFAULT NULL,
  `state_after` json DEFAULT NULL,
  `description` text DEFAULT NULL,
  `is_undone` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `undone_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `user_id_idx` (`user_id`),
  KEY `entity_type_idx` (`entity_type`),
  KEY `entity_id_idx` (`entity_id`),
  KEY `created_at_idx` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecular_comparisons
CREATE TABLE `molecular_comparisons` (
  `id` int NOT NULL AUTO_INCREMENT,
  `comparison_id` varchar(30) NOT NULL,
  `ancient_profile_id` int NOT NULL,
  `modern_variety_id` int NOT NULL,
  `lost_variety_id` int DEFAULT NULL,
  `overall_similarity` int DEFAULT NULL,
  `terpene_profile_similarity` int DEFAULT NULL,
  `olfactive_profile_similarity` int DEFAULT NULL,
  `molecular_differences` json DEFAULT NULL,
  `lost_molecules` json DEFAULT NULL,
  `gained_molecules` json DEFAULT NULL,
  `analysis_notes` text DEFAULT NULL,
  `evolution_hypothesis` text DEFAULT NULL,
  `selection_pressures` json DEFAULT NULL,
  `reconstruction_relevance` enum('critical','important','useful','marginal') DEFAULT 'useful',
  `reconstruction_notes` text DEFAULT NULL,
  `comparison_date` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `analyst` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `mc_ancient_profile_idx` (`ancient_profile_id`),
  KEY `mc_modern_variety_idx` (`modern_variety_id`),
  KEY `mc_lost_variety_idx` (`lost_variety_id`),
  UNIQUE KEY `comparison_id` (`comparison_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecular_interactions
CREATE TABLE `molecular_interactions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `interaction_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `source_category` enum('tabac_cannabis','tabac_parfum','cannabis_parfum','tabac_cannabis_parfum') NOT NULL,
  `molecule1_id` int DEFAULT NULL,
  `molecule2_id` int DEFAULT NULL,
  `molecule3_id` int DEFAULT NULL,
  `terpene_profile` json DEFAULT NULL,
  `synergy_type` enum('entourage','potentiation','bridge','stabilization','transformation','masking') NOT NULL,
  `compatibility_score` int NOT NULL DEFAULT '50',
  `description` text DEFAULT NULL,
  `olfactive_result` text DEFAULT NULL,
  `applications` text DEFAULT NULL,
  `scientific_basis` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `molecular_interactions_source_idx` (`source_category`),
  KEY `molecular_interactions_synergy_idx` (`synergy_type`),
  UNIQUE KEY `interaction_id` (`interaction_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table molecular_markers
CREATE TABLE `molecular_markers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `marker_id` varchar(50) NOT NULL,
  `botanical_family` varchar(100) NOT NULL,
  `molecule_name` varchar(255) NOT NULL,
  `cas_number` varchar(20) DEFAULT NULL,
  `typical_percentage` decimal(5,2) DEFAULT NULL,
  `is_key_marker` tinyint(1) DEFAULT '0',
  `biosynthesis_pathway` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `mm_family_idx` (`botanical_family`),
  UNIQUE KEY `marker_id` (`marker_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table molecular_protocols
CREATE TABLE `molecular_protocols` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `linked_study_id` int DEFAULT NULL,
  `objective` text DEFAULT NULL,
  `olfactive_architecture` text DEFAULT NULL,
  `function` text DEFAULT NULL,
  `head_palette` json DEFAULT NULL,
  `heart_palette` json DEFAULT NULL,
  `base_palette` json DEFAULT NULL,
  `head_ratio` int DEFAULT '25',
  `heart_ratio` int DEFAULT '45',
  `base_ratio` int DEFAULT '30',
  `formulation_protocol` text DEFAULT NULL,
  `sensory_tests` text DEFAULT NULL,
  `typical_failures` text DEFAULT NULL,
  `status` enum('conceptual','testing','validated') DEFAULT 'conceptual',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table molecular_transformations
CREATE TABLE `molecular_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_molecule_id` int DEFAULT NULL,
  `source_molecule_name` varchar(255) NOT NULL,
  `product_molecule_id` int DEFAULT NULL,
  `product_molecule_name` varchar(255) NOT NULL,
  `transformation_type` enum('pyrolysis','oxidation','isomerization','dehydration','cyclization','ring_opening','polymerization','degradation','maillard','caramelization','other') NOT NULL DEFAULT 'pyrolysis',
  `temperature_min` int DEFAULT NULL,
  `temperature_max` int DEFAULT NULL,
  `temperature_optimal` int DEFAULT NULL,
  `yield_percent` decimal(5,2) DEFAULT NULL,
  `olfactory_change_description` text DEFAULT NULL,
  `source_olfactory_notes` varchar(500) DEFAULT NULL,
  `product_olfactory_notes` varchar(500) DEFAULT NULL,
  `relevance_context` enum('tobacco_combustion','tobacco_heating','incense_burning','essential_oil_distillation','perfume_aging','food_cooking','industrial_process','natural_degradation','other') DEFAULT 'tobacco_combustion',
  `source_reference` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`source_molecule_id`),
  KEY `fk_2` (`product_molecule_id`),
  CONSTRAINT `molecular_transformations_fk_1` FOREIGN KEY (`source_molecule_id`) REFERENCES `molecules` (`id`) ON DELETE SET NULL,
  CONSTRAINT `molecular_transformations_fk_2` FOREIGN KEY (`product_molecule_id`) REFERENCES `molecules` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table molecule_accords
CREATE TABLE `molecule_accords` (
  `moleculeId` int NOT NULL,
  `accordId` int NOT NULL,
  KEY `molecule_accords_moleculeId_molecules_id_fk` (`moleculeId`),
  KEY `molecule_accords_accordId_accords_id_fk` (`accordId`),
  CONSTRAINT `molecule_accords_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `molecule_accords_accordId_accords_id_fk` FOREIGN KEY (`accordId`) REFERENCES `accords` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecule_analytical_methods
CREATE TABLE `molecule_analytical_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `method_id` int NOT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  `detection_limit` decimal(10,6) DEFAULT NULL,
  `detection_unit` varchar(20) DEFAULT NULL,
  `accuracy` decimal(5,2) DEFAULT NULL,
  `analysis_date` timestamp NULL DEFAULT NULL,
  `laboratory_name` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_molecule_method` (`molecule_id`,`method_id`),
  KEY `mol_method_molecule_idx` (`molecule_id`),
  KEY `mol_method_method_idx` (`method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table molecule_chemical_families
CREATE TABLE `molecule_chemical_families` (
  `moleculeId` int NOT NULL,
  `chemicalFamilyId` int NOT NULL,
  PRIMARY KEY (`moleculeId`,`chemicalFamilyId`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_2` (`chemicalFamilyId`),
  CONSTRAINT `molecule_chemical_families_fk_1` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE CASCADE,
  CONSTRAINT `molecule_chemical_families_fk_2` FOREIGN KEY (`chemicalFamilyId`) REFERENCES `chemical_families` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecule_contributions
CREATE TABLE `molecule_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) DEFAULT NULL,
  `contribution_type` enum('source','therapeutic','usage','synonym','image','note') NOT NULL,
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `source_title` varchar(500) DEFAULT NULL,
  `source_authors` varchar(500) DEFAULT NULL,
  `source_year` int DEFAULT NULL,
  `source_doi` varchar(200) DEFAULT NULL,
  `source_url` text DEFAULT NULL,
  `therapeutic_property` varchar(300) DEFAULT NULL,
  `therapeutic_evidence` varchar(100) DEFAULT NULL,
  `therapeutic_notes` text DEFAULT NULL,
  `usage_context` varchar(300) DEFAULT NULL,
  `usage_description` text DEFAULT NULL,
  `synonym_name` varchar(255) DEFAULT NULL,
  `synonym_language` varchar(50) DEFAULT NULL,
  `image_url` text DEFAULT NULL,
  `image_caption` varchar(500) DEFAULT NULL,
  `note_content` text DEFAULT NULL,
  `note_category` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `bibliography_refs` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_molecule_id` (`molecule_id`),
  KEY `idx_status` (`status`),
  KEY `idx_user_id` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecule_evidence
CREATE TABLE `molecule_evidence` (
  `id` int NOT NULL AUTO_INCREMENT,
  `evidence_id` varchar(100) NOT NULL,
  `lost_molecule_id` int NOT NULL,
  `molecule_name` varchar(255) DEFAULT NULL,
  `marker_type` varchar(100) DEFAULT NULL,
  `process_context` varchar(255) DEFAULT NULL,
  `method` varchar(255) DEFAULT NULL,
  `time_context` varchar(500) DEFAULT NULL,
  `region_context` varchar(255) DEFAULT NULL,
  `entity_type` enum('plant','animal','material','reference') DEFAULT NULL,
  `entity_name` varchar(255) DEFAULT NULL,
  `entity_id` varchar(100) DEFAULT NULL,
  `claim_summary` text DEFAULT NULL,
  `confidence` enum('low','medium','high') DEFAULT 'medium',
  `reference_id` varchar(100) DEFAULT NULL,
  `reference_title` text DEFAULT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `url` text DEFAULT NULL,
  `tags` text DEFAULT NULL,
  `evidence_notes` text DEFAULT NULL,
  `method_id` varchar(30) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `molecule_evidence_evidence_id_unique` (`evidence_id`),
  KEY `molecule_evidence_molecule_idx` (`lost_molecule_id`),
  KEY `molecule_evidence_marker_type_idx` (`marker_type`),
  KEY `molecule_evidence_confidence_idx` (`confidence`),
  KEY `molecule_evidence_entity_type_idx` (`entity_type`),
  KEY `molecule_evidence_method_idx` (`method_id`),
  KEY `molecule_evidence_reference_idx` (`reference_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table molecule_families
CREATE TABLE `molecule_families` (
  `moleculeId` int NOT NULL,
  `familyId` int NOT NULL,
  KEY `molecule_families_moleculeId_molecules_id_fk` (`moleculeId`),
  KEY `molecule_families_familyId_families_id_fk` (`familyId`),
  CONSTRAINT `molecule_families_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `molecule_families_familyId_families_id_fk` FOREIGN KEY (`familyId`) REFERENCES `families` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecule_links_unified
CREATE TABLE `molecule_links_unified`(
`id` int,
`molecule_id` int,
`link_type` int,
`target_id` int,
`target_name` int,
`metadata` int,
`created_at` int
)ENGINE=MyISAM;

-- table molecule_notes
CREATE TABLE `molecule_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `note` text NOT NULL,
  `tags` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_user_molecule_note` (`user_id`,`molecule_id`),
  KEY `fk_2` (`molecule_id`),
  CONSTRAINT `molecule_notes_fk_1` FOREIGN KEY (`user_id`) REFERENCES `users` (`id`),
  CONSTRAINT `molecule_notes_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=2640001;

-- table molecule_notes_view
CREATE TABLE `molecule_notes_view`(
`id` int,
`user_id` int,
`user_name` int,
`molecule_id` int,
`molecule_name` int,
`note` int,
`tags` int,
`created_at` int,
`updated_at` int
)ENGINE=MyISAM;

-- table molecule_origins
CREATE TABLE `molecule_origins` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `origin_id` int NOT NULL,
  `is_primary_origin` tinyint DEFAULT '0',
  `quality_rating` int DEFAULT NULL,
  `production_volume` varchar(100) DEFAULT NULL,
  `price_range` varchar(100) DEFAULT NULL,
  `specific_characteristics` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_molecule_origin` (`molecule_id`,`origin_id`),
  KEY `fk_2` (`origin_id`),
  CONSTRAINT `molecule_origins_fk_1` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE,
  CONSTRAINT `molecule_origins_fk_2` FOREIGN KEY (`origin_id`) REFERENCES `geographic_origins` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5280001;

-- table molecule_perfumes
CREATE TABLE `molecule_perfumes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `perfume_name` varchar(255) NOT NULL,
  `perfume_house` varchar(255) NOT NULL,
  `perfumer` varchar(255) DEFAULT NULL,
  `year` int DEFAULT NULL,
  `role_in_perfume` enum('accord_principal','note_coeur','note_tete','note_fond','signature','ingredient_cle') NOT NULL DEFAULT 'ingredient_cle',
  `concentration` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `mp_molecule_idx` (`molecule_id`),
  UNIQUE KEY `unique_molecule_perfume` (`molecule_id`,`perfume_name`),
  CONSTRAINT `molecule_perfumes_fk_1` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table molecule_plant_sources
CREATE TABLE `molecule_plant_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `plant_part` varchar(100) DEFAULT NULL,
  `percentage_in_plant` decimal(5,3) DEFAULT NULL,
  `percentage_in_oil` decimal(5,2) DEFAULT NULL,
  `variability` enum('stable','variable','tres_variable','chemotype_dependant') DEFAULT NULL,
  `is_main_source` int DEFAULT '0',
  `is_primary_source` int DEFAULT '0',
  `best_extraction_method` varchar(100) DEFAULT NULL,
  `extraction_yield` decimal(5,3) DEFAULT NULL,
  `refs` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`molecule_id`),
  KEY `fk_2` (`plant_id`),
  CONSTRAINT `molecule_plant_sources_fk_1` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`),
  CONSTRAINT `molecule_plant_sources_fk_2` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table molecule_recettes
CREATE TABLE `molecule_recettes` (
  `moleculeId` int NOT NULL,
  `recetteId` int NOT NULL,
  KEY `molecule_recettes_moleculeId_molecules_id_fk` (`moleculeId`),
  KEY `molecule_recettes_recetteId_recettes_id_fk` (`recetteId`),
  CONSTRAINT `molecule_recettes_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `molecule_recettes_recetteId_recettes_id_fk` FOREIGN KEY (`recetteId`) REFERENCES `recettes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table molecule_synergies
CREATE TABLE `molecule_synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule1_id` int NOT NULL,
  `molecule2_id` int NOT NULL,
  `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') COLLATE utf8mb4_unicode_ci NOT NULL,
  `description` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `chemical_mechanism` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `applications` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_molecule_pair` (`molecule1_id`,`molecule2_id`),
  KEY `fk_2` (`molecule2_id`),
  CONSTRAINT `molecule_synergies_fk_1` FOREIGN KEY (`molecule1_id`) REFERENCES `molecules` (`id`),
  CONSTRAINT `molecule_synergies_fk_2` FOREIGN KEY (`molecule2_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=370002;

-- table molecule_synergies_view
CREATE TABLE `molecule_synergies_view`(
`id` int,
`molecule1_id` int,
`molecule1_name` int,
`molecule2_id` int,
`molecule2_name` int,
`type` int,
`description` int,
`chemical_mechanism` int,
`applications` int,
`createdAt` int
)ENGINE=MyISAM;

-- table molecules
CREATE TABLE `molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `formula` varchar(100) DEFAULT NULL,
  `chemicalFamily` text DEFAULT NULL,
  `olfactiveProfile` text DEFAULT NULL,
  `functionalEffect` text DEFAULT NULL,
  `threshold` varchar(50) DEFAULT NULL,
  `toxicityRemarks` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `family` text DEFAULT NULL,
  `chemicalFormula` varchar(100) DEFAULT NULL,
  `emotionalResonance` text DEFAULT NULL,
  `sourceOrigin` text DEFAULT NULL,
  `concentration` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `emotion` text DEFAULT NULL,
  `molecularWeight` int DEFAULT NULL,
  `boilingPoint` int DEFAULT NULL,
  `logP` int DEFAULT NULL,
  `volatility` int DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `complexity` int DEFAULT NULL,
  `botanicalSources` text DEFAULT NULL,
  `extractionMethod` text DEFAULT NULL,
  `therapeuticProperties` text DEFAULT NULL,
  `radar_intensity` int DEFAULT '50',
  `radar_freshness` int DEFAULT '50',
  `radar_warmth` int DEFAULT '50',
  `radar_sweetness` int DEFAULT '50',
  `radar_spiciness` int DEFAULT '50',
  `radar_earthiness` int DEFAULT '50',
  `references` json DEFAULT NULL,
  `iupac_name` varchar(500) DEFAULT NULL,
  `cas_number` varchar(20) DEFAULT NULL,
  `chemical_class` enum('terpene','sesquiterpene','diterpene','monoterpene','aldehyde','ketone','alcohol','ester','ether','phenol','lactone','coumarin','musk','nitrile','sulfur_compound','heterocyclic','aromatic','aliphatic','other') DEFAULT NULL,
  `status` enum('draft','pending','validated','rejected') DEFAULT 'validated',
  `validation_status` enum('brouillon','en_revision','valide','rejete') DEFAULT 'valide',
  `validated_by` int DEFAULT NULL,
  `validated_at` timestamp NULL DEFAULT NULL,
  `contributor_id` int DEFAULT NULL,
  `pubchem_cid` int DEFAULT NULL,
  `smiles` text DEFAULT NULL,
  `inchi` text DEFAULT NULL,
  `inchi_key` varchar(27) DEFAULT NULL,
  `exact_mass` decimal(12,6) DEFAULT NULL,
  `xlogp` decimal(6,2) DEFAULT NULL,
  `tpsa` decimal(8,2) DEFAULT NULL,
  `h_bond_donor_count` int DEFAULT NULL,
  `h_bond_acceptor_count` int DEFAULT NULL,
  `rotatable_bond_count` int DEFAULT NULL,
  `heavy_atom_count` int DEFAULT NULL,
  `pubchem_synonyms` json DEFAULT NULL,
  `pubchem_enriched_at` timestamp NULL DEFAULT NULL,
  `chebi_id` varchar(50) DEFAULT NULL,
  `chebi_enriched_at` timestamp NULL DEFAULT NULL,
  `coconut_id` varchar(100) DEFAULT NULL,
  `np_likeness_score` decimal(10,4) DEFAULT NULL,
  `coconut_organisms` json DEFAULT NULL,
  `coconut_citations` json DEFAULT NULL,
  `coconut_enriched_at` datetime DEFAULT NULL,
  `ifra_status` enum('not_regulated','banned','restricted','specification_required') DEFAULT 'not_regulated',
  `ifra_data` json DEFAULT NULL,
  `ifra_enriched_at` datetime DEFAULT NULL,
  `flavornet_percepts` json DEFAULT NULL,
  `flavornet_kovats_ri` json DEFAULT NULL,
  `flavornet_enriched_at` datetime DEFAULT NULL,
  `olfactive_profile_json` json DEFAULT NULL COMMENT 'Standardized JSON array for olfactive profile (preferred over text)',
  `therapeutic_properties_json` json DEFAULT NULL COMMENT 'Standardized JSON array for therapeutic properties (preferred over text)',
  `wikidata_qid` varchar(20) DEFAULT NULL COMMENT 'Wikidata QID (e.g. Q193178 for linalool)',
  `wikidata_enriched_at` timestamp NULL DEFAULT NULL COMMENT 'When Wikidata data was fetched',
  `wikidata_kg_data` json DEFAULT NULL,
  `tags` json DEFAULT NULL,
  `name_en` varchar(255) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_molecules_family` (`family`(100)),
  KEY `idx_molecules_chemical_class` (`chemical_class`),
  KEY `idx_molecules_validation_status` (`validation_status`),
  KEY `idx_molecules_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=2653313;

-- table molecules_recettes
CREATE TABLE `molecules_recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `proportion` decimal(5,2) DEFAULT NULL COMMENT 'Proportion en pourcentage (0-100)',
  `notes` text COLLATE utf8mb4_unicode_ci DEFAULT NULL COMMENT 'Notes spécifiques à cette utilisation',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `role` enum('tête','cœur','fond') COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_molecule_recette` (`molecule_id`,`recette_id`),
  KEY `idx_molecule` (`molecule_id`),
  KEY `idx_recette` (`recette_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=690001 COMMENT='Table de liaison molecules-recettes avec proportions';

-- table ms_spectra
CREATE TABLE `ms_spectra` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compound_name` varchar(255) NOT NULL,
  `cas_number` varchar(50) DEFAULT NULL,
  `molecular_formula` varchar(100) DEFAULT NULL,
  `molecular_weight` decimal(10,4) DEFAULT NULL,
  `ionization_mode` enum('EI','CI','ESI','APCI') DEFAULT 'EI',
  `base_peak_mz` decimal(10,4) DEFAULT NULL,
  `base_peak_intensity` int DEFAULT '100',
  `spectrum_data` json DEFAULT NULL,
  `fragmentation_pattern` text DEFAULT NULL,
  `source` varchar(100) DEFAULT 'NIST',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `retention_index` decimal(10,2) DEFAULT NULL COMMENT 'Kovats Retention Index',
  `retention_index_type` varchar(20) DEFAULT NULL COMMENT 'Type: kovats, linear, etc.',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table notifications
CREATE TABLE `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` enum('import_orphan_molecules','new_contribution','validation_required','classification_milestone','system_alert','data_quality','other') NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `severity` enum('info','warning','error','success') NOT NULL DEFAULT 'info',
  `entity_type` varchar(50) DEFAULT NULL,
  `entity_id` int DEFAULT NULL,
  `metadata` json DEFAULT NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT '0',
  `read_at` timestamp NULL DEFAULT NULL,
  `read_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `notification_type_idx` (`type`),
  KEY `notification_read_idx` (`is_read`),
  KEY `notification_created_idx` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table odor_descriptors
CREATE TABLE `odor_descriptors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `frequency` int DEFAULT '0',
  `source` varchar(50) DEFAULT 'pred-o3',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_category` (`category`),
  KEY `idx_source` (`source`),
  UNIQUE KEY `descriptor_id` (`descriptor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfaction_memory
CREATE TABLE `olfaction_memory` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(500) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `category` enum('neurological','historical','psychological','cultural','scientific_study','artistic','therapeutic') NOT NULL,
  `summary` text DEFAULT NULL,
  `content` text DEFAULT NULL,
  `key_findings` text DEFAULT NULL,
  `authors` text DEFAULT NULL,
  `institutions` text DEFAULT NULL,
  `publication_date` timestamp NULL DEFAULT NULL,
  `source_url` varchar(1000) DEFAULT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `historical_period` varchar(255) DEFAULT NULL,
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `brain_regions` text DEFAULT NULL,
  `civilizations` text DEFAULT NULL,
  `tags` text DEFAULT NULL,
  `images` text DEFAULT NULL,
  `diagrams` text DEFAULT NULL,
  `videos` text DEFAULT NULL,
  `related_molecule_ids` text DEFAULT NULL,
  `related_plant_ids` text DEFAULT NULL,
  `related_archive_ids` text DEFAULT NULL,
  `status` enum('draft','review','published','archived') DEFAULT 'draft',
  `featured` tinyint(1) DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_by` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `olfaction_memory_category_idx` (`category`),
  KEY `olfaction_memory_status_idx` (`status`),
  KEY `olfaction_memory_featured_idx` (`featured`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfaction_memory_article_concepts
CREATE TABLE `olfaction_memory_article_concepts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `article_id` int NOT NULL,
  `concept_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `article_concept_article_idx` (`article_id`),
  KEY `article_concept_concept_idx` (`concept_id`),
  UNIQUE KEY `article_concept_unique` (`article_id`,`concept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table olfaction_memory_article_sources
CREATE TABLE `olfaction_memory_article_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `article_id` int NOT NULL,
  `source_id` int NOT NULL,
  `citation_context` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `article_source_article_idx` (`article_id`),
  KEY `article_source_source_idx` (`source_id`),
  UNIQUE KEY `article_source_unique` (`article_id`,`source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table olfaction_memory_sources
CREATE TABLE `olfaction_memory_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_type` enum('scientific_paper','book','book_chapter','thesis','conference','podcast','article','documentary','website') NOT NULL,
  `title` varchar(500) NOT NULL,
  `authors` text DEFAULT NULL,
  `publication_year` int DEFAULT NULL,
  `journal` varchar(255) DEFAULT NULL,
  `volume` varchar(50) DEFAULT NULL,
  `issue` varchar(50) DEFAULT NULL,
  `pages` varchar(50) DEFAULT NULL,
  `publisher` varchar(255) DEFAULT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `isbn` varchar(20) DEFAULT NULL,
  `url` varchar(1000) DEFAULT NULL,
  `abstract` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `relevance_score` int DEFAULT NULL,
  `key_topics` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `olfaction_source_type_idx` (`source_type`),
  KEY `olfaction_source_year_idx` (`publication_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfactive_archives
CREATE TABLE `olfactive_archives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(500) NOT NULL,
  `type` enum('manuscript','formula','archaeological','botanical_illustration') NOT NULL,
  `date_created` varchar(100) DEFAULT NULL,
  `civilization` varchar(255) DEFAULT NULL,
  `plant_ids` json DEFAULT NULL,
  `molecule_ids` json DEFAULT NULL,
  `description` text DEFAULT NULL,
  `provenance` text DEFAULT NULL,
  `authenticity_level` enum('confirmed','probable','hypothetical') NOT NULL DEFAULT 'probable',
  `references` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `olfactive_archives_type_idx` (`type`),
  KEY `olfactive_archives_civilization_idx` (`civilization`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfactive_emissions
CREATE TABLE `olfactive_emissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `tabac_id` int DEFAULT NULL,
  `plant_part` enum('fleur','feuille','fruit','zeste','graine','ecorce','bois','racine','rhizome','resine','plante_entiere','autre') DEFAULT NULL,
  `extraction_method` enum('hydrodistillation','entrainement_vapeur','expression_a_froid','extraction_co2','enfleurage','maceration','teinture','solvant_organique','pyrolyse','headspace','spme','autre') DEFAULT NULL,
  `percentage` decimal(8,4) DEFAULT NULL,
  `percentage_min` decimal(8,4) DEFAULT NULL,
  `percentage_max` decimal(8,4) DEFAULT NULL,
  `concentration_ppm` decimal(12,4) DEFAULT NULL,
  `concentration_unit` varchar(20) DEFAULT '%',
  `analysis_method` enum('gc_ms','gc_fid','hplc','rnm','headspace_gcms','spme_gcms','autre') DEFAULT NULL,
  `analysis_source` varchar(500) DEFAULT NULL,
  `geographic_origin` varchar(255) DEFAULT NULL,
  `retention_time` decimal(8,4) DEFAULT NULL,
  `match_quality` int DEFAULT NULL,
  `period_start` int DEFAULT NULL,
  `period_end` int DEFAULT NULL,
  `role` enum('majeur','secondaire','trace','variable','signature') DEFAULT NULL,
  `is_signature` tinyint(1) DEFAULT '0',
  `source_table` varchar(100) DEFAULT NULL,
  `source_id` int DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `oe_plant_idx` (`plant_id`),
  KEY `oe_molecule_idx` (`molecule_id`),
  KEY `oe_tabac_idx` (`tabac_id`),
  KEY `oe_method_idx` (`analysis_method`),
  KEY `oe_role_idx` (`role`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfactive_experiences
CREATE TABLE `olfactive_experiences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `emission_id` int DEFAULT NULL,
  `experiencer_type` enum('individual','collective','historical','fictional','scientific') NOT NULL DEFAULT 'individual',
  `experiencer_name` varchar(255) DEFAULT NULL COMMENT 'Nom du témoin ou de la source',
  `period_label` varchar(255) DEFAULT NULL COMMENT 'Ex: "Antiquité romaine", "XVIIe siècle"',
  `year_approx` int DEFAULT NULL COMMENT 'Année approximative',
  `date_exact` date DEFAULT NULL,
  `place_name` varchar(255) DEFAULT NULL,
  `place_country` varchar(100) DEFAULT NULL,
  `geographic_context` text DEFAULT NULL,
  `perception_label` varchar(255) DEFAULT NULL COMMENT 'Ex: "boisé fumé", "floral sucré"',
  `perception_valence` enum('positive','negative','neutral','ambivalent') DEFAULT NULL,
  `perception_intensity` enum('faible','modéré','fort','très_fort') DEFAULT NULL,
  `context_type` enum('rituel','médical','culinaire','cosmétique','industriel','artistique','quotidien','funéraire','autre') DEFAULT NULL,
  `context_description` text DEFAULT NULL,
  `source_text` text DEFAULT NULL COMMENT 'Citation ou extrait du texte source',
  `source_reference` varchar(500) DEFAULT NULL COMMENT 'Référence bibliographique',
  `source_language` varchar(50) DEFAULT NULL,
  `source_type` enum('litteraire','scientifique','ethnographique','oral','iconographique','archéologique','personnel') DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `confidence_level` enum('haute','moyenne','basse','hypothétique') DEFAULT 'moyenne',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_plant` (`plant_id`),
  KEY `idx_molecule` (`molecule_id`),
  KEY `idx_period` (`year_approx`),
  KEY `idx_context` (`context_type`),
  KEY `idx_valence` (`perception_valence`),
  KEY `fk_3` (`emission_id`),
  CONSTRAINT `olfactive_experiences_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE SET NULL,
  CONSTRAINT `olfactive_experiences_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE SET NULL,
  CONSTRAINT `olfactive_experiences_fk_3` FOREIGN KEY (`emission_id`) REFERENCES `olfactive_emissions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table olfactory_memories
CREATE TABLE `olfactory_memories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int DEFAULT NULL,
  `recette_id` int DEFAULT NULL,
  `accord_id` int DEFAULT NULL,
  `odor_name` varchar(255) NOT NULL,
  `odor_description` text DEFAULT NULL,
  `memory_title` varchar(255) NOT NULL,
  `memory_description` text DEFAULT NULL,
  `memory_period` enum('early_childhood','childhood','adolescence','young_adult','adult','mature','elder','universal') DEFAULT 'universal',
  `primary_emotion` enum('joy','nostalgia','serenity','comfort','excitement','melancholy','fear','disgust','surprise','love','grief','spirituality') NOT NULL,
  `secondary_emotions` json DEFAULT NULL,
  `emotional_valence` enum('positive','negative','neutral','ambivalent') DEFAULT 'neutral',
  `emotional_intensity` int DEFAULT '50',
  `cultural_context` enum('western','eastern','african','latin_american','middle_eastern','oceanian','universal') DEFAULT 'universal',
  `prevalence` enum('universal','common','moderate','rare','individual') DEFAULT 'moderate',
  `scientific_basis` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `olfactory_memories_molecule_idx` (`molecule_id`),
  KEY `olfactory_memories_emotion_idx` (`primary_emotion`),
  KEY `olfactory_memories_period_idx` (`memory_period`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table olfactory_term_pilot_finalizations
CREATE TABLE `olfactory_term_pilot_finalizations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `proposal_id` int NOT NULL,
  `source_batch_id` varchar(80) NOT NULL,
  `linguistic_review_id` int NOT NULL,
  `domain_review_id` int NOT NULL,
  `finalized_by_user_id` int DEFAULT NULL,
  `finalized_by_name` varchar(255) DEFAULT NULL,
  `snapshot` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `uq_olfactory_term_finalization_proposal` (`proposal_id`),
  KEY `idx_olfactory_term_finalization_batch` (`source_batch_id`),
  KEY `idx_olfactory_term_finalization_user` (`finalized_by_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=360001;

-- table olfactory_term_pilot_proposals
CREATE TABLE `olfactory_term_pilot_proposals` (
  `id` int NOT NULL AUTO_INCREMENT,
  `external_term_id` varchar(80) NOT NULL,
  `source_batch_id` varchar(80) NOT NULL,
  `term_original` varchar(500) NOT NULL,
  `language_code` varchar(32) NOT NULL,
  `english_gloss_source` varchar(500) DEFAULT NULL,
  `pinyin` varchar(500) DEFAULT NULL,
  `french_gloss_proposed` varchar(500) DEFAULT NULL,
  `source_category` varchar(80) NOT NULL,
  `oai` varchar(40) DEFAULT NULL,
  `osi` varchar(40) DEFAULT NULL,
  `canonical_descriptor_candidate` varchar(100) DEFAULT NULL,
  `candidate_relation_type` varchar(40) DEFAULT NULL,
  `candidate_entity_type` varchar(40) DEFAULT NULL,
  `candidate_entity_id` int DEFAULT NULL,
  `llm_rationale` text DEFAULT NULL,
  `confidence` varchar(20) DEFAULT NULL,
  `source_doi` varchar(255) NOT NULL,
  `source_url` varchar(1000) NOT NULL,
  `license` varchar(80) NOT NULL,
  `raw_source` json DEFAULT NULL,
  `llm_proposal` json DEFAULT NULL,
  `status` varchar(40) NOT NULL DEFAULT 'proposed',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `uq_olfactory_term_pilot_external` (`external_term_id`),
  KEY `idx_olfactory_term_pilot_batch` (`source_batch_id`),
  KEY `idx_olfactory_term_pilot_status` (`status`),
  KEY `idx_olfactory_term_pilot_category` (`source_category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=390001;

-- table olfactory_term_pilot_reviews
CREATE TABLE `olfactory_term_pilot_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `proposal_id` int NOT NULL,
  `reviewer_user_id` int DEFAULT NULL,
  `reviewer_name` varchar(255) DEFAULT NULL,
  `reviewer_role` varchar(40) NOT NULL,
  `decision` varchar(40) NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_olfactory_term_review_proposal` (`proposal_id`),
  KEY `idx_olfactory_term_review_reviewer` (`reviewer_user_id`),
  KEY `idx_olfactory_term_review_decision` (`decision`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=420001;

-- table olfactory_traditions
CREATE TABLE `olfactory_traditions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `period` varchar(100) DEFAULT NULL,
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `civilization` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `historical_context` text DEFAULT NULL,
  `known_ingredients` json DEFAULT NULL,
  `techniques` json DEFAULT NULL,
  `reconstruction_status` enum('documented','partial','reconstructed','speculative') DEFAULT 'documented',
  `primary_sources` text DEFAULT NULL,
  `modern_sources` text DEFAULT NULL,
  `tags` json DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `tradition_code_idx` (`code`),
  KEY `tradition_period_idx` (`period`),
  KEY `tradition_region_idx` (`region`),
  KEY `tradition_status_idx` (`reconstruction_status`),
  UNIQUE KEY `code` (`code`),
  KEY `fk_1` (`created_by`),
  CONSTRAINT `olfactory_traditions_fk_1` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table partner_institutions
CREATE TABLE `partner_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `partner_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) DEFAULT NULL,
  `type` enum('university','research_institute','botanic_garden','museum','industry','ngo','government','other') DEFAULT 'other',
  `focus` json DEFAULT NULL,
  `contact` varchar(255) DEFAULT NULL,
  `mou_status` enum('idea','discussion','draft','signed','active','expired') DEFAULT 'idea',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX6_OLFACTIVE_DIPLOMACY',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pi_country_idx` (`country`),
  KEY `pi_mou_idx` (`mou_status`),
  UNIQUE KEY `partner_id` (`partner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table perfumum_fellowships
CREATE TABLE `perfumum_fellowships` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fellowship_id` varchar(50) NOT NULL,
  `title` varchar(255) NOT NULL,
  `region_focus` varchar(100) DEFAULT NULL,
  `duration_months` int DEFAULT NULL,
  `budget_chf` int DEFAULT NULL,
  `deliverables` json DEFAULT NULL,
  `selection_criteria` json DEFAULT NULL,
  `status` enum('draft','open','reviewing','awarded','in_progress','completed','cancelled') DEFAULT 'draft',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX6_OLFACTIVE_DIPLOMACY',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pf_status_idx` (`status`),
  UNIQUE KEY `fellowship_id` (`fellowship_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perfumum_fermentation_runs
CREATE TABLE `perfumum_fermentation_runs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `run_id` varchar(50) NOT NULL,
  `target_molecule` varchar(255) NOT NULL,
  `host` enum('S_cerevisiae','E_coli','Y_lipolytica','Other') NOT NULL,
  `gene_source` varchar(255) DEFAULT NULL,
  `bioreactor_l` decimal(10,2) DEFAULT NULL,
  `yield_g_l` decimal(10,4) DEFAULT NULL,
  `purity_percent` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pfr_molecule_idx` (`target_molecule`),
  UNIQUE KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perfumum_gcms_runs
CREATE TABLE `perfumum_gcms_runs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `run_id` varchar(50) NOT NULL,
  `sample_ref` varchar(50) NOT NULL,
  `method` enum('GC-MS','GC-MS/MS','HS-SPME-GC-MS','LC-MS','Other') NOT NULL,
  `instrument` varchar(255) DEFAULT NULL,
  `run_date` date DEFAULT NULL,
  `standards` json DEFAULT NULL,
  `top_compounds` json DEFAULT NULL,
  `data_file` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pgr_sample_idx` (`sample_ref`),
  UNIQUE KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table perfumum_glossary
CREATE TABLE `perfumum_glossary` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term_id` varchar(50) NOT NULL,
  `term` varchar(255) NOT NULL,
  `definition_fr` text NOT NULL,
  `definition_en` text DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `related_terms` json DEFAULT NULL,
  `related_axes` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pg_term_idx` (`term`),
  UNIQUE KEY `term_id` (`term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perfumum_herbarium_samples
CREATE TABLE `perfumum_herbarium_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `herbarium_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `year` int DEFAULT NULL,
  `collection` varchar(255) DEFAULT NULL,
  `repository` varchar(255) DEFAULT NULL,
  `sample_type` enum('pressed_leaf','flower','seed','bark','root','whole_plant') DEFAULT 'pressed_leaf',
  `allowed_sampling` tinyint(1) DEFAULT '0',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `phs_plant_idx` (`plant_latin_name`),
  KEY `phs_year_idx` (`year`),
  UNIQUE KEY `herbarium_id` (`herbarium_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table perfumum_manuscripts
CREATE TABLE `perfumum_manuscripts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `manuscript_id` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `language` varchar(100) DEFAULT NULL,
  `date_range` varchar(50) DEFAULT NULL,
  `repository` varchar(255) DEFAULT NULL,
  `region` varchar(100) DEFAULT NULL,
  `license` enum('CC-BY','CC-BY-SA','CC0','All-rights-reserved','Unknown') DEFAULT 'Unknown',
  `scan_url` varchar(500) DEFAULT NULL,
  `ocr_status` enum('queued','in_progress','completed','failed','manual') DEFAULT 'queued',
  `tags` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pm_region_idx` (`region`),
  UNIQUE KEY `manuscript_id` (`manuscript_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table perfumum_molecules
CREATE TABLE `perfumum_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_name` varchar(255) NOT NULL,
  `family` varchar(100) DEFAULT NULL,
  `odor_key` text DEFAULT NULL,
  `role` enum('diffusion','modulation','structure','fixation') DEFAULT NULL,
  `climatic_axis` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pmol_family_idx` (`family`),
  KEY `pmol_role_idx` (`role`),
  UNIQUE KEY `molecule_name` (`molecule_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perfumum_plant_molecules
CREATE TABLE `perfumum_plant_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `ppm_plant_idx` (`plant_id`),
  KEY `ppm_molecule_idx` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table perfumum_plants
CREATE TABLE `perfumum_plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NOT NULL,
  `family` varchar(100) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `origin` text DEFAULT NULL,
  `habitat` text DEFAULT NULL,
  `olfactive_signature` text DEFAULT NULL,
  `dominant_molecules` text DEFAULT NULL,
  `climatic_axis` varchar(100) DEFAULT NULL,
  `traditional_use` text DEFAULT NULL,
  `absorbe_use` text DEFAULT NULL,
  `kingdom` varchar(100) DEFAULT 'Plantae',
  `division` varchar(100) DEFAULT NULL,
  `class_field` varchar(100) DEFAULT NULL,
  `order_name` varchar(100) DEFAULT NULL,
  `genus` varchar(100) DEFAULT NULL,
  `species` varchar(100) DEFAULT NULL,
  `life_cycle` varchar(100) DEFAULT NULL,
  `harvest_period` varchar(100) DEFAULT NULL,
  `essential_oil_yield` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pp_family_idx` (`family`),
  KEY `pp_axis_idx` (`climatic_axis`),
  UNIQUE KEY `latin_name` (`latin_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perfumum_research_axes
CREATE TABLE `perfumum_research_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(50) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `title_fr` varchar(255) NOT NULL,
  `title_en` varchar(255) DEFAULT NULL,
  `tagline_fr` text DEFAULT NULL,
  `tagline_en` text DEFAULT NULL,
  `description_fr` text DEFAULT NULL,
  `description_en` text DEFAULT NULL,
  `default_layout` varchar(255) DEFAULT NULL,
  `status` enum('draft','mvp','active','archived') DEFAULT 'draft',
  `color` varchar(20) DEFAULT '#6366f1',
  `icon` varchar(50) DEFAULT NULL,
  `sort_order` int DEFAULT '0',
  `kpis` json DEFAULT NULL,
  `ui_modules` json DEFAULT NULL,
  `core_entities` json DEFAULT NULL,
  `default_filters` json DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pra_status_idx` (`status`),
  UNIQUE KEY `axis_id` (`axis_id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table perique_compounds
CREATE TABLE `perique_compounds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `formula` varchar(100) DEFAULT NULL,
  `concentration_pct` decimal(10,4) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `subcategory` varchar(100) DEFAULT NULL,
  `olfactory_notes` text DEFAULT NULL,
  `perfumery_potential` varchar(50) DEFAULT NULL,
  `dosage_perfumery` varchar(50) DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `is_new_tobacco_isolate` tinyint(1) DEFAULT '0',
  `source_reference` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perique_fermentation_stages
CREATE TABLE `perique_fermentation_stages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `stage_number` int NOT NULL,
  `stage_name` varchar(100) NOT NULL,
  `duration_months` int NOT NULL,
  `start_month` int NOT NULL,
  `end_month` int NOT NULL,
  `temperature_min` decimal(5,2) DEFAULT NULL,
  `temperature_max` decimal(5,2) DEFAULT NULL,
  `humidity_percent` decimal(5,2) DEFAULT NULL,
  `ph_level` decimal(4,2) DEFAULT NULL,
  `oxygen_level` varchar(50) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `biochemical_processes` text DEFAULT NULL,
  `key_enzymes` text DEFAULT NULL,
  `compounds_formed` text DEFAULT NULL,
  `compounds_degraded` text DEFAULT NULL,
  `olfactory_changes` text DEFAULT NULL,
  `color_changes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table perique_molecule_links
CREATE TABLE `perique_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `perique_compound_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `match_type` varchar(50) DEFAULT 'exact_name',
  `confidence` decimal(3,2) DEFAULT '1.00',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `match_score` decimal(5,4) DEFAULT NULL,
  `is_verified` tinyint(1) DEFAULT '0',
  `verified_by` int DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_link` (`perique_compound_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table petrichor
CREATE TABLE `petrichor` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variation` varchar(255) NOT NULL,
  `subfamily` enum('clair','noir','argile','bois_humide','racine','mousse','desert','marin','glaciaire','urbain','sacre') NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table petrichor_experimental_accords
CREATE TABLE `petrichor_experimental_accords` (
  `petrichorId` int NOT NULL,
  `experimentalAccordId` int NOT NULL,
  KEY `fk_1` (`petrichorId`),
  KEY `fk_2` (`experimentalAccordId`),
  CONSTRAINT `petrichor_experimental_accords_fk_1` FOREIGN KEY (`petrichorId`) REFERENCES `petrichor` (`id`),
  CONSTRAINT `petrichor_experimental_accords_fk_2` FOREIGN KEY (`experimentalAccordId`) REFERENCES `experimental_accords` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table petrichor_molecules
CREATE TABLE `petrichor_molecules` (
  `petrichorId` int NOT NULL,
  `moleculeId` int NOT NULL,
  KEY `petrichor_molecules_petrichorId_petrichor_id_fk` (`petrichorId`),
  KEY `petrichor_molecules_moleculeId_molecules_id_fk` (`moleculeId`),
  CONSTRAINT `petrichor_molecules_petrichorId_petrichor_id_fk` FOREIGN KEY (`petrichorId`) REFERENCES `petrichor` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `petrichor_molecules_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table petrichor_recettes
CREATE TABLE `petrichor_recettes` (
  `petrichorId` int NOT NULL,
  `recetteId` int NOT NULL,
  KEY `petrichor_recettes_petrichorId_petrichor_id_fk` (`petrichorId`),
  KEY `petrichor_recettes_recetteId_recettes_id_fk` (`recetteId`),
  CONSTRAINT `petrichor_recettes_petrichorId_petrichor_id_fk` FOREIGN KEY (`petrichorId`) REFERENCES `petrichor` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `petrichor_recettes_recetteId_recettes_id_fk` FOREIGN KEY (`recetteId`) REFERENCES `recettes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table petrichor_tabacs
CREATE TABLE `petrichor_tabacs` (
  `petrichorId` int NOT NULL,
  `tabacId` int NOT NULL,
  KEY `petrichor_tabacs_petrichorId_petrichor_id_fk` (`petrichorId`),
  KEY `petrichor_tabacs_tabacId_tabacs_id_fk` (`tabacId`),
  CONSTRAINT `petrichor_tabacs_petrichorId_petrichor_id_fk` FOREIGN KEY (`petrichorId`) REFERENCES `petrichor` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `petrichor_tabacs_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_analyses
CREATE TABLE `plant_analyses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `analysis_id` varchar(30) NOT NULL,
  `plant_id` int DEFAULT NULL,
  `variety_id` int DEFAULT NULL,
  `sample_id` int DEFAULT NULL,
  `analysis_date` timestamp NULL DEFAULT NULL,
  `laboratory` varchar(255) DEFAULT NULL,
  `analyst` varchar(255) DEFAULT NULL,
  `method` enum('gc_ms','gc_fid','hplc','nmr','ir','other') DEFAULT 'gc_ms',
  `conditions` json DEFAULT NULL,
  `molecular_profile` json DEFAULT NULL,
  `total_compounds_identified` int DEFAULT NULL,
  `major_compounds` json DEFAULT NULL,
  `olfactive_classification` json DEFAULT NULL,
  `quality_score` enum('excellent','good','acceptable','poor','invalid') DEFAULT 'good',
  `quality_notes` text DEFAULT NULL,
  `raw_data_url` varchar(500) DEFAULT NULL,
  `report_url` varchar(500) DEFAULT NULL,
  `chromatogram_url` varchar(500) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `analysis_id` (`analysis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_contributions
CREATE TABLE `plant_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) DEFAULT NULL,
  `contribution_type` enum('image','molecule','terroir','note','bibliography','gcms_analysis','tradition_olfactive') NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `image_url` text DEFAULT NULL,
  `image_caption` varchar(500) DEFAULT NULL,
  `image_source` varchar(500) DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `molecule_name` varchar(255) DEFAULT NULL,
  `molecule_concentration` varchar(100) DEFAULT NULL,
  `molecule_source` varchar(500) DEFAULT NULL,
  `terroir` varchar(255) DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `country` varchar(255) DEFAULT NULL,
  `terroir_notes` text DEFAULT NULL,
  `note_content` text DEFAULT NULL,
  `note_category` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `references` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `bib_title` varchar(500) DEFAULT NULL,
  `bib_authors` varchar(500) DEFAULT NULL,
  `bib_year` int DEFAULT NULL,
  `bib_journal` varchar(300) DEFAULT NULL,
  `bib_doi` varchar(200) DEFAULT NULL,
  `bib_url` text DEFAULT NULL,
  `bib_type` varchar(50) DEFAULT NULL,
  `gcms_method` varchar(200) DEFAULT NULL,
  `gcms_molecules` json DEFAULT NULL,
  `gcms_conditions` text DEFAULT NULL,
  `tradition_period` varchar(200) DEFAULT NULL,
  `tradition_culture` varchar(200) DEFAULT NULL,
  `tradition_usage` text DEFAULT NULL,
  `tradition_sources` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pc_plant_idx` (`plant_id`),
  KEY `pc_user_idx` (`user_id`),
  KEY `pc_status_idx` (`status`),
  KEY `pc_type_idx` (`contribution_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_extractions
CREATE TABLE `plant_extractions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `extraction_method_id` int NOT NULL,
  `plant_part` varchar(100) DEFAULT NULL,
  `yield_percent` decimal(5,3) DEFAULT NULL,
  `yield_notes` text DEFAULT NULL,
  `product_type` varchar(100) DEFAULT NULL,
  `product_quality` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_plant_extraction` (`plant_id`,`extraction_method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_geographic_zones
CREATE TABLE `plant_geographic_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `zone_id` int NOT NULL,
  `is_primary_zone` tinyint(1) DEFAULT '0',
  `population_status` enum('abundant','common','rare','critically_rare','extinct') DEFAULT 'common',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_plant_zone` (`plant_id`,`zone_id`),
  KEY `idx_plant_zone` (`plant_id`,`zone_id`),
  KEY `fk_2` (`zone_id`),
  CONSTRAINT `plant_geographic_zones_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE CASCADE,
  CONSTRAINT `plant_geographic_zones_fk_2` FOREIGN KEY (`zone_id`) REFERENCES `geographic_zones` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table plant_molecules
CREATE TABLE `plant_molecules` (
  `plant_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage_min` decimal(5,2) DEFAULT NULL,
  `percentage_max` decimal(5,2) DEFAULT NULL,
  `percentage_typical` decimal(5,2) DEFAULT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `is_signature` int DEFAULT '0',
  `role` enum('majeur','secondaire','trace','variable') DEFAULT NULL,
  `variability_factor` enum('stable','saisonnier','geographique','chemotype','extraction') DEFAULT NULL,
  `source` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY `fk_1` (`plant_id`),
  KEY `fk_2` (`molecule_id`),
  UNIQUE KEY `unique_plant_molecule` (`plant_id`,`molecule_id`),
  CONSTRAINT `plant_molecules_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`),
  CONSTRAINT `plant_molecules_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_perfumes
CREATE TABLE `plant_perfumes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `perfume_name` varchar(255) NOT NULL,
  `perfume_house` varchar(255) NOT NULL,
  `perfumer` varchar(255) DEFAULT NULL,
  `year` int DEFAULT NULL,
  `role_in_perfume` enum('signature','accord_principal','note_coeur','note_fond','note_tete','ingredient_cle') NOT NULL DEFAULT 'ingredient_cle',
  `ingredient_type` varchar(100) DEFAULT NULL COMMENT 'absolue, huile essentielle, résine, extrait CO2, etc.',
  `description` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_plant_perfume` (`plant_id`,`perfume_name`,`perfume_house`),
  CONSTRAINT `plant_perfumes_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table plant_samples
CREATE TABLE `plant_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(30) NOT NULL,
  `batch_number` varchar(50) DEFAULT NULL,
  `plant_id` int NOT NULL,
  `variety_id` int DEFAULT NULL,
  `terroir_id` int DEFAULT NULL,
  `supplier_id` int DEFAULT NULL,
  `harvest_date` timestamp NULL DEFAULT NULL,
  `harvest_year` int DEFAULT NULL,
  `harvest_location` varchar(255) DEFAULT NULL,
  `harvest_method` varchar(100) DEFAULT NULL,
  `plant_part` enum('feuille','fleur','fruit','graine','racine','ecorce','bois','resine','plante_entiere','autre') DEFAULT 'feuille',
  `botanical_state` varchar(50) DEFAULT NULL,
  `processing_method` varchar(255) DEFAULT NULL,
  `processing_date` timestamp NULL DEFAULT NULL,
  `extraction_method_id` int DEFAULT NULL,
  `initial_quantity` varchar(50) DEFAULT NULL,
  `current_quantity` varchar(50) DEFAULT NULL,
  `unit` varchar(20) DEFAULT NULL,
  `storage_location` varchar(255) DEFAULT NULL,
  `storage_conditions` json DEFAULT NULL,
  `expiration_date` timestamp NULL DEFAULT NULL,
  `quality_grade` enum('premium','standard','economy','research','expired','unknown') DEFAULT 'unknown',
  `quality_notes` text DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `purchase_price` decimal(10,2) DEFAULT NULL,
  `currency` varchar(3) DEFAULT 'EUR',
  `price_per_unit` decimal(10,2) DEFAULT NULL,
  `status` enum('available','reserved','in_use','depleted','expired','disposed') DEFAULT 'available',
  `notes` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `sample_id` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table plant_terroirs
CREATE TABLE `plant_terroirs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `terroir_id` int NOT NULL,
  `local_name` varchar(255) DEFAULT NULL,
  `cultivation_start` int DEFAULT NULL,
  `annual_production` varchar(100) DEFAULT NULL,
  `quality_notes` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_plant_terroir` (`plant_id`,`terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=690001;

-- table plant_varieties
CREATE TABLE `plant_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` varchar(30) NOT NULL,
  `plant_id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `variety_type` enum('cultivar','chemotype','landrace','hybrid','clone','wild','other') NOT NULL,
  `breeder` varchar(255) DEFAULT NULL,
  `year_registered` int DEFAULT NULL,
  `country_of_origin` varchar(100) DEFAULT NULL,
  `parent_varieties` json DEFAULT NULL,
  `distinctive_features` text DEFAULT NULL,
  `morphology` json DEFAULT NULL,
  `dominant_molecules` json DEFAULT NULL,
  `molecular_profile` json DEFAULT NULL,
  `olfactive_description` text DEFAULT NULL,
  `olfactive_notes` json DEFAULT NULL,
  `yield_per_hectare` varchar(50) DEFAULT NULL,
  `essential_oil_yield` varchar(50) DEFAULT NULL,
  `harvest_period` varchar(100) DEFAULT NULL,
  `optimal_harvest_stage` varchar(100) DEFAULT NULL,
  `commercial_availability` enum('widely_available','limited','rare','research_only','extinct','unknown') DEFAULT 'unknown',
  `suppliers` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `references` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `conservation_status` enum('critical','endangered','vulnerable','near_threatened','stable','data_deficient','unknown') DEFAULT 'unknown',
  `conservation_notes` text DEFAULT NULL,
  `threat_factors` json DEFAULT NULL,
  `conservation_efforts` text DEFAULT NULL,
  `last_assessment_date` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `variety_id` (`variety_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=150001;

-- table plants
CREATE TABLE `plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `family` varchar(100) DEFAULT NULL,
  `category` enum('aromatique','tabac','cannabis','resine','bois','fleur','racine','autre') NOT NULL,
  `material_type` enum('plante_vasculaire','mousse_lichen','champignon','algue','animal','micro_organisme','huile_essentielle','absolue','concrete','co2_extrait','oleoresine','resine_brute','teinture','infusion','macerat','beurre_vegetal','cire','hydrolat','graine_seche','fruit_sec','ecorce','racine_rhizome','bois_copeaux','mousse_lichen_mat','secretion_animale','accord_naturel','synthetique_pur','semi_synthetique','isole_naturel','autre_mat') DEFAULT NULL,
  `plant_part` enum('fleur','feuille','fruit','zeste','graine','arille','ecorce','bois','racine','rhizome','bulbe','resine','feuille_tige','plante_entiere','thalle','champignon','autre') DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `habitat` text DEFAULT NULL,
  `olfactive_signature` text DEFAULT NULL,
  `dominant_molecules` text DEFAULT NULL,
  `chemotypes` text DEFAULT NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition') DEFAULT NULL,
  `traditional_use` text DEFAULT NULL,
  `absorbe_use` text DEFAULT NULL,
  `botanical_states` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `kingdom` varchar(50) DEFAULT 'Plantae',
  `division` varchar(100) DEFAULT NULL,
  `class` varchar(100) DEFAULT NULL,
  `order_name` varchar(100) DEFAULT NULL,
  `genus` varchar(100) DEFAULT NULL,
  `species` varchar(100) DEFAULT NULL,
  `subspecies` varchar(100) DEFAULT NULL,
  `morphology` json DEFAULT NULL,
  `life_cycle` enum('annual','biennial','perennial','variable') DEFAULT 'perennial',
  `growth_conditions` json DEFAULT NULL,
  `harvest_period` varchar(100) DEFAULT NULL,
  `optimal_harvest_stage` varchar(100) DEFAULT NULL,
  `yield_per_hectare` varchar(100) DEFAULT NULL,
  `essential_oil_yield` varchar(50) DEFAULT NULL,
  `storage_duration` varchar(100) DEFAULT NULL,
  `storage_conditions` text DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `cites_appendix` enum('I','II','III','NONE','UNKNOWN') DEFAULT NULL,
  `conservation_notes` text DEFAULT NULL,
  `threat_factors` json DEFAULT NULL,
  `sustainable_alternatives` text DEFAULT NULL,
  `last_assessment_year` int DEFAULT NULL,
  `historical_status` varchar(32) DEFAULT NULL,
  `conservation_status` enum('EX','EW','CR','EN','VU','NT','LC','DD','NE') DEFAULT 'NE',
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `latitude_min` decimal(10,7) DEFAULT NULL,
  `latitude_max` decimal(10,7) DEFAULT NULL,
  `altitude_min` int DEFAULT NULL,
  `altitude_max` int DEFAULT NULL,
  `koppen_zone` varchar(10) DEFAULT NULL,
  `koppen_description` varchar(100) DEFAULT NULL,
  `precipitation_min` int DEFAULT NULL,
  `precipitation_max` int DEFAULT NULL,
  `temperature_min` int DEFAULT NULL,
  `temperature_max` int DEFAULT NULL,
  `status` enum('draft','pending','validated','rejected') DEFAULT 'validated',
  `validation_status` enum('brouillon','en_revision','valide','rejete') DEFAULT 'valide',
  `validated_by` int DEFAULT NULL,
  `validated_at` timestamp NULL DEFAULT NULL,
  `contributor_id` int DEFAULT NULL,
  `therapeutic_properties` json DEFAULT NULL,
  `ethnobotanical_uses` json DEFAULT NULL,
  `historical_significance` text DEFAULT NULL,
  `synonyms` json DEFAULT NULL,
  `author_citation` varchar(255) DEFAULT NULL,
  `gbif_id` varchar(50) DEFAULT NULL,
  `itis_id` varchar(50) DEFAULT NULL,
  `pow_id` varchar(50) DEFAULT NULL,
  `ncbi_tax_id` varchar(20) DEFAULT NULL,
  `wikidata_qid` varchar(20) DEFAULT NULL COMMENT 'Wikidata QID (e.g. Q193178 for Rosa damascena)',
  `europeana_id` varchar(255) DEFAULT NULL,
  `wikidata_enriched_at` timestamp NULL DEFAULT NULL COMMENT 'When Wikidata data was fetched',
  `gbif_occurrence_count` int DEFAULT NULL,
  `gbif_countries` json DEFAULT NULL,
  `gbif_enriched_at` timestamp NULL DEFAULT NULL,
  `iucn_id` varchar(20) DEFAULT NULL,
  `iucn_enriched_at` timestamp NULL DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  `dwc_taxon_rank` varchar(50) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_plants_cites_appendix` (`cites_appendix`),
  KEY `idx_plants_last_assessment_year` (`last_assessment_year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=2970002;

-- table projets_artistiques
CREATE TABLE `projets_artistiques` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `code` varchar(50) DEFAULT NULL,
  `type` enum('terrain','installation','performance','exposition','collaboration','recherche','autre') NOT NULL,
  `lieu` varchar(255) DEFAULT NULL,
  `altitude` int DEFAULT NULL,
  `date_debut` timestamp NULL DEFAULT NULL,
  `date_fin` timestamp NULL DEFAULT NULL,
  `description` text DEFAULT NULL,
  `contexte` text DEFAULT NULL,
  `odeur_dominante` text DEFAULT NULL,
  `activation` text DEFAULT NULL,
  `documentation` text DEFAULT NULL,
  `couches_activees` text DEFAULT NULL,
  `statut` enum('planifie','en_cours','realise','archive') NOT NULL DEFAULT 'planifie',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table protocol_steps
CREATE TABLE `protocol_steps` (
  `id` int NOT NULL AUTO_INCREMENT,
  `protocol_id` int NOT NULL,
  `step_number` int NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `duration` varchar(100) DEFAULT NULL,
  `temperature` varchar(50) DEFAULT NULL,
  `humidity` varchar(50) DEFAULT NULL,
  `equipment` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `checkpoints` json DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table prototype_chemical_families
CREATE TABLE `prototype_chemical_families` (
  `prototypeId` int NOT NULL,
  `chemicalFamilyId` int NOT NULL,
  `dominance` enum('primary','secondary','tertiary') DEFAULT 'secondary',
  PRIMARY KEY (`prototypeId`,`chemicalFamilyId`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_2` (`chemicalFamilyId`),
  CONSTRAINT `prototype_chemical_families_fk_1` FOREIGN KEY (`prototypeId`) REFERENCES `prototypes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `prototype_chemical_families_fk_2` FOREIGN KEY (`chemicalFamilyId`) REFERENCES `chemical_families` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table prototype_laboratoire
CREATE TABLE `prototype_laboratoire` (
  `prototypeId` int NOT NULL,
  `laboratoireId` int NOT NULL,
  KEY `prototype_laboratoire_prototypeId_prototypes_id_fk` (`prototypeId`),
  KEY `prototype_laboratoire_laboratoireId_laboratoire_id_fk` (`laboratoireId`),
  CONSTRAINT `prototype_laboratoire_prototypeId_prototypes_id_fk` FOREIGN KEY (`prototypeId`) REFERENCES `prototypes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `prototype_laboratoire_laboratoireId_laboratoire_id_fk` FOREIGN KEY (`laboratoireId`) REFERENCES `laboratoire` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table prototype_molecules
CREATE TABLE `prototype_molecules` (
  `prototypeId` int NOT NULL,
  `moleculeId` int NOT NULL,
  KEY `prototype_molecules_prototypeId_prototypes_id_fk` (`prototypeId`),
  KEY `prototype_molecules_moleculeId_molecules_id_fk` (`moleculeId`),
  CONSTRAINT `prototype_molecules_prototypeId_prototypes_id_fk` FOREIGN KEY (`prototypeId`) REFERENCES `prototypes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `prototype_molecules_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table prototypes
CREATE TABLE `prototypes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `emoji` varchar(10) DEFAULT NULL,
  `conceptualAxis` text DEFAULT NULL,
  `sensoryForm` text DEFAULT NULL,
  `olfactiveFamily` text DEFAULT NULL,
  `preferredSupport` varchar(100) DEFAULT NULL,
  `keyEmotion` text DEFAULT NULL,
  `overview` text DEFAULT NULL,
  `composition` text DEFAULT NULL,
  `conceptualReflection` text DEFAULT NULL,
  `installation` text DEFAULT NULL,
  `technicalDevelopment` text DEFAULT NULL,
  `theoreticalScope` text DEFAULT NULL,
  `color` varchar(20) DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `prototypes_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table publication_extraction_methods
CREATE TABLE `publication_extraction_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `extraction_method_id` int NOT NULL,
  `is_key_finding` tinyint(1) DEFAULT '0',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pub_extraction` (`publication_id`,`extraction_method_id`),
  KEY `fk_2` (`extraction_method_id`),
  CONSTRAINT `publication_extraction_methods_fk_1` FOREIGN KEY (`publication_id`) REFERENCES `research_publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_extraction_methods_fk_2` FOREIGN KEY (`extraction_method_id`) REFERENCES `extraction_methods` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table publication_methods
CREATE TABLE `publication_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `method_id` int NOT NULL,
  `is_primary` tinyint(1) DEFAULT '0',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pub_method` (`publication_id`,`method_id`),
  KEY `fk_2` (`method_id`),
  CONSTRAINT `publication_methods_fk_1` FOREIGN KEY (`publication_id`) REFERENCES `research_publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_methods_fk_2` FOREIGN KEY (`method_id`) REFERENCES `analytical_methods` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table publication_molecule_links
CREATE TABLE `publication_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `relationship_type` enum('studies','mentions','analyzes','synthesizes') DEFAULT 'mentions',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_link` (`publication_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table publication_molecules
CREATE TABLE `publication_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `study_type` enum('source','product','analyte','reference') DEFAULT 'analyte',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pub_molecule` (`publication_id`,`molecule_id`),
  KEY `fk_2` (`molecule_id`),
  CONSTRAINT `publication_molecules_fk_1` FOREIGN KEY (`publication_id`) REFERENCES `research_publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_molecules_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table publication_researchers
CREATE TABLE `publication_researchers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `researcher_id` int NOT NULL,
  `role` enum('lead','corresponding','co-author') DEFAULT 'co-author',
  `author_order` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pub_researcher` (`publication_id`,`researcher_id`),
  KEY `fk_2` (`researcher_id`),
  CONSTRAINT `publication_researchers_fk_1` FOREIGN KEY (`publication_id`) REFERENCES `research_publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_researchers_fk_2` FOREIGN KEY (`researcher_id`) REFERENCES `researchers` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table publication_transformations
CREATE TABLE `publication_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `transformation_id` int NOT NULL,
  `is_key_finding` tinyint(1) DEFAULT '0',
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pub_transformation` (`publication_id`,`transformation_id`),
  KEY `fk_2` (`transformation_id`),
  CONSTRAINT `publication_transformations_fk_1` FOREIGN KEY (`publication_id`) REFERENCES `research_publications` (`id`) ON DELETE CASCADE,
  CONSTRAINT `publication_transformations_fk_2` FOREIGN KEY (`transformation_id`) REFERENCES `molecular_transformations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table pyrazines
CREATE TABLE `pyrazines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `chemical_formula` varchar(50) NOT NULL,
  `molecular_weight` decimal(10,2) DEFAULT NULL,
  `structure` text DEFAULT NULL,
  `odor_profile` text DEFAULT NULL,
  `odor_threshold` decimal(20,10) DEFAULT NULL,
  `volatility` varchar(100) DEFAULT NULL,
  `boiling_point` decimal(10,2) DEFAULT NULL,
  `melting_point` decimal(10,2) DEFAULT NULL,
  `stability` text DEFAULT NULL,
  `tobacco_contribution` text DEFAULT NULL,
  `volcanic_profile` text DEFAULT NULL,
  `tobacco_varieties_containing` text DEFAULT NULL,
  `perfumery_potential` text DEFAULT NULL,
  `pyrolysis_transformations` text DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table pyrfume_datasets
CREATE TABLE `pyrfume_datasets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `display_name` varchar(200) NOT NULL,
  `author` varchar(200) DEFAULT NULL,
  `year` int DEFAULT NULL,
  `description` text DEFAULT NULL,
  `molecule_count` int DEFAULT '0',
  `matched_count` int DEFAULT '0',
  `source_url` varchar(500) DEFAULT NULL,
  `citation` text DEFAULT NULL,
  `license` varchar(50) DEFAULT 'MIT',
  `import_status` enum('pending','importing','completed','error') DEFAULT 'pending',
  `last_imported_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pyrfume_datasets_name_idx` (`name`),
  KEY `pyrfume_datasets_status_idx` (`import_status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table pyrfume_embeddings
CREATE TABLE `pyrfume_embeddings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `embedding_type` enum('morgan','mordred','olfactory_profile_v1') NOT NULL,
  `embedding_vector` json NOT NULL,
  `dimensions` int DEFAULT NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `metadata` json DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pyrfume_embeddings_molecule_idx` (`molecule_id`),
  KEY `pyrfume_embeddings_type_idx` (`embedding_type`),
  KEY `pyrfume_embeddings_mol_type_idx` (`molecule_id`,`embedding_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table pyrfume_ifra_restrictions
CREATE TABLE `pyrfume_ifra_restrictions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `restriction_type` varchar(50) DEFAULT NULL,
  `max_concentration` float DEFAULT NULL,
  `application_category` varchar(100) DEFAULT NULL,
  `ifra_amendment` varchar(20) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source_url` varchar(500) DEFAULT NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pyrfume_ifra_molecule_idx` (`molecule_id`),
  KEY `pyrfume_ifra_restriction_idx` (`restriction_type`),
  KEY `pyrfume_ifra_category_idx` (`application_category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table pyrfume_molecule_mapping
CREATE TABLE `pyrfume_molecule_mapping` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `pyrfume_cid` int NOT NULL,
  `match_method` enum('cid','cas','smiles','name') NOT NULL,
  `confidence` float DEFAULT '1',
  `pyrfume_name` varchar(500) DEFAULT NULL,
  `pyrfume_smiles` text DEFAULT NULL,
  `pyrfume_iupac` text DEFAULT NULL,
  `pyrfume_mw` float DEFAULT NULL,
  `matched_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pyrfume_mapping_molecule_idx` (`molecule_id`),
  KEY `pyrfume_mapping_cid_idx` (`pyrfume_cid`),
  KEY `pyrfume_mapping_unique_idx` (`molecule_id`,`pyrfume_cid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table pyrfume_olfactory_descriptors
CREATE TABLE `pyrfume_olfactory_descriptors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `dataset` varchar(50) NOT NULL,
  `descriptor` varchar(200) NOT NULL,
  `value` float DEFAULT NULL,
  `raw_value` text DEFAULT NULL,
  `source_url` varchar(500) DEFAULT NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `pyrfume_descriptors_molecule_idx` (`molecule_id`),
  KEY `pyrfume_descriptors_dataset_idx` (`dataset`),
  KEY `pyrfume_descriptors_descriptor_idx` (`descriptor`),
  KEY `pyrfume_descriptors_mol_dataset_idx` (`molecule_id`,`dataset`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=210001;

-- table pyrolysis_transformations
CREATE TABLE `pyrolysis_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_molecule` varchar(255) NOT NULL,
  `product_molecule` varchar(255) NOT NULL,
  `temperature_range` varchar(50) DEFAULT NULL,
  `mechanism` varchar(100) DEFAULT NULL,
  `toxicity_level` enum('low','moderate','high','very_high') DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table raw_material_molecules
CREATE TABLE `raw_material_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `raw_material_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `is_signature` int DEFAULT '0',
  `variability` varchar(50) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`raw_material_id`),
  KEY `fk_2` (`molecule_id`),
  CONSTRAINT `raw_material_molecules_fk_1` FOREIGN KEY (`raw_material_id`) REFERENCES `raw_materials` (`id`),
  CONSTRAINT `raw_material_molecules_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table raw_material_plants
CREATE TABLE `raw_material_plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `raw_material_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `part_used` varchar(100) DEFAULT NULL,
  `extraction_yield` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_rm_plant` (`raw_material_id`,`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table raw_materials
CREATE TABLE `raw_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `material_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) DEFAULT NULL,
  `category` enum('huile_essentielle','absolue','concrete','resinoid','teinture','co2_extract','hydrolat','beurre','cire','oleoresine','infusion','maceration','distillat','accord_olfactif','molecule_isolee','matiere_animale','autre') NOT NULL,
  `plant_id` int DEFAULT NULL,
  `plant_part` enum('fleur','feuille','tige','racine','ecorce','bois','resine','graine','fruit','zeste','plante_entiere','bourgeon','autre') DEFAULT NULL,
  `terroir_id` int DEFAULT NULL,
  `origin_country` varchar(100) DEFAULT NULL,
  `origin_region` varchar(255) DEFAULT NULL,
  `extraction_method_id` int DEFAULT NULL,
  `extraction_yield` decimal(5,3) DEFAULT NULL,
  `extraction_notes` text DEFAULT NULL,
  `olfactive_family` enum('floral','boise','agrume','epice','herbace','balsamique','musque','animal','vert','fruité','marin','terreux','fumé','gourmand','aromatique','autre') DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `top_notes` text DEFAULT NULL,
  `heart_notes` text DEFAULT NULL,
  `base_notes` text DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `tenacity` int DEFAULT NULL,
  `dominant_molecules` json DEFAULT NULL,
  `quality` enum('conventionnel','bio','sauvage','biodynamique','aop','igp','fair_trade') DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `ifra_category` varchar(50) DEFAULT NULL,
  `max_usage_level` decimal(5,2) DEFAULT NULL,
  `restrictions` text DEFAULT NULL,
  `allergens` json DEFAULT NULL,
  `price_range` enum('economique','standard','premium','luxe','rare') DEFAULT NULL,
  `availability` enum('disponible','saisonnier','rare','en_rupture','discontinue') DEFAULT NULL,
  `suppliers` json DEFAULT NULL,
  `usage_notes` text DEFAULT NULL,
  `blending_tips` text DEFAULT NULL,
  `synergies` json DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `refs` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `references` json DEFAULT NULL,
  `thermal_volatility` int DEFAULT NULL COMMENT '1-5: vitesse evaporation chaleur',
  `thermal_survival` int DEFAULT NULL COMMENT '1-5: survie molecules combustion',
  `thermal_transformation` int DEFAULT NULL COMMENT '1-5: transformation moleculaire',
  `thermal_smoke_harmony` int DEFAULT NULL COMMENT '1-5: harmonie fumee',
  `thermal_irritant_risk` int DEFAULT NULL COMMENT '1-5: risque irritant',
  `thermal_tri` int DEFAULT NULL COMMENT 'TRI = Thermal Reactivity Index',
  `thermal_sai` int DEFAULT NULL COMMENT 'SAI = Smoke Affinity Index',
  `thermal_hpi` int DEFAULT NULL COMMENT 'HPI = Harmonic Persistence Index',
  `thermal_fate` varchar(150) DEFAULT NULL COMMENT 'ex: Reservoir -> Slow Release',
  `thermal_best_mode` varchar(100) DEFAULT NULL COMMENT 'ex: incense-ideal',
  `thermal_constellation` varchar(100) DEFAULT NULL COMMENT 'ex: Resin Cathedral',
  `absorbe_class_family` varchar(100) DEFAULT NULL,
  `absorbe_typical_odor` text DEFAULT NULL,
  `absorbe_behavior_water` text DEFAULT NULL,
  `absorbe_behavior_fat` text DEFAULT NULL,
  `absorbe_key_metrics` text DEFAULT NULL,
  `absorbe_formulation_lever` text DEFAULT NULL,
  `absorbe_measurement` text DEFAULT NULL,
  `absorbe_combustion_relevance` text DEFAULT NULL,
  `absorbe_dilution_range` varchar(100) DEFAULT NULL,
  `absorbe_risk_notes` text DEFAULT NULL,
  `absorbe_sources` text DEFAULT NULL,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `material_id` (`material_id`),
  KEY `fk_1` (`plant_id`),
  KEY `fk_2` (`terroir_id`),
  KEY `fk_3` (`extraction_method_id`),
  CONSTRAINT `raw_materials_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`),
  CONSTRAINT `raw_materials_fk_2` FOREIGN KEY (`terroir_id`) REFERENCES `terroirs` (`id`),
  CONSTRAINT `raw_materials_fk_3` FOREIGN KEY (`extraction_method_id`) REFERENCES `extraction_methods` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=480001;

-- table recette_molecules
CREATE TABLE `recette_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `proportion` int DEFAULT NULL,
  `role` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_recette_molecule` (`recette_id`,`molecule_id`),
  KEY `fk_2` (`molecule_id`),
  CONSTRAINT `recette_molecules_fk_1` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`),
  CONSTRAINT `recette_molecules_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=300001;

-- table recette_raw_materials
CREATE TABLE `recette_raw_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `raw_material_id` int NOT NULL,
  `role` enum('base','coeur','tete','fixateur','modificateur','autre') COLLATE utf8mb4_unicode_ci DEFAULT 'autre',
  `dosage` decimal(8,3) DEFAULT NULL,
  `dosage_unit` varchar(20) COLLATE utf8mb4_unicode_ci DEFAULT 'g',
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text COLLATE utf8mb4_unicode_ci DEFAULT NULL,
  `sort_order` int DEFAULT '0',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `rrm_unique_link` (`recette_id`,`raw_material_id`),
  KEY `rrm_recette_idx` (`recette_id`),
  KEY `rrm_raw_material_idx` (`raw_material_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=95204050;

-- table recette_tabac_associations
CREATE TABLE `recette_tabac_associations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `tabac_id` int NOT NULL,
  `compatibility` int NOT NULL,
  `proportion` varchar(50) DEFAULT NULL,
  `synergies` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `recommended` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_recette_tabac` (`recette_id`,`tabac_id`),
  KEY `fk_2` (`tabac_id`),
  CONSTRAINT `recette_tabac_associations_fk_1` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`),
  CONSTRAINT `recette_tabac_associations_fk_2` FOREIGN KEY (`tabac_id`) REFERENCES `tabacs` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table recettes
CREATE TABLE `recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `category` enum('tabac','resine','resine_cbd','cone','parfum','encens','extrait') NOT NULL,
  `familyId` int DEFAULT NULL,
  `accordId` int DEFAULT NULL,
  `tabacId` int DEFAULT NULL,
  `civilisationId` int DEFAULT NULL,
  `formula` text DEFAULT NULL,
  `protocol` text DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `stability` enum('low','medium','high') DEFAULT NULL,
  `combustionTemperature` int DEFAULT NULL,
  `maturationTime` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `description` text DEFAULT NULL,
  `ingredients` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `texture` varchar(100) DEFAULT NULL,
  `costEstimate` int DEFAULT NULL COMMENT 'Estimated cost in cents (CHF)',
  `productionTime` int DEFAULT NULL COMMENT 'Production time in minutes',
  `status` enum('experimental','testing','validated','production') DEFAULT 'experimental',
  `notes_tete` text DEFAULT NULL COMMENT 'Notes de tête (0-15min)',
  `notes_coeur` text DEFAULT NULL COMMENT 'Notes de cœur (15-60min)',
  `notes_fond` text DEFAULT NULL COMMENT 'Notes de fond (60min+)',
  `duree_tete_min` int DEFAULT '15' COMMENT 'Durée notes de tête en minutes',
  `duree_coeur_min` int DEFAULT '45' COMMENT 'Durée notes de cœur en minutes',
  `duree_fond_min` int DEFAULT '120' COMMENT 'Durée notes de fond en minutes',
  `parent_recette_id` int DEFAULT NULL,
  `gamme` varchar(100) DEFAULT NULL,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `recettes_familyId_families_id_fk` (`familyId`),
  KEY `recettes_accordId_accords_id_fk` (`accordId`),
  KEY `recettes_tabacId_tabacs_id_fk` (`tabacId`),
  KEY `recettes_civilisationId_civilisations_id_fk` (`civilisationId`),
  CONSTRAINT `recettes_familyId_families_id_fk` FOREIGN KEY (`familyId`) REFERENCES `families` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `recettes_accordId_accords_id_fk` FOREIGN KEY (`accordId`) REFERENCES `accords` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `recettes_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `recettes_civilisationId_civilisations_id_fk` FOREIGN KEY (`civilisationId`) REFERENCES `traditions_olfactives` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=960001;

-- table recettes_formules_reference
CREATE TABLE `recettes_formules_reference` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `formule_reference_name` varchar(255) NOT NULL,
  `formule_reference_family` varchar(100) NOT NULL,
  `similarity_score` int NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_recette_formule` (`recette_id`,`formule_reference_name`),
  KEY `idx_recette_formule` (`recette_id`),
  CONSTRAINT `recettes_formules_reference_recette_id_fk` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table recherche_radicale
CREATE TABLE `recherche_radicale` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `symbole` varchar(10) DEFAULT NULL,
  `serie` varchar(255) NOT NULL,
  `concept` text NOT NULL,
  `note_speciale` text DEFAULT NULL,
  `architecture` text NOT NULL,
  `effet` text NOT NULL,
  `usage_artistique` text NOT NULL,
  `themes_conceptuels` text DEFAULT NULL,
  `avertissement` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table recipe_contributions
CREATE TABLE `recipe_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) DEFAULT NULL,
  `contribution_type` enum('ingredient','variant','note','image','correction') NOT NULL,
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `ingredient_name` varchar(255) DEFAULT NULL,
  `ingredient_quantity` varchar(100) DEFAULT NULL,
  `ingredient_unit` varchar(50) DEFAULT NULL,
  `ingredient_notes` text DEFAULT NULL,
  `variant_name` varchar(255) DEFAULT NULL,
  `variant_description` text DEFAULT NULL,
  `image_url` text DEFAULT NULL,
  `image_caption` varchar(500) DEFAULT NULL,
  `note_content` text DEFAULT NULL,
  `note_category` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `bibliography_refs` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_recipe_id` (`recipe_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table recipe_versions
CREATE TABLE `recipe_versions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `version` varchar(50) NOT NULL,
  `changes` text DEFAULT NULL,
  `formula` text DEFAULT NULL,
  `protocol` text DEFAULT NULL,
  `author` varchar(255) DEFAULT NULL,
  `status` enum('draft','testing','validated','production','archived') DEFAULT 'draft',
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`recette_id`),
  CONSTRAINT `recipe_versions_fk_1` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table reference_citations
CREATE TABLE `reference_citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `citing_id` int NOT NULL,
  `cited_id` int NOT NULL,
  `citation_type` enum('direct','indirect','methodological','theoretical','data','critique','support','comparison') DEFAULT 'direct',
  `context` text DEFAULT NULL,
  `page_number` varchar(50) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `weight` int DEFAULT '1',
  `verified` tinyint(1) DEFAULT '0',
  `verified_by` int DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `added_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_reference_citation` (`citing_id`,`cited_id`),
  KEY `reference_citations_citing_idx` (`citing_id`),
  KEY `reference_citations_cited_idx` (`cited_id`),
  KEY `reference_citations_type_idx` (`citation_type`),
  CONSTRAINT `fk_citing` FOREIGN KEY (`citing_id`) REFERENCES `bibliography_entries` (`id`) ON DELETE CASCADE,
  CONSTRAINT `fk_cited` FOREIGN KEY (`cited_id`) REFERENCES `bibliography_entries` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=4620001;

-- table reference_entity_links
CREATE TABLE `reference_entity_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `entity_type` enum('leaf_economy','molecule','recette','plant','prototype','tradition','terroir','supplier') NOT NULL,
  `entity_id` int NOT NULL,
  `link_type` enum('documents','mentions','analyzes','conserves','reconstructs','sources','validates','contextualizes') DEFAULT 'documents',
  `relevance_score` int DEFAULT '50',
  `notes` text DEFAULT NULL,
  `context` text DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_ref_entity_link` (`reference_id`,`entity_type`,`entity_id`),
  KEY `ref_entity_ref_idx` (`reference_id`),
  KEY `ref_entity_entity_idx` (`entity_type`,`entity_id`),
  KEY `ref_entity_link_type_idx` (`link_type`),
  KEY `fk_2` (`created_by`),
  CONSTRAINT `reference_entity_links_fk_1` FOREIGN KEY (`reference_id`) REFERENCES `v3_references` (`id`) ON DELETE CASCADE,
  CONSTRAINT `reference_entity_links_fk_2` FOREIGN KEY (`created_by`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=4230001;

-- table reference_notes
CREATE TABLE `reference_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `note_type` enum('summary','critique','quote','methodology','connection','idea','question','todo','general') DEFAULT 'general',
  `title` varchar(255) DEFAULT NULL,
  `content` text NOT NULL,
  `page_number` varchar(50) DEFAULT NULL,
  `importance` enum('low','medium','high','critical') DEFAULT 'medium',
  `is_resolved` tinyint(1) DEFAULT '0',
  `created_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table reference_tags
CREATE TABLE `reference_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `category` enum('theme','method','source_type','region','period','material','discipline','project','custom') DEFAULT 'custom',
  `description` text DEFAULT NULL,
  `color` varchar(20) DEFAULT '#6b7280',
  `parent_id` int DEFAULT NULL,
  `usage_count` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `ref_tag_slug_idx` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table regions
CREATE TABLE `regions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) NOT NULL,
  `country` varchar(100) DEFAULT NULL,
  `continent` enum('africa','asia','europe','north_america','south_america','oceania','global') DEFAULT NULL,
  `description` text DEFAULT NULL,
  `climate` varchar(100) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_axes
CREATE TABLE `research_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(20) NOT NULL DEFAULT '',
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `subtitle` varchar(255) DEFAULT NULL,
  `short_name` varchar(50) NOT NULL,
  `emoji` varchar(10) NOT NULL,
  `description` text NOT NULL,
  `objectives` text DEFAULT NULL,
  `methodology` text DEFAULT NULL,
  `key_topics` text DEFAULT NULL,
  `color` varchar(20) NOT NULL,
  `icon_name` varchar(50) DEFAULT NULL,
  `sort_order` int NOT NULL DEFAULT '0',
  `is_active` tinyint(1) NOT NULL DEFAULT '1',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `start_date` timestamp NULL DEFAULT NULL,
  `target_end_date` timestamp NULL DEFAULT NULL,
  `actual_end_date` timestamp NULL DEFAULT NULL,
  `progress_percent` int DEFAULT '0',
  `icon` varchar(50) DEFAULT NULL,
  `parent_axis_id` int DEFAULT NULL,
  `tags` json DEFAULT NULL,
  `created_by` int DEFAULT NULL,
  `category` enum('fondamental','applique','experimental','theorique','historique','ethnographique','technique') DEFAULT 'fondamental',
  `status` enum('planifie','en_cours','pause','termine','archive') DEFAULT 'planifie',
  `priority` enum('haute','moyenne','basse') DEFAULT 'moyenne',
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  `mesh_id` varchar(20) DEFAULT NULL,
  `unesco_code` varchar(20) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `research_axis_code_idx` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table research_axes_innovants
CREATE TABLE `research_axes_innovants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(50) NOT NULL,
  `title_fr` varchar(300) NOT NULL,
  `title_en` varchar(300) DEFAULT NULL,
  `description_fr` text DEFAULT NULL,
  `description_en` text DEFAULT NULL,
  `methodologies` json DEFAULT NULL,
  `target_species` json DEFAULT NULL,
  `partnerships` json DEFAULT NULL,
  `kpis` json DEFAULT NULL,
  `priority_level` enum('critical','high','medium','low') DEFAULT 'medium',
  `status` enum('active','planned','completed','paused') DEFAULT 'planned',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `axis_code` (`axis_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_axis_nez
CREATE TABLE `research_axis_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(100) NOT NULL,
  `slug` varchar(200) NOT NULL,
  `title_fr` varchar(500) NOT NULL,
  `title_en` varchar(500) NOT NULL,
  `novelty_tagline` text DEFAULT NULL,
  `description_fr` text DEFAULT NULL,
  `description_en` text DEFAULT NULL,
  `ui_module` varchar(200) DEFAULT NULL,
  `core_entities` varchar(500) DEFAULT NULL,
  `kpis` varchar(500) DEFAULT NULL,
  `default_filters_json` json DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `axis_id` (`axis_id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_claims
CREATE TABLE `research_claims` (
  `id` int NOT NULL AUTO_INCREMENT,
  `claimId` varchar(255) DEFAULT NULL,
  `claim` text NOT NULL,
  `claimType` varchar(100) DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `claimId` (`claimId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_content
CREATE TABLE `research_content` (
  `id` int NOT NULL AUTO_INCREMENT,
  `content_id` varchar(50) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `axis_id` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `content_type` enum('axis_overview','research_note','case_study','protocol','glossary') NOT NULL,
  `lang` varchar(10) DEFAULT 'fr',
  `status` enum('draft','published','archived') DEFAULT 'draft',
  `file_path` varchar(500) DEFAULT NULL,
  `evidence_level` enum('confirmed','probable','hypothetical') DEFAULT 'hypothetical',
  `tags` json DEFAULT NULL,
  `regions` json DEFAULT NULL,
  `content` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `rc_slug_idx` (`slug`),
  KEY `rc_axis_idx` (`axis_id`),
  KEY `rc_type_idx` (`content_type`),
  UNIQUE KEY `content_id` (`content_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_edges
CREATE TABLE `research_edges` (
  `id` int NOT NULL AUTO_INCREMENT,
  `from_type` varchar(50) NOT NULL,
  `from_id` varchar(50) NOT NULL,
  `to_type` varchar(50) NOT NULL,
  `to_id` varchar(50) NOT NULL,
  `edge_type` varchar(50) NOT NULL,
  `weight` decimal(5,2) DEFAULT '1.00',
  `confidence` decimal(3,2) DEFAULT '0.50',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `re_from_idx` (`from_type`,`from_id`),
  KEY `re_to_idx` (`to_type`,`to_id`),
  KEY `re_edge_type_idx` (`edge_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_entries
CREATE TABLE `research_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_code` varchar(50) NOT NULL DEFAULT '',
  `title` varchar(500) NOT NULL,
  `slug` varchar(500) NOT NULL,
  `summary` text DEFAULT NULL,
  `content` text NOT NULL,
  `entry_type` enum('note','synthesis','experiment','observation','hypothesis','discovery','review','methodology','protocol','analysis') NOT NULL DEFAULT 'note',
  `status` enum('draft','in_progress','completed','archived') NOT NULL DEFAULT 'draft',
  `primary_axis_id` int NOT NULL,
  `importance` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  `is_public` tinyint(1) NOT NULL DEFAULT '0',
  `is_pinned` tinyint(1) NOT NULL DEFAULT '0',
  `research_date` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `axis_id` int NOT NULL DEFAULT '0',
  `entry_date` timestamp NULL DEFAULT NULL,
  `attachments` json DEFAULT NULL,
  `bibliography_ids` json DEFAULT NULL,
  `linked_molecule_ids` json DEFAULT NULL,
  `linked_plant_ids` json DEFAULT NULL,
  `linked_recette_ids` json DEFAULT NULL,
  `linked_prototype_ids` json DEFAULT NULL,
  `tags` json DEFAULT NULL,
  `sort_order` int DEFAULT '0',
  `created_by` int DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `research_entry_slug_idx` (`slug`),
  KEY `research_entry_axis_idx` (`primary_axis_id`),
  KEY `research_entry_type_idx` (`entry_type`),
  KEY `research_entry_status_idx` (`status`),
  UNIQUE KEY `idx_research_entries_code` (`entry_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=480001;

-- table research_entry_axes
CREATE TABLE `research_entry_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `axis_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `entry_axes_unique` (`entry_id`,`axis_id`),
  KEY `entry_axes_entry_idx` (`entry_id`),
  KEY `entry_axes_axis_idx` (`axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table research_entry_sources
CREATE TABLE `research_entry_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `source_id` int NOT NULL,
  `citation_context` text DEFAULT NULL,
  `page_reference` varchar(100) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `entry_sources_unique` (`entry_id`,`source_id`),
  KEY `entry_sources_entry_idx` (`entry_id`),
  KEY `entry_sources_source_idx` (`source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_entry_tags
CREATE TABLE `research_entry_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `tag_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `entry_tags_unique` (`entry_id`,`tag_id`),
  KEY `entry_tags_entry_idx` (`entry_id`),
  KEY `entry_tags_tag_idx` (`tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table research_institutions
CREATE TABLE `research_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `short_name` varchar(100) DEFAULT NULL,
  `city` varchar(100) DEFAULT NULL,
  `state` varchar(100) DEFAULT NULL,
  `country` varchar(100) NOT NULL,
  `institution_type` enum('university','national_lab','research_institute','government','industry','independent','other') DEFAULT 'other',
  `department` varchar(255) DEFAULT NULL,
  `research_group` varchar(255) DEFAULT NULL,
  `research_focus` json DEFAULT NULL,
  `total_citations` int DEFAULT '0',
  `publication_count` int DEFAULT '0',
  `website` varchar(500) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `key_contributions` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `institution_name_idx` (`name`),
  KEY `institution_country_idx` (`country`),
  KEY `institution_type_idx` (`institution_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_publications
CREATE TABLE `research_publications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ref_code` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `authors` text NOT NULL,
  `lead_author` varchar(255) DEFAULT NULL,
  `year` int NOT NULL,
  `journal` varchar(255) DEFAULT NULL,
  `volume` varchar(50) DEFAULT NULL,
  `pages` varchar(50) DEFAULT NULL,
  `doi` varchar(255) DEFAULT NULL,
  `pmc_id` varchar(50) DEFAULT NULL,
  `citations` int DEFAULT '0',
  `citations_date` timestamp NULL DEFAULT NULL,
  `research_focus` enum('pyrolysis','combustion','vaporization','terpene_degradation','cannabinoid_degradation','smoke_characterization','analytical_methods','taxonomy','other') DEFAULT 'other',
  `subject_matter` enum('cannabis','tobacco','both','terpenes','general') DEFAULT 'general',
  `temperature_min` int DEFAULT NULL,
  `temperature_max` int DEFAULT NULL,
  `temperature_range` varchar(100) DEFAULT NULL,
  `analytes` json DEFAULT NULL,
  `sample_types` json DEFAULT NULL,
  `key_findings` text DEFAULT NULL,
  `advantages` json DEFAULT NULL,
  `limitations` json DEFAULT NULL,
  `abstract` text DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `research_pub_year_idx` (`year`),
  KEY `research_pub_focus_idx` (`research_focus`),
  KEY `research_pub_subject_idx` (`subject_matter`),
  UNIQUE KEY `ref_code` (`ref_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_sources
CREATE TABLE `research_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sourceId` varchar(255) DEFAULT NULL,
  `reference` text NOT NULL,
  `quality` varchar(50) DEFAULT NULL,
  `status` varchar(50) DEFAULT NULL,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `sourceId` (`sourceId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table research_tags
CREATE TABLE `research_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `description` text DEFAULT NULL,
  `color` varchar(20) DEFAULT NULL,
  `category` enum('topic','method','material','region','period','emotion','molecule','plant','technology','other') NOT NULL DEFAULT 'topic',
  `usage_count` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `research_tag_name_idx` (`name`),
  UNIQUE KEY `research_tag_slug_idx` (`slug`),
  KEY `research_tag_category_idx` (`category`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table research_timeline
CREATE TABLE `research_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `quarter` varchar(10) NOT NULL,
  `year` int NOT NULL,
  `quarterNumber` int NOT NULL,
  `phase` enum('foundation','development','expansion','consolidation','innovation') NOT NULL,
  `category` enum('research','formulation','testing','documentation','infrastructure','collaboration') NOT NULL,
  `status` enum('planned','in_progress','completed','delayed') NOT NULL DEFAULT 'planned',
  `priority` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  `deliverables` text DEFAULT NULL,
  `dependencies` text DEFAULT NULL,
  `progress` int NOT NULL DEFAULT '0',
  `startDate` varchar(10) DEFAULT NULL,
  `endDate` varchar(10) DEFAULT NULL,
  `completedDate` varchar(10) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table researcher_institutions
CREATE TABLE `researcher_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `researcher_id` int NOT NULL,
  `institution_id` int NOT NULL,
  `is_primary` tinyint(1) DEFAULT '1',
  `start_year` int DEFAULT NULL,
  `end_year` int DEFAULT NULL,
  `position` varchar(255) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_researcher_institution` (`researcher_id`,`institution_id`),
  KEY `fk_2` (`institution_id`),
  CONSTRAINT `researcher_institutions_fk_1` FOREIGN KEY (`researcher_id`) REFERENCES `researchers` (`id`) ON DELETE CASCADE,
  CONSTRAINT `researcher_institutions_fk_2` FOREIGN KEY (`institution_id`) REFERENCES `research_institutions` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table researchers
CREATE TABLE `researchers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `first_name` varchar(100) DEFAULT NULL,
  `last_name` varchar(100) DEFAULT NULL,
  `status` enum('active','inactive','retired','industry','unknown') DEFAULT 'unknown',
  `status_details` varchar(255) DEFAULT NULL,
  `research_focus` json DEFAULT NULL,
  `expertise_domains` json DEFAULT NULL,
  `total_citations` int DEFAULT '0',
  `publication_count` int DEFAULT '0',
  `h_index` int DEFAULT NULL,
  `awards` json DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `orcid` varchar(50) DEFAULT NULL,
  `google_scholar` varchar(255) DEFAULT NULL,
  `research_gate` varchar(255) DEFAULT NULL,
  `bio` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `researcher_name_idx` (`name`),
  KEY `researcher_status_idx` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table sample_images
CREATE TABLE `sample_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `url` varchar(500) NOT NULL,
  `file_key` varchar(255) NOT NULL,
  `file_name` varchar(255) DEFAULT NULL,
  `mime_type` varchar(100) DEFAULT NULL,
  `file_size` int DEFAULT NULL,
  `width` int DEFAULT NULL,
  `height` int DEFAULT NULL,
  `leaf_economy_id` int DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `category` enum('echantillon','extraction','analyse','terrain','equipement','autre') DEFAULT 'echantillon',
  `tags` json DEFAULT NULL,
  `captured_at` timestamp NULL DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `photographer` varchar(255) DEFAULT NULL,
  `uploaded_by` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sort_order` int DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `sample_images_leaf_economy_idx` (`leaf_economy_id`),
  KEY `sample_images_plant_idx` (`plant_id`),
  KEY `sample_images_category_idx` (`category`),
  KEY `sample_images_sort_idx` (`plant_id`,`sort_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=240001;

-- table saved_formulas
CREATE TABLE `saved_formulas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `radar_profile` json NOT NULL,
  `suggestions` json NOT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `saved_formulas_user_idx` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table scent_blends
CREATE TABLE `scent_blends` (
  `id` int NOT NULL AUTO_INCREMENT,
  `blend_id` varchar(50) NOT NULL,
  `climate_axis` enum('vent','bois','peau','disparition') NOT NULL,
  `intended_medium` enum('parfum','encens','espace') NOT NULL,
  `concept` varchar(255) DEFAULT NULL,
  `materials` json DEFAULT NULL,
  `safety_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `sb_axis_idx` (`climate_axis`),
  KEY `sb_medium_idx` (`intended_medium`),
  UNIQUE KEY `blend_id` (`blend_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table seasonal_variations
CREATE TABLE `seasonal_variations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `season` enum('printemps','ete','automne','hiver') NOT NULL,
  `harvest_period` varchar(100) DEFAULT NULL,
  `temperature_range` varchar(50) DEFAULT NULL,
  `humidity_range` varchar(50) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `key_molecules` json DEFAULT NULL,
  `yield_modifier` decimal(4,2) DEFAULT '1.00',
  `quality_score` int DEFAULT NULL,
  `extraction_notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`plant_id`),
  CONSTRAINT `seasonal_variations_fk_1` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table sensory_scales
CREATE TABLE `sensory_scales` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` enum('axis','family') NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `scale` varchar(50) DEFAULT NULL,
  `order` int DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table shared_collections
CREATE TABLE `shared_collections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `token` varchar(64) NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text DEFAULT NULL,
  `molecule_ids` text NOT NULL,
  `creator_id` int NOT NULL,
  `expires_at` timestamp NOT NULL,
  `view_count` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `token` (`token`),
  KEY `fk_1` (`creator_id`),
  CONSTRAINT `shared_collections_fk_1` FOREIGN KEY (`creator_id`) REFERENCES `users` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5580001;

-- table situated_smells
CREATE TABLE `situated_smells` (
  `id` int NOT NULL AUTO_INCREMENT,
  `poetic_name` varchar(255) NOT NULL,
  `location` varchar(255) NOT NULL,
  `date` timestamp NOT NULL,
  `weather` varchar(255) DEFAULT NULL,
  `support` text DEFAULT NULL,
  `immediate_impression` text DEFAULT NULL,
  `triggered_memory` text DEFAULT NULL,
  `recreatable` enum('yes','no','maybe') DEFAULT 'maybe',
  `linked_field_archive_id` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table soil_analyses
CREATE TABLE `soil_analyses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_name` varchar(200) NOT NULL,
  `country` varchar(100) DEFAULT NULL,
  `region` varchar(100) DEFAULT NULL,
  `soil_type` varchar(100) DEFAULT NULL,
  `soil_classification` varchar(200) DEFAULT NULL,
  `ph_level` decimal(3,1) DEFAULT NULL,
  `organic_matter_percent` decimal(5,2) DEFAULT NULL,
  `nitrogen_content` varchar(100) DEFAULT NULL,
  `phosphorus_content` varchar(100) DEFAULT NULL,
  `potassium_content` varchar(100) DEFAULT NULL,
  `calcium_content` varchar(100) DEFAULT NULL,
  `magnesium_content` varchar(100) DEFAULT NULL,
  `iron_content` varchar(100) DEFAULT NULL,
  `drainage_quality` varchar(100) DEFAULT NULL,
  `water_retention` varchar(100) DEFAULT NULL,
  `altitude_meters` int DEFAULT NULL,
  `climate_type` varchar(100) DEFAULT NULL,
  `annual_rainfall_mm` int DEFAULT NULL,
  `temperature_range` varchar(100) DEFAULT NULL,
  `impact_on_tobacco` text DEFAULT NULL,
  `aromatic_influence` text DEFAULT NULL,
  `comparison_notes` text DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table source_article_nez
CREATE TABLE `source_article_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_id` varchar(100) NOT NULL,
  `url` varchar(1000) NOT NULL,
  `title` varchar(500) NOT NULL,
  `lang` enum('fr','en') NOT NULL,
  `published_at` date DEFAULT NULL,
  `author` varchar(300) DEFAULT NULL,
  `categories` varchar(500) DEFAULT NULL,
  `themes` varchar(500) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `source_id` (`source_id`),
  UNIQUE KEY `url` (`url`(768))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table sparql_cache
CREATE TABLE `sparql_cache` (
  `id` int NOT NULL AUTO_INCREMENT,
  `query_hash` varchar(64) NOT NULL,
  `query_text` text NOT NULL,
  `query_type` varchar(20) NOT NULL DEFAULT 'SELECT',
  `results_json` text NOT NULL,
  `result_count` int NOT NULL DEFAULT '0',
  `execution_time_ms` int DEFAULT NULL,
  `hit_count` int NOT NULL DEFAULT '0',
  `expires_at` timestamp NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_accessed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `sparql_cache_query_hash_unique` (`query_hash`),
  UNIQUE KEY `sparql_cache_hash_idx` (`query_hash`),
  KEY `sparql_cache_expires_idx` (`expires_at`),
  KEY `sparql_cache_created_idx` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=450001;

-- table sparql_saved_queries
CREATE TABLE `sparql_saved_queries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `sparql_query` text NOT NULL,
  `notes` text DEFAULT NULL,
  `tags` varchar(500) DEFAULT NULL,
  `category` varchar(50) NOT NULL DEFAULT 'free',
  `endpoint` varchar(50) NOT NULL DEFAULT 'wikidata',
  `linked_entity_type` varchar(20) DEFAULT NULL,
  `linked_entity_id` int DEFAULT NULL,
  `linked_entity_name` varchar(255) DEFAULT NULL,
  `injected_qid` varchar(20) DEFAULT NULL,
  `last_result_count` int DEFAULT NULL,
  `last_execution_ms` int DEFAULT NULL,
  `execution_count` int NOT NULL DEFAULT '0',
  `is_favorite` int NOT NULL DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_executed_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_sparql_saved_category` (`category`),
  KEY `idx_sparql_saved_endpoint` (`endpoint`),
  KEY `idx_sparql_saved_favorite` (`is_favorite`),
  KEY `idx_sparql_saved_entity` (`linked_entity_type`,`linked_entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table story_elements
CREATE TABLE `story_elements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `storyline_id` int NOT NULL,
  `entity_type` varchar(30) NOT NULL,
  `entity_id` int NOT NULL,
  `role_in_story` varchar(30) DEFAULT 'context',
  `narrative_note` text DEFAULT NULL,
  `sequence_order` int DEFAULT '0',
  `created_at` bigint NOT NULL DEFAULT '0',
  `odeuropa_level` varchar(20) DEFAULT 'olfactory' COMMENT 'Niveau Odeuropa: physical, sensorial, olfactory',
  `narrative_axis` varchar(50) DEFAULT NULL COMMENT 'Axe narratif: botanique, chimie, rituel, formulation, comparaison',
  `skos_concept` varchar(100) DEFAULT NULL COMMENT 'Concept SKOS Odeuropa (od:L11, od:L12, od:L13...)',
  `connects_to_element_id` int DEFAULT NULL COMMENT 'ID du story_element connecté (Story Connection)',
  `connection_type` varchar(50) DEFAULT NULL COMMENT 'Type de connexion: co_occurrence, transformation, contrast, genealogy',
  `odeuropa_note` text DEFAULT NULL COMMENT 'Note narrative Odeuropa enrichie',
  `image_url` varchar(500) DEFAULT NULL COMMENT 'URL image principale (Europeana ou autre)',
  `europeana_id` varchar(200) DEFAULT NULL COMMENT 'Identifiant Europeana (ex: /9200338/BibliographicResource_3000126374580)',
  `image_caption` text DEFAULT NULL COMMENT 'Légende de l image',
  `image_source` varchar(200) DEFAULT NULL COMMENT 'Source de l image (europeana, wikimedia, etc.)',
  `smellscape_description` text DEFAULT NULL COMMENT 'Description sensorielle du smellscape',
  `sensory_experience` text DEFAULT NULL COMMENT 'Expérience sensorielle détaillée (Odeuropa L3)',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`storyline_id`),
  CONSTRAINT `story_elements_fk_1` FOREIGN KEY (`storyline_id`) REFERENCES `storylines` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table storylines
CREATE TABLE `storylines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `subtitle` varchar(500) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `narrative_axis` varchar(50) DEFAULT 'autre',
  `period_label` varchar(100) DEFAULT NULL,
  `period_start_year` int DEFAULT NULL,
  `period_end_year` int DEFAULT NULL,
  `geographic_scope` varchar(255) DEFAULT NULL,
  `status` varchar(20) DEFAULT 'draft',
  `cover_image_url` varchar(500) DEFAULT NULL,
  `wikidata_id` varchar(50) DEFAULT NULL,
  `created_at` bigint NOT NULL DEFAULT '0',
  `updated_at` bigint NOT NULL DEFAULT '0',
  `odeuropa_story_type` varchar(50) DEFAULT NULL COMMENT 'Type: materially_informed, historically_informed, artistic_translation',
  `smellscape_description` text DEFAULT NULL COMMENT 'Description du smellscape (od:L12 Smell Emission)',
  `sensory_experience` text DEFAULT NULL COMMENT 'Expérience sensorielle (od:L13 Olfactory Experience)',
  `cross_storyline_ids` text DEFAULT NULL COMMENT 'IDs des storylines croisés (JSON array)',
  `lat` decimal(10,6) DEFAULT NULL,
  `lng` decimal(10,6) DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table supplier_alternative_links
CREATE TABLE `supplier_alternative_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` int NOT NULL,
  `alternative_id` int NOT NULL,
  `product_name` varchar(255) DEFAULT NULL,
  `product_code` varchar(100) DEFAULT NULL,
  `price_range` varchar(100) DEFAULT NULL,
  `availability_status` enum('in_stock','limited_stock','on_demand','seasonal','out_of_stock') DEFAULT 'in_stock',
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `supplier_alt_link_supplier_idx` (`supplier_id`),
  KEY `supplier_alt_link_alternative_idx` (`alternative_id`),
  UNIQUE KEY `supplier_alt_link_unique` (`supplier_id`,`alternative_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table sustainable_alternatives
CREATE TABLE `sustainable_alternatives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `threatened_plant_id` int NOT NULL,
  `threatened_plant_name` varchar(255) NOT NULL,
  `alternative_plant_id` int DEFAULT NULL,
  `alternative_name` varchar(255) NOT NULL,
  `alternative_type` enum('natural_plant','cultivated','synthetic','biotechnology','blend','other') NOT NULL,
  `olfactive_similarity` enum('identical','very_similar','similar','partial','inspired','different') DEFAULT 'similar',
  `olfactive_notes` text DEFAULT NULL,
  `availability` enum('widely_available','available','limited','rare','research_only') DEFAULT 'available',
  `sustainability_score` int DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `price_comparison` enum('much_cheaper','cheaper','similar','more_expensive','much_more_expensive') DEFAULT 'similar',
  `suppliers` json DEFAULT NULL,
  `usage_recommendations` text DEFAULT NULL,
  `key_molecules` json DEFAULT NULL,
  `references` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `verified` tinyint(1) DEFAULT '0',
  `verified_by` varchar(255) DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `sustainable_alt_threatened_idx` (`threatened_plant_id`),
  KEY `sustainable_alt_type_idx` (`alternative_type`),
  KEY `sustainable_alt_availability_idx` (`availability`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table synergies
CREATE TABLE `synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `tabac_id` int DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `famille_id` int DEFAULT NULL,
  `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') NOT NULL,
  `effet` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`tabac_id`),
  KEY `fk_2` (`molecule_id`),
  KEY `idx_synergies_tabac_id` (`tabac_id`),
  KEY `idx_synergies_type` (`type`),
  CONSTRAINT `synergies_fk_1` FOREIGN KEY (`tabac_id`) REFERENCES `tabacs` (`id`) ON DELETE SET NULL,
  CONSTRAINT `synergies_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table tabac_accords
CREATE TABLE `tabac_accords` (
  `tabacId` int NOT NULL,
  `accordId` int NOT NULL,
  KEY `tabac_accords_tabacId_tabacs_id_fk` (`tabacId`),
  KEY `tabac_accords_accordId_accords_id_fk` (`accordId`),
  CONSTRAINT `tabac_accords_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `tabac_accords_accordId_accords_id_fk` FOREIGN KEY (`accordId`) REFERENCES `accords` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table tabac_civilisations
CREATE TABLE `tabac_civilisations` (
  `tabacId` int NOT NULL,
  `civilisationId` int NOT NULL,
  KEY `tabac_civilisations_tabacId_tabacs_id_fk` (`tabacId`),
  KEY `tabac_civilisations_civilisationId_civilisations_id_fk` (`civilisationId`),
  CONSTRAINT `tabac_civilisations_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `tabac_civilisations_civilisationId_civilisations_id_fk` FOREIGN KEY (`civilisationId`) REFERENCES `traditions_olfactives` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table tabac_molecule_links
CREATE TABLE `tabac_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tabac_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `concentration` decimal(10,4) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_tabac_molecule` (`tabac_id`,`molecule_id`),
  KEY `idx_tabac_molecule_links_tabac_id` (`tabac_id`),
  KEY `idx_tabac_molecule_links_molecule_id` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table tabac_molecules
CREATE TABLE `tabac_molecules` (
  `tabacId` int NOT NULL,
  `moleculeId` int NOT NULL,
  KEY `tabac_molecules_tabacId_tabacs_id_fk` (`tabacId`),
  KEY `tabac_molecules_moleculeId_molecules_id_fk` (`moleculeId`),
  CONSTRAINT `tabac_molecules_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `tabac_molecules_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table tabac_terroir_links
CREATE TABLE `tabac_terroir_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tabac_id` int NOT NULL,
  `terroir_id` int NOT NULL,
  `soil_ph` decimal(3,1) DEFAULT NULL,
  `soil_type` varchar(100) DEFAULT NULL,
  `nitrogen_level` varchar(50) DEFAULT NULL,
  `potassium_level` varchar(50) DEFAULT NULL,
  `climate_notes` text DEFAULT NULL,
  `cultivation_notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_tabac_terroir` (`tabac_id`,`terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table tabacs
CREATE TABLE `tabacs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('blond','brun','oriental','experimental') NOT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `aromaticProfile` text DEFAULT NULL,
  `intensity` int DEFAULT NULL,
  `idealTemperature` int DEFAULT NULL,
  `internalNotes` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table tasting_notes
CREATE TABLE `tasting_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `version_id` int DEFAULT NULL,
  `taster` varchar(255) DEFAULT NULL,
  `date` timestamp DEFAULT CURRENT_TIMESTAMP,
  `freshness` int DEFAULT NULL,
  `depth` int DEFAULT NULL,
  `complexity` int DEFAULT NULL,
  `balance` int DEFAULT NULL,
  `persistence` int DEFAULT NULL,
  `originality` int DEFAULT NULL,
  `top_notes` text DEFAULT NULL,
  `heart_notes` text DEFAULT NULL,
  `base_notes` text DEFAULT NULL,
  `texture` varchar(100) DEFAULT NULL,
  `combustion_quality` int DEFAULT NULL,
  `impressions` text DEFAULT NULL,
  `improvements` text DEFAULT NULL,
  `createdAt` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`recette_id`),
  KEY `fk_2` (`version_id`),
  CONSTRAINT `tasting_notes_fk_1` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`) ON DELETE CASCADE,
  CONSTRAINT `tasting_notes_fk_2` FOREIGN KEY (`version_id`) REFERENCES `recipe_versions` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table technical_protocols
CREATE TABLE `technical_protocols` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `category` enum('extraction','maturation','roulage','nebulisation','cryo-micronisation','analyse_sensorielle','validation','autre') DEFAULT 'autre',
  `objective` text DEFAULT NULL,
  `summary` text DEFAULT NULL,
  `full_content` text DEFAULT NULL,
  `equipment_required` json DEFAULT NULL,
  `estimated_cost` varchar(100) DEFAULT NULL,
  `duration` varchar(100) DEFAULT NULL,
  `difficulty_level` enum('débutant','intermédiaire','avancé','expert') DEFAULT 'intermédiaire',
  `safety_notes` text DEFAULT NULL,
  `quality_control` text DEFAULT NULL,
  `steps` json DEFAULT NULL,
  `parameters` json DEFAULT NULL,
  `expected_results` text DEFAULT NULL,
  `troubleshooting` text DEFAULT NULL,
  `source_file` varchar(255) DEFAULT NULL,
  `related_protocol_ids` json DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table temperature_zones
CREATE TABLE `temperature_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `zone_name` varchar(50) NOT NULL,
  `temp_min` int DEFAULT NULL,
  `temp_max` int DEFAULT NULL,
  `description` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table terp_profile_molecules
CREATE TABLE `terp_profile_molecules` (
  `terp_profile_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  KEY `fk_1` (`terp_profile_id`),
  KEY `fk_2` (`molecule_id`),
  CONSTRAINT `terp_profile_molecules_fk_1` FOREIGN KEY (`terp_profile_id`) REFERENCES `terp_profiles` (`id`),
  CONSTRAINT `terp_profile_molecules_fk_2` FOREIGN KEY (`molecule_id`) REFERENCES `molecules` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table terp_profile_plants
CREATE TABLE `terp_profile_plants` (
  `terp_profile_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `notes` text DEFAULT NULL,
  KEY `fk_1` (`terp_profile_id`),
  KEY `fk_2` (`plant_id`),
  CONSTRAINT `terp_profile_plants_fk_1` FOREIGN KEY (`terp_profile_id`) REFERENCES `terp_profiles` (`id`),
  CONSTRAINT `terp_profile_plants_fk_2` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table terp_profiles
CREATE TABLE `terp_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `collection` varchar(100) DEFAULT 'San Andrés · Leaf Economies',
  `type` varchar(100) DEFAULT 'Formule analytique',
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition','vent_bois_disparition') NOT NULL,
  `secondary_axis` enum('vent','bois','disparition','none') DEFAULT 'none',
  `function` text DEFAULT NULL,
  `usage` enum('parfum','encens','espace','parfum_encens','parfum_espace','encens_espace','tous') DEFAULT 'parfum',
  `level` varchar(50) DEFAULT 'Recherche',
  `plant_sources` text DEFAULT NULL,
  `key_molecules` text DEFAULT NULL,
  `concentrate` json DEFAULT NULL,
  `olfactive_reading` text DEFAULT NULL,
  `temporality` enum('rapide','moyenne','longue','tres_courte','variable') DEFAULT 'moyenne',
  `temporality_description` text DEFAULT NULL,
  `recommended_usage` text DEFAULT NULL,
  `critical_notes` text DEFAULT NULL,
  `connections` json DEFAULT NULL,
  `intensity` enum('faible','moyenne','structurelle') DEFAULT 'moyenne',
  `readability` enum('abstrait','lisible','structure') DEFAULT 'lisible',
  `non_identifiable` int DEFAULT '0',
  `radar_vent` int DEFAULT '50',
  `radar_bois` int DEFAULT '50',
  `radar_disparition` int DEFAULT '50',
  `radar_structure` int DEFAULT '50',
  `radar_diffusion` int DEFAULT '50',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table terpene_comparison_profiles
CREATE TABLE `terpene_comparison_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `source_type` enum('tabac','cannabis','parfum') NOT NULL,
  `source_id` int DEFAULT NULL,
  `source_name` varchar(255) DEFAULT NULL,
  `myrcene` int DEFAULT '0',
  `limonene` int DEFAULT '0',
  `pinene` int DEFAULT '0',
  `linalool` int DEFAULT '0',
  `caryophyllene` int DEFAULT '0',
  `humulene` int DEFAULT '0',
  `terpinolene` int DEFAULT '0',
  `ocimene` int DEFAULT '0',
  `bisabolol` int DEFAULT '0',
  `geraniol` int DEFAULT '0',
  `additional_terpenes` json DEFAULT NULL,
  `dominant_note` varchar(100) DEFAULT NULL,
  `olfactive_description` text DEFAULT NULL,
  `aromatic_bridges` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `terpene_comparison_source_idx` (`source_type`),
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table terpene_synergies
CREATE TABLE `terpene_synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terpene1_id` int NOT NULL,
  `terpene2_id` int NOT NULL,
  `compatibility_score` int NOT NULL DEFAULT '50' COMMENT '0-100: 0-30=rouge, 31-70=jaune, 71-100=vert',
  `synergy_notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_pair` (`terpene1_id`,`terpene2_id`),
  KEY `fk_2` (`terpene2_id`),
  CONSTRAINT `terpene_synergies_fk_1` FOREIGN KEY (`terpene1_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE,
  CONSTRAINT `terpene_synergies_fk_2` FOREIGN KEY (`terpene2_id`) REFERENCES `molecules` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table terroir_contributions
CREATE TABLE `terroir_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) DEFAULT NULL,
  `contribution_type` enum('image','plant_link','note','production_data','history') NOT NULL,
  `status` enum('pending','approved','rejected') DEFAULT 'pending',
  `image_url` text DEFAULT NULL,
  `image_caption` varchar(500) DEFAULT NULL,
  `plant_name` varchar(255) DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `plant_notes` text DEFAULT NULL,
  `production_year` int DEFAULT NULL,
  `production_quantity` varchar(100) DEFAULT NULL,
  `production_quality` varchar(200) DEFAULT NULL,
  `history_period` varchar(200) DEFAULT NULL,
  `history_content` text DEFAULT NULL,
  `note_content` text DEFAULT NULL,
  `note_category` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `bibliography_refs` text DEFAULT NULL,
  `admin_notes` text DEFAULT NULL,
  `reviewed_by` varchar(255) DEFAULT NULL,
  `reviewed_at` timestamp NULL DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_terroir_id` (`terroir_id`),
  KEY `idx_status` (`status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table terroir_specialties
CREATE TABLE `terroir_specialties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` int NOT NULL,
  `plant_id` int DEFAULT NULL,
  `raw_material_id` int DEFAULT NULL,
  `is_signature` int DEFAULT '0',
  `importance` enum('majeure','significative','mineure','emergente') DEFAULT NULL,
  `annual_production` varchar(100) DEFAULT NULL,
  `production_trend` enum('croissante','stable','decroissante','variable') DEFAULT NULL,
  `quality_reputation` enum('exceptionnelle','excellente','bonne','standard') DEFAULT NULL,
  `unique_characteristics` text DEFAULT NULL,
  `historical_context` text DEFAULT NULL,
  `tradition_since` varchar(50) DEFAULT NULL,
  `economic_importance` text DEFAULT NULL,
  `main_buyers` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_1` (`terroir_id`),
  KEY `fk_2` (`plant_id`),
  KEY `fk_3` (`raw_material_id`),
  CONSTRAINT `terroir_specialties_fk_1` FOREIGN KEY (`terroir_id`) REFERENCES `terroirs` (`id`),
  CONSTRAINT `terroir_specialties_fk_2` FOREIGN KEY (`plant_id`) REFERENCES `plants` (`id`),
  CONSTRAINT `terroir_specialties_fk_3` FOREIGN KEY (`raw_material_id`) REFERENCES `raw_materials` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table terroirs
CREATE TABLE `terroirs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) DEFAULT NULL,
  `sub_region` varchar(255) DEFAULT NULL,
  `latitude` decimal(10,7) DEFAULT NULL,
  `longitude` decimal(10,7) DEFAULT NULL,
  `altitude` varchar(50) DEFAULT NULL,
  `climate_type` enum('tropical','subtropical','mediterranean','oceanic','continental','arid','semi_arid','alpine','equatorial','other') DEFAULT NULL,
  `avg_temperature` varchar(50) DEFAULT NULL,
  `annual_rainfall` varchar(50) DEFAULT NULL,
  `humidity` varchar(50) DEFAULT NULL,
  `soil_type` enum('clay','sandy','loamy','chalky','volcanic','alluvial','peaty','rocky','mixed','other') DEFAULT NULL,
  `soil_ph` varchar(20) DEFAULT NULL,
  `soil_characteristics` text DEFAULT NULL,
  `main_crops` json DEFAULT NULL,
  `production_history` text DEFAULT NULL,
  `annual_production` varchar(100) DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `quality_rating` enum('exceptional','excellent','good','standard','variable','unknown') DEFAULT 'unknown',
  `reputation` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `terroir_id` (`terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=390001;

-- table text_fragments
CREATE TABLE `text_fragments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fragment_id` varchar(50) NOT NULL,
  `manuscript_id` varchar(50) NOT NULL,
  `language` varchar(100) DEFAULT NULL,
  `original_text` text DEFAULT NULL,
  `translation_fr` text DEFAULT NULL,
  `translation_en` text DEFAULT NULL,
  `entities` json DEFAULT NULL,
  `evidence_level` enum('confirmed','probable','hypothetical') DEFAULT 'hypothetical',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `tf_manuscript_idx` (`manuscript_id`),
  UNIQUE KEY `fragment_id` (`fragment_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table thematic_axes
CREATE TABLE `thematic_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `meta_axis` enum('meta_a','meta_b','meta_c','other') NOT NULL,
  `description` text DEFAULT NULL,
  `output_types` text DEFAULT NULL,
  `color` varchar(20) DEFAULT '#6366f1',
  `icon` varchar(50) DEFAULT NULL,
  `display_order` int DEFAULT '0',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `thematic_axis_code_idx` (`axis_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table tissue_culture_lines
CREATE TABLE `tissue_culture_lines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `line_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `method` enum('meristem','callus','somatic_embryo','protoplast','other') DEFAULT 'meristem',
  `status` enum('active','dormant','cryopreserved','lost','distributed') DEFAULT 'active',
  `storage` enum('in_vitro','-20C','-80C','LN2','field') DEFAULT 'in_vitro',
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `tcl_plant_idx` (`plant_latin_name`),
  KEY `tcl_status_idx` (`status`),
  UNIQUE KEY `line_id` (`line_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table tobacco_additives
CREATE TABLE `tobacco_additives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `scientific_name` varchar(255) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `type` varchar(100) DEFAULT NULL,
  `origin` text DEFAULT NULL,
  `form` varchar(255) DEFAULT NULL,
  `usage_type` varchar(255) DEFAULT NULL,
  `concentration` varchar(100) DEFAULT NULL,
  `main_function` text DEFAULT NULL,
  `aromatic_profile` json DEFAULT NULL,
  `tobacco_influence` json DEFAULT NULL,
  `key_molecules` json DEFAULT NULL,
  `perfumery_applications` json DEFAULT NULL,
  `regulatory_status` varchar(255) DEFAULT NULL,
  `toxicity` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_blends
CREATE TABLE `tobacco_blends` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` varchar(100) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `origin_country` varchar(100) DEFAULT NULL,
  `producer` varchar(255) DEFAULT NULL,
  `year_created` varchar(50) DEFAULT NULL,
  `status` varchar(100) DEFAULT NULL,
  `composition` json DEFAULT NULL,
  `aromatic_profile` json DEFAULT NULL,
  `history` text DEFAULT NULL,
  `reputation` text DEFAULT NULL,
  `perfumery_potential` varchar(100) DEFAULT NULL,
  `storytelling` text DEFAULT NULL,
  `availability` varchar(100) DEFAULT NULL,
  `originality_score` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_cannabis_accord_recettes
CREATE TABLE `tobacco_cannabis_accord_recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accord_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `relation_type` varchar(50) DEFAULT 'inspired_by',
  `relevance_score` decimal(3,2) DEFAULT '0.80',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_accord_recette` (`accord_id`,`recette_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_cannabis_accords
CREATE TABLE `tobacco_cannabis_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('tobacco_only','cannabis_only','tobacco_cannabis_blend','tobacco_cannabis_layered','tobacco_cannabis_sequential') NOT NULL,
  `region` varchar(255) DEFAULT NULL,
  `cultural_context` varchar(100) DEFAULT NULL,
  `description` text DEFAULT NULL,
  `components` json DEFAULT NULL,
  `preparation_protocol` text DEFAULT NULL,
  `consumption_method` varchar(100) DEFAULT NULL,
  `aroma_profile` text DEFAULT NULL,
  `effect_profile` text DEFAULT NULL,
  `historical_documentation` text DEFAULT NULL,
  `modern_practices` text DEFAULT NULL,
  `chemical_interactions` text DEFAULT NULL,
  `therapeutic_claims` text DEFAULT NULL,
  `legal_status` varchar(100) DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_cigarettes
CREATE TABLE `tobacco_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `brand_name` varchar(200) NOT NULL,
  `alternate_names` varchar(255) DEFAULT NULL,
  `origin_country` varchar(100) DEFAULT NULL,
  `origin_city` varchar(100) DEFAULT NULL,
  `manufacturer` varchar(200) DEFAULT NULL,
  `creation_year` int DEFAULT NULL,
  `discontinuation_year` int DEFAULT NULL,
  `status` enum('active','discontinued','rare','unknown') DEFAULT 'unknown',
  `format` varchar(100) DEFAULT NULL,
  `has_filter` tinyint(1) DEFAULT '1',
  `tobacco_blend` text DEFAULT NULL,
  `aromatic_intensity` int DEFAULT NULL,
  `aromatic_character` text DEFAULT NULL,
  `dominant_notes` text DEFAULT NULL,
  `secondary_notes` text DEFAULT NULL,
  `perfumery_potential_score` decimal(3,1) DEFAULT NULL,
  `perfumery_applications` text DEFAULT NULL,
  `perfumery_approach` text DEFAULT NULL,
  `historical_price` varchar(100) DEFAULT NULL,
  `historical_notes` text DEFAULT NULL,
  `cultural_significance` text DEFAULT NULL,
  `region_category` enum('soviet','oriental','chinese','european','american','other') DEFAULT 'other',
  `source_references` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_compounds
CREATE TABLE `tobacco_compounds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compound_name` varchar(200) NOT NULL,
  `cas_number` varchar(50) DEFAULT NULL,
  `chemical_class` varchar(100) DEFAULT NULL,
  `category` varchar(100) DEFAULT NULL,
  `landrace_source` varchar(100) DEFAULT NULL,
  `concentration_ppm` decimal(10,4) DEFAULT NULL,
  `concentration_percent` decimal(10,6) DEFAULT NULL,
  `is_new_tobacco_isolate` tinyint(1) DEFAULT '0',
  `aromatic_notes` text DEFAULT NULL,
  `perfumery_relevance` text DEFAULT NULL,
  `biosynthetic_pathway` varchar(100) DEFAULT NULL,
  `related_molecule_id` int DEFAULT NULL,
  `source_reference` varchar(255) DEFAULT NULL,
  `data_certainty` enum('confirmed','hypothetical','estimated') DEFAULT 'hypothetical',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_extinct_varieties
CREATE TABLE `tobacco_extinct_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `alternative_names` json DEFAULT NULL,
  `status` varchar(100) DEFAULT NULL,
  `extinction_year` varchar(50) DEFAULT NULL,
  `origin_country` varchar(100) DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `history` json DEFAULT NULL,
  `genomics` json DEFAULT NULL,
  `botanical_characteristics` json DEFAULT NULL,
  `aromatic_profile` json DEFAULT NULL,
  `molecular_composition` json DEFAULT NULL,
  `perfumery_potential` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_formula_installations
CREATE TABLE `tobacco_formula_installations` (
  `tobaccoFormulaId` int NOT NULL,
  `installationId` int NOT NULL,
  PRIMARY KEY (`tobaccoFormulaId`,`installationId`) /*T![clustered_index] CLUSTERED */,
  KEY `fk_2` (`installationId`),
  CONSTRAINT `tobacco_formula_installations_fk_1` FOREIGN KEY (`tobaccoFormulaId`) REFERENCES `tobacco_formulas` (`id`) ON DELETE CASCADE,
  CONSTRAINT `tobacco_formula_installations_fk_2` FOREIGN KEY (`installationId`) REFERENCES `installations` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table tobacco_formulas
CREATE TABLE `tobacco_formulas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `olfactiveFamily` varchar(255) DEFAULT NULL,
  `inspiration` text DEFAULT NULL,
  `composition` text DEFAULT NULL,
  `procedure` text DEFAULT NULL,
  `cureConditions` text DEFAULT NULL,
  `observations` text DEFAULT NULL,
  `suggestedUse` text DEFAULT NULL,
  `effect` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_hybrids
CREATE TABLE `tobacco_hybrids` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` varchar(100) DEFAULT NULL,
  `parent_1` varchar(255) DEFAULT NULL,
  `parent_2` varchar(255) DEFAULT NULL,
  `development_year` varchar(50) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `selection_objective` text DEFAULT NULL,
  `agronomic_characteristics` json DEFAULT NULL,
  `aromatic_profile` json DEFAULT NULL,
  `perfumery_potential` varchar(100) DEFAULT NULL,
  `availability` varchar(100) DEFAULT NULL,
  `originality_score` int DEFAULT NULL,
  `storytelling` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tobacco_landraces
CREATE TABLE `tobacco_landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `alternate_names` varchar(255) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `region` varchar(100) DEFAULT NULL,
  `terroir_description` text DEFAULT NULL,
  `species` varchar(100) DEFAULT 'Nicotiana tabacum',
  `genetic_origin` text DEFAULT NULL,
  `creation_period` varchar(100) DEFAULT NULL,
  `status` enum('active','rare','endangered','extinct','unknown') DEFAULT 'unknown',
  `rarity_score` int DEFAULT NULL,
  `aromatic_profile` text DEFAULT NULL,
  `aromatic_intensity` int DEFAULT NULL,
  `dominant_notes` text DEFAULT NULL,
  `secondary_notes` text DEFAULT NULL,
  `indoles_ppm` decimal(10,2) DEFAULT NULL,
  `terpenes_floraux_ppm` decimal(10,2) DEFAULT NULL,
  `lactones_ppm` decimal(10,2) DEFAULT NULL,
  `molecular_profile_type` enum('cuir-animal','floral-mielle','cremeux-gourmand','mixte','unknown') DEFAULT 'unknown',
  `data_certainty` enum('confirmed','hypothetical','estimated') DEFAULT 'hypothetical',
  `perfumery_potential_score` decimal(3,1) DEFAULT NULL,
  `perfumery_applications` text DEFAULT NULL,
  `cultivation_notes` text DEFAULT NULL,
  `curing_method` varchar(100) DEFAULT NULL,
  `historical_notes` text DEFAULT NULL,
  `source_references` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table tobacco_varieties
CREATE TABLE `tobacco_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `variety_type` varchar(100) DEFAULT NULL,
  `origin` varchar(255) DEFAULT NULL,
  `supplier` varchar(255) DEFAULT NULL,
  `technical_notes` text DEFAULT NULL,
  `olfactive_profile` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table tps_gene_molecules
CREATE TABLE `tps_gene_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tps_gene_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `relationship_type` enum('primary_product','secondary_product','intermediate','derivative') NOT NULL DEFAULT 'primary_product',
  `yield_percentage` decimal(5,2) DEFAULT NULL,
  `confidence` enum('high','medium','low') DEFAULT 'medium',
  `evidence_type` enum('experimental','computational','literature','inferred') DEFAULT 'literature',
  `source_reference` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `confidence_level` varchar(50) DEFAULT 'inferred',
  `evidence_source` text DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_tps_gene_molecule` (`tps_gene_id`,`molecule_id`),
  KEY `tps_gene_molecules_gene_idx` (`tps_gene_id`),
  KEY `tps_gene_molecules_molecule_idx` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=60001;

-- table tps_genes
CREATE TABLE `tps_genes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `subfamily` varchar(50) DEFAULT NULL,
  `product_class` enum('hemiterpene','monoterpene','sesquiterpene','diterpene') NOT NULL,
  `main_product` varchar(255) DEFAULT NULL,
  `olfactory_notes` text DEFAULT NULL,
  `pathway` enum('MEP','MVA','both') DEFAULT 'both',
  `regulation_factors` text DEFAULT NULL,
  `expression_conditions` text DEFAULT NULL,
  `source_reference` varchar(500) DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table tps_molecule_links
CREATE TABLE `tps_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tps_gene_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('direct_product','precursor','derivative','related') DEFAULT 'direct_product',
  `confidence` enum('confirmed','probable','hypothetical') DEFAULT 'probable',
  `notes` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_link` (`tps_gene_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table trade_routes
CREATE TABLE `trade_routes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `route_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `time_start` int DEFAULT NULL,
  `time_end` int DEFAULT NULL,
  `nodes` json DEFAULT NULL,
  `materials` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `sources` json DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `route_id` (`route_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=90001;

-- table traditions_olfactives
CREATE TABLE `traditions_olfactives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `region` varchar(255) DEFAULT NULL,
  `symbolicMaterials` text DEFAULT NULL,
  `signatureAccordId` int DEFAULT NULL,
  `longDescription` text DEFAULT NULL,
  `temporality` enum('archaic','antique','medieval','abyssal','futuristic') DEFAULT NULL,
  `bibliographicReferences` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `wikidata_enriched_at` timestamp NULL DEFAULT NULL,
  `europeana_entity_id` varchar(100) DEFAULT NULL,
  `getty_aat_id` varchar(50) DEFAULT NULL,
  `getty_aat_label` varchar(200) DEFAULT NULL,
  `getty_enriched_at` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `civilisations_signatureAccordId_accords_id_fk` (`signatureAccordId`),
  CONSTRAINT `civilisations_signatureAccordId_accords_id_fk` FOREIGN KEY (`signatureAccordId`) REFERENCES `accords` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=120001;

-- table transformation_recipe_impacts
CREATE TABLE `transformation_recipe_impacts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `transformation_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `impact_type` enum('major','moderate','minor','trace') NOT NULL DEFAULT 'moderate',
  `impact_description` text DEFAULT NULL,
  `olfactory_contribution` text DEFAULT NULL,
  `percentage_contribution` decimal(5,2) DEFAULT NULL,
  `temperature_range` varchar(100) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source_reference` text DEFAULT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_transformation_recipe` (`transformation_id`,`recette_id`),
  KEY `fk_2` (`recette_id`),
  CONSTRAINT `transformation_recipe_impacts_fk_1` FOREIGN KEY (`transformation_id`) REFERENCES `molecular_transformations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `transformation_recipe_impacts_fk_2` FOREIGN KEY (`recette_id`) REFERENCES `recettes` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table user_favorites
CREATE TABLE `user_favorites` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_user_molecule` (`user_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=5400001;

-- table user_notes
CREATE TABLE `user_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entity_type` varchar(50) COLLATE utf8mb4_unicode_ci NOT NULL COMMENT 'molecule, recette, accord, civilisation',
  `entity_id` int NOT NULL,
  `content` text COLLATE utf8mb4_unicode_ci NOT NULL,
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `idx_entity` (`entity_type`,`entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci AUTO_INCREMENT=30001;

-- table users
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) NOT NULL,
  `name` text DEFAULT NULL,
  `email` varchar(320) DEFAULT NULL,
  `loginMethod` varchar(64) DEFAULT NULL,
  `role` enum('user','admin') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `users_openId_unique` (`openId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=52950001;

-- table v3_reference_tag_links
CREATE TABLE `v3_reference_tag_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `tag_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_v3_ref_tag` (`reference_id`,`tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table v3_references
CREATE TABLE `v3_references` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_key` varchar(100) NOT NULL,
  `entry_type` enum('article','book','chapter','thesis','conference_paper','report','website','web_entry','news','preprint','dataset','software','misc') NOT NULL DEFAULT 'article',
  `title` varchar(500) NOT NULL,
  `authors` text DEFAULT NULL,
  `year` int DEFAULT NULL,
  `container_title` varchar(255) DEFAULT NULL,
  `publisher` varchar(255) DEFAULT NULL,
  `doi` varchar(100) DEFAULT NULL,
  `isbn` varchar(20) DEFAULT NULL,
  `url` varchar(500) DEFAULT NULL,
  `axis_primary_id` int DEFAULT NULL,
  `axis_primary_code` varchar(100) DEFAULT NULL,
  `axes_secondary` json DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `user_notes` text DEFAULT NULL,
  `tags` json DEFAULT NULL,
  `read_status` enum('unread','reading','read','to_review') DEFAULT 'unread',
  `relevance_score` int DEFAULT '50',
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `pack_version` varchar(10) DEFAULT 'v3',
  `wikidata_qid` varchar(20) DEFAULT NULL,
  `rdf_type` varchar(255) DEFAULT NULL,
  `deprecated_at` timestamp NULL DEFAULT NULL COMMENT 'Date de dépréciation — données migrées vers bibliography_entries',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `v3_ref_entry_key_idx` (`entry_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=360001;

-- table varieties
CREATE TABLE `varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `region_id` int DEFAULT NULL,
  `type` enum('cultivar','landrace','hybrid','wild','heirloom','experimental') DEFAULT 'cultivar',
  `genetic_lineage` text DEFAULT NULL,
  `chemotype` varchar(100) DEFAULT NULL,
  `dominant_compounds` text DEFAULT NULL,
  `thc_content` decimal(5,2) DEFAULT NULL,
  `cbd_content` decimal(5,2) DEFAULT NULL,
  `terpene_profile` json DEFAULT NULL,
  `aromatic_profile` text DEFAULT NULL,
  `conservation_status` enum('common','rare','endangered','extinct','unknown') DEFAULT 'unknown',
  `historical_notes` text DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_variety_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table variety_genealogy
CREATE TABLE `variety_genealogy` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` int NOT NULL,
  `parent_variety_id` int NOT NULL,
  `relationship_type` enum('parent','hybrid','clone','mutation') NOT NULL DEFAULT 'parent',
  `cross_date` int DEFAULT NULL,
  `breeder` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `variety_genealogy_variety_idx` (`variety_id`),
  KEY `variety_genealogy_parent_idx` (`parent_variety_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=180001;

-- table variety_historical_records
CREATE TABLE `variety_historical_records` (
  `id` int NOT NULL AUTO_INCREMENT,
  `record_id` varchar(30) NOT NULL,
  `variety_id` int NOT NULL,
  `record_type` enum('botanical_description','trade_record','agricultural_manual','pharmacopoeia','herbarium_specimen','artistic_depiction','travel_account','scientific_paper','patent','oral_tradition','other') NOT NULL,
  `date_created` varchar(100) DEFAULT NULL,
  `year_estimate` int DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `country` varchar(100) DEFAULT NULL,
  `region` varchar(255) DEFAULT NULL,
  `title` varchar(500) NOT NULL,
  `author` varchar(255) DEFAULT NULL,
  `content` text DEFAULT NULL,
  `original_language` varchar(50) DEFAULT NULL,
  `historical_name` varchar(255) DEFAULT NULL,
  `synonyms` json DEFAULT NULL,
  `description_excerpt` text DEFAULT NULL,
  `mentioned_characteristics` json DEFAULT NULL,
  `authenticity_level` enum('original','copy','transcription','reconstruction') NOT NULL DEFAULT 'transcription',
  `reliability_score` int DEFAULT NULL,
  `source_url` varchar(500) DEFAULT NULL,
  `archive_location` varchar(255) DEFAULT NULL,
  `catalog_number` varchar(100) DEFAULT NULL,
  `image_url` varchar(500) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `vhr_variety_idx` (`variety_id`),
  KEY `vhr_type_idx` (`record_type`),
  KEY `vhr_year_idx` (`year_estimate`),
  UNIQUE KEY `record_id` (`record_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table variety_images
CREATE TABLE `variety_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `genus` varchar(100) NOT NULL,
  `species` varchar(100) NOT NULL,
  `cultivar` varchar(100) DEFAULT NULL,
  `imageType` enum('leaf','flower','fruit','whole_plant','other') NOT NULL DEFAULT 'other',
  `file_key` varchar(500) NOT NULL,
  `file_url` varchar(1000) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `file_size` int DEFAULT NULL,
  `description` text DEFAULT NULL,
  `source` varchar(255) DEFAULT NULL,
  `source_url` varchar(1000) DEFAULT NULL,
  `attribution` varchar(255) DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `terroir_id` int DEFAULT NULL,
  `terroir_name` varchar(255) DEFAULT NULL,
  `quality` enum('low','medium','high','excellent') DEFAULT 'medium',
  `is_verified` tinyint(1) NOT NULL DEFAULT '0',
  `uploaded_by` varchar(255) DEFAULT NULL,
  `verified_by` varchar(255) DEFAULT NULL,
  `verified_at` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sort_order` int DEFAULT '0',
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `variety_images_sort_idx` (`genus`,`species`,`sort_order`),
  KEY `variety_images_plant_id_idx` (`plant_id`),
  KEY `variety_images_terroir_id_idx` (`terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=210001;

-- table variety_molecular_profiles
CREATE TABLE `variety_molecular_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(30) NOT NULL,
  `variety_id` int NOT NULL,
  `historical_period` enum('prehistoric','ancient','medieval','renaissance','enlightenment','industrial','modern','contemporary') NOT NULL,
  `year_estimate` int DEFAULT NULL,
  `year_range_start` int DEFAULT NULL,
  `year_range_end` int DEFAULT NULL,
  `source_type` enum('archaeological','historical_text','herbarium','genetic_analysis','reconstruction','contemporary_sample') NOT NULL,
  `source_description` text DEFAULT NULL,
  `source_references` json DEFAULT NULL,
  `molecular_composition` json DEFAULT NULL,
  `terpene_profile` json DEFAULT NULL,
  `olfactive_description` text DEFAULT NULL,
  `olfactive_notes` json DEFAULT NULL,
  `confidence_level` enum('confirmed','probable','hypothetical','speculative') NOT NULL DEFAULT 'probable',
  `modern_comparison_notes` text DEFAULT NULL,
  `divergence_score` int DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `vmp_variety_idx` (`variety_id`),
  KEY `vmp_period_idx` (`historical_period`),
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table variety_molecules
CREATE TABLE `variety_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage_min` decimal(5,2) DEFAULT NULL,
  `percentage_max` decimal(5,2) DEFAULT NULL,
  `average_percentage` decimal(5,2) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `source` varchar(255) DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `unique_variety_molecule` (`variety_id`,`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table verified_suppliers
CREATE TABLE `verified_suppliers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `company_type` enum('producer','cooperative','distributor','laboratory','biotechnology','artisan','other') NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) DEFAULT NULL,
  `address` text DEFAULT NULL,
  `website` varchar(500) DEFAULT NULL,
  `email` varchar(255) DEFAULT NULL,
  `phone` varchar(50) DEFAULT NULL,
  `contact_person` varchar(255) DEFAULT NULL,
  `certifications` json DEFAULT NULL,
  `specialties` json DEFAULT NULL,
  `sustainable_practices` text DEFAULT NULL,
  `sustainability_rating` int DEFAULT NULL,
  `quality_rating` int DEFAULT NULL,
  `reliability_rating` int DEFAULT NULL,
  `minimum_order_quantity` varchar(100) DEFAULT NULL,
  `lead_time` varchar(100) DEFAULT NULL,
  `payment_terms` varchar(255) DEFAULT NULL,
  `ships_to` json DEFAULT NULL,
  `verified` tinyint(1) DEFAULT '0',
  `verified_by` varchar(255) DEFAULT NULL,
  `verified_at` timestamp NULL DEFAULT NULL,
  `last_contact_date` timestamp NULL DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `supplier_references` json DEFAULT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  KEY `verified_suppliers_country_idx` (`country`),
  KEY `verified_suppliers_type_idx` (`company_type`),
  KEY `verified_suppliers_verified_idx` (`verified`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table volcanique
CREATE TABLE `volcanique` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variation` varchar(255) NOT NULL,
  `type` enum('basalte_chaud','basalte_froid','vapeur','soufre','poussiere_tectonique','magma_blanc','pierre_poreuse') NOT NULL,
  `description` text DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- table volcanique_experimental_accords
CREATE TABLE `volcanique_experimental_accords` (
  `volcaniqueId` int NOT NULL,
  `experimentalAccordId` int NOT NULL,
  KEY `fk_1` (`volcaniqueId`),
  KEY `fk_2` (`experimentalAccordId`),
  CONSTRAINT `volcanique_experimental_accords_fk_1` FOREIGN KEY (`volcaniqueId`) REFERENCES `volcanique` (`id`),
  CONSTRAINT `volcanique_experimental_accords_fk_2` FOREIGN KEY (`experimentalAccordId`) REFERENCES `experimental_accords` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table volcanique_molecules
CREATE TABLE `volcanique_molecules` (
  `volcaniqueId` int NOT NULL,
  `moleculeId` int NOT NULL,
  KEY `volcanique_molecules_volcaniqueId_volcanique_id_fk` (`volcaniqueId`),
  KEY `volcanique_molecules_moleculeId_molecules_id_fk` (`moleculeId`),
  CONSTRAINT `volcanique_molecules_volcaniqueId_volcanique_id_fk` FOREIGN KEY (`volcaniqueId`) REFERENCES `volcanique` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `volcanique_molecules_moleculeId_molecules_id_fk` FOREIGN KEY (`moleculeId`) REFERENCES `molecules` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table volcanique_recettes
CREATE TABLE `volcanique_recettes` (
  `volcaniqueId` int NOT NULL,
  `recetteId` int NOT NULL,
  KEY `volcanique_recettes_volcaniqueId_volcanique_id_fk` (`volcaniqueId`),
  KEY `volcanique_recettes_recetteId_recettes_id_fk` (`recetteId`),
  CONSTRAINT `volcanique_recettes_volcaniqueId_volcanique_id_fk` FOREIGN KEY (`volcaniqueId`) REFERENCES `volcanique` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `volcanique_recettes_recetteId_recettes_id_fk` FOREIGN KEY (`recetteId`) REFERENCES `recettes` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table volcanique_tabacs
CREATE TABLE `volcanique_tabacs` (
  `volcaniqueId` int NOT NULL,
  `tabacId` int NOT NULL,
  KEY `volcanique_tabacs_volcaniqueId_volcanique_id_fk` (`volcaniqueId`),
  KEY `volcanique_tabacs_tabacId_tabacs_id_fk` (`tabacId`),
  CONSTRAINT `volcanique_tabacs_volcaniqueId_volcanique_id_fk` FOREIGN KEY (`volcaniqueId`) REFERENCES `volcanique` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION,
  CONSTRAINT `volcanique_tabacs_tabacId_tabacs_id_fk` FOREIGN KEY (`tabacId`) REFERENCES `tabacs` (`id`) ON DELETE NO ACTION ON UPDATE NO ACTION
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- table vr_scenes
CREATE TABLE `vr_scenes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `scene_id` varchar(50) NOT NULL,
  `title` varchar(255) NOT NULL,
  `era` varchar(100) DEFAULT NULL,
  `location` varchar(255) DEFAULT NULL,
  `assets` json DEFAULT NULL,
  `scent_cues` json DEFAULT NULL,
  `hardware` varchar(255) DEFAULT NULL,
  `notes` text DEFAULT NULL,
  `axis_id` varchar(50) DEFAULT 'AX5_IMMERSIVE_DEMOCRAT',
  `created_at` timestamp DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`) /*T![clustered_index] CLUSTERED */,
  UNIQUE KEY `scene_id` (`scene_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin AUTO_INCREMENT=30001;

-- vue molecule_links_unified
DROP TABLE IF EXISTS `molecule_links_unified`;
DROP VIEW IF EXISTS `molecule_links_unified`;
SET @PREV_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT;
SET @PREV_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS;
SET @PREV_COLLATION_CONNECTION=@@COLLATION_CONNECTION;
SET character_set_client = utf8mb4;
SET character_set_results = utf8mb4;
SET collation_connection = utf8mb4_0900_ai_ci;
CREATE ALGORITHM=UNDEFINED DEFINER=CURRENT_USER SQL SECURITY DEFINER VIEW `molecule_links_unified` (`id`, `molecule_id`, `link_type`, `target_id`, `target_name`, `metadata`, `created_at`) AS SELECT NULL AS `id`,`ma`.`moleculeId` AS `molecule_id`,_UTF8MB4'accord' AS `link_type`,`ma`.`accordId` AS `target_id`,`a`.`name` AS `target_name`,NULL AS `metadata`,NULL AS `created_at` FROM `molecule_accords` AS `ma` JOIN `accords` AS `a` ON `a`.`id`=`ma`.`accordId` UNION ALL SELECT NULL AS `id`,`mf`.`moleculeId` AS `molecule_id`,_UTF8MB4'family' AS `link_type`,`mf`.`familyId` AS `target_id`,`f`.`name` AS `target_name`,NULL AS `metadata`,NULL AS `created_at` FROM `molecule_families` AS `mf` JOIN `families` AS `f` ON `f`.`id`=`mf`.`familyId` UNION ALL SELECT NULL AS `id`,`mcf`.`moleculeId` AS `molecule_id`,_UTF8MB4'chemical_family' AS `link_type`,`mcf`.`chemicalFamilyId` AS `target_id`,`cf`.`name` AS `target_name`,NULL AS `metadata`,NULL AS `created_at` FROM `molecule_chemical_families` AS `mcf` JOIN `chemical_families` AS `cf` ON `cf`.`id`=`mcf`.`chemicalFamilyId` UNION ALL SELECT `mo`.`id` AS `id`,`mo`.`molecule_id` AS `molecule_id`,_UTF8MB4'origin' AS `link_type`,`mo`.`origin_id` AS `target_id`,`go`.`name` AS `target_name`,JSON_OBJECT(_UTF8MB4'isPrimary', `mo`.`is_primary_origin`, _UTF8MB4'qualityRating', `mo`.`quality_rating`, _UTF8MB4'productionVolume', `mo`.`production_volume`, _UTF8MB4'priceRange', `mo`.`price_range`) AS `metadata`,`mo`.`created_at` AS `created_at` FROM `molecule_origins` AS `mo` JOIN `geographic_origins` AS `go` ON `go`.`id`=`mo`.`origin_id` UNION ALL SELECT `mps`.`id` AS `id`,`mps`.`molecule_id` AS `molecule_id`,_UTF8MB4'plant_source' AS `link_type`,`mps`.`plant_id` AS `target_id`,`p`.`name` AS `target_name`,JSON_OBJECT(_UTF8MB4'plantPart', `mps`.`plant_part`, _UTF8MB4'percentageInPlant', `mps`.`percentage_in_plant`, _UTF8MB4'percentageInOil', `mps`.`percentage_in_oil`, _UTF8MB4'variability', `mps`.`variability`) AS `metadata`,`mps`.`created_at` AS `created_at` FROM `molecule_plant_sources` AS `mps` JOIN `plants` AS `p` ON `p`.`id`=`mps`.`plant_id`;
SET character_set_client = @PREV_CHARACTER_SET_CLIENT;
SET character_set_results = @PREV_CHARACTER_SET_RESULTS;
SET collation_connection = @PREV_COLLATION_CONNECTION;

-- vue molecule_notes_view
DROP TABLE IF EXISTS `molecule_notes_view`;
DROP VIEW IF EXISTS `molecule_notes_view`;
SET @PREV_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT;
SET @PREV_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS;
SET @PREV_COLLATION_CONNECTION=@@COLLATION_CONNECTION;
SET character_set_client = utf8mb4;
SET character_set_results = utf8mb4;
SET collation_connection = utf8mb4_0900_ai_ci;
CREATE ALGORITHM=UNDEFINED DEFINER=CURRENT_USER SQL SECURITY DEFINER VIEW `molecule_notes_view` (`id`, `user_id`, `user_name`, `molecule_id`, `molecule_name`, `note`, `tags`, `created_at`, `updated_at`) AS SELECT `mn`.`id` AS `id`,`mn`.`user_id` AS `user_id`,`u`.`name` AS `user_name`,`mn`.`molecule_id` AS `molecule_id`,`m`.`name` AS `molecule_name`,`mn`.`note` AS `note`,`mn`.`tags` AS `tags`,`mn`.`created_at` AS `created_at`,`mn`.`updated_at` AS `updated_at` FROM (`molecule_notes` AS `mn` JOIN `users` AS `u` ON `u`.`id`=`mn`.`user_id`) JOIN `molecules` AS `m` ON `m`.`id`=`mn`.`molecule_id`;
SET character_set_client = @PREV_CHARACTER_SET_CLIENT;
SET character_set_results = @PREV_CHARACTER_SET_RESULTS;
SET collation_connection = @PREV_COLLATION_CONNECTION;

-- vue molecule_synergies_view
DROP TABLE IF EXISTS `molecule_synergies_view`;
DROP VIEW IF EXISTS `molecule_synergies_view`;
SET @PREV_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT;
SET @PREV_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS;
SET @PREV_COLLATION_CONNECTION=@@COLLATION_CONNECTION;
SET character_set_client = utf8mb4;
SET character_set_results = utf8mb4;
SET collation_connection = utf8mb4_0900_ai_ci;
CREATE ALGORITHM=UNDEFINED DEFINER=CURRENT_USER SQL SECURITY DEFINER VIEW `molecule_synergies_view` (`id`, `molecule1_id`, `molecule1_name`, `molecule2_id`, `molecule2_name`, `type`, `description`, `chemical_mechanism`, `applications`, `createdAt`) AS SELECT `ms`.`id` AS `id`,`ms`.`molecule1_id` AS `molecule1_id`,`m1`.`name` AS `molecule1_name`,`ms`.`molecule2_id` AS `molecule2_id`,`m2`.`name` AS `molecule2_name`,`ms`.`type` AS `type`,`ms`.`description` AS `description`,`ms`.`chemical_mechanism` AS `chemical_mechanism`,`ms`.`applications` AS `applications`,`ms`.`createdAt` AS `createdAt` FROM (`molecule_synergies` AS `ms` JOIN `molecules` AS `m1` ON `m1`.`id`=`ms`.`molecule1_id`) JOIN `molecules` AS `m2` ON `m2`.`id`=`ms`.`molecule2_id`;
SET character_set_client = @PREV_CHARACTER_SET_CLIENT;
SET character_set_results = @PREV_CHARACTER_SET_RESULTS;
SET collation_connection = @PREV_COLLATION_CONNECTION;

SET FOREIGN_KEY_CHECKS=1;
