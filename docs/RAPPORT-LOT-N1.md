# Rapport du lot N1 — nettoyage mécanique de la base

Branche `claude/adoring-turing-8hkzpr`, partie de `main` (`0da63bf2`) le 15.12.2026. Pull request « Lot N1 — nettoyage mécanique ». Non fusionnée.

**Aucune migration.** Le lot ne crée ni ne modifie aucune table. Les scripts écrivent dans `archive_valeurs`, la table du lot L2, déjà en production.

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur la base de test (données synthétiques) et sur une base « à l'échelle » (contenu synthétique, volumes réels). La marche à suivre de Ted est à la fin.

## En bref

- **Carte des références** (`deploy/nettoyage/references.json`, lue par les scripts ; `docs/donnees/carte-des-references.md` pour un humain). Elle couvre 200 références vers les huit tables de fiches :
  - 163 clés simples ;
  - 15 liens à type d'entité ;
  - 17 colonnes d'identifiants rangés en texte ;
  - 19 tables de liens contrôlées pour les doublons.

  Elle est fabriquée depuis le schéma du dépôt par `pnpm carte-des-references`. Un test vérifie qu'aucune colonne du schéma qui peut désigner une fiche n'y manque sans raison écrite.
- **Tables lues par main** (`docs/donnees/tables-lues-par-main.tsv`, `pnpm tables-lues`) : sur 315 tables, 186 sont lues, 31 seulement nommées, 98 ni lues ni nommées.
- **Contrôle d'intégrité** (`deploy/nettoyage/controle-integrite.mjs`), en lecture seule, avec l'option `--json`.
- **Anciens outils désactivés** : `deleteDuplicate`, `executeMergeDuplicates`, `mergeMolecules`, `mergePlants`, `mergeDuplicates` et, en plus du brief, `mergeAllDuplicates`.
  - Côté serveur : ce sont des `adminProcedure` qui refusent, même pour un administrateur, avant toute lecture de la base.
  - Côté pages : les boutons sont grisés et la phrase du brief est affichée.
- **Trois scripts** : `n1-orphelins.mjs`, `n1-doublons.mjs`, `n1-fiches-test.mjs`.
  - `--liste` est le mode par défaut ; `--appliquer` écrit.
  - Avant d'être retirée, chaque ligne est archivée en entier.
  - Une transaction par table, par paquets de 500 ; relancer ne fait rien de plus.
- **Ce que N1 ne touche pas** :
  - aucune fiche de plante, de molécule, de recette ou de matière, hors fiches de test ;
  - aucune table supprimée, et LOTUS (`plant_molecules`) laissé de côté ;
  - les journaux, `archive_valeurs` et les tables de travail L2/L3 ;
  - les colonnes à code interne et les identifiants rangés en texte.

## Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `6cb54a2` Étape 0 : carte et tables lues | `deploy/nettoyage/schema-sql.mjs` (lit le schéma du dépôt), `tools/carte-des-references.ts` → `references.json`, `tools/tables-lues.ts` → `tables-lues-par-main.tsv`, `docs/donnees/carte-des-references.md`, `server/nettoyage-carte.test.ts`, scripts `pnpm carte-des-references`, `pnpm tables-lues` | `vitest run server/nettoyage-carte.test.ts` | 8 tests passent |
| `1c04bb4` Étape 1 : contrôle d'intégrité | `controle-integrite.mjs`, `commun.mjs` (prédicats, archivage, restitution), garde « aussi dans `bibliography_sources` » dans la carte | CLI sur la base de test et sur la base à l'échelle | base de test : 0 orphelin, 0 doublon, 0 fiche de test ; base à l'échelle : 14 942 lignes orphelines (synthétiques) dans 11 tables, en 1,4 s |
| `1e219d6` Test rouge : fusions désactivées | `server/fusions-desactivees.test.ts`, `shared/fusionsDesactivees.ts` (la phrase) | `vitest run server/fusions-desactivees.test.ts` | 7 échecs sur 8 avant le correctif (`INTERNAL_SERVER_ERROR` au lieu du refus) |
| `e3b8b5a` Tables lues à jour | fichier refait après l'ajout de `commun.mjs` | `pnpm tables-lues --verifier` | à jour |
| `cc03f2b` Désactiver les anciens outils | `server/_core/fusionsDesactivees.ts` ; `data-cleanup.ts`, `duplicates.ts`, `moleculeManager.ts` ; `getDuplicatesToMerge` et `previewMergeDuplicates` (lecture seule, publiques) réservées ; boutons grisés dans `DuplicateManagementModal.tsx`, `DataQuality.tsx`, `MoleculeManager.tsx` ; `docs/admin/procedures-publiques.tsv` refait | `vitest run server/fusions-desactivees.test.ts server/acces-reserve.test.ts` | 8/8 et `acces-reserve` vert |
| `dbebaa5` Test rouge : scripts sur base | `server/nettoyage-base.test.ts` (dans `DB_DEPENDENT_TESTS`), `pnpm test:nettoyage` | `pnpm test:nettoyage` | échoue avant les scripts (module introuvable) |
| `f694de5` Étapes 3 à 5 | `n1-orphelins.mjs`, `n1-doublons.mjs`, `n1-fiches-test.mjs` | `pnpm test:nettoyage` | 8 tests passent |
| `981f834` Aucune donnée réelle | test : ni adresse ni donnée de la base dans les fichiers du lot | `vitest run server/nettoyage-carte.test.ts` | 9 tests passent |
| `26674c0` Lignes distinctes | `--liste` comptait deux fois une ligne orpheline par deux colonnes (14 093 annoncées, 10 675 retirées sur la base à l'échelle) | `pnpm test:nettoyage` ; CLI sur la base à l'échelle | vert ; `--appliquer` : 10 675 archivées, 10 675 retirées, en 1,7 s ; relancé : 0 |
| `3f41c86` Types | l'ancien corps des deux fusions de `moleculeManager` passe dans des fonctions à part (TypeScript le typait `never`) | `pnpm check` | voir « Vérifications de fin » |

## Étape 0 — la carte des références

Les genres et les actions sont décrits dans `docs/donnees/carte-des-references.md`. En résumé, voici ce que `n1-orphelins` fait d'une ligne dont la fiche visée manque :

| Action | Références | Cas |
|---|---|---|
| retirer | 115 | Table de liaison : la colonne est `NOT NULL`, ou la table est déclarée de liaison. |
| signaler | 49 | La ligne est une fiche (`raw_materials.plant_id`, `recettes.tabacId`…), ou porte la référence en option dans une table qui a son propre contenu (`chemotypes`, `varieties`, `milestones`…). Le script compte ces lignes et ne les touche pas : lot N2. |
| compter | 36 | Journaux (`analytics_events`, `modification_history`, `descriptor_link_audit_log`), tables de travail L2/L3, identifiants rangés en texte. |

**Ce que la carte ajoute à la liste de Cowork, ou y corrige** (détail : section « Ce que la carte ajoute… » de la carte humaine) :

1. `molecules_recettes` (avec un « s », sans clé étrangère, où sont les 1 856 orphelins) et `molecule_recettes` (tenue par ses clés étrangères) sont deux tables distinctes. Les deux sont dans la carte.
2. `bibliography_entity_links.bibliography_id` est joint à `bibliography_entries` presque partout, mais à `bibliography_sources` dans `server/routers/bibliography-sources.ts`. Un identifiant présent dans `bibliography_sources` n'est donc pas retiré : le contrôle le compte à part (« gardées »).
3. Le type `civilization` de `bibliography_entity_links` est lu avec un identifiant de plante : il est hors carte, à trancher.
4. Types d'entité en plus de la liste du brief : `sparql_saved_queries`, `modification_history` (journal), `rapprochements_proposes.objet_table`, `litterature_file`, `litterature_lots`.
5. `molecule_evidence` ne désigne pas le site : son `entity_id` est un texte, pour des types `plant`, `animal`, `material` et `reference` externes. Il est hors carte.
6. Colonnes au nom trompeur :
   - `accord_civilisations.civilisation_id` vise `civilisations` ;
   - `cigarillo_recipe_ingredients.recipe_id` et `cigarillo_molecule_links.cigarillo_recipe_id` visent `cigarillo_recipes`.
7. Clés reconnues hors des règles de nom :
   - `recipe_contributions.recipe_id` ;
   - `bibliography_cross_citations.source_id` et `.target_id`.

   `landraces.native_terroir` est retenue d'après son nom seulement : à confirmer.
8. Identifiants en texte, en plus du brief : `research_entries.linked_molecule_ids` et `.linked_recette_ids`, `heritage_chemotypes_timeline.linked_molecule_ids`, les trois colonnes de `cinema_smellscapes`, `shared_collections.molecule_ids`.

   Hors carte, à vérifier au lot N4 (on ne sait pas s'ils portent des noms ou des identifiants) : `civilizational_timeline.related_*`, `historical_trade_routes.related_*`, `entourage_rules.*_molecules`.
9. 22 tables de la carte n'ont pas de colonne `id` (`plant_molecules`, `molecule_recettes`, `tabac_molecules`…). Une ligne y est désignée par sa clé unique, ou par toutes ses colonnes ; l'archive l'écrit dans `ligne_cle`.
10. 69 références sont tenues par une clé étrangère du schéma : si la base les applique, elles ne peuvent pas avoir d'orphelin.
11. `modification_history` et `descriptor_link_audit_log` sont traités comme des journaux, au même titre qu'`analytics_events`, et ne sont jamais modifiés.

**Tables lues par main.** Cowork avait compté, dans le code du 24.10, 39 tables vides jamais lues et 52 tables remplies jamais lues, soit 91. Sur main :
- 98 tables ne sont ni lues ni nommées ;
- 31 sont seulement nommées (dans une liste, ou par un nom passé à une fonction) ;
- 186 sont lues.

Le dépôt ne sait pas lesquelles sont vides. Aucune table n'est supprimée.

**Limites de l'outil.** La lecture est textuelle :
- SQL écrit : `FROM`, `JOIN`, `INSERT`, `UPDATE`, `DELETE` ;
- Drizzle : `.from()`, `…Join()`, `.insert()`, `.update()`, `.delete()`, `db.query`.

Un nom de table calculé (`` FROM `${table}` ``) n'est vu que si le nom figure entre guillemets ailleurs dans le fichier (colonne « nommée »).

### L'état des anciens outils sur main (avant ce lot)

Les tables oubliées se comptent parmi les tables de la carte qui désignent la fiche fusionnée : 73 tables pour une molécule, 51 pour une plante, journaux et tables de travail compris.

| Procédure | Type sur main | Pages qui l'appellent | Ce qu'elle fait | Tables de la carte oubliées |
|---|---|---|---|---|
| `dataCleanup.deleteDuplicate` | **`protectedProcedure`** (tout compte connecté) | aucune | `DELETE FROM molecules` seul | toutes (73) : chaque lien de la molécule devient orphelin |
| `dataCleanup.executeMergeDuplicates` | `adminProcedure` | `/admin/data-quality` (`DataQuality.tsx`) | Fusionne la liste fixe `DUPLICATES_TO_MERGE` (`server/data-cleanup.ts`). Elle redirige `molecules_recettes`, `plant_molecules` et `molecule_synergies`, et **supprime** les lignes de 8 tables, dont 6 n'existent pas dans le schéma. | 68 |
| `dataCleanup.previewMergeDuplicates` | `publicProcedure`, lecture seule (aperçu) | aucune | aperçu de la précédente | — (devient `adminProcedure`) |
| `duplicates.mergeMolecules` | `adminProcedure` | `/admin/duplicates` (`DuplicateManagementModal.tsx`) | Redirige 26 tables, puis supprime la molécule. | 47, dont `molecules_recettes`, `bibliography_entity_links`, `citations`, `pyrfume_olfactory_descriptors`, `molecule_analytical_methods` et `tps_molecule_links`, comme Cowork l'avait supposé |
| `duplicates.mergePlants` | `adminProcedure` | `/admin/duplicates` | Redirige 12 tables, puis supprime la plante. | 39, dont `bibliography_entity_links`, `descriptor_plant_links`, `raw_material_plants`, `varieties` et `plant_geographic_zones` |
| `moleculeManager.mergeDuplicates` | `adminProcedure` | `/admin/molecule-manager` (`MoleculeManager.tsx`) | Ne redirige que `plant_molecules`, puis supprime les molécules. | 72 |
| `moleculeManager.mergeAllDuplicates` (hors liste du brief, même défaut) | `adminProcedure` | `/admin/molecule-manager` | Même chose, pour tous les noms en double. | 72 |
| `dataCleanup.mergeDuplicates` | — | — | Ce n'est pas une procédure : c'est la fonction de `server/data-cleanup.ts` qu'appellent `executeMergeDuplicates` et `previewMergeDuplicates`. | — |

Les procédures d'analyse restent en place, en `adminProcedure` :
- `analyzeDuplicates`, `getDuplicatesToMerge`, `previewMergeDuplicates` ;
- `analyzeMolecules`, `analyzePlants`, `get…DuplicateDetails`.

Les anciens corps des fonctions désactivées sont gardés, annotés, et ne sont plus branchés.

## Étapes 1 à 5 — les scripts

Tous les scripts se lancent depuis le Shell de Render, avec `DATABASE_URL`, comme `deploy/axes-ted.mjs` (`mysql2`, `createConnection({ uri })`). Ils ne rendent jamais l'adresse de la base.

- **`controle-integrite.mjs`** (lecture seule) imprime :
  1. les références orphelines, avec les lignes renseignées, les lignes orphelines, les identifiants absents, quelques exemples et ce qu'en fera N1 ;
  2. à part, les journaux et les tables de travail ;
  3. les identifiants en texte ;
  4. les doublons exacts, en signalant les groupes qui diffèrent hors de la clé ;
  5. les fiches au nom de test, dans les huit tables, avec ce qui les désigne.

  `--json` donne la même chose, et tout le détail.
- **`n1-orphelins.mjs`** traite les références « retirer », par table et par colonne.
  - Il garde les lignes des onze molécules du brief dans `molecules_recettes` (liste `GARDER` de `commun.mjs`) et les identifiants présents dans `bibliography_sources`.
  - Raison archivée : « orphelin : molecule_id → molecules absente », ou « orphelin : entity_type = 'plant' : entity_id → plants absente ».
  - Il imprime aussi les références « signaler », sans y toucher.
- **`n1-doublons.mjs`** parcourt les 19 tables de la liste.
  - Les clés sont dans la carte. Par exemple, `citations` : type, identifiant, format et texte ; `olfactive_emissions` : plante, molécule, tabac, partie, extraction, analyse et source.
  - Les textes longs sont comparés par leur empreinte SHA-256.
  - Dans `molecule_synergies`, la paire se lit sans ordre.
  - Il garde le plus petit id. Raison archivée : « doublon exact de la ligne <id> (clé : …) ».
- **`n1-fiches-test.mjs`** cherche dans `plants`, `molecules` et `raw_materials` les noms de test : « test », « Test … », « … test ».
  - Il cherche ensuite, dans la carte, toute ligne qui les désigne : clés, types, texte, tables de travail comprises.
  - S'il en trouve une, il s'arrête (code 1) et ne retire rien.
  - Une ligne de journal ne l'arrête pas : elle est affichée et reste en place.
- **Archive.** `archive_valeurs` reçoit pour chaque ligne :
  - `table_nom` ;
  - `ligne_id` (ou `ligne_cle` en JSON pour une table sans id) ;
  - `valeurs` : toute la ligne, `JSON_OBJECT` calculé par la base ;
  - `raison` et `origine = 'nettoyage-N1'`.

  L'insertion dans l'archive et le retrait se font dans la même transaction. Le script s'arrête si les deux comptes diffèrent. `restituer(conn, idArchive)` (`commun.mjs`) remet une ligne en place, telle qu'elle était.

## Étape 6 — les tests

`server/nettoyage-base.test.ts` (`pnpm test:nettoyage`) joue huit cas en séquence sur la base de test. Les données sont synthétiques : identifiants à partir de 9 700 001, noms « N1 … ».

1. Le contrôle voit les orphelins, les lignes gardées, les doublons et les fiches de test, et n'écrit rien.
2. `--liste`, pour les trois scripts : les comptes de toutes les tables de la carte et d'`archive_valeurs` sont identiques avant et après.
3. `--appliquer` (orphelins) retire les lignes orphelines de `molecules_recettes`, `citations`, `bibliography_entity_links` et de `molecule_recettes` (table sans id). Il archive chacune, avec sa raison et sa clé.
   - Gardées : la molécule 810043 de `molecules_recettes`, le type `prototype` (hors carte), l'article présent dans `bibliography_sources`, `analytics_events`, `lost_molecules` (code interne) et `chemotypes` (signalée).
4. L'archive restitue une ligne retirée à l'identique : `SELECT *` égal avant et après.
5. Un second `--appliquer` ne fait rien.
6. Doublons : le plus petit id est gardé ; une paire inversée de `molecule_synergies` est retirée et signalée « diffère hors de la clé » ; rejoué, rien.
7. Une fiche de test reliée (par `plant_molecules`) arrête le script : aucune table ne change.
8. Sans lien, les quatre fiches de test sont archivées puis retirées ; rejoué, rien.

Le refus des procédures désactivées est vérifié par `server/fusions-desactivees.test.ts`, sans base. `server/nettoyage-carte.test.ts` vérifie qu'aucune adresse ni donnée de la base n'est dans les fichiers du lot.

**Recharger la base de test après `pnpm test:nettoyage`** : les scripts visent toute la base.

## Vérifications de fin

Lancées le 15.12 dans la session cloud, MySQL 8.0 dans Docker (base de test `perfumum_test`, rechargée avant chaque suite) :

| Commande | Résultat |
|---|---|
| `pnpm test` | vert : 176 fichiers, 2 264 tests, 1 ignoré (déjà ignoré sur main) |
| `pnpm check` | rouge au premier passage (le code laissé après le refus, dans `moleculeManager.ts`, était typé `never`) ; corrigé par `3f41c86`, relancé : vert |
| `pnpm build:standalone` | vert |
| `pnpm test:sources` | vert : 7 fichiers, 52 tests |
| `pnpm test:litterature` | vert : 2 fichiers, 42 tests |
| `pnpm test:smoke` | vert : 13 fichiers, 128 tests |
| `pnpm test:standalone` | vert : 2 fichiers, 158 tests (garde de l'administration : 141 pages `/admin`) |
| `pnpm test:nettoyage` | vert : 8 tests |
| `pnpm fil-ariane` | vert, aucun fichier changé |
| `pnpm rubriques --verifier` | vert |
| `pnpm redirections --verifier` | vert |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | à jour |

Mesure sur la base à l'échelle (`TEST_DB_ECHELLE=reelle`, 216 852 lignes synthétiques ; ses identifiants de liaison tirés au hasard laissent des orphelins) :
- contrôle : 1,4 s ;
- `n1-orphelins --liste` : 1,0 s ;
- `n1-orphelins --appliquer` : 10 675 lignes archivées et retirées en 1,7 s ; relancé : 0 ;
- `n1-doublons --liste` : 0,4 s.

## Ce qui n'a pas pu être vérifié

- **La vraie base, et TiDB.** Rien n'a tourné sur TiDB. Les requêtes à surveiller sont :
  - `JSON_OBJECT` sur toutes les colonnes ;
  - `SELECT … FOR UPDATE` dans une transaction ;
  - `DELETE t FROM … t WHERE …` ;
  - `CASE … WHEN … THEN` pour la raison par ligne ;
  - `SHA2(CAST(… AS CHAR), 256)` dans un `GROUP BY`.

  Toutes sont reconnues par TiDB 8.5 d'après sa documentation, mais ne sont pas essayées. Le premier `--liste` de Ted le dira ; s'il échoue, rien n'est écrit.
- **Les chiffres de Cowork.** La base de test ne les contient pas. Le contrôle mesure la base qu'il lit, sans nombre écrit en dur. À comparer au premier passage de Ted.
- **Les clés des doublons** ont été choisies d'après le schéma, pas d'après les données. Si le compte de `--liste` diffère de celui de Cowork (59 pour `olfactive_emissions`, 28, 11, 7, 3, 7 paires), c'est que les clés diffèrent : à voir avant `--appliquer`.
- **Les noms des fiches de test** : le motif est écrit d'après les trois exemples du brief. `--liste` les nomme ; Ted vérifie que ce sont bien les 9 attendues avant `--appliquer`.
- **`docker build`** n'a pas été lancé : l'intégration continue construit l'image à chaque poussée. Les scripts sont dans l'image, puisque le `Dockerfile` copie `deploy/`.

## Ce qui reste ouvert

- **Lot N2.**
  - Les références « signaler » (fiches et références facultatives), que N1 compte seulement.
  - Les lignes gardées de `molecules_recettes`.
  - `bibliography_entity_links.bibliography_id` : `bibliography_entries` ou `bibliography_sources` ?
  - Le type `civilization`.
- **Lot N4** : les identifiants rangés en texte, et les colonnes `related_*` à vérifier.
- **`landraces.native_terroir`** : désigne-t-elle `terroirs` ? Elle est dans la carte d'après son nom.
- **Relevé hors périmètre, non corrigé (règle 11).**
  - `dataCleanup.deleteMisclassified`, `reclassifyToRawMaterial` et `reclassifyAllBatch` (`/admin/reclassify-molecules`) suppriment des molécules après avoir supprimé leurs lignes dans 27 tables (`deleteAllMoleculeFKs`), au lieu de les rediriger. C'est le défaut décrit par Cowork pour `data-cleanup.ts`. Ils ne sont pas dans la liste du brief et restent actifs.
  - `dataCleanup.updateMolecule` est une `protectedProcedure` : tout compte connecté peut modifier la formule, le SMILES, la masse ou le nom IUPAC d'une molécule.
- **98 tables jamais lues** sur main : leur sort relève d'un autre lot.

## Requêtes à rejouer sur une copie de la vraie base

Avant tout, sur une copie (pas sur la base en service) :

```sql
-- Les clés étrangères sont-elles appliquées ? (1 attendu)
SELECT @@foreign_key_checks;
-- Les 11 molécules gardées de molecules_recettes sont bien absentes, et combien de lignes les portent
SELECT molecule_id, COUNT(*) FROM molecules_recettes
 WHERE molecule_id IN (4,5,6,7,30009,90048,210005,660002,1110027,810022,810043)
   AND molecule_id NOT IN (SELECT id FROM molecules) GROUP BY molecule_id;
-- Combien d'identifiants « orphelins » de bibliography_entity_links existent dans bibliography_sources
SELECT COUNT(*) FROM bibliography_entity_links l
 WHERE NOT EXISTS (SELECT 1 FROM bibliography_entries b WHERE b.id = l.bibliography_id)
   AND EXISTS (SELECT 1 FROM bibliography_sources s WHERE s.id = l.bibliography_id);
-- Les valeurs de type réellement présentes (à comparer aux types de la carte)
SELECT entity_type, COUNT(*) FROM bibliography_entity_links GROUP BY entity_type;
SELECT entity_type, COUNT(*) FROM story_elements GROUP BY entity_type;
SELECT entity_type, COUNT(*) FROM reference_entity_links GROUP BY entity_type;
SELECT entity_type, COUNT(*) FROM data_quality_remediation_cases GROUP BY entity_type;
-- landraces.native_terroir désigne-t-elle des terroirs ?
SELECT COUNT(*), SUM(native_terroir IN (SELECT id FROM terroirs)) FROM landraces WHERE native_terroir IS NOT NULL;
```

Puis les trois scripts en `--liste` et le contrôle, comme ci-dessous, sur la copie.

## Marche à suivre de Ted (Shell de Render)

Les scripts ne sont dans l'image qu'une fois la pull request fusionnée et déployée. Chaque commande se lance depuis la page **Shell** du service ; collez chaque sortie à Cowork avant de passer à la suivante.

1. **Faire une sauvegarde (export) avant tout.** Il s'agit d'un export de la base depuis TiDB Cloud, comme pour toute opération risquée (`docs/DEPLOIEMENT.md`, « Avant une opération risquée (migration, `--appliquer`), faites vous-même un export »). La sauvegarde automatique quotidienne ne se restaure que vers une nouvelle instance.
2. **Contrôle d'intégrité**, puis coller la sortie à Cowork :

   ```bash
   cd /app && node deploy/nettoyage/controle-integrite.mjs
   ```

   Pour une sortie complète, lisible par machine :

   ```bash
   cd /app && node deploy/nettoyage/controle-integrite.mjs --json > /tmp/controle-avant.json
   ```

3. **Chaque script en `--liste`** (n'écrit rien), puis coller les trois sorties :

   ```bash
   cd /app && node deploy/nettoyage/n1-orphelins.mjs --liste
   ```

   ```bash
   cd /app && node deploy/nettoyage/n1-doublons.mjs --liste
   ```

   ```bash
   cd /app && node deploy/nettoyage/n1-fiches-test.mjs --liste
   ```

4. **Puis `--appliquer`, dans l'ordre**, après accord de Cowork sur les listes. Chaque commande dit ce qu'elle a archivé et retiré.

   ```bash
   cd /app && node deploy/nettoyage/n1-orphelins.mjs --appliquer
   ```

   ```bash
   cd /app && node deploy/nettoyage/n1-doublons.mjs --appliquer
   ```

   ```bash
   cd /app && node deploy/nettoyage/n1-fiches-test.mjs --appliquer
   ```

   Si `n1-fiches-test` répond « ARRÊT », rien n'a été retiré : coller la sortie à Cowork.

5. **Relancer le contrôle** et coller la sortie :

   ```bash
   cd /app && node deploy/nettoyage/controle-integrite.mjs
   ```

Pour revenir sur une ligne retirée : elle est dans `archive_valeurs` (`origine = 'nettoyage-N1'`). `restituer()` de `deploy/nettoyage/commun.mjs` la remet en place. Il n'y a pas de commande pour cela : à demander dans un lot, ligne par ligne.
