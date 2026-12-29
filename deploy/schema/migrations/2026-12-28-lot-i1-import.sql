-- PERFUMUM, lot I1 (28.12) : ce que le paquet dit d'un énoncé, et un index manquant.
--
-- Trois colonnes facultatives de plus sur enonces : la nature du lien (attesté, déduit,
-- co-mention, calculé, proposé), la portée de l'énoncé, la référence vérifiée. Aucune
-- donnée écrite : elles restent vides jusqu'à l'import d'un paquet qui les porte. La vue
-- relations nomme ses colonnes une à une et n'en lit aucune : elle n'est pas refaite.
--
-- À jouer sur TiDB AVANT le déploiement du code du lot I1 (docs/RAPPORT-LOT-I1.md), après
-- la migration du lot S1 (2026-12-24-lot-s1-enonces.sql). Le fichier se rejoue sans effet
-- (« IF NOT EXISTS », « DROP INDEX IF EXISTS ») : si un passage s'arrête au milieu, le relancer en entier.
-- Retour arrière : 2026-12-28-lot-i1-import-retour.sql.

-- 1. Les trois champs du paquet.
ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `nature_du_lien` varchar(100) DEFAULT NULL;
ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `portee` text DEFAULT NULL;
ALTER TABLE `enonces` ADD COLUMN IF NOT EXISTS `reference_verifiee` text DEFAULT NULL;

-- 2. Les couples lus depuis leur second côté (les plantes d'une molécule, second saut de
-- l'explorateur) : sans cet index, la lecture parcourt tous les couples. L'index est retiré
-- puis ajouté, et non « ADD INDEX IF NOT EXISTS » : rejouée, cette écriture laisse sur
-- TiDB 8.5.0 un second index, sans nom, sur les mêmes colonnes. Au premier passage, le
-- retrait ne trouve rien ; il ne vise que l'index de ce fichier.
ALTER TABLE `litterature_liens` DROP INDEX IF EXISTS `litterature_liens_entite2_idx`;
ALTER TABLE `litterature_liens` ADD INDEX `litterature_liens_entite2_idx` (`entite_type`, `entite_id2`);
