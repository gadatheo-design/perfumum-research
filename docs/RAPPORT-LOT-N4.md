# Rapport du lot N4 — N4a et N4b : une relation, une table ; la provenance de chaque lien ; la vue des relations (20.12)

Branche `claude/compassionate-johnson-v2l4ps`, partie de `main` (`3b0ae59`, lots N1 à N3 fusionnés, correctif #32 compris) le 20.12.2026. Pull request #33, « Lot N4a et N4b — une relation, une table ; la provenance de chaque lien ; la vue des relations », fusionnée dans `main` le 20.12 (`16f1e00`).

**Lot N4c** (propositions « nom contenu » entre les énoncés de Ted et les fiches du site) : section à la fin de ce rapport, pull request à part, aucune migration.

**Une migration**, à jouer sur TiDB avant le déploiement : `deploy/schema/migrations/2026-12-20-lot-n4-relations.sql` (retour : `…-retour.sql`).

**Rien n'a été lancé sur la vraie base.** Les scripts ont tourné sur les deux bases de test locales (MySQL 8.0.46 et TiDB v8.5.0), avec des fiches synthétiques. Les chiffres « attendus » sont ceux du brief, mesurés par Ted sur la sauvegarde du 20.12 (export-20261220-093610Z). Ce rapport ne les a pas mesurés lui-même : le `--liste` de chaque script est cette mesure, à lire sur la vraie base avant toute écriture (marche à suivre, à la fin).

## En bref

- **Recette ↔ molécule (1.1)** : `n4-recettes.mjs` garde `molecules_recettes`. Il vide les proportions par défaut, tranche les désaccords (12 reçoivent la valeur de `recette_molecules`, les 10 de l'annexe de Ted sont vidés), reporte les 241 couples absents avec leur rôle, puis archive et retire `recette_molecules`. Le code lit `molecules_recettes` partout. Une dose vide s'affiche « dose non documentée », jamais 0 %. Un calcul qui pondère par les doses pondère également dès qu'une dose manque, et le dit. Les valeurs par défaut ne naissent plus nulle part.
- **Tables en double (1.2)** : `n4-doublons.mjs` archive puis vide `olfactive_emissions`, `molecule_plant_sources` (17 couples repris, notes de la résine reportées), `raw_material_plants`, `reference_citations` et `terpene_synergies` (3 paires reprises sans type). Il retire la clé E151 et rattache chaque Vuelta Abajo à sa Cuba. Les lecteurs lisent les tables gardées. Les écritures dans les tables vidées refusent (`PRECONDITION_FAILED`). Deux de ces tables avaient des lecteurs que le brief ne citait pas : ils sont repointés, pas retirés (voir « Écarts »).
- **`reporterVersMatiere` corrigé** : les couples plante–molécule d'une molécule reportée vers les matières sont archivés puis retirés. Ils ne deviennent plus des liens `raw_material_plants`. Le test a été poussé d'abord.
- **Texte JSON des articles (1.3)** : `n4-articles-json.mjs` convertit les 65 liens de l'annexe en liens `bibliography_entity_links` (provenance H), puis archive et met à NULL les trois colonnes `linked_*_ids`. Plus rien ne les lit ni ne les écrit.
- **Des noms aux identifiants (1.4)** : une seule règle (`n4-noms.mjs`) : le nom exact, casse ignorée, sinon un synonyme PubChem porté par une seule fiche, sinon rien, et la ligne est listée. `n4-transformations.mjs` relie les interactions, les transformations et les pyrolyses, puis archive et vide `transformation_recipe_impacts`. La fiche d'une recette montre à la place une liste calculée (sigle D).
- **Provenance (2.1)** : `n4-provenance.mjs` donne V, L ou B à chaque couple plante–molécule et H aux 65 liens convertis. Chaque chemin du code qui écrit un lien pose désormais sa provenance. Un test lit le code et l'exige pour chaque `INSERT` dans les neuf tables.
- **Nature des plantes (2.2)** : le même script pose espèce, variété ou matière. Le moteur et les scripts de rattachement la tiennent à jour, et le contrôle d'intégrité vérifie l'accord. La page Plantes montre la nature et filtre par nature.
- **La vue `relations` (2.3)** et la route `relations.voisins` (2.4) : une section sobre « Liens et provenance », avec la légende des sigles, sur les pages d'une plante, d'une molécule et d'une recette. Un lien P ou D n'est jamais présenté comme établi. Un lien P ne va qu'à l'administration.

## La migration (TiDB, avant le déploiement)

`deploy/schema/migrations/2026-12-20-lot-n4-relations.sql`. Aucune donnée n'est écrite : les colonnes nouvelles prennent leur valeur par défaut (provenance `B`, le reste vide).

1. `provenance ENUM('V','N','L','B','H','P','D') NOT NULL DEFAULT 'B'` sur `plant_molecules`, `molecules_recettes`, `recette_raw_materials`, `bibliography_entity_links`, `molecule_synergies`, `molecular_interactions`, `molecular_transformations`, `pyrolysis_transformations` et `tabac_molecule_links`.
2. `pyrolysis_transformations.source_molecule_id` et `product_molecule_id` (INT NULL, indexées).
3. `molecule_synergies.type` accepte NULL. L'énumération garde les mêmes valeurs, dans le même ordre.
4. `plants.nature ENUM('espèce','variété','matière') NULL`, indexée.
5. `lieux_periodes.parent_id` (INT NULL, indexée).
6. `CREATE OR REPLACE VIEW relations` : 20 `SELECT` en `UNION ALL`, une branche par source du tableau du brief. `molecular_interactions` compte trois branches (paires 1–2, 1–3, 2–3), et `molecular_transformations` et `pyrolysis_transformations` une chacune. Les colonnes de texte sont ramenées à `utf8mb4_bin`, parce que les tables d'origine n'ont pas toutes la même collation et qu'une `UNION` les refuserait mêlées.

**Rejouable sans effet sur TiDB** (`IF NOT EXISTS`, `CREATE OR REPLACE`) : si un passage s'arrête au milieu, relancer le fichier en entier. MySQL 8 ne connaît pas `ADD COLUMN IF NOT EXISTS` : le chargeur de la base de test (`deploy/test-db/load.mjs`, `adapter-migration.mjs`) les retire pour MySQL ; TiDB lit le fichier tel quel.

**Retour** : `2026-12-20-lot-n4-relations-retour.sql` supprime la vue et les colonnes, **avec leur contenu** : exporter d'abord. Pour défaire les écritures des scripts, remettre les lignes archivées (`archive_valeurs`, origine « nettoyage-N4 ») avant de jouer le retour. `molecule_synergies.type` ne redevient obligatoire qu'une fois retirées les trois synergies sans type ; sinon cette dernière instruction échoue, et elle seule.

Jouée à la main sur MySQL 8.0.46 et sur TiDB v8.5.0 : aller, retour, aller. Le chargeur de la base de test la joue à chaque chargement, sur les deux. `server/nettoyage-n4-migration.test.ts` (sans base) lit le SQL : colonnes, énumérations, index, branches de la vue, retour, schéma Drizzle.

**Ordre** : la migration, puis la fusion de la pull request et le déploiement, puis les scripts. Le code déployé lit `plants.nature`, la colonne `provenance` et la vue. Sans la migration, la section « Liens et provenance » ne s'affiche pas (la route répond `vue: false`), mais le catalogue des plantes et les écritures de liens échoueraient : **ne pas déployer avant la migration**.

## Commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `569a24a` | Migration (provenance, identifiants des pyrolyses, type de synergie facultatif, `plants.nature`, `lieux_periodes.parent_id`, vue `relations`) et son retour ; le schéma Drizzle suit (la déclaration de `pyrolysis_transformations` décrit enfin la table réelle) ; le chargeur de la base de test joue la migration. | Aller, retour, aller à la main sur MySQL 8.0.46 et TiDB 8.5.0 ; `nettoyage-n4-migration` (sans base). |
| `5a1b603` | `n4-recettes.mjs` ; les deux annexes de Ted entrent telles quelles dans `deploy/nettoyage/n4/`. | `nettoyage-n4-recettes` sur MySQL : chaque valeur par défaut, les quatre cas de désaccord, l'annexe, le report et ses rôles, relancé sans rien à faire. Sur TiDB, la suite s'arrête sur `cloner()` ; le script, à la main : `--appliquer`, puis rien à faire. |
| `37ded96` | Une table pour recette–molécule : lecteurs repointés, écritures retirées des chemins désactivés ; `shared/dosesRecette.ts` (« dose non documentée », pondération égale dite) ; `server/db/radarPondere.ts` ; origines des valeurs par défaut retirées. | `doses-recette` (unitaire), `radar-pondere` (MySQL). |
| `8fef3c5` | Test d'abord : le report d'une molécule vers les matières ne crée plus de lien matière–plante. | Échoue avant le correctif. |
| `b4649fc` | `reporterVersMatiere` archive puis retire les couples plante–molécule. | `nettoyage-n3e` vert. |
| `5bc6c26` | `tables-lues-par-main.tsv` refait. | `nettoyage-carte`. |
| `2d417ff` | `n4-doublons.mjs` (a à g) ; annexe `n4/n4-lieux-parents.tsv` (décision 6, écrite d'après le brief). | `nettoyage-n4-doublons` sur MySQL ; sur TiDB, `--liste`, `--appliquer`, `--liste` à la main (la suite s'arrête sur `cloner()`, voir « Non vérifié »). L'import des notes de Ted garde `parent_id` (`sources-import-base`). |
| `6a3edea` | Le contrôle d'intégrité liste et compte les clés de `nettoyage_cles` dont la fiche n'existe plus (1.2 f). | `nettoyage-n4-doublons` (un cas de plus : la clé d'une fiche absorbée est vue, puis retirée). |
| `639b6ac` | La carte des références lit les colonnes ajoutées par `ALTER TABLE` ; trois références de plus (pyrolyses → molécules, `lieux_periodes.parent_id`). | `nettoyage-carte`, `carte-des-references --verifier`. |
| `9384881` | Les lecteurs de `molecule_plant_sources` lisent `plant_molecules` (par pages, plantes masquées exclues) ; ses écritures refusent. | `plantes-masquees` (il a trouvé `fullProfiles.getMolecule`). |
| `32ad93c` | Les synergies se lisent dans `molecule_synergies`, sans note de compatibilité ; « type non précisé » (`shared/typeSynergie.ts`). | `type-synergie` (unitaire), `synergies`, `forceGraph` (MySQL), `pnpm check`. |
| `1ae3340` → `85efac4` | Test, puis les onglets GC-MS lisent les tables gardées (`olfactive_emissions` vidée). | `emissions-olfactives` : 5 cas sur 6 rouges, puis verts. |
| `924a199` → `0c24d07` | Test, puis les citations entre fiches se lisent dans `bibliography_cross_citations` (`server/db/citationsEntreFiches.ts`) ; `verifier-tidb.ts` rejoue la requête de l'application. | `citations-entre-fiches` : 4 sur 5 rouges, puis verts. |
| `84f4d83` | Garde-fou : aucun fichier hors de `deploy/nettoyage/` ne lit ni n'écrit une table vidée (d'après `tables-lues-par-main.tsv`). | `tables-videes-n4`. |
| `aa34408` | `n4-articles-json.mjs`. | `nettoyage-n4-articles-json` ; sur TiDB : appliqué, relancé sans rien à faire. |
| `67da1fa` → `e7a6ab0` | Tests, puis le texte JSON des articles n'est plus lu (pilote) ni écrit (`bibliography.create`, `update`). | `pilote` (deux comptes passent de 6 à 4 liens : voir « Écarts »). |
| `c50c909` | `n4-noms.mjs` et `n4-transformations.mjs`. | `nettoyage-n4-transformations` sur MySQL et TiDB. |
| `fa51a0a` → `bac92b6` | Tests, puis les transformations d'une recette sont calculées (D), plus lues dans `transformation_recipe_impacts`. | `transformations-calculees`, `research-transformations`. |
| `f63cf55` | Sans base, les citations entre fiches rendent des listes vides, comme avant le repointage. | `bibliography-links` (`pnpm test`), rouge depuis `0c24d07`. |
| `2b91c48` → `5c99f5e` | Test, puis chaque écriture d'un lien pose sa provenance (inventaire `server/test-support/provenance-ecritures.ts`). | `provenance-ecritures` : 40 écritures sans provenance, puis 5 sur 5 ; `litterature-base` 55/55, `new-features` 15/15 (MySQL). |
| `3ef016a` → `eaceb59` | Test, puis `n4-provenance.mjs` et `nature-des-plantes.mjs` ; la nature tenue par le moteur et `n2-rattachements`, `n2-creations` ; à la fusion, la provenance la plus forte. | `nettoyage-n4-provenance` 6/6 (MySQL et TiDB) ; seize autres suites de `test:nettoyage` 111/111 (MySQL). |
| `3b4b33b` → `842792a` | Test, puis le contrôle d'intégrité vérifie la nature (section 7). | `nettoyage-n4-provenance` 7/7 (MySQL et TiDB). |
| `7855368` → `3355476` | Test, puis la page Plantes montre et filtre la nature ; `f1c149c` refait `tables-lues`. | `catalogue-plantes-filtres` 8/8 ; `catalogue-plantes`, `plantes-masquees` 17/17 ; `pnpm check`. |
| `1d5cb81` → `c09018d` | Test, puis `relations.voisins` et la section « Liens et provenance ». | `relations-voisins` 7/7 (MySQL et TiDB), `relations-presentation` 5/5, `champs-sensibles`, `plantes-masquees`, `fiches-masquees` 16/16, `acces-reserve` 13/13. |
| `dc6ab40` | La table des écritures ne nomme plus `terpene_synergies` (le garde de `type-synergie` la refusait). | `pnpm test` rouge depuis `5c99f5e` sur ce seul cas, vert après. |
| `d6ca0bf` | Deux tests de fumée suivent les tables gardées (`pages-lot-e0`, `api-corrections-lot-b`). | `test:smoke` 153/153. |
| (après `7d8bc52`) | Avec une base, `bibliography-links` attend le refus d'écrire une citation (`create`, `verify`, `delete`). | `bibliography-links` 9/9 avec et sans base ; `pnpm test` sur la base chargée. |
| (ce commit) | Ce rapport ; CLAUDE.md (tableau des lots, consignes du lot N4). | — |
| `3eabaee` | Correction demandée par Ted avant la fusion, test d'abord : la mention d'enrichissement existe aussi sous la forme « \| Enrichissement 2026-01-30 » (32 lignes du 09.01, dont Palmarosa – Linalol, l'un des 17 couples repris) ; le script la copiait telle quelle dans les notes du couple. | `nettoyage-n4-doublons` : 3 cas sur 7 rouges (notes « \| Enrichissement 2026-01-30 » et « \| »). |
| (après `3eabaee`) | `estEnrichissement` reconnaît les deux formes (« enrichissement », « scientifique » facultatif, puis 2026-01-30 ; casse et « \| » ignorés) ; une note vide, ou faite de « \| » seuls, reste NULL ; le `--liste` dit combien de couples repris ont une note et nomme une ligne dont la note porte la mention avec un autre texte. | `nettoyage-n4-doublons` 7/7 (MySQL) ; `--liste` sur la base de test. |

## Vérifications de fin

Sur l'état final de la branche, base de test rechargée (`pnpm test:db:load`) avant chaque suite qui écrit.

| Vérification | Résultat |
|---|---|
| `pnpm test` | Sur la base de test chargée, comme le workflow « Tests (pnpm test) » : 2 438 réussis, 1 ignoré (197 fichiers) ; sans base, de même. Deux échecs corrigés en route. `type-synergie` : la table des écritures nommait `terpene_synergies` depuis `5c99f5e`, corrigé par `dc6ab40`. `bibliography-links` : avec une base, il créait encore une citation dans `reference_citations`, que le lot ferme ; vu par la CI de la pull request, corrigé par le commit qui suit `7d8bc52` (le cas attend le refus). |
| `pnpm check` | sans erreur |
| Contrôle des types complet (`tsc` sur tout le client depuis `App.tsx`) | les 27 erreurs de `main`, aucune de plus |
| `pnpm build:standalone` | sans erreur |
| `pnpm test:standalone` (garde-fou dans Chromium, puis garde de l'administration) | 154 sur 154, puis 9 sur 9, sur la construction de `dc6ab40` : les fiches plante, molécule et recette s'ouvrent avec la section « Liens et provenance », sans erreur dans la console |
| `pnpm test:smoke` | 153 sur 153 (16 fichiers), après `d6ca0bf`. Deux cas attendaient encore les tables vidées : `pages-lot-e0` (`recette.getNetwork`, depuis `37ded96`) et `api-corrections-lot-b` (`referenceCitations.getStats`, depuis `0c24d07`). |
| `pnpm test:nettoyage` | 120 sur 120 (18 fichiers, dont les cinq suites N4) |
| `pnpm test:litterature` | 57 sur 57 |
| `pnpm test:poids`, base à l'échelle (`TEST_DB_ECHELLE=reelle`, `POIDS_EXIGER_ECHELLE=1`) | 66 réussis, 1 ignoré ; `relations.voisins` est pesée avec les autres lectures publiques (plante 1, 100 liens par groupe) |
| `relations.voisins` sur la base à l'échelle (mesure à part) | 10 à 40 ms, 2 à 4 Ko, pour la plante, la molécule et la recette les plus reliées ; une plante portée à 3 012 couples : 35 ms, 14,8 Ko, 102 liens rendus sur 3 014 (dix par groupe, puis la suite) |
| `pnpm test:integration` complet (MySQL) | 32 fichiers en échec dans le passage complet. Relancés seuls, base rechargée, sur la branche et sur `main` (`3b0ae59`) : les 28 mêmes fichiers échouent sur les deux (176 cas : des tests qui attendent des données réelles, comme `points123`, `coverage-goal`, `base-a-l-echelle` sans base à l'échelle, ou un service externe), plus `csv-import` (4 cas, les mêmes sur `main`). Les deux échecs propres à la branche sont les deux tests de fumée ci-dessus. `litterature-base` n'échoue (3 cas) que dans le passage complet, après la suite du lot N1 qui vide la base ; seul, 55 sur 55, comme sur `main`. |
| Suites N4 sur TiDB v8.5.0 | `n4-provenance`, `n4-articles-json`, `n4-transformations`, `relations-voisins`, `catalogue-plantes`, `citations-entre-fiches`, `emissions-olfactives`, `transformations-calculees`, `synergies` : 65 sur 65. `n4-recettes`, `n4-doublons`, `radar-pondere` s'arrêtent sur `cloner()` (voir « Non vérifié ») ; les cinq scripts, joués à la main sur la base TiDB : `--appliquer`, puis rien à faire. |
| EXPLAIN de la vue (MySQL 8.0.46, TiDB 8.5.0) | la condition sur `a_type`, `a_id` (ou `b_type`, `b_id`) est poussée dans chaque branche ; deux lectures partielles, décrites plus bas |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues --verifier` | à jour |
| `pnpm redirections`, `pnpm rubriques`, `pnpm fil-ariane` (`--verifier`) | à jour (aucune route ni entrée du menu changée) |
| `docs/admin/procedures-publiques.tsv` | refait (`pnpm inventaire:procedures`) : une ligne de plus, `relations.voisins` |

## Ce que diront les scripts en `--liste` sur la vraie base

Chaque script lit par défaut et n'écrit qu'avec `--appliquer`, en une transaction. Chaque ligne écrite ou retirée est d'abord copiée dans `archive_valeurs` (origine « nettoyage-N4 »). Relancé après `--appliquer`, il n'a plus rien à faire (testé pour chacun). `--json` rend la même mesure en JSON ; `--entre=MIN-MAX` borne les fiches lues (essais). Code de sortie : 0, ou 2 pour une option inconnue, ou 1 pour une erreur (rien n'est alors écrit). Sans la migration, `--liste` le dit et `--appliquer` s'arrête.

### `n4-recettes.mjs` (1.1)

| Ligne de la sortie | Attendu (20.12) |
|---|---|
| `molecules_recettes : … lignes, … recettes. Proportions par défaut : …` | 2 479 lignes, 317 recettes ; 1 890 par défaut (30 cœur 1 330, 15 tête 182, 20 fond 51, 1 sans rôle 327) |
| `recette_molecules : … ; par défaut (100 / n ingrédients) …, vides …, autres valeurs …` | 405 lignes, 145 recettes ; 192 par défaut, 61 vides |
| `molecule_recettes : … lignes — attendu : vide` | 0 |
| `Étape 1 — couples dans les deux tables` | 164, dont 158 avec des proportions différentes : 12 « valeur de recette_molecules écrite », 10 de l'annexe « vider » |
| `Étape 2 — proportions par défaut vidées … ; valeurs écrites à l'étape 1 … ; … gardées …` | 1 890 en tout, dont les 12 de l'étape 1 (voir « Écarts » pour « gardées ») |
| `Étape 3 — couples reportés` | 241 ; proportion : vide 75 + 42, valeur 124 ; rôle : tête 56, cœur 12, fond 31, vide 45, « rôle d'origine » 97 |
| `Étape 4 — lignes de recette_molecules archivées puis retirées` | 405 |
| `Après : … couples dans molecules_recettes, dont … avec une proportion` | 2 720, dont 719 |

### `n4-doublons.mjs` (1.2)

| Partie | Attendu |
|---|---|
| a) `olfactive_emissions` | 1 745 lignes (plant_molecules 1 461, tabac_molecule_links 174, gcms_peaks 65, landrace_terpene_profiles 45, d'après le brief) ; rien n'est repris |
| b) `molecule_plant_sources` | 183 lignes (135 « Plante entière » du 09.01, 44 d'enrichissement du 30.01, 4 de la résine du 08.01). Lignes qui portent la mention d'enrichissement, sous ses deux formes : 76, soit les 44 du 30.01 (« Enrichissement scientifique 2026-01-30 ») et 32 du 09.01 (« \| Enrichissement 2026-01-30 », dont le couple Palmarosa – Linalol). 17 couples absents repris, dont un seul avec une note (la résine du breu branco). 3 couples de la résine dont les notes sont complétées. Une note qui porterait la mention avec un autre texte n'est pas reprise : elle reste dans l'archive, et le `--liste` nomme sa ligne. |
| c) `raw_material_plants` | 23 lignes : 13 doublons de `raw_materials.plant_id`, 3 contradictions (Néroli, Jasmin sambac, Oliban : le lien vers 150008 « Oliban (Encens) » est signalé à Ted), 7 liens du report du 20.12 (510002 : 5, 510003 : 2) |
| d) `reference_citations` | 2 lignes, non reprises |
| e) `terpene_synergies` | 6 lignes ; 3 déjà dans `molecule_synergies` ; 3 reprises (androsténol–androsténone, androstadiénone–androsténone, androstadiénone–androsténol) |
| f) `nettoyage_cles` | 1 clé sans fiche : E151 → 3030134, absorbée dans 3030003 (E20) |
| g) `lieux_periodes` | 24 → 23, 38 → 39 |

**Pourquoi le contrôle d'intégrité n'avait pas vu E151 (1.2 f).** `nettoyage_cles` est dans `references.json`, catégorie « journal », action « compter ». Une fusion ne réécrit pas un journal, et le contrôle comptait ces lignes dans sa section 2 **hors des totaux** : la clé restée sur une fiche absorbée ne faisait bouger aucun total. Corrigé (`6a3edea`) : une clé dont la fiche n'existe plus est listée en section 6, avec la fiche qui l'a absorbée, et comptée dans les totaux. La table reste un journal : `n2-references-orphelines` ne vide pas `ligne_id`, qui est obligatoire ; c'est `n4-doublons` qui retire la clé, archivée d'abord.

### `n4-articles-json.mjs` (1.3)

| Ligne | Attendu |
|---|---|
| `1. Annexe … : 65 liens ; à convertir … ; sautés …` | 65 à convertir (55 plantes, 10 recettes) ; un lien est sauté si l'article ou la fiche manque, ou si le lien existe |
| `2. Articles qui portent du texte JSON` | 444 |
| `linked_plant_ids` | 377 articles, 10 223 identifiants |
| `linked_molecule_ids` | 172 articles, 852 identifiants |
| `linked_recette_ids` | 10 articles, 10 identifiants |
| répartition des 11 085 identifiants | dans l'annexe 65 ; fiche absente 1 832 ; lien déjà là 291 ; autres (posés en masse, non convertis) 8 897 |

### `n4-transformations.mjs` (1.4)

`--partie=a,b,c,d` limite aux parties nommées.

| Partie | Attendu |
|---|---|
| a) `molecular_interactions` | 8 interactions ; 14 noms reliés sur 15 (« THC » n'a pas de fiche sous ce nom) ; 7 entièrement reliées |
| b) `molecular_transformations` | 36 lignes ; les deux côtés 20 (dont 3 déjà reliés), un seul côté 10, aucun 6 |
| c) `pyrolysis_transformations` | 161 lignes ; les deux côtés 49, un seul côté 63, aucun 49 (dont 1 nom ambigu) |
| d) `transformation_recipe_impacts` | 5 874 lignes ; 33 transformations, 178 recettes, 96 phrases, aucune source ; posées le 29.01 entre 23 h 44 et 23 h 56 |

Chaque nom non relié est listé avec sa raison (« absent », « ambigu : n fiches »). Un identifiant déjà posé n'est jamais touché. Un désaccord entre l'identifiant posé et le nom est listé.

### `n4-provenance.mjs` (2.1 et 2.2)

| Section | Attendu |
|---|---|
| 1. `plant_molecules` : avant, après | après : V 5, L 22 833, B 19 295 ; s'y ajoutent, listés sans être écrits, les couples d'autres sources qui parlent de LOTUS et ceux dont le seul lien de méthode A n'est pas public (voir « Écarts ») |
| 2. `bibliography_entity_links` | 65 liens convertis, en H |
| 3. les sept autres tables | B partout (valeur par défaut, rien à écrire) |
| 4. `plants.nature` | matière 188, variété 123, espèce 180 (154 clés E et 26 autres cibles, dont 330002, 330001, 1830002), non précisée 3 385, dont 529 publiques |

Le script ne fait que monter : il ne remplace jamais une provenance plus forte, ni P, H ou N par L.

## Les fichiers repointés, table par table

| Table vidée | Lecteurs repointés vers la table gardée | Écritures |
|---|---|---|
| `recette_molecules`, `molecule_recettes` → `molecules_recettes` | `server/routers/moleculeManager.ts`, `molecules.ts`, `molecules-admin.ts`, `research.ts` ; `shared/recipeNetwork.ts` (graphe des recettes) | retirées de `data-cleanup.ts` et `duplicates.ts` (chemins déjà désactivés) |
| `olfactive_emissions` → `plant_molecules`, `tabac_molecule_links` | `server/routers/olfactive-emissions.ts` (onglets GC-MS des fiches plante et molécule, page NOSE) | `create`, `delete`, `importFromCsv` : `PRECONDITION_FAILED` |
| `molecule_plant_sources` → `plant_molecules` | `server/bibliographie/base.ts`, `server/db/molecules-plant-sources.ts`, `plants-profiles-search.ts`, `terroirs.ts`, `server/routers/advanced-search.ts`, `content-stats.ts`, `data-quality-remediation.ts`, `duplicates.ts`, `full-profiles.ts` | `moleculePlantSources.add`, `update`, `delete` : `PRECONDITION_FAILED` |
| `raw_material_plants` | aucun lecteur ; `raw_materials.plant_id` reste le lien | le moteur n'y écrit plus (`reporterVersMatiere`) |
| `reference_citations` → `bibliography_cross_citations` | `server/db/citationsEntreFiches.ts` (routeur `referenceCitations` : gestionnaire, graphe, statistiques de `/bibliographie`), `server/db/verifiableQueries.ts`, `server/verifier-tidb.ts` | refusées ; le gestionnaire de citations est en lecture seule et le dit |
| `terpene_synergies` → `molecule_synergies` | `server/db/accords.ts`, `research_axes.ts`, `tabacs.ts` ; `server/routers/synergies.ts`, `terpene-synergies.ts` | retirées de `data-cleanup.ts`, `duplicates.ts` |
| `bibliography_entries.linked_*_ids` → `bibliography_entity_links` | `server/bibliographie/base.ts` (pilote) | `bibliography.create` et `update` n'acceptent plus les trois clés |
| `transformation_recipe_impacts` → calcul (D) | `server/routers/research.ts` par `server/db/transformationsCalculees.ts` | écritures d'impact : `PRECONDITION_FAILED` |

`docs/donnees/tables-lues-par-main.tsv` est régénéré (`pnpm tables-lues`) : les tables vidées ne sont plus lues que par `deploy/nettoyage/` (garde-fou `server/tables-videes-n4.test.ts`). `docs/admin/procedures-publiques.tsv` gagne `relations.voisins`.

## Ce qui s'affiche autrement

- **Doses non documentées.** Une proportion vide s'affiche « dose non documentée » : fiche recette, comparaison de recettes, éditeurs de formule, badge de molécule dominante. Jamais 0 %, jamais une part calculée présentée comme une dose. Un radar ou une recommandation qui pondère par les doses pondère également dès qu'une dose manque, et l'écrit sous le calcul : « doses non documentées : pondération égale ». Les éditeurs acceptent une dose vide.
- **Synergies.** La note de compatibilité (0 à 100, rouge, jaune, vert) n'est plus lue ni montrée. La matrice, le graphe, l'outil de formulation et les suggestions montrent le type et la description. Une synergie sans type porte « type non précisé ».
- **Onglets GC-MS** (plante, molécule, NOSE) : les couples de `plant_molecules` et de `tabac_molecule_links`. Les champs propres à l'ancienne copie (partie, rendement, méthode) ne sont plus montrés, et aucun n'est déduit.
- **Citations entre fiches** : sans type, poids ni vérification, que `bibliography_cross_citations` ne porte pas. Le graphe les trace en gris, sans « direct » ni « Poids : 1 ». Les titres des fiches liées s'affichent (« Titre inconnu » auparavant).
- **Transformations d'une recette** : une seule liste, « Calculé : transformations connues des molécules de cette recette », sigle D. L'onglet de la page des transformations devient « Recettes (calculé) ». Aucun degré d'impact n'est inventé.
- **Liens et provenance** : section sobre en bas des pages d'une plante, d'une molécule et d'une recette. Un groupe par relation (« Molécules qu'elle contient », « Articles qui en traitent », « Variétés »…), chaque lien avec son sigle, son statut et le nombre de ses preuves. Les liens les plus sûrs viennent d'abord. Dix liens par groupe, puis « Afficher la suite ». La légende des sigles présents suit. Un sigle P ou D est en pointillés, avec « non établi » dans son titre.
- **Page Plantes** : un badge de nature sur chaque carte et chaque ligne (« Nature non précisée » en pointillés), et un filtre « Toutes natures » avec ses comptes.

## Écarts avec le brief

1. **Valeurs par défaut égales à une valeur particulière (1.1).** Quand `molecules_recettes` porte une valeur par défaut et que `recette_molecules` porte, pour le même couple, la **même** valeur non par défaut, il n'y a pas de désaccord. La valeur est confirmée par l'autre table, et le script la garde, comme l'étape 1 « écrirait » cette même valeur. Elle est comptée à part (« gardées ») et le total vaut 1 890 = vidées + écrites à l'étape 1 + gardées. Sur la vraie base, au plus 6 couples sont dans ce cas (164 dans les deux tables, dont 158 différents). Si Ted veut les vider aussi, c'est un mot à changer.
2. **Une proportion seulement dans `recette_molecules`.** Un couple sans proportion dans `molecules_recettes` mais avec une proportion non par défaut dans `recette_molecules` n'est pas un désaccord au sens du brief. Il est listé (« valeur seulement dans recette_molecules ») ; la valeur reste dans l'archive.
3. **`olfactive_emissions` a des appelants (1.2 a).** Le brief supposait son routeur sans appelant. Les fiches plante et molécule et la page NOSE l'appellent. Il est donc repointé, pas retiré : il lit les tables d'origine et refuse toute écriture.
4. **`reference_citations` avait d'autres lecteurs (1.2 d).** En plus de `verifier-tidb.ts`, le routeur `referenceCitations` la lisait et l'écrivait (gestionnaire, graphe, statistiques). Il lit `bibliography_cross_citations` (fiche cible renseignée, la même règle que la vue). L'ajout manuel de citations est fermé : il écrivait dans la table vidée.
5. **Lecteurs du texte JSON (1.3).** Des quatre fichiers relevés le 24.11, un seul lisait encore les colonnes : le pilote de la littérature. `molecules-orphans`, `plants-cross-search` et `plants-varieties` n'ont que des variables homonymes. Deux comptes du pilote passent de 6 à 4 liens : la base synthétique portait deux liens en JSON.
6. **Méthode A (2.1).** Le brief dit « L si un lien de méthode A existe ». Le script ne compte que les liens publics, `automatique` ou `validé`. Un couple dont le seul lien de méthode A est `retiré`, `rejeté` ou `proposé` reste B et est listé. Un lien retiré par le contrôle ne doit pas fonder un L. Écart possible avec 22 833 : le nombre listé.
7. **Les sources « LOTUS » écrites autrement (2.1).** La règle exacte est la source « LOTUS (Wikidata) ». Les sources « LOTUS » (`server/routers/lotus.ts`) et « LOTUS/Wikidata (Q…) » (`lotus-enrichment.ts`), écrites par d'anciens chemins, restent B et sont listées par source. Ted dira s'il faut les monter.
8. **L'import des notes de Ted (N).** Il n'écrit dans aucune des neuf tables à provenance. N n'apparaît que par les branches des énoncés de la vue (`enonce_entree_liens`, `enonce_document_liens`, `document_entree_liens`).
9. **Formulaires ouverts à tout compte connecté.** `bibliography.importFromOpenAlex` et `molecularInteractions.create` posent V pour un administrateur, P sinon (`provenanceDuFormulaire`). Les propositions écrites par du code (COCONUT par genre, `plant-composition-enrichment`, liens automatiques, LLM, PubMed, `enrichGammeAssociations`, `enrich.ts`) posent P. Les bases externes sans article (KNApSAcK, liste des synergies écrite dans le code) posent B. L'import GC-MS et l'approbation d'une contribution posent V. Une mise à jour (`onDuplicateKeyUpdate`) ne change pas la provenance d'une ligne.
10. **Nature : qui la tient à jour (2.2).** `server/db/rattachements.ts` ne fait que lire : aucun code de l'application n'écrit `plante_rattachements`. Seuls `n2-rattachements.mjs`, `n2-creations.mjs` et le moteur (fusion, suppression, report vers les matières, déplacement de lignes) l'écrivent. Tous tiennent la nature, archivée d'abord. Une fusion recalcule la nature et ne recopie pas celle de l'absorbée.
11. **Nature : où elle s'affiche.** Sur la page Plantes (catalogue) seulement. `PLANT_FIELDS` et la page Conservation n'ont pas changé.
12. **Vue : notes de travail réservées.** Les branches des énoncés, des documents et des lieux-périodes viennent de tables réservées (`server/test-support/champs-sensibles.ts`). Hors administration, la route les exclut (`a_type`, `b_type` hors de « énoncé », « document », « lieu-période ») ; un visiteur ne voit donc pas les liens N. La vue elle-même ne filtre rien, comme le brief le demande.
13. **Vue : `bibliography_cross_citations`.** La branche « cite » ne prend que les lignes dont `target_id` est renseigné et dont `relation_type` vaut « cites » ou « is_cited_by » (sens remis : l'article citant d'abord). Une co-citation (« co_cited ») n'est pas une citation : elle n'entre ni dans la vue, ni dans les citations entre fiches (`server/db/citationsEntreFiches.ts`, même règle). Une ligne sans `target_id` (article cité hors de la base) n'y entre pas non plus.
14. **Annexe des lieux.** Le brief donnait la décision 6 en texte. Elle est écrite dans `deploy/nettoyage/n4/n4-lieux-parents.tsv` (deux lignes, avec la raison), que `n4-doublons` lit.
15. **Collation de la vue.** La vue garde la collation de la connexion qui l'a créée. Un littéral comparé à une colonne de texte de la vue doit porter `COLLATE utf8mb4_bin`, sinon MySQL répond « Illegal mix of collations ». `server/db/relationsVoisines.ts` le fait ; une autre requête sur la vue doit faire de même.

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Aucun chiffre attendu n'a été mesuré ici : le `--liste` de chaque script le fera, sur la vraie base, avant toute écriture.
- **Sur TiDB, huit suites s'arrêtent avant leurs cas** (`nettoyage-n2-base`, `n2-scripts`, `n3-scripts`, `n3b`, `n3e`, `n4-recettes`, `n4-doublons`, `radar-pondere`). `cloner()` (`server/test-support/nettoyageLignes.ts`) fait `CREATE TABLE … SELECT`, que TiDB 8.5 refuse (« not implemented yet »). Cette limite précède le lot. Les cinq scripts N4 ont été joués à la main sur la base TiDB locale : `--appliquer`, puis relancés sans rien à faire. Les autres suites N4 passent sur TiDB (`n4-provenance`, `n4-articles-json`, `n4-transformations`, `relations-voisins`, `catalogue-plantes`, `citations-entre-fiches`, `emissions-olfactives`, `transformations-calculees`, `synergies` : 65 cas).
- **Le temps de `relations.voisins` sur une vraie fiche très reliée.** Mesuré sur la base à l'échelle (synthétique), pas sur la vraie base (voir « Vérifications »). Deux branches de la vue lisent plus que l'objet demandé. Celle des couples de `litterature_liens`, côté « b », lit toutes les lignes `entite_type = 'couple'`, parce que l'index unique n'a que ce préfixe. Celle de `bibliography_entity_links` fait une lecture complète, parce que le type de l'objet lié est un `CASE` sur `entity_type`. Les autres branches lisent par index, et la condition est bien poussée dans chaque branche (EXPLAIN sur MySQL 8.0.46 et TiDB 8.5.0). Proposition pour le lot des tables : un index `(entite_type, entite_id2)` sur `litterature_liens`, et une branche par `entity_type` dans la vue.

## Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- `plants-admin` (suppression) et `molecules-admin.delete` suppriment sans archive.
- `linkMoleculesToRecette` remplace les molécules d'une recette sans archive.
- Les imports posent encore le rôle « cœur » par défaut à une molécule de recette (la proportion n'est plus posée).
- `enrichGammeAssociations` choisit des molécules au hasard (il pose désormais P et aucune dose).
- `server/enrich.ts` n'est monté sur aucune route.
- Le schéma Drizzle de `molecular_transformations` déclare des colonnes qui n'existent pas dans la table ; `bibliography_entity_links` n'est pas déclarée dans Drizzle.
- `radar-pondere.test.ts` ne tourne pas sur TiDB (même limite que `cloner()`).
- Sur TiDB, `getExclusiveMolecules` montre un écart déjà présent avant le lot (« ON condition doesn't support subqueries yet »).
- Le compte des plantes de `getContentStatistics` n'exclut pas les plantes masquées.
- `RelationCard` est du code mort.
- Les synergies reprises sans type, et celles qui en ont un sans source, sont à relire par Ted.
- Le lien de l'Oliban (30005) vers 150008 « Oliban (Encens) » (*Boswellia sacra*) est signalé à Ted : `raw_materials.plant_id` vise 30014 (*Boswellia carterii*).

## Requêtes à rejouer sur une copie de la vraie base

Toutes en lecture. **Avant les scripts** (après la migration), elles recoupent le `--liste` ; **après**, elles vérifient le résultat.

```sql
-- 1.1 Les proportions par défaut de molecules_recettes (attendu 1 890 : 1 330, 182, 51, 327).
SELECT IFNULL(NULLIF(CAST(role AS CHAR), ''), '(sans rôle)') AS role, proportion, COUNT(*) AS n
  FROM molecules_recettes
 WHERE (proportion = 30 AND CAST(role AS CHAR) = 'cœur') OR (proportion = 15 AND CAST(role AS CHAR) = 'tête')
    OR (proportion = 20 AND CAST(role AS CHAR) = 'fond') OR (proportion = 1 AND (role IS NULL OR CAST(role AS CHAR) = ''))
 GROUP BY 1, 2;

-- 1.1 Couples dans les deux tables (attendu 164, dont 158 différents) ; absents de molecules_recettes (241).
SELECT COUNT(*) AS dans_les_deux, SUM(NOT (mr.proportion <=> rm.proportion)) AS differents
  FROM molecules_recettes mr JOIN recette_molecules rm ON rm.recette_id = mr.recette_id AND rm.molecule_id = mr.molecule_id;
SELECT COUNT(*) FROM recette_molecules rm
 WHERE NOT EXISTS (SELECT 1 FROM molecules_recettes mr WHERE mr.recette_id = rm.recette_id AND mr.molecule_id = rm.molecule_id);

-- 1.2 et 1.4 Les tables vidées (avant : 405, 0, 1 745, 183, 23, 2, 6, 5 874 ; après : 0 partout).
SELECT 'recette_molecules' t, COUNT(*) FROM recette_molecules UNION ALL
SELECT 'molecule_recettes', COUNT(*) FROM molecule_recettes UNION ALL
SELECT 'olfactive_emissions', COUNT(*) FROM olfactive_emissions UNION ALL
SELECT 'molecule_plant_sources', COUNT(*) FROM molecule_plant_sources UNION ALL
SELECT 'raw_material_plants', COUNT(*) FROM raw_material_plants UNION ALL
SELECT 'reference_citations', COUNT(*) FROM reference_citations UNION ALL
SELECT 'terpene_synergies', COUNT(*) FROM terpene_synergies UNION ALL
SELECT 'transformation_recipe_impacts', COUNT(*) FROM transformation_recipe_impacts;

-- 1.2 b Couples de molecule_plant_sources absents de plant_molecules (attendu 17 avant, 0 après).
SELECT COUNT(DISTINCT s.plant_id, s.molecule_id) FROM molecule_plant_sources s
 WHERE NOT EXISTS (SELECT 1 FROM plant_molecules pm WHERE pm.plant_id = s.plant_id AND pm.molecule_id = s.molecule_id);

-- 1.2 b Lignes qui portent la mention d'enrichissement, par forme et par jour (attendu avant :
-- avec « scientifique » 44 du 30.01, sans 32 du 09.01 ; rien après).
SELECT IF(LOWER(notes) LIKE '%scientifique%', 'avec « scientifique »', 'sans « scientifique »') AS forme,
       DATE(created_at) AS jour, COUNT(*) AS n
  FROM molecule_plant_sources
 WHERE LOWER(REPLACE(notes, '|', ' ')) REGEXP 'enrichissement[[:space:]]+(scientifique[[:space:]]+)?2026-01-30'
 GROUP BY forme, jour ORDER BY jour;

-- 1.2 f Clés de nettoyage_cles sans fiche (attendu : E151 → 3030134 avant, rien après).
SELECT k.cle, k.ligne_id FROM nettoyage_cles k LEFT JOIN plants p ON p.id = k.ligne_id
 WHERE k.table_nom = 'plants' AND p.id IS NULL;

-- 1.2 g Les lieux rattachés (après : 24 → 23, 38 → 39).
SELECT id, parent_id FROM lieux_periodes WHERE parent_id IS NOT NULL;

-- 2.1 La provenance que n4-provenance posera (attendu V 5, L 22 833, B 19 295).
SELECT CASE
         WHEN EXISTS (SELECT 1 FROM litterature_liens l WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id
                        AND l.entite_id2 = pm.molecule_id AND l.statut = 'validé') THEN 'V'
         WHEN pm.source = 'LOTUS (Wikidata)'
           OR EXISTS (SELECT 1 FROM litterature_liens l WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id
                        AND l.entite_id2 = pm.molecule_id AND l.methode = 'A' AND l.statut IN ('automatique', 'validé')) THEN 'L'
         ELSE 'B' END AS attendu,
       COUNT(*) AS n
  FROM plant_molecules pm GROUP BY 1;
-- Après : SELECT provenance, COUNT(*) FROM plant_molecules GROUP BY provenance;

-- 2.2 La nature des plantes (après : matière 188, variété 123, espèce 180, NULL 3 385).
SELECT CAST(nature AS CHAR) AS nature, COUNT(*) FROM plants GROUP BY 1;

-- 2.3 La vue : une ligne par lien, par table d'origine ; son total égale la somme des sources.
SELECT table_origine, provenance, COUNT(*) FROM relations GROUP BY table_origine, provenance ORDER BY 1, 2;

-- 2.4 La condition poussée dans chaque branche (TiDB : IndexLookUp ou IndexRangeScan par branche).
EXPLAIN SELECT * FROM relations WHERE a_type = 'plante' COLLATE utf8mb4_bin AND a_id = 30009;
```

## Marche à suivre de Ted (Shell de Render, une commande à la fois)

Chaque script est en `--liste` par défaut. Coller chaque sortie à Cowork avant le `--appliquer`. **Ne pas lancer « Enrichir » dans `/admin`.**

1. **Une sauvegarde**, si la base a changé depuis le 20.12 (rapprochements validés, par exemple).
2. **La migration, dans la console TiDB** : `deploy/schema/migrations/2026-12-20-lot-n4-relations.sql`, le fichier à coller que Cowork prépare d'après la pull request. Puis vérifier :
   ```sql
   SELECT COUNT(*) FROM relations;
   SHOW COLUMNS FROM plants LIKE 'nature';
   ```
3. **La fusion de la pull request.** Attendre le déploiement, puis rouvrir le Shell.
4. **Les scripts**, chacun avec `--liste` puis `--appliquer` :
   ```bash
   node deploy/nettoyage/n4-recettes.mjs
   ```
   Vérifier les 12 et les 10 désaccords, puis les 241 couples reportés.
   ```bash
   node deploy/nettoyage/n4-recettes.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n4-doublons.mjs
   ```
   Vérifier les 17 couples repris, les trois contradictions de `raw_material_plants`, E151 et les deux lieux.
   ```bash
   node deploy/nettoyage/n4-doublons.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n4-articles-json.mjs
   ```
   ```bash
   node deploy/nettoyage/n4-articles-json.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n4-transformations.mjs
   ```
   Vérifier les noms non reliés (« THC », le nom ambigu des pyrolyses).
   ```bash
   node deploy/nettoyage/n4-transformations.mjs --appliquer
   ```
   ```bash
   node deploy/nettoyage/n4-provenance.mjs
   ```
   Vérifier V, L, B, les sources LOTUS listées à part et la nature.
   ```bash
   node deploy/nettoyage/n4-provenance.mjs --appliquer
   ```
   Chaque script, relancé, doit répondre qu'il n'a plus rien à faire.
5. **Contrôle d'intégrité** :
   ```bash
   node deploy/nettoyage/controle-integrite.mjs
   ```
   Section 6 : aucune clé sans fiche. Section 7 : aucune nature en désaccord.

## Lot N4c — des propositions entre les énoncés de Ted et les fiches du site (20.12)

Branche `claude/compassionate-johnson-v2l4ps`, repartie de `main` le 20.12 (`16f1e00` : N4a et N4b fusionnés). Pull request en brouillon : « Lot N4c — des propositions entre les énoncés de Ted et les fiches du site ».

**Aucune migration.** `rapprochements_proposes.methode` est un `varchar(40)`. La vue `relations` montre déjà ces propositions : P tant qu'elles attendent (administration seulement), V une fois acceptées.

**Rien n'a été lancé sur la vraie base.** Aucun texte d'énoncé n'entre dans le dépôt, dans les tests ni dans ce rapport : les tests utilisent des énoncés et des fiches inventés. Seul le `--liste`, dans le Shell de Ted, montre le texte des champs.

### La règle

Le module est `server/sources/nomContenu.ts`, à côté du générateur du lot L2 (`proposerRapprochements`). Il en reprend `typesDesCotes`, `normaliserTitre`, le plafond de 5 et l'insertion. Le script `deploy/nettoyage/n4c-propositions.mjs` le lance.

Le script ne lit que deux champs de chaque énoncé, le sujet et l'objet. Pour chacun :

1. **Champ passé** s'il est déjà relié (`sujet_ref_id` ou `objet_ref_id` renseigné) ou s'il a un rapprochement accepté.
2. **Le type du côté** se lit dans `type_relation` :
   - Taxon : les binômes des plantes ;
   - Molécule : les noms de molécules ;
   - Contexte : les lieux-périodes ;
   - Entrée, Terme, ou un côté sans type : rien. Le `--liste` les compte « sans recherche ».
3. **Nom contenu.** Le texte et les noms sont normalisés comme par `normaliserTitre` (accents, casse, ponctuation). Un nom est contenu s'il apparaît en mots entiers : « linalol » ne se trouve pas dans « linalolène ». Quand deux noms trouvés se chevauchent, seul le plus long reste : « acétate de linalyle » plutôt que « linalyle ».
4. **Les noms cherchés et les fiches visées :**
   - **Plantes.** Le binôme seul, tiré de `latin_name` ou de `genus` et `species` : deux mots, trois pour un hybride « Genre x espèce ». Ni le genre seul, ni « sp. », ni les noms communs.
     - Le binôme vise la fiche d'espèce (`nature = 'espèce'`). S'il n'y en a pas de visible, il vise une fiche publique non rattachée (nature vide). Plusieurs fiches de même binôme sont proposées côte à côte.
     - Jamais une matière ni une variété. Un binôme porté seulement par elles est listé à part, sans proposition.
     - Jamais une fiche masquée. Un binôme connu seulement par une fiche masquée est listé, sans proposition.
   - **Molécules.** `name` ou `name_en`, d'au moins 4 lettres. Toutes les fiches qui portent ce nom sont proposées côte à côte : deux stéréo-isomères au même nom donnent deux propositions, et Ted choisit. Les synonymes PubChem ne servent pas.
   - **Lieux-périodes.** Le nom, et le nom sans sa parenthèse.
   - **Termes et thèmes :** rien.
5. **Au plus 5 propositions par champ**, dans l'ordre où les noms apparaissent dans le texte. Au-delà, l'indice ajoute « n autre(s) non proposée(s) », comme au lot L2.
6. **L'écriture.** `INSERT IGNORE` dans `rapprochements_proposes` :
   - objet : `objet_table` « enonces », `objet_id`, `champ` ;
   - cible : `cible_type` (« Taxon », « Molécule » ou « Lieu-période »), `cible_id`, `cible_cle` « table:id », `cible_libelle` ;
   - `methode` « nom contenu » ;
   - `indice` : « "<nom>" dans le sujet » (ou « dans l'objet ») ;
   - `statut` « Candidate ».

   Une paire déjà proposée, quel que soit son statut (rejetée comprise), n'est jamais proposée à nouveau. La clé unique `(objet_table, objet_id, champ, cible_cle)` le garantit, et le `--liste` compte ces paires à part, par statut.

Rien n'est accepté d'office : Ted décide dans `/admin/sources/rapprochements`. Le filtre de méthode de cette page se construit à partir des méthodes présentes en base, donc « nom contenu » y apparaît dès les premières propositions écrites.

### Ce que le brief laissait ouvert, et ce que j'ai choisi

- **Un binôme doit avoir la forme d'un nom latin :** un genre à majuscule, puis une épithète en minuscules d'au moins 3 lettres. L'épithète ne doit pas être un mot de rang ou de liaison : « sp. », « subsp. », « var. », « cf. », « x »… Un nom français écrit dans `latin_name` ne donne donc pas de binôme. L'auteur et ce qui suit l'épithète (« L. », « var. … ») sont coupés.
- **Un hybride se cherche sous deux écritures**, « Mentha x piperita » et « Mentha piperita ». La raison : `normaliserTitre` efface le signe « × ».
- **Fiche d'espèce masquée.** Si toutes les fiches d'espèce d'un binôme sont masquées, une fiche publique non rattachée de ce binôme est visée à leur place, s'il y en a une. Une fiche masquée n'est jamais visée.
- **Le plafond passe avant les paires déjà proposées.** C'est ce qui rend le script rejouable sans rien proposer de nouveau. Dans l'autre ordre, chaque passe proposerait les 5 noms suivants. Conséquence : dans un champ de plus de 5 noms, une paire déjà proposée parmi les 5 premières n'est pas remplacée par la sixième. Le lot L2 fait de même.
- **Un côté de type « Lieu-période » est traité comme un Contexte.**
- **La justesse** ne compte que les propositions sur les énoncés (`objet_table = 'enonces'`).
- **`--entre=a,b`** borne les identifiants d'énoncé lus. Il sert aux essais et aux tests.
- **Le script a besoin de `plants.nature`** (migration du lot N4). Sans cette colonne, il s'arrête et le dit.
- **Le script lance un module construit.** L'image de production n'a que `dist/` et `deploy/`, pas les sources TypeScript. `pnpm build` et `pnpm build:standalone` construisent donc aussi `dist/n4c-propositions.js` (`build:n4c`, esbuild), que le script de `deploy/` charge, comme le vérificateur charge `dist/verifier-tidb.js`.

### Commit par commit

| Commit | Ce qui est fait | Vérification et résultat |
|---|---|---|
| `8a705a2` | **Les tests d'abord.** `server/sources-nom-contenu.test.ts` (sans base) et `server/sources-nom-contenu-base.test.ts` (base de test, énoncés et fiches inventés). La seconde suite s'ajoute à `DB_DEPENDENT_TESTS` et à `pnpm test:sources`. | Les deux échouent avant le code : module introuvable. |
| `4307939` | Le générateur du lot L2 partage son insertion (`insererProposition`), le libellé d'une plante (`libelleDePlante`) et l'indice du plafond (`avecLeReste`). Son comportement ne change pas. | `pnpm test:sources` : les tests du lot L2 restent verts. |
| `f676c19` | La méthode « nom contenu » (`server/sources/nomContenu.ts`), son point d'entrée (`server/sources/n4cPropositions.ts`), le script `deploy/nettoyage/n4c-propositions.mjs` et la construction `build:n4c`. | Suite sans base : 14 sur 14. Suite avec base : 5 sur 5 sur MySQL 8, 5 sur 5 sur TiDB 8.5. |
| `5422e81` | `docs/donnees/tables-lues-par-main.tsv` refait : le module lit `enonces`, `lieux_periodes`, `molecules`, `plante_rattachements`, `plantes_masquees`, `plants` et `rapprochements_proposes`. | `pnpm tables-lues --verifier` : à jour. |
| (ce commit) | Cette section, `CLAUDE.md`. | — |

Ce que les tests vérifient, sur des fiches inventées :
- un nom se trouve en mots entiers, jamais dans un mot plus long ;
- le plus long de deux noms qui se chevauchent l'emporte ;
- un binôme vise la fiche d'espèce, pas la matière ni la variété qui portent le même nom latin ;
- le genre seul ne trouve rien, « Genre sp. » non plus ;
- un hybride se trouve sous ses deux écritures ;
- une fiche masquée n'est jamais visée, et son binôme est listé ;
- deux molécules au même nom donnent deux propositions ;
- le plafond de 5 et son indice ;
- un champ relié, ou qui a un rapprochement accepté, est passé ;
- une paire rejetée n'est jamais proposée à nouveau ;
- un côté Entrée ne reçoit rien, les termes et les thèmes non plus ;
- `--appliquer` écrit des « Candidate », puis, relancé, n'a plus rien à faire ;
- la vue `relations` montre la proposition P, puis V une fois acceptée, et le champ est alors passé ;
- la justesse par méthode ;
- les options du script (`--json`, `--entre=a,b`, une option inconnue refusée).

### Vérifications de fin

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 198 fichiers ; 2 452 tests réussis, 1 ignoré. |
| `pnpm test:sources` (MySQL 8, base de test rechargée) | 8 fichiers, 58 sur 58. |
| `server/sources-nom-contenu-base.test.ts` sur TiDB 8.5 | 5 sur 5. |
| `pnpm check` | Sans erreur. |
| Vérification de types complète (client compris) | 27 erreurs, les mêmes que sur `main`, aucune dans les fichiers du lot. |
| `pnpm build:standalone` | Réussie ; produit `dist/n4c-propositions.js` (37,7 Ko). |
| Le script construit, sur la base de test | `--liste` : sortie 0. Une option inconnue : sortie 2. Une base injoignable : sortie 1, et le message masque l'adresse et l'hôte. |
| `pnpm tables-lues --verifier`, `pnpm carte-des-references --verifier` | À jour. Aucune table ni colonne nouvelle. |
| La requête de justesse (plus bas), sur MySQL 8 et TiDB 8.5, dans une transaction annulée | Mêmes résultats sur les deux bases. |

### Attendu face à la vraie base

Ce rapport ne mesure pas la vraie base : le `--liste` de Ted est cette mesure. Sa première ligne de comptes donne chacun des chiffres ci-dessous.

| Attendu (copie du 20.12) | Ligne du `--liste` |
|---|---|
| 66 propositions : Molécule 46, Taxon 16, Lieu-période 4 | « N propositions à écrire … par type : … » |
| sur 53 champs (23 propositions sur un sujet, 43 sur un objet) | « sur N champs (… sur un sujet, … sur un objet) » |
| de 51 énoncés, dont 41 encore sans aucun lien | « de N énoncés, dont N encore sans aucun lien » |
| 45 noms distincts | « N noms distincts » |
| 43 champs à une seule proposition, 9 à deux à cinq, 1 plafonné à 5 (7 fiches trouvées) | « N champs à une seule proposition, N à deux à cinq, N plafonnés à 5 » ; le détail du champ plafonné vient plus bas |
| 0 fiche masquée visée, 0 terme, 0 thème | « fiches masquées visées : 0 ; termes : 0 ; thèmes : 0 » : ces trois zéros sont garantis par la règle |

**Pourquoi la vraie base peut différer :**
- **Les 17 statuts changés le 20.12 au soir.** Quand un rapprochement accepté est rejeté, `deciderRapprochement` vide le lien de l'énoncé : le champ redevient éligible et peut recevoir des propositions que la copie ne comptait pas.
- **Ces mêmes 17 paires sont maintenant rejetées.** Si « nom contenu » les retrouve, elles ne sont pas proposées à nouveau : le `--liste` les compte dans « Paires déjà proposées », par statut. Une paire du lot L2 encore « Candidate » y est aussi.
- **Les choix ci-dessus** peuvent déplacer quelques unités : un binôme dont l'épithète est un mot de la liste exclue, un hybride, une fiche d'espèce masquée remplacée par une fiche publique non rattachée.
- **Ce que l'attendu ne compte pas.** Le `--liste` sépare les binômes connus seulement par une fiche masquée et ceux portés seulement par une matière ou une variété. Ni les uns ni les autres ne sont proposés.

Le `--liste` donne, pour chaque proposition, la clé de l'énoncé, le champ, le nom trouvé, la fiche visée (type, identifiant, libellé) et le texte du champ coupé à 120 caractères. À part : les paires déjà proposées par statut, les binômes non proposés (fiche masquée ; seulement une matière ou une variété), puis les champs plafonnés, avec les fiches non proposées.

### Mesurer la justesse après les décisions de Ted

Le `--liste`, relancé, finit par une ligne par méthode : acceptées, rejetées, en attente, et la justesse, soit acceptées / (acceptées + rejetées). La même mesure en SQL, sur la vraie base ou sur une copie :

```sql
SELECT methode,
       SUM(statut = 'Acceptée') AS acceptees,
       SUM(statut = 'Rejetée') AS rejetees,
       SUM(statut NOT IN ('Acceptée', 'Rejetée')) AS en_attente,
       ROUND(100 * SUM(statut = 'Acceptée') / NULLIF(SUM(statut IN ('Acceptée', 'Rejetée')), 0), 1) AS justesse_pourcent
  FROM rapprochements_proposes
 WHERE objet_table = 'enonces'
 GROUP BY methode
 ORDER BY methode;
```

Essayée sur MySQL 8 et TiDB 8.5, dans une transaction annulée, avec quatre propositions inventées (une acceptée, une rejetée, deux en attente) : 1, 1, 2 et 50,0 sur les deux bases. Une justesse vide veut dire que rien n'est encore décidé.

### Ce qui n'a pas pu être vérifié

- **Les chiffres attendus.** Il n'y a pas de vraie donnée ici, et le texte des énoncés n'entre pas dans le dépôt. Seul le `--liste` de Ted les mesure.
- **Le bruit réel de la méthode** : un nom de molécule qui est aussi un mot courant, par exemple. Les tests ne le voient pas. Ted le lira dans la liste ; la justesse le mesurera.

### Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- La ligne N4a/N4b du tableau des lots de `CLAUDE.md` disait encore « pull request en brouillon ». Elle est passée à « fusionné » dans ce commit, puisque #33 est fusionnée.
- Le générateur du lot L2 et « nom contenu » ne lisent que le sujet et l'objet. L'assertion et les autres champs de texte d'un énoncé ne sont pas cherchés.

### Marche à suivre de Ted pour N4c (Shell de Render, une commande à la fois)

**Ne pas lancer « Enrichir » dans `/admin`.**

1. **Fusionner la pull request.** Attendre le déploiement, puis rouvrir le Shell.
2. **Lire la liste**, en entier, avant d'écrire quoi que ce soit :
   ```bash
   cd /app && node deploy/nettoyage/n4c-propositions.mjs
   ```
3. **Écrire les propositions :**
   ```bash
   cd /app && node deploy/nettoyage/n4c-propositions.mjs --appliquer
   ```
   Relancé, le script doit répondre « 0 propositions à écrire ».
4. **Décider** dans `/admin/sources/rapprochements`, avec le filtre « nom contenu ».
5. **Mesurer la justesse** en relançant le `--liste` (dernière section), ou par la requête ci-dessus.
