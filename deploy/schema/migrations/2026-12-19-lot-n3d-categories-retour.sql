-- PERFUMUM, lots N3c et N3d : retour arrière de 2026-12-19-lot-n3d-categories.sql.
--
-- Supprime plantes_masquees ET SON CONTENU (exporter d'abord) : toutes les
-- plantes redeviennent visibles. Les deux valeurs ajoutées aux énumérations
-- (« fumée », « raw_material ») restent : TiDB ne retire pas une valeur d'une
-- énumération, et une valeur que plus aucune ligne ne porte ne change rien.
-- Pour défaire aussi les écritures des scripts (rôle « fumée », liens reportés),
-- remettre les lignes archivées (archive_valeurs, origine « nettoyage-N3 »).
DROP TABLE IF EXISTS `plantes_masquees`;
