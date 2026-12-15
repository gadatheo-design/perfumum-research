-- PERFUMUM, lot N2 : retour arrière de 2026-12-15-lot-n2-identites.sql.
--
-- Supprime les trois tables du lot N2 ET LEUR CONTENU. Exporter d'abord.
-- Attention : les fusions, créations et suppressions déjà appliquées restent
-- faites ; seules disparaissent leur trace (fusions), les clés des fiches
-- créées (nettoyage_cles) et les rattachements. Les valeurs d'origine restent
-- dans archive_valeurs (origine « nettoyage-N2 »).
DROP TABLE IF EXISTS `plante_rattachements`;
DROP TABLE IF EXISTS `nettoyage_cles`;
DROP TABLE IF EXISTS `fusions`;
