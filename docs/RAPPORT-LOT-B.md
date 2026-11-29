# Rapport du lot B — des API qui ne cassent pas

État au 29.11.2026. **Étapes 1 et 2 faites.** Les étapes 3 à 6 attendent un accord.

Branche : `claude/admiring-darwin-r9vc1a`, partie de `claude/charming-edison-6tnuvl` (commit `93c2f881`), la pull request #2 n'étant pas fusionnée.

## À décider ou à fournir

1. **Le schéma du 14.11 n'est pas dans le dépôt.** `deploy/schema/schema-2026-11-14.sql` n'existe sur aucune branche. La base de test est construite à partir de l'inventaire `information_schema` du 23.10.2026 (`recovery-proof/2026-10-23-v0.1/database/information-schema/`), relevé sur la base réelle : 293 tables, 4 143 colonnes. Les huit causes du brief s'y vérifient toutes. Dès que le fichier du 14.11 est déposé à l'emplacement prévu, `deploy/test-db/load.mjs` le charge à la place, sans autre changement. Deux risques à ce moment-là : un export TiDB peut contenir une syntaxe que MySQL 8 refuse, et le schéma a pu bouger en trois semaines.
2. **Le « gabarit de lot » et `strategie/inventaire-procedures-2026-11-24.tsv` ne sont pas dans le dépôt non plus.** J'ai suivi `CLAUDE.md`. Si le gabarit impose autre chose, me le coller.
3. **`plantVarieties.getExclusiveMolecules` change de sens** (voir plus bas) : la requête d'origine, une fois sa syntaxe réparée, aurait renvoyé toute molécule présente dans une plante menacée, et non les molécules *propres* aux plantes menacées. J'ai retenu le second sens, celui du nom. À confirmer.

## Étape 1 — base de test et test de fumée

| Élément | Fichier |
|---|---|
| Schéma reconstruit (293 tables) | `deploy/schema/schema-2026-10-23-inventaire.sql` |
| Générateur du schéma | `tools/build-test-schema.mjs` |
| Chargement et semis | `deploy/test-db/load.mjs` (`pnpm test:db:load`) |
| Test de fumée | `server/api-smoke.test.ts` (`pnpm test:smoke`) |
| Intégration continue | `.github/workflows/api-smoke.yml` (service MySQL 8.0) |

**Schéma.** Fidèle pour les tables, colonnes, types, valeurs par défaut, clés primaires, contraintes d'unicité et interclassements. Absents : les 139 clés étrangères (écartées pour semer sans ordre imposé), les index secondaires non uniques (l'inventaire n'en donne pas la composition) et les 3 vues (non relevées). Deux clés uniques trop longues pour InnoDB portent un préfixe.

**Semis.** 3 lignes synthétiques par table, calculées à partir des types (877 lignes en tout), plus un cas particulier : une quatrième molécule qui double le nom de la première, sans QID Wikidata ni numéro CAS. Aucune donnée réelle. Le script vide la base avant de charger et refuse toute base dont le nom ne finit pas par `_test`.

**Test de fumée.** Il appelle chaque procédure publique de lecture sans argument (sans rien, puis avec `{}` si la validation refuse), sans connexion, réseau sortant coupé. Il échoue sur :

- toute erreur serveur ;
- toute procédure déclarée publique qui exige une connexion ;
- toute requête refusée par la base, même quand le code avale l'erreur : le compteur d'erreurs du serveur MySQL est relevé après chaque appel.

Pour reconnaître les procédures réservées sans les exécuter, `protectedProcedure` et `adminProcedure` portent désormais une marque (`meta.access`, `server/_core/trpc.ts`).

**Résultats mesurés** (MySQL 8.0.46 local) :

| | Publiques de lecture | Sans erreur | Argument requis | En échec |
|---|---|---|---|---|
| Avant correctifs (commit `f4865647`) | 967 | 472 | 481 | 14 |
| Après correctifs | 964 | 483 | 481 | 0 |

Les 14 échecs sont les 13 de la sonde du 24.11 et un quatorzième, `cinemaSmellscapes.list`, que les lignes synthétiques ont fait apparaître. Le passage de 967 à 964 vient des trois procédures « mes… » devenues réservées.

**Vérifications.** `pnpm check` : vert. `pnpm test` : 103 fichiers, 1 469 tests réussis, 1 ignoré. `pnpm build:standalone` : vert. `pnpm test:smoke` : 2 fichiers, 11 tests réussis, deux passages de suite. Workflow GitHub « Test de fumée de l'API » : vert sur le commit `34821d44` (MySQL 8.0 en service, 1 min 13 s). Le test rouge de l'étape 1 (commit `f4865647`) n'a été constaté qu'en local : les commits ont été poussés ensemble.

**Limites du test.**

- 481 procédures exigent un argument et ne sont pas exercées au-delà de leur validation. C'est la prochaine extension utile : leur fournir un argument minimal (identifiant 1, chaîne courte).
- Le compteur d'erreurs MySQL est global au serveur : le test doit être seul sur sa base pendant qu'il tourne. `pnpm test:smoke` lance les fichiers l'un après l'autre.
- Les 50 autres suites d'intégration (`pnpm test:integration`) attendent des données réelles et ne passent pas sur la base synthétique ; elles ne sont pas lancées par le nouveau workflow.

## Étape 2 — les 14 procédures corrigées

Noms de tables et de colonnes vérifiés sur le schéma de la base de test. Chaque correctif est couvert par `server/api-corrections-lot-b.test.ts`.

### Requêtes refusées par la base

| Procédure | Cause | Correctif |
|---|---|---|
| `dataQuality.getMetrics` | 1146 : la table `recipes` n'existe pas. | Décompte sur `recettes`. |
| `moleculeManager.getMolecules` | 1054 : `plant_molecules` n'a pas de colonne `id` (clé : `plant_id` + `molecule_id`). | `COUNT(pm.plant_id)` ; `GROUP BY` complété. |
| `moleculeManager.getPlants` | Même cause. | `COUNT(pm.molecule_id)` ; `GROUP BY` complété. |
| `moleculeManager.getPlantMoleculeRelations` | 1054 : `pm.id`, puis `m.chemical_family` (la colonne s'appelle `chemicalFamily`). | `pm.id` retiré (il n'était pas renvoyé) ; `m.chemicalFamily`. |
| `moleculeManager.getDuplicateGroups` | 1146 : `recipe_molecules` n'existe pas ; 1054 : `molecules.chemical_formula` non plus. L'erreur n'apparaît que s'il existe des doublons. | Formule lue dans `chemicalFormula`, à défaut `formula`. Recettes comptées dans `molecules_recettes` et `recette_molecules` réunies. |
| `network.getRelationships` | 1054 : la déclaration Drizzle de `accord_civilisations` nommait les colonnes `accordId` et `civilisationId` ; les vraies sont `accord_id` et `civilisation_id`. | Déclaration corrigée (`drizzle/schema-modules/junction-tables.ts`). Aucune migration générée. |
| `wikidata.listEnrichedPlants` | 1054 : `plants` n'a pas de colonne `common_name`. | `name AS common_name` : la forme de la réponse ne change pas. |
| `plantVarieties.getExclusiveMolecules` | **Cause établie** : 1064. La requête et ses paramètres étaient passés à `db.execute(texte, paramètres)` ; Drizzle ignore le second argument et les `?` partaient tels quels. | `queryRows()`. Le filtre `WHERE` sur le statut est retiré : il rendait la condition `HAVING` toujours vraie (voir « À décider », point 3). Liste de statuts vide : liste vide. |

### Autres erreurs

| Procédure | Cause | Correctif |
|---|---|---|
| `molecules.listWithSmiles` | « db.query is not a function » : l'instance Drizzle n'a pas de méthode `query(texte, paramètres)`. | `queryRows()` et `sqlInt()` pour `LIMIT`/`OFFSET`. Parenthèses ajoutées autour du `OR` : la recherche ne s'appliquait qu'aux molécules ayant un CID PubChem. |
| `formulas.getHistory`, `moleculeNotes.listMine`, `sharedCollections.listMine` | Déclarées publiques, elles levaient une erreur serveur sans connexion. | `protectedProcedure` : réponse `UNAUTHORIZED`. Aucune page du client ne les appelle. |
| `wikidataKg.getMoleculeKG` | Erreur serveur quand la molécule n'a pas de QID, ou n'existe pas. | Résultat avec statut : `ok`, `sans_qid` ou `molecule_introuvable`. Les deux écrans qui l'appellent (`MoleculeKGTab`, `MoleculeKGEnrichment`) affichent leur état vide. |
| `cinemaSmellscapes.list` et `getById` | `JSON.parse` appliqué à des colonnes JSON que mysql2 rend déjà décodées : « Unexpected end of JSON input » dès qu'une ligne existe. Hors de la sonde, sans doute parce que la table réelle est vide. | Lecture tolérante (`parseJsonList`). |

## Relevé sans correction

- **Déclarations Drizzle sans équivalent dans la base** (comparaison automatique des 200 tables déclarées avec le schéma de test). 6 tables déclarées sont absentes : `descriptor_occurrences`, `suppliers`, `supplier_materials`, `tobacco_terroirs`, `aromatic_molecules_tabac`, `comparative_analyses`. 71 colonnes déclarées sont absentes, dans 9 tables : `tobacco_varieties` (17), `research_claims` (10), `tobacco_additives` (12), `cannabis_strains` (11), `pyrolysis_transformations` (8), `research_sources` (6), `molecular_transformations` (5), `molecule_plant_sources` (1), `tps_genes` (1). Toute procédure qui les lit échouera ; la plupart exigent un argument et échappent donc au test de fumée.
- **Même défaut que `cinemaSmellscapes` ailleurs** : 14 autres `? JSON.parse(…)` dans `server/routers/`. Ceux qui lisent une colonne de type JSON planteront à la première valeur non vide.
- **`db.execute(texte)` sur l'instance Drizzle** : `server/db/ifra.ts:588`, `server/db/molecules-pubchem.ts:363`, `server/db/molecules-coconut.ts:316`. Sans paramètres, donc sans le défaut de `getExclusiveMolecules`, mais le motif est fragile.
- **`GROUP_CONCAT`** : `getExclusiveMolecules` en utilise quatre ; à traiter à l'étape 3.
- **Trois tables de liaison molécule–recette** coexistent : `molecules_recettes` (4 302 lignes au 23.10), `recette_molecules` (406), `molecule_recettes` (0).

## Requêtes à rejouer par Cowork sur une copie de la vraie base

Sans connexion, avec les arguments indiqués. Attendu : aucune erreur serveur.

| Procédure | Argument | À vérifier |
|---|---|---|
| `dataQuality.getMetrics` | aucun | `recipes.total` = nombre de lignes de `recettes`. |
| `moleculeManager.getMolecules` | aucun | Décomptes de plantes plausibles ; durée et taille de la réponse (table entière, sans pagination). |
| `moleculeManager.getPlants` | aucun | Idem. |
| `moleculeManager.getPlantMoleculeRelations` | `{}` puis `{ page: 2, pageSize: 50 }` | `total` = lignes de `plant_molecules`. |
| `moleculeManager.getDuplicateGroups` | aucun | `recipe_links` et `chemical_formula` renseignés ; durée (une requête par groupe de doublons). |
| `network.getRelationships` | aucun | Liens civilisation–accord présents. |
| `wikidata.listEnrichedPlants` | `{}`, `{ filter: "enriched" }`, `{ filter: "pending" }` | `common_name` renseigné. |
| `plantVarieties.getExclusiveMolecules` | `{}` puis `{ statuses: ["CR"] }` | Chaque molécule renvoyée n'apparaît que dans des plantes au statut demandé ; relever l'avertissement 1260. |
| `molecules.listWithSmiles` | `{}`, `{ search: "lina" }`, `{ limit: 100, offset: 100 }` | `total` cohérent avec la recherche. |
| `wikidataKg.getMoleculeKG` | `{}` ; une molécule sans QID ni CAS ; une avec QID ; `{ moleculeId: 999999999 }` | Statuts `sans_qid`, `sans_qid`, `ok`, `molecule_introuvable`. |
| `cinemaSmellscapes.list` | `{}` | Listes `tags` et `linked…Ids` lisibles si la table a des lignes. |
| `formulas.getHistory`, `moleculeNotes.listMine`, `sharedCollections.listMine` | aucun | `UNAUTHORIZED` sans connexion ; liste avec connexion. |

Puis rejouer la sonde complète : les 13 erreurs doivent avoir disparu, et aucune nouvelle ne doit apparaître parmi les 964 procédures publiques de lecture.

## Suite (non commencée)

Étapes 3 à 6 du brief : `GROUP_CONCAT`, pagination des 9 réponses de plus de 10 Mo, lenteurs, robustesse.
