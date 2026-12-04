# Rapport du lot B — des API qui ne cassent pas

État au 02.12.2026. Les six étapes sont faites, ainsi que les décisions et les deux ajouts du 02.12. Branche `claude/admiring-darwin-r9vc1a`, recalée sur le sommet de `claude/charming-edison-6tnuvl` (`78bb58b6`, lot 1 bis compris). Aucune donnée modifiée, aucune migration appliquée, `CLAUDE.md` inchangé.

## L'essentiel

- **Test de fumée.** Il exerce 953 des 954 procédures publiques de lecture, sur le schéma réel du 14.11 : 0 échec. Au départ, il n'en exerçait que 483 (celles sans argument).
- **30 procédures corrigées** : les 13 de la sonde du 24.11, `cinemaSmellscapes.list`, et 16 autres que l'extension du test aux procédures à argument a fait apparaître.
- **Plus aucune table entière servie d'un bloc** par les neuf procédures de plus de 10 Mo : 100 lignes par défaut, 1 000 au plus. 68 écrans adaptés.
- **Rien n'est mesuré** en taille ni en durée : la base de test a trois lignes par table. Les requêtes à rejouer sur une copie complète sont en fin de rapport.

## Décisions du 02.12, appliquées

| Point | Décision | Fait |
|---|---|---|
| Tri des listes de molécules | Par nom partout, identifiant en second critère. | Déjà en place : `ORDER BY name, id` dans `getMoleculesPage`. L'ordre suit les codes des caractères (`utf8mb4_bin`) ; l'ordre alphabétique naturel est renvoyé au lot E, après essai sur TiDB. |
| Introduction de la page Conservation | « Chaque plante perdue emporte une odeur : un mélange de molécules qui lui est propre, et les savoirs qui l'accompagnent. » | Remplacée. |
| Phrase retirée de « Molécules en péril » | « Si ces plantes disparaissent, la base perd la seule source qu'elle connaisse pour ces composés. » | Mise à sa place. |
| Les 66 écrans qui chargent l'ensemble | Laissés en l'état ; mesure d'abord, reprise des plus lourds au lot E avec des filtres côté serveur. | Rien de changé. |
| `molecule_plant_sources.references` | Corriger la déclaration, tester le SQL de l'insertion sans écrire. | Voir ci-dessous : la colonne existe, sous le nom `refs`. |

**`molecule_plant_sources` : la colonne s'appelle `refs`.** Le schéma du 14.11 porte une colonne `refs json`, que la déclaration nommait `references`. J'ai corrigé le nom dans la déclaration plutôt que de retirer la propriété : c'est le même défaut que `network.getRelationships`, et retirer la propriété aurait laissé une colonne réelle non déclarée. `server/molecule-plant-sources-insert.test.ts` vérifie, sur le SQL généré et sans connexion, que l'insertion de `moleculePlantSources.add` ne nomme plus `references`, que toutes les colonnes nommées existent dans le schéma réel, et que déclaration et base ont les mêmes colonnes. Si tu préfères la retirer, c'est une ligne.

| Commit | Contenu |
|---|---|
| `cd98ed74` | Page Conservation : les deux phrases. |
| `39012d5d` | `molecule_plant_sources` : `references` → `refs`, et son test. |
| `42c9c8d2` | `COPY deploy ./deploy` dans l'image. |
| `fb5bb34b` | `deploy/verifier-tidb.mjs`, `server/verifier-tidb.ts`, texte partagé des trois requêtes, tests. |

### Ajout A — `deploy/` dans l'image

`COPY deploy ./deploy` dans l'étape d'exécution. Aucun secret dans ce dossier : les scripts lisent leurs réglages dans l'environnement ; les seules occurrences de « password » sont des noms de variables et un exemple `mysql://user:pass@127.0.0.1`. Ni adresse de base réelle, ni hôte, ni clé.

À savoir : `deploy/test-db/load.mjs` part aussi dans l'image. Il vide la base qu'on lui désigne, mais refuse toute base dont le nom ne finit pas par `_test`.

### Ajout B — `deploy/verifier-tidb.mjs`

```bash
node deploy/verifier-tidb.mjs
```

- Les contrôles sont dans `server/verifier-tidb.ts`, compilé avec le serveur (`dist/verifier-tidb.js`, ajouté à `pnpm build` et `pnpm build:standalone`). Le fichier de `deploy/` n'est qu'un lanceur : c'est ce qui lui permet de passer par `createAppPool` dans l'image, où seul `dist/` existe.
- **Lecture seule.** Toute instruction passe par `readOnly()`, qui n'accepte que `SELECT`, `SHOW` et `EXPLAIN SELECT` (jamais `EXPLAIN ANALYZE`, qui exécute). 23 tests, dont un qui lit le source et refuse tout envoi à la base hors de cette garde. Une seule instruction échappe au script : le `SET SESSION group_concat_max_len` que le pool de l'application envoie de lui-même à l'ouverture de la connexion, et que le premier contrôle vérifie.
- **Rien n'identifie la base** dans la sortie : adresse, hôte, compte, mot de passe et nom de base sont retirés de tout texte, y compris des messages d'erreur du pilote (testé).
- Les trois requêtes à `GROUP_CONCAT` sont celles de l'application, au caractère près : leur texte est partagé (`server/db/verifiableQueries.ts`) entre le script et `plantVarieties.getExclusiveMolecules`, `correlations.getCrossDomainMolecules` (47 avertissements le 24.11) et `plants.getEndangered` (19). Les requêtes des `EXPLAIN` et des durées sont des équivalents écrits à la main des requêtes Drizzle.
- Sortie : une ligne par contrôle, « OK » ou « ÉCART », avec la valeur lue ; 22 lignes et un bilan. Une durée de plus de 5 s donne « ÉCART ». Code de sortie 0, 1 (écart) ou 2 (base injoignable). `VERIF_GENRE` change le genre des requêtes par genre (Lavandula par défaut).
- Lancé sur la base de test : 20 OK, 2 écarts attendus (3 molécules exclusives, pas 135).
- Au passage, `plants.getEndangered` avec une liste de statuts vide renvoie une liste vide ; elle envoyait `IN ()`, que la base refuse.

Non vérifié : le script n'a tourné que sur MySQL 8.0.46. Le format d'`EXPLAIN` de TiDB diffère ; le script recopie les colonnes telles qu'elles viennent.

## Ce qui est fait, commit par commit

### Étapes 1 et 2

| Commit | Contenu |
|---|---|
| `7a3b40bb` | Chargeur de la base de test (`deploy/test-db/load.mjs`), test de fumée (`server/api-smoke.test.ts`), workflow `api-smoke.yml` (MySQL 8.0). `protectedProcedure` et `adminProcedure` portent une marque (`meta.access`). |
| `2340c95a` | Huit requêtes réécrites sur les tables et colonnes qui existent. |
| `a3335a1c` | `formulas.getHistory`, `moleculeNotes.listMine`, `sharedCollections.listMine` réservées. |
| `7f71aff3` | `wikidataKg.getMoleculeKG` renvoie un statut ; `cinemaSmellscapes` lit les colonnes JSON déjà décodées. |
| `e7239dea` | Tests de non-régression (`server/api-corrections-lot-b.test.ts`). |
| `79a82a03` | Ton dépôt : `deploy/schema/schema-2026-11-14.sql`, ses adaptations, son script. |
| `56548722` | Le schéma du 14.11 remplace ma reconstruction, retirée avec son générateur. |

**Schéma du 14.11.** Il se charge tel quel dans MySQL 8.0.46, en local et dans l'intégration continue : 293 tables, 4 143 colonnes, 3 vues (interrogeables), 139 clés étrangères, 550 index secondaires. Aucune instruction refusée. Les lignes synthétiques sont semées avec `FOREIGN_KEY_CHECKS=0`.

**Écarts avec ma reconstruction du 23.10**, colonne par colonne :

| Élément | Écart |
|---|---|
| Tables, colonnes, ordre, types, NULL, interclassements | Aucun. |
| Valeurs par défaut | 2 : `research_axes.axis_code` et `research_entries.entry_code` ont une chaîne vide par défaut ; l'inventaire CSV ne distinguait pas « vide » de « aucune ». |
| Clés primaires et uniques (419) | 1 : `data_quality_remediation_cases (case_type, group_key)`, sans préfixe dans le schéma réel ; ma reconstruction en posait un de 384 caractères. |
| Absents de la reconstruction | 139 clés étrangères, 404 index non uniques, 3 vues. |

Détail des 14 premières procédures corrigées (cause, correctif) : tableau « Procédures corrigées », plus bas.

### Réponse à tes trois points

| Commit | Contenu |
|---|---|
| `eb262e43` | `plantVarieties.getExclusiveMolecules` garde le sens « exclusives » et renvoie `totalPlantCount`, `linkSources` (valeurs distinctes de `plant_molecules.source`) et `linksWithoutSource`. Page Conservation : texte demandé ; chaque carte affiche « reliée à N plante(s) dans la base » et « Source du lien (importée) : … », ou « non renseignée ». |

Règles du gabarit : aucune modification de données, donc aucun script `deploy/` à écrire. La seule donnée nouvelle à l'écran est la source du lien, étiquetée « importée » ; le nombre de plantes est présenté comme un état de la base.

### Étape 3 — `GROUP_CONCAT`

| Commit | Contenu |
|---|---|
| `3cfe09b2` | `SET SESSION group_concat_max_len = 1048576` à l'ouverture de chaque connexion des pools (`server/db/mysqlPool.ts`). `DB_GROUP_CONCAT_MAX_LEN` change la valeur. Un refus du serveur est journalisé, sans bloquer la connexion. |

- `JSON_ARRAYAGG` écarté : il n'accepte ni `DISTINCT` ni `ORDER BY`, que les 17 `GROUP_CONCAT` du dépôt (7 fichiers) utilisent.
- Le test de fumée échoue sur l'avertissement 1260 (vérifié : MySQL le compte bien). Un test passe une liste de 12 003 caractères par les deux accès à la base, sans troncature ni avertissement.
- **Non vérifié sur TiDB 8.5** : la documentation PingCAP n'était pas joignable depuis la session. Je m'appuie sur ce que tu en rapportes (variable décrite, 1 024 par défaut).

### Étape 6, première partie — JSON et test de fumée étendu

| Commit | Contenu |
|---|---|
| `aae66950` | `readJsonColumn` et `readJsonList` (`server/db/jsonColumn.ts`) : acceptent une valeur déjà décodée ou une chaîne, ne lèvent jamais. |
| `0d8fcdfa` | Le test de fumée fabrique un argument minimal à partir du schéma de validation. 16 erreurs corrigées. |

**Les 14 `JSON.parse` relevés.** 7 lisent une colonne et passent par la fonction commune (`wikidataKg.getStoredKG`, `tobacco` ×3, `plants` ×2, `zenodoOlfactoryPilot`), plus `pyrfume` ×2, trouvés ensuite. 7 gardent un `JSON.parse` strict, volontairement : six lisent la réponse d'un modèle de langage dans un `try` qui signale l'échec, un restaure un état (`history`), où une valeur illisible doit arrêter l'opération.

**Test de fumée étendu.**

| | Publiques de lecture | Sans erreur | « Introuvable » | Appel externe coupé | Non exercées | En échec |
|---|---|---|---|---|---|---|
| Étape 1 (sans argument) | 967 | 472 | — | 0 | 481 | 14 |
| Extension, avant correctifs | 964 | 921 | 4 | 22 | 1 | 16 |
| Aujourd'hui | 954 | 924 | 7 | 22 | 1 | 0 |

- 480 procédures sont appelées avec un argument inventé (identifiant 1, chaîne courte, première valeur d'un enum).
- Un échec fait échouer le test s'il touche une procédure sans argument, ou une procédure qu'une page hors administration appelle. Les autres sont listés dans la sortie.
- Non exercée : `p5data.gcms`. 22 procédures s'arrêtent à la coupure du réseau, voulue : elles ne sont pas vérifiées au-delà.
- De 964 à 954 : trois procédures retirées et deux ajoutées par la pagination, neuf exports passés aux administrateurs.

### Étape 4 — pagination

| Commit | Contenu |
|---|---|
| `aee74b5c` | Serveur. `server/_core/pagination.ts` : `limit` (100 par défaut, 1 000 au plus), `offset`, `total`, `nextOffset`. |
| `e19256ea` | Client : 68 écrans adaptés (`client/src/hooks/useAllPages.ts`). |

| Procédure du brief | Devenue |
|---|---|
| `molecules.list`, `molecules.getAll` | **Retirées**, remplacées par `molecules.listPage` : pagination, recherche par la base (nom, nom IUPAC, CAS, famille, profil olfactif), filtres, choix des champs, total. |
| `plantMoleculeLinks.getAll` | **Retirée**, remplacée par `plantMoleculeLinks.listPage`. |
| `contributor.getAllPlantMoleculeLinks` | Paginée. Elle déclarait `limit` et `offset` sans les appliquer. |
| `parcoursOlfactif.getMoleculesWithFilters` | Paginée ; filtres faits par la base (elle chargeait la table puis filtrait en mémoire). |
| `parcoursOlfactif.getEnrichedPlantMoleculeLinks`, `moleculeScientificData.getWithCas` | Paginées. |
| `export.molecules`, `importExport.exportMoleculesJSON` | Réservées aux administrateurs, avec les sept autres exports complets (`export.*`, `importExport.export*`). |

- Les anciennes procédures sont retirées plutôt que plafonnées : une liste tronquée en silence aurait été pire qu'une erreur de compilation. C'est la compilation complète du client qui a révélé 36 appels écrits `trpc.molecules?.list`, invisibles à ma première recherche.
- **Choix des champs.** Sans `fields`, sept colonnes d'enrichissement ne partent plus : `pubchemSynonyms`, `coconutOrganisms`, `coconutCitations`, `wikidataKgData`, `ifraData`, `references`, `inchi`. Aucun des écrans ne les utilisait, sauf `AdminReferences`, qui demande `references` explicitement.
- Les exports « fichiers datés » ne sont pas faits : les exports restent des procédures, désormais réservées.
- **Périmètre.** Seules les neuf procédures du brief sont traitées. D'autres renvoient une table entière (`plants.list`, `recettes.list`, `accords.list`, `terroirs.getAll`…) : non mesurées, non touchées.

**Pages dont l'affichage change.**

| Page | Changement |
|---|---|
| Recherche globale (Ctrl K) | Molécules cherchées par le serveur, 5 résultats. La recherche porte aussi sur le CAS, le nom IUPAC et le profil olfactif (avant : nom et famille). |
| Explorer par odeur | Recherche par le serveur, 10 résultats, mêmes champs. |
| Liaison plante–molécule, onglet « Liaisons existantes » | 100 liaisons par page, boutons « Précédentes » et « Suivantes », compteur « Liaisons 1 à 100 sur N ». Avant : toute la table dans une zone défilante. |
| Conservation | Texte et cartes de « Molécules en péril » (point 3 ci-dessus). |
| Fiche molécule, onglet Knowledge Graph ; Enrichissement KG (administration) | État « pas de données » au lieu d'une erreur quand la molécule n'a pas de QID. |
| 66 écrans chargeant toutes les molécules ou toutes les liaisons | Mêmes données, chargées par pages de 1 000 ; molécules triées par nom ; l'attente initiale peut s'allonger sur les graphes de liaisons (une requête par millier de liaisons, quatre de front). Liste en annexe. |
| Survol d'une carte de molécule | Précharge la première page, plus la table entière. |

Vérifié à l'écran (construction autonome, Chromium, base de test) : Molécules, Conservation, Explorer par odeur, Graphe plante–molécule, Liaison plante–molécule, Comparer. Aucune erreur de script ; les requêtes attendues partent. Les 62 autres écrans ne sont vérifiés que par la compilation.

### Étape 5 — lenteurs

| Commit | Contenu |
|---|---|
| `f73cd45b` | Corrections ci-dessous, et `deploy/schema/propositions-index-lot-b.sql` (non appliqué). |

Aucun temps mesuré, comme convenu. Lecture des requêtes des trois appels groupés :

| Appel groupé | Procédure | Constat | Correctif |
|---|---|---|---|
| 29,4 s | `referenceEntityLinks.suggestLinks` | Pour chacune des 100 références : relecture de 500 molécules et 500 plantes, puis une requête par molécule et par plante. Jusqu'à 100 000 allers-retours. | Trois requêtes, liens existants en mémoire. Mêmes suggestions. |
| 29,4 s | `referenceCitations.getStats` | Tous les identifiants distincts rapatriés pour en lire le nombre ; sept agrégats en série. | `COUNT(DISTINCT)` par la base. |
| 29,4 s | `referenceCitations.getGraph` | Toutes les citations lues ; degrés calculés en parcourant toutes les citations pour chaque nœud. | Degrés en un passage. La lecture complète reste. |
| 29,4 s | `referenceCitations.list`, `referenceEntityLinks.getAll` | Tri sur une colonne sans index (`created_at`, `relevance_score`) ; `limit` sans plafond. | `limit` plafonné à 1 000 ; index proposés. |
| 19,8 s | `moleculesQid.batchValidateQids` | Une à deux requêtes SPARQL par molécule, en série, 350 ms de pause : au moins 17 s pour 50 molécules, pendant la requête web. | Identifiants regroupés par 100 : une ou deux requêtes SPARQL pour le lot. |
| 19,8 s | `molecules.getUnenrichedForChEBI` | Filtre sur deux colonnes sans index ; `limit` sans plafond. | `limit` plafonné ; index proposé. |
| 19,8 s | `phyloBatch.getCoverageReport` | `latin_name LIKE 'Genre %'` sans index sur `latin_name`. | Index proposé. |
| 15,5 s | `lotusEnrichment.getStats` | Appel à Wikidata à chaque affichage : 25 s de délai, jusqu'à cinq essais. | Un essai de 8 s, résultat gardé 5 minutes. |
| 15,5 s | `lotusEnrichment.getGenusSpecies` | Une requête par espèce, qui rapatriait les lignes pour les compter. | Un décompte groupé. |
| 15,5 s | `iucnEnrichment.*` | Des constantes : ni base, ni appel externe. | Rien. |

- `batchValidateQids` change de comportement sur un point : quand Wikidata ne répond pas, le statut est `error`. Avant, un délai dépassé donnait `unverifiable` ou `not_found`, comme si la recherche avait abouti.
- `Retry-After` de Wikidata plafonné à 30 s (`server/utils/sparql.ts`).
- **Index proposés** : `reference_citations (created_at)`, `reference_entity_links (relevance_score)`, `plants (latin_name)`, `molecules (cas_number)`, `molecules (wikidata_qid)`, `molecules (pubchem_cid, chebi_id)`. Le fichier se charge sans erreur sur la base de test ; aucun n'existe dans le schéma du 14.11. Leur utilité reste à établir par `EXPLAIN` sur une copie complète.

### Étape 6, seconde partie — robustesse

| Commit | Contenu |
|---|---|
| `1781ccd1` | Délai explicite sur les 32 appels sortants qui n'en avaient pas, sur 96 : 15 s, 120 s pour le modèle de langage et les transferts de fichiers (`server/_core/outbound.ts`). Un test refuse tout `fetch(` sans `signal`. |
| `ed171be0` | Limiteur : classes explicites (générale 300, lourde 20 par quart d'heure et par adresse), vérifiées sur les 1 487 procédures. Les exports rejoignent la classe lourde. |
| `8047f17e` | Format d'erreur unique ; identifiant de requête dans chaque ligne du journal. |
| `4a7ed7c8` | `CLAUDE.md` rendu à son état de la branche de base. |

- **Format d'erreur.** Toujours un message, un code et l'identifiant de la requête. Routes HTTP : `{"error": "…", "code": "NOT_FOUND", "requestId": "…"}` (`error` reste une chaîne, les écrans qui la lisent ne changent pas). Procédures tRPC : même contenu dans l'enveloppe tRPC (`message`, `data.code`, `data.requestId`). Le refus du limiteur (429) suit le même format.
- **Le texte d'une requête SQL refusée ne part plus chez le client.** Avant, le message d'erreur contenait la requête entière. Il devient « Erreur interne du serveur. » ; le détail est dans le journal, sous l'identifiant. Vérifié sur le serveur construit, en renommant une table.
- **Journal.** L'identifiant suit la requête à travers les appels asynchrones. Les `console.*` des routeurs (225 appels) passent par le journal structuré, donc avec niveau, horodatage et identifiant. Actif en mode autonome ou avec `LOG_CONSOLE=json` ; `LOG_CONSOLE=brut` le coupe ; en mode Manus, rien ne change par défaut.
- **Limiteur.** Aucune mutation de la classe lourde n'est ouverte sans connexion (liste figée dans un instantané de test, vide). La classe se décide sur le nom complet : une lecture d'un routeur d'enrichissement reste lourde.

## Procédures corrigées

### Les 14 de l'étape 2

| Procédure | Cause | Correctif |
|---|---|---|
| `dataQuality.getMetrics` | 1146 : pas de table `recipes`. | Décompte sur `recettes`. |
| `moleculeManager.getMolecules`, `getPlants` | 1054 : `plant_molecules` n'a pas de colonne `id`. | `COUNT` sur `plant_id` ou `molecule_id`. |
| `moleculeManager.getPlantMoleculeRelations` | 1054 : `pm.id`, puis `m.chemical_family` (la colonne est `chemicalFamily`). | Colonnes réelles. |
| `moleculeManager.getDuplicateGroups` | 1146 : pas de table `recipe_molecules` ; 1054 : pas de `chemical_formula`. | Formule dans `chemicalFormula`, à défaut `formula` ; recettes comptées dans `molecules_recettes` et `recette_molecules`. |
| `network.getRelationships` | 1054 : la déclaration Drizzle nommait `accordId`, `civilisationId` ; les colonnes sont `accord_id`, `civilisation_id`. | Déclaration corrigée, sans migration. |
| `wikidata.listEnrichedPlants` | 1054 : pas de `plants.common_name`. | `name AS common_name`. |
| `plantVarieties.getExclusiveMolecules` | 1064 : paramètres passés à une méthode Drizzle qui les ignore. | `queryRows()` ; filtre `WHERE` retiré (il rendait `HAVING` sans effet). |
| `molecules.listWithSmiles` | « db.query is not a function ». | `queryRows()`, `sqlInt()` ; parenthèses autour du `OR`. |
| `formulas.getHistory`, `moleculeNotes.listMine`, `sharedCollections.listMine` | Publiques, erreur serveur sans connexion. | Réservées : `UNAUTHORIZED`. |
| `wikidataKg.getMoleculeKG` | Erreur serveur sans QID. | Statut `ok`, `sans_qid`, `molecule_introuvable`. |
| `cinemaSmellscapes.list`, `getById` | `JSON.parse` sur une colonne JSON déjà décodée. | Lecture commune. |

### Les 16 de l'extension du test

Les cinq premières sont appelées par des pages hors administration.

| Procédure | Cause | Correctif |
|---|---|---|
| `bibliography.search` | 1054 : `bibliography_entries` n'a pas de colonne `deprecated_at`. | Condition retirée. |
| `landraces.getTerpenes` | 1054 : pas de `notes` dans `landrace_terpenes`. | `aromatic_notes AS notes`. |
| `moleculeNotes.get` | Erreur serveur sans connexion, sur la fiche molécule. | `null` sans connexion. |
| `pyrfume.getSimilarByOlfactiveProfile` | `JSON.parse` sur une colonne JSON déjà décodée. | Lecture commune. |
| `wikidataKg.detectSkeleton` | 1054 : ni `chemical_family` ni `sub_family`. | `chemicalFamily`, `chemical_class`. |
| `bibliographySources.getExtractionMethodsByPublication` | 1054 : `extraction_methods` n'a ni `type`, ni `temperature`, `pressure`, `solvent`. | `category AS type`, `parameters`. |
| `plantStatistics.searchByMolecule` | 3141 : `JSON_SEARCH` sur une colonne de texte libre. | `LIKE`. |
| `research.searchMoleculeMatchesForTpsGene` | 1054 avalé : `m.chemicalClass`. | `chemical_class`. |
| `resinTobaccoRecipes.getById` | 1064 : paramètres non transmis. | `queryRows()`. |
| `sparql.federatedEnrich` | 1054 : `molecular_formula`, `origin_country`. | `chemicalFormula`, `origin`. |
| `territoriesAdmin.getTerritoriesPlants` | 1054 : `p.common_name` ; identifiant non numérique envoyé tel quel. | `p.name` ; liste vide si l'identifiant n'est pas un entier. |
| `timeline.getEntityTimeline` | 1146 avalé : tables `bibliography_molecule_links`, `bibliography_plant_links` absentes. | `bibliography_entity_links`. |
| `wikidata.exportMoleculeJsonLd` | 1054 : `olfactive_profile`. | `olfactiveProfile`. |
| `importExport.downloadTemplateCSV`, `downloadTemplateJSON` ; `resinMaturation.getResinById` | « Introuvable » levé en erreur serveur. | `NOT_FOUND`. |

## Tables et colonnes déclarées dans Drizzle, absentes de la base

Recompté sur le schéma du 14.11 : **6 tables et 71 colonnes dans 9 tables**, comme sur l'inventaire du 23.10. Depuis la correction du 02.12 (`references` → `refs`), il en reste 70 dans 8 tables. Rien n'est créé. Les usages ont été relevés par lecture du code, puis recoupés par sondage ; les routes client ne sont pas toutes revérifiées.

### Les 6 tables absentes

| Table | Usage côté serveur | Pages |
|---|---|---|
| `descriptor_occurrences` | Un `INSERT` dans `updateDescriptorOccurrences` (`server/routers/descriptor-links.ts`), dont l'erreur est avalée. Appelé par six mutations de `descriptorLinks` : `linkPlantToDescriptor`, `linkMoleculeToDescriptor`, `unlinkPlantFromDescriptor`, `unlinkMoleculeFromDescriptor` (réservées), `reassignOrphanPlantLink`, `reassignOrphanMoleculeLink` (administrateur). | `/admin/api-coverage` (onglets descripteurs et intégrité). Les liaisons se font ; le décompte n'est jamais écrit. |
| `suppliers` | Sept fonctions de `server/db/materials.ts`, qu'aucune procédure n'appelle. Le routeur `suppliers` lit `extended_suppliers`. | Aucune. |
| `supplier_materials` | Deux fonctions de `server/db/materials.ts`, sans appelant. | Aucune. |
| `tobacco_terroirs`, `aromatic_molecules_tabac`, `comparative_analyses` | Déclarées seulement. | Aucune. |

### Les 9 tables aux colonnes absentes

| Table (colonnes absentes) | Usage côté serveur | Pages | Effet |
|---|---|---|---|
| `tobacco_varieties` (17), `tobacco_additives` (12), `cannabis_strains` (11) | Déclarées seulement. | Aucune. | Aucun. |
| `research_claims` (10) | SQL direct dans `research.getClaims`, `getClaimById`, `getStatistics`. | `/claims-and-proofs`. | Aucun : le SQL direct lit les vraies colonnes. |
| `research_sources` (6) | SQL direct dans `research.getSources`, `getSourceById`, `getStatistics`. | Aucune page montée. | Aucun. |
| `pyrolysis_transformations` (8) | SQL direct dans `molecules.getPyrolysisTransformations`, `getPyrolysisProducts`, `listAllPyrolysis`. | Fiche molécule ; `/pyrolysis`, `/pyrolyse`, `/transformations-pyrolytiques`. | Aucun. |
| `molecular_transformations` (5) | SQL direct dans dix lectures de `research` (`getMolecularTransformations`, `getTransformationChains`, `getTransformationsByMolecule`…), une création (administrateur), et les fusions et reclassements (`duplicates`, `dataCleanup`). | `/molecular-transformations`, fiche molécule, `/recette/:id`, `/admin/duplicates`, `/admin/reclassify-molecules`. | Aucun. |
| `molecule_plant_sources` (`references`) | Lectures Drizzle à colonnes explicites (`moleculePlantSources.getByMolecule`, `getByPlant`, `advancedSearch.moleculesByPlant`, `contentStats.getAll`) ; **insertion Drizzle** dans `moleculePlantSources.add` (réservée, sans appelant côté client). | `/relations-molecule-plante`. | **Corrigé le 02.12** : la colonne s'appelle `refs` ; la déclaration est alignée, l'insertion testée sur son SQL. |
| `tps_genes` (`updated_at`) | SQL direct dans sept procédures de `research`, aucune ne nomme `updated_at`. | `/tps-genes`, `/biosynthetic-pathways`. | Aucun. |

Pourquoi le test de fumée passe malgré ces écarts : ces tables sont lues par du SQL direct, qui vise les vraies colonnes. Les déclarations fausses ne servent à aucune requête ; la seule qui en servait une (l'insertion dans `molecule_plant_sources`) est corrigée.

## Résultat de chaque vérification

| Vérification | Résultat |
|---|---|
| `pnpm check` | Vert. |
| `pnpm check:full` (tout le client) | 6 erreurs dans 3 pages non touchées (`TerroirMapPage`, `admin/DataIntegrityTab`, `admin/ZenodoTermReview`) : les mêmes qu'au 23.11. `pnpm check` ne couvre pas `client/src/pages`. |
| `pnpm test` | 112 fichiers, 1 530 tests réussis, 1 ignoré. |
| `pnpm test:db:load` | Schéma du 14.11 chargé, 877 lignes semées. |
| `pnpm test:smoke` | 2 fichiers, 18 tests réussis ; 954 procédures, 0 échec. |
| `pnpm build:standalone` | Vert ; produit aussi `dist/verifier-tidb.js`. |
| `node deploy/verifier-tidb.mjs`, base de test | 20 OK, 2 écarts attendus. |
| Serveur construit, base de test | Format d'erreur, journal et pagination vérifiés par des appels HTTP ; six pages ouvertes dans Chromium. |
| Workflows GitHub | À lire sur la pull request (dernière exécution verte connue : avant le recalage). |

## Ce qui n'a pas pu être vérifié

- **Tailles et durées.** Rien n'est mesuré. Les 19,6 Mo de `molecules.list` deviennent des pages dont je ne connais pas le poids réel.
- **TiDB 8.5.** Tout a tourné sur MySQL 8.0.46. `SET SESSION group_concat_max_len`, les index proposés et les requêtes réécrites n'ont pas été essayés sur TiDB.
- **Appels externes.** Le regroupement SPARQL de `batchValidateQids` est testé avec des réponses simulées, pas contre Wikidata. 22 procédures s'arrêtent à la coupure réseau du test.
- **62 écrans** sur 68 : compilation seulement.
- **Les 50 autres suites d'intégration** (`pnpm test:integration`) attendent des données réelles ; quatre d'entre elles appelaient `molecules.list` et sont adaptées sans avoir pu tourner.
- **Mode Manus.** `pnpm build` (mode Manus) n'a pas été relancé ; les nouveautés qui en dépendent (pont de console) y sont inactives par défaut.

## Ce qui reste ouvert

- Exports en fichiers datés : non faits.
- Pagination des autres procédures qui renvoient une table entière : à mesurer d'abord (`plants.list`, `recettes.list`, `accords.list`, `terroirs.getAll`). La page Conservation charge `plants.list` en entier.
- Reprise des écrans publics les plus lourds avec des filtres côté serveur, page Molécules en tête : lot E.
- Ordre alphabétique naturel des listes (la base trie par codes de caractères) : lot E, après essai sur TiDB.
- `referenceCitations.getGraph` lit toujours toutes les citations.
- `ORDER BY RAND()` dans `batchValidateQids` : parcours complet de `molecules` à chaque appel.
- Relevé en passant, non corrigé :
  - la page Molécules affiche deux fois l'en-tête et le fil d'Ariane (lot E) ;
  - `research.getBiosyntheticPathwayFlow` avale une erreur « paths is not iterable » (`server/routers/research.ts:895`) ;
  - le client appelle `referenceEntityLinks.suggestLinks` comme une mutation alors que c'est une lecture (`SuggestReferenceLinks.tsx`) ;
  - trois tables de liaison molécule–recette coexistent (`molecules_recettes`, `recette_molecules`, `molecule_recettes`) ;
  - `server/db/ifra.ts:588`, `molecules-pubchem.ts:363`, `molecules-coconut.ts:316` passent une chaîne à `db.execute`, sans paramètres donc sans défaut aujourd'hui.

## Requêtes à rejouer sur une copie de la vraie base

Sans connexion sauf mention. Attendu partout : aucune erreur serveur, aucun avertissement 1260.

**0. Sur la base déployée (TiDB), dans le Shell de Render :** `node deploy/verifier-tidb.mjs`. Il couvre le point 5 ci-dessous, les `EXPLAIN` et les durées SQL du point 4, en lecture seule. Relever sa sortie entière.

**1. Le test de fumée entier**, sur une copie complète : `pnpm test:smoke` avec `DATABASE_URL` vers une base dont le nom finit par `_test`, **sans** `pnpm test:db:load` (qui la viderait). Relever les procédures en échec et le temps total.

**2. Taille et durée des listes paginées.**

| Appel | À relever |
|---|---|
| `molecules.listPage({})` | Taille, durée, `total`. |
| `molecules.listPage({ limit: 1000 })` puis `offset` 1000, 2000… | Taille de chaque page ; somme, à comparer aux 19,6 Mo. |
| `molecules.listPage({ limit: 1000, fields: ["name"] })` | Taille. |
| `molecules.listPage({ limit: 1000, fields: ["references", "pubchemSynonyms", "wikidataKgData"] })` | Poids des colonnes écartées. |
| `molecules.listPage({ search: "lina", limit: 5 })` | Durée (cinq `LIKE '%…%'` sur la table). |
| `plantMoleculeLinks.listPage({ limit: 1000 })`, toutes les pages | Nombre de pages, taille, durée ; à comparer aux 16,6 Mo. |
| `contributor.getAllPlantMoleculeLinks({})`, `parcoursOlfactif.getMoleculesWithFilters({})`, `parcoursOlfactif.getEnrichedPlantMoleculeLinks({})`, `moleculeScientificData.getWithCas({})` | Taille, `total`. |
| `export.molecules`, `importExport.exportMoleculesJSON` | `FORBIDDEN` sans connexion ; taille et durée en administrateur. |
| `plants.list`, `recettes.list({})`, `accords.list`, `terroirs.getAll` | Taille et durée : tables entières, non paginées, non mesurées le 24.11 parmi les plus de 10 Mo. |

**3. Écrans** : temps de chargement de `/molecules`, `/graphe-plante-molecule`, `/plant-molecule-network`, `/parcours-olfactif`, `/compare`, avant et après.

**4. Lenteurs**, une à une, avant (`93c2f881`) et après :

| Appel | À relever |
|---|---|
| `referenceEntityLinks.suggestLinks({})` | Durée ; mêmes suggestions des deux côtés. |
| `referenceCitations.getStats()`, `getGraph()`, `list({})` | Durée ; mêmes totaux. |
| `referenceEntityLinks.getAll({})` | Durée. |
| `moleculesQid.batchValidateQids({ limit: 50 })` | Durée ; répartition des statuts (réseau ouvert). |
| `molecules.getUnenrichedForChEBI({})` | Durée. |
| `phyloBatch.getCoverageReport({ genus: "Lavandula" })`, `lotusEnrichment.getGenusSpecies({ genus: "Lavandula" })` | Durée ; mêmes décomptes. |
| `lotusEnrichment.getStats()` | Durée du premier appel, puis du second. |

Puis, pour chaque index de `deploy/schema/propositions-index-lot-b.sql` : `EXPLAIN` de la requête citée en commentaire, avant et après création de l'index sur la copie.

**5. `GROUP_CONCAT` sur TiDB.** Sur une connexion ouverte par l'application : `SELECT @@session.group_concat_max_len` (attendu 1048576). Puis `plantVarieties.getExclusiveMolecules({})` : 135 molécules, 134 avec `totalPlantCount` à 1, aucun avertissement 1260. Rejouer les 2 requêtes qui tronquaient 66 listes.

**6. Corrections.**

| Appel | À vérifier |
|---|---|
| `dataQuality.getMetrics()` | `recipes.total` = lignes de `recettes`. |
| `moleculeManager.getDuplicateGroups()` | `recipe_links`, `chemical_formula` renseignés ; durée. |
| `bibliography.search`, sur le mot « lavande » | Résultats présents (la condition sur `deprecated_at`, colonne absente, est retirée). |
| `plantStatistics.searchByMolecule({ moleculeName: "linalol" })` | Résultats plausibles ; durée. |
| `timeline.getEntityTimeline({ entityType: "molecule", entityId: … })` | Publications liées présentes. |
| `landraces.getTerpenes`, `wikidataKg.detectSkeleton`, `sparql.federatedEnrich`, `wikidata.exportMoleculeJsonLd`, `resinTobaccoRecipes.getById` | Une ligne existante : réponse complète. |
| `wikidataKg.getMoleculeKG` | Sans QID : `sans_qid` ; identifiant inconnu : `molecule_introuvable`. |
| Une erreur provoquée | Message « Erreur interne du serveur. », `requestId` présent, retrouvé dans le journal avec la cause. |

## Annexe — les 66 écrans qui chargent l'ensemble par pages

Composants : `EntityLinker`, `SynergySuggestions`, `content/BioLabContent`, `content/GammesOverviewContent`, `content/GlaciaireContent`, `content/MoleculesContent`, `content/MossiContent`, `content/PetrichorContent`, `content/VolcaniqueContent`.

Pages : `AdminChemicalFamilyLinking`, `AdminImportExport`, `AdminMolecules`, `AdminReferences`, `AdvancedSearch`, `AnalyticsDashboard`, `AnalyticsDashboardAdvanced`, `BiosyntheticPathways`, `CSVValidationImport`, `CalculateurCout`, `ComparaisonAvancee`, `ComparaisonMolecules`, `ComparateurAvance`, `Compare`, `CompareMoleculesAdvanced`, `CompareRadar`, `CompareRecettes`, `CompareTerpenes`, `CoverageGoalDashboard`, `DashboardRecherche`, `ExplorerParOdeur`, `ExportBibliographique`, `GammePheromones`, `GammeRaretes`, `Gammes`, `GammesPetrichor`, `GammesVolcanique`, `GestionPage`, `GrapheAxesThematiques`, `GrapheMoleculesRecettes`, `GraphePlanteMolecule`, `Ifra`, `MatriceInteractive`, `MatriceSynergies`, `MoleculeRecetteDragDrop`, `MoleculeRecetteImportCSV`, `MoleculeRecetteLinking`, `Molecules`, `MonDashboard`, `NichePlantMoleculeLinking`, `OlfactiveStats`, `OutilFormulation`, `ParcoursOlfactif`, `PlantMoleculeNetwork`, `RechercheAvancee`, `RechercheProfilMoleculaire`, `RecipeNetworkPage`, `ReferenceEntityLinkManager`, `ReferencesV3`, `RelationsGraph`, `SimplifiedContributorForm`, `Statistiques`, `admin/AdminMoleculesIndex`, `admin/CigarilloMoleculeLinking`, `admin/LiaisonRecettesMolecules`, `admin/MoleculeOriginsAdmin`, `outils/EditeurFormulation`.

Sept d'entre eux ne demandent que les colonnes qu'ils utilisent : les cinq `content/*Content` de gammes (`id`, `name`), `AdminReferences` (`id`, `name`, `references`), `ExplorerParOdeur` (`id`, `family`). Les autres reçoivent toutes les colonnes sauf les sept colonnes lourdes.
