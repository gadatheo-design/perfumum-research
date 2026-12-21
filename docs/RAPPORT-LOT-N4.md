# Rapport du lot N4 — N4a et N4b : une relation, une table ; la provenance de chaque lien ; la vue des relations (20.12)

Branche `claude/compassionate-johnson-v2l4ps`, partie de `main` (`3b0ae59`, lots N1 à N3 fusionnés, correctif #32 compris) le 20.12.2026. Pull request #33, « Lot N4a et N4b — une relation, une table ; la provenance de chaque lien ; la vue des relations », fusionnée dans `main` le 20.12 (`16f1e00`).

**Lot N4c** (propositions « nom contenu » entre les énoncés de Ted et les fiches du site) : section plus bas, aucune migration ; fusionné dans `main` par #34 (`4d48183`).

**Lot N4d** (import des notes Notion restantes : fiches RAR et mentions de molécules) : section plus bas, une migration ; fusionné dans `main` par #36 (`39e6002`), qui remplace #35.

**Lot N4e** (les deux générateurs de rapprochements corrigés) : section à la fin de ce rapport, pull request #37, aucune migration.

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

## Lot N4d — l'import des notes Notion restantes : énoncés, analyses, fiches RAR et leurs mentions de molécules (21.12)

Branche `claude/compassionate-johnson-v2l4ps`, par-dessus le lot N4c. Pull request en brouillon : « Lot N4d — l'import des notes Notion restantes : fiches RAR et mentions de molécules ».

**Rien n'a été lancé sur la vraie base, et le paquet de Ted n'a pas été vu.** Il reste sur son Mac : ni lui, ni un extrait, ni une donnée qu'il porte n'entre dans le dépôt, dans les tests ou dans ce rapport. Les tests utilisent des paquets inventés (`paquetN4d`, `server/test-support/sources/paquet-synthetique.ts`). Le `.gitignore` refuse `paquet-n4*.json` et `notion/lot-n4*/`, et `server/sources-donnees-reelles.test.ts` le vérifie.

**Une migration, à jouer sur TiDB avant le déploiement** : `deploy/schema/migrations/2026-12-21-lot-n4d-raretes.sql`, avec son retour.

### Le format « perfumum-lot-notion/2 »

C'est le format 1, plus deux sections facultatives. Un paquet au format 1 est lu exactement comme avant. S'il porte quand même les deux sections, elles sont signalées comme clés inconnues à la racine et ne sont pas lues. Les règles du format 1 valent pour les deux sections : lecture indulgente, clés inconnues signalées (avertissement), clés en double refusées (erreur).

- **`raretes`** : `[{ rarity_id, nom, notes }]`.
  - `rarity_id` est lu sans espaces et en majuscules ; il doit avoir la forme « RAR-nnn », sinon la fiche est ignorée et l'aperçu le dit. Deux fiches au même `rarity_id` : erreur, rien n'est importé.
  - `nom` est obligatoire : une fiche sans nom n'est pas créée.
  - Une fiche `aromatic_rarities` est créée si aucune ne porte ce `rarity_id`. Seuls `rarity_id`, `name` et `notes` sont écrits ; les autres colonnes restent vides.
  - Une fiche existante n'est jamais réécrite : l'aperçu la compte « déjà là », le journal aussi.
- **`mentions_raretes`** : `[{ cle, rarity_id, molecule, marqueur_brut, type, commentaire, molecule_sur_le_site, a_regarder, etiquettes }]`.
  - `cle` est unique : deux mentions à la même clé, erreur.
  - `rarity_id` désigne une fiche existante ou créée par le même paquet ; sinon la mention est ignorée et l'aperçu le dit.
  - `molecule_sur_le_site` vaut « molecules:<id> » ou rien. L'identifiant est vérifié : une molécule absente, ou une valeur illisible, laisse la mention « à relier », et l'aperçu le dit.
  - `etiquettes` est une liste (ou un texte coupé aux virgules), écrite en JSON. Les étiquettes du paquet marquent les bases tirées de l'archive Notion de Ted : l'import les garde telles quelles.
  - Un réimport suit la règle des énoncés : une mention aux mêmes valeurs est « inchangée » ; une mention modifiée est « remplacée », après copie de la ligne entière dans `archive_valeurs`. La provenance d'une mention remplacée n'est pas réécrite.

Rien d'autre ne change dans l'import : les entrées, les documents, les énoncés, les termes et les lieux-périodes suivent les règles du lot L2.

### La migration et son retour

`2026-12-21-lot-n4d-raretes.sql` n'écrit aucune donnée. Elle se joue après celle du lot N4 (`2026-12-20-lot-n4-relations.sql`, déjà jouée le 20.12) et se rejoue sans effet.

1. **`rarete_molecules`** : `id`, `cle` (unique), `aromatic_rarity_id`, `molecule_id` (vide : « à relier »), `molecule_texte`, `marqueur_brut`, `type`, `commentaire`, `a_regarder`, `etiquettes` (JSON), `provenance` ENUM('V','N','L','B','H','P','D') NOT NULL DEFAULT 'N', `import_id`, `cree_le`, `modifie_le`. Index sur la fiche et sur la molécule. Pas de clé étrangère, comme au lot L2 : les deux références sont dans `deploy/nettoyage/references.json`.
2. **`raretes_masquees`**, sur le modèle de `plantes_masquees` : `aromatic_rarity_id` (clé), `raison`, `origine`, `masquee_le`. Le mécanisme existant ne convenait pas : `server/db/fichesMasquees.ts` ne couvre que `bibliography_entries`. La table est vide après la migration. C'est l'import qui y écrit une ligne pour chaque fiche qu'il crée (raison « fiche à compléter »), dans la même transaction.
3. **La vue `relations`, recréée** : les branches du lot N4, inchangées, plus une à la fin. Elle donne `a_type` « rareté », `a_id` = l'id de la fiche, `relation` « mentionne », `b_type` « molécule », `b_id` = `molecule_id`, la provenance de la colonne (avec la même collation `utf8mb4_bin` que les autres branches), `table_origine` « rarete_molecules ». Seules les mentions reliées à une molécule y entrent.

**Le retour** (`…-retour.sql`) remet la vue du lot N4, puis supprime les deux tables avec leur contenu : il faut exporter d'abord. Les fiches `aromatic_rarities` créées par l'import restent ; sans `raretes_masquees`, elles redeviennent publiques. Le journal de l'import (action « cree », objet « rarete ») les retrouve.

`references.json` : trois références de plus, toutes en catégorie « travail », action « compter » : `rarete_molecules.aromatic_rarity_id` → `aromatic_rarities`, `rarete_molecules.molecule_id` → `molecules`, `raretes_masquees.aromatic_rarity_id` → `aromatic_rarities`. Une fusion de molécules (lot N2) redirige donc aussi les mentions, et le contrôle d'intégrité compte celles qui désignent une fiche absente.

### Qui voit quoi

- **Un visiteur** ne voit ni les six fiches créées, ni aucune mention :
  - `research.getAromaticRarities` et `research.getAromaticRarityById` excluent dans le SQL les fiches de `raretes_masquees` (`server/db/raretesMasquees.ts`), listes et comptes compris. L'adresse d'une fiche cachée affiche « Matière première non trouvée ». Sans la table, rien n'est caché ;
  - `relations.voisins` exclut désormais, pour un visiteur, tout lien de provenance N, et plus seulement les liens dont l'autre bout est d'un type réservé (énoncé, document, lieu-période). Les seuls liens N étaient jusqu'ici ceux des énoncés et des documents, déjà exclus : rien d'autre ne disparaît ;
  - `rarete_molecules` est une table réservée (`server/test-support/champs-sensibles.ts`) : aucune procédure publique ne la lit.
- **Un administrateur** voit tout :
  - dans la liste `/matieres-premieres-rares` et sur la fiche, le badge « Fiche à compléter » (le serveur ne rend `masquee` qu'à lui) ;
  - sur la fiche d'une rareté, la section « Mentions de molécules (notes de Ted) ». Elle montre la molécule reliée (avec un lien vers sa fiche) ou le nom écrit et « à relier », le type, le commentaire, et le sigle N. Elle lit `sourcesTed.mentionsRarete`, une `adminProcedure`, que la page n'appelle que pour un administrateur ;
  - dans « Liens et provenance » d'une molécule, « Fiches RAR qui la mentionnent (notes de Ted) ».
- **Il n'y a pas encore de page pour compléter une fiche RAR ou la rendre publique** (voir « Ce qui reste ouvert »).

### L'aperçu de l'import

La page `/admin/sources/import` montre, en plus de ce qu'elle montrait :
- **Entrées** : « dont décrites, inchangées » et « dont décrites, remplacées (archivées) ». C'est ce que dit le paquet d'une Entrée déjà décrite par un import précédent.
- **Fiches RAR** : dans le paquet, à créer, déjà là, ignorées ; puis la liste, une ligne par fiche.
- **Mentions de molécules** : dans le paquet, nouvelles, remplacées, inchangées, ignorées (fiche RAR inconnue) ; reliées à une molécule, à relier (comptées sur les mentions non ignorées). Puis la liste des mentions qui changent.
- Une note dit que les fiches RAR créées restent cachées du site public.

Si la migration n'a pas été jouée et que le paquet porte des fiches RAR ou des mentions, l'aperçu affiche une erreur (« tables rarete_molecules et raretes_masquees absentes : jouer d'abord la migration… ») et « Appliquer » refuse. Un paquet sans ces sections s'importe comme avant, migration jouée ou non.

L'application écrit les fiches et les mentions après les énoncés, dans la même transaction que le reste, avec une ligne de journal pour chacune : « nouveau », « déjà là », « remplacé », « ignoré ». Les mentions inchangées entrent dans la ligne « inchangé » du journal.

### Après l'import : les deux générateurs, sans code nouveau

Le paquet ne pose aucun lien entre un énoncé et une fiche. Les indices sont dans `sujet_sur_le_site` et `objet_sur_le_site`. Le bouton « Proposer les rapprochements » (lot L2) et `n4c-propositions.mjs` (lot N4c) en tirent des propositions P. Un test le vérifie (`server/sources-n4d-base.test.ts`) : un énoncé importé avec un QID Wikidata dans « sujet sur le site » reçoit, par le générateur du lot L2, la proposition de la plante qui porte ce QID (méthode « identifiant Wikidata », statut « Candidate »).

### Commit par commit

| Commit | Ce qui est fait | Vérification et résultat |
|---|---|---|
| `4224210` | **Les tests d'abord.** Paquet inventé `paquetN4d` ; `server/sources-paquet-n4d.test.ts` (13 cas sans base) et `server/sources-n4d-base.test.ts` (10 cas sur base, ajoutée à `DB_DEPENDENT_TESTS` et à `pnpm test:sources`). `rarete_molecules` entre dans les tables réservées et dans le compte de `server/relations-voisins.test.ts`. | Avant le code : 13 sur 13 et 10 sur 10 échouent. |
| `9cd7eb1` | **Le test de la migration d'abord** (`server/sources-n4d-migration.test.ts`, 7 cas, sans base) : colonnes, index, aucune donnée écrite, la vue du lot N4 plus une branche, le retour, le schéma Drizzle. | Échoue sans les fichiers. |
| `9cf0a31` | La migration et son retour ; `drizzle/schema-modules/raretes.ts` ; la carte des références (`aromatic_rarities` devient une cible) ; `references.json` (212 références, 3 de plus) et `docs/donnees/carte-des-references.md` refaits. | 7 sur 7 ; les tests des migrations N4 et L2 restent verts (24 sur 24). Jouée deux fois, retour joué deux fois, rejouée, sur MySQL 8 et sur TiDB 8.5 : sans erreur, et la vue a les mêmes lignes sur les deux bases. |
| `bb24701` | `.gitignore` : `paquet-n4*.json`, `notion/lot-n4*/`, vérifiés par `server/sources-donnees-reelles.test.ts`. Le commentaire de la migration ne cite plus le nom du format, que ce test refuse hors du code de lecture. | `sources-donnees-reelles` vert. |
| `e21c05b` | Qui voit quoi : `server/db/raretesMasquees.ts`, le filtre des deux lectures publiques, `server/sources/raretes.ts`, `sourcesTed.mentionsRarete`, `relations.voisins` (N exclu pour un visiteur, nom d'une rareté), libellés de `shared/relations.ts`. | Vérifié avec le commit suivant : les cas sur base demandent l'import. |
| `29447a8` | Le format 2 (`server/sources/paquet.ts`) et l'import des fiches et des mentions (`server/sources/import.ts`). Le test sans base attendait une mauvaise valeur d'identifiant (503 au lieu de 502, la troisième mention créée) : corrigé dans ce commit, et dit dans son message. | Sans base : 28 sur 28 (avec la suite du format 1). Sur base : 10 sur 10 sur MySQL 8, 10 sur 10 sur TiDB 8.5. `relations-voisins`, `sources-import-base`, `sources-rapprochements-base`, `sources-doi-titre-base`, `fiches-masquees` : 48 sur 48. |
| `7ac3a16` | L'interface : l'aperçu de l'import, le badge « Fiche à compléter », la section des mentions (`client/src/components/MentionsDeRarete.tsx`). | `pnpm check` sans erreur ; vérification complète : 27 erreurs, les mêmes que sur `main` ; tests de garde (accès réservé, champs sensibles, liens internes, administration) : 49 sur 49. |
| `91da227` | **Test d'abord** : le garde-fou de la provenance (lot N4b) suit aussi `rarete_molecules`. | Échoue : l'import écrivait les mentions par une fonction générique que le garde-fou ne lit pas. |
| `7bbc501` | L'import écrit les mentions par un `INSERT` qui nomme ses colonnes et pose `PROVENANCE_DE_L_ECRITURE.notesDeTed`. Rien ne change dans ce qui est écrit. | `provenance-ecritures` et la suite sans base : 18 sur 18. Sur base : 10 sur 10 sur MySQL 8 et sur TiDB 8.5. **`pnpm check` n'a pas été relancé après ce commit**, et il échouait : 7 erreurs TS2339 dans `server/sources/import.ts`. Le travail « TypeScript Check » de la pull request l'a relevé ; corrigé plus bas. |
| `97604d6` | `docs/donnees/tables-lues-par-main.tsv` et `docs/admin/procedures-publiques.tsv` refaits. | `pnpm tables-lues` ; `pnpm inventaire:procedures` sur la base de test (une ligne de plus : `sourcesTed.mentionsRarete`, réservée). |
| `e644420` | Cette section, `CLAUDE.md`. | — |
| (ce commit) | **Correctif de types.** Les valeurs d'une mention sont typées `Ligne` : l'étalement d'un objet à clés libres perdait ses champs pour TypeScript. Rien ne change à l'exécution. Ce rapport est corrigé là où il disait `pnpm check` « sans erreur ». | `pnpm check` : 7 erreurs avant, aucune après. Vérification complète : 27 erreurs, celles de `main`. `pnpm test` : 2 472 réussis, 1 ignoré. Suite N4d sur base : 10 sur 10 sur MySQL 8 et sur TiDB 8.5. |

### Vérifications de fin

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 200 fichiers ; 2 472 tests réussis, 1 ignoré. |
| `pnpm test:sources` (MySQL 8, base de test de la session) | 9 fichiers, 68 sur 68. |
| `server/sources-n4d-base.test.ts` sur TiDB 8.5 | 10 sur 10. |
| `pnpm check` | Sans erreur depuis le correctif de types (dernier commit). Avant lui, 7 erreurs dans `server/sources/import.ts`, venues de `7bbc501`. |
| Vérification de types complète (client compris) | 27 erreurs, les mêmes que sur `main`, aucune dans les fichiers du lot. |
| `pnpm build:standalone` | Réussie. |
| `pnpm test:db:load` sur une base neuve | Les six migrations jouées, celle du lot N4d comprise ; la vue répond ; les deux tables sont vides. |
| `pnpm carte-des-references --verifier`, `pnpm tables-lues` | À jour. |
| `pnpm test:standalone` (garde-fou, Chromium, base de test MySQL 8) | 2 fichiers, 163 sur 163 : chaque lecture publique, chaque page gardée (les deux pages des raretés comprises), et la garde des 141 pages `/admin` sans session, avec un compte ordinaire et avec un administrateur. |

### Attendu à l'aperçu, face à la vraie base

Ce rapport ne mesure ni le paquet ni la vraie base : l'aperçu de Ted est cette mesure. Ce que chaque chiffre attendu devient sur la page :

| Attendu (Cowork, sauvegarde du 20.12) | Sur la page d'import |
|---|---|
| Entrées : 51, dont 40 inchangées et 11 fiches à créer | « Entrées » : dans le paquet 51 ; déjà sur le site 40 ; dont décrites, inchangées 40 ; dont décrites, remplacées 0 ; nouvelles fiches 11 |
| Documents : 30, dont 25 inchangés et 5 à créer | « Documents » : 30 ; nouveaux 5 ; remplacés 0 ; inchangés 25 |
| Énoncés : 104 à créer | « Énoncés » : nouveaux 104 |
| Liens : au plus 43 document ↔ Entrée, 18 énoncé ↔ document, 35 énoncé ↔ Entrée | « Liens nouveaux » : les trois lignes |
| Fiches RAR : 6 à créer, 0 déjà là | « Fiches RAR » : dans le paquet 6 ; à créer 6 ; déjà là 0 ; ignorées 0 |
| Mentions : 132 à créer, dont 100 reliées et 32 à relier | « Mentions de molécules » : nouvelles 132 ; reliées 100 ; à relier 32 ; ignorées 0 |
| 77 dates de vérification « mois année », gardées en texte | Dans « Conflits et remarques », 77 lignes « énoncé » : « date de vérification « … » illisible : gardée en texte ». Ce ne sont pas des erreurs : la date est gardée dans `date_verification_texte`. |

**Un document ou une Entrée « remplacés » serait un écart** : Ted le montre à Cowork avant d'appliquer, comme le brief le demande. De même pour :
- une ligne « molecules:N : aucune fiche ; à relier » de plus que prévu ;
- une fiche RAR « déjà là » ;
- un avertissement « clés ignorées » : le paquet porterait une clé que le format 2 ne connaît pas.

**Pourquoi la vraie base peut différer :**
- Une molécule désignée par « molecules:<id> » peut avoir été absorbée depuis la sauvegarde par une fusion des lots N2 à N4. Son identifiant n'existe plus : la mention reste « à relier », l'aperçu le signale, et Ted peut la relier ensuite.
- Une Entrée décrite par le lot de départ et relue depuis dans `/admin/sources` peut apparaître « remplacée » si la relecture a changé une valeur que le paquet porte aussi.

### Ce qui n'a pas pu être vérifié

- **Les chiffres attendus** : le paquet reste sur le Mac de Ted, et il n'y a pas de vraie donnée ici. Seul son aperçu les mesure.
- **Le nom exact des clés du paquet réel.** Les tests suivent les noms du brief. Si le paquet en emploie d'autres, l'aperçu le dira (« clés ignorées »), sans rien écrire de faux.
- **Les pages des raretés avec une fiche cachée, dans Chromium.** Le garde-fou ouvre les deux pages, mais la base de test n'a pas de fiche cachée : le filtre et la mention de l'administration sont vérifiés par les tests sur base (procédures appelées en visiteur et en administrateur), pas à l'écran.

### Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- **Aucune page ne complète ni ne publie une fiche RAR.** La fiche cachée ne sort de `raretes_masquees` que par une écriture hors de l'interface. Le lot qui ouvrira la complétion devra passer par un script (`--liste`, `--appliquer`, archive), comme `n3-masquer.mjs` pour les plantes.
- **Une fiche RAR sans catégorie ni rareté** affiche, en administration, deux badges vides sur sa page. C'est le cas des six fiches créées. Non corrigé : seul un administrateur les voit, et les compléter les remplit.
- **`docs/donnees/tables-lues-par-main.tsv` ne voit pas les écritures faites par une fonction générique** (`inserer(conn, "<table>", …)` de l'import) : la création d'une fiche `aromatic_rarities` par l'import n'y figure pas comme écriture. C'était déjà le cas des tables du lot L2.
- **`aromatic_rarities` est désormais une cible de la carte des références.** Le contrôle d'intégrité y cherche donc aussi les noms de fiches de test. Aucune n'est attendue ; s'il en trouve, il les signale sans rien écrire.
- **`inventaire:procedures` relève trois appels du client à des procédures qui n'existent pas** (`bibliography.generateBulkCitations`, `importMolecules`, `importPlants`), sans lien avec ce lot.

### Requêtes à rejouer sur une copie de la vraie base

Avant la migration : aucune des six fiches ne doit exister.

```sql
SELECT id, rarity_id, name FROM aromatic_rarities
 WHERE rarity_id IN ('RAR-340', 'RAR-341', 'RAR-342', 'RAR-343', 'RAR-344', 'RAR-345');
-- attendu : aucune ligne (sinon l'aperçu dira « déjà là »)
```

Après la migration, avant l'import : la vue garde son compte, les tables sont vides.

```sql
SELECT COUNT(*) FROM relations;               -- le même nombre qu'avant la migration
SELECT COUNT(*) FROM rarete_molecules;        -- 0
SELECT COUNT(*) FROM raretes_masquees;        -- 0
```

Après l'application :

```sql
SELECT COUNT(*) AS mentions, SUM(molecule_id IS NOT NULL) AS reliees, SUM(molecule_id IS NULL) AS a_relier,
       SUM(provenance = 'N') AS en_n
  FROM rarete_molecules;
-- attendu : 132, 100, 32, 132

SELECT r.rarity_id, m.raison, COUNT(rm.id) AS mentions
  FROM raretes_masquees m
  JOIN aromatic_rarities r ON r.id = m.aromatic_rarity_id
  LEFT JOIN rarete_molecules rm ON rm.aromatic_rarity_id = r.id
 GROUP BY r.rarity_id, m.raison
 ORDER BY r.rarity_id;
-- attendu : RAR-340 à RAR-345, raison « fiche à compléter »

SELECT COUNT(*) FROM relations WHERE table_origine = 'rarete_molecules' COLLATE utf8mb4_bin;
-- attendu : 100 (les mentions reliées)

SELECT COUNT(*) FROM rarete_molecules rm LEFT JOIN molecules m ON m.id = rm.molecule_id
 WHERE rm.molecule_id IS NOT NULL AND m.id IS NULL;
-- attendu : 0 (une mention ne désigne jamais une molécule absente)

SELECT action, objet, COUNT(*) FROM sources_import_journal
 WHERE import_id = (SELECT MAX(id) FROM sources_imports)
 GROUP BY action, objet ORDER BY objet, action;
-- le journal de l'import : « cree rarete » 6, « cree mention » 132, etc.
```

Sans session, `/matieres-premieres-rares/RAR-340` doit afficher « Matière première non trouvée », et la liste `/matieres-premieres-rares` ne doit montrer aucune des six fiches.

### Marche à suivre de Ted pour N4d

**Ne pas lancer « Enrichir » dans `/admin`.**

1. **La migration**, dans la console TiDB : le contenu de `deploy/schema/migrations/2026-12-21-lot-n4d-raretes.sql` (fichier à coller que Cowork prépare d'après la pull request). Elle se rejoue sans effet ; si elle s'arrête au milieu, la relancer en entier.
2. **Fusionner la pull request** (après celle du lot N4c), puis attendre le déploiement.
3. **Sur `/admin/sources/import`** : téléverser `notion/lot-n4d/paquet-n4d-2026-12-21.json` depuis le Mac. Lire l'aperçu, coller ses comptes à Cowork (le tableau « Attendu » ci-dessus), et ne rien appliquer si un document ou une Entrée est « remplacé ». Puis « Appliquer ».
4. **Les deux générateurs de rapprochements**, l'un après l'autre :
   - le bouton « Proposer les rapprochements » de `/admin/sources/rapprochements` ;
   - dans le Shell de Render, `cd /app && node deploy/nettoyage/n4c-propositions.mjs`, lire la liste, puis la même commande avec `--appliquer`.
5. **Les décisions**, dans `/admin/sources/rapprochements`, une à une.

## Lot N4e — corriger les deux générateurs de rapprochements (21.12)

Branche `claude/lot-n4e-rapprochements`, partie de `main` le 21.12 (`39e6002` : lots N4a à N4d fusionnés). Pull request en brouillon #37 : « Lot N4e — corriger les deux générateurs de rapprochements ».

**Aucune migration.** `rapprochements_proposes`, `plants.nature`, `plantes_masquees` et `plante_rattachements` suffisent.

**Rien n'a été lancé sur la vraie base, et aucun texte d'énoncé n'est entré dans le dépôt.** Les tests emploient des noms inventés (« Zorbalyle », « Glorbinol », « Zorbalia fictiva »…). Ce rapport ne cite que des clés d'énoncés et des identifiants de fiches, ceux du brief. Seul le `--liste` des deux scripts, dans le Shell de Ted, montre le texte des champs.

**Rien n'est accepté ni rejeté d'office.** Les deux générateurs n'écrivent que des propositions « Candidate », par `INSERT IGNORE`. Les propositions anciennes que la règle corrigée ne ferait plus restent « Candidate » : le `--liste` les montre, avec leur raison, et Ted décide.

### A. Le générateur du lot L2 : l'espèce d'abord

C'est le générateur du bouton « Proposer les rapprochements » (`server/sources/rapprochements.ts`, `proposerRapprochements`) : identifiants (Wikidata, PubChem) d'abord, puis noms et synonymes, le champ entier ou une parenthèse. Ce qui change :

- **Une clé garde toutes ses fiches.** QID, CID, nom, nom latin, genre et espèce, synonyme : toutes les fiches qui la portent, lues dans l'ordre des identifiants, au lieu de la dernière lue.
- **Pour une plante, la clé vise :**
  1. la ou les fiches d'espèce (`nature = 'espèce'`) ;
  2. sinon, les fiches libres : nature vide et absentes de `plante_rattachements` ;
  3. sinon, une variété, mais seulement si la clé est son propre nom (`name`).
- **Jamais une fiche masquée** (`plantes_masquees`), **jamais une matière**, ni par un QID ni par un nom. Une variété n'est jamais visée par un QID, ni par le nom latin, le genre et l'espèce ou un synonyme qu'elle partage avec son espèce.
- **Une clé qui ne désigne qu'une matière, une variété ou une fiche masquée n'est pas proposée.** Le `--liste` la montre à part, avec la classe de chaque fiche.
- Le reste ne change pas : identifiants d'abord, puis noms ; 5 propositions au plus par champ ; `INSERT IGNORE`.

La classe d'une plante (`classeDePlante`) : « espèce » si `nature = 'espèce'` ; « matière » ou « variété » par la nature, sinon par le type de son rattachement ; « libre » si la nature est vide et la plante sans rattachement. Sur une base sans les tables ni la colonne des lots N2 à N4, toute plante est libre.

Le bouton appelle la même fonction, qui écrit comme avant (désormais dans une transaction). La page affiche les mêmes trois comptes.

**Le script `deploy/nettoyage/n4e-rapprochements.mjs`** lance cette fonction :
- `--liste` par défaut, `--appliquer` pour écrire, `--json`, `--entre=<premier>,<dernier>` ;
- bâti comme `n4c-propositions.mjs` : il charge `dist/n4e-rapprochements.js`, que `pnpm build` et `pnpm build:standalone` produisent (`build:n4e`) ;
- l'adresse de la base n'est jamais affichée ; codes de sortie 0, 1 (erreur) et 2 (option inconnue, ou pas de `DATABASE_URL`).

Les options et le lancement sont partagés avec `n4c-propositions.mjs` (`server/sources/scriptDesPropositions.ts`).

Son `--liste` montre :
- une ligne par proposition à écrire : clé de l'énoncé, champ, fiche visée, méthode, indice, texte du champ coupé à 120 caractères ;
- à part : les paires déjà proposées, comptées par statut ; les clés qui ne désignent qu'une matière, une variété ou une fiche masquée ; les champs plafonnés ;
- la section « Propositions des méthodes du lot L2 en attente que la règle actuelle ne ferait plus », une ligne par proposition, avec sa raison.

### B. Le générateur du lot N4c : des noms de molécules entiers

Côté Molécule seulement (`chercherMolecules`, `server/sources/nomContenu.ts`). Binômes et lieux-périodes gardent la règle du lot N4c.

1. **Mots chimiques entiers** (`motsChimiques`).
   - Le texte se coupe aux espaces, aux apostrophes et aux barres obliques.
   - Un mot perd la ponctuation de liste qui l'entoure (virgule, point-virgule, deux-points, point, points de suspension), les guillemets, et les parenthèses ou crochets qui l'enveloppent tout entier ou qu'il laisse ouverts (« (linalol et », « myrcène) »).
   - Tirets, parenthèses, crochets et virgules qui restent à l'intérieur d'un mot en font partie.
   - Un nom ne se trouve que s'il couvre des mots entiers, sans ponctuation de liste entre ses mots.
   - Accents, casse et écritures d'un même signe (tiret, signe moins, demi-cadratin, prime) sont ignorés.
2. **Descripteurs en tête**, enlevés avant la comparaison et gardés pour la règle 4.
   - Stéréo : « (+) », « (−) » ou « (-) », « (±) », « (R) », « (S) », « (E) », « (Z) », avec des locants (« (6E) », « (3Z,6E) »), « D », « L », « cis », « trans ».
   - Puis une lettre grecque.
3. **Lettres grecques** : α = alpha, β = beta, γ = gamma, δ = delta, dans le texte comme dans les noms des fiches.
   - Une fiche « X β » vaut « β-X ». Une lettre isolée dans le texte se joint au mot qui la suit (« β pinène »).
   - La lettre fait partie du nom : « β-X » ne vise jamais « α-X ». Il vise une fiche « X » sans lettre seulement si aucune fiche « β-X » n'est trouvée à cette place.
4. **Stéréo.**
   - Une fiche dont le nom porte un descripteur n'est visée que si le texte porte le même.
   - Un texte qui porte un descripteur peut viser la fiche sans descripteur.
   - À une même place, la fiche la plus précise l'emporte : même lettre grecque d'abord, puis le plus de descripteurs en commun.
5. **Dérivés.** Un nom n'est pas proposé s'il est :
   - suivi d'un mot de dérivé (acétate, acetate, oxyde, oxide, époxyde, epoxide, ester, glucoside, glycoside, et leurs pluriels) ;
   - suivi d'une lettre majuscule seule (un isomère nommé A, B…) ;
   - précédé d'un mot qui finit par « yl », « yle » ou « oyl », sans ponctuation de liste ni conjonction entre les deux (un substituant écrit à part).

   Une ponctuation de liste entre les deux mots annule chacune de ces trois règles.
6. Le plafond de 5 par champ, l'ordre du texte, le nom le plus long et `INSERT IGNORE` ne changent pas. Deux noms qui se chevauchent : le plus long reste, avant même que les règles 3 à 5 regardent ses fiches.

**Le `--liste` de `n4c-propositions.mjs` gagne deux lignes :**
- les noms de molécules trouvés mais écartés, comptés par raison (le détail est dans `--json`) ;
- la section « Propositions « nom contenu » en attente que la règle actuelle ne ferait plus », une ligne par proposition, avec sa raison.

### Les raisons données pour une proposition en attente

**Générateur du lot L2** (`RAISONS_HORS_REGLE_L2`) :
- matière (jamais proposée) ;
- variété (seulement par son propre nom) ;
- fiche masquée ;
- une fiche d'espèce répond à la même clé ;
- fiche absente ;
- sinon : ni identifiant ni nom du champ ne la désignent plus.

**Méthode « nom contenu »** (`RAISONS_HORS_REGLE`) :
- **mot chimique coupé** : l'ancienne règle, mots normalisés, trouve encore le nom dans le champ, la nouvelle non ;
- **descripteur stéréo absent du texte** ou **descripteur stéréo différent** ;
- **lettre grecque différente** ;
- **une fiche plus précise l'emporte** ;
- **un nom plus long l'emporte** ;
- **dérivé**, **isomère nommé par une lettre**, **substituant écrit à part** ;
- **fiche absente**, ou **fiche masquée** ;
- sinon, le nom de la fiche ne se trouve plus dans le champ.

Une proposition en attente n'est comparée qu'à ce que le générateur trouve sur le même champ, plafond non compris : une fiche que la règle trouve encore, mais au-delà de la cinquième, n'est pas listée. Un champ relié, ou qui a déjà un rapprochement accepté, n'est pas examiné : ses propositions en attente n'y figurent pas.

### Ce que le brief laissait ouvert, et ce que j'ai choisi

1. **Les identifiants des molécules gardent aussi toutes leurs fiches.** Le brief décrit la correction pour les plantes, mais en attend trois propositions de `molecules:840013` par l'identifiant PubChem. Seule cette correction l'explique dans le code : la table CID → fiche gardait la dernière fiche lue. Deux molécules au même QID ou au même CID sont donc proposées côte à côte, comme deux molécules au même nom au lot N4c. Un test le vérifie.
2. **Une variété n'est visée que par `name`**, jamais par ses synonymes : le brief dit « son propre nom (`name`) ».
3. **Une espèce masquée ne « répond » pas.** Si la seule espèce d'une clé est masquée, une fiche libre visible est visée, comme au lot N4c pour les binômes.
4. **Une plante rattachée sans nature** prend la classe de son rattachement : elle n'est jamais libre.
5. **Le `--liste` du lot L2 compte les paires déjà proposées par statut, sans les lister.** Il y en a une centaine sur la vraie base ; le détail est dans `--json`.
6. **Écritures courantes des descripteurs, en plus de la liste du brief** : « d » = « D », « l » = « L », « DL », et R, S, E, Z en majuscule seule (« E-β-ocimène » = « (E)-β-ocimène »). Une minuscule seule (« s-… ») n'en est pas un. Un test le dit. Sans cela, « d-limonène » ou « E-β-ocimène » n'auraient plus trouvé « Limonène » ou « β-Ocimène ».
7. **Le texte se coupe à toutes les apostrophes**, comme le brief le dit. Un nom qui porte une apostrophe (« 4'-… ») est coupé de la même façon dans le nom de la fiche : les deux se rejoignent.
8. **Un nom de molécule ne franchit pas une ponctuation de liste.** « acétate, de zorbalyle » ne trouve plus « Acétate de zorbalyle » ; l'ancienne règle, qui effaçait la ponctuation, le trouvait.
9. **« X β »** n'est remis en « β-X » que dans le nom d'une fiche, pas dans le texte : dans une phrase, la lettre qui suit un nom appartient souvent au mot suivant.

### Commit par commit

| Commit | Ce qui est fait | Vérification et résultat |
|---|---|---|
| `7a05d1e` | **Les tests d'abord.** `server/sources-n4e-molecules.test.ts` (sans base : mots chimiques entiers, descripteurs, lettres grecques, stéréo, dérivés, isomères, substituants ; le script et sa construction) et `server/sources-n4e-base.test.ts` (base de test : les deux générateurs, `--liste`, `--appliquer`, relance, propositions en attente ; ajouté à `DB_DEPENDENT_TESTS` et à `pnpm test:sources`). | Avant le code, les deux fichiers échouent (fonctions et script absents). |
| `604feae` | **A. Le générateur du lot L2** : une clé garde toutes ses fiches ; l'espèce d'abord, sinon une fiche libre, sinon une variété par son nom ; jamais une matière ni une fiche masquée ; clés sans cible listées ; `proposerRapprochements(conn, { appliquer, entre })` et son rapport ; `deploy/nettoyage/n4e-rapprochements.mjs`, `build:n4e` ; options partagées avec `n4c-propositions` (`scriptDesPropositions.ts`). | Partie L2 de `sources-n4e-base` : 3 sur 3. `sources-rapprochements` 4 sur 4 ; `sources-rapprochements-base`, `sources-n4d-base` et `sources-nom-contenu-base` : 21 sur 21 (MySQL 8). |
| `8943ca6` | **Test d'abord** : les écritures courantes d'un descripteur (d, DL, R, S, E, Z sans parenthèses). | Échoue avant le commit suivant. |
| `feae219` | **B. La méthode « nom contenu »**, côté Molécule : `motsChimiques`, `IndexDeMolecules`, `chercherMolecules`, les raisons ; le `--liste` montre les noms écartés et les propositions en attente que la règle ne ferait plus. | `sources-n4e-molecules` 15 sur 15, `sources-nom-contenu` 14 sur 14 ; `sources-n4e-base` 5 sur 5 et `sources-nom-contenu-base` 5 sur 5 (MySQL 8). |
| `2e33817` | `docs/donnees/tables-lues-par-main.tsv` refait : le générateur du lot L2 lit maintenant `plantes_masquees` et `plante_rattachements`. | `server/nettoyage-carte.test.ts` échouait sur ce seul point ; vert ensuite. `pnpm carte-des-references --verifier` : à jour. |
| `6296210` | Cette section du rapport ; `CLAUDE.md` : la consigne du lot N4e, et les lignes N4c, N4d et N4e du tableau des lots. | — |
| (ce commit) | Le résultat du garde-fou, dans ce rapport. | — |


### Vérifications de fin

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 201 fichiers ; 2 487 tests réussis, 1 ignoré. |
| `pnpm test:sources` (MySQL 8, base de test rechargée) | 10 fichiers, 73 sur 73, dont `sources-n4e-base` 5 sur 5. |
| `sources-n4e-base`, `sources-nom-contenu-base` et `sources-rapprochements-base` sur TiDB 8.5 (base rechargée) | 3 fichiers, 16 sur 16. |
| `pnpm check` | Sans erreur. |
| Vérification de types complète (client compris) | 27 erreurs, les mêmes que sur `main`, aucune dans les fichiers du lot. |
| `pnpm build:standalone` | Réussie. Elle produit `dist/n4c-propositions.js` (52 Ko) et `dist/n4e-rapprochements.js` (39 Ko). |
| `n4e-rapprochements.mjs`, une fois construit | `--aide` : sortie 0. Sans `DATABASE_URL` : sortie 2. Une option inconnue : sortie 2. `--liste` sur la base de test : sortie 0. |
| `pnpm tables-lues --verifier`, `pnpm carte-des-references --verifier` | À jour. Aucune table ni colonne nouvelle. |
| Les quatre requêtes à rejouer (plus bas), sur MySQL 8 et TiDB 8.5 | Mêmes résultats sur les deux bases. L'essai insère des fiches et des propositions inventées dans une transaction, puis l'annule. |
| `pnpm test:standalone` (garde-fou, Chromium, base de test MySQL 8 rechargée, construction autonome refaite) | 2 fichiers, 163 sur 163 : chaque lecture publique, chaque page gardée, et la garde des pages `/admin` sans session, avec un compte ordinaire et avec un administrateur. |

### Attendu face à la vraie base

Ce rapport ne mesure pas la vraie base : le `--liste` de Ted est cette mesure. L'attendu ci-dessous est celui du brief. Cowork l'a mesuré sur la sauvegarde du 20.12 et le paquet N4d, avec les propositions présentes le 21.12 au soir, en portant les deux générateurs en Python.

**`n4e-rapprochements.mjs`**

| Attendu | Ligne du `--liste` |
|---|---|
| 5 propositions à écrire : `molecules:840013` sur l'objet de graphe#18a51e1797db, #54c4e3eb0498 et #cc37864567b3 (identifiant PubChem) ; `plants:660880` sur l'objet de graphe#59471d9a69ba (identifiant Wikidata) ; `termes:6` sur le sujet de graphe#66d0da32b1cc (nom) | « 5 propositions à écrire … par type : … ; par méthode : … », puis une ligne par proposition |
| 1 en attente que la règle ne ferait plus : la matière `plants:150010` sur l'objet de graphe#59471d9a69ba | « Propositions des méthodes du lot L2 en attente que la règle actuelle ne ferait plus : 1 », raison « matière : jamais proposée, ni par un QID ni par un nom » |
| Sans la correction : 31 propositions, dont les 27 variétés du constat | Ne se voit plus : c'est ce que la correction retire. Les champs en cause visent maintenant l'espèce. Si elle y est déjà proposée, la paire est comptée dans « Paires déjà proposées » ; si elle y est acceptée, le champ est passé. |

Pourquoi `plants:660880` passe maintenant : l'identifiant Wikidata de l'objet est porté par la fiche 660880 et par la matière 150010. L'ancienne table QID → fiche gardait la dernière lue, la matière. La nouvelle garde les deux et vise la fiche qui n'est pas une matière.

**`n4c-propositions.mjs`**

| Attendu | Ligne du `--liste` |
|---|---|
| 6 propositions à écrire, toutes des molécules : AST-69 objet → `molecules:330004` ; AST-79 sujet → `molecules:1320156` ; AST-79 objet → `molecules:90019` ; AST-199 objet → `molecules:30006` ; AST-229 objet → `molecules:1320169` ; AST-264 objet → `molecules:2054235` | « 6 propositions à écrire … par type : Molécule 6 » |
| 15 en attente que la règle ne ferait plus : mot chimique coupé (AST-106, AST-111, AST-188, AST-205 sujet et objet, AST-231) ; isomère (AST-51) ; descripteur absent du texte (AST-199 → 2054336, AST-264 → 2053318) ; descripteur différent (graphe#0d19c8e4e901, #fb31da6a73da, #c463497bc0ce → 2055196) ; dérivé (graphe#18a51e1797db, #54c4e3eb0498, #cc37864567b3 → 750003) | « Propositions « nom contenu » en attente que la règle actuelle ne ferait plus : 15 », une ligne par proposition avec sa raison |

**Pourquoi la vraie base peut différer :**
- **Ted a peut-être déjà décidé.** Un champ dont une proposition est acceptée n'est plus examiné : ses autres propositions en attente ne sont plus comparées à la règle, et ne sortent pas dans la section. Une paire rejetée n'est plus « en attente », et la règle ne la repropose pas.
- **Le portage en Python de Cowork n'est pas ce code.** Les choix décrits plus haut peuvent déplacer une ou deux lignes :
  - écritures courantes des descripteurs ;
  - ponctuation de liste à l'intérieur d'un nom ;
  - lettre isolée jointe au mot suivant ;
  - repli d'un « β-X » sur « X » seulement quand aucune fiche avec la lettre n'est à cette place.

  Une ligne de plus ou de moins se lit dans le `--liste`, avec le texte du champ : Ted la montre à Cowork avant `--appliquer`.
- **Une raison peut être nommée autrement.**
  - Un dérivé dont le nom de la mère n'est pas trouvé du tout par la nouvelle règle sort en « mot chimique coupé », pas en « dérivé ».
  - Une paire où une fiche plus précise l'emporte sort en « une fiche plus précise l'emporte » plutôt qu'en « descripteur absent du texte ».

  Les 15 lignes doivent être là ; c'est leur nombre qui compte.

### Ce qui n'a pas pu être vérifié

- **Les chiffres attendus.** Il n'y a pas de vraie donnée ici, et le texte des énoncés n'entre pas dans le dépôt. Seul le `--liste` de Ted les mesure.
- **L'accord avec le portage de Cowork, ligne à ligne.** Les cas du brief sont rejoués sur des noms inventés de même forme, pas sur les noms réels.
- **Le bouton de la page `/admin/sources/rapprochements` dans un navigateur.** Il appelle la même fonction, avec les mêmes trois comptes. Les tests de la procédure passent, et le garde-fou ouvre la page. Je n'ai pas cliqué le bouton sur des énoncés.

### Ce qui reste ouvert, relevé hors périmètre (non corrigé)

- **Un champ ne relie qu'une fiche** (`deciderRapprochement` refuse un second « Acceptée » sur le même champ). Beaucoup de champs du graphe en citent plusieurs : 22 champs-listes dans le seul second passage de N4c, d'après le brief. Plusieurs fiches par côté demanderaient une table de liens énoncé ↔ fiche : c'est un changement de modèle, à décider par Ted.
- **Propositions restées en attente sur un champ déjà accepté.** Elles ne sont jamais comparées à la règle, puisque le champ n'est plus examiné, et elles ne peuvent plus être acceptées. Elles restent « Candidate » jusqu'à ce que Ted les rejette dans la file. Le filtre par statut de la page les montre.
- **Le générateur du lot L2 compare toujours le champ entier ou une parenthèse au nom d'une fiche.** La règle des mots chimiques du lot N4e ne s'applique qu'à « nom contenu ». Un champ qui serait exactement « X acetate » ne trouve pas « X » par le L2 : il faut l'égalité.
- **Les lettres grecques au-delà de δ** (ε, ζ…) ne sont pas traduites : le brief n'en cite que quatre.
- **`CLAUDE.md`, tableau des lots** : les lignes N4c et N4d disaient encore « pull request en brouillon ». Elles disent maintenant « fusionné » dans ce commit : N4c par #34 (`4d48183`), N4d par #36 (`39e6002`), qui remplace #35, fusionnée par erreur dans la branche de N4c.

### Requêtes à rejouer sur une copie de la vraie base

Lecture seule. Les mêmes chiffres se lisent dans les deux `--liste` ; ces requêtes servent à les recouper.

**1. Les QID de plante portés par plusieurs fiches**, par classe : c'est la cause du défaut 1. Avant la correction, chaque ligne qui compte une espèce et des variétés pouvait viser une variété.

```sql
SELECT p.wikidata_qid,
       COUNT(*) AS fiches,
       SUM(p.nature = 'espèce') AS especes,
       SUM(p.nature = 'variété') AS varietes,
       SUM(p.nature = 'matière') AS matieres,
       SUM(p.nature IS NULL) AS sans_nature,
       SUM(m.plant_id IS NOT NULL) AS masquees
  FROM plants p
  LEFT JOIN plantes_masquees m ON m.plant_id = p.id
 WHERE p.wikidata_qid IS NOT NULL AND TRIM(p.wikidata_qid) <> ''
 GROUP BY p.wikidata_qid
HAVING COUNT(*) > 1
 ORDER BY fiches DESC, p.wikidata_qid;
```

**2. Les propositions en attente des méthodes du lot L2 qui visent une plante**, par classe de la fiche visée. Celles qui visent une matière, une variété, une fiche masquée ou absente sont celles que la section « en attente que la règle ne ferait plus » doit lister (attendu : 1, une matière).

```sql
SELECT r.methode,
       CASE
         WHEN p.id IS NULL THEN 'absente'
         WHEN m.plant_id IS NOT NULL THEN 'masquée'
         WHEN p.nature IS NOT NULL THEN CAST(p.nature AS CHAR)
         WHEN pr.plant_id IS NOT NULL THEN CONCAT('rattachée : ', pr.type)
         ELSE 'libre'
       END AS classe,
       COUNT(*) AS propositions
  FROM rapprochements_proposes r
  LEFT JOIN plants p ON p.id = r.cible_id
  LEFT JOIN plantes_masquees m ON m.plant_id = r.cible_id
  LEFT JOIN plante_rattachements pr ON pr.plant_id = r.cible_id
 WHERE r.objet_table = 'enonces'
   AND r.cible_type = 'Taxon'
   AND r.statut = 'Candidate'
   AND r.methode <> 'nom contenu'
 GROUP BY r.methode, classe
 ORDER BY r.methode, classe;
```

**3. Les identifiants de molécule portés par plusieurs fiches.** Chacune de ces fiches est maintenant proposée côte à côte quand un champ donne l'identifiant (choix 1).

```sql
SELECT 'CID' AS cle, CAST(pubchem_cid AS CHAR) AS valeur, COUNT(*) AS fiches,
       GROUP_CONCAT(id ORDER BY id) AS molecules
  FROM molecules
 WHERE pubchem_cid IS NOT NULL
 GROUP BY pubchem_cid
HAVING COUNT(*) > 1
UNION ALL
SELECT 'QID', CAST(wikidata_qid AS CHAR), COUNT(*), GROUP_CONCAT(id ORDER BY id)
  FROM molecules
 WHERE wikidata_qid IS NOT NULL AND TRIM(wikidata_qid) <> ''
 GROUP BY wikidata_qid
HAVING COUNT(*) > 1
 ORDER BY fiches DESC, cle, valeur;
```

**4. Après les deux `--appliquer`** : les propositions écrites, par méthode et statut. La date est celle du jour où Ted applique.

```sql
SELECT methode, statut, COUNT(*) AS propositions
  FROM rapprochements_proposes
 WHERE objet_table = 'enonces'
   AND cree_le >= '2026-12-22'
 GROUP BY methode, statut
 ORDER BY methode, statut;
```

Attendu le jour même : 5 « Candidate » réparties entre « identifiant PubChem » (3), « identifiant Wikidata » (1) et « nom » (1), et 6 « Candidate » pour « nom contenu ».

**La justesse par méthode** se mesure par la requête de la section N4c, « Mesurer la justesse après les décisions de Ted ». Le `--liste` de `n4c-propositions.mjs`, relancé, la donne aussi.

### Marche à suivre de Ted pour N4e (Shell de Render, une commande à la fois)

**Ne pas lancer « Enrichir » dans `/admin`.**

1. **Fusionner la pull request.** Attendre le déploiement, puis rouvrir le Shell.
2. **Lire la liste du générateur du lot L2**, la coller à Cowork :
   ```bash
   cd /app && node deploy/nettoyage/n4e-rapprochements.mjs
   ```
3. **L'appliquer :**
   ```bash
   cd /app && node deploy/nettoyage/n4e-rapprochements.mjs --appliquer
   ```
   Relancé, le script doit répondre « 0 propositions à écrire ».
4. **Lire la liste de « nom contenu »**, la coller à Cowork :
   ```bash
   cd /app && node deploy/nettoyage/n4c-propositions.mjs
   ```
5. **L'appliquer :**
   ```bash
   cd /app && node deploy/nettoyage/n4c-propositions.mjs --appliquer
   ```
   Relancé, le script doit répondre « 0 propositions à écrire ».
6. **Décider dans `/admin/sources/rapprochements`.** Les deux sections « en attente que la règle actuelle ne ferait plus » disent quoi rejeter, ligne par ligne, avec la raison. Rien n'y est rejeté d'office.

Le bouton « Proposer les rapprochements » de la page fait la même chose que l'étape 3, sans la liste : préférer le script, pour lire avant d'écrire.
