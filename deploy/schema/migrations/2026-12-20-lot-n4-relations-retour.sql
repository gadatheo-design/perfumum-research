-- PERFUMUM, lots N4a et N4b : retour arrière de 2026-12-20-lot-n4-relations.sql.
--
-- Supprime la vue relations et les colonnes ajoutées, AVEC LEUR CONTENU
-- (provenance, nature des plantes, molécules des transformations de pyrolyse,
-- lieu parent) : exporter d'abord. À jouer sur TiDB (« IF EXISTS »), après
-- être revenu au code d'avant le lot. Il se rejoue sans effet.
--
-- molecule_synergies.type redevient obligatoire : les synergies sans type (les
-- trois reprises de terpene_synergies) doivent d'abord être retirées, sinon
-- l'instruction échoue (rien d'autre n'est alors défait par elle). Pour défaire
-- les écritures des scripts deploy/nettoyage/n4-*.mjs, remettre les lignes
-- archivées (archive_valeurs, origine « nettoyage-N4 ») AVANT ce retour.
DROP VIEW IF EXISTS `relations`;

ALTER TABLE `plant_molecules` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `molecules_recettes` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `recette_raw_materials` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `bibliography_entity_links` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `molecule_synergies` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `molecular_interactions` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `molecular_transformations` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `pyrolysis_transformations` DROP COLUMN IF EXISTS `provenance`;
ALTER TABLE `tabac_molecule_links` DROP COLUMN IF EXISTS `provenance`;

ALTER TABLE `pyrolysis_transformations` DROP INDEX IF EXISTS `pyrolysis_transformations_source_idx`;
ALTER TABLE `pyrolysis_transformations` DROP INDEX IF EXISTS `pyrolysis_transformations_product_idx`;
ALTER TABLE `pyrolysis_transformations` DROP COLUMN IF EXISTS `source_molecule_id`;
ALTER TABLE `pyrolysis_transformations` DROP COLUMN IF EXISTS `product_molecule_id`;

ALTER TABLE `plants` DROP INDEX IF EXISTS `plants_nature_idx`;
ALTER TABLE `plants` DROP COLUMN IF EXISTS `nature`;

ALTER TABLE `lieux_periodes` DROP INDEX IF EXISTS `lieux_periodes_parent_idx`;
ALTER TABLE `lieux_periodes` DROP COLUMN IF EXISTS `parent_id`;

ALTER TABLE `molecule_synergies` MODIFY `type` enum('potentialisation','stabilisation','transformation','masquage','neutralisation') NOT NULL;
