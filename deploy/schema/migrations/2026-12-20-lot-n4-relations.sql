-- PERFUMUM, lots N4a et N4b (20.12) : une relation, une table ; la provenance
-- de chaque lien ; la vue des relations.
--
-- Des colonnes ajoutées à des tables existantes, une colonne rendue
-- facultative et une vue ; aucune donnée écrite (les colonnes nouvelles
-- prennent leur valeur par défaut : provenance 'B', le reste vide). Les scripts
-- deploy/nettoyage/n4-*.mjs les remplissent ensuite.
--
-- À jouer sur TiDB AVANT le déploiement du code des lots N4a et N4b, et avant
-- leurs scripts (docs/RAPPORT-LOT-N4.md, marche à suivre). Le fichier se
-- rejoue sans effet sur TiDB (« IF NOT EXISTS », « CREATE OR REPLACE ») : si un
-- passage s'arrête au milieu, le relancer en entier. Retour arrière :
-- 2026-12-20-lot-n4-relations-retour.sql.
--
-- (Le chargeur de la base de test, deploy/test-db/load.mjs, retire les
-- « IF NOT EXISTS » des ALTER TABLE quand la base est un MySQL 8, qui ne les
-- connaît pas ; TiDB les lit tels quels.)

-- 1. La provenance de chaque lien. V validé par Ted ; N écrit par Ted (import
-- de ses notes) ; L lu dans une source, avec son article (LOTUS) ; B présent
-- dans la base, sans preuve attachée ; H hérité : posé en masse ou converti
-- d'un texte, à vérifier ; P proposé par un algorithme, en attente ; D déduit
-- par calcul (jamais enregistré : la valeur n'est là que pour la liste).
ALTER TABLE `plant_molecules` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `molecules_recettes` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `recette_raw_materials` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `bibliography_entity_links` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `molecule_synergies` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `molecular_interactions` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `molecular_transformations` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `pyrolysis_transformations` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';
ALTER TABLE `tabac_molecule_links` ADD COLUMN IF NOT EXISTS `provenance` enum('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B';

-- 2. Les molécules d'une transformation de pyrolyse, jusqu'ici nommées
-- seulement (source_molecule, product_molecule) : remplies par
-- deploy/nettoyage/n4-transformations.mjs quand le nom désigne une seule fiche.
ALTER TABLE `pyrolysis_transformations` ADD COLUMN IF NOT EXISTS `source_molecule_id` int DEFAULT NULL;
ALTER TABLE `pyrolysis_transformations` ADD COLUMN IF NOT EXISTS `product_molecule_id` int DEFAULT NULL;
ALTER TABLE `pyrolysis_transformations` ADD INDEX IF NOT EXISTS `pyrolysis_transformations_source_idx` (`source_molecule_id`);
ALTER TABLE `pyrolysis_transformations` ADD INDEX IF NOT EXISTS `pyrolysis_transformations_product_idx` (`product_molecule_id`);

-- 3. Une synergie sans type : les trois synergies reprises de
-- terpene_synergies (lot N4a, 1.2 e) n'en ont pas, et on ne leur en invente
-- pas. Les valeurs de l'énumération restent les mêmes, dans le même ordre.
ALTER TABLE `molecule_synergies` MODIFY `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') DEFAULT NULL;

-- 4. La nature d'une plante : une espèce, une variété (rattachée « variete_de »)
-- ou une matière (rattachée « matiere_de ») ; vide : non précisée.
ALTER TABLE `plants` ADD COLUMN IF NOT EXISTS `nature` enum('espèce','variété','matière') DEFAULT NULL;
ALTER TABLE `plants` ADD INDEX IF NOT EXISTS `plants_nature_idx` (`nature`);

-- 5. Le lieu-période qui contient celui-ci (Vuelta Abajo dans Cuba). Écrit par
-- deploy/nettoyage/n4-doublons.mjs ; l'import des notes de Ted ne l'écrit pas.
ALTER TABLE `lieux_periodes` ADD COLUMN IF NOT EXISTS `parent_id` int DEFAULT NULL;
ALTER TABLE `lieux_periodes` ADD INDEX IF NOT EXISTS `lieux_periodes_parent_idx` (`parent_id`);

-- 6. La vue des relations, en lecture seule : une ligne par lien, une branche
-- par table d'origine. a_type et b_type : plante, molécule, recette, matière,
-- tabac, article, lieu-période, énoncé, document (et, pour un lien d'article,
-- variété, terroir, région, accord, civilisation). Le statut se lit dans la
-- provenance. Les liens déduits (D) n'y sont pas : les pages les calculent.
-- La vue ne filtre pas les fiches masquées : l'API les filtre
-- (server/db/plantesMasquees.ts, server/db/fichesMasquees.ts).
-- Les colonnes de texte sont ramenées à utf8mb4_bin : les tables d'origine
-- n'ont pas toutes la même collation, et une UNION les refuserait mêlées.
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
  FROM `document_entree_liens` t;
