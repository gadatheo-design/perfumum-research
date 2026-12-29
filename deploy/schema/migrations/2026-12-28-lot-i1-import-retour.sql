-- PERFUMUM, lot I1 : retour arrière de 2026-12-28-lot-i1-import.sql.
--
-- Retire l'index et les trois colonnes AVEC LEUR CONTENU : exporter d'abord. À jouer sur
-- TiDB après être revenu au code d'avant le lot. Il se rejoue sans effet.
--
-- Un énoncé masqué par un paquet le reste (publique = 0, publie_par = le compte qui a
-- importé) : pour le code d'avant le lot, c'est un énoncé masqué à la main.
ALTER TABLE `litterature_liens` DROP INDEX IF EXISTS `litterature_liens_entite2_idx`;
ALTER TABLE `enonces` DROP COLUMN IF EXISTS `reference_verifiee`;
ALTER TABLE `enonces` DROP COLUMN IF EXISTS `portee`;
ALTER TABLE `enonces` DROP COLUMN IF EXISTS `nature_du_lien`;
