-- PERFUMUM, lot L3 : liens automatiques de la littérature, d'après le pilote.
--
-- Ce fichier CRÉE des tables. Il ne modifie, ne remplit ni ne supprime
-- aucune table existante. Il se rejoue sans effet (CREATE TABLE IF NOT EXISTS).
-- Retour arrière : 2026-12-12-lot-l3-liens-litterature-retour.sql (supprime
-- ces tables ET leur contenu : exporter d'abord, voir docs/RAPPORT-LOT-L3.md).
--
-- À jouer APRÈS la migration du lot L2 (2026-12-11-lot-l2-sources-de-ted.sql) :
-- le code du lot L3 archive dans archive_valeurs, créée par le lot L2.
--
-- Syntaxe commune à MySQL 8 et à TiDB 8.5. Aucune clé étrangère vers une
-- table existante (bibliography_entries, plants, molecules, plant_molecules) :
-- une suppression par l'administration ne doit ni échouer à cause de ces
-- tables, ni les vider en cascade.
--
-- Le schéma Drizzle correspondant : drizzle/schema-modules/litterature.ts
-- (server/litterature-migration.test.ts compare les deux).

-- Un lot : une écriture d'ensemble (application de LOTUS, enregistrement des
-- candidats d'une entité, passage de la file, retrait), ou une lecture de
-- LOTUS dans Wikidata. Ses comptes, son coût, qui l'a lancé et quand.
CREATE TABLE IF NOT EXISTS `litterature_lots` (
  `id` int NOT NULL AUTO_INCREMENT,
  `nature` varchar(30) NOT NULL,
  `methode` char(1) DEFAULT NULL,
  `entite_type` varchar(20) DEFAULT NULL,
  `entite_id` int DEFAULT NULL,
  `etat` varchar(20) NOT NULL,
  `comptes` json DEFAULT NULL,
  `cout_usd` decimal(10,4) NOT NULL DEFAULT '0.0000',
  `appels_openalex` int NOT NULL DEFAULT '0',
  `note` text DEFAULT NULL,
  `cree_par` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `fini_le` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `litterature_lots_nature_idx` (`nature`, `cree_le`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Le journal d'un lot, ligne par ligne.
CREATE TABLE IF NOT EXISTS `litterature_lot_journal` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lot_id` int NOT NULL,
  `rang` int NOT NULL,
  `action` varchar(30) NOT NULL,
  `objet` varchar(30) NOT NULL,
  `cle` varchar(191) DEFAULT NULL,
  `detail` text DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `litterature_lot_journal_lot_idx` (`lot_id`, `rang`),
  CONSTRAINT `litterature_lot_journal_lot_fk` FOREIGN KEY (`lot_id`) REFERENCES `litterature_lots` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Un lien entre une entité et une fiche de bibliography_entries, posé par une
-- méthode du pilote. Entité : « couple » (méthode A : entite_id = la plante,
-- entite_id2 = la molécule), « plante », « molecule » ou « axe » (entite_id2
-- vaut alors 0). Relation : « rapporte la présence » (A), « mentionne » (B, C),
-- « suggestion » (E) ; jamais « démontre ». Statut : automatique, proposé,
-- validé, rejeté, ou retiré (par « Retirer les liens d'un lot », archivé
-- d'abord). Un seul lien par entité, fiche et méthode.
CREATE TABLE IF NOT EXISTS `litterature_liens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entite_type` varchar(20) NOT NULL,
  `entite_id` int NOT NULL,
  `entite_id2` int NOT NULL DEFAULT '0',
  `bibliography_entry_id` int NOT NULL,
  `methode` char(1) NOT NULL,
  `source` varchar(20) NOT NULL,
  `relation` varchar(30) NOT NULL,
  `extrait` text DEFAULT NULL,
  `position` varchar(60) DEFAULT NULL,
  `autres_entites` text DEFAULT NULL,
  `acces_ouvert` tinyint(1) DEFAULT NULL,
  `licence` varchar(100) DEFAULT NULL,
  `plant_id` int DEFAULT NULL,
  `molecule_id` int DEFAULT NULL,
  `couple_cree` tinyint(1) NOT NULL DEFAULT '0',
  `reference_wikidata` varchar(20) DEFAULT NULL,
  `statut` varchar(20) NOT NULL,
  `motif` varchar(100) DEFAULT NULL,
  `detail` text DEFAULT NULL,
  `lot_id` int NOT NULL,
  `cout_usd` decimal(10,6) NOT NULL DEFAULT '0.000000',
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NULL DEFAULT NULL,
  `modifie_par` int DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_liens_uq` (`entite_type`, `entite_id`, `entite_id2`, `bibliography_entry_id`, `methode`),
  KEY `litterature_liens_entite_idx` (`entite_type`, `entite_id`, `statut`),
  KEY `litterature_liens_plante_idx` (`plant_id`, `methode`),
  KEY `litterature_liens_molecule_idx` (`molecule_id`, `methode`),
  KEY `litterature_liens_fiche_idx` (`bibliography_entry_id`),
  KEY `litterature_liens_lot_idx` (`lot_id`),
  KEY `litterature_liens_methode_idx` (`methode`, `statut`),
  CONSTRAINT `litterature_liens_lot_fk` FOREIGN KEY (`lot_id`) REFERENCES `litterature_lots` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Provenance d'une fiche de bibliography_entries créée par le lot L3 pour un
-- article trouvé dont le DOI manquait à la base. Ses métadonnées viennent
-- d'OpenAlex : elle est publique (elle n'est pas dans entrees_notion).
CREATE TABLE IF NOT EXISTS `litterature_fiches` (
  `id` int NOT NULL AUTO_INCREMENT,
  `bibliography_entry_id` int NOT NULL,
  `methode` char(1) NOT NULL,
  `lot_id` int NOT NULL,
  `doi` varchar(100) DEFAULT NULL,
  `openalex_id` varchar(20) DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_fiches_entree_uq` (`bibliography_entry_id`),
  KEY `litterature_fiches_lot_idx` (`lot_id`),
  CONSTRAINT `litterature_fiches_lot_fk` FOREIGN KEY (`lot_id`) REFERENCES `litterature_lots` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Lecture de LOTUS dans Wikidata, plante par plante (méthode A en masse) :
-- une ligne par plante lue, pour qu'une lecture interrompue reprenne où elle
-- s'est arrêtée. Ce n'est qu'une lecture : rien n'est écrit dans les données
-- du site avant « Appliquer ».
CREATE TABLE IF NOT EXISTS `litterature_lotus_lectures` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lot_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `plante_qid` varchar(20) NOT NULL,
  `etat` varchar(20) NOT NULL,
  `enonces` int NOT NULL DEFAULT '0',
  `erreur` varchar(500) DEFAULT NULL,
  `lu_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_lotus_lectures_uq` (`lot_id`, `plant_id`),
  CONSTRAINT `litterature_lotus_lectures_lot_fk` FOREIGN KEY (`lot_id`) REFERENCES `litterature_lots` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Les énoncés P703 lus (composé trouvé dans la plante, avec sa référence)
-- que l'on a pu rapprocher d'une molécule de la base (par identifiant Wikidata,
-- puis par InChIKey). Les autres ne sont que comptés (litterature_lotus_lectures).
CREATE TABLE IF NOT EXISTS `litterature_lotus_enonces` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lot_id` int NOT NULL,
  `plant_id` int NOT NULL,
  `compose_qid` varchar(20) NOT NULL,
  `compose_nom` varchar(255) DEFAULT NULL,
  `inchikey` varchar(30) DEFAULT NULL,
  `reference_qid` varchar(20) NOT NULL DEFAULT '',
  `doi` varchar(100) DEFAULT NULL,
  `titre` varchar(500) DEFAULT NULL,
  `annee` int DEFAULT NULL,
  `molecule_id` int NOT NULL,
  `rapproche_par` varchar(30) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_lotus_enonces_uq` (`lot_id`, `plant_id`, `compose_qid`, `reference_qid`, `molecule_id`),
  KEY `litterature_lotus_enonces_molecule_idx` (`lot_id`, `molecule_id`),
  CONSTRAINT `litterature_lotus_enonces_lot_fk` FOREIGN KEY (`lot_id`) REFERENCES `litterature_lots` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- La file quotidienne des méthodes B, C et E : une entité par ligne, dans
-- l'ordre de rang ; l'origine dit d'où vient l'ordre (consultations, liste
-- donnée par Ted, ajout à la main).
CREATE TABLE IF NOT EXISTS `litterature_file` (
  `id` int NOT NULL AUTO_INCREMENT,
  `entite_type` varchar(20) NOT NULL,
  `entite_id` int NOT NULL,
  `rang` int NOT NULL,
  `origine` varchar(30) NOT NULL,
  `etat` varchar(20) NOT NULL DEFAULT 'en attente',
  `lot_id` int DEFAULT NULL,
  `cout_usd` decimal(10,4) NOT NULL DEFAULT '0.0000',
  `note` varchar(500) DEFAULT NULL,
  `ajoute_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `traite_le` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_file_entite_uq` (`entite_type`, `entite_id`),
  KEY `litterature_file_rang_idx` (`etat`, `rang`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Réglages : budget quotidien de la file, mode de chaque méthode
-- (« automatique » ou « proposé »). Une valeur absente prend celle du code.
CREATE TABLE IF NOT EXISTS `litterature_reglages` (
  `cle` varchar(64) NOT NULL,
  `valeur` varchar(255) NOT NULL,
  `modifie_par` int DEFAULT NULL,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`cle`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Contrôle par échantillon : le jugement de Ted sur un lien automatique.
CREATE TABLE IF NOT EXISTS `litterature_jugements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `lien_id` int NOT NULL,
  `methode` char(1) NOT NULL,
  `juste` tinyint(1) NOT NULL,
  `note` varchar(500) DEFAULT NULL,
  `juge_par` int DEFAULT NULL,
  `juge_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `litterature_jugements_lien_uq` (`lien_id`),
  KEY `litterature_jugements_methode_idx` (`methode`),
  CONSTRAINT `litterature_jugements_lien_fk` FOREIGN KEY (`lien_id`) REFERENCES `litterature_liens` (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
