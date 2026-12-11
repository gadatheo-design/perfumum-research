# Rapport — Lot L2 : sources de Ted (import du lot de départ)

Lot L, étape L2, branche `claude/great-davinci-1c085f`, partie de `main` au commit `3ef8d26`. Pull request en brouillon « Lot L2 — sources de Ted (import du lot de départ) ». Rien n'est fusionné.

`main` a été relu avant chaque étape : il n'a pas bougé pendant la session (le lot L1, pull request #11, n'y est pas encore). Voir « Ce qui reste ouvert » pour les deux points de rencontre avec L1.

## En bref

- **Treize tables nouvelles**, par une migration explicite (`deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql`), avec son retour arrière (`…-retour.sql`) et le schéma Drizzle (`drizzle/schema-modules/sources-ted.ts`). Aucune table existante n'est modifiée.
- **Un import en deux temps** sur `/admin/sources/import` : l'aperçu lit le paquet et la base et n'écrit rien ; « Appliquer » écrit, dans une transaction, et tient un journal. Réimporter le même paquet ne crée aucun doublon ; une valeur remplacée est d'abord archivée (`archive_valeurs`).
- **Trois pages de relecture** : les documents de travail, les énoncés, la fiche d'une Entrée.
- **Des rapprochements proposés**, jamais appliqués seuls, sur `/admin/sources/rapprochements`.
- **Un script des axes** (`deploy/axes-ted.mjs`) : AX11, le second AX1 en AX12, les thèmes sous leur axe. Écrit et testé ; **à n'appliquer qu'après la validation de Ted**.
- Tout est en `adminProcedure`. Rien de nouveau n'est public. Aucun appel à `invokeLLM`.
- Le paquet réel n'est jamais entré dans le dépôt. Les tests n'utilisent que des paquets synthétiques (`server/test-support/sources/paquet-synthetique.ts`), et un test y veille.

## Ce qui est fait, commit par commit

Chaque « Test : » est poussé avant son correctif (règle 9) et échouait avant lui.

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `c307114c` Inventaire des axes, thèmes, lieux et termes (étape 0) | `docs/bibliographie/inventaire-L2-axes-themes-lieux-termes.md` : tables existantes pour les axes, thèmes, lieux et termes ; constats (aucune colonne ne range un thème sous un axe ; double AX1 ; AX11 absent ; schéma Drizzle de `research_axes` qui ne décrit pas la base) ; requêtes à rejouer. L'inventaire de L1 (`docs/bibliographie/inventaire.md`) n'étant pas dans `main`, celui-ci ne couvre que ce qu'il ne couvre pas. | Lecture du schéma du 14.11 et du code | — |
| `da366dc3` Test : la migration (étape 1) | `server/sources-migration.test.ts` : seulement des `CREATE TABLE IF NOT EXISTS`, aucune table déjà dans le schéma réel, clés étrangères internes seulement, retour qui supprime exactement ces tables dans l'ordre, colonnes Drizzle = colonnes SQL. `server/sources-migration-base.test.ts` : sur une base jetable chargée du schéma réel, la migration crée 13 tables, se rejoue, et le retour n'enlève qu'elles. | `pnpm test`, `pnpm test:sources` | échouaient avant `7e9e82bb` ; passent après |
| `7e9e82bb` Migration : les tables (étape 1) | Les 13 tables (liste plus bas). `deploy/test-db/load.mjs` joue désormais `deploy/schema/migrations/*.sql` (sauf `-retour`) après le schéma de base. | Base de test MySQL 8 ; **TiDB 8.5** (conteneur `pingcap/tidb:v8.5.0`) : migration jouée deux fois, puis retour | MySQL : 7 + 2 tests verts. TiDB : 13 tables créées, rejouée sans erreur, retour : 0 table restante |
| `8f5cb3ce` Test : le script des axes | `server/axes-ted.test.ts` (10 tests sans base) et `server/axes-ted-base.test.ts` (4 tests) : `--liste` n'écrit rien ; AX11 créé une fois ; le second AX1 renommé AX12, ligne archivée ; thèmes rangés d'après le fichier, valeur remplacée archivée ; refus (AX11 sous un autre nom, AX12 déjà pris, deux AX1 sans « Variétés fantômes », thème ou axe inconnu, thème deux fois). | `pnpm test`, `pnpm test:sources` | échouaient avant `8d455cd0` ; passent après |
| `8d455cd0` Script des axes | `deploy/axes-ted.mjs` (`--liste` par défaut, `--appliquer`, `--modele`, `--correspondance=`) et `deploy/axes/correspondance-themes-axes.tsv` (en-tête seulement : les 27 thèmes ne sont pas dans le dépôt ; `--modele` imprime un modèle prérempli depuis la base). | CLI sur la base de test | `--liste` : « + axe AX11 », 3 thèmes synthétiques sans axe, rien d'écrit |
| `cc55a20e` Test de la migration : base jetable à part | Le retour arrière s'essayait dans la base de test partagée et gênait les autres suites qui tournent en parallèle. Il s'essaie maintenant dans `perfumum_l2_retour_test`, supprimée après. | `pnpm test:sources` | vert |
| `7c8bc38f` Test : lire le paquet et l'importer (étape 2) | `server/sources-paquet.test.ts` (15 tests : format, clés en double, DOI et titres normalisés, dates, coordonnées, valeurs absentes) ; `server/sources-import-base.test.ts` (6 tests : réservé à l'administration ; **l'aperçu n'écrit rien** — comptes de 14 tables, dont `bibliography_entries` et `bibliography_entity_links`, identiques avant et après ; empreinte différente refusée ; application ; **second import sans doublon** ; **valeur remplacée archivée**). | `pnpm test`, `pnpm test:sources` | échouaient avant `f6dfc6af` ; passent après |
| `f6dfc6af` Import : aperçu, puis application avec journal | `server/sources/paquet.ts` (lecture tolérante du paquet), `server/sources/import.ts` (plan, aperçu, application), `server/routers/sources-ted.ts` (`apercu`, `appliquer`, `imports`, `journal`). Les 13 tables ajoutées à `TABLES_RESERVEES` (`server/test-support/champs-sensibles.ts`). | id. | vert |
| `e8da44cd` Test : `/admin/sources/import` au plan | Une ligne au plan (482). | `server/plan-du-site.test.ts` | échouait avant `1607a891` |
| `1607a891` La page `/admin/sources/import` | Téléverser, lire l'aperçu (comptes, Entrées déjà présentes et nouvelles, documents et énoncés nouveaux ou remplacés, conflits), « Appliquer », journal, imports précédents. Carte au tableau de bord ; fil d'Ariane refait. | `pnpm test`, `pnpm check`, vérification de types de la page | vert |
| `5b3bf31e` Test : relire et valider (étape 3) | `server/sources-relire-base.test.ts` (7 tests) : filtres des documents et des énoncés ; lecture du texte ; marquer « exclu » et remplir l'origine archive la valeur d'avant, et le document reste non public ; changer le statut d'un énoncé demande une date et une justification et archive l'ancien ; fiche d'une Entrée ; **un réimport ne défait pas ce que Ted a réglé sur le site**. | `pnpm test:sources` | échouait avant `6017b9fc` |
| `6017b9fc` Relire et valider | `server/sources/relecture.ts`, routeurs `documents`, `enonces`, `entrees`. **Correctif de l'import** : un énoncé dont le statut a été changé sur le site garde ce statut, sa date et sa justification au réimport ; l'écart est signalé parmi les conflits. | `pnpm test:sources` (19 tests), `pnpm check` | vert |
| `a7c58855` Test : les pages de relecture au plan | Trois lignes (485). | test du plan | échouait avant `8b40aa7e` |
| `8b40aa7e` Pages de relecture | `/admin/sources/documents`, `/admin/sources/enonces`, `/admin/sources/entrees/:id`. Chaque page dit d'où vient la donnée (règle 8). | `pnpm test` (146 fichiers, 1 928 tests), vérification de types des pages | vert |
| `24b88aa6` Test : rapprochements (étape 4) | `server/sources-rapprochements.test.ts` (4 tests sans base) et `server/sources-rapprochements-base.test.ts` (6 tests) : identifiants d'abord, puis noms et synonymes ; ancien type vers un thème ; tout « Candidate », confiance vide ; rien d'appliqué seul ; pas de doublon ; accepter applique après archivage ; rejeter ne touche pas l'énoncé ; un second rapprochement accepté pour le même champ est refusé ; le résumé dit que la recherche des DOI attend L1. | `pnpm test`, `pnpm test:sources` | échouaient avant `c5d22673` |
| `c5d22673` Rapprochements proposés | `server/sources/rapprochements.ts`, routeur `rapprochements` (`proposer`, `resume`, `liste`, `decider`). | `pnpm test:sources` (25 tests), `pnpm check` | vert |
| `492f0505` Test : `/admin/sources/rapprochements` au plan | Une ligne (486). | test du plan | échouait avant `55e9e166` |
| `55e9e166` La page des rapprochements | Chercher, accepter ou rejeter ; anciens types ; avertissement DOI. La fiche d'un énoncé montre le sujet et l'objet rapprochés. | tests du plan, du fil d'Ariane, de l'administration, des listes déroulantes ; types des pages | vert |
| `87d4cf49` Test : aucune donnée réelle dans le dépôt | `server/sources-donnees-reelles.test.ts` : aucun fichier de données suivi ne porte le format du paquet ni une clé du corpus ; dans le code, une clé du corpus n'est qu'une clé de test ; le paquet synthétique n'a que des valeurs inventées ; `.gitignore` écarte un paquet téléchargé. | `pnpm test` | échouait (`.gitignore`) avant `e6394efd` |
| `e6394efd` `.gitignore` | `*lot-notion*.json`, `paquets-ted/`. | id. | vert |

## Les tables

Toutes en `utf8mb4_bin`, créées par `CREATE TABLE IF NOT EXISTS`. Les clés étrangères ne relient que des tables nouvelles entre elles ; un lien vers `bibliography_entries` est une colonne indexée, sans clé étrangère (comme le reste du schéma).

| Table | Rôle | Clé de réimport |
|---|---|---|
| `sources_imports` | Un import : empreinte du paquet, format, origine, statut (`en_cours`, `applique`, `echec`), comptes, auteur, dates | — |
| `sources_import_journal` | Le journal d'un import, ligne par ligne (`cree`, `remplace`, `relie`, `inchange`, `conflit`, `echec`) | — |
| `archive_valeurs` | Toute ligne avant qu'une valeur en soit remplacée : table, identifiant, valeurs (JSON), raison, origine | — |
| `documents_travail` | Les documents : notion_id, titre, type, nature, rubrique, texte Markdown, indices d'origine, **origine** (vide à l'import : `ted`, `ia` avec `origine_ia`, `mixte`, `inconnue`), **statut** (`a_classer`, `integre`, `exclu`), **public** (0 par défaut, et aucune procédure ne le change) | `notion_id` |
| `document_entree_liens` | Document ↔ fiche de la bibliographie | la paire |
| `entrees_notion` | Ce que le paquet dit d'une Entrée, à côté de la fiche (qui n'est jamais réécrite) : clé du paquet, méthode « Notion (Ted) », fiche créée ou reliée (et par quoi : identifiant du site, DOI, titre), valeurs du paquet | `bibliography_entry_id` |
| `enonces` | Tous les champs du modèle de Ted ; clé ; méthode (`notion`, `lotus`, `texte`, `ia`, `saisie`) ; type et identifiant du sujet et de l'objet une fois rapprochés ; extrait exact ; dates ; `statut_modifie_le` quand le statut a été changé sur le site | `cle` |
| `enonce_document_liens`, `enonce_entree_liens` | Énoncé ↔ document, énoncé ↔ fiche | la paire |
| `termes` | Les termes du paquet | titre normalisé |
| `lieux_periodes` | Les lieux-périodes, avec latitude, longitude, début et fin (texte, et année quand elle se lit) | nom normalisé |
| `theme_axe` | Un thème (`thematic_axes`) sous un axe (`research_axes`) — écrit seulement par le script des axes | `thematic_axis_id` |
| `rapprochements_proposes` | Les propositions : énoncé, champ, cible (type, identifiant, libellé), méthode, indice, statut (`Candidate`, `Acceptée`, `Rejetée`), confiance, justification, décision | `(objet_table, objet_id, champ, cible_cle)` |

## L'import, règle par règle

- **Entrées.** Une Entrée du paquet est rapprochée d'une fiche par `id_sur_le_site`, puis par DOI (normalisé : sans `https://doi.org/`, en minuscules), puis par titre normalisé (accents, casse, ponctuation). Trouvée : elle est **reliée** (`entrees_notion`), la fiche n'est pas touchée. Absente : une fiche est **ajoutée** à `bibliography_entries`, clé `notion-ted-<empreinte>`, avec dans ses notes « Ajoutée par l'import des sources de Ted (Notion), le <date> », et `entrees_notion.methode = 'Notion (Ted)'`, `creee_par_import = 1`. Un DOI porté par plusieurs fiches est relié à la plus ancienne, et l'aperçu le signale.
- **`bibliography_entity_links`** : jamais lu pour écrire, jamais écrit. Le test de l'aperçu compte ses lignes avant et après.
- **Statuts** : ceux du paquet sont gardés tels quels, même hors des quatre valeurs (signalé parmi les conflits). Un énoncé sans statut entre « Candidate ».
- **Réimport** : une valeur qui change est archivée avant d'être remplacée ; un lien n'est jamais retiré. Ce que Ted a réglé sur le site prime : le statut, l'origine d'un document, et le statut, la date et la justification d'un énoncé validé sur le site ne sont pas écrasés.
- **Une seule transaction** : en cas d'erreur, rien n'est écrit et un import « échec » est journalisé.

## Les rapprochements (étape 4)

- **Sujet ou objet → plante ou molécule.** Le type de relation dit quel côté chercher (`Taxon` : `plants` ; `Molécule` : `molecules` ; sans type : les deux). D'abord les identifiants lus dans le sujet, l'objet ou le champ « sur le site » (`Q…` pour Wikidata, `CID …` ou une adresse PubChem) ; s'il y en a, on s'arrête là. Sinon, les noms : égalité après normalisation, avec le nom entier, sans sa parenthèse, et le contenu de la parenthèse ; contre `name`, `latin_name`, genre et espèce, `synonyms` pour une plante, `name`, `name_en`, `pubchem_synonyms` pour une molécule. Pas de rapprochement approché : trop de bruit à relire.
- **Anciens types → thème, terme ou lieu-période.** Un côté « Contexte » (où Notion mêlait thèmes, termes et lieux) ou hors des six types est cherché parmi les 27 thèmes, les termes et les lieux-périodes du paquet, par le nom. La page liste les anciens types et leur nombre d'énoncés.
- Au plus **cinq propositions par champ** (l'indice dit combien ont été laissées).
- Tout entre **« Candidate », confiance vide**. Chercher deux fois ne refait rien. Un champ déjà rapproché n'est plus cherché.
- **Accepter** : la proposition, puis l'énoncé, sont archivés ; l'énoncé reçoit le type et l'identifiant. **Rejeter** : l'énoncé ne change pas (sauf s'il portait ce rapprochement accepté : il revient à « non rapproché », archivé d'abord).
- **Entrées sans DOI** : la recherche par titre, auteur et année devait passer par le client OpenAlex du lot L1, **qui n'est pas dans `main`**. Rien n'est proposé ; la page le dit et compte les Entrées concernées. À brancher quand L1 sera fusionné.

## Vérifications

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 146 fichiers, 1 928 tests verts, 1 ignoré (déjà ignoré dans `main`) avant la poussée de `8b40aa7e` ; 148 fichiers, 1 936 tests verts avant celle de `7d36dfe2` |
| `pnpm test:sources` (base de test MySQL 8 : migration, axes, import, relecture, rapprochements) | 5 fichiers, 25 tests verts |
| `pnpm check` | sans erreur |
| Types des pages nouvelles (`client/src/pages/admin/Sources*.tsx`, `Admin.tsx`), hors du périmètre de `pnpm check` | vérifiés avec une configuration temporaire étendant `tsconfig.check.json` : sans erreur |
| `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour |
| `pnpm fil-ariane` | refait : 408 pages |
| Migration sur TiDB 8.5 (conteneur local) | jouée deux fois, puis retour : OK |
| `pnpm build:standalone` | réussie |
| `pnpm test:standalone` (garde-fou et garde de l'administration : chaque page `/admin`, dont les cinq nouvelles, sans session, avec un compte ordinaire, avec un administrateur) | 2 fichiers, 156 tests verts. Sans session : 136 pages `/admin`, toutes renvoyées à la connexion, aucune donnée reçue ; compte ordinaire : 136 écrans « Accès réservé » ; 265 pages publiques ouvertes sans refus |
| `pnpm test:smoke` (champs sensibles, avec les 13 tables ajoutées aux tables réservées) | 4 fichiers, 31 tests verts |

L'intégration continue joue `pnpm test:sources` après le test de fumée (workflow `api-smoke.yml`, étape « Sources de Ted (lot L2) »).

## Ce qui n'a pas pu être vérifié

- **Le vrai paquet.** Il n'est pas dans le dépôt et ne doit pas y entrer : l'import n'a tourné que sur des paquets synthétiques au même format. Les comptes du brief (201 Entrées, 198 documents, 328 énoncés, 7 termes, 44 lieux-périodes) seront ceux de l'aperçu, que Ted lira avant d'appliquer.
- **TiDB Cloud Starter.** La migration a été jouée sur TiDB 8.5 en local, pas sur le service géré.
- **La taille.** Le paquet réel fait quelques mégaoctets ; le serveur accepte 50 Mo de JSON et la procédure 40 Mo de texte. Un import de 198 documents tient dans une transaction ; non mesuré sur TiDB Cloud.
- **Les rapprochements sur la vraie base** : leur nombre et leur qualité dépendent des noms écrits dans `plants` et `molecules`. À relire sur la copie (requêtes plus bas).

## Ce qui reste ouvert

1. **Validation de Ted, avant le script des axes** : créer AX11 « Art olfactif et installations » ; renommer le second AX1 (« Variétés fantômes ») en AX12 ; et le fichier de correspondance thème → axe (`deploy/axes/correspondance-themes-axes.tsv`, vide dans le dépôt). Le script s'applique après, pas avant.
2. **Les fiches ajoutées sont visibles.** Une Entrée absente devient une fiche de `bibliography_entries`, que la page publique de la bibliographie affiche comme toute fiche. L'aperçu le dit. Si Ted préfère qu'elles restent cachées jusqu'à relecture, c'est un choix à faire avant d'appliquer (une colonne de visibilité toucherait une table existante : hors de ce lot).
3. **Lot L1** : la recherche des DOI attend son client OpenAlex. Et les deux branches ajoutent des lignes au plan du site : à la fusion de la seconde, le compte du test (`server/plan-du-site.test.ts`) devra additionner les deux (486 ici, 482 dans L1, base 481).
4. **Hors périmètre, relevé sans corriger** : le schéma Drizzle de `research_axes` déclare `axis_code` unique et ignore `code`, contrairement à la base ; les couleurs d'axes écrites en dur pour AX1–AX6 (`BibliographiePage.tsx`, `ReseauAxes.tsx`) donneront la couleur par défaut à AX11 et AX12.
5. **Trois pages d'association** signalées dans le paquet : leur « pourquoi » s'affiche dans la liste des documents ; c'est à Ted de les marquer « exclu ».

## Marche à suivre pour Ted

### 1. Appliquer la migration sur TiDB Cloud

1. **Sauvegarde.** Dans TiDB Cloud, ouvrez le cluster, page « Backup », et vérifiez qu'une sauvegarde de moins de 24 heures existe (ou lancez-en une si le bouton est proposé). La migration n'ajoute que des tables, mais c'est la règle avant toute écriture.
2. Ouvrez l'éditeur SQL du cluster (« SQL Editor »), choisissez la base du site (`perfumum`), et vérifiez que les tables n'existent pas déjà :
   ```sql
   SELECT table_name FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name IN ('sources_imports','documents_travail','enonces','rapprochements_proposes');
   ```
   La réponse doit être vide.
3. Ouvrez `deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql` dans le dépôt (sur GitHub, bouton « Raw »), copiez **tout** le fichier, collez-le dans l'éditeur, exécutez.
4. Contrôle — la réponse doit être 13 :
   ```sql
   SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name IN ('sources_imports','sources_import_journal','archive_valeurs','documents_travail',
        'document_entree_liens','entrees_notion','enonces','enonce_document_liens','enonce_entree_liens',
        'termes','lieux_periodes','theme_axe','rapprochements_proposes');
   ```
5. Rejouer le fichier ne fait rien de plus (`IF NOT EXISTS`).
6. **Retour arrière**, seulement si besoin et avant tout import : `deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted-retour.sql`, de la même façon. Après un import, il effacerait les documents, énoncés et journaux importés : exportez-les d'abord. Les fiches ajoutées à la bibliographie, elles, resteraient (on les retrouve par `entry_key LIKE 'notion-ted-%'`).

La migration doit être appliquée **avant** de déployer le code de ce lot : sinon les pages `/admin/sources/*` répondent une erreur de base (le reste du site n'est pas touché).

### 2. Téléverser le paquet

Connecté en administrateur : Administration → « Import des sources de Ted » (`/admin/sources/import`). Choisissez le fichier JSON du paquet. Il est lu dans le navigateur, puis envoyé pour l'aperçu ; il n'est enregistré nulle part tel quel. Ne le déposez jamais dans le dépôt.

### 3. Lire l'aperçu

Il n'écrit rien. Vérifiez :
- les comptes (Entrées, documents, énoncés, termes, lieux-périodes) ;
- les Entrées **déjà présentes** (et par quoi : identifiant du site, DOI ou titre) et les **nouvelles** (elles deviendront des fiches visibles sur la bibliographie) ;
- les **conflits** : DOI porté par plusieurs fiches, statut hors des quatre valeurs, document ou Entrée cités mais absents du paquet.

En cas de doute, n'appliquez pas : corrigez le paquet et relisez l'aperçu.

### 4. Appliquer

« Appliquer » écrit le paquet dont vous avez lu l'aperçu (si le fichier a changé entre-temps, le site refuse). Le journal s'affiche ensuite, et reste consultable dans « Imports précédents ». Un second import du même paquet ne crée rien de plus.

### Ensuite

- **Relire** : `/admin/sources/documents` (classer, dire qui a écrit chaque document, exclure les trois pages d'association) ; `/admin/sources/enonces` (changer un statut, avec date et justification) ; la fiche d'une Entrée s'ouvre depuis l'un ou l'autre.
- **Rapprochements** : `/admin/sources/rapprochements`, « Chercher des rapprochements », puis accepter ou rejeter une à une.
- **Axes**, après votre validation : depuis le Shell du service Render,
  ```bash
  node deploy/axes-ted.mjs --modele > /tmp/correspondance.tsv
  ```
  imprime un modèle des 27 thèmes, à remplir (colonne `axe_code`) et à verser au dépôt dans `deploy/axes/correspondance-themes-axes.tsv` par une pull request (les thèmes et les axes sont des données publiques du site). Puis :
  ```bash
  node deploy/axes-ted.mjs --liste
  ```
  dit ce qui serait fait, sans rien écrire ; et
  ```bash
  node deploy/axes-ted.mjs --appliquer
  ```
  l'écrit, chaque valeur remplacée archivée dans `archive_valeurs`.

## Requêtes à rejouer sur une copie de la vraie base

Toutes en lecture. Les cinq de l'inventaire (`docs/bibliographie/inventaire-L2-axes-themes-lieux-termes.md`, axes et thèmes) d'abord, puis, après la migration et un import du paquet sur la copie :

```sql
-- 1. Ce que l'import a ajouté à la bibliographie (doit être le nombre d'Entrées « nouvelles » de l'aperçu)
SELECT COUNT(*) FROM bibliography_entries WHERE entry_key LIKE 'notion-ted-%';
SELECT COUNT(*) FROM bibliography_entries;                       -- 1 501 + le nombre précédent

-- 2. Les liens posés en masse n'ont pas bougé
SELECT COUNT(*) FROM bibliography_entity_links;                  -- 11 151

-- 3. Entrées reliées, par méthode de rapprochement
SELECT creee_par_import, rapprochee_par, COUNT(*) FROM entrees_notion GROUP BY 1, 2;

-- 4. Un DOI porté par plusieurs fiches
SELECT LOWER(doi) d, COUNT(*) n, GROUP_CONCAT(id) FROM bibliography_entries
 WHERE doi IS NOT NULL AND doi <> '' GROUP BY d HAVING n > 1;

-- 5. Documents et énoncés, par statut
SELECT statut, COUNT(*) FROM documents_travail GROUP BY statut;
SELECT statut, COUNT(*) FROM enonces GROUP BY statut;

-- 6. Aucun document public
SELECT COUNT(*) FROM documents_travail WHERE public <> 0;        -- 0

-- 7. Les types de relation, pour juger des « anciens types »
SELECT type_relation, COUNT(*) FROM enonces GROUP BY type_relation ORDER BY 2 DESC;

-- 8. Après « Chercher des rapprochements » : par méthode et par type de cible
SELECT methode, cible_type, COUNT(*) FROM rapprochements_proposes GROUP BY 1, 2;

-- 9. Le journal du dernier import
SELECT action, objet, COUNT(*) FROM sources_import_journal
 WHERE import_id = (SELECT MAX(id) FROM sources_imports) GROUP BY 1, 2;
```
