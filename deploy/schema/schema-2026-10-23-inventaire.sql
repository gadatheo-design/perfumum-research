-- Schéma de la base de test PERFUMUM, reconstruit par tools/build-test-schema.mjs
-- à partir de l'inventaire information_schema du 23.10.2026 (base réelle, lecture seule).
-- Ne pas modifier à la main. Limites : voir l'en-tête du générateur.
SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS=0;

CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text NOT NULL,
  `created_at` bigint NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `absorbe_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `prototype_id` int NOT NULL,
  `animalite` int NOT NULL DEFAULT 0,
  `boise` int NOT NULL DEFAULT 0,
  `soufre` int NOT NULL DEFAULT 0,
  `oxyde` int NOT NULL DEFAULT 0,
  `resineux` int NOT NULL DEFAULT 0,
  `balsamique` int NOT NULL DEFAULT 0,
  `epice` int NOT NULL DEFAULT 0,
  `terreux` int NOT NULL DEFAULT 0,
  `notes` text NULL,
  `created_at` varchar(255) NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `accord_civilisations` (
  `accord_id` int NOT NULL,
  `civilisation_id` int NOT NULL,
  PRIMARY KEY (`accord_id`, `civilisation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `familyId` int NULL,
  `aromaticProfile` text NULL,
  `texture` enum('sec','humide','lactone','resine','pierre','air') NULL,
  `description` text NULL,
  `notes` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `olfactiveProfile` text NULL,
  `emotionalResonance` text NULL,
  `status` enum('draft','pending','validated','rejected') NULL DEFAULT 'validated',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `analytical_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NULL,
  `method_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `full_name` varchar(500) NULL,
  `category` varchar(50) NULL DEFAULT 'other',
  `performance_score` int NULL,
  `resolution_score` int NULL,
  `sensitivity_score` int NULL,
  `detection_limit` varchar(100) NULL,
  `detection_limit_unit` varchar(50) NULL,
  `capabilities` json NULL,
  `modality` varchar(255) NULL,
  `sample_types` text NULL,
  `output` text NULL,
  `strengths` text NULL,
  `limitations` text NULL,
  `best_suited_for` json NULL,
  `typical_markers` text NULL,
  `sop_outline` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `description` text NULL,
  `technical_details` text NULL,
  `publication_count` int NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `analytical_methods_method_id_unique` (`method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `analytics_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NULL,
  `event_type` enum('molecule_view','recipe_view','terpene_view','pdf_export','favorite_add','favorite_remove','search_query') NOT NULL,
  `entity_type` varchar(50) NULL,
  `entity_id` int NULL,
  `metadata` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `api_enrichments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `api_type` enum('gbif','powo','ncbi','wikidata','itis') NOT NULL,
  `identifier` varchar(255) NOT NULL,
  `source_url` varchar(500) NULL,
  `verified_at` timestamp NULL,
  `verified_by` varchar(255) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_plant_api` (`plant_id`, `api_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `aromatic_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accord_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category` enum('fumoir','hash','herbal','hybrid') NOT NULL,
  `top_notes` json NULL,
  `heart_notes` json NULL,
  `base_notes` json NULL,
  `formula` text NULL,
  `formula_json` json NULL,
  `terpene_profile` json NULL,
  `description` text NULL,
  `inspiration` text NULL,
  `target_effect` text NULL,
  `diffusion` enum('faible','moyenne','forte') NULL DEFAULT 'moyenne',
  `tenacity` enum('fugace','modérée','tenace') NULL DEFAULT 'modérée',
  `sillage` enum('intime','modéré','puissant') NULL DEFAULT 'modéré',
  `key_interactions` json NULL,
  `usage_recommendations` text NULL,
  `dilution_recommendation` varchar(100) NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `accord_id` (`accord_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `aromatic_rarities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `rarity_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `category` varchar(100) NULL,
  `geography` text NULL,
  `rarity_regime` varchar(100) NULL,
  `cultural_status` varchar(100) NULL,
  `source_type` varchar(100) NULL,
  `extractability` varchar(50) NULL,
  `key_molecules` text NULL,
  `absorbe_potential` text NULL,
  `notes` text NULL,
  `references` text NULL,
  `temporal_behavior` varchar(50) NULL,
  `industrial_products` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `aromatic_rarities_rarity_id_unique` (`rarity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `axis_connections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_axis_id` int NOT NULL,
  `target_axis_id` int NOT NULL,
  `strength` int NULL DEFAULT 1,
  `connection_type` enum('related','complementary','dependent','overlap') NULL DEFAULT 'related',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_axis_connection` (`source_axis_id`, `target_axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `axis_reference_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` int NOT NULL,
  `reference_id` int NOT NULL,
  `link_type` enum('primary_source','secondary_source','methodology','theoretical_basis','case_study','data_source','comparative','historical','review','other') NULL DEFAULT 'secondary_source',
  `relevance_score` int NULL DEFAULT 50,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `notes` text NULL,
  `excerpt` text NULL,
  `page_numbers` varchar(100) NULL,
  `display_weight` int NULL DEFAULT 1,
  `is_highlighted` tinyint(1) NULL DEFAULT 0,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_axis_reference` (`axis_id`, `reference_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `axis_source_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(100) NOT NULL,
  `source_id` varchar(100) NOT NULL,
  `confidence` decimal(3,2) NOT NULL DEFAULT 0.5,
  `evidence` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_axis_source` (`axis_id`, `source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliographie` (
  `id` int NOT NULL AUTO_INCREMENT,
  `auteur` varchar(255) NOT NULL,
  `titre` varchar(500) NOT NULL,
  `type` enum('livre','article','anthologie','essai','projet_recherche','these','memoire','autre') NOT NULL,
  `idee_cle` text NULL,
  `application_perfumeum` text NULL,
  `statut` enum('lu','en_cours','a_lire') NOT NULL DEFAULT 'a_lire',
  `annee` int NULL,
  `editeur` varchar(255) NULL,
  `isbn` varchar(50) NULL,
  `url` text NULL,
  `notes` text NULL,
  `chapitre_memoire` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_author_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `author_id` int NOT NULL,
  `bibliography_entry_id` int NULL,
  `v3_reference_id` int NULL,
  `author_order` int NOT NULL DEFAULT 1,
  `role` varchar(50) NULL DEFAULT 'author',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bib_author_link_unique_entry` (`author_id`, `bibliography_entry_id`),
  UNIQUE KEY `bib_author_link_unique_v3ref` (`author_id`, `v3_reference_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_authors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `full_name` varchar(255) NOT NULL,
  `first_name` varchar(100) NULL,
  `last_name` varchar(100) NOT NULL,
  `orcid` varchar(20) NULL,
  `wikidata_qid` varchar(20) NULL,
  `openalex_id` varchar(50) NULL,
  `affiliations` json NULL,
  `research_domains` json NULL,
  `name_variants` json NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bib_author_orcid_idx` (`orcid`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_axis_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bibliography_id` int NOT NULL,
  `axis_id` int NOT NULL,
  `relevance` enum('primaire','secondaire','contextuelle') NULL DEFAULT 'secondaire',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_bibliography_axis` (`bibliography_id`, `axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_cross_citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_id` int NOT NULL,
  `target_doi` varchar(255) NOT NULL,
  `target_id` int NULL,
  `target_title` varchar(500) NULL,
  `target_authors` text NULL,
  `target_year` int NULL,
  `target_journal` varchar(255) NULL,
  `cited_by_count` int NULL DEFAULT 0,
  `relation_type` enum('cites','is_cited_by','co_cited') NOT NULL DEFAULT 'cites',
  `data_source` varchar(50) NOT NULL DEFAULT 'crossref',
  `fetched_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bcc_unique_citation_idx` (`source_id`, `target_doi`, `relation_type`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_entity_links` (
  `id` bigint NOT NULL AUTO_INCREMENT,
  `bibliography_id` bigint NOT NULL,
  `entity_type` enum('molecule','plant','variety','terroir','recette','region','accord','civilization') NOT NULL,
  `entity_id` bigint NOT NULL,
  `link_type` enum('primary_source','supporting','methodology','historical','genomic','chemical','ethnobotanical','conservation') NULL DEFAULT 'supporting',
  `relevance_score` int NULL DEFAULT 50,
  `notes` text NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_bibliography_entity` (`bibliography_id`, `entity_type`, `entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_key` varchar(100) NOT NULL,
  `entry_type` enum('article','book','inbook','incollection','inproceedings','conference','thesis','mastersthesis','phdthesis','techreport','manual','unpublished','misc','online','patent','standard','dataset','software') NOT NULL DEFAULT 'article',
  `title` varchar(500) NOT NULL,
  `authors` text NULL,
  `year` int NULL,
  `journal` varchar(255) NULL,
  `booktitle` varchar(255) NULL,
  `publisher` varchar(255) NULL,
  `volume` varchar(50) NULL,
  `number` varchar(50) NULL,
  `pages` varchar(50) NULL,
  `edition` varchar(50) NULL,
  `chapter` varchar(100) NULL,
  `doi` varchar(100) NULL,
  `isbn` varchar(20) NULL,
  `issn` varchar(20) NULL,
  `pmid` varchar(20) NULL,
  `arxiv_id` varchar(50) NULL,
  `url` varchar(500) NULL,
  `abstract` text NULL,
  `keywords` json NULL,
  `language` varchar(50) NULL DEFAULT 'en',
  `research_domain` enum('chimie_olfactive','botanique','ethnobotanique','histoire_parfumerie','neurologie_olfactive','extraction','formulation','reglementation','durabilite','tabac_cannabis','methodologie','autre') NULL,
  `relevance_score` int NULL DEFAULT 50,
  `tags` json NULL,
  `notes` text NULL,
  `annotation` text NULL,
  `pdf_url` varchar(500) NULL,
  `read_status` enum('unread','reading','read','to_review') NULL DEFAULT 'unread',
  `linked_molecule_ids` json NULL,
  `linked_plant_ids` json NULL,
  `linked_recette_ids` json NULL,
  `added_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `bibliography_entries_entry_key_unique` (`entry_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `bibliography_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_type` enum('scientific_paper','book','book_chapter','thesis','conference','patent','report','article','website','database','podcast','video','interview','archive','dataset','software','other') NOT NULL,
  `title` varchar(1000) NOT NULL,
  `authors` text NULL,
  `publication_year` int NULL,
  `publication_month` int NULL,
  `access_date` timestamp NULL,
  `journal` varchar(500) NULL,
  `volume` varchar(50) NULL,
  `issue` varchar(50) NULL,
  `pages` varchar(100) NULL,
  `publisher` varchar(500) NULL,
  `edition` varchar(50) NULL,
  `language` varchar(50) NULL DEFAULT 'fr',
  `doi` varchar(255) NULL,
  `isbn` varchar(20) NULL,
  `issn` varchar(20) NULL,
  `pmid` varchar(20) NULL,
  `arxiv_id` varchar(50) NULL,
  `url` varchar(2000) NULL,
  `abstract` text NULL,
  `keywords` text NULL,
  `notes` text NULL,
  `quotes` text NULL,
  `relevance_score` int NULL,
  `relevant_axes` text NULL,
  `file_url` varchar(2000) NULL,
  `file_name` varchar(255) NULL,
  `citation_apa` text NULL,
  `citation_bibtex` text NULL,
  `is_verified` tinyint(1) NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `biosynthetic_pathways` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `abbreviation` varchar(50) NULL,
  `location` enum('plastid','cytosol','mitochondria','both') NOT NULL,
  `main_products` text NULL,
  `key_enzymes` text NULL,
  `precursors` text NULL,
  `description` text NULL,
  `source_reference` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `biotech_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` varchar(50) NOT NULL,
  `molecule_name` varchar(255) NOT NULL,
  `natural_source` varchar(255) NULL,
  `cas_number` varchar(20) NULL,
  `heterologous_genes` json NULL,
  `host_organism` varchar(100) NULL,
  `yield_mg_l` decimal(10,2) NULL,
  `purity_percent` decimal(5,2) NULL,
  `production_status` enum('research','pilot','commercial','discontinued') NULL DEFAULT 'research',
  `advantages` json NULL,
  `limitations` json NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `molecule_id` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `botanical_states` (
  `id` int NOT NULL AUTO_INCREMENT,
  `state_id` varchar(30) NOT NULL,
  `plant_id` int NOT NULL,
  `stage_name` varchar(100) NOT NULL,
  `stage_code` varchar(10) NULL,
  `stage_order` int NOT NULL,
  `stage_type` enum('germination','vegetatif','floraison','fructification','senescence','dormance','autre') NOT NULL,
  `description` text NULL,
  `visual_characteristics` text NULL,
  `duration` varchar(100) NULL,
  `transition_conditions` json NULL,
  `olfactive_profile` text NULL,
  `dominant_notes` json NULL,
  `molecular_profile` json NULL,
  `recommended_use` json NULL,
  `harvest_recommendation` text NULL,
  `image_url` varchar(500) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `state_id` (`state_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cannabis_landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `alternate_names` varchar(500) NULL,
  `type` enum('indica','sativa','hybrid') NULL DEFAULT 'sativa',
  `origin` varchar(255) NULL,
  `region` varchar(255) NULL,
  `country` varchar(100) NULL,
  `altitude` varchar(100) NULL,
  `climate` varchar(100) NULL,
  `history` text NULL,
  `traditional_use` text NULL,
  `aromatic_profile` text NULL,
  `head_notes` varchar(255) NULL,
  `heart_notes` varchar(255) NULL,
  `base_notes` varchar(255) NULL,
  `effects` text NULL,
  `effect_type` enum('énergisant','relaxant','équilibré','méditatif','créatif') NULL DEFAULT 'équilibré',
  `thc_range` varchar(50) NULL,
  `cbd_range` varchar(50) NULL,
  `total_terpene_content` varchar(50) NULL,
  `dominant_terpenes` json NULL,
  `secondary_terpenes` json NULL,
  `terpene_profile` json NULL,
  `flavor_profile` text NULL,
  `growing_difficulty` enum('facile','moyen','difficile','expert') NULL DEFAULT 'moyen',
  `flowering_time` varchar(100) NULL,
  `yield_potential` varchar(100) NULL,
  `resistances` text NULL,
  `conservation_status` enum('commun','rare','menacé','en danger','disparu') NULL DEFAULT 'commun',
  `genetic_purity` varchar(100) NULL,
  `descendants` text NULL,
  `cigarillo_potential` text NULL,
  `suggested_pairings` text NULL,
  `image_url` varchar(500) NULL,
  `sources` text NULL,
  `plant_id` int NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cannabis_strains` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `strain_type` varchar(100) NULL,
  `origin` varchar(255) NULL,
  `supplier` varchar(255) NULL,
  `technical_notes` text NULL,
  `olfactive_profile` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `chemical_families` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('monoterpene','sesquiterpene','diterpene','triterpene','monoterpenoid','sesquiterpenoid','alcohol_aliphatic','alcohol_aromatic','alcohol_terpenic','aldehyde_aliphatic','aldehyde_aromatic','aldehyde_terpenic','ketone_aliphatic','ketone_aromatic','ketone_terpenic','ketone_macrocyclic','ester_aliphatic','ester_aromatic','ester_terpenic','ether_aliphatic','ether_aromatic','phenol','phenol_ether','lactone','lactone_macrocyclic','coumarin','musk_nitro','musk_polycyclic','musk_macrocyclic','musk_linear','nitrile','indole','pyrazine','pyridine','amine','sulfur_compound','thiophene','acid_carboxylic','acid_fatty','furan','heterocyclic_oxygen','heterocyclic_nitrogen','hydrocarbon_aromatic','hydrocarbon_aliphatic','oxide','acetals','anhydride','acides_gras','acides_aromatiques','esters','indoles','other') NOT NULL,
  `description` text NULL,
  `olfactiveRole` text NULL,
  `volatility` varchar(50) NULL,
  `polarity` varchar(50) NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `subcategory` varchar(100) NULL,
  `molecular_weight_range` varchar(50) NULL,
  `typical_notes` text NULL,
  `example_molecules` text NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `chemotypes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) NULL,
  `plant_id` int NULL,
  `plant_name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NULL,
  `dominant_molecule_id` int NULL,
  `dominant_molecule_name` varchar(255) NOT NULL,
  `dominant_percentage` decimal(5,2) NULL,
  `dominant_percentage_min` int NULL,
  `dominant_percentage_max` int NULL,
  `secondary_molecules` json NULL,
  `origin` varchar(255) NULL,
  `terroir` text NULL,
  `altitude` varchar(100) NULL,
  `climate` varchar(255) NULL,
  `olfactive_profile` text NULL,
  `olfactive_notes` json NULL,
  `intensity` int NULL,
  `therapeutic_properties` text NULL,
  `contraindications` text NULL,
  `toxicity` enum('faible','modérée','élevée') NULL,
  `perfumery_use` text NULL,
  `blending_notes` text NULL,
  `recommended_dilution` varchar(100) NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition') NULL,
  `image_url` varchar(500) NULL,
  `notes` text NULL,
  `references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cigarillo_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cigarillo_recipe_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `role` varchar(100) NULL,
  `percentage` decimal(5,2) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `cml_unique` (`cigarillo_recipe_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cigarillo_recipe_ingredients` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `ingredient_type` enum('cannabis','tabac','molecule','extract','other') NOT NULL,
  `ingredient_name` varchar(255) NOT NULL,
  `percentage` decimal(5,2) NULL,
  `quantity_per_kg` decimal(8,2) NULL,
  `aromatic_profile` text NULL,
  `justification` text NULL,
  `molecule_id` int NULL,
  `plant_id` int NULL,
  `order` int NULL DEFAULT 0,
  `landrace_id` int NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cigarillo_recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `collection` varchar(100) NULL,
  `concept` text NULL,
  `cannabis_component` varchar(255) NULL,
  `cannabis_profile` text NULL,
  `tobacco_component` varchar(255) NULL,
  `tobacco_profile` text NULL,
  `perfume_component` varchar(255) NULL,
  `perfume_profile` text NULL,
  `cannabis_percentage` decimal(5,2) NULL,
  `tobacco_percentage` decimal(5,2) NULL,
  `perfume_percentage` decimal(5,2) NULL,
  `expected_experience` text NULL,
  `maturation_days` int NULL,
  `maturation_method` varchar(100) NULL,
  `wrapper_leaf` varchar(100) NULL,
  `rolling_density` varchar(50) NULL,
  `resting_days` int NULL,
  `first_third` text NULL,
  `second_third` text NULL,
  `last_third` text NULL,
  `pairings_suggestions` text NULL,
  `target_audience` text NULL,
  `difficulty_level` enum('débutant','intermédiaire','avancé','expert') NULL DEFAULT 'intermédiaire',
  `terpene_profile` json NULL,
  `full_composition` json NULL,
  `protocol_id` int NULL,
  `source_file` varchar(255) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `cinema_smellscapes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `film_title` varchar(500) NOT NULL,
  `film_wikidata_qid` varchar(50) NULL,
  `director` varchar(255) NULL,
  `director_qid` varchar(50) NULL,
  `year` int NULL,
  `country` varchar(255) NULL,
  `scene_description` text NOT NULL,
  `timestamp_scene` varchar(50) NULL,
  `smell_description` text NOT NULL,
  `smell_type` enum('explicit','implied','symbolic','atmospheric','narrative') NULL DEFAULT 'atmospheric',
  `olfactory_notes` text NULL,
  `linked_molecule_ids` json NULL,
  `linked_plant_ids` json NULL,
  `linked_recipe_ids` json NULL,
  `filming_location` varchar(500) NULL,
  `filming_location_qid` varchar(50) NULL,
  `cultural_context` text NULL,
  `heritage_status` enum('active','endangered','lost','reconstructed') NULL DEFAULT 'active',
  `research_notes` text NULL,
  `source_type` enum('film','documentary','archive','interview','academic') NULL DEFAULT 'film',
  `tags` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entity_type` enum('molecule','recipe','prototype','accord') NOT NULL,
  `entity_id` int NOT NULL,
  `format` enum('apa','mla','chicago','bibtex') NOT NULL DEFAULT 'apa',
  `citation_text` text NOT NULL,
  `doi` varchar(255) NULL,
  `url` varchar(512) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `citizen_observations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `obs_id` varchar(50) NOT NULL,
  `user_handle` varchar(100) NULL,
  `plant_guess` varchar(255) NULL,
  `lat` decimal(10,6) NULL,
  `lon` decimal(10,6) NULL,
  `obs_date` date NULL,
  `photo_url` varchar(500) NULL,
  `confidence_ai` decimal(3,2) NULL,
  `status` enum('submitted','pending_review','verified','rejected') NULL DEFAULT 'submitted',
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX5_IMMERSIVE_DEMOCRAT',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `obs_id` (`obs_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `civilizational_markers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `civilization` varchar(255) NOT NULL,
  `period` varchar(255) NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `usage_type` enum('ritual','medical','commercial','funerary','cosmetic') NOT NULL,
  `historical_significance` text NULL,
  `trade_routes` json NULL,
  `archaeological_evidence` text NULL,
  `primary_sources` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `civilizational_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `era` enum('prehistoire','antiquite','moyen_age','renaissance','moderne','contemporain') NULL,
  `precision` enum('exact','decennie','siecle','millenaire','estimation') NULL,
  `region` varchar(255) NULL,
  `civilization` varchar(255) NULL,
  `modern_countries` json NULL,
  `coordinates` json NULL,
  `olfactive_elements` json NULL,
  `related_molecules` json NULL,
  `related_plants` json NULL,
  `related_traditions` json NULL,
  `event_type` enum('decouverte','commerce','rituel','innovation','extinction','migration','guerre','echange_culturel','legislation') NULL,
  `significance` enum('mineure','notable','majeure','revolutionnaire') NULL,
  `related_event_ids` json NULL,
  `trade_route_ids` json NULL,
  `sources` json NULL,
  `image_url` varchar(500) NULL,
  `verified` tinyint NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `classification_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `ai_chemical_class` varchar(100) NULL,
  `ai_chemical_class_confidence` int NULL,
  `ai_chemical_class_reasoning` text NULL,
  `ai_olfactive_family` varchar(100) NULL,
  `ai_olfactive_family_confidence` int NULL,
  `ai_olfactive_family_reasoning` text NULL,
  `ai_suggested_olfactive_profile` text NULL,
  `ai_botanical_context_used` tinyint(1) NULL DEFAULT 0,
  `status` enum('pending','approved','rejected','modified','skipped') NOT NULL DEFAULT 'pending',
  `manual_chemical_class` varchar(100) NULL,
  `manual_olfactive_family` varchar(100) NULL,
  `manual_olfactive_profile` text NULL,
  `review_notes` text NULL,
  `priority` enum('low','medium','high') NULL DEFAULT 'medium',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `reviewed_at` timestamp NULL,
  `reviewed_by` int NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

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
  `notes` text NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `climate_axis_matrix` (
  `id` int NOT NULL AUTO_INCREMENT,
  `climate_axis` enum('vent','bois','peau','disparition') NOT NULL,
  `medium` enum('parfum','encens','espace') NOT NULL,
  `target_diffusion` enum('low','medium','high') NULL DEFAULT 'medium',
  `target_persistence` enum('short','medium','long') NULL DEFAULT 'medium',
  `volatility_bias` enum('top','heart','base') NULL DEFAULT 'heart',
  `carrier_or_support` varchar(255) NULL,
  `safety_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `climate_studies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `collection` varchar(255) NULL,
  `axis` varchar(255) NULL,
  `concept` text NULL,
  `zone` varchar(255) NULL,
  `altitude` varchar(100) NULL,
  `climate` text NULL,
  `key_moment` text NULL,
  `attack_description` text NULL,
  `heart_description` text NULL,
  `base_description` text NULL,
  `observed_supports` text NULL,
  `absorbe_reading` text NULL,
  `threshold_odor` enum('yes','no') NULL DEFAULT 'no',
  `recommended_tests` text NULL,
  `head_translation` text NULL,
  `heart_translation` text NULL,
  `base_translation` text NULL,
  `ethical_position` text NULL,
  `status` enum('field_observation','lab_translation','completed') NULL DEFAULT 'field_observation',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `curated_journeys` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `name_en` varchar(255) NULL,
  `description` text NULL,
  `short_description` varchar(500) NULL,
  `theme` enum('geographic','olfactive','botanical','historical','seasonal','therapeutic','culinary','sacred','luxury','sustainable','custom') NOT NULL,
  `emoji` varchar(10) NULL,
  `cover_image_url` varchar(500) NULL,
  `color` varchar(20) NULL,
  `difficulty` enum('beginner','intermediate','advanced','expert') NULL DEFAULT 'beginner',
  `estimated_duration` int NULL,
  `terroir_count` int NULL DEFAULT 0,
  `plant_count` int NULL DEFAULT 0,
  `molecule_count` int NULL DEFAULT 0,
  `is_published` tinyint(1) NULL DEFAULT 0,
  `is_featured` tinyint(1) NULL DEFAULT 0,
  `sort_order` int NULL DEFAULT 0,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `journey_code_idx` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `data_quality_remediation_actions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `case_id` int NOT NULL,
  `action_type` varchar(48) NOT NULL,
  `decision` varchar(24) NOT NULL,
  `rationale` text NULL,
  `snapshot` text NULL,
  `actor_user_id` int NOT NULL,
  `actor_name` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `data_quality_remediation_cases` (
  `id` int NOT NULL AUTO_INCREMENT,
  `case_type` varchar(48) NOT NULL,
  `entity_type` varchar(48) NOT NULL,
  `entity_id` int NULL,
  `group_key` varchar(512) NOT NULL,
  `severity` varchar(20) NOT NULL DEFAULT 'medium',
  `status` varchar(24) NOT NULL DEFAULT 'open',
  `title` varchar(500) NOT NULL,
  `current_value` text NULL,
  `proposed_value` text NULL,
  `evidence` text NULL,
  `source_url` varchar(1000) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_quality_case_type_group` (`case_type`, `group_key`(384))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `descriptor_link_audit_log` (
  `id` int NOT NULL AUTO_INCREMENT,
  `link_type` varchar(20) NOT NULL,
  `link_id` int NOT NULL,
  `descriptor_id` varchar(100) NOT NULL,
  `archived_target_id` int NULL,
  `archived_target_name` varchar(500) NULL,
  `target_entity_id` int NOT NULL,
  `target_entity_name` varchar(500) NOT NULL,
  `suggestion_reason` varchar(255) NULL,
  `confidence` varchar(20) NULL,
  `actor_user_id` int NOT NULL,
  `actor_name` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `descriptor_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `descriptor_name` varchar(255) NOT NULL,
  `molecule_id` int NULL,
  `molecule_name` varchar(255) NULL,
  `iupac_name` varchar(500) NULL,
  `cas_number` varchar(50) NULL,
  `force_level` tinyint NULL DEFAULT 3,
  `notes` text NULL,
  `source` varchar(100) NULL DEFAULT 'pred-o3',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `descriptor_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `descriptor_name` varchar(255) NOT NULL,
  `plant_id` int NULL,
  `latin_name` varchar(255) NULL,
  `common_name` varchar(255) NULL,
  `force_level` tinyint NULL DEFAULT 3,
  `notes` text NULL,
  `source` varchar(100) NULL DEFAULT 'pred-o3',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `entourage_rules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `rule_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `rule_type` enum('entourage','potentiation','modulation','stabilization','enhancement','contrast') NOT NULL,
  `primary_molecules` json NULL,
  `secondary_molecules` json NULL,
  `description` text NOT NULL,
  `mechanism` text NULL,
  `olfactive_result` text NULL,
  `applicable_to` json NULL,
  `scientific_basis` text NULL,
  `references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rule_id` (`rule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `europeana_bookmarks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `europeana_id` varchar(500) NOT NULL,
  `theme` varchar(100) NULL,
  `title` varchar(500) NOT NULL,
  `creator` varchar(500) NULL,
  `date` varchar(100) NULL,
  `institution` varchar(500) NULL,
  `country` varchar(100) NULL,
  `europeana_url` varchar(1000) NULL,
  `thumbnail_url` varchar(1000) NULL,
  `thumbnail_url_large` varchar(1000) NULL,
  `iiif_manifest_url` varchar(1000) NULL,
  `rights` varchar(500) NULL,
  `rights_label` varchar(200) NULL,
  `media_type` varchar(50) NULL,
  `linked_plant_id` int NULL,
  `linked_molecule_id` int NULL,
  `research_notes` text NULL,
  `tags` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `evidence_bibliography_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `evidence_id` int NOT NULL,
  `bibliography_id` int NOT NULL,
  `link_type` enum('primary','secondary','methodology','context') NULL DEFAULT 'primary',
  `match_method` enum('doi','title','manual','auto') NULL DEFAULT 'manual',
  `match_score` int NULL,
  `notes` text NULL,
  `verified` tinyint(1) NULL DEFAULT 0,
  `verified_by` int NULL,
  `verified_at` timestamp NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_evidence_bibliography` (`evidence_id`, `bibliography_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `experimental_accord_civilisations` (
  `experimentalAccordId` int NOT NULL,
  `civilisationId` int NOT NULL,
  PRIMARY KEY (`experimentalAccordId`, `civilisationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `experimental_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `number` int NOT NULL,
  `olfactiveAxis` varchar(255) NOT NULL,
  `intention` varchar(255) NOT NULL,
  `baseTabac` text NULL,
  `resinExtract` text NULL,
  `sensoryModifier` text NULL,
  `conceptualNote` text NULL,
  `isExtreme` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `extended_supplier_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` int NOT NULL,
  `plant_id` int NULL,
  `variety_id` int NULL,
  `terroir_id` int NULL,
  `product_name` varchar(255) NOT NULL,
  `product_type` varchar(100) NULL,
  `price_per_kg` decimal(10,2) NULL,
  `currency` varchar(3) NULL DEFAULT 'EUR',
  `price_date` timestamp NULL,
  `availability` enum('in_stock','on_order','seasonal','limited','discontinued','unknown') NULL DEFAULT 'unknown',
  `minimum_quantity` varchar(50) NULL,
  `quality_grade` varchar(50) NULL,
  `certifications` json NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `extended_suppliers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `legal_name` varchar(255) NULL,
  `supplier_type` enum('producer','distiller','trader','cooperative','laboratory','broker','other') NOT NULL,
  `country` varchar(100) NULL,
  `address` text NULL,
  `phone` varchar(50) NULL,
  `email` varchar(255) NULL,
  `website` varchar(500) NULL,
  `contact_person` varchar(255) NULL,
  `specialties` json NULL,
  `main_products` json NULL,
  `certifications` json NULL,
  `minimum_order` varchar(100) NULL,
  `lead_time` varchar(100) NULL,
  `payment_terms` varchar(255) NULL,
  `shipping_methods` json NULL,
  `quality_rating` enum('excellent','good','acceptable','poor','not_rated') NULL DEFAULT 'not_rated',
  `reliability_rating` enum('excellent','good','acceptable','poor','not_rated') NULL DEFAULT 'not_rated',
  `price_rating` enum('premium','competitive','standard','budget','not_rated') NULL DEFAULT 'not_rated',
  `first_order_date` timestamp NULL,
  `last_order_date` timestamp NULL,
  `total_orders` int NULL DEFAULT 0,
  `status` enum('active','inactive','blacklisted','prospect') NULL DEFAULT 'active',
  `notes` text NULL,
  `internal_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_id` (`supplier_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `extraction_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `method_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `short_name` varchar(50) NULL,
  `category` enum('distillation','expression','extraction_solvant','co2_supercritique','enfleurage','maceration','hydrodistillation','percolation','other') NOT NULL,
  `description` text NULL,
  `principle` text NULL,
  `parameters` json NULL,
  `equipment` json NULL,
  `typical_yields` json NULL,
  `molecular_impact` text NULL,
  `preserved_molecules` json NULL,
  `degraded_molecules` json NULL,
  `advantages` json NULL,
  `disadvantages` json NULL,
  `best_for` json NULL,
  `not_recommended_for` json NULL,
  `cost_level` enum('low','medium','high','very_high') NULL DEFAULT 'medium',
  `complexity_level` enum('simple','moderate','complex','expert') NULL DEFAULT 'moderate',
  `notes` text NULL,
  `references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `method_id` (`method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `extraction_tests` (
  `id` int NOT NULL AUTO_INCREMENT,
  `test_name` varchar(255) NOT NULL,
  `date` timestamp NOT NULL,
  `field_archive_id` int NULL,
  `material` text NULL,
  `solvent` enum('mct','alcohol_95','alcohol_70','water','other') NOT NULL,
  `ratio` varchar(100) NULL,
  `duration` int NULL,
  `result_smell` text NULL,
  `viable` enum('yes','no','maybe') NULL DEFAULT 'maybe',
  `notes` text NULL,
  `observation_day_1` text NULL,
  `observation_day_7` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `families` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('perfumeum12','biomineralis','petrichor','volcanique','solarmineralis','necrogeo','other') NOT NULL,
  `description` text NULL,
  `variationCount` int NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `field_archive_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `field_archive_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `detection_method` enum('gc_ms','headspace','sensory','hypothesis','literature','other') NULL DEFAULT 'hypothesis',
  `concentration` varchar(50) NULL,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_archive_molecule` (`field_archive_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `field_archives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `provisional_name` varchar(255) NOT NULL,
  `zone` varchar(255) NULL,
  `precise_location` varchar(255) NULL,
  `altitude` int NULL,
  `date` timestamp NULL,
  `climate` text NULL,
  `material` text NULL,
  `dominant_smell` text NULL,
  `local_usage` text NULL,
  `personal_feeling` text NULL,
  `olfactive_hypothesis` text NULL,
  `test_performed` enum('yes','no','planned') NULL DEFAULT 'no',
  `test_type` varchar(100) NULL,
  `status` enum('draft','in_progress','completed','archived') NULL DEFAULT 'draft',
  `linked_collection_id` int NULL,
  `encounter_context` text NULL,
  `first_impression` text NULL,
  `evolution` text NULL,
  `persistence` text NULL,
  `material_origin` text NULL,
  `material_state` varchar(100) NULL,
  `symbolic_quantity` text NULL,
  `translation_hypothesis` text NULL,
  `what_to_keep` text NULL,
  `what_to_leave` text NULL,
  `personal_note` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `final_recipe_terp_profiles` (
  `final_recipe_id` int NOT NULL,
  `terp_profile_id` int NOT NULL,
  `percentage` decimal(5,2) NULL,
  `notes` text NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `final_recipes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `recipe_type` enum('parfum','encens','espace') NOT NULL,
  `function` text NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition','vent_bois_disparition') NOT NULL,
  `base` varchar(255) NULL,
  `concentrate` json NULL,
  `dilution` varchar(100) NULL,
  `rest_period` varchar(100) NULL,
  `form` text NULL,
  `combustion_time` varchar(100) NULL,
  `protocol` text NULL,
  `supports` text NULL,
  `expected_result` text NULL,
  `success_criteria` text NULL,
  `risks` text NULL,
  `notes` text NULL,
  `usage` text NULL,
  `terp_profile_ids` json NULL,
  `is_radical` int NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `recipe_id` (`recipe_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `formulation_suggestions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `suggestion_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `base_molecule_id` int NULL,
  `base_molecule_name` varchar(255) NULL,
  `suggested_molecules` json NULL,
  `synergy_rules` json NULL,
  `expected_olfactive_profile` text NULL,
  `expected_effects` json NULL,
  `formulation_type` enum('parfum','encens','tabac_blend','cannabis_blend','hybrid') NOT NULL,
  `difficulty` enum('débutant','intermédiaire','avancé') NULL DEFAULT 'intermédiaire',
  `technical_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `suggestion_id` (`suggestion_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gcms_chromatograms` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int NULL,
  `landrace_name` varchar(255) NOT NULL,
  `analysis_date` date NULL,
  `instrument` varchar(255) NULL DEFAULT 'Agilent 7890B GC / 5977B MSD',
  `column_type` varchar(255) NULL DEFAULT 'HP-5MS (30m x 0.25mm x 0.25μm)',
  `carrier_gas` varchar(50) NULL DEFAULT 'Hélium',
  `flow_rate` decimal(5,2) NULL DEFAULT 1.0,
  `injection_volume` decimal(5,2) NULL DEFAULT 1.0,
  `split_ratio` varchar(50) NULL DEFAULT '50:1',
  `oven_program` text NULL,
  `total_peaks` int NULL,
  `identified_peaks` int NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gcms_peaks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `chromatogram_id` int NOT NULL,
  `retention_time` decimal(6,3) NOT NULL,
  `peak_area` decimal(12,2) NULL,
  `peak_height` decimal(12,2) NULL,
  `compound_name` varchar(255) NULL,
  `cas_number` varchar(50) NULL,
  `match_quality` int NULL,
  `concentration_ppm` decimal(10,4) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gene_terpene_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `gene_id` varchar(30) NOT NULL,
  `gene_name` varchar(100) NOT NULL,
  `subfamily` varchar(20) NULL,
  `terpene_class` varchar(50) NULL,
  `substrate` varchar(100) NULL,
  `terpene_product` varchar(100) NOT NULL,
  `olfactive_notes` text NULL,
  `plant_id` int NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `molecule_id` int NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `gene_id` (`gene_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `genealogy_extended` (
  `id` int NOT NULL AUTO_INCREMENT,
  `genealogy_id` int NOT NULL,
  `genetic_similarity` int NULL,
  `shared_markers` json NULL,
  `inherited_molecules` json NULL,
  `inherited_traits` json NULL,
  `crossing_method` enum('natural','controlled','backcross','selfing','mutation_induced','tissue_culture','unknown') NULL,
  `crossing_location` varchar(255) NULL,
  `crossing_documentation` text NULL,
  `validation_status` enum('confirmed','documented','inferred','hypothetical') NOT NULL DEFAULT 'documented',
  `validation_method` varchar(255) NULL,
  `validation_references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `genome_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `population_code` varchar(50) NULL,
  `region` varchar(100) NOT NULL,
  `collection_method` enum('pollen','fallen_leaf','seed','tissue','herbarium_clip','other') NOT NULL,
  `non_destructive` tinyint(1) NULL DEFAULT 1,
  `date_collected` date NULL,
  `storage` enum('silica_gel','-20C','-80C','LN2','room_temp','unknown') NULL DEFAULT 'unknown',
  `permit_ref` varchar(100) NULL,
  `metadata` json NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX1_GENOMIC_CONSERVATION',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sample_id` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `genome_sequences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sequence_id` varchar(50) NOT NULL,
  `sample_id` varchar(50) NOT NULL,
  `gene_target` varchar(100) NULL,
  `sequence_type` enum('whole_genome','transcriptome','amplicon','targeted') NULL DEFAULT 'targeted',
  `platform` varchar(100) NULL,
  `coverage` int NULL,
  `quality_score` int NULL,
  `accession_number` varchar(50) NULL,
  `deposit_date` date NULL,
  `data_file` varchar(500) NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX1_GENOMIC_CONSERVATION',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sequence_id` (`sequence_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `genomic_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('biosynthesis','characterization','quantification','pathway','gene_association','regulation','evolution','application','other') NULL DEFAULT 'characterization',
  `genomic_axis` enum('G1','G2','G3') NOT NULL,
  `relevance_score` int NULL DEFAULT 50,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `gene_names` json NULL,
  `pathway_name` varchar(255) NULL,
  `enzyme_names` json NULL,
  `notes` text NULL,
  `excerpt` text NULL,
  `page_numbers` varchar(50) NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_genomic_ref_mol` (`reference_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `genomic_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `link_type` enum('genome_sequencing','transcriptomics','metabolomics','phylogenetics','breeding','gene_editing','marker_development','comparative','other') NULL DEFAULT 'genome_sequencing',
  `genomic_axis` enum('G1','G2','G3') NOT NULL,
  `relevance_score` int NULL DEFAULT 50,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `genome_version` varchar(100) NULL,
  `assembly_accession` varchar(100) NULL,
  `sequencing_method` varchar(255) NULL,
  `notes` text NULL,
  `excerpt` text NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_genomic_ref_plant` (`reference_id`, `plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `geographic_origins` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) NULL,
  `terroir` text NULL,
  `latitude` decimal(10,7) NULL,
  `longitude` decimal(10,7) NULL,
  `altitude` int NULL,
  `climate` varchar(100) NULL,
  `soil_type` varchar(255) NULL,
  `harvest_period` varchar(255) NULL,
  `production_method` text NULL,
  `quality_indicators` text NULL,
  `historical_context` text NULL,
  `economic_importance` text NULL,
  `sustainability_notes` text NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `geographic_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `region` varchar(255) NOT NULL,
  `zone_type` enum('threatened_concentration','sustainable_alternatives','biodiversity_hotspot','conservation_area') NOT NULL,
  `coordinates` json NOT NULL,
  `description` text NULL,
  `threat_level` enum('critical','high','medium','low','stable') NULL DEFAULT 'medium',
  `species_count` int NULL DEFAULT 0,
  `conservation_priority` enum('urgent','high','medium','low') NULL DEFAULT 'medium',
  `overlay_color` varchar(7) NULL DEFAULT '#FF0000',
  `overlay_opacity` decimal(3,2) NULL DEFAULT 0.35,
  `sustainable_alternatives` text NULL,
  `conservation_efforts` text NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gestion_agenda` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `evenement` varchar(255) NOT NULL,
  `type` enum('rencontre','presentation','deadline','mentorat','terrain','laboratoire','autre') NOT NULL DEFAULT 'autre',
  `lieu` varchar(255) NULL,
  `description` text NULL,
  `statut` enum('planifie','confirme','realise','annule') NOT NULL DEFAULT 'planifie',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gestion_budget` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `description` varchar(255) NOT NULL,
  `montant` decimal(10,2) NOT NULL,
  `categorie` enum('materiel','deplacement','formation','documentation','laboratoire','autre') NOT NULL DEFAULT 'autre',
  `type` enum('depense','revenu') NOT NULL DEFAULT 'depense',
  `statut` enum('prevu','engage','paye') NOT NULL DEFAULT 'prevu',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `gestion_mentorat` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `duree` int NOT NULL,
  `mentor` varchar(255) NULL,
  `sujet` varchar(255) NOT NULL,
  `type` enum('technique','artistique','theorique','methodologique','administratif','autre') NOT NULL DEFAULT 'autre',
  `notes` text NULL,
  `actions_suivre` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ghost_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `scientific_name` varchar(255) NULL,
  `common_names` json NULL,
  `plant_family` varchar(255) NULL,
  `genus` varchar(255) NULL,
  `species` varchar(255) NULL,
  `cultivar` varchar(255) NULL,
  `variety_type` enum('rose','jasmine','tobacco','cannabis','lavender','citrus','aromatic_herb','resin_tree','other') NOT NULL,
  `conservation_status` enum('extinct','extinct_wild','critically_endangered','endangered','vulnerable','near_threatened','reconstructed','unknown') NOT NULL,
  `last_documented_year` int NULL,
  `last_documented_location` varchar(255) NULL,
  `peak_cultivation_period` varchar(255) NULL,
  `disappearance_causes` json NULL,
  `olfactive_profile` text NULL,
  `molecular_profile` json NULL,
  `reconstruction_attempts` json NULL,
  `historical_sources` json NULL,
  `description` text NULL,
  `historical_significance` text NULL,
  `notes` text NULL,
  `image_url` varchar(500) NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ghost_variety_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `url` text NOT NULL,
  `file_key` varchar(500) NOT NULL,
  `filename` varchar(255) NULL,
  `mime_type` varchar(50) NULL,
  `file_size` int NULL,
  `title` varchar(255) NULL,
  `description` text NULL,
  `image_type` enum('botanical_illustration','photograph','herbarium','reconstruction','artistic','microscopy','other') NULL DEFAULT 'botanical_illustration',
  `source` varchar(500) NULL,
  `attribution` text NULL,
  `year` int NULL,
  `license` varchar(100) NULL,
  `sort_order` int NULL DEFAULT 0,
  `is_primary` tinyint(1) NULL DEFAULT 0,
  `uploaded_by` int NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ghost_variety_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('dominant','characteristic','trace','reconstructed','historical','hypothetical','other') NULL DEFAULT 'characteristic',
  `percentage` decimal(5,2) NULL,
  `min_percentage` decimal(5,2) NULL,
  `max_percentage` decimal(5,2) NULL,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `source_type` enum('gc_ms_analysis','historical_text','reconstruction','comparative','expert_opinion','other') NULL DEFAULT 'other',
  `notes` text NULL,
  `source_reference` text NULL,
  `analysis_year` int NULL,
  `created_by` int NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_gv_molecule` (`ghost_variety_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ghost_variety_plant_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ghost_variety_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `relationship_type` enum('parent_species','related_variety','hybrid_parent','descendant','comparison','reconstruction_base','other') NULL DEFAULT 'parent_species',
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `genetic_similarity` int NULL,
  `notes` text NULL,
  `source_reference` text NULL,
  `created_by` int NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_gv_plant` (`ghost_variety_id`, `plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `glossary` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term` varchar(255) NOT NULL,
  `definition` text NOT NULL,
  `category` enum('chimie','interaction','reaction','extraction','technique','molecule','concept','propriete','methodologie','formulation','protocole','dispositif','support','application','structure') NOT NULL,
  `context` text NULL,
  `examples` text NULL,
  `relatedTerms` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `term` (`term`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `glossary_terms` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term` varchar(255) NOT NULL,
  `definition` text NOT NULL,
  `category` varchar(100) NULL DEFAULT 'général',
  `letter` char(1) NULL,
  `source` varchar(255) NULL DEFAULT 'Glossaire olfactif PERFUMUM',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_term` (`term`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `heritage_chemotypes_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `period_code` varchar(50) NOT NULL,
  `period_name` varchar(255) NOT NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `region_code` varchar(50) NULL,
  `region_name` varchar(255) NULL,
  `chemotype_class` enum('alkaloid','cannabinoid','terpene','sesquiterpene','monoterpene','phenolic','flavonoid','other') NULL,
  `description` text NULL,
  `historical_context` text NULL,
  `evidence_count` int NULL DEFAULT 0,
  `primary_sources` json NULL,
  `linked_molecule_ids` json NULL,
  `linked_main_molecule_ids` json NULL,
  `analytical_methods` json NULL,
  `color` varchar(20) NULL DEFAULT '#6366f1',
  `display_order` int NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `historic_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `name_original` varchar(255) NULL,
  `region` varchar(100) NOT NULL,
  `country` varchar(100) NOT NULL,
  `manufacturer` varchar(255) NULL,
  `creation_year` int NULL,
  `status` varchar(50) NULL,
  `format` varchar(100) NULL,
  `has_filter` tinyint(1) NULL DEFAULT 1,
  `price_historical` varchar(100) NULL,
  `tobacco_composition` text NULL,
  `intensity` int NULL,
  `character_description` varchar(255) NULL,
  `dominant_notes` text NULL,
  `perfumery_score` decimal(3,1) NULL,
  `perfumery_applications` text NULL,
  `perfumery_approach` text NULL,
  `tier` int NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `historical_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `brand_name` varchar(255) NOT NULL,
  `manufacturer` varchar(255) NULL,
  `country_of_origin` varchar(100) NULL,
  `years_active` varchar(50) NULL,
  `year_introduced` int NULL,
  `year_discontinued` int NULL,
  `tobacco_blend` text NULL,
  `tobacco_types` text NULL,
  `additives` text NULL,
  `flavor_profile` text NULL,
  `nicotine_content` decimal(5,2) NULL,
  `tar_content` decimal(5,2) NULL,
  `filter_type` varchar(100) NULL,
  `packaging_description` text NULL,
  `marketing_claims` text NULL,
  `historical_significance` text NULL,
  `discontinuation_reason` text NULL,
  `collector_value` varchar(100) NULL,
  `related_brands` text NULL,
  `source_references` text NULL,
  `image_url` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `historical_trade_routes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `alternative_names` json NULL,
  `description` text NULL,
  `start_point` varchar(255) NULL,
  `end_point` varchar(255) NULL,
  `waypoints` json NULL,
  `route_path` json NULL,
  `total_distance` int NULL,
  `active_from` int NULL,
  `active_to` int NULL,
  `peak_period` varchar(255) NULL,
  `traded_goods` json NULL,
  `olfactive_goods` json NULL,
  `related_molecules` json NULL,
  `related_plants` json NULL,
  `civilizations_involved` json NULL,
  `cultural_exchanges` json NULL,
  `route_type` enum('terrestre','maritime','fluviale','mixte') NULL,
  `importance` enum('locale','regionale','continentale','mondiale') NULL,
  `sources` json NULL,
  `image_url` varchar(500) NULL,
  `map_url` varchar(500) NULL,
  `verified` tinyint NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ifra_categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `name_fr` varchar(255) NULL,
  `description` text NULL,
  `description_fr` text NULL,
  `examples` text NULL,
  `examples_fr` text NULL,
  `exposure_level` enum('very_high','high','medium','low','very_low') NULL,
  `skin_contact` enum('direct_prolonged','direct_brief','indirect','none') NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `ifra_restrictions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `ifra_amendment` varchar(20) NULL,
  `effective_date` timestamp NULL,
  `category_1` decimal(6,4) NULL,
  `category_2` decimal(6,4) NULL,
  `category_3` decimal(6,4) NULL,
  `category_4` decimal(6,4) NULL,
  `category_5a` decimal(6,4) NULL,
  `category_5b` decimal(6,4) NULL,
  `category_5c` decimal(6,4) NULL,
  `category_5d` decimal(6,4) NULL,
  `category_6` decimal(6,4) NULL,
  `category_7a` decimal(6,4) NULL,
  `category_7b` decimal(6,4) NULL,
  `category_8` decimal(6,4) NULL,
  `category_9` decimal(6,4) NULL,
  `category_10a` decimal(6,4) NULL,
  `category_10b` decimal(6,4) NULL,
  `category_11a` decimal(6,4) NULL,
  `category_11b` decimal(6,4) NULL,
  `restriction_type` enum('prohibited','restricted','specification','no_restriction') NULL DEFAULT 'no_restriction',
  `reason_for_restriction` text NULL,
  `alternative_suggestions` text NULL,
  `notes` text NULL,
  `source_url` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `impact_metrics` (
  `id` int NOT NULL AUTO_INCREMENT,
  `year` int NOT NULL,
  `genomes_sequenced_target` int NULL DEFAULT 0,
  `chemical_profiles_target` int NULL DEFAULT 0,
  `documents_digitized_target` int NULL DEFAULT 0,
  `citizen_contributors_target` int NULL DEFAULT 0,
  `partners_target` int NULL DEFAULT 0,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `year` (`year`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `installation_families` (
  `installationId` int NOT NULL,
  `familyId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `installation_recettes` (
  `installationId` int NOT NULL,
  `recetteId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `installations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `concept` text NULL,
  `materials` text NULL,
  `diffusionMode` text NULL,
  `location` varchar(255) NULL,
  `date` timestamp NULL,
  `documentation` text NULL,
  `visitorExperience` text NULL,
  `theoreticalScope` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `inventory_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` varchar(30) NOT NULL,
  `raw_material_id` int NOT NULL,
  `purchase_date` timestamp NOT NULL,
  `supplier_id` int NULL,
  `supplier_name` varchar(255) NULL,
  `quantity` decimal(10,2) NOT NULL,
  `unit` enum('ml','g','kg','L','oz','lb') NOT NULL DEFAULT 'ml',
  `remaining_quantity` decimal(10,2) NULL,
  `price` decimal(10,2) NOT NULL,
  `currency` varchar(3) NOT NULL DEFAULT 'CHF',
  `price_per_unit` decimal(10,4) NULL,
  `batch_number` varchar(100) NULL,
  `expiration_date` timestamp NULL,
  `storage_location` varchar(255) NULL,
  `storage_conditions` text NULL,
  `notes` text NULL,
  `quality_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `entry_id` (`entry_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `journey_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `journey_id` int NOT NULL,
  `item_type` enum('terroir','plant','molecule') NOT NULL,
  `terroir_id` int NULL,
  `plant_id` int NULL,
  `molecule_id` int NULL,
  `sort_order` int NULL DEFAULT 0,
  `step_number` int NULL,
  `group_name` varchar(100) NULL,
  `context_description` text NULL,
  `is_highlight` tinyint(1) NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `laboratoire` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `botanicalName` varchar(255) NULL,
  `type` enum('huile_essentielle','absolu','resinoid','concrete','co2','teinture','poudre','alcoolat','autre') NOT NULL,
  `olfactiveFamily` text NULL,
  `note` enum('tete','coeur','fond','tete_coeur','coeur_fond') NULL,
  `origin` varchar(255) NULL,
  `extractionMethod` enum('distillation','extraction_solvant','co2_supercritique','co2_sous_critique','percolation_froide','expression','teinture','autre') NULL,
  `olfactiveProfile` text NULL,
  `character` text NULL,
  `supplier` varchar(255) NULL,
  `pricePerMl` int NULL,
  `stock` int NULL,
  `purchaseDate` timestamp NULL,
  `status` enum('en_stock','a_commander','epuise') NULL DEFAULT 'en_stock',
  `technicalNotes` text NULL,
  `manipulationNotes` text NULL,
  `maxTemperature` int NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `laboratoire_molecules` (
  `laboratoireId` int NOT NULL,
  `moleculeId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `laboratoire_recettes` (
  `laboratoireId` int NOT NULL,
  `recetteId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `landrace_pyrolysis_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_name` varchar(255) NOT NULL,
  `region` varchar(100) NULL,
  `cannabis_type` varchar(50) NULL,
  `dominant_terpene` varchar(100) NULL,
  `terpene_percentage` varchar(20) NULL,
  `pyrolysis_products` text NULL,
  `smoke_signature` text NULL,
  `toxicity_level` enum('low','moderate','moderate_high','high','very_high') NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `landrace_terpene_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int NULL,
  `landrace_name` varchar(100) NOT NULL,
  `terpene_name` varchar(100) NOT NULL,
  `terpene_category` varchar(50) NULL,
  `concentration_ppm` decimal(10,4) NULL,
  `concentration_percent` decimal(8,6) NULL,
  `relative_abundance` decimal(5,2) NULL,
  `detection_method` varchar(50) NULL DEFAULT 'GC-MS',
  `retention_time` decimal(8,4) NULL,
  `peak_area` decimal(15,2) NULL,
  `olfactory_contribution` text NULL,
  `notes` text NULL,
  `source_reference` varchar(255) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `landrace_terpenes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `landrace_id` int NOT NULL,
  `terpene_name` varchar(100) NOT NULL,
  `percentage` decimal(5,2) NULL,
  `percentage_range` varchar(50) NULL,
  `aromatic_notes` text NULL,
  `natural_sources` text NULL,
  `molecule_id` int NULL,
  `is_primary` tinyint(1) NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `origin_country` varchar(100) NOT NULL,
  `origin_region` varchar(255) NULL,
  `native_terroir` int NULL,
  `historical_period` varchar(100) NULL,
  `cultural_significance` text NULL,
  `genetic_diversity` text NULL,
  `molecular_profile` json NULL,
  `aroma_characteristics` text NULL,
  `flavor_profile` text NULL,
  `growth_characteristics` text NULL,
  `yield_data` json NULL,
  `disease_resistance` text NULL,
  `climate_adaptation` text NULL,
  `modern_availability` varchar(100) NULL,
  `seed_banks` text NULL,
  `modern_substitutes` text NULL,
  `conservation_status` varchar(100) NULL,
  `studies_and_research` text NULL,
  `source_references` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `leaf_economies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(50) NOT NULL,
  `date` timestamp NULL,
  `island` enum('san_andres','providencia','autre') NULL,
  `precise_location` varchar(255) NULL,
  `source_contact` text NULL,
  `category` enum('aromatique','tabac','cannabis') NOT NULL,
  `species` varchar(255) NULL,
  `claimed_variety` varchar(255) NULL,
  `used_part` enum('feuille','fleur','resine','tige','autre') NULL,
  `state` enum('frais','sec','rehydrate') NULL,
  `curing_treatment` enum('aucun','air_cured','flue_cured','sun_cured','autre') NULL,
  `extraction` enum('aucune','maceration_alcool','maceration_mct','distillation','headspace') NULL,
  `ratio_parameters` varchar(255) NULL,
  `duration` varchar(100) NULL,
  `odor_notes` text NULL,
  `climatic_axis` text NULL,
  `usage` text NULL,
  `analysis_available` int NULL DEFAULT 0,
  `analysis_method` enum('gc_ms','hplc','autre') NULL,
  `top_molecules_list` text NULL,
  `top_molecule_1` varchar(255) NULL,
  `top_molecule_2` varchar(255) NULL,
  `top_molecule_3` varchar(255) NULL,
  `relative_percentages` text NULL,
  `absorbe_interpretation` text NULL,
  `status` enum('brut','a_analyser','analyse','traduction','archive') NULL DEFAULT 'brut',
  `media_links` text NULL,
  `ethical_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `image_url` varchar(500) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `leaf_economies_sample_id_unique` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `leaf_economy_molecules` (
  `leaf_economy_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) NULL,
  `notes` text NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `lost_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` varchar(100) NOT NULL,
  `name` varchar(255) NOT NULL,
  `molecule_class` varchar(100) NULL,
  `formula` varchar(100) NULL,
  `notes` text NULL,
  `linked_molecule_id` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lost_molecules_molecule_id_unique` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `lost_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lost_variety_id` varchar(30) NOT NULL,
  `plant_id` int NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NULL,
  `historical_names` json NULL,
  `extinction_status` enum('extinct','extinct_in_wild','presumed_extinct','possibly_extinct','rediscovered') NOT NULL,
  `last_known_date` int NULL,
  `extinction_date` int NULL,
  `extinction_cause` enum('overexploitation','habitat_loss','climate_change','disease','hybridization','war_conflict','unknown') NULL,
  `extinction_details` text NULL,
  `historical_range` json NULL,
  `morphological_description` text NULL,
  `olfactive_description` text NULL,
  `therapeutic_uses` text NULL,
  `cultural_significance` text NULL,
  `hypothetical_molecular_profile` json NULL,
  `reconstruction_possibility` enum('possible','partial','unlikely','impossible') NULL DEFAULT 'partial',
  `reconstruction_notes` text NULL,
  `closest_living_relatives` json NULL,
  `primary_sources` json NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `lost_variety_id` (`lost_variety_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `material_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `material_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `plant_part` enum('feuille','fleur','fruit','graine','ecorce','bois','racine','rhizome','resine','gomme','latex','mousse','lichen','algue','entier','secretion','autre') NULL,
  `extraction_method` enum('distillation_vapeur','expression_a_froid','extraction_solvant','co2_supercritique','enfleurage','maceration','percolation','hydrodistillation','autre') NULL,
  `yield_percentage` decimal(5,3) NULL,
  `quality_grade` enum('premium','standard','industriel') NULL DEFAULT 'standard',
  `terroir_id` int NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ms_unique_link` (`material_id`, `plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `memory_olfaction_concepts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `type` enum('phenomenon','brain_structure','memory_type','mechanism','disorder','therapy','ritual') NOT NULL,
  `definition` text NULL,
  `description` text NULL,
  `scientific_basis` text NULL,
  `historical_context` text NULL,
  `key_researchers` text NULL,
  `seminal_papers` text NULL,
  `illustration` varchar(1000) NULL,
  `diagrams` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `milestones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `date` timestamp NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `type` enum('prototype','discovery','collaboration','publication','other') NOT NULL DEFAULT 'other',
  `molecule_id` int NULL,
  `user_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `modification_history` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `entity_type` enum('molecule','recette','accord','famille','matiere','prototype','synergie','tradition') NOT NULL,
  `entity_id` int NOT NULL,
  `operation` enum('create','update','delete') NOT NULL,
  `state_before` json NULL,
  `state_after` json NULL,
  `description` text NULL,
  `is_undone` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `undone_at` timestamp NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecular_comparisons` (
  `id` int NOT NULL AUTO_INCREMENT,
  `comparison_id` varchar(30) NOT NULL,
  `ancient_profile_id` int NOT NULL,
  `modern_variety_id` int NOT NULL,
  `lost_variety_id` int NULL,
  `overall_similarity` int NULL,
  `terpene_profile_similarity` int NULL,
  `olfactive_profile_similarity` int NULL,
  `molecular_differences` json NULL,
  `lost_molecules` json NULL,
  `gained_molecules` json NULL,
  `analysis_notes` text NULL,
  `evolution_hypothesis` text NULL,
  `selection_pressures` json NULL,
  `reconstruction_relevance` enum('critical','important','useful','marginal') NULL DEFAULT 'useful',
  `reconstruction_notes` text NULL,
  `comparison_date` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `analyst` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `comparison_id` (`comparison_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecular_interactions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `interaction_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `source_category` enum('tabac_cannabis','tabac_parfum','cannabis_parfum','tabac_cannabis_parfum') NOT NULL,
  `molecule1_id` int NULL,
  `molecule2_id` int NULL,
  `molecule3_id` int NULL,
  `terpene_profile` json NULL,
  `synergy_type` enum('entourage','potentiation','bridge','stabilization','transformation','masking') NOT NULL,
  `compatibility_score` int NOT NULL DEFAULT 50,
  `description` text NULL,
  `olfactive_result` text NULL,
  `applications` text NULL,
  `scientific_basis` text NULL,
  `references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `interaction_id` (`interaction_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecular_markers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `marker_id` varchar(50) NOT NULL,
  `botanical_family` varchar(100) NOT NULL,
  `molecule_name` varchar(255) NOT NULL,
  `cas_number` varchar(20) NULL,
  `typical_percentage` decimal(5,2) NULL,
  `is_key_marker` tinyint(1) NULL DEFAULT 0,
  `biosynthesis_pathway` varchar(100) NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `marker_id` (`marker_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecular_protocols` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `linked_study_id` int NULL,
  `objective` text NULL,
  `olfactive_architecture` text NULL,
  `function` text NULL,
  `head_palette` json NULL,
  `heart_palette` json NULL,
  `base_palette` json NULL,
  `head_ratio` int NULL DEFAULT 25,
  `heart_ratio` int NULL DEFAULT 45,
  `base_ratio` int NULL DEFAULT 30,
  `formulation_protocol` text NULL,
  `sensory_tests` text NULL,
  `typical_failures` text NULL,
  `status` enum('conceptual','testing','validated') NULL DEFAULT 'conceptual',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecular_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_molecule_id` int NULL,
  `source_molecule_name` varchar(255) NOT NULL,
  `product_molecule_id` int NULL,
  `product_molecule_name` varchar(255) NOT NULL,
  `transformation_type` enum('pyrolysis','oxidation','isomerization','dehydration','cyclization','ring_opening','polymerization','degradation','maillard','caramelization','other') NOT NULL DEFAULT 'pyrolysis',
  `temperature_min` int NULL,
  `temperature_max` int NULL,
  `temperature_optimal` int NULL,
  `yield_percent` decimal(5,2) NULL,
  `olfactory_change_description` text NULL,
  `source_olfactory_notes` varchar(500) NULL,
  `product_olfactory_notes` varchar(500) NULL,
  `relevance_context` enum('tobacco_combustion','tobacco_heating','incense_burning','essential_oil_distillation','perfume_aging','food_cooking','industrial_process','natural_degradation','other') NULL DEFAULT 'tobacco_combustion',
  `source_reference` text NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_accords` (
  `moleculeId` int NOT NULL,
  `accordId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_analytical_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `method_id` int NOT NULL,
  `is_primary` tinyint(1) NULL DEFAULT 0,
  `detection_limit` decimal(10,6) NULL,
  `detection_unit` varchar(20) NULL,
  `accuracy` decimal(5,2) NULL,
  `analysis_date` timestamp NULL,
  `laboratory_name` varchar(255) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_molecule_method` (`molecule_id`, `method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_chemical_families` (
  `moleculeId` int NOT NULL,
  `chemicalFamilyId` int NOT NULL,
  PRIMARY KEY (`moleculeId`, `chemicalFamilyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) NULL,
  `contribution_type` enum('source','therapeutic','usage','synonym','image','note') NOT NULL,
  `status` enum('pending','approved','rejected') NULL DEFAULT 'pending',
  `source_title` varchar(500) NULL,
  `source_authors` varchar(500) NULL,
  `source_year` int NULL,
  `source_doi` varchar(200) NULL,
  `source_url` text NULL,
  `therapeutic_property` varchar(300) NULL,
  `therapeutic_evidence` varchar(100) NULL,
  `therapeutic_notes` text NULL,
  `usage_context` varchar(300) NULL,
  `usage_description` text NULL,
  `synonym_name` varchar(255) NULL,
  `synonym_language` varchar(50) NULL,
  `image_url` text NULL,
  `image_caption` varchar(500) NULL,
  `note_content` text NULL,
  `note_category` varchar(100) NULL,
  `description` text NULL,
  `bibliography_refs` text NULL,
  `admin_notes` text NULL,
  `reviewed_by` varchar(255) NULL,
  `reviewed_at` timestamp NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_evidence` (
  `id` int NOT NULL AUTO_INCREMENT,
  `evidence_id` varchar(100) NOT NULL,
  `lost_molecule_id` int NOT NULL,
  `molecule_name` varchar(255) NULL,
  `marker_type` varchar(100) NULL,
  `process_context` varchar(255) NULL,
  `method` varchar(255) NULL,
  `time_context` varchar(500) NULL,
  `region_context` varchar(255) NULL,
  `entity_type` enum('plant','animal','material','reference') NULL,
  `entity_name` varchar(255) NULL,
  `entity_id` varchar(100) NULL,
  `claim_summary` text NULL,
  `confidence` enum('low','medium','high') NULL DEFAULT 'medium',
  `reference_id` varchar(100) NULL,
  `reference_title` text NULL,
  `doi` varchar(255) NULL,
  `url` text NULL,
  `tags` text NULL,
  `evidence_notes` text NULL,
  `method_id` varchar(30) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `molecule_evidence_evidence_id_unique` (`evidence_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_families` (
  `moleculeId` int NOT NULL,
  `familyId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `note` text NOT NULL,
  `tags` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_user_molecule_note` (`user_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_origins` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `origin_id` int NOT NULL,
  `is_primary_origin` tinyint NULL DEFAULT 0,
  `quality_rating` int NULL,
  `production_volume` varchar(100) NULL,
  `price_range` varchar(100) NULL,
  `specific_characteristics` text NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_molecule_origin` (`molecule_id`, `origin_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_perfumes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `perfume_name` varchar(255) NOT NULL,
  `perfume_house` varchar(255) NOT NULL,
  `perfumer` varchar(255) NULL,
  `year` int NULL,
  `role_in_perfume` enum('accord_principal','note_coeur','note_tete','note_fond','signature','ingredient_cle') NOT NULL DEFAULT 'ingredient_cle',
  `concentration` varchar(100) NULL,
  `description` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_molecule_perfume` (`molecule_id`, `perfume_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_plant_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `plant_part` varchar(100) NULL,
  `percentage_in_plant` decimal(5,3) NULL,
  `percentage_in_oil` decimal(5,2) NULL,
  `variability` enum('stable','variable','tres_variable','chemotype_dependant') NULL,
  `is_main_source` int NULL DEFAULT 0,
  `is_primary_source` int NULL DEFAULT 0,
  `best_extraction_method` varchar(100) NULL,
  `extraction_yield` decimal(5,3) NULL,
  `refs` json NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_recettes` (
  `moleculeId` int NOT NULL,
  `recetteId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecule_synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule1_id` int NOT NULL,
  `molecule2_id` int NOT NULL,
  `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') NOT NULL,
  `description` text NOT NULL,
  `chemical_mechanism` text NULL,
  `applications` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_molecule_pair` (`molecule1_id`, `molecule2_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `formula` varchar(100) NULL,
  `chemicalFamily` text NULL,
  `olfactiveProfile` text NULL,
  `functionalEffect` text NULL,
  `threshold` varchar(50) NULL,
  `toxicityRemarks` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `family` text NULL,
  `chemicalFormula` varchar(100) NULL,
  `emotionalResonance` text NULL,
  `sourceOrigin` text NULL,
  `concentration` varchar(100) NULL,
  `notes` text NULL,
  `emotion` text NULL,
  `molecularWeight` int NULL,
  `boilingPoint` int NULL,
  `logP` int NULL,
  `volatility` int NULL,
  `intensity` int NULL,
  `complexity` int NULL,
  `botanicalSources` text NULL,
  `extractionMethod` text NULL,
  `therapeuticProperties` text NULL,
  `radar_intensity` int NULL DEFAULT 50,
  `radar_freshness` int NULL DEFAULT 50,
  `radar_warmth` int NULL DEFAULT 50,
  `radar_sweetness` int NULL DEFAULT 50,
  `radar_spiciness` int NULL DEFAULT 50,
  `radar_earthiness` int NULL DEFAULT 50,
  `references` json NULL,
  `iupac_name` varchar(500) NULL,
  `cas_number` varchar(20) NULL,
  `chemical_class` enum('terpene','sesquiterpene','diterpene','monoterpene','aldehyde','ketone','alcohol','ester','ether','phenol','lactone','coumarin','musk','nitrile','sulfur_compound','heterocyclic','aromatic','aliphatic','other') NULL,
  `status` enum('draft','pending','validated','rejected') NULL DEFAULT 'validated',
  `validation_status` enum('brouillon','en_revision','valide','rejete') NULL DEFAULT 'valide',
  `validated_by` int NULL,
  `validated_at` timestamp NULL,
  `contributor_id` int NULL,
  `pubchem_cid` int NULL,
  `smiles` text NULL,
  `inchi` text NULL,
  `inchi_key` varchar(27) NULL,
  `exact_mass` decimal(12,6) NULL,
  `xlogp` decimal(6,2) NULL,
  `tpsa` decimal(8,2) NULL,
  `h_bond_donor_count` int NULL,
  `h_bond_acceptor_count` int NULL,
  `rotatable_bond_count` int NULL,
  `heavy_atom_count` int NULL,
  `pubchem_synonyms` json NULL,
  `pubchem_enriched_at` timestamp NULL,
  `chebi_id` varchar(50) NULL,
  `chebi_enriched_at` timestamp NULL,
  `coconut_id` varchar(100) NULL,
  `np_likeness_score` decimal(10,4) NULL,
  `coconut_organisms` json NULL,
  `coconut_citations` json NULL,
  `coconut_enriched_at` datetime NULL,
  `ifra_status` enum('not_regulated','banned','restricted','specification_required') NULL DEFAULT 'not_regulated',
  `ifra_data` json NULL,
  `ifra_enriched_at` datetime NULL,
  `flavornet_percepts` json NULL,
  `flavornet_kovats_ri` json NULL,
  `flavornet_enriched_at` datetime NULL,
  `olfactive_profile_json` json NULL,
  `therapeutic_properties_json` json NULL,
  `wikidata_qid` varchar(20) NULL,
  `wikidata_enriched_at` timestamp NULL,
  `wikidata_kg_data` json NULL,
  `tags` json NULL,
  `name_en` varchar(255) NULL,
  `rdf_type` varchar(255) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `molecules_recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `proportion` decimal(5,2) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `role` enum('tête','cœur','fond') NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_molecule_recette` (`molecule_id`, `recette_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `ms_spectra` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compound_name` varchar(255) NOT NULL,
  `cas_number` varchar(50) NULL,
  `molecular_formula` varchar(100) NULL,
  `molecular_weight` decimal(10,4) NULL,
  `ionization_mode` enum('EI','CI','ESI','APCI') NULL DEFAULT 'EI',
  `base_peak_mz` decimal(10,4) NULL,
  `base_peak_intensity` int NULL DEFAULT 100,
  `spectrum_data` json NULL,
  `fragmentation_pattern` text NULL,
  `source` varchar(100) NULL DEFAULT 'NIST',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `retention_index` decimal(10,2) NULL,
  `retention_index_type` varchar(20) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` enum('import_orphan_molecules','new_contribution','validation_required','classification_milestone','system_alert','data_quality','other') NOT NULL,
  `title` varchar(255) NOT NULL,
  `message` text NOT NULL,
  `severity` enum('info','warning','error','success') NOT NULL DEFAULT 'info',
  `entity_type` varchar(50) NULL,
  `entity_id` int NULL,
  `metadata` json NULL,
  `is_read` tinyint(1) NOT NULL DEFAULT 0,
  `read_at` timestamp NULL,
  `read_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `expires_at` timestamp NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `odor_descriptors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `descriptor_id` varchar(100) NOT NULL,
  `name` varchar(200) NOT NULL,
  `description` text NULL,
  `category` varchar(100) NULL,
  `frequency` int NULL DEFAULT 0,
  `source` varchar(50) NULL DEFAULT 'pred-o3',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `descriptor_id` (`descriptor_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfaction_memory` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(500) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `category` enum('neurological','historical','psychological','cultural','scientific_study','artistic','therapeutic') NOT NULL,
  `summary` text NULL,
  `content` text NULL,
  `key_findings` text NULL,
  `authors` text NULL,
  `institutions` text NULL,
  `publication_date` timestamp NULL,
  `source_url` varchar(1000) NULL,
  `doi` varchar(255) NULL,
  `historical_period` varchar(255) NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `brain_regions` text NULL,
  `civilizations` text NULL,
  `tags` text NULL,
  `images` text NULL,
  `diagrams` text NULL,
  `videos` text NULL,
  `related_molecule_ids` text NULL,
  `related_plant_ids` text NULL,
  `related_archive_ids` text NULL,
  `status` enum('draft','review','published','archived') NULL DEFAULT 'draft',
  `featured` tinyint(1) NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `created_by` int NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfaction_memory_article_concepts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `article_id` int NOT NULL,
  `concept_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `article_concept_unique` (`article_id`, `concept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfaction_memory_article_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `article_id` int NOT NULL,
  `source_id` int NOT NULL,
  `citation_context` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `article_source_unique` (`article_id`, `source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfaction_memory_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_type` enum('scientific_paper','book','book_chapter','thesis','conference','podcast','article','documentary','website') NOT NULL,
  `title` varchar(500) NOT NULL,
  `authors` text NULL,
  `publication_year` int NULL,
  `journal` varchar(255) NULL,
  `volume` varchar(50) NULL,
  `issue` varchar(50) NULL,
  `pages` varchar(50) NULL,
  `publisher` varchar(255) NULL,
  `doi` varchar(255) NULL,
  `isbn` varchar(20) NULL,
  `url` varchar(1000) NULL,
  `abstract` text NULL,
  `notes` text NULL,
  `relevance_score` int NULL,
  `key_topics` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactive_archives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(500) NOT NULL,
  `type` enum('manuscript','formula','archaeological','botanical_illustration') NOT NULL,
  `date_created` varchar(100) NULL,
  `civilization` varchar(255) NULL,
  `plant_ids` json NULL,
  `molecule_ids` json NULL,
  `description` text NULL,
  `provenance` text NULL,
  `authenticity_level` enum('confirmed','probable','hypothetical') NOT NULL DEFAULT 'probable',
  `references` json NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactive_emissions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NULL,
  `molecule_id` int NULL,
  `tabac_id` int NULL,
  `plant_part` enum('fleur','feuille','fruit','zeste','graine','ecorce','bois','racine','rhizome','resine','plante_entiere','autre') NULL,
  `extraction_method` enum('hydrodistillation','entrainement_vapeur','expression_a_froid','extraction_co2','enfleurage','maceration','teinture','solvant_organique','pyrolyse','headspace','spme','autre') NULL,
  `percentage` decimal(8,4) NULL,
  `percentage_min` decimal(8,4) NULL,
  `percentage_max` decimal(8,4) NULL,
  `concentration_ppm` decimal(12,4) NULL,
  `concentration_unit` varchar(20) NULL DEFAULT '%',
  `analysis_method` enum('gc_ms','gc_fid','hplc','rnm','headspace_gcms','spme_gcms','autre') NULL,
  `analysis_source` varchar(500) NULL,
  `geographic_origin` varchar(255) NULL,
  `retention_time` decimal(8,4) NULL,
  `match_quality` int NULL,
  `period_start` int NULL,
  `period_end` int NULL,
  `role` enum('majeur','secondaire','trace','variable','signature') NULL,
  `is_signature` tinyint(1) NULL DEFAULT 0,
  `source_table` varchar(100) NULL,
  `source_id` int NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactive_experiences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NULL,
  `molecule_id` int NULL,
  `emission_id` int NULL,
  `experiencer_type` enum('individual','collective','historical','fictional','scientific') NOT NULL DEFAULT 'individual',
  `experiencer_name` varchar(255) NULL,
  `period_label` varchar(255) NULL,
  `year_approx` int NULL,
  `date_exact` date NULL,
  `place_name` varchar(255) NULL,
  `place_country` varchar(100) NULL,
  `geographic_context` text NULL,
  `perception_label` varchar(255) NULL,
  `perception_valence` enum('positive','negative','neutral','ambivalent') NULL,
  `perception_intensity` enum('faible','modéré','fort','très_fort') NULL,
  `context_type` enum('rituel','médical','culinaire','cosmétique','industriel','artistique','quotidien','funéraire','autre') NULL,
  `context_description` text NULL,
  `source_text` text NULL,
  `source_reference` varchar(500) NULL,
  `source_language` varchar(50) NULL,
  `source_type` enum('litteraire','scientifique','ethnographique','oral','iconographique','archéologique','personnel') NULL,
  `notes` text NULL,
  `confidence_level` enum('haute','moyenne','basse','hypothétique') NULL DEFAULT 'moyenne',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactory_memories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NULL,
  `recette_id` int NULL,
  `accord_id` int NULL,
  `odor_name` varchar(255) NOT NULL,
  `odor_description` text NULL,
  `memory_title` varchar(255) NOT NULL,
  `memory_description` text NULL,
  `memory_period` enum('early_childhood','childhood','adolescence','young_adult','adult','mature','elder','universal') NULL DEFAULT 'universal',
  `primary_emotion` enum('joy','nostalgia','serenity','comfort','excitement','melancholy','fear','disgust','surprise','love','grief','spirituality') NOT NULL,
  `secondary_emotions` json NULL,
  `emotional_valence` enum('positive','negative','neutral','ambivalent') NULL DEFAULT 'neutral',
  `emotional_intensity` int NULL DEFAULT 50,
  `cultural_context` enum('western','eastern','african','latin_american','middle_eastern','oceanian','universal') NULL DEFAULT 'universal',
  `prevalence` enum('universal','common','moderate','rare','individual') NULL DEFAULT 'moderate',
  `scientific_basis` text NULL,
  `references` json NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactory_term_pilot_finalizations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `proposal_id` int NOT NULL,
  `source_batch_id` varchar(80) NOT NULL,
  `linguistic_review_id` int NOT NULL,
  `domain_review_id` int NOT NULL,
  `finalized_by_user_id` int NULL,
  `finalized_by_name` varchar(255) NULL,
  `snapshot` json NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_olfactory_term_finalization_proposal` (`proposal_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactory_term_pilot_proposals` (
  `id` int NOT NULL AUTO_INCREMENT,
  `external_term_id` varchar(80) NOT NULL,
  `source_batch_id` varchar(80) NOT NULL,
  `term_original` varchar(500) NOT NULL,
  `language_code` varchar(32) NOT NULL,
  `english_gloss_source` varchar(500) NULL,
  `pinyin` varchar(500) NULL,
  `french_gloss_proposed` varchar(500) NULL,
  `source_category` varchar(80) NOT NULL,
  `oai` varchar(40) NULL,
  `osi` varchar(40) NULL,
  `canonical_descriptor_candidate` varchar(100) NULL,
  `candidate_relation_type` varchar(40) NULL,
  `candidate_entity_type` varchar(40) NULL,
  `candidate_entity_id` int NULL,
  `llm_rationale` text NULL,
  `confidence` varchar(20) NULL,
  `source_doi` varchar(255) NOT NULL,
  `source_url` varchar(1000) NOT NULL,
  `license` varchar(80) NOT NULL,
  `raw_source` json NULL,
  `llm_proposal` json NULL,
  `status` varchar(40) NOT NULL DEFAULT 'proposed',
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_olfactory_term_pilot_external` (`external_term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactory_term_pilot_reviews` (
  `id` int NOT NULL AUTO_INCREMENT,
  `proposal_id` int NOT NULL,
  `reviewer_user_id` int NULL,
  `reviewer_name` varchar(255) NULL,
  `reviewer_role` varchar(40) NOT NULL,
  `decision` varchar(40) NOT NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `olfactory_traditions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `period` varchar(100) NULL,
  `start_year` int NULL,
  `end_year` int NULL,
  `region` varchar(255) NULL,
  `civilization` varchar(255) NULL,
  `description` text NULL,
  `historical_context` text NULL,
  `known_ingredients` json NULL,
  `techniques` json NULL,
  `reconstruction_status` enum('documented','partial','reconstructed','speculative') NULL DEFAULT 'documented',
  `primary_sources` text NULL,
  `modern_sources` text NULL,
  `tags` json NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`),
  UNIQUE KEY `tradition_code_idx` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `partner_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `partner_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) NULL,
  `type` enum('university','research_institute','botanic_garden','museum','industry','ngo','government','other') NULL DEFAULT 'other',
  `focus` json NULL,
  `contact` varchar(255) NULL,
  `mou_status` enum('idea','discussion','draft','signed','active','expired') NULL DEFAULT 'idea',
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX6_OLFACTIVE_DIPLOMACY',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `partner_id` (`partner_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_fellowships` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fellowship_id` varchar(50) NOT NULL,
  `title` varchar(255) NOT NULL,
  `region_focus` varchar(100) NULL,
  `duration_months` int NULL,
  `budget_chf` int NULL,
  `deliverables` json NULL,
  `selection_criteria` json NULL,
  `status` enum('draft','open','reviewing','awarded','in_progress','completed','cancelled') NULL DEFAULT 'draft',
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX6_OLFACTIVE_DIPLOMACY',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fellowship_id` (`fellowship_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_fermentation_runs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `run_id` varchar(50) NOT NULL,
  `target_molecule` varchar(255) NOT NULL,
  `host` enum('S_cerevisiae','E_coli','Y_lipolytica','Other') NOT NULL,
  `gene_source` varchar(255) NULL,
  `bioreactor_l` decimal(10,2) NULL,
  `yield_g_l` decimal(10,4) NULL,
  `purity_percent` decimal(5,2) NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_gcms_runs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `run_id` varchar(50) NOT NULL,
  `sample_ref` varchar(50) NOT NULL,
  `method` enum('GC-MS','GC-MS/MS','HS-SPME-GC-MS','LC-MS','Other') NOT NULL,
  `instrument` varchar(255) NULL,
  `run_date` date NULL,
  `standards` json NULL,
  `top_compounds` json NULL,
  `data_file` varchar(500) NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `run_id` (`run_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_glossary` (
  `id` int NOT NULL AUTO_INCREMENT,
  `term_id` varchar(50) NOT NULL,
  `term` varchar(255) NOT NULL,
  `definition_fr` text NOT NULL,
  `definition_en` text NULL,
  `category` varchar(100) NULL,
  `related_terms` json NULL,
  `related_axes` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `term_id` (`term_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_herbarium_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `herbarium_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `year` int NULL,
  `collection` varchar(255) NULL,
  `repository` varchar(255) NULL,
  `sample_type` enum('pressed_leaf','flower','seed','bark','root','whole_plant') NULL DEFAULT 'pressed_leaf',
  `allowed_sampling` tinyint(1) NULL DEFAULT 0,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX3_ANALYTICAL_TRANS_EPOCH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `herbarium_id` (`herbarium_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_manuscripts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `manuscript_id` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `language` varchar(100) NULL,
  `date_range` varchar(50) NULL,
  `repository` varchar(255) NULL,
  `region` varchar(100) NULL,
  `license` enum('CC-BY','CC-BY-SA','CC0','All-rights-reserved','Unknown') NULL DEFAULT 'Unknown',
  `scan_url` varchar(500) NULL,
  `ocr_status` enum('queued','in_progress','completed','failed','manual') NULL DEFAULT 'queued',
  `tags` json NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `manuscript_id` (`manuscript_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_name` varchar(255) NOT NULL,
  `family` varchar(100) NULL,
  `odor_key` text NULL,
  `role` enum('diffusion','modulation','structure','fixation') NULL,
  `climatic_axis` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `molecule_name` (`molecule_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_plant_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NOT NULL,
  `family` varchar(100) NULL,
  `category` varchar(100) NULL,
  `origin` text NULL,
  `habitat` text NULL,
  `olfactive_signature` text NULL,
  `dominant_molecules` text NULL,
  `climatic_axis` varchar(100) NULL,
  `traditional_use` text NULL,
  `absorbe_use` text NULL,
  `kingdom` varchar(100) NULL DEFAULT 'Plantae',
  `division` varchar(100) NULL,
  `class_field` varchar(100) NULL,
  `order_name` varchar(100) NULL,
  `genus` varchar(100) NULL,
  `species` varchar(100) NULL,
  `life_cycle` varchar(100) NULL,
  `harvest_period` varchar(100) NULL,
  `essential_oil_yield` varchar(100) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `latin_name` (`latin_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perfumum_research_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(50) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `title_fr` varchar(255) NOT NULL,
  `title_en` varchar(255) NULL,
  `tagline_fr` text NULL,
  `tagline_en` text NULL,
  `description_fr` text NULL,
  `description_en` text NULL,
  `default_layout` varchar(255) NULL,
  `status` enum('draft','mvp','active','archived') NULL DEFAULT 'draft',
  `color` varchar(20) NULL DEFAULT '#6366f1',
  `icon` varchar(50) NULL,
  `sort_order` int NULL DEFAULT 0,
  `kpis` json NULL,
  `ui_modules` json NULL,
  `core_entities` json NULL,
  `default_filters` json NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `axis_id` (`axis_id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perique_compounds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `formula` varchar(100) NULL,
  `concentration_pct` decimal(10,4) NULL,
  `category` varchar(100) NULL,
  `subcategory` varchar(100) NULL,
  `olfactory_notes` text NULL,
  `perfumery_potential` varchar(50) NULL,
  `dosage_perfumery` varchar(50) NULL,
  `origin` varchar(255) NULL,
  `is_new_tobacco_isolate` tinyint(1) NULL DEFAULT 0,
  `source_reference` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perique_fermentation_stages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `stage_number` int NOT NULL,
  `stage_name` varchar(100) NOT NULL,
  `duration_months` int NOT NULL,
  `start_month` int NOT NULL,
  `end_month` int NOT NULL,
  `temperature_min` decimal(5,2) NULL,
  `temperature_max` decimal(5,2) NULL,
  `humidity_percent` decimal(5,2) NULL,
  `ph_level` decimal(4,2) NULL,
  `oxygen_level` varchar(50) NULL,
  `description` text NULL,
  `biochemical_processes` text NULL,
  `key_enzymes` text NULL,
  `compounds_formed` text NULL,
  `compounds_degraded` text NULL,
  `olfactory_changes` text NULL,
  `color_changes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `perique_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `perique_compound_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `match_type` varchar(50) NULL DEFAULT 'exact_name',
  `confidence` decimal(3,2) NULL DEFAULT 1.00,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `match_score` decimal(5,4) NULL,
  `is_verified` tinyint(1) NULL DEFAULT 0,
  `verified_by` int NULL,
  `verified_at` timestamp NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_link` (`perique_compound_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `petrichor` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variation` varchar(255) NOT NULL,
  `subfamily` enum('clair','noir','argile','bois_humide','racine','mousse','desert','marin','glaciaire','urbain','sacre') NOT NULL,
  `description` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `petrichor_experimental_accords` (
  `petrichorId` int NOT NULL,
  `experimentalAccordId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `petrichor_molecules` (
  `petrichorId` int NOT NULL,
  `moleculeId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `petrichor_recettes` (
  `petrichorId` int NOT NULL,
  `recetteId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `petrichor_tabacs` (
  `petrichorId` int NOT NULL,
  `tabacId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_analyses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `analysis_id` varchar(30) NOT NULL,
  `plant_id` int NULL,
  `variety_id` int NULL,
  `sample_id` int NULL,
  `analysis_date` timestamp NULL,
  `laboratory` varchar(255) NULL,
  `analyst` varchar(255) NULL,
  `method` enum('gc_ms','gc_fid','hplc','nmr','ir','other') NULL DEFAULT 'gc_ms',
  `conditions` json NULL,
  `molecular_profile` json NULL,
  `total_compounds_identified` int NULL,
  `major_compounds` json NULL,
  `olfactive_classification` json NULL,
  `quality_score` enum('excellent','good','acceptable','poor','invalid') NULL DEFAULT 'good',
  `quality_notes` text NULL,
  `raw_data_url` varchar(500) NULL,
  `report_url` varchar(500) NULL,
  `chromatogram_url` varchar(500) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `analysis_id` (`analysis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) NULL,
  `contribution_type` enum('image','molecule','terroir','note','bibliography','gcms_analysis','tradition_olfactive') NOT NULL,
  `status` enum('pending','approved','rejected') NOT NULL DEFAULT 'pending',
  `image_url` text NULL,
  `image_caption` varchar(500) NULL,
  `image_source` varchar(500) NULL,
  `molecule_id` int NULL,
  `molecule_name` varchar(255) NULL,
  `molecule_concentration` varchar(100) NULL,
  `molecule_source` varchar(500) NULL,
  `terroir` varchar(255) NULL,
  `region` varchar(255) NULL,
  `country` varchar(255) NULL,
  `terroir_notes` text NULL,
  `note_content` text NULL,
  `note_category` varchar(100) NULL,
  `description` text NULL,
  `references` text NULL,
  `admin_notes` text NULL,
  `reviewed_by` varchar(255) NULL,
  `reviewed_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `bib_title` varchar(500) NULL,
  `bib_authors` varchar(500) NULL,
  `bib_year` int NULL,
  `bib_journal` varchar(300) NULL,
  `bib_doi` varchar(200) NULL,
  `bib_url` text NULL,
  `bib_type` varchar(50) NULL,
  `gcms_method` varchar(200) NULL,
  `gcms_molecules` json NULL,
  `gcms_conditions` text NULL,
  `tradition_period` varchar(200) NULL,
  `tradition_culture` varchar(200) NULL,
  `tradition_usage` text NULL,
  `tradition_sources` text NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_extractions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `extraction_method_id` int NOT NULL,
  `plant_part` varchar(100) NULL,
  `yield_percent` decimal(5,3) NULL,
  `yield_notes` text NULL,
  `product_type` varchar(100) NULL,
  `product_quality` text NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_plant_extraction` (`plant_id`, `extraction_method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_geographic_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `zone_id` int NOT NULL,
  `is_primary_zone` tinyint(1) NULL DEFAULT 0,
  `population_status` enum('abundant','common','rare','critically_rare','extinct') NULL DEFAULT 'common',
  `notes` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_plant_zone` (`plant_id`, `zone_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_molecules` (
  `plant_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage_min` decimal(5,2) NULL,
  `percentage_max` decimal(5,2) NULL,
  `percentage_typical` decimal(5,2) NULL,
  `percentage` decimal(5,2) NULL,
  `is_signature` int NULL DEFAULT 0,
  `role` enum('majeur','secondaire','trace','variable') NULL,
  `variability_factor` enum('stable','saisonnier','geographique','chemotype','extraction') NULL,
  `source` varchar(255) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY `unique_plant_molecule` (`plant_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_perfumes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `perfume_name` varchar(255) NOT NULL,
  `perfume_house` varchar(255) NOT NULL,
  `perfumer` varchar(255) NULL,
  `year` int NULL,
  `role_in_perfume` enum('signature','accord_principal','note_coeur','note_fond','note_tete','ingredient_cle') NOT NULL DEFAULT 'ingredient_cle',
  `ingredient_type` varchar(100) NULL,
  `description` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_plant_perfume` (`plant_id`, `perfume_name`, `perfume_house`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_samples` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sample_id` varchar(30) NOT NULL,
  `batch_number` varchar(50) NULL,
  `plant_id` int NOT NULL,
  `variety_id` int NULL,
  `terroir_id` int NULL,
  `supplier_id` int NULL,
  `harvest_date` timestamp NULL,
  `harvest_year` int NULL,
  `harvest_location` varchar(255) NULL,
  `harvest_method` varchar(100) NULL,
  `plant_part` enum('feuille','fleur','fruit','graine','racine','ecorce','bois','resine','plante_entiere','autre') NULL DEFAULT 'feuille',
  `botanical_state` varchar(50) NULL,
  `processing_method` varchar(255) NULL,
  `processing_date` timestamp NULL,
  `extraction_method_id` int NULL,
  `initial_quantity` varchar(50) NULL,
  `current_quantity` varchar(50) NULL,
  `unit` varchar(20) NULL,
  `storage_location` varchar(255) NULL,
  `storage_conditions` json NULL,
  `expiration_date` timestamp NULL,
  `quality_grade` enum('premium','standard','economy','research','expired','unknown') NULL DEFAULT 'unknown',
  `quality_notes` text NULL,
  `certifications` json NULL,
  `purchase_price` decimal(10,2) NULL,
  `currency` varchar(3) NULL DEFAULT 'EUR',
  `price_per_unit` decimal(10,2) NULL,
  `status` enum('available','reserved','in_use','depleted','expired','disposed') NULL DEFAULT 'available',
  `notes` text NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sample_id` (`sample_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_terroirs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `terroir_id` int NOT NULL,
  `local_name` varchar(255) NULL,
  `cultivation_start` int NULL,
  `annual_production` varchar(100) NULL,
  `quality_notes` text NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_plant_terroir` (`plant_id`, `terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plant_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` varchar(30) NOT NULL,
  `plant_id` int NOT NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NULL,
  `variety_type` enum('cultivar','chemotype','landrace','hybrid','clone','wild','other') NOT NULL,
  `breeder` varchar(255) NULL,
  `year_registered` int NULL,
  `country_of_origin` varchar(100) NULL,
  `parent_varieties` json NULL,
  `distinctive_features` text NULL,
  `morphology` json NULL,
  `dominant_molecules` json NULL,
  `molecular_profile` json NULL,
  `olfactive_description` text NULL,
  `olfactive_notes` json NULL,
  `yield_per_hectare` varchar(50) NULL,
  `essential_oil_yield` varchar(50) NULL,
  `harvest_period` varchar(100) NULL,
  `optimal_harvest_stage` varchar(100) NULL,
  `commercial_availability` enum('widely_available','limited','rare','research_only','extinct','unknown') NULL DEFAULT 'unknown',
  `suppliers` json NULL,
  `notes` text NULL,
  `references` json NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `conservation_status` enum('critical','endangered','vulnerable','near_threatened','stable','data_deficient','unknown') NULL DEFAULT 'unknown',
  `conservation_notes` text NULL,
  `threat_factors` json NULL,
  `conservation_efforts` text NULL,
  `last_assessment_date` timestamp NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `variety_id` (`variety_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NULL,
  `family` varchar(100) NULL,
  `category` enum('aromatique','tabac','cannabis','resine','bois','fleur','racine','autre') NOT NULL,
  `material_type` enum('plante_vasculaire','mousse_lichen','champignon','algue','animal','micro_organisme','huile_essentielle','absolue','concrete','co2_extrait','oleoresine','resine_brute','teinture','infusion','macerat','beurre_vegetal','cire','hydrolat','graine_seche','fruit_sec','ecorce','racine_rhizome','bois_copeaux','mousse_lichen_mat','secretion_animale','accord_naturel','synthetique_pur','semi_synthetique','isole_naturel','autre_mat') NULL,
  `plant_part` enum('fleur','feuille','fruit','zeste','graine','arille','ecorce','bois','racine','rhizome','bulbe','resine','feuille_tige','plante_entiere','thalle','champignon','autre') NULL,
  `origin` varchar(255) NULL,
  `habitat` text NULL,
  `olfactive_signature` text NULL,
  `dominant_molecules` text NULL,
  `chemotypes` text NULL,
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition') NULL,
  `traditional_use` text NULL,
  `absorbe_use` text NULL,
  `botanical_states` json NULL,
  `notes` text NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `kingdom` varchar(50) NULL DEFAULT 'Plantae',
  `division` varchar(100) NULL,
  `class` varchar(100) NULL,
  `order_name` varchar(100) NULL,
  `genus` varchar(100) NULL,
  `species` varchar(100) NULL,
  `subspecies` varchar(100) NULL,
  `morphology` json NULL,
  `life_cycle` enum('annual','biennial','perennial','variable') NULL DEFAULT 'perennial',
  `growth_conditions` json NULL,
  `harvest_period` varchar(100) NULL,
  `optimal_harvest_stage` varchar(100) NULL,
  `yield_per_hectare` varchar(100) NULL,
  `essential_oil_yield` varchar(50) NULL,
  `storage_duration` varchar(100) NULL,
  `storage_conditions` text NULL,
  `certifications` json NULL,
  `cites_appendix` enum('I','II','III','NONE','UNKNOWN') NULL,
  `conservation_notes` text NULL,
  `threat_factors` json NULL,
  `sustainable_alternatives` text NULL,
  `last_assessment_year` int NULL,
  `historical_status` varchar(32) NULL,
  `conservation_status` enum('EX','EW','CR','EN','VU','NT','LC','DD','NE') NULL DEFAULT 'NE',
  `latitude` decimal(10,7) NULL,
  `longitude` decimal(10,7) NULL,
  `latitude_min` decimal(10,7) NULL,
  `latitude_max` decimal(10,7) NULL,
  `altitude_min` int NULL,
  `altitude_max` int NULL,
  `koppen_zone` varchar(10) NULL,
  `koppen_description` varchar(100) NULL,
  `precipitation_min` int NULL,
  `precipitation_max` int NULL,
  `temperature_min` int NULL,
  `temperature_max` int NULL,
  `status` enum('draft','pending','validated','rejected') NULL DEFAULT 'validated',
  `validation_status` enum('brouillon','en_revision','valide','rejete') NULL DEFAULT 'valide',
  `validated_by` int NULL,
  `validated_at` timestamp NULL,
  `contributor_id` int NULL,
  `therapeutic_properties` json NULL,
  `ethnobotanical_uses` json NULL,
  `historical_significance` text NULL,
  `synonyms` json NULL,
  `author_citation` varchar(255) NULL,
  `gbif_id` varchar(50) NULL,
  `itis_id` varchar(50) NULL,
  `pow_id` varchar(50) NULL,
  `ncbi_tax_id` varchar(20) NULL,
  `wikidata_qid` varchar(20) NULL,
  `europeana_id` varchar(255) NULL,
  `wikidata_enriched_at` timestamp NULL,
  `gbif_occurrence_count` int NULL,
  `gbif_countries` json NULL,
  `gbif_enriched_at` timestamp NULL,
  `iucn_id` varchar(20) NULL,
  `iucn_enriched_at` timestamp NULL,
  `rdf_type` varchar(255) NULL,
  `dwc_taxon_rank` varchar(50) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `projets_artistiques` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `code` varchar(50) NULL,
  `type` enum('terrain','installation','performance','exposition','collaboration','recherche','autre') NOT NULL,
  `lieu` varchar(255) NULL,
  `altitude` int NULL,
  `date_debut` timestamp NULL,
  `date_fin` timestamp NULL,
  `description` text NULL,
  `contexte` text NULL,
  `odeur_dominante` text NULL,
  `activation` text NULL,
  `documentation` text NULL,
  `couches_activees` text NULL,
  `statut` enum('planifie','en_cours','realise','archive') NOT NULL DEFAULT 'planifie',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `protocol_steps` (
  `id` int NOT NULL AUTO_INCREMENT,
  `protocol_id` int NOT NULL,
  `step_number` int NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `duration` varchar(100) NULL,
  `temperature` varchar(50) NULL,
  `humidity` varchar(50) NULL,
  `equipment` varchar(255) NULL,
  `notes` text NULL,
  `checkpoints` json NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `prototype_chemical_families` (
  `prototypeId` int NOT NULL,
  `chemicalFamilyId` int NOT NULL,
  `dominance` enum('primary','secondary','tertiary') NULL DEFAULT 'secondary',
  PRIMARY KEY (`prototypeId`, `chemicalFamilyId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `prototype_laboratoire` (
  `prototypeId` int NOT NULL,
  `laboratoireId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `prototype_molecules` (
  `prototypeId` int NOT NULL,
  `moleculeId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `prototypes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `emoji` varchar(10) NULL,
  `conceptualAxis` text NULL,
  `sensoryForm` text NULL,
  `olfactiveFamily` text NULL,
  `preferredSupport` varchar(100) NULL,
  `keyEmotion` text NULL,
  `overview` text NULL,
  `composition` text NULL,
  `conceptualReflection` text NULL,
  `installation` text NULL,
  `technicalDevelopment` text NULL,
  `theoreticalScope` text NULL,
  `color` varchar(20) NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `prototypes_code_unique` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_extraction_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `extraction_method_id` int NOT NULL,
  `is_key_finding` tinyint(1) NULL DEFAULT 0,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pub_extraction` (`publication_id`, `extraction_method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_methods` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `method_id` int NOT NULL,
  `is_primary` tinyint(1) NULL DEFAULT 0,
  `notes` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pub_method` (`publication_id`, `method_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `relationship_type` enum('studies','mentions','analyzes','synthesizes') NULL DEFAULT 'mentions',
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_link` (`publication_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `study_type` enum('source','product','analyte','reference') NULL DEFAULT 'analyte',
  `notes` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pub_molecule` (`publication_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_researchers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `researcher_id` int NOT NULL,
  `role` enum('lead','corresponding','co-author') NULL DEFAULT 'co-author',
  `author_order` int NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pub_researcher` (`publication_id`, `researcher_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `publication_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `publication_id` int NOT NULL,
  `transformation_id` int NOT NULL,
  `is_key_finding` tinyint(1) NULL DEFAULT 0,
  `notes` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pub_transformation` (`publication_id`, `transformation_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrazines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `chemical_formula` varchar(50) NOT NULL,
  `molecular_weight` decimal(10,2) NULL,
  `structure` text NULL,
  `odor_profile` text NULL,
  `odor_threshold` decimal(20,10) NULL,
  `volatility` varchar(100) NULL,
  `boiling_point` decimal(10,2) NULL,
  `melting_point` decimal(10,2) NULL,
  `stability` text NULL,
  `tobacco_contribution` text NULL,
  `volcanic_profile` text NULL,
  `tobacco_varieties_containing` text NULL,
  `perfumery_potential` text NULL,
  `pyrolysis_transformations` text NULL,
  `source_references` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrfume_datasets` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `display_name` varchar(200) NOT NULL,
  `author` varchar(200) NULL,
  `year` int NULL,
  `description` text NULL,
  `molecule_count` int NULL DEFAULT 0,
  `matched_count` int NULL DEFAULT 0,
  `source_url` varchar(500) NULL,
  `citation` text NULL,
  `license` varchar(50) NULL DEFAULT 'MIT',
  `import_status` enum('pending','importing','completed','error') NULL DEFAULT 'pending',
  `last_imported_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrfume_embeddings` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `embedding_type` enum('morgan','mordred','olfactory_profile_v1') NOT NULL,
  `embedding_vector` json NOT NULL,
  `dimensions` int NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `metadata` json NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrfume_ifra_restrictions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `restriction_type` varchar(50) NULL,
  `max_concentration` float NULL,
  `application_category` varchar(100) NULL,
  `ifra_amendment` varchar(20) NULL,
  `notes` text NULL,
  `source_url` varchar(500) NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrfume_molecule_mapping` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `pyrfume_cid` int NOT NULL,
  `match_method` enum('cid','cas','smiles','name') NOT NULL,
  `confidence` float NULL DEFAULT 1,
  `pyrfume_name` varchar(500) NULL,
  `pyrfume_smiles` text NULL,
  `pyrfume_iupac` text NULL,
  `pyrfume_mw` float NULL,
  `matched_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrfume_olfactory_descriptors` (
  `id` int NOT NULL AUTO_INCREMENT,
  `molecule_id` int NOT NULL,
  `dataset` varchar(50) NOT NULL,
  `descriptor` varchar(200) NOT NULL,
  `value` float NULL,
  `raw_value` text NULL,
  `source_url` varchar(500) NULL,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `pyrolysis_transformations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_molecule` varchar(255) NOT NULL,
  `product_molecule` varchar(255) NOT NULL,
  `temperature_range` varchar(50) NULL,
  `mechanism` varchar(100) NULL,
  `toxicity_level` enum('low','moderate','high','very_high') NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `raw_material_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `raw_material_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) NULL,
  `is_signature` int NULL DEFAULT 0,
  `variability` varchar(50) NULL,
  `notes` text NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `raw_material_plants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `raw_material_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `part_used` varchar(100) NULL,
  `extraction_yield` decimal(5,2) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_rm_plant` (`raw_material_id`, `plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `raw_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `material_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `latin_name` varchar(255) NULL,
  `category` enum('huile_essentielle','absolue','concrete','resinoid','teinture','co2_extract','hydrolat','beurre','cire','oleoresine','infusion','maceration','distillat','accord_olfactif','molecule_isolee','matiere_animale','autre') NOT NULL,
  `plant_id` int NULL,
  `plant_part` enum('fleur','feuille','tige','racine','ecorce','bois','resine','graine','fruit','zeste','plante_entiere','bourgeon','autre') NULL,
  `terroir_id` int NULL,
  `origin_country` varchar(100) NULL,
  `origin_region` varchar(255) NULL,
  `extraction_method_id` int NULL,
  `extraction_yield` decimal(5,3) NULL,
  `extraction_notes` text NULL,
  `olfactive_family` enum('floral','boise','agrume','epice','herbace','balsamique','musque','animal','vert','fruité','marin','terreux','fumé','gourmand','aromatique','autre') NULL,
  `olfactive_profile` text NULL,
  `top_notes` text NULL,
  `heart_notes` text NULL,
  `base_notes` text NULL,
  `intensity` int NULL,
  `tenacity` int NULL,
  `dominant_molecules` json NULL,
  `quality` enum('conventionnel','bio','sauvage','biodynamique','aop','igp','fair_trade') NULL,
  `certifications` json NULL,
  `ifra_category` varchar(50) NULL,
  `max_usage_level` decimal(5,2) NULL,
  `restrictions` text NULL,
  `allergens` json NULL,
  `price_range` enum('economique','standard','premium','luxe','rare') NULL,
  `availability` enum('disponible','saisonnier','rare','en_rupture','discontinue') NULL,
  `suppliers` json NULL,
  `usage_notes` text NULL,
  `blending_tips` text NULL,
  `synergies` json NULL,
  `image_url` varchar(500) NULL,
  `refs` json NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `references` json NULL,
  `thermal_volatility` int NULL,
  `thermal_survival` int NULL,
  `thermal_transformation` int NULL,
  `thermal_smoke_harmony` int NULL,
  `thermal_irritant_risk` int NULL,
  `thermal_tri` int NULL,
  `thermal_sai` int NULL,
  `thermal_hpi` int NULL,
  `thermal_fate` varchar(150) NULL,
  `thermal_best_mode` varchar(100) NULL,
  `thermal_constellation` varchar(100) NULL,
  `absorbe_class_family` varchar(100) NULL,
  `absorbe_typical_odor` text NULL,
  `absorbe_behavior_water` text NULL,
  `absorbe_behavior_fat` text NULL,
  `absorbe_key_metrics` text NULL,
  `absorbe_formulation_lever` text NULL,
  `absorbe_measurement` text NULL,
  `absorbe_combustion_relevance` text NULL,
  `absorbe_dilution_range` varchar(100) NULL,
  `absorbe_risk_notes` text NULL,
  `absorbe_sources` text NULL,
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `material_id` (`material_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recette_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `proportion` int NULL,
  `role` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_recette_molecule` (`recette_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recette_raw_materials` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `raw_material_id` int NOT NULL,
  `role` enum('base','coeur','tete','fixateur','modificateur','autre') NULL DEFAULT 'autre',
  `dosage` decimal(8,3) NULL,
  `dosage_unit` varchar(20) NULL DEFAULT 'g',
  `percentage` decimal(5,2) NULL,
  `notes` text NULL,
  `sort_order` int NULL DEFAULT 0,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rrm_unique_link` (`recette_id`, `raw_material_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `recette_tabac_associations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `tabac_id` int NOT NULL,
  `compatibility` int NOT NULL,
  `proportion` varchar(50) NULL,
  `synergies` text NULL,
  `notes` text NULL,
  `recommended` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_recette_tabac` (`recette_id`, `tabac_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `category` enum('tabac','resine','resine_cbd','cone','parfum','encens','extrait') NOT NULL,
  `familyId` int NULL,
  `accordId` int NULL,
  `tabacId` int NULL,
  `civilisationId` int NULL,
  `formula` text NULL,
  `protocol` text NULL,
  `intensity` int NULL,
  `stability` enum('low','medium','high') NULL,
  `combustionTemperature` int NULL,
  `maturationTime` int NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `description` text NULL,
  `ingredients` text NULL,
  `notes` text NULL,
  `texture` varchar(100) NULL,
  `costEstimate` int NULL,
  `productionTime` int NULL,
  `status` enum('experimental','testing','validated','production') NULL DEFAULT 'experimental',
  `notes_tete` text NULL,
  `notes_coeur` text NULL,
  `notes_fond` text NULL,
  `duree_tete_min` int NULL DEFAULT 15,
  `duree_coeur_min` int NULL DEFAULT 45,
  `duree_fond_min` int NULL DEFAULT 120,
  `parent_recette_id` int NULL,
  `gamme` varchar(100) NULL,
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recettes_formules_reference` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `formule_reference_name` varchar(255) NOT NULL,
  `formule_reference_family` varchar(100) NOT NULL,
  `similarity_score` int NOT NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_recette_formule` (`recette_id`, `formule_reference_name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recherche_radicale` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nom` varchar(255) NOT NULL,
  `symbole` varchar(10) NULL,
  `serie` varchar(255) NOT NULL,
  `concept` text NOT NULL,
  `note_speciale` text NULL,
  `architecture` text NOT NULL,
  `effet` text NOT NULL,
  `usage_artistique` text NOT NULL,
  `themes_conceptuels` text NULL,
  `avertissement` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recipe_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recipe_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) NULL,
  `contribution_type` enum('ingredient','variant','note','image','correction') NOT NULL,
  `status` enum('pending','approved','rejected') NULL DEFAULT 'pending',
  `ingredient_name` varchar(255) NULL,
  `ingredient_quantity` varchar(100) NULL,
  `ingredient_unit` varchar(50) NULL,
  `ingredient_notes` text NULL,
  `variant_name` varchar(255) NULL,
  `variant_description` text NULL,
  `image_url` text NULL,
  `image_caption` varchar(500) NULL,
  `note_content` text NULL,
  `note_category` varchar(100) NULL,
  `description` text NULL,
  `bibliography_refs` text NULL,
  `admin_notes` text NULL,
  `reviewed_by` varchar(255) NULL,
  `reviewed_at` timestamp NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `recipe_versions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `version` varchar(50) NOT NULL,
  `changes` text NULL,
  `formula` text NULL,
  `protocol` text NULL,
  `author` varchar(255) NULL,
  `status` enum('draft','testing','validated','production','archived') NULL DEFAULT 'draft',
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `reference_citations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `citing_id` int NOT NULL,
  `cited_id` int NOT NULL,
  `citation_type` enum('direct','indirect','methodological','theoretical','data','critique','support','comparison') NULL DEFAULT 'direct',
  `context` text NULL,
  `page_number` varchar(50) NULL,
  `notes` text NULL,
  `weight` int NULL DEFAULT 1,
  `verified` tinyint(1) NULL DEFAULT 0,
  `verified_by` int NULL,
  `verified_at` timestamp NULL,
  `added_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_reference_citation` (`citing_id`, `cited_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `reference_entity_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `entity_type` enum('leaf_economy','molecule','recette','plant','prototype','tradition','terroir','supplier') NOT NULL,
  `entity_id` int NOT NULL,
  `link_type` enum('documents','mentions','analyzes','conserves','reconstructs','sources','validates','contextualizes') NULL DEFAULT 'documents',
  `relevance_score` int NULL DEFAULT 50,
  `notes` text NULL,
  `context` text NULL,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_ref_entity_link` (`reference_id`, `entity_type`, `entity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `reference_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `note_type` enum('summary','critique','quote','methodology','connection','idea','question','todo','general') NULL DEFAULT 'general',
  `title` varchar(255) NULL,
  `content` text NOT NULL,
  `page_number` varchar(50) NULL,
  `importance` enum('low','medium','high','critical') NULL DEFAULT 'medium',
  `is_resolved` tinyint(1) NULL DEFAULT 0,
  `created_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `reference_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `category` enum('theme','method','source_type','region','period','material','discipline','project','custom') NULL DEFAULT 'custom',
  `description` text NULL,
  `color` varchar(20) NULL DEFAULT '#6b7280',
  `parent_id` int NULL,
  `usage_count` int NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ref_tag_slug_idx` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `regions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) NOT NULL,
  `country` varchar(100) NULL,
  `continent` enum('africa','asia','europe','north_america','south_america','oceania','global') NULL,
  `description` text NULL,
  `climate` varchar(100) NULL,
  `latitude` decimal(10,7) NULL,
  `longitude` decimal(10,7) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(20) NOT NULL,
  `code` varchar(10) NOT NULL,
  `name` varchar(255) NOT NULL,
  `subtitle` varchar(255) NULL,
  `short_name` varchar(50) NOT NULL,
  `emoji` varchar(10) NOT NULL,
  `description` text NOT NULL,
  `objectives` text NULL,
  `methodology` text NULL,
  `key_topics` text NULL,
  `color` varchar(20) NOT NULL,
  `icon_name` varchar(50) NULL,
  `sort_order` int NOT NULL DEFAULT 0,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `start_date` timestamp NULL,
  `target_end_date` timestamp NULL,
  `actual_end_date` timestamp NULL,
  `progress_percent` int NULL DEFAULT 0,
  `icon` varchar(50) NULL,
  `parent_axis_id` int NULL,
  `tags` json NULL,
  `created_by` int NULL,
  `category` enum('fondamental','applique','experimental','theorique','historique','ethnographique','technique') NULL DEFAULT 'fondamental',
  `status` enum('planifie','en_cours','pause','termine','archive') NULL DEFAULT 'planifie',
  `priority` enum('haute','moyenne','basse') NULL DEFAULT 'moyenne',
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  `mesh_id` varchar(20) NULL,
  `unesco_code` varchar(20) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `research_axis_code_idx` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_axes_innovants` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(50) NOT NULL,
  `title_fr` varchar(300) NOT NULL,
  `title_en` varchar(300) NULL,
  `description_fr` text NULL,
  `description_en` text NULL,
  `methodologies` json NULL,
  `target_species` json NULL,
  `partnerships` json NULL,
  `kpis` json NULL,
  `priority_level` enum('critical','high','medium','low') NULL DEFAULT 'medium',
  `status` enum('active','planned','completed','paused') NULL DEFAULT 'planned',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `axis_code` (`axis_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_axis_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_id` varchar(100) NOT NULL,
  `slug` varchar(200) NOT NULL,
  `title_fr` varchar(500) NOT NULL,
  `title_en` varchar(500) NOT NULL,
  `novelty_tagline` text NULL,
  `description_fr` text NULL,
  `description_en` text NULL,
  `ui_module` varchar(200) NULL,
  `core_entities` varchar(500) NULL,
  `kpis` varchar(500) NULL,
  `default_filters_json` json NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `axis_id` (`axis_id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_claims` (
  `id` int NOT NULL AUTO_INCREMENT,
  `claimId` varchar(255) NULL,
  `claim` text NOT NULL,
  `claimType` varchar(100) NULL,
  `status` varchar(50) NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `claimId` (`claimId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_content` (
  `id` int NOT NULL AUTO_INCREMENT,
  `content_id` varchar(50) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `axis_id` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `content_type` enum('axis_overview','research_note','case_study','protocol','glossary') NOT NULL,
  `lang` varchar(10) NULL DEFAULT 'fr',
  `status` enum('draft','published','archived') NULL DEFAULT 'draft',
  `file_path` varchar(500) NULL,
  `evidence_level` enum('confirmed','probable','hypothetical') NULL DEFAULT 'hypothetical',
  `tags` json NULL,
  `regions` json NULL,
  `content` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `content_id` (`content_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_edges` (
  `id` int NOT NULL AUTO_INCREMENT,
  `from_type` varchar(50) NOT NULL,
  `from_id` varchar(50) NOT NULL,
  `to_type` varchar(50) NOT NULL,
  `to_id` varchar(50) NOT NULL,
  `edge_type` varchar(50) NOT NULL,
  `weight` decimal(5,2) NULL DEFAULT 1.00,
  `confidence` decimal(3,2) NULL DEFAULT 0.50,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_entries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_code` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `slug` varchar(500) NOT NULL,
  `summary` text NULL,
  `content` text NOT NULL,
  `entry_type` enum('note','synthesis','experiment','observation','hypothesis','discovery','review','methodology','protocol','analysis') NOT NULL DEFAULT 'note',
  `status` enum('draft','in_progress','completed','archived') NOT NULL DEFAULT 'draft',
  `primary_axis_id` int NOT NULL,
  `importance` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  `is_public` tinyint(1) NOT NULL DEFAULT 0,
  `is_pinned` tinyint(1) NOT NULL DEFAULT 0,
  `research_date` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `axis_id` int NOT NULL DEFAULT 0,
  `entry_date` timestamp NULL,
  `attachments` json NULL,
  `bibliography_ids` json NULL,
  `linked_molecule_ids` json NULL,
  `linked_plant_ids` json NULL,
  `linked_recette_ids` json NULL,
  `linked_prototype_ids` json NULL,
  `tags` json NULL,
  `sort_order` int NULL DEFAULT 0,
  `created_by` int NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `idx_research_entries_code` (`entry_code`),
  UNIQUE KEY `research_entry_slug_idx` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_entry_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `axis_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `entry_axes_unique` (`entry_id`, `axis_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_entry_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `source_id` int NOT NULL,
  `citation_context` text NULL,
  `page_reference` varchar(100) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `entry_sources_unique` (`entry_id`, `source_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_entry_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_id` int NOT NULL,
  `tag_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `entry_tags_unique` (`entry_id`, `tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `short_name` varchar(100) NULL,
  `city` varchar(100) NULL,
  `state` varchar(100) NULL,
  `country` varchar(100) NOT NULL,
  `institution_type` enum('university','national_lab','research_institute','government','industry','independent','other') NULL DEFAULT 'other',
  `department` varchar(255) NULL,
  `research_group` varchar(255) NULL,
  `research_focus` json NULL,
  `total_citations` int NULL DEFAULT 0,
  `publication_count` int NULL DEFAULT 0,
  `website` varchar(500) NULL,
  `description` text NULL,
  `key_contributions` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_publications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ref_code` varchar(50) NOT NULL,
  `title` varchar(500) NOT NULL,
  `authors` text NOT NULL,
  `lead_author` varchar(255) NULL,
  `year` int NOT NULL,
  `journal` varchar(255) NULL,
  `volume` varchar(50) NULL,
  `pages` varchar(50) NULL,
  `doi` varchar(255) NULL,
  `pmc_id` varchar(50) NULL,
  `citations` int NULL DEFAULT 0,
  `citations_date` timestamp NULL,
  `research_focus` enum('pyrolysis','combustion','vaporization','terpene_degradation','cannabinoid_degradation','smoke_characterization','analytical_methods','taxonomy','other') NULL DEFAULT 'other',
  `subject_matter` enum('cannabis','tobacco','both','terpenes','general') NULL DEFAULT 'general',
  `temperature_min` int NULL,
  `temperature_max` int NULL,
  `temperature_range` varchar(100) NULL,
  `analytes` json NULL,
  `sample_types` json NULL,
  `key_findings` text NULL,
  `advantages` json NULL,
  `limitations` json NULL,
  `abstract` text NULL,
  `url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `ref_code` (`ref_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_sources` (
  `id` int NOT NULL AUTO_INCREMENT,
  `sourceId` varchar(255) NULL,
  `reference` text NOT NULL,
  `quality` varchar(50) NULL,
  `status` varchar(50) NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sourceId` (`sourceId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_tags` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `slug` varchar(100) NOT NULL,
  `description` text NULL,
  `color` varchar(20) NULL,
  `category` enum('topic','method','material','region','period','emotion','molecule','plant','technology','other') NOT NULL DEFAULT 'topic',
  `usage_count` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `research_tag_name_idx` (`name`),
  UNIQUE KEY `research_tag_slug_idx` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `research_timeline` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `quarter` varchar(10) NOT NULL,
  `year` int NOT NULL,
  `quarterNumber` int NOT NULL,
  `phase` enum('foundation','development','expansion','consolidation','innovation') NOT NULL,
  `category` enum('research','formulation','testing','documentation','infrastructure','collaboration') NOT NULL,
  `status` enum('planned','in_progress','completed','delayed') NOT NULL DEFAULT 'planned',
  `priority` enum('low','medium','high','critical') NOT NULL DEFAULT 'medium',
  `deliverables` text NULL,
  `dependencies` text NULL,
  `progress` int NOT NULL DEFAULT 0,
  `startDate` varchar(10) NULL,
  `endDate` varchar(10) NULL,
  `completedDate` varchar(10) NULL,
  `notes` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `researcher_institutions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `researcher_id` int NOT NULL,
  `institution_id` int NOT NULL,
  `is_primary` tinyint(1) NULL DEFAULT 1,
  `start_year` int NULL,
  `end_year` int NULL,
  `position` varchar(255) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_researcher_institution` (`researcher_id`, `institution_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `researchers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `first_name` varchar(100) NULL,
  `last_name` varchar(100) NULL,
  `status` enum('active','inactive','retired','industry','unknown') NULL DEFAULT 'unknown',
  `status_details` varchar(255) NULL,
  `research_focus` json NULL,
  `expertise_domains` json NULL,
  `total_citations` int NULL DEFAULT 0,
  `publication_count` int NULL DEFAULT 0,
  `h_index` int NULL,
  `awards` json NULL,
  `email` varchar(255) NULL,
  `orcid` varchar(50) NULL,
  `google_scholar` varchar(255) NULL,
  `research_gate` varchar(255) NULL,
  `bio` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `sample_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NULL,
  `description` text NULL,
  `url` varchar(500) NOT NULL,
  `file_key` varchar(255) NOT NULL,
  `file_name` varchar(255) NULL,
  `mime_type` varchar(100) NULL,
  `file_size` int NULL,
  `width` int NULL,
  `height` int NULL,
  `leaf_economy_id` int NULL,
  `plant_id` int NULL,
  `category` enum('echantillon','extraction','analyse','terrain','equipement','autre') NULL DEFAULT 'echantillon',
  `tags` json NULL,
  `captured_at` timestamp NULL,
  `location` varchar(255) NULL,
  `photographer` varchar(255) NULL,
  `uploaded_by` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sort_order` int NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `saved_formulas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `radar_profile` json NOT NULL,
  `suggestions` json NOT NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `scent_blends` (
  `id` int NOT NULL AUTO_INCREMENT,
  `blend_id` varchar(50) NOT NULL,
  `climate_axis` enum('vent','bois','peau','disparition') NOT NULL,
  `intended_medium` enum('parfum','encens','espace') NOT NULL,
  `concept` varchar(255) NULL,
  `materials` json NULL,
  `safety_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `blend_id` (`blend_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `seasonal_variations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `season` enum('printemps','ete','automne','hiver') NOT NULL,
  `harvest_period` varchar(100) NULL,
  `temperature_range` varchar(50) NULL,
  `humidity_range` varchar(50) NULL,
  `notes` text NULL,
  `key_molecules` json NULL,
  `yield_modifier` decimal(4,2) NULL DEFAULT 1.00,
  `quality_score` int NULL,
  `extraction_notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `sensory_scales` (
  `id` int NOT NULL AUTO_INCREMENT,
  `type` enum('axis','family') NOT NULL,
  `name` varchar(255) NOT NULL,
  `description` text NULL,
  `scale` varchar(50) NULL,
  `order` int NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `shared_collections` (
  `id` int NOT NULL AUTO_INCREMENT,
  `token` varchar(64) NOT NULL,
  `title` varchar(255) NOT NULL,
  `description` text NULL,
  `molecule_ids` text NOT NULL,
  `creator_id` int NOT NULL,
  `expires_at` timestamp NOT NULL,
  `view_count` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `token` (`token`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `situated_smells` (
  `id` int NOT NULL AUTO_INCREMENT,
  `poetic_name` varchar(255) NOT NULL,
  `location` varchar(255) NOT NULL,
  `date` timestamp NOT NULL,
  `weather` varchar(255) NULL,
  `support` text NULL,
  `immediate_impression` text NULL,
  `triggered_memory` text NULL,
  `recreatable` enum('yes','no','maybe') NULL DEFAULT 'maybe',
  `linked_field_archive_id` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `soil_analyses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_name` varchar(200) NOT NULL,
  `country` varchar(100) NULL,
  `region` varchar(100) NULL,
  `soil_type` varchar(100) NULL,
  `soil_classification` varchar(200) NULL,
  `ph_level` decimal(3,1) NULL,
  `organic_matter_percent` decimal(5,2) NULL,
  `nitrogen_content` varchar(100) NULL,
  `phosphorus_content` varchar(100) NULL,
  `potassium_content` varchar(100) NULL,
  `calcium_content` varchar(100) NULL,
  `magnesium_content` varchar(100) NULL,
  `iron_content` varchar(100) NULL,
  `drainage_quality` varchar(100) NULL,
  `water_retention` varchar(100) NULL,
  `altitude_meters` int NULL,
  `climate_type` varchar(100) NULL,
  `annual_rainfall_mm` int NULL,
  `temperature_range` varchar(100) NULL,
  `impact_on_tobacco` text NULL,
  `aromatic_influence` text NULL,
  `comparison_notes` text NULL,
  `source_references` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `source_article_nez` (
  `id` int NOT NULL AUTO_INCREMENT,
  `source_id` varchar(100) NOT NULL,
  `url` varchar(1000) NOT NULL,
  `title` varchar(500) NOT NULL,
  `lang` enum('fr','en') NOT NULL,
  `published_at` date NULL,
  `author` varchar(300) NULL,
  `categories` varchar(500) NULL,
  `themes` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `source_id` (`source_id`),
  UNIQUE KEY `url` (`url`(768))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `sparql_cache` (
  `id` int NOT NULL AUTO_INCREMENT,
  `query_hash` varchar(64) NOT NULL,
  `query_text` text NOT NULL,
  `query_type` varchar(20) NOT NULL DEFAULT 'SELECT',
  `results_json` text NOT NULL,
  `result_count` int NOT NULL DEFAULT 0,
  `execution_time_ms` int NULL,
  `hit_count` int NOT NULL DEFAULT 0,
  `expires_at` timestamp NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_accessed_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sparql_cache_hash_idx` (`query_hash`),
  UNIQUE KEY `sparql_cache_query_hash_unique` (`query_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `sparql_saved_queries` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `sparql_query` text NOT NULL,
  `notes` text NULL,
  `tags` varchar(500) NULL,
  `category` varchar(50) NOT NULL DEFAULT 'free',
  `endpoint` varchar(50) NOT NULL DEFAULT 'wikidata',
  `linked_entity_type` varchar(20) NULL,
  `linked_entity_id` int NULL,
  `linked_entity_name` varchar(255) NULL,
  `injected_qid` varchar(20) NULL,
  `last_result_count` int NULL,
  `last_execution_ms` int NULL,
  `execution_count` int NOT NULL DEFAULT 0,
  `is_favorite` int NOT NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `last_executed_at` timestamp NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `story_elements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `storyline_id` int NOT NULL,
  `entity_type` varchar(30) NOT NULL,
  `entity_id` int NOT NULL,
  `role_in_story` varchar(30) NULL DEFAULT 'context',
  `narrative_note` text NULL,
  `sequence_order` int NULL DEFAULT 0,
  `created_at` bigint NOT NULL DEFAULT 0,
  `odeuropa_level` varchar(20) NULL DEFAULT 'olfactory',
  `narrative_axis` varchar(50) NULL,
  `skos_concept` varchar(100) NULL,
  `connects_to_element_id` int NULL,
  `connection_type` varchar(50) NULL,
  `odeuropa_note` text NULL,
  `image_url` varchar(500) NULL,
  `europeana_id` varchar(200) NULL,
  `image_caption` text NULL,
  `image_source` varchar(200) NULL,
  `smellscape_description` text NULL,
  `sensory_experience` text NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `storylines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `title` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `subtitle` varchar(500) NULL,
  `description` text NULL,
  `narrative_axis` varchar(50) NULL DEFAULT 'autre',
  `period_label` varchar(100) NULL,
  `period_start_year` int NULL,
  `period_end_year` int NULL,
  `geographic_scope` varchar(255) NULL,
  `status` varchar(20) NULL DEFAULT 'draft',
  `cover_image_url` varchar(500) NULL,
  `wikidata_id` varchar(50) NULL,
  `created_at` bigint NOT NULL DEFAULT 0,
  `updated_at` bigint NOT NULL DEFAULT 0,
  `odeuropa_story_type` varchar(50) NULL,
  `smellscape_description` text NULL,
  `sensory_experience` text NULL,
  `cross_storyline_ids` text NULL,
  `lat` decimal(10,6) NULL,
  `lng` decimal(10,6) NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `supplier_alternative_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `supplier_id` int NOT NULL,
  `alternative_id` int NOT NULL,
  `product_name` varchar(255) NULL,
  `product_code` varchar(100) NULL,
  `price_range` varchar(100) NULL,
  `availability_status` enum('in_stock','limited_stock','on_demand','seasonal','out_of_stock') NULL DEFAULT 'in_stock',
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `supplier_alt_link_unique` (`supplier_id`, `alternative_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `sustainable_alternatives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `threatened_plant_id` int NOT NULL,
  `threatened_plant_name` varchar(255) NOT NULL,
  `alternative_plant_id` int NULL,
  `alternative_name` varchar(255) NOT NULL,
  `alternative_type` enum('natural_plant','cultivated','synthetic','biotechnology','blend','other') NOT NULL,
  `olfactive_similarity` enum('identical','very_similar','similar','partial','inspired','different') NULL DEFAULT 'similar',
  `olfactive_notes` text NULL,
  `availability` enum('widely_available','available','limited','rare','research_only') NULL DEFAULT 'available',
  `sustainability_score` int NULL,
  `certifications` json NULL,
  `price_comparison` enum('much_cheaper','cheaper','similar','more_expensive','much_more_expensive') NULL DEFAULT 'similar',
  `suppliers` json NULL,
  `usage_recommendations` text NULL,
  `key_molecules` json NULL,
  `references` json NULL,
  `notes` text NULL,
  `verified` tinyint(1) NULL DEFAULT 0,
  `verified_by` varchar(255) NULL,
  `verified_at` timestamp NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `tabac_id` int NULL,
  `molecule_id` int NULL,
  `famille_id` int NULL,
  `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') NOT NULL,
  `effet` text NULL,
  `notes` text NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabac_accords` (
  `tabacId` int NOT NULL,
  `accordId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabac_civilisations` (
  `tabacId` int NOT NULL,
  `civilisationId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabac_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tabac_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `concentration` decimal(10,4) NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_tabac_molecule` (`tabac_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabac_molecules` (
  `tabacId` int NOT NULL,
  `moleculeId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabac_terroir_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tabac_id` int NOT NULL,
  `terroir_id` int NOT NULL,
  `soil_ph` decimal(3,1) NULL,
  `soil_type` varchar(100) NULL,
  `nitrogen_level` varchar(50) NULL,
  `potassium_level` varchar(50) NULL,
  `climate_notes` text NULL,
  `cultivation_notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_tabac_terroir` (`tabac_id`, `terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tabacs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('blond','brun','oriental','experimental') NOT NULL,
  `origin` varchar(255) NULL,
  `aromaticProfile` text NULL,
  `intensity` int NULL,
  `idealTemperature` int NULL,
  `internalNotes` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tasting_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `recette_id` int NOT NULL,
  `version_id` int NULL,
  `taster` varchar(255) NULL,
  `date` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `freshness` int NULL,
  `depth` int NULL,
  `complexity` int NULL,
  `balance` int NULL,
  `persistence` int NULL,
  `originality` int NULL,
  `top_notes` text NULL,
  `heart_notes` text NULL,
  `base_notes` text NULL,
  `texture` varchar(100) NULL,
  `combustion_quality` int NULL,
  `impressions` text NULL,
  `improvements` text NULL,
  `createdAt` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `technical_protocols` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `slug` varchar(255) NOT NULL,
  `category` enum('extraction','maturation','roulage','nebulisation','cryo-micronisation','analyse_sensorielle','validation','autre') NULL DEFAULT 'autre',
  `objective` text NULL,
  `summary` text NULL,
  `full_content` text NULL,
  `equipment_required` json NULL,
  `estimated_cost` varchar(100) NULL,
  `duration` varchar(100) NULL,
  `difficulty_level` enum('débutant','intermédiaire','avancé','expert') NULL DEFAULT 'intermédiaire',
  `safety_notes` text NULL,
  `quality_control` text NULL,
  `steps` json NULL,
  `parameters` json NULL,
  `expected_results` text NULL,
  `troubleshooting` text NULL,
  `source_file` varchar(255) NULL,
  `related_protocol_ids` json NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `slug` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `temperature_zones` (
  `id` int NOT NULL AUTO_INCREMENT,
  `zone_name` varchar(50) NOT NULL,
  `temp_min` int NULL,
  `temp_max` int NULL,
  `description` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terp_profile_molecules` (
  `terp_profile_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage` decimal(5,2) NULL,
  `notes` text NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terp_profile_plants` (
  `terp_profile_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `notes` text NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terp_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `collection` varchar(100) NULL DEFAULT 'San Andrés · Leaf Economies',
  `type` varchar(100) NULL DEFAULT 'Formule analytique',
  `climatic_axis` enum('vent','bois','disparition','vent_bois','bois_disparition','vent_disparition','vent_bois_disparition') NOT NULL,
  `secondary_axis` enum('vent','bois','disparition','none') NULL DEFAULT 'none',
  `function` text NULL,
  `usage` enum('parfum','encens','espace','parfum_encens','parfum_espace','encens_espace','tous') NULL DEFAULT 'parfum',
  `level` varchar(50) NULL DEFAULT 'Recherche',
  `plant_sources` text NULL,
  `key_molecules` text NULL,
  `concentrate` json NULL,
  `olfactive_reading` text NULL,
  `temporality` enum('rapide','moyenne','longue','tres_courte','variable') NULL DEFAULT 'moyenne',
  `temporality_description` text NULL,
  `recommended_usage` text NULL,
  `critical_notes` text NULL,
  `connections` json NULL,
  `intensity` enum('faible','moyenne','structurelle') NULL DEFAULT 'moyenne',
  `readability` enum('abstrait','lisible','structure') NULL DEFAULT 'lisible',
  `non_identifiable` int NULL DEFAULT 0,
  `radar_vent` int NULL DEFAULT 50,
  `radar_bois` int NULL DEFAULT 50,
  `radar_disparition` int NULL DEFAULT 50,
  `radar_structure` int NULL DEFAULT 50,
  `radar_diffusion` int NULL DEFAULT 50,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terpene_comparison_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `source_type` enum('tabac','cannabis','parfum') NOT NULL,
  `source_id` int NULL,
  `source_name` varchar(255) NULL,
  `myrcene` int NULL DEFAULT 0,
  `limonene` int NULL DEFAULT 0,
  `pinene` int NULL DEFAULT 0,
  `linalool` int NULL DEFAULT 0,
  `caryophyllene` int NULL DEFAULT 0,
  `humulene` int NULL DEFAULT 0,
  `terpinolene` int NULL DEFAULT 0,
  `ocimene` int NULL DEFAULT 0,
  `bisabolol` int NULL DEFAULT 0,
  `geraniol` int NULL DEFAULT 0,
  `additional_terpenes` json NULL,
  `dominant_note` varchar(100) NULL,
  `olfactive_description` text NULL,
  `aromatic_bridges` json NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terpene_synergies` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terpene1_id` int NOT NULL,
  `terpene2_id` int NOT NULL,
  `compatibility_score` int NOT NULL DEFAULT 50,
  `synergy_notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_pair` (`terpene1_id`, `terpene2_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terroir_contributions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` int NOT NULL,
  `user_id` varchar(255) NOT NULL,
  `user_name` varchar(255) NULL,
  `contribution_type` enum('image','plant_link','note','production_data','history') NOT NULL,
  `status` enum('pending','approved','rejected') NULL DEFAULT 'pending',
  `image_url` text NULL,
  `image_caption` varchar(500) NULL,
  `plant_name` varchar(255) NULL,
  `plant_id` int NULL,
  `plant_notes` text NULL,
  `production_year` int NULL,
  `production_quantity` varchar(100) NULL,
  `production_quality` varchar(200) NULL,
  `history_period` varchar(200) NULL,
  `history_content` text NULL,
  `note_content` text NULL,
  `note_category` varchar(100) NULL,
  `description` text NULL,
  `bibliography_refs` text NULL,
  `admin_notes` text NULL,
  `reviewed_by` varchar(255) NULL,
  `reviewed_at` timestamp NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terroir_specialties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` int NOT NULL,
  `plant_id` int NULL,
  `raw_material_id` int NULL,
  `is_signature` int NULL DEFAULT 0,
  `importance` enum('majeure','significative','mineure','emergente') NULL,
  `annual_production` varchar(100) NULL,
  `production_trend` enum('croissante','stable','decroissante','variable') NULL,
  `quality_reputation` enum('exceptionnelle','excellente','bonne','standard') NULL,
  `unique_characteristics` text NULL,
  `historical_context` text NULL,
  `tradition_since` varchar(50) NULL,
  `economic_importance` text NULL,
  `main_buyers` json NULL,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `terroirs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `terroir_id` varchar(30) NOT NULL,
  `name` varchar(255) NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) NULL,
  `sub_region` varchar(255) NULL,
  `latitude` decimal(10,7) NULL,
  `longitude` decimal(10,7) NULL,
  `altitude` varchar(50) NULL,
  `climate_type` enum('tropical','subtropical','mediterranean','oceanic','continental','arid','semi_arid','alpine','equatorial','other') NULL,
  `avg_temperature` varchar(50) NULL,
  `annual_rainfall` varchar(50) NULL,
  `humidity` varchar(50) NULL,
  `soil_type` enum('clay','sandy','loamy','chalky','volcanic','alluvial','peaty','rocky','mixed','other') NULL,
  `soil_ph` varchar(20) NULL,
  `soil_characteristics` text NULL,
  `main_crops` json NULL,
  `production_history` text NULL,
  `annual_production` varchar(100) NULL,
  `certifications` json NULL,
  `quality_rating` enum('exceptional','excellent','good','standard','variable','unknown') NULL DEFAULT 'unknown',
  `reputation` text NULL,
  `notes` text NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `terroir_id` (`terroir_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `text_fragments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `fragment_id` varchar(50) NOT NULL,
  `manuscript_id` varchar(50) NOT NULL,
  `language` varchar(100) NULL,
  `original_text` text NULL,
  `translation_fr` text NULL,
  `translation_en` text NULL,
  `entities` json NULL,
  `evidence_level` enum('confirmed','probable','hypothetical') NULL DEFAULT 'hypothetical',
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fragment_id` (`fragment_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `thematic_axes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `axis_code` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `meta_axis` enum('meta_a','meta_b','meta_c','other') NOT NULL,
  `description` text NULL,
  `output_types` text NULL,
  `color` varchar(20) NULL DEFAULT '#6366f1',
  `icon` varchar(50) NULL,
  `display_order` int NULL DEFAULT 0,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `thematic_axis_code_idx` (`axis_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tissue_culture_lines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `line_id` varchar(50) NOT NULL,
  `plant_latin_name` varchar(255) NOT NULL,
  `origin` varchar(255) NULL,
  `method` enum('meristem','callus','somatic_embryo','protoplast','other') NULL DEFAULT 'meristem',
  `status` enum('active','dormant','cryopreserved','lost','distributed') NULL DEFAULT 'active',
  `storage` enum('in_vitro','-20C','-80C','LN2','field') NULL DEFAULT 'in_vitro',
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX4_CONSERVATION_BIOTECH',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `line_id` (`line_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_additives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `scientific_name` varchar(255) NULL,
  `category` varchar(100) NULL,
  `type` varchar(100) NULL,
  `origin` text NULL,
  `form` varchar(255) NULL,
  `usage_type` varchar(255) NULL,
  `concentration` varchar(100) NULL,
  `main_function` text NULL,
  `aromatic_profile` json NULL,
  `tobacco_influence` json NULL,
  `key_molecules` json NULL,
  `perfumery_applications` json NULL,
  `regulatory_status` varchar(255) NULL,
  `toxicity` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_blends` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` varchar(100) NULL,
  `category` varchar(100) NULL,
  `origin_country` varchar(100) NULL,
  `producer` varchar(255) NULL,
  `year_created` varchar(50) NULL,
  `status` varchar(100) NULL,
  `composition` json NULL,
  `aromatic_profile` json NULL,
  `history` text NULL,
  `reputation` text NULL,
  `perfumery_potential` varchar(100) NULL,
  `storytelling` text NULL,
  `availability` varchar(100) NULL,
  `originality_score` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_cannabis_accord_recettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accord_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `relation_type` varchar(50) NULL DEFAULT 'inspired_by',
  `relevance_score` decimal(3,2) NULL DEFAULT 0.80,
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_accord_recette` (`accord_id`, `recette_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_cannabis_accords` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` enum('tobacco_only','cannabis_only','tobacco_cannabis_blend','tobacco_cannabis_layered','tobacco_cannabis_sequential') NOT NULL,
  `region` varchar(255) NULL,
  `cultural_context` varchar(100) NULL,
  `description` text NULL,
  `components` json NULL,
  `preparation_protocol` text NULL,
  `consumption_method` varchar(100) NULL,
  `aroma_profile` text NULL,
  `effect_profile` text NULL,
  `historical_documentation` text NULL,
  `modern_practices` text NULL,
  `chemical_interactions` text NULL,
  `therapeutic_claims` text NULL,
  `legal_status` varchar(100) NULL,
  `source_references` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_cigarettes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `brand_name` varchar(200) NOT NULL,
  `alternate_names` varchar(255) NULL,
  `origin_country` varchar(100) NULL,
  `origin_city` varchar(100) NULL,
  `manufacturer` varchar(200) NULL,
  `creation_year` int NULL,
  `discontinuation_year` int NULL,
  `status` enum('active','discontinued','rare','unknown') NULL DEFAULT 'unknown',
  `format` varchar(100) NULL,
  `has_filter` tinyint(1) NULL DEFAULT 1,
  `tobacco_blend` text NULL,
  `aromatic_intensity` int NULL,
  `aromatic_character` text NULL,
  `dominant_notes` text NULL,
  `secondary_notes` text NULL,
  `perfumery_potential_score` decimal(3,1) NULL,
  `perfumery_applications` text NULL,
  `perfumery_approach` text NULL,
  `historical_price` varchar(100) NULL,
  `historical_notes` text NULL,
  `cultural_significance` text NULL,
  `region_category` enum('soviet','oriental','chinese','european','american','other') NULL DEFAULT 'other',
  `source_references` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_compounds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `compound_name` varchar(200) NOT NULL,
  `cas_number` varchar(50) NULL,
  `chemical_class` varchar(100) NULL,
  `category` varchar(100) NULL,
  `landrace_source` varchar(100) NULL,
  `concentration_ppm` decimal(10,4) NULL,
  `concentration_percent` decimal(10,6) NULL,
  `is_new_tobacco_isolate` tinyint(1) NULL DEFAULT 0,
  `aromatic_notes` text NULL,
  `perfumery_relevance` text NULL,
  `biosynthetic_pathway` varchar(100) NULL,
  `related_molecule_id` int NULL,
  `source_reference` varchar(255) NULL,
  `data_certainty` enum('confirmed','hypothetical','estimated') NULL DEFAULT 'hypothetical',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_extinct_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `alternative_names` json NULL,
  `status` varchar(100) NULL,
  `extinction_year` varchar(50) NULL,
  `origin_country` varchar(100) NULL,
  `region` varchar(255) NULL,
  `history` json NULL,
  `genomics` json NULL,
  `botanical_characteristics` json NULL,
  `aromatic_profile` json NULL,
  `molecular_composition` json NULL,
  `perfumery_potential` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_formula_installations` (
  `tobaccoFormulaId` int NOT NULL,
  `installationId` int NOT NULL,
  PRIMARY KEY (`tobaccoFormulaId`, `installationId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_formulas` (
  `id` int NOT NULL AUTO_INCREMENT,
  `code` varchar(20) NOT NULL,
  `name` varchar(255) NOT NULL,
  `olfactiveFamily` varchar(255) NULL,
  `inspiration` text NULL,
  `composition` text NULL,
  `procedure` text NULL,
  `cureConditions` text NULL,
  `observations` text NULL,
  `suggestedUse` text NULL,
  `effect` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_hybrids` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `type` varchar(100) NULL,
  `parent_1` varchar(255) NULL,
  `parent_2` varchar(255) NULL,
  `development_year` varchar(50) NULL,
  `country` varchar(100) NULL,
  `selection_objective` text NULL,
  `agronomic_characteristics` json NULL,
  `aromatic_profile` json NULL,
  `perfumery_potential` varchar(100) NULL,
  `availability` varchar(100) NULL,
  `originality_score` int NULL,
  `storytelling` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_landraces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(100) NOT NULL,
  `alternate_names` varchar(255) NULL,
  `country` varchar(100) NULL,
  `region` varchar(100) NULL,
  `terroir_description` text NULL,
  `species` varchar(100) NULL DEFAULT 'Nicotiana tabacum',
  `genetic_origin` text NULL,
  `creation_period` varchar(100) NULL,
  `status` enum('active','rare','endangered','extinct','unknown') NULL DEFAULT 'unknown',
  `rarity_score` int NULL,
  `aromatic_profile` text NULL,
  `aromatic_intensity` int NULL,
  `dominant_notes` text NULL,
  `secondary_notes` text NULL,
  `indoles_ppm` decimal(10,2) NULL,
  `terpenes_floraux_ppm` decimal(10,2) NULL,
  `lactones_ppm` decimal(10,2) NULL,
  `molecular_profile_type` enum('cuir-animal','floral-mielle','cremeux-gourmand','mixte','unknown') NULL DEFAULT 'unknown',
  `data_certainty` enum('confirmed','hypothetical','estimated') NULL DEFAULT 'hypothetical',
  `perfumery_potential_score` decimal(3,1) NULL,
  `perfumery_applications` text NULL,
  `cultivation_notes` text NULL,
  `curing_method` varchar(100) NULL,
  `historical_notes` text NULL,
  `source_references` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tobacco_varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `variety_type` varchar(100) NULL,
  `origin` varchar(255) NULL,
  `supplier` varchar(255) NULL,
  `technical_notes` text NULL,
  `olfactive_profile` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tps_gene_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tps_gene_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `relationship_type` enum('primary_product','secondary_product','intermediate','derivative') NOT NULL DEFAULT 'primary_product',
  `yield_percentage` decimal(5,2) NULL,
  `confidence` enum('high','medium','low') NULL DEFAULT 'medium',
  `evidence_type` enum('experimental','computational','literature','inferred') NULL DEFAULT 'literature',
  `source_reference` text NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `confidence_level` varchar(50) NULL DEFAULT 'inferred',
  `evidence_source` text NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_tps_gene_molecule` (`tps_gene_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tps_genes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `subfamily` varchar(50) NULL,
  `product_class` enum('hemiterpene','monoterpene','sesquiterpene','diterpene') NOT NULL,
  `main_product` varchar(255) NULL,
  `olfactory_notes` text NULL,
  `pathway` enum('MEP','MVA','both') NULL DEFAULT 'both',
  `regulation_factors` text NULL,
  `expression_conditions` text NULL,
  `source_reference` varchar(500) NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `tps_molecule_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tps_gene_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `link_type` enum('direct_product','precursor','derivative','related') NULL DEFAULT 'direct_product',
  `confidence` enum('confirmed','probable','hypothetical') NULL DEFAULT 'probable',
  `notes` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_link` (`tps_gene_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `trade_routes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `route_id` varchar(50) NOT NULL,
  `name` varchar(255) NOT NULL,
  `time_start` int NULL,
  `time_end` int NULL,
  `nodes` json NULL,
  `materials` json NULL,
  `notes` text NULL,
  `sources` json NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX2_ETHNOBOTANY_COMP',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `route_id` (`route_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `traditions_olfactives` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `region` varchar(255) NULL,
  `symbolicMaterials` text NULL,
  `signatureAccordId` int NULL,
  `longDescription` text NULL,
  `temporality` enum('archaic','antique','medieval','abyssal','futuristic') NULL,
  `bibliographicReferences` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `wikidata_qid` varchar(20) NULL,
  `wikidata_enriched_at` timestamp NULL,
  `europeana_entity_id` varchar(100) NULL,
  `getty_aat_id` varchar(50) NULL,
  `getty_aat_label` varchar(200) NULL,
  `getty_enriched_at` timestamp NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `transformation_recipe_impacts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `transformation_id` int NOT NULL,
  `recette_id` int NOT NULL,
  `impact_type` enum('major','moderate','minor','trace') NOT NULL DEFAULT 'moderate',
  `impact_description` text NULL,
  `olfactory_contribution` text NULL,
  `percentage_contribution` decimal(5,2) NULL,
  `temperature_range` varchar(100) NULL,
  `notes` text NULL,
  `source_reference` text NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_transformation_recipe` (`transformation_id`, `recette_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `user_favorites` (
  `id` int NOT NULL AUTO_INCREMENT,
  `user_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_user_molecule` (`user_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `user_notes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entity_type` varchar(50) NOT NULL,
  `entity_id` int NOT NULL,
  `content` text NOT NULL,
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) NOT NULL,
  `name` text NULL,
  `email` varchar(320) NULL,
  `loginMethod` varchar(64) NULL,
  `role` enum('user','admin') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_openId_unique` (`openId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `v3_reference_tag_links` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reference_id` int NOT NULL,
  `tag_id` int NOT NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_v3_ref_tag` (`reference_id`, `tag_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `v3_references` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entry_key` varchar(100) NOT NULL,
  `entry_type` enum('article','book','chapter','thesis','conference_paper','report','website','web_entry','news','preprint','dataset','software','misc') NOT NULL DEFAULT 'article',
  `title` varchar(500) NOT NULL,
  `authors` text NULL,
  `year` int NULL,
  `container_title` varchar(255) NULL,
  `publisher` varchar(255) NULL,
  `doi` varchar(100) NULL,
  `isbn` varchar(20) NULL,
  `url` varchar(500) NULL,
  `axis_primary_id` int NULL,
  `axis_primary_code` varchar(100) NULL,
  `axes_secondary` json NULL,
  `notes` text NULL,
  `user_notes` text NULL,
  `tags` json NULL,
  `read_status` enum('unread','reading','read','to_review') NULL DEFAULT 'unread',
  `relevance_score` int NULL DEFAULT 50,
  `imported_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `pack_version` varchar(10) NULL DEFAULT 'v3',
  `wikidata_qid` varchar(20) NULL,
  `rdf_type` varchar(255) NULL,
  `deprecated_at` timestamp NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `v3_ref_entry_key_idx` (`entry_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `varieties` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `code` varchar(50) NULL,
  `plant_id` int NULL,
  `region_id` int NULL,
  `type` enum('cultivar','landrace','hybrid','wild','heirloom','experimental') NULL DEFAULT 'cultivar',
  `genetic_lineage` text NULL,
  `chemotype` varchar(100) NULL,
  `dominant_compounds` text NULL,
  `thc_content` decimal(5,2) NULL,
  `cbd_content` decimal(5,2) NULL,
  `terpene_profile` json NULL,
  `aromatic_profile` text NULL,
  `conservation_status` enum('common','rare','endangered','extinct','unknown') NULL DEFAULT 'unknown',
  `historical_notes` text NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_variety_code` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `variety_genealogy` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` int NOT NULL,
  `parent_variety_id` int NOT NULL,
  `relationship_type` enum('parent','hybrid','clone','mutation') NOT NULL DEFAULT 'parent',
  `cross_date` int NULL,
  `breeder` varchar(255) NULL,
  `notes` text NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `variety_historical_records` (
  `id` int NOT NULL AUTO_INCREMENT,
  `record_id` varchar(30) NOT NULL,
  `variety_id` int NOT NULL,
  `record_type` enum('botanical_description','trade_record','agricultural_manual','pharmacopoeia','herbarium_specimen','artistic_depiction','travel_account','scientific_paper','patent','oral_tradition','other') NOT NULL,
  `date_created` varchar(100) NULL,
  `year_estimate` int NULL,
  `location` varchar(255) NULL,
  `country` varchar(100) NULL,
  `region` varchar(255) NULL,
  `title` varchar(500) NOT NULL,
  `author` varchar(255) NULL,
  `content` text NULL,
  `original_language` varchar(50) NULL,
  `historical_name` varchar(255) NULL,
  `synonyms` json NULL,
  `description_excerpt` text NULL,
  `mentioned_characteristics` json NULL,
  `authenticity_level` enum('original','copy','transcription','reconstruction') NOT NULL DEFAULT 'transcription',
  `reliability_score` int NULL,
  `source_url` varchar(500) NULL,
  `archive_location` varchar(255) NULL,
  `catalog_number` varchar(100) NULL,
  `image_url` varchar(500) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `record_id` (`record_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `variety_images` (
  `id` int NOT NULL AUTO_INCREMENT,
  `genus` varchar(100) NOT NULL,
  `species` varchar(100) NOT NULL,
  `cultivar` varchar(100) NULL,
  `imageType` enum('leaf','flower','fruit','whole_plant','other') NOT NULL DEFAULT 'other',
  `file_key` varchar(500) NOT NULL,
  `file_url` varchar(1000) NOT NULL,
  `file_name` varchar(255) NOT NULL,
  `mime_type` varchar(100) NOT NULL,
  `file_size` int NULL,
  `description` text NULL,
  `source` varchar(255) NULL,
  `source_url` varchar(1000) NULL,
  `attribution` varchar(255) NULL,
  `plant_id` int NULL,
  `terroir_id` int NULL,
  `terroir_name` varchar(255) NULL,
  `quality` enum('low','medium','high','excellent') NULL DEFAULT 'medium',
  `is_verified` tinyint(1) NOT NULL DEFAULT 0,
  `uploaded_by` varchar(255) NULL,
  `verified_by` varchar(255) NULL,
  `verified_at` datetime NULL,
  `created_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` datetime NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  `sort_order` int NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `variety_molecular_profiles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `profile_id` varchar(30) NOT NULL,
  `variety_id` int NOT NULL,
  `historical_period` enum('prehistoric','ancient','medieval','renaissance','enlightenment','industrial','modern','contemporary') NOT NULL,
  `year_estimate` int NULL,
  `year_range_start` int NULL,
  `year_range_end` int NULL,
  `source_type` enum('archaeological','historical_text','herbarium','genetic_analysis','reconstruction','contemporary_sample') NOT NULL,
  `source_description` text NULL,
  `source_references` json NULL,
  `molecular_composition` json NULL,
  `terpene_profile` json NULL,
  `olfactive_description` text NULL,
  `olfactive_notes` json NULL,
  `confidence_level` enum('confirmed','probable','hypothetical','speculative') NOT NULL DEFAULT 'probable',
  `modern_comparison_notes` text NULL,
  `divergence_score` int NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `profile_id` (`profile_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `variety_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variety_id` int NOT NULL,
  `molecule_id` int NOT NULL,
  `percentage_min` decimal(5,2) NULL,
  `percentage_max` decimal(5,2) NULL,
  `average_percentage` decimal(5,2) NULL,
  `notes` text NULL,
  `source` varchar(255) NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `unique_variety_molecule` (`variety_id`, `molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `verified_suppliers` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(255) NOT NULL,
  `company_type` enum('producer','cooperative','distributor','laboratory','biotechnology','artisan','other') NOT NULL,
  `country` varchar(100) NOT NULL,
  `region` varchar(255) NULL,
  `address` text NULL,
  `website` varchar(500) NULL,
  `email` varchar(255) NULL,
  `phone` varchar(50) NULL,
  `contact_person` varchar(255) NULL,
  `certifications` json NULL,
  `specialties` json NULL,
  `sustainable_practices` text NULL,
  `sustainability_rating` int NULL,
  `quality_rating` int NULL,
  `reliability_rating` int NULL,
  `minimum_order_quantity` varchar(100) NULL,
  `lead_time` varchar(100) NULL,
  `payment_terms` varchar(255) NULL,
  `ships_to` json NULL,
  `verified` tinyint(1) NULL DEFAULT 0,
  `verified_by` varchar(255) NULL,
  `verified_at` timestamp NULL,
  `last_contact_date` timestamp NULL,
  `notes` text NULL,
  `supplier_references` json NULL,
  `created_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `volcanique` (
  `id` int NOT NULL AUTO_INCREMENT,
  `variation` varchar(255) NOT NULL,
  `type` enum('basalte_chaud','basalte_froid','vapeur','soufre','poussiere_tectonique','magma_blanc','pierre_poreuse') NOT NULL,
  `description` text NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `volcanique_experimental_accords` (
  `volcaniqueId` int NOT NULL,
  `experimentalAccordId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `volcanique_molecules` (
  `volcaniqueId` int NOT NULL,
  `moleculeId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `volcanique_recettes` (
  `volcaniqueId` int NOT NULL,
  `recetteId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `volcanique_tabacs` (
  `volcaniqueId` int NOT NULL,
  `tabacId` int NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

CREATE TABLE `vr_scenes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `scene_id` varchar(50) NOT NULL,
  `title` varchar(255) NOT NULL,
  `era` varchar(100) NULL,
  `location` varchar(255) NULL,
  `assets` json NULL,
  `scent_cues` json NULL,
  `hardware` varchar(255) NULL,
  `notes` text NULL,
  `axis_id` varchar(50) NULL DEFAULT 'AX5_IMMERSIVE_DEMOCRAT',
  `created_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` timestamp NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `scene_id` (`scene_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

SET FOREIGN_KEY_CHECKS=1;
