-- PERFUMUM, lot N2 (identités) : les tables du nettoyage par fusion.
--
-- Trois tables nouvelles, aucune table existante modifiée. Le fichier se rejoue
-- sans effet (CREATE TABLE IF NOT EXISTS). Retour arrière :
-- 2026-12-15-lot-n2-identites-retour.sql.
--
-- À jouer sur TiDB AVANT les scripts de deploy/nettoyage/n2-*.mjs
-- (docs/RAPPORT-LOT-N2.md, marche à suivre).

-- Une fusion : la fiche absorbée (absorbe_id) a été retirée de sa table après
-- que toutes ses références ont été redirigées vers la fiche gardée
-- (garde_id). Lue par la redirection permanente des anciennes adresses
-- (/plantes/<absorbée> → /plantes/<gardée>) et par l'application de LOTUS.
-- Une fiche n'est absorbée qu'une fois.
CREATE TABLE IF NOT EXISTS `fusions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `table_nom` varchar(64) NOT NULL,
  `garde_id` int NOT NULL,
  `absorbe_id` int NOT NULL,
  `raison` text NOT NULL,
  `origine` varchar(100) NOT NULL,
  `fusionne_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `fusions_absorbe_uq` (`table_nom`, `absorbe_id`),
  KEY `fusions_garde_idx` (`table_nom`, `garde_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- L'identifiant donné à une fiche créée par le nettoyage, sous la clé des
-- décisions (E01 à E18 : les fiches d'espèce). Les scripts et l'application
-- de LOTUS lisent les clés à travers cette table.
CREATE TABLE IF NOT EXISTS `nettoyage_cles` (
  `cle` varchar(20) NOT NULL,
  `table_nom` varchar(64) NOT NULL,
  `ligne_id` int NOT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`cle`),
  KEY `nettoyage_cles_ligne_idx` (`table_nom`, `ligne_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- Une plante rattachée à sa fiche d'espèce : une variété (« variete_de ») ou
-- une matière première tirée de la plante (« matiere_de »). Une plante n'a
-- qu'un rattachement. Chaque matière garde sa propre composition : le
-- rattachement ne recopie aucun couple.
CREATE TABLE IF NOT EXISTS `plante_rattachements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `plant_id` int NOT NULL,
  `espece_id` int NOT NULL,
  `type` varchar(20) NOT NULL,
  `raison` text DEFAULT NULL,
  `origine` varchar(100) NOT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `plante_rattachements_plante_uq` (`plant_id`),
  KEY `plante_rattachements_espece_idx` (`espece_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;
