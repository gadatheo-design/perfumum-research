-- PERFUMUM, lot L3 : retour arrière de 2026-12-12-lot-l3-liens-litterature.sql.
--
-- Supprime les neuf tables du lot L3 ET LEUR CONTENU (liens, jugements,
-- journal, file). Exporter d'abord (docs/RAPPORT-LOT-L3.md).
-- Ne touche à aucune autre table. Attention : les fiches de
-- bibliography_entries et les couples de plant_molecules créés par le lot L3
-- restent en place ; leur provenance (litterature_fiches, litterature_liens)
-- disparaît avec ces tables. Les retirer d'abord par « Retirer les liens d'un
-- lot » si l'on veut que les couples créés soient enlevés eux aussi.
-- Enfants d'abord, à cause des clés étrangères.
DROP TABLE IF EXISTS `litterature_jugements`;
DROP TABLE IF EXISTS `litterature_liens`;
DROP TABLE IF EXISTS `litterature_fiches`;
DROP TABLE IF EXISTS `litterature_lotus_enonces`;
DROP TABLE IF EXISTS `litterature_lotus_lectures`;
DROP TABLE IF EXISTS `litterature_lot_journal`;
DROP TABLE IF EXISTS `litterature_file`;
DROP TABLE IF EXISTS `litterature_reglages`;
DROP TABLE IF EXISTS `litterature_lots`;
