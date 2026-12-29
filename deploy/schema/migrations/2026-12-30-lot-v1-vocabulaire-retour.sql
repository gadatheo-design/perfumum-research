-- PERFUMUM, lot V1 : retour arrière de 2026-12-30-lot-v1-vocabulaire.sql.
--
-- Supprime les quatre tables AVEC LEUR CONTENU : exporter d'abord. À jouer après
-- être revenu au code d'avant le lot. Les trois glossaires n'ont pas changé :
-- /glossaire les lit de nouveau. Se rejoue sans effet.
DROP TABLE IF EXISTS `concept_origines`;
DROP TABLE IF EXISTS `concept_liens`;
DROP TABLE IF EXISTS `concept_libelles`;
DROP TABLE IF EXISTS `concepts`;
