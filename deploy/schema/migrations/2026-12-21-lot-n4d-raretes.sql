-- PERFUMUM, lot N4d (21.12) : l'import des notes Notion restantes ; les fiches
-- RAR et leurs mentions de molécules.
--
-- Deux tables nouvelles et la vue relations recréée avec une branche de plus ;
-- aucune donnée écrite. L'import des sources de Ted (format
-- « perfumum-lot-notion/2 », server/sources/import.ts) les remplit quand Ted
-- applique son paquet.
--
-- À jouer sur TiDB AVANT le déploiement du code du lot N4d (docs/RAPPORT-LOT-N4.md,
-- section N4d). Après la migration du lot N4 (2026-12-20-lot-n4-relations.sql),
-- dont elle reprend la vue. Le fichier se rejoue sans effet (« IF NOT EXISTS »,
-- « CREATE OR REPLACE ») : si un passage s'arrête au milieu, le relancer en
-- entier. Retour arrière : 2026-12-21-lot-n4d-raretes-retour.sql.
--
-- Aucune clé étrangère vers les tables du site (comme au lot L2) : ce qui désigne
-- une fiche est dans deploy/nettoyage/references.json (aromatic_rarity_id →
-- aromatic_rarities, molecule_id → molecules), que lisent le contrôle d'intégrité
-- et les fusions.

-- 1. Les mentions de molécules d'une fiche RAR, tirées des notes de Ted : la
-- molécule reliée (molecule_id) quand le paquet la donne et qu'elle existe,
-- sinon le nom écrit seul (« à relier »). Provenance N : écrit par Ted. Table
-- réservée à l'administration, comme les énoncés.
CREATE TABLE IF NOT EXISTS `rarete_molecules` (
  `id` int NOT NULL AUTO_INCREMENT,
  `cle` varchar(191) NOT NULL,
  `aromatic_rarity_id` int NOT NULL,
  `molecule_id` int DEFAULT NULL,
  `molecule_texte` varchar(500) DEFAULT NULL,
  `marqueur_brut` text DEFAULT NULL,
  `type` varchar(100) DEFAULT NULL,
  `commentaire` text DEFAULT NULL,
  `a_regarder` text DEFAULT NULL,
  `etiquettes` json DEFAULT NULL,
  `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'N',
  `import_id` int DEFAULT NULL,
  `cree_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `modifie_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `rarete_molecules_cle_uq` (`cle`),
  KEY `rarete_molecules_rarete_idx` (`aromatic_rarity_id`),
  KEY `rarete_molecules_molecule_idx` (`molecule_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 2. Les fiches RAR cachées du site public, sur le modèle de plantes_masquees
-- (lot N3d) : une fiche créée par l'import, dont seuls le nom et les molécules
-- mentionnées sont connus, reste hors des réponses publiques (« fiche à
-- compléter ») tant que Ted ne l'a pas complétée. L'administration la voit.
CREATE TABLE IF NOT EXISTS `raretes_masquees` (
  `aromatic_rarity_id` int NOT NULL,
  `raison` text NOT NULL,
  `origine` varchar(100) NOT NULL,
  `masquee_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`aromatic_rarity_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- 3. La vue des relations du lot N4, avec une branche de plus à la fin : une
-- fiche RAR « mentionne » une molécule, pour chaque mention reliée. Les autres
-- branches sont celles de 2026-12-20-lot-n4-relations.sql, inchangées. Une
-- mention est une note de Ted (N) : relations.voisins ne la montre qu'à
-- l'administration.
CREATE OR REPLACE VIEW `relations` (`a_type`, `a_id`, `relation`, `b_type`, `b_id`, `provenance`, `statut`, `preuve_type`, `preuve_id`, `table_origine`, `ligne_origine`) AS
SELECT 'plante', t.`plant_id`, 'contient', 'molécule', t.`molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'plant_molecules', CONCAT(t.`plant_id`, '-', t.`molecule_id`)
  FROM `plant_molecules` t
UNION ALL
SELECT 'plante', t.`entite_id`, 'contient', 'molécule', t.`entite_id2`,
       IF(t.`statut` = 'validé', 'V', 'L'),
       IF(t.`statut` = 'validé', 'validé', 'lu dans une source'),
       'article', t.`bibliography_entry_id`, 'litterature_liens', CAST(t.`id` AS CHAR)
  FROM `litterature_liens` t
 WHERE t.`entite_type` = 'couple' AND t.`statut` IN ('automatique', 'validé')
UNION ALL
SELECT 'recette', t.`recette_id`, 'contient', 'molécule', t.`molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecules_recettes', CAST(t.`id` AS CHAR)
  FROM `molecules_recettes` t
UNION ALL
SELECT 'recette', t.`recette_id`, 'contient', 'matière', t.`raw_material_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'recette_raw_materials', CAST(t.`id` AS CHAR)
  FROM `recette_raw_materials` t
UNION ALL
SELECT 'matière', t.`id`, 'issue_de', 'plante', t.`plant_id`,
       'B', 'présent dans la base',
       NULL, NULL, 'raw_materials', CAST(t.`id` AS CHAR)
  FROM `raw_materials` t
 WHERE t.`plant_id` IS NOT NULL
UNION ALL
SELECT 'plante', t.`plant_id`, CAST(t.`type` AS CHAR(20)) COLLATE utf8mb4_bin, 'plante', t.`espece_id`,
       'B', 'présent dans la base',
       NULL, NULL, 'plante_rattachements', CAST(t.`id` AS CHAR)
  FROM `plante_rattachements` t
UNION ALL
SELECT 'tabac', t.`tabac_id`, 'contient', 'molécule', t.`molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'tabac_molecule_links', CAST(t.`id` AS CHAR)
  FROM `tabac_molecule_links` t
UNION ALL
SELECT 'article', t.`bibliography_id`, 'traite_de',
       CASE CAST(t.`entity_type` AS CHAR(20))
         WHEN 'molecule' THEN 'molécule' WHEN 'plant' THEN 'plante' WHEN 'recette' THEN 'recette'
         WHEN 'raw_material' THEN 'matière' WHEN 'variety' THEN 'variété' WHEN 'terroir' THEN 'terroir'
         WHEN 'region' THEN 'région' WHEN 'accord' THEN 'accord' WHEN 'civilization' THEN 'civilisation'
         ELSE CAST(t.`entity_type` AS CHAR(20)) END,
       t.`entity_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'bibliography_entity_links', CAST(t.`id` AS CHAR)
  FROM `bibliography_entity_links` t
UNION ALL
SELECT 'article', IF(t.`relation_type` = 'is_cited_by', t.`target_id`, t.`source_id`), 'cite', 'article', IF(t.`relation_type` = 'is_cited_by', t.`source_id`, t.`target_id`),
       'B', 'présent dans la base',
       NULL, NULL, 'bibliography_cross_citations', CAST(t.`id` AS CHAR)
  FROM `bibliography_cross_citations` t
 WHERE t.`target_id` IS NOT NULL AND t.`relation_type` IN ('cites', 'is_cited_by')
UNION ALL
SELECT 'molécule', t.`molecule1_id`, 'synergie', 'molécule', t.`molecule2_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecule_synergies', CAST(t.`id` AS CHAR)
  FROM `molecule_synergies` t
UNION ALL
SELECT 'molécule', t.`molecule1_id`, 'interaction', 'molécule', t.`molecule2_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecular_interactions', CAST(t.`id` AS CHAR)
  FROM `molecular_interactions` t
 WHERE t.`molecule1_id` IS NOT NULL AND t.`molecule2_id` IS NOT NULL AND t.`molecule1_id` <> t.`molecule2_id`
UNION ALL
SELECT 'molécule', t.`molecule1_id`, 'interaction', 'molécule', t.`molecule3_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecular_interactions', CAST(t.`id` AS CHAR)
  FROM `molecular_interactions` t
 WHERE t.`molecule1_id` IS NOT NULL AND t.`molecule3_id` IS NOT NULL AND t.`molecule1_id` <> t.`molecule3_id`
UNION ALL
SELECT 'molécule', t.`molecule2_id`, 'interaction', 'molécule', t.`molecule3_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecular_interactions', CAST(t.`id` AS CHAR)
  FROM `molecular_interactions` t
 WHERE t.`molecule2_id` IS NOT NULL AND t.`molecule3_id` IS NOT NULL AND t.`molecule2_id` <> t.`molecule3_id`
UNION ALL
SELECT 'molécule', t.`source_molecule_id`, 'se_transforme_en', 'molécule', t.`product_molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'molecular_transformations', CAST(t.`id` AS CHAR)
  FROM `molecular_transformations` t
 WHERE t.`source_molecule_id` IS NOT NULL AND t.`product_molecule_id` IS NOT NULL
UNION ALL
SELECT 'molécule', t.`source_molecule_id`, 'se_transforme_en', 'molécule', t.`product_molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'pyrolysis_transformations', CAST(t.`id` AS CHAR)
  FROM `pyrolysis_transformations` t
 WHERE t.`source_molecule_id` IS NOT NULL AND t.`product_molecule_id` IS NOT NULL
UNION ALL
SELECT 'lieu-période', t.`id`, 'situe_dans', 'lieu-période', t.`parent_id`,
       'V', 'validé',
       NULL, NULL, 'lieux_periodes', CAST(t.`id` AS CHAR)
  FROM `lieux_periodes` t
 WHERE t.`parent_id` IS NOT NULL
UNION ALL
SELECT 'énoncé', t.`objet_id`, 'porte_sur',
       CASE t.`cible_type` WHEN 'Taxon' THEN 'plante' WHEN 'Molécule' THEN 'molécule' ELSE 'lieu-période' END,
       t.`cible_id`,
       IF(t.`statut` = 'Acceptée', 'V', 'P'),
       IF(t.`statut` = 'Acceptée', 'validé', 'proposé'),
       NULL, NULL, 'rapprochements_proposes', CAST(t.`id` AS CHAR)
  FROM `rapprochements_proposes` t
 WHERE t.`objet_table` = 'enonces' AND t.`statut` IN ('Acceptée', 'Candidate')
   AND t.`cible_type` IN ('Taxon', 'Molécule', 'Lieu-période') AND t.`cible_id` IS NOT NULL
UNION ALL
SELECT 'énoncé', t.`enonce_id`, 's_appuie_sur', 'article', t.`bibliography_entry_id`,
       'N', 'écrit par Ted',
       NULL, NULL, 'enonce_entree_liens', CAST(t.`id` AS CHAR)
  FROM `enonce_entree_liens` t
UNION ALL
SELECT 'énoncé', t.`enonce_id`, 's_appuie_sur', 'document', t.`document_id`,
       'N', 'écrit par Ted',
       NULL, NULL, 'enonce_document_liens', CAST(t.`id` AS CHAR)
  FROM `enonce_document_liens` t
UNION ALL
SELECT 'document', t.`document_id`, 'analyse', 'article', t.`bibliography_entry_id`,
       'N', 'écrit par Ted',
       NULL, NULL, 'document_entree_liens', CAST(t.`id` AS CHAR)
  FROM `document_entree_liens` t
UNION ALL
SELECT 'rareté', t.`aromatic_rarity_id`, 'mentionne', 'molécule', t.`molecule_id`,
       CAST(t.`provenance` AS CHAR(1)) COLLATE utf8mb4_bin,
       ELT(FIELD(CAST(t.`provenance` AS CHAR(1)), 'V', 'N', 'L', 'B', 'H', 'P', 'D'), 'validé', 'écrit par Ted', 'lu dans une source', 'présent dans la base', 'hérité, à vérifier', 'proposé', 'déduit'),
       NULL, NULL, 'rarete_molecules', CAST(t.`id` AS CHAR)
  FROM `rarete_molecules` t
 WHERE t.`molecule_id` IS NOT NULL;
