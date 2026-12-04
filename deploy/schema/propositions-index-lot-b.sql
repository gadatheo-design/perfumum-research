-- PERFUMUM, lot B, étape 5 : index PROPOSÉS. Ce fichier n'est appliqué nulle part.
--
-- Rien ici n'a été mesuré : la base de test n'a que trois lignes par table.
-- Chaque index répond à un parcours de table entière relevé à la lecture des
-- requêtes (voir docs/RAPPORT-LOT-B.md, étape 5). À faire sur une copie
-- complète de la base, pour chacun : EXPLAIN et durée de la requête citée,
-- avant puis après. Ne garder que ceux qui changent le plan.
--
-- Syntaxe commune à MySQL 8 et à TiDB 8.5. Aucune donnée n'est modifiée.
-- Vérifié : aucun de ces index n'existe dans schema-2026-11-14.sql, et le
-- fichier se charge sans erreur sur la base de test (MySQL 8.0.46).

-- referenceCitations.list : ORDER BY created_at DESC LIMIT n, sans index sur created_at.
CREATE INDEX reference_citations_created_at_idx ON reference_citations (created_at);

-- referenceEntityLinks.getAll : ORDER BY relevance_score DESC LIMIT n.
CREATE INDEX ref_entity_relevance_idx ON reference_entity_links (relevance_score);

-- phyloBatch.getCoverageReport, lotusEnrichment.getGenusSpecies :
--   WHERE latin_name LIKE 'Genre %' (préfixe, donc utilisable par un index).
CREATE INDEX idx_plants_latin_name ON plants (latin_name);

-- moleculesQid.batchValidateQids : WHERE cas_number … AND wikidata_qid …
-- Le tri ORDER BY RAND() de cette requête force de toute façon un parcours :
-- l'index ne sert que si le filtre écarte beaucoup de lignes. À confirmer par EXPLAIN.
CREATE INDEX idx_molecules_cas_number ON molecules (cas_number);
CREATE INDEX idx_molecules_wikidata_qid ON molecules (wikidata_qid);

-- molecules.getUnenrichedForChEBI : WHERE pubchem_cid IS NULL AND (chebi_id IS NULL OR chebi_id = '').
CREATE INDEX idx_molecules_pubchem_chebi ON molecules (pubchem_cid, chebi_id);
