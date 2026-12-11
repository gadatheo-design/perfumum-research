-- PERFUMUM, lot L2 : RETOUR ARRIÈRE de 2026-12-11-lot-l2-sources-de-ted.sql.
--
-- ATTENTION : supprime les tables créées par le lot L2 ET TOUT LEUR CONTENU
-- (documents de travail importés, énoncés, journal des imports, archive des
-- valeurs remplacées, correspondance thème ↔ axe). Aucune table qui existait
-- avant le lot n'est touchée. Les fiches que l'import a ajoutées à
-- bibliography_entries y restent : elles se retrouvent avant ce retour par
--   SELECT bibliography_entry_id FROM entrees_notion WHERE creee_par_import = 1;
--
-- Avant de le jouer : exporter ces tables (docs/RAPPORT-LOT-L2.md, « Retour
-- arrière »). Ordre : les tables qui portent une clé étrangère d'abord.

DROP TABLE IF EXISTS `enonce_document_liens`;
DROP TABLE IF EXISTS `enonce_entree_liens`;
DROP TABLE IF EXISTS `document_entree_liens`;
DROP TABLE IF EXISTS `sources_import_journal`;
DROP TABLE IF EXISTS `enonces`;
DROP TABLE IF EXISTS `documents_travail`;
DROP TABLE IF EXISTS `entrees_notion`;
DROP TABLE IF EXISTS `termes`;
DROP TABLE IF EXISTS `lieux_periodes`;
DROP TABLE IF EXISTS `theme_axe`;
DROP TABLE IF EXISTS `rapprochements_proposes`;
DROP TABLE IF EXISTS `archive_valeurs`;
DROP TABLE IF EXISTS `sources_imports`;
