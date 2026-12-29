-- PERFUMUM, lot V1 (29.12) : un seul vocabulaire pour le projet.
--
-- Quatre tables nouvelles, vides ; aucune table existante n'est touchée. Les
-- trois glossaires (glossary, glossary_terms, perfumum_glossary) restent tels
-- quels. deploy/glossaire/v1-ecrire.mjs les remplit d'après le fichier que Ted a
-- décidé ligne par ligne.
--
-- À jouer sur TiDB AVANT le déploiement du code du lot V1. Le fichier se rejoue
-- sans effet (« IF NOT EXISTS »). Retour : 2026-12-30-lot-v1-vocabulaire-retour.sql.
--
-- Ces tables ne sont pas dans la vue relations : un concept est une notion, pas
-- une fiche du site, et ses liens ne vont qu'à d'autres concepts ou à une adresse
-- externe (docs/RAPPORT-LOT-V1.md).

-- 1. Un concept : sa clé, qui ne change plus une fois donnée, et son statut.
-- Seul « publié » est public. « retiré » garde l'adresse dans l'export.
CREATE TABLE IF NOT EXISTS `concepts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cle` varchar(100) NOT NULL,
  `definition` text DEFAULT NULL,
  `definition_source` varchar(191) DEFAULT NULL,
  `note` text DEFAULT NULL,
  `categorie` varchar(100) DEFAULT NULL,
  `statut` enum('brouillon','publié','retiré') NOT NULL DEFAULT 'brouillon',
  `remplace_par` varchar(100) DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `concepts_cle_uq` (`cle`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 2. Ses libellés. langue vide : non renseignée.
CREATE TABLE IF NOT EXISTS `concept_libelles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `concept_id` int NOT NULL,
  `forme` varchar(255) NOT NULL,
  `langue` varchar(20) DEFAULT NULL,
  `genre` enum('préféré','synonyme','caché') NOT NULL,
  `source` varchar(191) DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `concept_libelles_concept_idx` (`concept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 3. Ses liens : vers un autre concept, ou vers une adresse externe entière.
-- provenance : le sigle des autres tables de liens (V, validé par Ted).
-- origine : le script qui a posé la ligne ; chacun ne retire que les siennes.
CREATE TABLE IF NOT EXISTS `concept_liens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `concept_id` int NOT NULL,
  `type` enum('plus_large','associé','alignement_exact','alignement_proche','alignement_plus_large') NOT NULL,
  `cible_concept_id` int DEFAULT NULL,
  `cible_uri` varchar(500) DEFAULT NULL,
  `provenance` enum('V','N','L','B','H','P','D') NOT NULL,
  `origine` varchar(50) NOT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `concept_liens_concept_idx` (`concept_id`),
  KEY `concept_liens_cible_idx` (`cible_concept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 4. D'où il vient : la ligne d'un des trois glossaires, et son empreinte au
-- moment de la décision.
CREATE TABLE IF NOT EXISTS `concept_origines` (
  `id` int NOT NULL AUTO_INCREMENT,
  `concept_id` int NOT NULL,
  `table_nom` varchar(64) NOT NULL,
  `ligne_id` int NOT NULL,
  `empreinte` char(40) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `concept_origines_ligne_uq` (`table_nom`, `ligne_id`),
  KEY `concept_origines_concept_idx` (`concept_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
