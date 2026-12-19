-- PERFUMUM, lots N3c et N3d (19.12) : catégories, fiches sans contenu.
--
-- Une table nouvelle et deux valeurs ajoutées à deux énumérations ; aucune
-- donnée écrite. Le fichier se rejoue sans effet. Retour arrière :
-- 2026-12-19-lot-n3d-categories-retour.sql.
--
-- À jouer sur TiDB AVANT le déploiement du code des lots N3c et N3d, et avant
-- leurs scripts (deploy/nettoyage/n3-*.mjs ; docs/RAPPORT-LOT-N3.md, marche à
-- suivre). Le code se passe de la table tant qu'elle n'existe pas : aucune
-- plante n'est alors masquée.

-- C10 : une plante masquée de toute réponse publique (liste, recherche,
-- carte, réseau, export, plan du site ; sa page répond 404 à un visiteur).
-- L'administration la voit, avec la mention. Écrite par
-- deploy/nettoyage/n3-masquer.mjs (règle : aucun contenu, et importée de
-- Wikidata ou rang de classification), qui sait aussi démasquer.
CREATE TABLE IF NOT EXISTS `plantes_masquees` (
  `plant_id` int NOT NULL,
  `raison` text NOT NULL,
  `origine` varchar(100) NOT NULL,
  `masquee_le` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`plant_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_bin;

-- C8 : un couple venu d'une source sur la pyrolyse dit ce que porte la fumée
-- de la plante, pas ce qu'elle contient : rôle « fumée ».
ALTER TABLE `plant_molecules` MODIFY `role` enum('majeur','secondaire','trace','variable','fumée') DEFAULT NULL;

-- C1 et N3e : une fiche reportée vers les matières premières garde ses liens
-- d'articles, qui visent alors la matière (« raw_material »).
ALTER TABLE `bibliography_entity_links` MODIFY `entity_type` enum('molecule','plant','variety','terroir','recette','region','accord','civilization','raw_material') NOT NULL;
