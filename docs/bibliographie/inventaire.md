# Inventaire des tables bibliographiques

Lot L, étape 0. Rien n'est changé dans le site : ce document décrit ce qui existe.

## 1. Ce que dit cet inventaire, et ses limites

- Date : 11.12.2026. Commit lu pour le texte : `986b39c`, avant le pilote ; le serveur servait 1 490 procédures, toutes retrouvées dans le code. Les deux tableurs (`inventaire-tables.tsv`, `appels-sortants.tsv`) ont été refaits au commit `a7a718f`, qui ajoute les quatre procédures du pilote (`bibliographyPilot.*`, étape 2) : 1 494 servies, 1 494 lues. Le pilote lit treize tables de l'inventaire (`bibliography_entries`, `v3_references`, `research_publications`, les huit tables de liens article–entité et `plant_molecules`, `molecule_plant_sources`) et n'en écrit aucune. Les comptes de lecteurs cités plus bas sont ceux de `986b39c` : pour ces treize tables, le tableur en compte un ou deux de plus.
- Périmètre : 54 tables. 34 retenues, en six familles ; 16 mises à part, qui citent une source sans être des tables d'articles ; 4 écartées, avec la raison.
- Base lue : la base de test jetable. Elle porte le schéma réel (`deploy/schema/schema-2026-11-14.sql`) et trois lignes synthétiques par table. Les comptes n'ont donc aucun sens métier ; seules les colonnes et les clés en ont.
- Tailles réelles : la colonne « estimées au 23.10 » reprend `recovery-preparation/2026-10-23-phase-1b/inventory/table-recovery-matrix.json` (estimations d'`information_schema` sur la vraie base, le 23.10.2026). Ce sont des ordres de grandeur, non vérifiés ici. Les requêtes de la section 5 donnent les vrais comptes.
- Méthode : lecture statique du serveur par `tools/inventaire-bibliographie.ts`, qui écrit `docs/bibliographie/inventaire-tables.tsv`. Le tableur fait foi pour les listes ; ce document les reprend et y ajoute ce que dit la lecture du code. Pour le refaire : `DATABASE_URL=mysql://…/perfumum_test pnpm exec tsx tools/inventaire-bibliographie.ts`.

### Comment le rapprochement est fait

L'outil déroule l'arbre des routeurs à partir de `appRouter`, puis lit le corps de chaque procédure et celui de chaque fonction qu'il nomme, de proche en proche, sans limite de profondeur. Il relève les tables Drizzle utilisées et les noms de tables des chaînes SQL. Une table est écrite si elle passe par `.insert()`, `.update()`, `.delete()` ou par un verbe SQL d'écriture ; sinon elle est lue. L'accès d'une procédure vient du serveur chargé (`allProcedures()`) : « publique », « connexion » (`protectedProcedure` : une session suffit) ou « admin » (`adminProcedure`). Les pages viennent de `readClientCalls()` : une page compte si elle, ou un composant qu'elle importe, appelle la procédure.

### Ce que l'outil ne voit pas

- Un nom de table calculé (`DELETE FROM ${table}`). Cinq endroits : `server/data-cleanup.ts`, `server/routers/molecules-admin.ts` (deux), `server/routers/plants-admin.ts`, `server/routers/timeline.ts`. Quand le même corps écrit des noms de tables seuls, ils sont pris pour la liste parcourue ; c'est le cas des cinq. Depuis l'étape 2, un sixième : `server/bibliographie/base.ts` (`FROM ${source.table}`), où le pilote parcourt sa liste `SOURCES_DE_LIENS` ; ce n'est qu'une lecture, et `lectureSeule()` refuse tout ce qui n'est pas un `SELECT`. Un nom venu d'ailleurs (argument, configuration) serait manqué.
- Une table Drizzle passée en argument à une fonction qui l'écrit, ou rangée dans une variable `let` : elle compte comme lue.
- Une fonction appelée par un nom calculé, ou reçue en argument.
- Une table lue à travers une vue SQL ; une suppression faite par une clé étrangère en cascade.
- Tout ce qui n'est pas sous `server/` : scripts de `deploy/`, outils, tests. Aucun fichier de `deploy/`, `tools/`, `scripts/` ni `.github/` ne nomme une table retenue : les tables sans accès relevé ont été remplies par un moyen que le dépôt ne garde pas.
- En trop : une fonction nommée dans un corps compte, même dans une branche jamais prise. Exemple : `dataCleanup.previewMergeDuplicates`, une lecture à blanc, paraît écrire `plant_molecules`. Une page compte dès qu'elle importe un composant qui appelle la procédure, même s'il n'est pas affiché ; l'habillage commun compte sur toutes les pages.
- Deux pages appellent une procédure qui n'existe pas : `client/src/pages/ExportBibliographique.tsx` (`trpc.bibliography.generateBulkCitations`) et `client/src/pages/ImportCSV.tsx` (`trpc.importMolecules`, `trpc.importPlants`). Elles ne sont rattachées à aucune table.

### Ce qui a été vérifié à la main

Pour quatre tables, chaque ligne du serveur qui nomme la table (recherche par `grep`) a été comparée à la chaîne d'appels donnée par `--pourquoi <table>`.

| Table | Résultat |
|---|---|
| `bibliography_entries` | 44 lisent, 10 écrivent ; pages : 8 publiques, 8 d'administration. Conforme. `importBibliographyFromJson` (`server/db/bibliography.ts`) y insère sans être appelée par une procédure. |
| `bibliography_entity_links` | 13 lisent, 7 écrivent ; pages : 4 publiques, 1 d'administration. Conforme. Les seize lignes de `server/routers/bibliography.ts` qui nomment la table, celles de `timeline.ts` et de `bibliography-sources.ts` mènent aux procédures listées. `bibliography-export.ts` la lit, mais son routeur n'est pas monté. |
| `v3_references` | 32 lisent, 4 écrivent ; pages : 10 publiques, 6 d'administration. Un écart, corrigé dans l'outil. Quinze modules de `server/db/` prennent leurs tables par `const { … } = schema` ; la première version ne suivait pas cette forme et manquait `autoLinking.*` et `graphVisualization.*`. Après correction : conforme. |
| `research_claims` | 3 lisent, 0 écrivent ; pages : 1 publiques, 0 d'administration. Conforme. Trois lectures en SQL brut dans `server/routers/research.ts`, aucune écriture, une page. |

Un contrôle inverse (`--controle`) liste les fichiers du serveur qui nomment une table de l'inventaire sans qu'un accès y soit relevé. Il ne sort que huit fichiers, pour `citations` : des homonymes (variable locale, mot dans une phrase, colonne `research_publications.citations`).

## 2. Résumé

« Lisent » et « écrivent » comptent des procédures ; une procédure qui lit et écrit compte dans les deux. « Estimées au 23.10 » : voir la section 1.

### Tables retenues

Articles :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `bibliography_entries` | 3 | 1 335 | Fiche bibliographique du site. C'est elle que lit `/bibliographie` et qu'alimentent les imports (BibTeX, CSV, PubMed, OpenAlex). | 44 | 10 | 8 | 8 |
| `v3_references` | 3 | 291 | Références de l'import « V3 », rangées par axe thématique. Le schéma la dit dépréciée ; les graphes et les liaisons la lisent encore. | 32 | 4 | 10 | 6 |
| `bibliography_sources` | 3 | 64 | Autre table d'articles, avec extraits (`quotes`) et citations prêtes. Lue par deux procédures, en SQL brut. | 2 | 0 | 2 | 0 |
| `bibliographie` | 3 | 21 | Liste de lecture d'un mémoire : auteur, titre, idée clé, statut lu ou à lire. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `research_publications` | 3 | 12 | Publications du jeu « données de recherche » (`ref_code`, DOI, PMC), reliées aux molécules et aux méthodes. | 6 | 0 | 2 | 0 |
| `olfaction_memory_sources` | 3 | 12 | Sources des articles « mémoire olfactive ». Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `source_article_nez` | 3 | 13 | Articles de la revue Nez (adresse, titre, langue) pris comme sources d'axes. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `research_sources` | 3 | 24 | Sources des énoncés de recherche : une référence en texte libre, une qualité, un statut. | 3 | 0 | 0 | 0 |

Liens article ↔ entité :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `bibliography_entity_links` | 3 | 9 171 | Lien fiche ↔ entité (molécule, plante, variété, terroir, recette…). Écrit par les imports, par la saisie et par `autoLinkByLLM`. | 13 | 7 | 4 | 1 |
| `reference_entity_links` | 3 | 251 | Lien référence V3 ↔ entité (plante, molécule, recette, prototype, tradition, terroir…), avec contexte. | 17 | 6 | 11 | 7 |
| `bibliography_axis_links` | 3 | 129 | Lien fiche ↔ axe de recherche (`research_axes`), avec une pertinence : primaire, secondaire, contextuelle. | 5 | 2 | 4 | 2 |
| `axis_reference_links` | 3 | 0 | Lien référence V3 ↔ axe de recherche, avec extrait, pages et confiance. | 7 | 4 | 0 | 0 |
| `axis_source_nez` | 3 | 13 | Lien axe Nez ↔ article Nez, avec preuve et confiance. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `genomic_molecule_links` | 3 | 0 | Lien référence ↔ molécule pour les axes génomiques G1 à G3, avec extrait. | 7 | 3 | 0 | 0 |
| `genomic_plant_links` | 3 | 0 | Lien référence ↔ plante pour les axes génomiques G1 à G3, avec extrait. | 7 | 4 | 0 | 1 |
| `publication_molecule_links` | 3 | 113 | Lien publication de recherche ↔ molécule, avec un type de relation. | 1 | 0 | 1 | 0 |
| `publication_molecules` | 3 | 0 | Le même lien dans une autre table : clés étrangères déclarées, type d'étude, pas de date. | 0 | 4 | 0 | 2 |
| `publication_methods` | 3 | 0 | Lien publication de recherche ↔ méthode analytique. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `publication_extraction_methods` | 3 | 0 | Lien publication de recherche ↔ méthode d'extraction. | 2 | 1 | 0 | 0 |
| `publication_transformations` | 3 | 0 | Lien publication de recherche ↔ transformation moléculaire. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `evidence_bibliography_links` | 3 | 133 | Rapprochement d'un énoncé (`molecule_evidence`) et d'une fiche (`bibliography_entries`), par DOI, par titre ou à la main. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `olfaction_memory_article_sources` | 3 | 0 | Lien article « mémoire olfactive » ↔ source, avec contexte de citation. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `research_entry_sources` | 3 | 0 | Lien entrée de recherche ↔ source, avec contexte et page. Aucun accès relevé. | 0 | 0 | 0 | 0 |

Extraits et énoncés :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `research_claims` | 3 | 17 | Énoncés de recherche : un texte, un type, un statut. Aucune colonne ne mène à un article. | 3 | 0 | 1 | 0 |
| `molecule_evidence` | 3 | 64 | Énoncés sur les molécules disparues : résumé, confiance, titre et DOI de la référence. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `reference_notes` | 3 | 0 | Notes de lecture sur une référence V3 (résumé, critique, citation, question…), avec page. | 6 | 3 | 0 | 0 |

Citations entre articles :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `reference_citations` | 3 | 2 | Citation entre deux fiches de `bibliography_entries`, saisie à la main, avec contexte. | 9 | 4 | 0 | 1 |
| `bibliography_cross_citations` | 3 | 622 | Citations rapportées par Crossref pour une fiche : DOI et notice de la cible, qu'elle soit ou non dans la base. | 3 | 2 | 0 | 2 |

Auteurs :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `bibliography_authors` | 3 | 0 | Auteurs normalisés (ORCID, OpenAlex, Wikidata). Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `bibliography_author_links` | 3 | 0 | Lien auteur ↔ fiche ou référence V3. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `researchers` | 3 | 11 | Chercheurs du jeu « données de recherche » : nom, ORCID, statut. | 2 | 0 | 1 | 0 |
| `publication_researchers` | 3 | 0 | Lien publication de recherche ↔ chercheur. Aucun accès relevé. | 0 | 0 | 0 | 0 |

Étiquettes :

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `reference_tags` | 3 | 137 | Étiquettes des références : nom, catégorie, hiérarchie. | 6 | 5 | 0 | 0 |
| `v3_reference_tag_links` | 3 | 0 | Lien référence V3 ↔ étiquette. | 2 | 2 | 0 | 0 |

### Tables mises à part

Elles citent une source, mais ne sont ni des tables d'articles ni des liens vers une table d'articles. Elles restent hors de la liste principale.

| Table | Lignes (base de test) | Estimées au 23.10 | Rôle | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `plant_molecules` | 3 | 30 561 | Lien plante ↔ molécule. La source est un texte libre (`source`). | 91 | 32 | 52 | 39 |
| `molecule_plant_sources` | 3 | 194 | Plantes sources d'une molécule. Les références sont un JSON (`refs`). | 9 | 9 | 1 | 5 |
| `variety_molecules` | 3 | 0 | Lien variété ↔ molécule, `source` en texte libre. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `tps_gene_molecules` | 3 | 127 | Lien gène TPS ↔ molécule : `source_reference`, `evidence_source`, confiance. | 3 | 7 | 2 | 2 |
| `ghost_variety_molecule_links` | 3 | 33 | Lien variété disparue ↔ molécule : `source_reference`, `source_type`. | 5 | 3 | 1 | 0 |
| `ghost_variety_plant_links` | 3 | 4 | Lien variété disparue ↔ plante : `source_reference`. | 5 | 4 | 1 | 1 |
| `descriptor_molecule_links` | 3 | 37 | Lien descripteur ↔ molécule, `source` en texte libre. | 13 | 5 | 0 | 2 |
| `descriptor_plant_links` | 3 | 11 | Lien descripteur ↔ plante, `source` en texte libre. | 13 | 5 | 0 | 2 |
| `olfaction_memory` | 3 | 8 | Articles rédigés « mémoire olfactive ». Portent le DOI et l'adresse de leur source. Aucun accès relevé. | 0 | 0 | 0 | 0 |
| `research_entries` | 3 | 150 | Entrées du carnet de recherche. Les fiches citées sont un JSON (`bibliography_ids`). | 7 | 3 | 2 | 0 |
| `molecule_contributions` | 3 | 0 | Contributions sur une molécule : `source_doi`, `source_title`, `bibliography_refs`. | 2 | 2 | 0 | 1 |
| `plant_contributions` | 3 | 0 | Contributions sur une plante : `bib_doi`, `bib_authors`, `references`. | 6 | 4 | 1 | 2 |
| `recipe_contributions` | 3 | 0 | Contributions sur une recette : `bibliography_refs` en texte. | 1 | 2 | 1 | 1 |
| `terroir_contributions` | 3 | 0 | Contributions sur un terroir : `bibliography_refs` en texte. | 1 | 2 | 1 | 1 |
| `olfactory_term_pilot_proposals` | 3 | 50 | Propositions de termes olfactifs : `source_doi`, `source_url`. | 7 | 2 | 0 | 2 |
| `pyrfume_datasets` | 3 | 13 | Jeux de données Pyrfume : auteur, année, `citation` en texte. | 5 | 3 | 0 | 2 |

### Tables écartées

| Table | Lignes (base de test) | Estimées au 23.10 | Pourquoi elle est écartée | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---:|---:|---|---:|---:|---:|---:|
| `citations` | 3 | 741 | Texte « comment citer cette fiche PERFUMUM », généré pour une entité du site (`generateCitation`, `server/db/users.ts`). Ce n'est pas un article cité. | 1 | 1 | 0 | 0 |
| `recettes_formules_reference` | 3 | 232 | Formule de référence d'une recette (un nom de formule). « Référence » n'y désigne pas un article. | 1 | 0 | 1 | 0 |
| `material_sources` | 3 | 0 | Plante et terroir d'où vient une matière première. « Source » n'y désigne pas un document. | 0 | 0 | 0 | 0 |
| `olfaction_memory_article_concepts` | 3 | 0 | Lien article ↔ concept. Aucune source, aucun article cité. | 0 | 0 | 0 | 0 |

D'autres tables portent une colonne au nom bibliographique sans entrer dans l'inventaire : `api_enrichments`, `data_quality_remediation_cases`, `ifra_restrictions`, `pyrfume_ifra_restrictions`, `pyrfume_olfactory_descriptors`, `variety_historical_records`, `variety_images`. La raison de chacune est écrite dans l'outil (`SIGNAL_SANS_SUITE`). L'outil avertit si une table nouvelle porte une telle colonne sans être classée.

## 3. Les familles

### 3.1 Articles

Huit tables portent des notices d'articles, de livres ou de sources. Quatre ont un DOI et des lecteurs : `bibliography_entries`, `v3_references`, `research_publications`, `bibliography_sources`. `olfaction_memory_sources` a un DOI et aucun lecteur. Les trois autres n'ont pas de DOI. Aucune clé ne relie ces tables entre elles : un même article peut être dans plusieurs, sans que la base le sache (requête 5.2, « un même DOI dans plusieurs tables »).

#### `bibliography_entries`

Fiche bibliographique du site. C'est elle que lit `/bibliographie` et qu'alimentent les imports (BibTeX, CSV, PubMed, OpenAlex).

- Export Drizzle : `bibliographyEntries`. Lignes : 3 sur la base de test, 1 335 estimées au 23.10.2026.
- Colonnes clés : identifiants `entry_key`, `doi`, `isbn`, `issn`, `pmid`, `arxiv_id`, `url`, `pdf_url`, `wikidata_qid` ; notice `entry_type`, `title`, `authors`, `year`, `journal`, `booktitle`, `publisher`, `abstract` ; clés `linked_molecule_ids`, `linked_plant_ids`, `linked_recette_ids` ; texte `notes`, `annotation` ; poids et statut `relevance_score`, `read_status` ; dates et auteur `added_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(entry_key)`.
- Lisent (44) : `bibliography.applyEnrichment` (connexion), `bibliography.autoLinkByLLM` (connexion), `bibliography.create` (admin), `bibliography.exportAPA` (admin), `bibliography.exportBibTeX` (publique), `bibliography.exportChicago` (publique), `bibliography.getById` (publique), `bibliography.getByKey` (publique), `bibliography.getByMolecule` (publique), `bibliography.getByPlant` (publique), `bibliography.getByRecette` (admin), `bibliography.getByResearchAxis` (publique), `bibliography.getByTerroir` (publique), `bibliography.getStats` (publique), `bibliography.importFromOpenAlex` (connexion), `bibliography.importFromPubMed` (connexion), `bibliography.list` (publique), `bibliography.search` (admin), `bibliography.update` (admin), `crossref.batchFetchCitations` (admin), `crossref.fetchCitations` (connexion), `crossref.getCitationNetwork` (publique), `crossref.getCitationStats` (admin), `dataQualityRemediation.previewBibliographyNormalization` (admin), `dataQualityRemediation.scan` (admin), `referenceCitations.create` (admin), `referenceCitations.getCitationsOf` (publique), `referenceCitations.getCitedBy` (publique), `referenceCitations.getGraph` (admin), `referenceCitations.getStats` (admin), `researchAxes.getBibliography` (publique), `sparql.internalQuery` (admin), `storylines.getBySlug` (publique), `timeline.getByPhase` (publique), `timeline.getByYear` (publique), `timeline.getEntityTimeline` (publique), `timeline.getTimelineData` (publique), `timeline.getTimelineStats` (publique), `timeline.list` (publique), `timeline.stats` (publique), `v3Migration.getMigrationStats` (admin), `v3Migration.listV3References` (publique), `v3Migration.previewMigration` (admin), `v3Migration.runMigration` (admin).
- Écrivent (10) : `bibliography.applyEnrichment` (connexion, UPDATE), `bibliography.create` (admin, INSERT), `bibliography.delete` (admin, DELETE), `bibliography.importBibTeX` (admin, INSERT), `bibliography.importCSV` (admin, INSERT), `bibliography.importFromOpenAlex` (connexion, INSERT), `bibliography.importFromPubMed` (connexion, INSERT), `bibliography.update` (admin, UPDATE), `crossref.fetchCitations` (connexion, UPDATE), `v3Migration.runMigration` (admin, INSERT).
- Code qui y touche sans être atteint par une procédure : `server/db/bibliography.ts:importBibliographyFromJson` (INSERT).
- Pages publiques (8) : `/axes-recherche/:code`, `/bibliographie`, `/bibliographie/frise`, `/fils-narratifs/:slug`, `/graphe-relations`, `/molecules/:id`, `/references-par-axe`, `/reseau-axes`.
- Pages d'administration (8) : `/admin/bibliographic-enrichment`, `/admin/bibliographie`, `/admin/data-quality-remediation`, `/admin/knowledge-graph`, `/admin/molecule-manager`, `/admin/nose`, `/admin/sparql-explorer`, `/admin/v3-migration`.
- À savoir :
  - `doi` (varchar 100) n'est ni unique ni indexé. Pas de colonne `openalex_id`, pas de `pmcid`.
  - `bibliography.importFromPubMed` et `bibliography.importFromOpenAlex` rangent le PMID et l'identifiant OpenAlex dans `notes` (clés `pubmed_<pmid>` et `openalex_<horodatage>`), pas dans une colonne. Le doublon se cherche par `notes LIKE`.
  - Trois colonnes JSON (`linked_molecule_ids`, `linked_plant_ids`, `linked_recette_ids`) portent des liens à côté de `bibliography_entity_links` ; `bibliography.create` et `bibliography.update` les acceptent.
  - Reçoit les clés étrangères déclarées de `reference_citations` (deux fois), `evidence_bibliography_links` et `bibliography_author_links`.
  - `authors` est un texte ; `bibliography_authors` est vide.

#### `v3_references`

Références de l'import « V3 », rangées par axe thématique. Le schéma la dit dépréciée ; les graphes et les liaisons la lisent encore.

- Export Drizzle : `v3References`. Lignes : 3 sur la base de test, 291 estimées au 23.10.2026.
- Colonnes clés : identifiants `entry_key`, `doi`, `isbn`, `url`, `wikidata_qid` ; notice `entry_type`, `title`, `authors`, `year`, `container_title`, `publisher` ; clés `axis_primary_id`, `axis_primary_code`, `axes_secondary` ; texte `notes`, `user_notes` ; poids et statut `read_status`, `relevance_score` ; dates et auteur `imported_at`, `updated_at`, `deprecated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(entry_key)`.
- Lisent (32) : `autoLinking.bulkSuggest` (publique), `autoLinking.suggestForReference` (publique), `axisGraph.getData` (publique), `axisReferenceLinks.getByAxis` (publique), `axisReferenceLinks.getGraphData` (publique), `forceGraph.getAxisGraphData` (publique), `forceGraph.getReferencesAxesData` (publique), `graphVisualization.getGraphData` (publique), `graphVisualization.getReferenceDetails` (publique), `graphVisualization.getStats` (publique), `referenceEntityLinks.bulkImportFromCSV` (admin), `referenceEntityLinks.getAll` (admin), `referenceEntityLinks.getForEntity` (publique), `referenceEntityLinks.suggestLinks` (admin), `referenceNotes.getByType` (publique), `referenceNotes.getUnresolved` (publique), `referenceTags.getReferences` (publique), `v3Migration.getMigrationStats` (admin), `v3Migration.listV3References` (publique), `v3Migration.previewMigration` (admin), `v3Migration.runMigration` (admin), `v3References.getAll` (publique), `v3References.getByAxis` (publique), `v3References.getById` (publique), `v3References.getByKey` (publique), `v3References.getByMetaAxis` (publique), `v3References.getStats` (publique), `v3References.list` (publique), `v3References.search` (publique), `v3References.updateReadStatus` (connexion), `v3References.updateRelevance` (connexion), `v3References.updateUserNotes` (connexion).
- Écrivent (4) : `v3Migration.runMigration` (admin, UPDATE), `v3References.updateReadStatus` (connexion, UPDATE), `v3References.updateRelevance` (connexion, UPDATE), `v3References.updateUserNotes` (connexion, UPDATE).
- Code qui y touche sans être atteint par une procédure : `server/db/bibliography.ts:getHeritageConservationLinks` (lit), `server/db/bibliography.ts:getLinksByEntityType` (lit), `server/verifier-tidb.ts:ENTITY_LINKS_ALL` (lit), `server/verifier-tidb.ts:timedQueries` (lit).
- Pages publiques (10) : `/explorateur-genomique`, `/graphe-references`, `/graphe-references-axes`, `/molecules/:id`, `/patrimoine-et-conservation`, `/plantes/:id`, `/prototypes/:code`, `/recette/:id`, `/references`, `/references-par-axe`.
- Pages d'administration (6) : `/admin/imports/liaisons-references`, `/admin/liaisons/h2-plantes-menacees`, `/admin/liaisons/h3-traditions`, `/admin/liaisons/references-entites`, `/admin/liaisons/references-suggestions`, `/admin/v3-migration`.
- À savoir :
  - Aucune procédure n'y insère : les quatre écritures sont des `UPDATE` (statut de lecture, pertinence, notes, dépréciation).
  - Commentaire de la colonne `deprecated_at` dans le schéma : « données migrées vers bibliography_entries ». `v3Migration.runMigration` copie les lignes vers `bibliography_entries` sous de nouveaux identifiants. Aucune colonne n'enregistre la correspondance : elle se retrouve par `entry_key`, copiée telle quelle, ou par la clé `v3_migrated_<id V3>_<horodatage>` quand la clé existait déjà.
  - Pas de `pmid`, pas de résumé. L'axe est dans la fiche : `axis_primary_id` (vers `thematic_axes` d'après le schéma Drizzle ; la base ne déclare pas la clé), `axis_primary_code`, `axes_secondary` (JSON).
  - Reçoit les clés étrangères déclarées de `reference_entity_links`, `axis_reference_links` et `bibliography_author_links`.

#### `bibliography_sources`

Autre table d'articles, avec extraits (`quotes`) et citations prêtes. Lue par deux procédures, en SQL brut.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 64 estimées au 23.10.2026.
- Colonnes clés : identifiants `doi`, `isbn`, `issn`, `pmid`, `arxiv_id`, `url`, `file_url` ; notice `source_type`, `title`, `authors`, `publication_year`, `journal`, `publisher`, `abstract` ; clés `relevant_axes` ; texte `notes`, `quotes`, `citation_apa`, `citation_bibtex` ; poids et statut `relevance_score`, `is_verified` ; dates et auteur `access_date`, `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : aucune.
- Lisent (2) : `bibliographySources.getByMolecule` (publique), `bibliographySources.getByPlant` (publique).
- Écrivent (0) : aucune procédure.
- Code qui y touche sans être atteint par une procédure : `server/routers/bibliography-export.ts:bibliographyExportRouter` (lit).
- Pages publiques (2) : `/molecules/:id`, `/plantes/:id`.
- Pages d'administration (0) : aucune.
- À savoir :
  - Pas d'export Drizzle. Lue seulement par `bibliographySources.getByMolecule` et `getByPlant`, qui la joignent à `bibliography_entity_links` par `bibliography_id`. Le même `bibliography_id` est lu ailleurs comme une clé de `bibliography_entries` (voir le relevé, point 2).
  - Seule table d'articles qui porte des extraits (`quotes`). Les axes y sont un JSON (`relevant_axes`).

#### `bibliographie`

Liste de lecture d'un mémoire : auteur, titre, idée clé, statut lu ou à lire. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 21 estimées au 23.10.2026.
- Colonnes clés : identifiants `isbn`, `url` ; notice `auteur`, `titre`, `type`, `annee`, `editeur` ; texte `idee_cle`, `notes` ; poids et statut `statut` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : aucune.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Pas d'export Drizzle, aucune procédure. Colonnes en français ; pas de DOI.

#### `research_publications`

Publications du jeu « données de recherche » (`ref_code`, DOI, PMC), reliées aux molécules et aux méthodes.

- Export Drizzle : `researchPublications`. Lignes : 3 sur la base de test, 12 estimées au 23.10.2026.
- Colonnes clés : identifiants `ref_code`, `doi`, `pmc_id`, `url` ; notice `title`, `authors`, `lead_author`, `year`, `journal`, `abstract` ; texte `key_findings` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(ref_code)`.
- Lisent (6) : `bibliographySources.getByExtractionMethod` (publique), `research.getPublicationById` (publique), `research.getPublicationMoleculeLinks` (publique), `research.getPublications` (publique), `research.getResearchDataStats` (publique), `research.getTopCitedPublications` (publique).
- Écrivent (0) : aucune procédure.
- Code qui y touche sans être atteint par une procédure : `server/db/research-data.ts:getAllResearchPublications` (lit), `server/db/research-data.ts:getPublicationsByYear` (lit), `server/db/research-data.ts:getResearchPublicationById` (lit), `server/db/research-data.ts:getResearchPublicationByRefCode` (lit), `server/db/research-data.ts:getResearchPublicationsByFocus` (lit), `server/db/research-data.ts:getResearchPublicationsBySubject` (lit), `server/db/research-data.ts:getResearchStatistics` (lit), `server/db/research-data.ts:getTopCitedPublications` (lit), `server/db/research-data.ts:searchResearchPublications` (lit).
- Pages publiques (2) : `/graphe-publications-molecules`, `/recherche-scientifique/donnees`.
- Pages d'administration (0) : aucune.
- À savoir :
  - Aucune procédure n'y écrit. Neuf fonctions de `server/db/research-data.ts` la lisent sans être appelées par une procédure.
  - La colonne `citations` de cette table est un compteur, sans rapport avec la table `citations`.

#### `olfaction_memory_sources`

Sources des articles « mémoire olfactive ». Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 12 estimées au 23.10.2026.
- Colonnes clés : identifiants `doi`, `isbn`, `url` ; notice `source_type`, `title`, `authors`, `publication_year`, `journal`, `publisher`, `abstract` ; texte `notes` ; poids et statut `relevance_score` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : aucune.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `source_article_nez`

Articles de la revue Nez (adresse, titre, langue) pris comme sources d'axes. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 13 estimées au 23.10.2026.
- Colonnes clés : identifiants `url` ; notice `title`, `published_at`, `author` ; clés `source_id` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(source_id)` `(url)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `research_sources`

Sources des énoncés de recherche : une référence en texte libre, une qualité, un statut.

- Export Drizzle : `researchSources`. Lignes : 3 sur la base de test, 24 estimées au 23.10.2026.
- Colonnes clés : identifiants `sourceId` ; notice `reference` ; poids et statut `quality`, `status` ; dates et auteur `createdAt`, `updatedAt`.
- Clés étrangères déclarées : aucune. Clés uniques : `(sourceId)`.
- Lisent (3) : `research.getSourceById` (publique), `research.getSources` (publique), `research.getStatistics` (publique).
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Lue en SQL brut. L'export Drizzle `researchSources` ne décrit pas les colonnes réelles (voir le relevé, point 10).

### 3.2 Liens article ↔ entité

Quinze tables relient un article à autre chose. Chacune est accrochée à une seule table d'articles : `bibliography_entries` (`bibliography_entity_links`, `bibliography_axis_links`, `evidence_bibliography_links`), `v3_references` (`reference_entity_links`, `axis_reference_links`, et sans doute `genomic_*_links`), `research_publications` (`publication_*`), ou une table sans lecteur. Les deux premières paires font le même travail sur deux jeux d'articles.

#### `bibliography_entity_links`

Lien fiche ↔ entité (molécule, plante, variété, terroir, recette…). Écrit par les imports, par la saisie et par `autoLinkByLLM`.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 9 171 estimées au 23.10.2026.
- Colonnes clés : clés `bibliography_id`, `entity_type`, `entity_id` ; type de lien `link_type` ; texte `notes` ; poids et statut `relevance_score` ; dates et auteur `created_by`, `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(bibliography_id, entity_type, entity_id)`.
- Lisent (13) : `bibliography.autoLinkByLLM` (connexion), `bibliography.getByMolecule` (publique), `bibliography.getByPlant` (publique), `bibliography.getByRecette` (admin), `bibliography.getByTerroir` (publique), `bibliography.getLinkStats` (admin), `bibliography.importFromOpenAlex` (connexion), `bibliography.importFromPubMed` (connexion), `bibliographySources.getByMolecule` (publique), `bibliographySources.getByPlant` (publique), `timeline.getEntityTimeline` (publique), `timeline.getTimelineData` (publique), `timeline.list` (publique).
- Écrivent (7) : `bibliography.autoLinkByLLM` (connexion, INSERT), `bibliography.importFromOpenAlex` (connexion, INSERT), `bibliography.importFromPubMed` (connexion, INSERT), `bibliography.linkToMolecule` (admin, INSERT), `bibliography.linkToPlant` (admin, INSERT), `bibliography.linkToRecette` (admin, INSERT), `bibliography.linkToTerroir` (admin, INSERT).
- Code qui y touche sans être atteint par une procédure : `server/routers/bibliography-export.ts:bibliographyExportRouter` (lit).
- Pages publiques (4) : `/bibliographie`, `/bibliographie/frise`, `/molecules/:id`, `/plantes/:id`.
- Pages d'administration (1) : `/admin/bibliographic-enrichment`.
- À savoir :
  - Pas d'export Drizzle : tout passe par du SQL brut, dans `server/routers/bibliography.ts`, `bibliography-sources.ts` et `timeline.ts`.
  - `bibliography_id` est un `bigint` sans clé étrangère. `entity_type` : molecule, plant, variety, terroir, recette, region, accord, civilization. `link_type` : primary_source, supporting (défaut), methodology, historical, genomic, chemical, ethnobotanical, conservation.
  - Pas de `updated_at`, pas d'extrait, pas de colonne de provenance. La provenance se lit dans `notes` : `autoLinkByLLM` écrit « Lié automatiquement par LLM », pertinence 75, `primary_source` pour une plante, `chemical` pour une molécule, `created_by` vide ; `importFromPubMed` écrit « Importé depuis PubMed », pertinence 70, `chemical` ; `importFromOpenAlex` laisse les valeurs par défaut. La saisie (`linkToPlant`, `linkToMolecule`) écrit aussi une pertinence de 75 par défaut : seul le texte de `notes` distingue le passage automatique.
  - Unicité sur (`bibliography_id`, `entity_type`, `entity_id`) : un seul lien par couple, donc un seul type de lien.

#### `reference_entity_links`

Lien référence V3 ↔ entité (plante, molécule, recette, prototype, tradition, terroir…), avec contexte.

- Export Drizzle : `referenceEntityLinks`. Lignes : 3 sur la base de test, 251 estimées au 23.10.2026.
- Colonnes clés : clés `reference_id`, `entity_type`, `entity_id` ; type de lien `link_type` ; texte `notes`, `context` ; poids et statut `relevance_score` ; dates et auteur `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : `created_by→users.id`, `reference_id→v3_references.id`. Clés uniques : `(reference_id, entity_type, entity_id)`.
- Lisent (17) : `autoLinking.batchCreate` (connexion), `autoLinking.bulkSuggest` (publique), `autoLinking.suggestForReference` (publique), `bibliography.exportBibTeX` (publique), `bibliography.list` (publique), `graphVisualization.getGraphData` (publique), `graphVisualization.getReferenceDetails` (publique), `graphVisualization.getStats` (publique), `referenceEntityLinks.applySuggestions` (admin), `referenceEntityLinks.bulkImportFromCSV` (admin), `referenceEntityLinks.getAll` (admin), `referenceEntityLinks.getForEntity` (publique), `referenceEntityLinks.getForReference` (admin), `referenceEntityLinks.getGraphData` (publique), `referenceEntityLinks.getStats` (admin), `referenceEntityLinks.suggestLinks` (admin), `referenceEntityLinks.update` (admin).
- Écrivent (6) : `autoLinking.batchCreate` (connexion, INSERT), `referenceEntityLinks.applySuggestions` (admin, INSERT), `referenceEntityLinks.bulkImportFromCSV` (admin, INSERT), `referenceEntityLinks.create` (connexion, INSERT), `referenceEntityLinks.delete` (admin, DELETE), `referenceEntityLinks.update` (admin, UPDATE).
- Code qui y touche sans être atteint par une procédure : `server/db/bibliography.ts:getHeritageConservationLinks` (lit), `server/db/bibliography.ts:getLinksByEntityType` (lit), `server/verifier-tidb.ts:ENTITY_LINKS_ALL` (lit), `server/verifier-tidb.ts:timedQueries` (lit).
- Pages publiques (11) : `/axes-recherche/:code`, `/bibliographie`, `/graphe-references`, `/graphe-relations`, `/molecules/:id`, `/plantes/:id`, `/prototypes/:code`, `/recette/:id`, `/references`, `/reseau-axes`, `/reseau-liaisons-references`.
- Pages d'administration (7) : `/admin/bibliographic-enrichment`, `/admin/bibliographie`, `/admin/imports/liaisons-references`, `/admin/liaisons/h2-plantes-menacees`, `/admin/liaisons/h3-traditions`, `/admin/liaisons/references-entites`, `/admin/liaisons/references-suggestions`.
- À savoir :
  - `entity_type` : leaf_economy, molecule, recette, plant, prototype, tradition, terroir, supplier. `link_type` : documents, mentions, analyzes, conserves, reconstructs, sources, validates, contextualizes.
  - `bibliography.list` et `bibliography.exportBibTeX` la lisent par `getAllBibliographyEntries`, qui compare `reference_id` à `bibliography_entries.id` (voir le relevé, point 3).

#### `bibliography_axis_links`

Lien fiche ↔ axe de recherche (`research_axes`), avec une pertinence : primaire, secondaire, contextuelle.

- Export Drizzle : `bibliographyAxisLinks`. Lignes : 3 sur la base de test, 129 estimées au 23.10.2026.
- Colonnes clés : clés `bibliography_id`, `axis_id` ; type de lien `relevance` ; texte `notes` ; dates et auteur `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(bibliography_id, axis_id)`.
- Lisent (5) : `bibliography.exportBibTeX` (publique), `bibliography.getByResearchAxis` (publique), `bibliography.getLinkedAxes` (admin), `bibliography.list` (publique), `researchAxes.getBibliography` (publique).
- Écrivent (2) : `bibliography.linkToAxis` (connexion, INSERT), `bibliography.unlinkFromAxis` (connexion, DELETE).
- Pages publiques (4) : `/axes-recherche/:code`, `/bibliographie`, `/graphe-relations`, `/reseau-axes`.
- Pages d'administration (2) : `/admin/bibliographic-enrichment`, `/admin/bibliographie`.
- À savoir :
  - Le schéma Drizzle déclare deux clés étrangères (`bibliography_entries.id`, `research_axes.id`) ; la base n'en porte aucune.

#### `axis_reference_links`

Lien référence V3 ↔ axe de recherche, avec extrait, pages et confiance.

- Export Drizzle : `axisReferenceLinks`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `axis_id`, `reference_id` ; type de lien `link_type` ; texte `notes`, `excerpt`, `page_numbers` ; poids et statut `relevance_score`, `confidence`, `display_weight`, `is_highlighted` ; dates et auteur `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : `axis_id→research_axes.id`, `reference_id→v3_references.id`. Clés uniques : `(axis_id, reference_id)`.
- Lisent (7) : `axisReferenceLinks.getByAxis` (publique), `axisReferenceLinks.getById` (publique), `axisReferenceLinks.getByReference` (publique), `axisReferenceLinks.getGraphData` (publique), `axisReferenceLinks.getStats` (publique), `axisReferenceLinks.list` (publique), `axisReferenceLinks.update` (connexion).
- Écrivent (4) : `axisReferenceLinks.bulkCreate` (connexion, INSERT), `axisReferenceLinks.create` (connexion, INSERT), `axisReferenceLinks.delete` (connexion, DELETE), `axisReferenceLinks.update` (connexion, UPDATE).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Sept procédures la lisent, aucune page ne les appelle. Vide d'après l'estimation du 23.10.

#### `axis_source_nez`

Lien axe Nez ↔ article Nez, avec preuve et confiance. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 13 estimées au 23.10.2026.
- Colonnes clés : clés `axis_id`, `source_id` ; texte `evidence` ; poids et statut `confidence` ; dates et auteur `created_at`.
- Clés étrangères déclarées : `axis_id→research_axis_nez.axis_id`, `source_id→source_article_nez.source_id`. Clés uniques : `(axis_id, source_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `genomic_molecule_links`

Lien référence ↔ molécule pour les axes génomiques G1 à G3, avec extrait.

- Export Drizzle : `genomicMoleculeLinks`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `reference_id`, `molecule_id`, `genomic_axis` ; type de lien `link_type` ; texte `notes`, `excerpt`, `page_numbers` ; poids et statut `relevance_score`, `confidence` ; dates et auteur `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(reference_id, molecule_id)`.
- Lisent (7) : `genomicLinks.getStats` (publique), `genomicLinks.moleculeLinks.create` (connexion), `genomicLinks.moleculeLinks.getByAxis` (publique), `genomicLinks.moleculeLinks.getForMolecule` (publique), `genomicLinks.moleculeLinks.getForReference` (publique), `genomicLinks.moleculeLinks.list` (publique), `ghostVarietyExtended.getWithRelations` (publique).
- Écrivent (3) : `genomicLinks.bulkCreateMoleculeLinks` (connexion, INSERT), `genomicLinks.moleculeLinks.create` (connexion, INSERT), `genomicLinks.moleculeLinks.delete` (connexion, DELETE).
- Code qui y touche sans être atteint par une procédure : `server/db/plants-varieties.ts:getGenomicLinksForGhostVariety` (lit).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - `reference_id` n'a pas de cible déclarée, ni dans la base ni dans le schéma Drizzle. Vide d'après l'estimation du 23.10.

#### `genomic_plant_links`

Lien référence ↔ plante pour les axes génomiques G1 à G3, avec extrait.

- Export Drizzle : `genomicPlantLinks`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `reference_id`, `plant_id`, `genomic_axis` ; type de lien `link_type` ; texte `notes`, `excerpt` ; poids et statut `relevance_score`, `confidence` ; dates et auteur `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(reference_id, plant_id)`.
- Lisent (7) : `genomicLinks.getStats` (publique), `genomicLinks.plantLinks.create` (connexion), `genomicLinks.plantLinks.getByAxis` (publique), `genomicLinks.plantLinks.getForPlant` (publique), `genomicLinks.plantLinks.getForReference` (publique), `genomicLinks.plantLinks.list` (publique), `ghostVarietyExtended.getWithRelations` (publique).
- Écrivent (4) : `genomicLinks.bulkCreatePlantLinks` (connexion, INSERT), `genomicLinks.plantLinks.create` (connexion, INSERT), `genomicLinks.plantLinks.delete` (connexion, DELETE), `plantsAdmin.delete` (admin, DELETE).
- Code qui y touche sans être atteint par une procédure : `server/db/plants-varieties.ts:getGenomicLinksForGhostVariety` (lit).
- Pages publiques (0) : aucune.
- Pages d'administration (1) : `/admin/plants-manage`.
- À savoir :
  - Même forme que `genomic_molecule_links`. `plantsAdmin.delete` en retire les lignes de la plante supprimée.

#### `publication_molecule_links`

Lien publication de recherche ↔ molécule, avec un type de relation.

- Export Drizzle : `publicationMoleculeLinks`. Lignes : 3 sur la base de test, 113 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `molecule_id` ; type de lien `relationship_type` ; texte `notes` ; dates et auteur `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(publication_id, molecule_id)`.
- Lisent (1) : `research.getPublicationMoleculeLinks` (publique).
- Écrivent (0) : aucune procédure.
- Pages publiques (1) : `/graphe-publications-molecules`.
- Pages d'administration (0) : aucune.
- À savoir :
  - Pas de clé étrangère déclarée. C'est la table peuplée (113 lignes estimées) ; `publication_molecules`, qui a les clés, est vide.

#### `publication_molecules`

Le même lien dans une autre table : clés étrangères déclarées, type d'étude, pas de date.

- Export Drizzle : `publicationMolecules`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `molecule_id` ; type de lien `study_type` ; texte `notes`.
- Clés étrangères déclarées : `molecule_id→molecules.id`, `publication_id→research_publications.id`. Clés uniques : `(publication_id, molecule_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (4) : `dataCleanup.deleteMisclassified` (admin, DELETE), `dataCleanup.reclassifyAllBatch` (admin, DELETE), `dataCleanup.reclassifyToRawMaterial` (admin, DELETE), `duplicates.mergeMolecules` (admin, UPDATE).
- Pages publiques (0) : aucune.
- Pages d'administration (2) : `/admin/duplicates`, `/admin/reclassify-molecules`.
- À savoir :
  - Quatre procédures y écrivent, aucune ne la lit.

#### `publication_methods`

Lien publication de recherche ↔ méthode analytique. Aucun accès relevé.

- Export Drizzle : `publicationMethods`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `method_id` ; type de lien `is_primary` ; texte `notes`.
- Clés étrangères déclarées : `method_id→analytical_methods.id`, `publication_id→research_publications.id`. Clés uniques : `(publication_id, method_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `publication_extraction_methods`

Lien publication de recherche ↔ méthode d'extraction.

- Export Drizzle : `publicationExtractionMethods`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `extraction_method_id` ; type de lien `is_key_finding` ; texte `notes` ; dates et auteur `created_at`.
- Clés étrangères déclarées : `extraction_method_id→extraction_methods.id`, `publication_id→research_publications.id`. Clés uniques : `(publication_id, extraction_method_id)`.
- Lisent (2) : `bibliographySources.getByExtractionMethod` (publique), `bibliographySources.getExtractionMethodsByPublication` (publique).
- Écrivent (1) : `bibliographySources.linkToExtractionMethod` (connexion, INSERT).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `publication_transformations`

Lien publication de recherche ↔ transformation moléculaire. Aucun accès relevé.

- Export Drizzle : `publicationTransformations`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `transformation_id` ; type de lien `is_key_finding` ; texte `notes`.
- Clés étrangères déclarées : `publication_id→research_publications.id`, `transformation_id→molecular_transformations.id`. Clés uniques : `(publication_id, transformation_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `evidence_bibliography_links`

Rapprochement d'un énoncé (`molecule_evidence`) et d'une fiche (`bibliography_entries`), par DOI, par titre ou à la main. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 133 estimées au 23.10.2026.
- Colonnes clés : clés `evidence_id`, `bibliography_id` ; type de lien `link_type`, `match_method` ; texte `notes` ; poids et statut `match_score`, `verified` ; dates et auteur `verified_by`, `verified_at`, `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : `bibliography_id→bibliography_entries.id`, `created_by→users.id`, `evidence_id→molecule_evidence.id`, `verified_by→users.id`. Clés uniques : `(evidence_id, bibliography_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Seule table de liens qui porte une méthode de rapprochement (`match_method` : doi, title, manual, auto), un score et une vérification (`verified`, `verified_by`, `verified_at`).

#### `olfaction_memory_article_sources`

Lien article « mémoire olfactive » ↔ source, avec contexte de citation. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `article_id`, `source_id` ; texte `citation_context` ; dates et auteur `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(article_id, source_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `research_entry_sources`

Lien entrée de recherche ↔ source, avec contexte et page. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `entry_id`, `source_id` ; texte `citation_context`, `page_reference` ; dates et auteur `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(entry_id, source_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### Où lire les liens déjà en base pour une plante, une molécule ou un axe

| Pour | Table | Colonnes d'entité | Type de lien | Date | Note | Clé vers l'article |
|---|---|---|---|---|---|---|
| Plante, molécule, variété, terroir, recette | `bibliography_entity_links` | `entity_type`, `entity_id` | `link_type` | `created_at` | `notes` | `bibliography_id` → `bibliography_entries.id`, non déclarée |
| Plante, molécule, recette, prototype, tradition, terroir | `reference_entity_links` | `entity_type`, `entity_id` | `link_type` | `created_at`, `updated_at` | `notes`, `context` | `reference_id` → `v3_references.id` |
| Axe de recherche | `bibliography_axis_links` | `axis_id` → `research_axes.id`, non déclarée | `relevance` | `created_at` | `notes` | `bibliography_id` → `bibliography_entries.id`, non déclarée |
| Axe de recherche | `axis_reference_links` | `axis_id` → `research_axes.id` | `link_type` | `created_at`, `updated_at` | `notes`, `excerpt`, `page_numbers` | `reference_id` → `v3_references.id` |
| Molécule, axes G1 à G3 | `genomic_molecule_links` | `molecule_id`, `genomic_axis` | `link_type` | `created_at`, `updated_at` | `notes`, `excerpt` | `reference_id`, cible non déclarée |
| Plante, axes G1 à G3 | `genomic_plant_links` | `plant_id`, `genomic_axis` | `link_type` | `created_at`, `updated_at` | `notes`, `excerpt` | `reference_id`, cible non déclarée |
| Molécule | `publication_molecule_links` | `molecule_id` | `relationship_type` | `created_at` | `notes` | `publication_id` → `research_publications.id`, non déclarée |
| Molécule | `publication_molecules` | `molecule_id` | `study_type` | aucune | `notes` | `publication_id` → `research_publications.id` |
| Molécule disparue | `evidence_bibliography_links`, par `molecule_evidence.lost_molecule_id` | `evidence_id` → `molecule_evidence.id` | `link_type`, `match_method` | `created_at`, `updated_at`, `verified_at` | `notes` | `bibliography_id` → `bibliography_entries.id` |
| Axe Nez | `axis_source_nez` | `axis_id` → `research_axis_nez.axis_id` | aucun | `created_at` | `evidence` | `source_id` → `source_article_nez.source_id` |

Des liens sont aussi rangés en JSON dans une fiche : `bibliography_entries.linked_molecule_ids`, `linked_plant_ids`, `linked_recette_ids` ; `v3_references.axis_primary_id` (vers `thematic_axes`, pas `research_axes`), `axis_primary_code`, `axes_secondary` ; `bibliography_sources.relevant_axes` ; `research_entries.bibliography_ids`.

Deux tables d'axes coexistent : `research_axes` (visée par `bibliography_axis_links` et `axis_reference_links`) et `thematic_axes` (visée par `v3_references.axis_primary_id`). Une troisième, `research_axis_nez`, ne sert que `axis_source_nez`.

### 3.3 Extraits et énoncés

Trois tables portent un texte tiré d'un article ou un énoncé à prouver. Aucune n'est reliée à `bibliography_entries` par une colonne ; `molecule_evidence` l'est par `evidence_bibliography_links`. D'autres extraits sont des colonnes de tables de liens : `axis_reference_links.excerpt`, `genomic_molecule_links.excerpt`, `genomic_plant_links.excerpt`, `reference_entity_links.context`, `reference_citations.context`, et `bibliography_sources.quotes`.

#### `research_claims`

Énoncés de recherche : un texte, un type, un statut. Aucune colonne ne mène à un article.

- Export Drizzle : `researchClaims`. Lignes : 3 sur la base de test, 17 estimées au 23.10.2026.
- Colonnes clés : identifiants `claimId` ; type de lien `claimType` ; texte `claim` ; poids et statut `status` ; dates et auteur `createdAt`, `updatedAt`.
- Clés étrangères déclarées : aucune. Clés uniques : `(claimId)`.
- Lisent (3) : `research.getClaimById` (publique), `research.getClaims` (publique), `research.getStatistics` (publique).
- Écrivent (0) : aucune procédure.
- Pages publiques (1) : `/affirmations-et-preuves`.
- Pages d'administration (0) : aucune.
- À savoir :
  - Lue en SQL brut par `research.getClaims`, `getClaimById` et `getStatistics`. Aucune écriture. L'export Drizzle `researchClaims` ne décrit pas les colonnes réelles (voir le relevé, point 10).
  - Le lien d'un énoncé à sa source n'est dans aucune colonne. La table `research_edges` (hors inventaire, aucun accès relevé) porte des arêtes `from_type` / `to_type` qui peuvent le tenir : à vérifier sur la vraie base.

#### `molecule_evidence`

Énoncés sur les molécules disparues : résumé, confiance, titre et DOI de la référence. Aucun accès relevé.

- Export Drizzle : aucun. Lignes : 3 sur la base de test, 64 estimées au 23.10.2026.
- Colonnes clés : identifiants `doi`, `url` ; notice `reference_title` ; clés `evidence_id`, `lost_molecule_id`, `entity_type`, `entity_name`, `entity_id`, `reference_id`, `method_id` ; type de lien `marker_type` ; texte `claim_summary`, `evidence_notes` ; poids et statut `confidence` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(evidence_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - `lost_molecule_id` est obligatoire : la table ne décrit que les molécules disparues. `entity_type` : plant, animal, material, reference.
  - `reference_id` est un texte (un code), pas une clé. Le lien vers une fiche passe par `evidence_bibliography_links`.

#### `reference_notes`

Notes de lecture sur une référence V3 (résumé, critique, citation, question…), avec page.

- Export Drizzle : `referenceNotes`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : notice `title` ; clés `reference_id` ; type de lien `note_type` ; texte `content`, `page_number` ; poids et statut `importance`, `is_resolved` ; dates et auteur `created_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : aucune.
- Lisent (6) : `referenceNotes.create` (connexion), `referenceNotes.getById` (publique), `referenceNotes.getByType` (publique), `referenceNotes.getUnresolved` (publique), `referenceNotes.update` (connexion), `v3References.getNotes` (publique).
- Écrivent (3) : `referenceNotes.create` (connexion, INSERT), `referenceNotes.delete` (connexion, DELETE), `referenceNotes.update` (connexion, UPDATE).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - `note_type` : summary, critique, quote, methodology, connection, idea, question, todo, general. `reference_id` vise `v3_references` (jointure dans le code), sans clé étrangère.
  - Six procédures la lisent, trois y écrivent ; aucune page ne les appelle. Vide d'après l'estimation du 23.10.

### 3.4 Citations entre articles

Deux tables disent qu'un article en cite un autre. L'une est saisie à la main, l'autre vient de Crossref. Les deux partent de `bibliography_entries`.

#### `reference_citations`

Citation entre deux fiches de `bibliography_entries`, saisie à la main, avec contexte.

- Export Drizzle : `referenceCitations`. Lignes : 3 sur la base de test, 2 estimées au 23.10.2026.
- Colonnes clés : clés `citing_id`, `cited_id` ; type de lien `citation_type` ; texte `context`, `page_number`, `notes` ; poids et statut `weight`, `verified` ; dates et auteur `verified_by`, `verified_at`, `added_by`, `created_at`, `updated_at`.
- Clés étrangères déclarées : `cited_id→bibliography_entries.id`, `citing_id→bibliography_entries.id`. Clés uniques : `(citing_id, cited_id)`.
- Lisent (9) : `referenceCitations.create` (admin), `referenceCitations.getById` (publique), `referenceCitations.getCitationsOf` (publique), `referenceCitations.getCitedBy` (publique), `referenceCitations.getGraph` (admin), `referenceCitations.getStats` (admin), `referenceCitations.list` (admin), `referenceCitations.update` (connexion), `referenceCitations.verify` (admin).
- Écrivent (4) : `referenceCitations.create` (admin, INSERT), `referenceCitations.delete` (admin, DELETE), `referenceCitations.update` (connexion, UPDATE), `referenceCitations.verify` (admin, UPDATE).
- Code qui y touche sans être atteint par une procédure : `server/verifier-tidb.ts:CITATIONS_LIST` (lit), `server/verifier-tidb.ts:timedQueries` (lit).
- Pages publiques (0) : aucune.
- Pages d'administration (1) : `/admin/bibliographie`.
- À savoir :
  - `context` et `page_number` disent où la citation apparaît. Deux lignes d'après l'estimation du 23.10.

#### `bibliography_cross_citations`

Citations rapportées par Crossref pour une fiche : DOI et notice de la cible, qu'elle soit ou non dans la base.

- Export Drizzle : `bibliographyCrossCitations`. Lignes : 3 sur la base de test, 622 estimées au 23.10.2026.
- Colonnes clés : identifiants `target_doi` ; notice `target_title`, `target_authors`, `target_year`, `target_journal` ; clés `source_id`, `target_id` ; type de lien `relation_type` ; poids et statut `cited_by_count` ; dates et auteur `fetched_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(source_id, target_doi, relation_type)`.
- Lisent (3) : `crossref.batchFetchCitations` (admin), `crossref.getCitationNetwork` (publique), `crossref.getCitationStats` (admin).
- Écrivent (2) : `crossref.batchFetchCitations` (admin, INSERT), `crossref.fetchCitations` (connexion, INSERT).
- Pages publiques (0) : aucune.
- Pages d'administration (2) : `/admin/knowledge-graph`, `/admin/v3-migration`.
- À savoir :
  - `source_id` et `target_id` visent `bibliography_entries` (schéma Drizzle), sans clé étrangère dans la base. `target_id` est vide quand l'article cité n'est pas dans la base.

### 3.5 Auteurs

Deux jeux de tables d'auteurs, un pour `bibliography_entries` et `v3_references`, un pour `research_publications`. Dans les fiches, les auteurs restent un texte (`authors`).

#### `bibliography_authors`

Auteurs normalisés (ORCID, OpenAlex, Wikidata). Aucun accès relevé.

- Export Drizzle : `bibliographyAuthors`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : identifiants `orcid`, `wikidata_qid`, `openalex_id` ; notice `full_name`, `first_name`, `last_name` ; texte `notes` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(orcid)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

#### `bibliography_author_links`

Lien auteur ↔ fiche ou référence V3. Aucun accès relevé.

- Export Drizzle : `bibliographyAuthorLinks`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `author_id`, `bibliography_entry_id`, `v3_reference_id` ; type de lien `role` ; dates et auteur `created_at`.
- Clés étrangères déclarées : `author_id→bibliography_authors.id`, `bibliography_entry_id→bibliography_entries.id`, `v3_reference_id→v3_references.id`. Clés uniques : `(author_id, bibliography_entry_id)` `(author_id, v3_reference_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Un lien vise soit `bibliography_entry_id`, soit `v3_reference_id` : deux clés étrangères, une par table d'articles.

#### `researchers`

Chercheurs du jeu « données de recherche » : nom, ORCID, statut.

- Export Drizzle : `researchers`. Lignes : 3 sur la base de test, 11 estimées au 23.10.2026.
- Colonnes clés : identifiants `orcid` ; notice `name`, `first_name`, `last_name` ; poids et statut `status` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : aucune.
- Lisent (2) : `research.getResearchDataStats` (publique), `research.getResearchers` (publique).
- Écrivent (0) : aucune procédure.
- Code qui y touche sans être atteint par une procédure : `server/db/research-data.ts:getAllResearchers` (lit), `server/db/research-data.ts:getResearchStatistics` (lit), `server/db/research-data.ts:getResearcherById` (lit), `server/db/research-data.ts:getResearchersByStatus` (lit), `server/db/research-data.ts:searchResearchers` (lit).
- Pages publiques (1) : `/recherche-scientifique/donnees`.
- Pages d'administration (0) : aucune.
- À savoir :
  - Cinq fonctions la lisent sans être appelées par une procédure.

#### `publication_researchers`

Lien publication de recherche ↔ chercheur. Aucun accès relevé.

- Export Drizzle : `publicationResearchers`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `publication_id`, `researcher_id` ; type de lien `role`.
- Clés étrangères déclarées : `publication_id→research_publications.id`, `researcher_id→researchers.id`. Clés uniques : `(publication_id, researcher_id)`.
- Lisent (0) : aucune procédure.
- Écrivent (0) : aucune procédure.
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.

### 3.6 Étiquettes

Une table d'étiquettes et sa table de liens vers `v3_references`. `bibliography_entries` porte ses étiquettes dans une colonne JSON (`tags`).

#### `reference_tags`

Étiquettes des références : nom, catégorie, hiérarchie.

- Export Drizzle : `referenceTags`. Lignes : 3 sur la base de test, 137 estimées au 23.10.2026.
- Colonnes clés : notice `name` ; clés `parent_id` ; dates et auteur `created_at`, `updated_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(slug)`.
- Lisent (6) : `referenceTags.create` (connexion), `referenceTags.getByCategory` (publique), `referenceTags.getBySlug` (publique), `referenceTags.list` (publique), `referenceTags.update` (connexion), `v3References.getTags` (publique).
- Écrivent (5) : `referenceTags.addToReference` (connexion, UPDATE), `referenceTags.create` (connexion, INSERT), `referenceTags.delete` (connexion, DELETE), `referenceTags.removeFromReference` (connexion, UPDATE), `referenceTags.update` (connexion, UPDATE).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - `usage_count` est un compteur tenu par le code.

#### `v3_reference_tag_links`

Lien référence V3 ↔ étiquette.

- Export Drizzle : `v3ReferenceTagLinks`. Lignes : 3 sur la base de test, 0 estimées au 23.10.2026.
- Colonnes clés : clés `reference_id`, `tag_id` ; dates et auteur `created_at`.
- Clés étrangères déclarées : aucune. Clés uniques : `(reference_id, tag_id)`.
- Lisent (2) : `referenceTags.getReferences` (publique), `v3References.getTags` (publique).
- Écrivent (2) : `referenceTags.addToReference` (connexion, INSERT), `referenceTags.removeFromReference` (connexion, DELETE).
- Pages publiques (0) : aucune.
- Pages d'administration (0) : aucune.
- À savoir :
  - Vide d'après l'estimation du 23.10 ; `reference_tags` a 137 lignes estimées.

### 3.7 À part : liens avec source

Des liens entre deux entités du site, dont une colonne dit d'où vient l'information. La source est un texte libre ou un JSON, jamais une clé vers une table d'articles. Le détail des procédures est dans le tableur.

| Table | Export Drizzle | Colonnes de source | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---|---|---:|---:|---:|---:|
| `plant_molecules` | `plantMolecules` | `source` | 91 | 32 | 52 | 39 |
| `molecule_plant_sources` | `moleculePlantSources` | `refs` | 9 | 9 | 1 | 5 |
| `variety_molecules` | aucun | `source` | 0 | 0 | 0 | 0 |
| `tps_gene_molecules` | `tpsGeneMolecules` | `source_reference`, `evidence_source` | 3 | 7 | 2 | 2 |
| `ghost_variety_molecule_links` | `ghostVarietyMoleculeLinks` | `source_type`, `source_reference` | 5 | 3 | 1 | 0 |
| `ghost_variety_plant_links` | `ghostVarietyPlantLinks` | `source_reference` | 5 | 4 | 1 | 1 |
| `descriptor_molecule_links` | `descriptorMoleculeLinks` | `source` | 13 | 5 | 0 | 2 |
| `descriptor_plant_links` | `descriptorPlantLinks` | `source` | 13 | 5 | 0 | 2 |

`plant_molecules` est la plus grande (30 561 lignes estimées au 23.10) et la plus lue du site. Sa colonne `source` est un texte : la requête 5.6 en donne les valeurs.

### 3.8 À part : contenus et contributions qui citent

Des contenus rédigés ou proposés qui portent leurs références en colonnes de texte ou en JSON.

| Table | Export Drizzle | Colonnes de source | Lisent | Écrivent | Pages publiques | Pages admin |
|---|---|---|---:|---:|---:|---:|
| `olfaction_memory` | aucun | `source_url`, `doi`, `title`, `authors`, `key_findings` | 0 | 0 | 0 | 0 |
| `research_entries` | `researchEntries` | `bibliography_ids` | 7 | 3 | 2 | 0 |
| `molecule_contributions` | aucun | `source_doi`, `source_url`, `source_title`, `source_authors`, `source_year`, `bibliography_refs` | 2 | 2 | 0 | 1 |
| `plant_contributions` | `plantContributions` | `bib_doi`, `bib_url`, `bib_authors`, `bib_journal`, `references` | 6 | 4 | 1 | 2 |
| `recipe_contributions` | aucun | `bibliography_refs` | 1 | 2 | 1 | 1 |
| `terroir_contributions` | aucun | `bibliography_refs` | 1 | 2 | 1 | 1 |
| `olfactory_term_pilot_proposals` | `olfactoryTermPilotProposals` | `source_doi`, `source_url`, `english_gloss_source`, `raw_source` | 7 | 2 | 0 | 2 |
| `pyrfume_datasets` | `pyrfumeDatasets` | `source_url`, `author`, `year`, `citation` | 5 | 3 | 0 | 2 |

## 4. Recommandation, sans rien changer

Chiffres donnés par le commanditaire, mesurés sur une copie de la vraie base du 14.11 et non vérifiables ici : `bibliography_entries` compte 1 501 fiches, dont 293 avec DOI (253 distincts), 6 avec PMID et 358 avec résumé ; `bibliography_entity_links` compte 11 151 liens, dont 10 923 créés en trois minutes le 4 mars 2026 par `autoLinkByLLM` (`server/routers/bibliography.ts`).

### a. Articles : `bibliography_entries`

- C'est la table d'articles la plus utilisée : 44 procédures la lisent, 10 y écrivent, 8 pages publiques et 8 pages d'administration en dépendent. `v3_references` : 32, 4, 10, 6.
- C'est la seule table d'articles qu'une procédure alimente encore : imports BibTeX, CSV, PubMed et OpenAlex, enrichissement, Crossref. Aucune procédure n'insère dans `v3_references`, `research_publications` ni `bibliography_sources`.
- Elle porte `doi`, `pmid`, `arxiv_id`, `isbn`, `issn`, `wikidata_qid`, `abstract`, `keywords`. `v3_references` n'a ni `pmid` ni résumé.
- Elle est la cible des clés étrangères de `reference_citations`, `evidence_bibliography_links` et `bibliography_author_links`.
- Le schéma dit `v3_references` dépréciée à son profit, et `v3Migration.runMigration` y copie les références V3.

Ce qui lui manque :

- `openalex_id` et `pmcid`. L'identifiant OpenAlex et le PMID des imports sont dans `notes`.
- Une contrainte sur `doi`. D'après les chiffres ci-dessus, 293 DOI pour 253 distincts : 40 fiches répètent un DOI déjà présent. La colonne n'est ni unique ni indexée.
- Une colonne de provenance (saisie, BibTeX, CSV, PubMed, OpenAlex, migration V3). Elle se devine aujourd'hui au préfixe de `entry_key` et au texte de `notes`.
- La correspondance entre une référence V3 et sa fiche : aucune colonne ne la porte (elle se retrouve par `entry_key`), alors que cinq tables au moins restent accrochées aux identifiants de `v3_references` (`reference_entity_links`, `axis_reference_links`, `reference_notes`, `v3_reference_tag_links`, `bibliography_author_links`).
- Des auteurs structurés : `authors` est un texte, `bibliography_authors` est vide.

### b. Liens article ↔ entité : `bibliography_entity_links`, avec `bibliography_axis_links` pour les axes

- Ce sont les deux tables de liens accrochées à `bibliography_entries`. Si les articles sont là, les liens doivent l'être aussi.
- `bibliography_entity_links` est la table de liens la plus peuplée (9 171 lignes estimées au 23.10, 11 151 d'après le commanditaire). 13 procédures la lisent, 7 y écrivent ; les fiches publiques d'une molécule et d'une plante la lisent.
- Ses types d'entité couvrent molécule, plante, variété, terroir, recette, région, accord, civilisation.
- `reference_entity_links` a une meilleure forme (export Drizzle, clés étrangères, `context`, `updated_at`) et plus de pages (11 publiques, 7 d'administration), mais sa clé vise la table dépréciée et elle a 251 lignes estimées. Même constat pour `axis_reference_links` face à `bibliography_axis_links` : la forme la plus riche est du côté V3, les données du côté de `bibliography_entries`.

La recommandation porte sur la table, pas sur son contenu. D'après le commanditaire, 98 % des liens viennent d'un seul passage d'`autoLinkByLLM`, sans relecture. Ils se reconnaissent à `notes = 'Lié automatiquement par LLM'`, `relevance_score = 75` et `created_by` vide (requête 5.3).

Ce qui lui manque :

- Un export Drizzle et une clé étrangère vers `bibliography_entries` (`bibliography_id` est un `bigint`, `bibliography_entries.id` un `int`).
- Une colonne de provenance et un état de validation : qui a créé le lien (personne, import, modèle de langage), avec quelle confiance, relu ou non. La règle 8 de `CLAUDE.md` demande de distinguer ces cas ; la table ne le permet que par le texte de `notes`.
- L'extrait qui justifie le lien et son emplacement : `reference_entity_links.context`, `axis_reference_links.excerpt` et `page_numbers` n'ont pas d'équivalent ici.
- `updated_at`.
- Les types d'entité `prototype`, `tradition`, `supplier`, `leaf_economy`, présents dans `reference_entity_links`.
- Une seule lecture de `bibliography_id` : deux procédures le joignent à `bibliography_sources.id` (relevé, point 2).
- Pour `bibliography_axis_links` : les deux clés étrangères que le schéma Drizzle déclare et que la base ne porte pas, et un extrait.

### c. Extraits : aucune table ne convient telle quelle

- Le plus proche est la paire `molecule_evidence` et `evidence_bibliography_links`. C'est la seule qui relie un énoncé à une fiche de `bibliography_entries` par une clé étrangère, avec une méthode de rapprochement, un score, une confiance et une vérification. Elle a des données (64 et 133 lignes estimées au 23.10). Mais `lost_molecule_id` est obligatoire, `claim_summary` est un résumé et non une citation exacte, et aucun code ne lit ni n'écrit ces deux tables.
- `reference_notes` a la bonne forme pour une citation (`note_type = 'quote'`, `page_number`, `content`) et des procédures pour la lire et l'écrire. Mais elle vise `v3_references`, aucune page ne l'utilise et elle est vide d'après l'estimation du 23.10.
- `research_claims` porte des énoncés (17 lignes estimées) sans aucune clé vers un article.
- Les autres extraits sont des colonnes de tables de liens (`excerpt`, `context`) ou de `bibliography_sources` (`quotes`).

Partir de `molecule_evidence` et `evidence_bibliography_links` est le choix qui s'appuie sur ce qui existe. Ce qui manque : une entité quelconque à la place de la molécule disparue obligatoire ; le texte exact de l'extrait et son emplacement (page, section) ; la provenance de l'extrait (relevé par une personne ou généré) ; un export Drizzle et des procédures.

## 5. Requêtes à rejouer sur une copie de la vraie base

Toutes sont des `SELECT`. Elles ont été jouées sans erreur sur la base de test ; leurs résultats n'y ont pas de sens. Les colonnes de `research_claims` et `research_sources` sont en casse mixte (`claimType`, `sourceId`).

```sql
-- 5.1 Comptes, table par table
SELECT 'bibliography_entries' AS t, COUNT(*) AS n FROM bibliography_entries
UNION ALL SELECT 'v3_references', COUNT(*) FROM v3_references
UNION ALL SELECT 'bibliography_sources', COUNT(*) FROM bibliography_sources
UNION ALL SELECT 'bibliographie', COUNT(*) FROM bibliographie
UNION ALL SELECT 'research_publications', COUNT(*) FROM research_publications
UNION ALL SELECT 'olfaction_memory_sources', COUNT(*) FROM olfaction_memory_sources
UNION ALL SELECT 'source_article_nez', COUNT(*) FROM source_article_nez
UNION ALL SELECT 'research_sources', COUNT(*) FROM research_sources
UNION ALL SELECT 'bibliography_entity_links', COUNT(*) FROM bibliography_entity_links
UNION ALL SELECT 'reference_entity_links', COUNT(*) FROM reference_entity_links
UNION ALL SELECT 'bibliography_axis_links', COUNT(*) FROM bibliography_axis_links
UNION ALL SELECT 'axis_reference_links', COUNT(*) FROM axis_reference_links
UNION ALL SELECT 'axis_source_nez', COUNT(*) FROM axis_source_nez
UNION ALL SELECT 'genomic_molecule_links', COUNT(*) FROM genomic_molecule_links
UNION ALL SELECT 'genomic_plant_links', COUNT(*) FROM genomic_plant_links
UNION ALL SELECT 'publication_molecule_links', COUNT(*) FROM publication_molecule_links
UNION ALL SELECT 'publication_molecules', COUNT(*) FROM publication_molecules
UNION ALL SELECT 'publication_methods', COUNT(*) FROM publication_methods
UNION ALL SELECT 'publication_extraction_methods', COUNT(*) FROM publication_extraction_methods
UNION ALL SELECT 'publication_transformations', COUNT(*) FROM publication_transformations
UNION ALL SELECT 'evidence_bibliography_links', COUNT(*) FROM evidence_bibliography_links
UNION ALL SELECT 'olfaction_memory_article_sources', COUNT(*) FROM olfaction_memory_article_sources
UNION ALL SELECT 'research_entry_sources', COUNT(*) FROM research_entry_sources
UNION ALL SELECT 'research_claims', COUNT(*) FROM research_claims
UNION ALL SELECT 'molecule_evidence', COUNT(*) FROM molecule_evidence
UNION ALL SELECT 'reference_notes', COUNT(*) FROM reference_notes
UNION ALL SELECT 'reference_citations', COUNT(*) FROM reference_citations
UNION ALL SELECT 'bibliography_cross_citations', COUNT(*) FROM bibliography_cross_citations
UNION ALL SELECT 'bibliography_authors', COUNT(*) FROM bibliography_authors
UNION ALL SELECT 'bibliography_author_links', COUNT(*) FROM bibliography_author_links
UNION ALL SELECT 'researchers', COUNT(*) FROM researchers
UNION ALL SELECT 'publication_researchers', COUNT(*) FROM publication_researchers
UNION ALL SELECT 'reference_tags', COUNT(*) FROM reference_tags
UNION ALL SELECT 'v3_reference_tag_links', COUNT(*) FROM v3_reference_tag_links
UNION ALL SELECT 'plant_molecules', COUNT(*) FROM plant_molecules
UNION ALL SELECT 'molecule_plant_sources', COUNT(*) FROM molecule_plant_sources
UNION ALL SELECT 'variety_molecules', COUNT(*) FROM variety_molecules
UNION ALL SELECT 'tps_gene_molecules', COUNT(*) FROM tps_gene_molecules
UNION ALL SELECT 'ghost_variety_molecule_links', COUNT(*) FROM ghost_variety_molecule_links
UNION ALL SELECT 'ghost_variety_plant_links', COUNT(*) FROM ghost_variety_plant_links
UNION ALL SELECT 'descriptor_molecule_links', COUNT(*) FROM descriptor_molecule_links
UNION ALL SELECT 'descriptor_plant_links', COUNT(*) FROM descriptor_plant_links
UNION ALL SELECT 'olfaction_memory', COUNT(*) FROM olfaction_memory
UNION ALL SELECT 'research_entries', COUNT(*) FROM research_entries
UNION ALL SELECT 'molecule_contributions', COUNT(*) FROM molecule_contributions
UNION ALL SELECT 'plant_contributions', COUNT(*) FROM plant_contributions
UNION ALL SELECT 'recipe_contributions', COUNT(*) FROM recipe_contributions
UNION ALL SELECT 'terroir_contributions', COUNT(*) FROM terroir_contributions
UNION ALL SELECT 'olfactory_term_pilot_proposals', COUNT(*) FROM olfactory_term_pilot_proposals
UNION ALL SELECT 'pyrfume_datasets', COUNT(*) FROM pyrfume_datasets
UNION ALL SELECT 'citations', COUNT(*) FROM citations
UNION ALL SELECT 'recettes_formules_reference', COUNT(*) FROM recettes_formules_reference
UNION ALL SELECT 'material_sources', COUNT(*) FROM material_sources
UNION ALL SELECT 'olfaction_memory_article_concepts', COUNT(*) FROM olfaction_memory_article_concepts;

-- 5.2 Articles : identifiants et résumés
SELECT COUNT(*) AS fiches,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS doi_non_vides,
       COUNT(DISTINCT NULLIF(LOWER(TRIM(doi)), '')) AS doi_distincts,
       SUM(pmid IS NOT NULL AND TRIM(pmid) <> '') AS pmid,
       SUM(notes LIKE '%PMID:%') AS pmid_dans_les_notes,
       SUM(notes LIKE '%openAlexId%') AS openalex_dans_les_notes,
       SUM(arxiv_id IS NOT NULL AND TRIM(arxiv_id) <> '') AS arxiv,
       SUM(wikidata_qid IS NOT NULL AND TRIM(wikidata_qid) <> '') AS wikidata,
       SUM(abstract IS NOT NULL AND TRIM(abstract) <> '') AS resumes
  FROM bibliography_entries;

SELECT entry_type, COUNT(*) AS n FROM bibliography_entries GROUP BY entry_type ORDER BY n DESC;

SELECT LOWER(TRIM(doi)) AS doi, COUNT(*) AS fiches, GROUP_CONCAT(id ORDER BY id) AS ids
  FROM bibliography_entries
 WHERE doi IS NOT NULL AND TRIM(doi) <> ''
 GROUP BY LOWER(TRIM(doi))
HAVING COUNT(*) > 1
 ORDER BY fiches DESC, doi;

SELECT SUBSTRING_INDEX(entry_key, '_', 1) AS prefixe_de_cle, COUNT(*) AS n
  FROM bibliography_entries
 GROUP BY prefixe_de_cle
HAVING COUNT(*) >= 5
 ORDER BY n DESC;

SELECT COUNT(*) AS fiches,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS doi_non_vides,
       COUNT(DISTINCT NULLIF(LOWER(TRIM(doi)), '')) AS doi_distincts,
       SUM(deprecated_at IS NOT NULL) AS depreciees
  FROM v3_references;

SELECT SUM(be.id IS NOT NULL) AS presentes_dans_bibliography_entries,
       SUM(be.id IS NULL) AS absentes
  FROM v3_references v3
  LEFT JOIN bibliography_entries be
         ON be.id = (SELECT MIN(b.id) FROM bibliography_entries b
                      WHERE b.entry_key = v3.entry_key
                         OR (v3.doi IS NOT NULL AND TRIM(v3.doi) <> '' AND LOWER(TRIM(b.doi)) = LOWER(TRIM(v3.doi))));

SELECT COUNT(*) AS fiches,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS doi_non_vides,
       COUNT(DISTINCT NULLIF(LOWER(TRIM(doi)), '')) AS doi_distincts,
       SUM(pmid IS NOT NULL AND TRIM(pmid) <> '') AS pmid,
       SUM(abstract IS NOT NULL AND TRIM(abstract) <> '') AS resumes,
       SUM(quotes IS NOT NULL AND TRIM(quotes) <> '') AS avec_citations
  FROM bibliography_sources;

SELECT source_type, COUNT(*) AS n FROM bibliography_sources GROUP BY source_type ORDER BY n DESC;

SELECT type, statut, COUNT(*) AS n,
       SUM(url IS NOT NULL AND TRIM(url) <> '') AS avec_adresse,
       SUM(isbn IS NOT NULL AND TRIM(isbn) <> '') AS avec_isbn
  FROM bibliographie
 GROUP BY type, statut
 ORDER BY n DESC;

SELECT COUNT(*) AS fiches,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS doi_non_vides,
       COUNT(DISTINCT NULLIF(LOWER(TRIM(doi)), '')) AS doi_distincts,
       SUM(pmc_id IS NOT NULL AND TRIM(pmc_id) <> '') AS pmcid,
       SUM(abstract IS NOT NULL AND TRIM(abstract) <> '') AS resumes
  FROM research_publications;

SELECT COUNT(*) AS fiches,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS doi_non_vides,
       COUNT(DISTINCT NULLIF(LOWER(TRIM(doi)), '')) AS doi_distincts,
       SUM(abstract IS NOT NULL AND TRIM(abstract) <> '') AS resumes
  FROM olfaction_memory_sources;

SELECT lang, COUNT(*) AS n FROM source_article_nez GROUP BY lang;

SELECT quality, status, COUNT(*) AS n FROM research_sources GROUP BY quality, status ORDER BY n DESC;

-- Un même DOI dans plusieurs tables d'articles
SELECT doi, GROUP_CONCAT(DISTINCT origine ORDER BY origine) AS tables_, COUNT(*) AS lignes
  FROM (
        SELECT LOWER(TRIM(doi)) AS doi, 'bibliography_entries' AS origine FROM bibliography_entries WHERE doi IS NOT NULL AND TRIM(doi) <> ''
        UNION ALL SELECT LOWER(TRIM(doi)), 'v3_references' FROM v3_references WHERE doi IS NOT NULL AND TRIM(doi) <> ''
        UNION ALL SELECT LOWER(TRIM(doi)), 'bibliography_sources' FROM bibliography_sources WHERE doi IS NOT NULL AND TRIM(doi) <> ''
        UNION ALL SELECT LOWER(TRIM(doi)), 'research_publications' FROM research_publications WHERE doi IS NOT NULL AND TRIM(doi) <> ''
        UNION ALL SELECT LOWER(TRIM(doi)), 'olfaction_memory_sources' FROM olfaction_memory_sources WHERE doi IS NOT NULL AND TRIM(doi) <> ''
        UNION ALL SELECT LOWER(TRIM(doi)), 'molecule_evidence' FROM molecule_evidence WHERE doi IS NOT NULL AND TRIM(doi) <> ''
       ) tous
 GROUP BY doi
HAVING COUNT(DISTINCT origine) > 1
 ORDER BY lignes DESC, doi;

-- 5.3 Liens : par type d'entité et par type de lien
SELECT entity_type, link_type, COUNT(*) AS n,
       COUNT(DISTINCT bibliography_id) AS fiches, COUNT(DISTINCT entity_id) AS entites
  FROM bibliography_entity_links
 GROUP BY entity_type, link_type
 ORDER BY entity_type, n DESC;

SELECT notes, relevance_score, created_by, COUNT(*) AS n,
       MIN(created_at) AS premier, MAX(created_at) AS dernier
  FROM bibliography_entity_links
 GROUP BY notes, relevance_score, created_by
 ORDER BY n DESC
 LIMIT 30;

SELECT DATE_FORMAT(created_at, '%Y-%m-%d %H:%i') AS minute, COUNT(*) AS n
  FROM bibliography_entity_links
 GROUP BY minute
HAVING COUNT(*) >= 50
 ORDER BY minute;

SELECT SUM(be.id IS NOT NULL) AS cle_presente_dans_bibliography_entries,
       SUM(bs.id IS NOT NULL) AS cle_presente_dans_bibliography_sources,
       SUM(be.id IS NOT NULL AND bs.id IS NOT NULL) AS presente_dans_les_deux,
       SUM(be.id IS NULL AND bs.id IS NULL) AS presente_dans_aucune
  FROM bibliography_entity_links bel
  LEFT JOIN bibliography_entries be ON be.id = bel.bibliography_id
  LEFT JOIN bibliography_sources bs ON bs.id = bel.bibliography_id;

SELECT 'molecule' AS entity_type, COUNT(*) AS liens_sans_entite
  FROM bibliography_entity_links bel LEFT JOIN molecules m ON m.id = bel.entity_id
 WHERE bel.entity_type = 'molecule' AND m.id IS NULL
UNION ALL
SELECT 'plant', COUNT(*)
  FROM bibliography_entity_links bel LEFT JOIN plants p ON p.id = bel.entity_id
 WHERE bel.entity_type = 'plant' AND p.id IS NULL;

SELECT entity_type, link_type, COUNT(*) AS n,
       COUNT(DISTINCT reference_id) AS references_, COUNT(DISTINCT entity_id) AS entites,
       SUM(context IS NOT NULL AND TRIM(context) <> '') AS avec_contexte
  FROM reference_entity_links
 GROUP BY entity_type, link_type
 ORDER BY entity_type, n DESC;

SELECT relevance, COUNT(*) AS n, COUNT(DISTINCT bibliography_id) AS fiches, COUNT(DISTINCT axis_id) AS axes
  FROM bibliography_axis_links
 GROUP BY relevance
 ORDER BY n DESC;

SELECT ra.id AS axis_id, ra.code, COUNT(bal.id) AS liens
  FROM research_axes ra
  LEFT JOIN bibliography_axis_links bal ON bal.axis_id = ra.id
 GROUP BY ra.id, ra.code
 ORDER BY liens DESC;

SELECT link_type, confidence, COUNT(*) AS n,
       SUM(excerpt IS NOT NULL AND TRIM(excerpt) <> '') AS avec_extrait
  FROM axis_reference_links
 GROUP BY link_type, confidence
 ORDER BY n DESC;

SELECT axis_id, COUNT(*) AS n,
       SUM(evidence IS NOT NULL AND TRIM(evidence) <> '') AS avec_preuve
  FROM axis_source_nez
 GROUP BY axis_id
 ORDER BY n DESC;

SELECT genomic_axis, link_type, COUNT(*) AS n,
       SUM(excerpt IS NOT NULL AND TRIM(excerpt) <> '') AS avec_extrait
  FROM genomic_molecule_links
 GROUP BY genomic_axis, link_type
 ORDER BY n DESC;

SELECT genomic_axis, link_type, COUNT(*) AS n,
       SUM(excerpt IS NOT NULL AND TRIM(excerpt) <> '') AS avec_extrait
  FROM genomic_plant_links
 GROUP BY genomic_axis, link_type
 ORDER BY n DESC;

SELECT relationship_type, COUNT(*) AS n,
       COUNT(DISTINCT publication_id) AS publications, COUNT(DISTINCT molecule_id) AS molecules
  FROM publication_molecule_links
 GROUP BY relationship_type
 ORDER BY n DESC;

SELECT study_type, COUNT(*) AS n FROM publication_molecules GROUP BY study_type ORDER BY n DESC;
SELECT is_primary, COUNT(*) AS n FROM publication_methods GROUP BY is_primary;
SELECT is_key_finding, COUNT(*) AS n FROM publication_extraction_methods GROUP BY is_key_finding;
SELECT is_key_finding, COUNT(*) AS n FROM publication_transformations GROUP BY is_key_finding;

SELECT link_type, match_method, verified, COUNT(*) AS n,
       COUNT(DISTINCT evidence_id) AS enonces, COUNT(DISTINCT bibliography_id) AS fiches
  FROM evidence_bibliography_links
 GROUP BY link_type, match_method, verified
 ORDER BY n DESC;

SELECT COUNT(*) AS n, COUNT(DISTINCT article_id) AS articles, COUNT(DISTINCT source_id) AS sources,
       SUM(citation_context IS NOT NULL AND TRIM(citation_context) <> '') AS avec_contexte
  FROM olfaction_memory_article_sources;

SELECT COUNT(*) AS n, COUNT(DISTINCT entry_id) AS entrees, COUNT(DISTINCT source_id) AS sources,
       SUM(citation_context IS NOT NULL AND TRIM(citation_context) <> '') AS avec_contexte
  FROM research_entry_sources;

-- Liens rangés en JSON dans une fiche
SELECT SUM(JSON_LENGTH(linked_molecule_ids) > 0) AS fiches_avec_molecules,
       SUM(JSON_LENGTH(linked_plant_ids) > 0) AS fiches_avec_plantes,
       SUM(JSON_LENGTH(linked_recette_ids) > 0) AS fiches_avec_recettes
  FROM bibliography_entries;

SELECT SUM(JSON_LENGTH(bibliography_ids) > 0) AS entrees_avec_fiches FROM research_entries;

SELECT axis_primary_code, COUNT(*) AS n FROM v3_references GROUP BY axis_primary_code ORDER BY n DESC;

-- 5.4 Extraits et énoncés
SELECT claimType, status, COUNT(*) AS n FROM research_claims GROUP BY claimType, status ORDER BY n DESC;

SELECT entity_type, confidence, COUNT(*) AS n,
       SUM(doi IS NOT NULL AND TRIM(doi) <> '') AS avec_doi,
       SUM(reference_id IS NOT NULL AND TRIM(reference_id) <> '') AS avec_reference,
       SUM(claim_summary IS NOT NULL AND TRIM(claim_summary) <> '') AS avec_enonce
  FROM molecule_evidence
 GROUP BY entity_type, confidence
 ORDER BY n DESC;

SELECT note_type, COUNT(*) AS n, COUNT(DISTINCT reference_id) AS references_
  FROM reference_notes
 GROUP BY note_type
 ORDER BY n DESC;

-- 5.5 Citations entre articles, auteurs, étiquettes
SELECT citation_type, verified, COUNT(*) AS n FROM reference_citations GROUP BY citation_type, verified ORDER BY n DESC;

SELECT relation_type, data_source, COUNT(*) AS n,
       COUNT(DISTINCT source_id) AS fiches_sources,
       SUM(target_id IS NOT NULL) AS cible_dans_la_base
  FROM bibliography_cross_citations
 GROUP BY relation_type, data_source
 ORDER BY n DESC;

SELECT COUNT(*) AS auteurs,
       SUM(orcid IS NOT NULL) AS avec_orcid,
       SUM(openalex_id IS NOT NULL) AS avec_openalex,
       SUM(wikidata_qid IS NOT NULL) AS avec_wikidata
  FROM bibliography_authors;

SELECT SUM(bibliography_entry_id IS NOT NULL) AS vers_bibliography_entries,
       SUM(v3_reference_id IS NOT NULL) AS vers_v3_references
  FROM bibliography_author_links;

SELECT category, COUNT(*) AS etiquettes, SUM(usage_count) AS usages FROM reference_tags GROUP BY category ORDER BY etiquettes DESC;

-- 5.6 À part : liens avec source
SELECT 'plant_molecules' AS t, COUNT(*) AS n, SUM(source IS NOT NULL AND TRIM(source) <> '') AS avec_source FROM plant_molecules
UNION ALL SELECT 'molecule_plant_sources', COUNT(*), SUM(refs IS NOT NULL AND JSON_LENGTH(refs) > 0) FROM molecule_plant_sources
UNION ALL SELECT 'variety_molecules', COUNT(*), SUM(source IS NOT NULL AND TRIM(source) <> '') FROM variety_molecules
UNION ALL SELECT 'tps_gene_molecules', COUNT(*), SUM(source_reference IS NOT NULL AND TRIM(source_reference) <> '') FROM tps_gene_molecules
UNION ALL SELECT 'ghost_variety_molecule_links', COUNT(*), SUM(source_reference IS NOT NULL AND TRIM(source_reference) <> '') FROM ghost_variety_molecule_links
UNION ALL SELECT 'ghost_variety_plant_links', COUNT(*), SUM(source_reference IS NOT NULL AND TRIM(source_reference) <> '') FROM ghost_variety_plant_links
UNION ALL SELECT 'descriptor_molecule_links', COUNT(*), SUM(source IS NOT NULL AND TRIM(source) <> '') FROM descriptor_molecule_links
UNION ALL SELECT 'descriptor_plant_links', COUNT(*), SUM(source IS NOT NULL AND TRIM(source) <> '') FROM descriptor_plant_links;

SELECT source, COUNT(*) AS n FROM plant_molecules GROUP BY source ORDER BY n DESC LIMIT 30;

-- Fiches d'entité qui portent une colonne de références en texte libre
SELECT TABLE_NAME, COLUMN_NAME, DATA_TYPE
  FROM information_schema.COLUMNS
 WHERE TABLE_SCHEMA = DATABASE()
   AND (COLUMN_NAME IN ('references', 'refs', 'bibliographicReferences', 'bibliography_refs', 'coconut_citations', 'citation')
        OR COLUMN_NAME LIKE '%source_reference%' OR COLUMN_NAME LIKE '%\_sources' OR COLUMN_NAME LIKE '%\_doi')
 ORDER BY TABLE_NAME, COLUMN_NAME;


-- 5.7 Hors inventaire : les arêtes de `research_edges` relient-elles un énoncé à sa source ?
SELECT from_type, to_type, edge_type, COUNT(*) AS n
  FROM research_edges
 GROUP BY from_type, to_type, edge_type
 ORDER BY n DESC;
```

## 6. Appels sortants vers un service bibliographique

Liste complète : `docs/bibliographie/appels-sortants.tsv`, écrite par le même outil (82 couples procédure × service). Une ligne par procédure et par service : le fichier où part l'appel, l'accès, l'adresse, la chaîne d'appels, le cache et les pages qui appellent la procédure. Pour le détail d'une procédure : `pnpm exec tsx tools/inventaire-bibliographie.ts --appels <procédure>`.

Lecture statique, comme pour les tables : un appel compte quand le corps d'une procédure, ou une fonction qu'il nomme, appelle `fetch` (ou le client OpenAlex) avec une adresse d'un des six services. « Cache » nomme ce qui garde la réponse ; « non » veut dire que chaque appel de la procédure part sur le réseau.

### Par service

| Service | Procédures | Publiques | Connexion | Admin | Sans cache |
|---|---|---|---|---|---|
| OpenAlex | 9 | 5 | 0 | 4 | 1 (`system.openAlex`, qui lit `/rate-limit`, gratuit) |
| Europe PMC | 1 (+ le pilote) | 0 | 0 | 1 | toutes |
| Semantic Scholar | 1 | 0 | 0 | 1 | toutes |
| Crossref | 4 | 2 | 1 | 1 | toutes |
| PubMed / NCBI | 8 | 3 | 0 | 5 | toutes |
| Wikidata | 59 | 13 | 0 | 46 | 57 (seules deux procédures d'administration passent par un cache) |

### OpenAlex, après l'étape 1

Toutes les procédures passent par `getOpenAlexClient()` (`server/_core/openalex.ts`) : cache en mémoire de 24 h pour une recherche, de 30 jours pour une lecture par DOI.

| Procédure | Accès | Cache en plus |
|---|---|---|
| `bibliography.enrichFromTitle` | publique | — |
| `bibliography.searchOpenAlex` | publique | — |
| `bibliography.searchOpenAlexForMolecule` | publique | — |
| `timeline.getEntityTimeline` | publique | — |
| `timeline.getTimelineData` | publique | — |
| `sparql.federatedOpenAlex` | admin | `_sparqlCache` en mémoire et table `sparql_cache` |
| `sparql.papersForMoleculeWithFallback` | admin | — |
| `bibliographyPilot.controlerLesDoi` | admin | — |
| `system.openAlex` | admin | aucun (lit `/rate-limit`) |

`advanced-search.ts` ne fait que nommer l'adresse d'OpenAlex dans une liste de sources ; il n'appelle rien.

### Les autres services

| Service | Procédure | Accès | Fichier | Cache |
|---|---|---|---|---|
| Europe PMC | `bibliography.searchEuropePMC` | admin | `server/routers/bibliography.ts:729` | non |
| Semantic Scholar | `bibliography.searchSemanticScholar` | admin | `server/routers/bibliography.ts:704` | non |
| Crossref | `bibliography.enrichFromDOI` | publique | `server/routers/bibliography.ts:441` | non |
| Crossref | `crossref.getWorkByDoi` | publique | `server/routers/crossref.ts:16` | non |
| Crossref | `crossref.fetchCitations` | connexion | `server/routers/crossref.ts:16` | non |
| Crossref | `crossref.batchFetchCitations` | admin | `server/routers/crossref.ts:16` | non |
| PubMed / NCBI | `bibliographySources.getPubChemLiterature` | publique | `server/routers/bibliography-sources.ts:118` | non |
| PubMed / NCBI | `ncbiTaxonomy.getByTaxId`, `ncbiTaxonomy.getGenbankSequences` | publique | `server/routers/ncbi-taxonomy.ts:24` | non |
| PubMed / NCBI | `ncbiTaxonomy.batchEnrichPlants`, `getLineage`, `getStatus`, `searchByName` | admin | `server/routers/ncbi-taxonomy.ts:24` | non |
| PubMed / NCBI | `phyloBatch.batchByGenus` | admin | `server/routers/phylo-batch.ts:55` | non |

Wikidata : 59 procédures, la plupart des outils d'administration (`wikidataSync.*`, `lotus.*`, `sparql.*`, `wikidataPhylo.*`). Les 13 publiques, toutes sans cache : `cinemaSmellscapes.searchFilmsWithBotanicalContext`, `lotus.previewPlant`, `moleculesQid.validateQidViaCas`, `plants.getTaxonomyTree`, `sparql.collectionsForPlant`, `sparql.papersForMolecule`, `timeline.getMoleculeDiscoveries`, `timeline.getTimelineData`, `wikidataKg.getMoleculeKG`, `wikidataPhylo.getConservationStatus`, `wikidataPhylo.getCrossIdentifiers`, `wikidataPhylo.getCultivars`, `wikidataPhylo.getTaxonomicHierarchy`. Le client commun est `sparqlQuery()` (`server/utils/sparql.ts` : User-Agent du site, nouvel essai sur 429 et 503) ; certains routeurs appellent encore `fetch` directement.

### Ce que l'outil ne voit pas, et ce qui a été ajouté à la main

- Le pilote (`bibliographyPilot.lancer`, étape 2, admin) appelle OpenAlex, Wikidata (`sparqlQuery`, avec le point de terminaison des articles `query-scholarly.wikidata.org` en fédération) et Europe PMC (`readEuropePmcAnnotations`, `server/_core/europepmc.ts`). L'outil ne le rattache pas : les méthodes sont rangées dans une liste et appelées par leur rang. C'est pourquoi `server/_core/europepmc.ts` sort dans « appels qu'aucune procédure n'atteint ». Cache : le client OpenAlex pour OpenAlex ; une mémoire de 24 h propre au pilote pour Wikidata et Europe PMC.
- Sept `fetch` dont l'adresse est calculée (`server/_core/geocoding.ts`, `llm.ts`, `notification.ts`, `server/europeana.ts`, `variety-images.ts`, `wikidata-sync.ts:368`, `server/storage.ts`) : aucun ne vise un des six services d'après sa lecture (géocodage, modèle de langage, notifications, images, stockage).
- Hors des six services, d'autres sources sont appelées et ne sont pas détaillées ici : PubChem (12 procédures), GBIF (12), Europeana (13), POWO (8), LOTUS (`lotus.naturalproducts.net`, 5), Nominatim (2), Species+, Open-Meteo, Wikimedia Commons, Wikipédia.
- Six chaînes nomment un service sans appel relevé ; lues une à une, ce sont des adresses écrites pour être affichées ou passées à un autre appel (par exemple `advanced-search.ts:132`), pas des appels manqués.

## 7. Relevé hors périmètre

Rien de ce qui suit n'est corrigé. Chaque point a été lu dans le code au commit indiqué en tête.

1. Sécurité. `bibliography.importFromPubMed` (`server/routers/bibliography.ts`) est une `protectedProcedure` : une session suffit. Son entrée `pmid` (`z.string()`, sans forme imposée) est collée telle quelle dans une requête passée à `sql.raw` (`… WHERE notes LIKE '%PMID:${pmid}%'`) quand aucun DOI n'est fourni. C'est une injection SQL ouverte à tout compte connecté. Dans le même fichier, `linkToMolecule`, `linkToPlant`, `linkToRecette`, `linkToTerroir` et la recherche par DOI de `importFromPubMed` construisent aussi leur SQL par `sql.raw`, avec `JSON.stringify` pour seul échappement. `importFromOpenAlex`, juste en dessous, utilise des requêtes paramétrées.
2. `bibliography_entity_links.bibliography_id` est lu contre deux tables. Les procédures `bibliography.*` et `timeline.*` le joignent à `bibliography_entries.id` ; `bibliographySources.getByMolecule` et `getByPlant` le joignent à `bibliography_sources.id`. Aucune clé étrangère ne tranche. La requête 5.3 compte les clés présentes dans l'une, l'autre ou les deux.
3. `getAllBibliographyEntries` (`server/db/bibliography.ts`), que servent `bibliography.list` et `bibliography.exportBibTeX`, filtre les fiches de `bibliography_entries` par `reference_entity_links.reference_id`, qui est une clé de `v3_references`. Les filtres « type d'entité » et « avec ou sans lien » de `/bibliographie` comparent donc des identifiants de deux tables différentes.
4. `v3Migration.runMigration` copie les références V3 vers `bibliography_entries` sous de nouveaux identifiants, sans colonne de correspondance (seule `entry_key` relie les deux lignes), et ne migre pas les tables accrochées à `v3_references` (`reference_entity_links`, `axis_reference_links`, `reference_notes`, `v3_reference_tag_links`). L'axe principal passe dans le texte de `notes`, les axes secondaires dans `tags` (`axe:<code>`) ; aucun lien n'est créé dans `bibliography_axis_links`. Après un lot, elle exécute `UPDATE v3_references SET deprecated_at = NOW() WHERE deprecated_at IS NULL` : toutes les références sont marquées dépréciées, pas seulement celles du lot.
5. Le PMID et l'identifiant OpenAlex des imports vont dans `notes`, pas dans `pmid` ni dans une colonne dédiée. La clé d'une fiche importée d'OpenAlex est `openalex_<horodatage>` : elle ne dit rien de l'article.
6. `bibliography.linkToRecette` et `linkToTerroir` écrivent par défaut `link_type = 'formulation'` et `'geographic'`, deux valeurs absentes de l'énumération de la colonne.
7. `bibliographySources.getByPlant` cherche `entity_type IN ('plant', 'civilization')` avec l'identifiant d'une plante : un lien de civilisation au même numéro sort sur la fiche de la plante.
8. `bibliographyExportRouter` (`server/routers/bibliography-export.ts`) est importé dans `server/routers.ts` mais n'est monté nulle part. La page `/bibliographie/export` appelle `trpc.bibliography.generateBulkCitations`, qui n'existe pas sous ce nom (une procédure `citationExport.generateBulkCitations` existe).
9. 32 procédures écrivent dans une table retenue avec une simple session (`protectedProcedure`) : `autoLinking.batchCreate`, `axisReferenceLinks.bulkCreate`, `axisReferenceLinks.create`, `axisReferenceLinks.delete`, `axisReferenceLinks.update`, `bibliography.applyEnrichment`, `bibliography.autoLinkByLLM`, `bibliography.importFromOpenAlex`, `bibliography.importFromPubMed`, `bibliography.linkToAxis`, `bibliography.unlinkFromAxis`, `bibliographySources.linkToExtractionMethod`, `crossref.fetchCitations`, `genomicLinks.bulkCreateMoleculeLinks`, `genomicLinks.bulkCreatePlantLinks`, `genomicLinks.moleculeLinks.create`, `genomicLinks.moleculeLinks.delete`, `genomicLinks.plantLinks.create`, `genomicLinks.plantLinks.delete`, `referenceCitations.update`, `referenceEntityLinks.create`, `referenceNotes.create`, `referenceNotes.delete`, `referenceNotes.update`, `referenceTags.addToReference`, `referenceTags.create`, `referenceTags.delete`, `referenceTags.removeFromReference`, `referenceTags.update`, `v3References.updateReadStatus`, `v3References.updateRelevance`, `v3References.updateUserNotes`. Aucune procédure publique n'écrit dans une table retenue.
10. Les exports Drizzle `researchClaims` et `researchSources` ne décrivent pas les tables réelles : ils nomment `claim_id`, `source_id`, `region`, `url`, quand la base porte `claimId`, `sourceId` et ni `region` ni `url`. Les trois lectures passent par du SQL brut ; une lecture par Drizzle échouerait.
11. Tables peuplées d'après l'estimation du 23.10 et sans aucun accès relevé : `evidence_bibliography_links` (133), `molecule_evidence` (64), `bibliographie` (21), `source_article_nez` (13), `axis_source_nez` (13), `olfaction_memory_sources` (12), `olfaction_memory` (8). Hors inventaire, `research_edges` (12) est dans le même cas.
12. Tables retenues servies par des procédures qu'aucune page n'appelle : `research_sources`, `axis_reference_links`, `genomic_molecule_links`, `publication_extraction_methods`, `reference_notes`, `reference_tags`, `v3_reference_tag_links`.
13. Rôles en double : `publication_molecule_links` (113 lignes estimées, lue) et `publication_molecules` (vide, écrite) ; `bibliography_axis_links` (129) et `axis_reference_links` (vide) ; `bibliography_cross_citations` (622) et `reference_citations` (2) ; `bibliography_authors` (vide) face au texte `authors`.
14. Code jamais appelé : `importBibliographyFromJson`, `getLinksByEntityType` et `getHeritageConservationLinks` (`server/db/bibliography.ts`) ; neuf fonctions de `server/db/research-data.ts`.
15. `moleculesAdmin.delete` et `plantsAdmin.delete` vident une liste de tables liées à l'entité supprimée. `bibliography_entity_links` et `reference_entity_links` n'y sont pas : leurs liens restent, sans entité (requête 5.3, « liens sans entité », pour `bibliography_entity_links`).
