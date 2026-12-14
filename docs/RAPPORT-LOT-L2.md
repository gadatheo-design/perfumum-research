# Rapport — Lot L2 : sources de Ted (import du lot de départ)

Lot L, étape L2, branche `claude/great-davinci-1c085f`, partie de `main` au commit `3ef8d26`. Pull request #13, « Lot L2 — sources de Ted (import du lot de départ) ». Rien n'est fusionné.

Deux temps :
- **étapes 0 à 4** (brief du 11.12) : tables, import, relecture, rapprochements, script des axes ;
- **suite du 11.12** (relecture de Cowork, décision de Ted) : `main` fusionné (lots L, pull request #11, et correctif d'injection SQL, pull request #12), puis **une fiche créée par l'import reste masquée jusqu'à ce que Ted la publie**. Voir « Suite du 11.12 » plus bas. La pull request #13 est fusionnée dans `main` le 12.12 ;
- **suite 2 du 12.12** (nouvelle pull request, « Lot L2 — DOI par le titre ») : retrouver le DOI des fiches qui n'en ont pas, par leur titre, et la parenthèse « (Auteur, année) » dans la règle de concordance. Voir « Suite 2 » plus bas.

## En bref

- **Treize tables nouvelles**, par une migration explicite (`deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql`), avec son retour arrière (`…-retour.sql`) et le schéma Drizzle (`drizzle/schema-modules/sources-ted.ts`). Aucune table existante n'est modifiée.
- **Un import en deux temps** sur `/admin/sources/import` : l'aperçu lit le paquet et la base et n'écrit rien ; « Appliquer » écrit, dans une transaction, et tient un journal. Réimporter le même paquet ne crée aucun doublon ; une valeur remplacée est d'abord archivée (`archive_valeurs`).
- **Trois pages de relecture** : les documents de travail, les énoncés, la fiche d'une Entrée.
- **Des rapprochements proposés**, jamais appliqués seuls, sur `/admin/sources/rapprochements`.
- **Les fiches créées par l'import restent masquées** : aucune procédure publique ne les rend ni ne les compte tant que Ted ne les a pas publiées (`entrees_notion.publique`). Il les publie une à une, ou d'un coup celles dont le DOI est vérifié dans OpenAlex, sur `/admin/sources/fiches`.
- **Un script des axes** (`deploy/axes-ted.mjs`) : AX11, le second AX1 en AX12, les thèmes sous leur axe. Écrit et testé ; **à n'appliquer qu'après la validation de Ted**.
- Tout est en `adminProcedure`. Rien de nouveau n'est public. Aucun appel à `invokeLLM`. La migration ne fait que créer des tables.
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

## Suite du 11.12 : mise à jour sur main, fiches masquées jusqu'à relecture

### Ce qui change

- **`main` fusionné** dans la branche (lot L : client OpenAlex, pilote ; correctif d'injection SQL du routeur bibliographie). Conflits résolus en gardant les deux côtés (`App.tsx`, `Admin.tsx`, `server/routers.ts`, `CLAUDE.md`, plan du site et son test, fil d'Ariane refait par `pnpm fil-ariane`).
- **Migration** (le même fichier, modifié en place : elle n'est appliquée nulle part) : trois colonnes de plus à `entrees_notion` — `publique tinyint(1) NOT NULL DEFAULT 0`, `publiee_le timestamp NULL`, `publiee_par int NULL` — et un index `(creee_par_import, publique)`. Schéma Drizzle et test de comparaison mis à jour. Toujours aucune table existante modifiée.
- **Règle.** Une fiche de `bibliography_entries` créée par l'import (`entrees_notion.creee_par_import = 1`) n'apparaît dans aucune réponse publique tant que `publique = 0`. L'import crée ses lignes avec `publique = 0` (valeur par défaut) ; un réimport ne touche pas à `publique` (la colonne n'est pas dans ce que l'import écrit). Une fiche existante, seulement reliée (`creee_par_import = 0`), n'est jamais masquée ni touchée.
- **`server/db/fichesMasquees.ts`** : la liste des fiches masquées est relue à chaque appel (quelques centaines d'identifiants au plus ; une publication se voit aussitôt). **Sans la table `entrees_notion`** (migration pas encore appliquée), la liste est vide et les lectures répondent comme avant ; toute autre erreur remonte (mieux vaut une page en erreur qu'une fiche masquée affichée). Les identifiants partent toujours en paramètres liés.
- **Administration.**
  - Fiche d'une Entrée (`/admin/sources/entrees/:id`) : mention « masquée » ou « publiée », boutons « Publier la fiche » et « Masquer la fiche », date et compte du dernier changement. La ligne d'`entrees_notion` est archivée (`archive_valeurs`) avant tout changement ; `publiee_le` et `publiee_par` disent qui a changé la publication en dernier, et quand.
  - Page nouvelle **`/admin/sources/fiches`** (une ligne au plan, 488) : les fiches créées par l'import, filtrées par visibilité (masquées, publiées) et par DOI (vérifié : OpenAlex l'a reconnu quand le paquet a été préparé, `titre_openalex` rempli ; ou non), avec recherche et les deux boutons. Carte au tableau de bord, lien depuis l'import.
  - **« Publier les fiches dont le DOI est vérifié »**, en deux temps, en tête de cette page. L'aperçu lit le DOI de chaque fiche masquée par le client OpenAlex (`server/_core/openalex.ts`, `getWorksByDoi`, lots de 100, accès réservé, au plus 30 appels) et le classe avec la fonction du pilote (`controlerUnDoi`) : **concordant**, **DOI d'un autre article**, **introuvable** ; il n'écrit rien. « Appliquer » **relit** les DOI (le client les a en cache) et ne publie que les concordantes : une liste venue de la page ne suffit jamais à publier. Chaque publication archive la ligne d'abord.
- **Test des champs sensibles.** `entrees_notion` reste une table réservée. La seule requête qu'en font les procédures publiques (les identifiants des fiches masquées, jamais rendus) est reconnue à son texte exact (`REQUETES_PERMISES`, `server/test-support/champs-sensibles.ts`) ; toute autre lecture de la table reste signalée.
- **Test d'injection SQL** (pull request #12) : il simule `./db` ; la lecture des fiches masquées, qui ouvrait une vraie connexion, y est simulée aussi (vide par défaut), et un cas de plus vérifie que les identifiants masqués partent en paramètres liés.

### Les procédures publiques filtrées

Trouvées par `pnpm inventaire:procedures`, `docs/bibliographie/inventaire-tables.tsv` et la lecture de chaque requête sur `bibliography_entries` ; vérifiées par `server/fiches-masquees.test.ts` (plus bas).

| Procédure | Ce qui est écarté |
|---|---|
| `bibliography.list` (liste, recherche, filtres, total) | les fiches masquées, et leur compte |
| `bibliography.getById`, `bibliography.getByKey` | `null` pour une fiche masquée |
| `bibliography.getStats` (total, par type, par domaine, par état de lecture, par année, années extrêmes) | les fiches masquées ne sont pas comptées |
| `bibliography.exportBibTeX`, `bibliography.exportChicago` | via la liste et le détail |
| `bibliography.getByMolecule`, `getByPlant`, `getByTerroir`, `getByResearchAxis` | `AND be.id NOT IN (…)`, en paramètres liés |
| `researchAxes.getBibliography` | les fiches masquées liées à l'axe |
| `referenceCitations.getCitationsOf`, `getCitedBy` | rien si la fiche demandée est masquée ; les fiches masquées de la réponse |
| `timeline.list`, `getByPhase`, `getByYear`, `getTimelineData`, `getEntityTimeline` | la frise |
| `timeline.stats`, `timeline.getTimelineStats` | les comptes et les décennies de la frise |
| `storylines.getBySlug`, `storylines.getElementsWithImages` | un élément de récit « reference » qui désigne une fiche masquée |
| `crossref.getCitationNetwork` | réseau vide si la fiche source est masquée ; une citation vers ou depuis une fiche masquée |

Vérifiées et laissées telles quelles :
- **SPARQL** : `sparql.internalQuery` (seule requête sur `bibliography_entries`) est réservée à l'administration, qui voit toutes les fiches. **RDF, plan du site (sitemap)** : aucun point d'accès du serveur ne lit `bibliography_entries` (cherché : `sitemap`, `rdf`, `turtle`, `ld+json`).
- **Exports et graphes** : `bibliographyExport.exportLinksAsCSV` et `getEnrichmentStats` lisent `bibliography_sources` et `bibliography_entity_links`, que l'import n'écrit pas ; `referenceCitations.getGraph` et `getStats`, `crossref.getCitationStats` sont réservés.
- `v3Migration.listV3References` (publique) ne rend, d'une fiche, que son identifiant (`migrated_to_id`), et seulement pour une référence v3 dont la clé ou le DOI est celui de la fiche : l'import relie une Entrée dont le DOI existe déjà, il ne la crée pas. Laissé tel quel, relevé ici.

### Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `1aeb0f18` Fusion de `main` | Lots L (#11) et correctif d'injection SQL (#12). Plan : 487 lignes (481 + 1 du lot L + 5 du lot L2). | `pnpm test`, `pnpm check`, `pnpm test:db:load`, `pnpm test:sources`, `pnpm rubriques --verifier`, `pnpm redirections --verifier` | 157 fichiers, 2 050 tests verts (1 ignoré) ; types sans erreur ; 25 tests des sources verts ; 7 rubriques, 205 redirections à jour |
| `086b4e8c` Test : la publication dans `entrees_notion` | `server/sources-migration.test.ts` : les trois colonnes, en SQL et en Drizzle. | `pnpm test` | échouait avant `9a234d27` |
| `9a234d27` Migration : `publique`, `publiee_le`, `publiee_par` | Le fichier de migration et le schéma Drizzle. | test de la migration ; base rechargée (`SHOW COLUMNS`) ; `pnpm test:sources` | 8 tests verts ; colonnes présentes ; 25 tests verts |
| `f757d6e6` Test : une fiche créée par l'import reste masquée | `server/fiches-masquees.test.ts` (dans `pnpm test:smoke`). Une fiche au titre et au DOI uniques, reliée à tout ce que la base de test numérote 1 (molécule, plante, terroir, région, civilisation, axe, citations, récit). **Contrôle** : avant d'être masquée, le harnais du test de fumée la trouve. **Masquée** : aucune procédure publique de lecture ne la rend (chaque procédure du harnais, plus les appels qui la visent : détail, clé, exports, recherche, année, citations, récit) ; `getStats` et le total de la liste baissent de 1 ; la fiche seulement reliée reste visible. **Administration** : elle la voit, « masquée ». **Publiée** : elle revient dans la liste et son détail, ligne archivée ; masquée de nouveau, elle disparaît ; une fiche seulement reliée ne se publie pas. Réservé à l'administration. **Sans `entrees_notion`** (table renommée le temps du test) : la liste, le détail, les statistiques et la frise répondent. | base de test | contrôle et « sans la table » verts ; les autres échouaient |
| `2d1d9471` Test : réseau de citations et images des récits | Le même test couvre `crossref.getCitationNetwork` et `storylines.getElementsWithImages`, que l'argument minimal du harnais n'atteint pas. | id. | id. |
| `038fd902` Le filtre public | `server/db/fichesMasquees.ts` et les procédures du tableau ci-dessus. | `server/fiches-masquees.test.ts`, `pnpm check` | contrôle, masquage et « sans la table » verts ; types sans erreur |
| `3189f364` Test : publier les fiches dont le DOI est vérifié | `server/sources-publication-base.test.ts` (dans `pnpm test:sources`). Trois fiches masquées dont les DOI sont ceux de la réponse enregistrée `server/test-support/openalex/lot-doi.json` (aucune demande sur le réseau) : **l'aperçu** fait un appel, classe concordant / DOI d'un autre article / introuvable, et **n'écrit rien** (lignes et nombre d'archives identiques) ; **« Appliquer »** ne publie que la concordante, ligne archivée, date et auteur notés, et un second « Appliquer » ne fait rien ; la liste se filtre (masquées, publiées, DOI vérifié ou non) ; réservé à l'administration (401, 403) ; **l'import crée ses fiches masquées et un réimport ne change pas une fiche publiée**. | `pnpm test:sources` | échouait avant `29c2b69c` |
| `29c2b69c` Publier, masquer, lister | `server/sources/publication.ts` ; procédures `sourcesTed.entrees.publier`, `listeImportees`, `apercuPublicationParDoi`, `appliquerPublicationParDoi` (toutes `adminProcedure`) ; la fiche d'une Entrée dit `publique` et `masquee`. | `server/sources-publication-base.test.ts`, `server/fiches-masquees.test.ts` | 5 + 6 tests verts |
| `5f8fab71` Test : `/admin/sources/fiches` au plan | Une ligne (488). | test du plan | échouait avant `deea9140` |
| `deea9140` La page `/admin/sources/fiches` et les boutons de la fiche | Voir « Ce qui change ». Fil d'Ariane refait (410 pages). | tests du plan, du fil d'Ariane, de l'administration, des liens internes, des listes déroulantes, de l'accès réservé, des onglets ; `pnpm check` | 75 tests verts ; types sans erreur |
| `4b634dd7` Test d'injection SQL | Lecture des fiches masquées simulée ; un cas de plus (identifiants masqués en paramètres liés). | `pnpm test` | 157 fichiers, 2 055 tests verts (1 ignoré) |
| `695ab0ad` Champs sensibles | `REQUETES_PERMISES` : la requête des fiches masquées, à son texte exact. | `pnpm test:smoke` | 5 fichiers, 37 tests verts |
| `5bc01e06` Inventaire des procédures | `pnpm inventaire:procedures` : douze lectures `sourcesTed`, toutes réservées (l'inventaire n'avait pas été rejoué aux étapes 2 à 4). | — | — |

## Suite 2 (12.12) : retrouver le DOI des fiches qui n'en ont pas, par leur titre

Après la fusion de la pull request #13 et l'import sur TiDB (186 fiches créées, 59 publiées par « Publier les fiches dont le DOI est vérifié »), il reste des fiches masquées : environ 110 sans DOI (titre tiré de Notion), E0002 (le titre de Notion porte « (Kaiser, 2004) » en plus) et E0055 (DOI inconnu d'OpenAlex). Branche `claude/great-davinci-1c085f`, repartie de `main` au commit `62ea70a5`, pull request en brouillon « Lot L2 — DOI par le titre ». **Aucune migration** : `rapprochements_proposes`, `entrees_notion` et `archive_valeurs` suffisent.

### Ce qui change

- **La règle de concordance** (`titresConcordants`, `server/bibliographie/pilote.ts`) retire d'abord, des deux titres, une parenthèse finale du type « (Auteur, année) » : un nom, puis une année de quatre chiffres, éventuellement suivie d'une lettre (« (Kaiser, 2004) », « (Dupont et al., 1998a) », « (Dupont & Martin 1998) »). Une parenthèse d'une autre forme (« (Rosa damascena) », « (2004) ») ou qui n'est pas à la fin reste. Le pilote, la publication par DOI et la recherche par le titre suivent la même règle. **E0002** devrait donc passer « concordant » au prochain aperçu de « Publier les fiches dont le DOI est vérifié ».
- **Chercher le DOI par le titre** (`server/sources/doiParTitre.ts`). Pour chaque fiche créée par l'import, masquée, sans DOI, et pas encore cherchée :
  - le titre nettoyé : parenthèse finale « (Auteur, année) », mentions entre crochets « [titre provisoire…] », « [à vérifier] », « [sic] » retirées, autres crochets ôtés (leur contenu reste) ; ponctuation retirée et texte en minuscules (en capitales, AND, OR et NOT sont des opérateurs d'OpenAlex) ;
  - une recherche OpenAlex par le client (`searchWorks`, accès réservé), filtrée par l'année ± 1 si la fiche en a une, 5 résultats au plus ; un résultat sans DOI est écarté ;
  - chaque résultat est classé : **« probable »** si le titre concorde (`titresConcordants`, sur le titre nettoyé) et si l'année est à ± 1 ; **« à relire »** sinon (une fiche sans année n'a donc que des « à relire »). Si la fiche a des auteurs, le nom du premier (« Kaiser, R. » → Kaiser ; « R. Kaiser » → Kaiser) est cherché parmi les auteurs d'OpenAlex : l'indice dit « retrouvé » ou « absent », et range les candidats d'une même classe ;
  - **rien n'est écrit sur la fiche** : chaque résultat devient une ligne de `rapprochements_proposes` — `objet_table` « bibliography_entries », champ « doi », `cible_type` « DOI », cible = le DOI, libellé = « titre · année · premiers auteurs » (trois, puis « et al. »), méthode « openalex-titre », indice = le classement et ses raisons (« probable · titre concordant · année 2015 (écart 0) · premier auteur « Poyton » retrouvé · rang OpenAlex 1 sur 4 ») ; toujours « Candidate », confiance vide ;
  - une recherche **sans résultat** laisse une ligne « Aucun » (`cible_type` « Aucun »), qui ne se décide pas : sans elle, chercher une seconde fois referait l'appel (le cache du client se perd à chaque redémarrage) ;
  - **chercher deux fois ne refait rien** : une fiche qui a déjà des lignes « openalex-titre » n'est plus cherchée (ni appel, ni ligne ; de plus `INSERT IGNORE` sur la clé unique) ;
  - la recherche se fait **par appels de 20 fiches au plus**, que la page relance tant qu'il en reste : chaque appel reste court ;
  - elle **s'arrête** avant un appel si le budget du jour d'OpenAlex (lu dans les en-têtes des réponses) passe sous le seuil que le client garde aux pages publiques (`OPENALEX_PUBLIC_MIN_BUDGET_USD`, 0,02 $ par défaut), et dès que le client refuse (budget épuisé, OpenAlex injoignable) ; elle dit pourquoi, et une fiche interrompue n'a aucune ligne (elle sera cherchée au lancement suivant).
- **Avant de lancer**, la page dit le nombre de fiches masquées sans DOI, celles déjà cherchées, le nombre de recherches à faire et leur coût estimé (**0,001 $ l'une**, d'après la documentation d'OpenAlex : une recherche vaut 10 crédits de 0,0001 $ ; les réponses enregistrées portent bien `cost_usd: 0.001`), et le budget du jour s'il est connu. Pour ~110 fiches : environ 0,11 $.
- **Accepter ou rejeter**, sur `/admin/sources/rapprochements`, section « DOI par le titre » (aucune page nouvelle, aucune ligne au plan) : fiche par fiche, le titre de Ted et ses candidats, du plus probable au moins probable, chacun avec son lien vers l'article (`https://doi.org/<DOI>`), sa classe, son indice, et une justification obligatoire. Filtres : à décider, DOI accepté, aucun résultat ; recherche par titre ou clé.
  - **Accepter** : la proposition, la ligne d'`entrees_notion` et la ligne de `bibliography_entries` sont archivées (`archive_valeurs`, origine « administration : DOI par le titre »), puis la fiche reçoit le DOI. **Le titre reste celui de Ted** ; le titre et l'année d'OpenAlex vont dans `entrees_notion.titre_openalex` et `annee_openalex`. La fiche compte alors comme « DOI vérifié » dans `/admin/sources/fiches`.
  - Refusé (409) : pour une fiche qui existait avant l'import (jamais réécrite) ; pour un second candidat de la même fiche (un seul accepté) ; si la fiche a déjà un DOI ; si le DOI est déjà celui d'une autre fiche (les deux fiches disent sans doute le même article : à relier, pas à doubler) ; si le DOI a plus de 100 caractères (la colonne n'en prend pas plus) ; pour une ligne « Aucun ».
  - **La fiche ne devient pas publique** : elle passe ensuite par « Publier les fiches dont le DOI est vérifié », qui relit le DOI dans OpenAlex et ne publie que si le titre concorde. Un candidat « à relire » accepté à tort y sera donc arrêté (« DOI d'un autre article »).
  - **Rejeter** ne touche pas la fiche. Rejeter un candidat déjà accepté la remet comme avant (sans DOI, `titre_openalex` et `annee_openalex` repris de l'archive faite à l'acceptation), lignes archivées d'abord — refusé si la fiche a été publiée entre-temps : la masquer d'abord.
- **Procédures** : `sourcesTed.rapprochements.doiParTitre.estimation`, `.chercher`, `.liste`, `.decider`, toutes `adminProcedure` (401 sans session, 403 sans rôle administrateur). Rien de nouveau n'est public ; aucun appel à `invokeLLM`.
- **Le résumé des rapprochements** ne dit plus que la recherche des DOI attend le lot L1 ; ses comptes (qui servent de filtres à la liste des énoncés) ne prennent que les propositions sur les énoncés.
- **Réponses enregistrées** : `server/test-support/openalex/doi-titre-a.json`, `-b.json`, `-c.json`, enregistrées le 12.12 par `tools/enregistrer-reponses-doi-titre.ts` (réseau, sans clé) pour trois fiches synthétiques (`server/test-support/sources/doi-titre.ts`) : deux titres d'articles publics déjà lus par les tests du lot L, écrits comme une note de lecture (« (Poyton, 2015) », « [à vérifier] »), et un titre inventé qui ne trouve rien. Aucune donnée de Ted.

### Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `e9d83f52` Test : la parenthèse « (Auteur, année) » | `server/bibliographie/titres-concordants.test.ts` : le cas de forme réelle (« Vanishing flora—lost chemistry: scents of endangered plants (Kaiser, 2004) » contre « Vanishing Flora – Lost Chemistry: The Scents of Endangered Plants around the World ») doit concorder ; deux articles différents, avec ou sans parenthèse, ne concordent pas ; les règles d'avant restent ; `retirerParentheseAuteurAnnee` ne retire que la bonne forme, à la fin. | `vitest` | 5 tests sur 7 échouaient (le cas Kaiser : 7 mots communs sur 9, sous le seuil de 0,8) |
| `22a5ef08` Concordance des titres | `retirerParentheseAuteurAnnee`, appliquée aux deux titres. | `server/bibliographie/` | 3 fichiers, 44 tests verts (dont les 23 du pilote, inchangés) |
| `3369aae1` Tests : DOI par le titre | `server/sources-doi-titre.test.ts` (sans base, 10 tests) et `server/sources-doi-titre-base.test.ts` (base, 14 tests, ajouté à `pnpm test:sources` et à `DB_DEPENDENT_TESTS`), sur les réponses enregistrées. Sans base : titre nettoyé, demande (année ± 1, 5 résultats), premier auteur, libellé et sa relecture, classement. Sur la base : estimation sans appel ni écriture ; **chercher n'écrit rien sur la fiche** (lignes de `bibliography_entries` et d'`entrees_notion` identiques, aucune archive), 3 appels, 0,003 $, propositions « Candidate » à confiance vide, « probable » d'abord ; ligne « Aucun » pour le titre inventé ; **chercher deux fois ne refait rien** (aucun appel, aucune ligne) ; la liste ; **accepter** (deux archives, DOI donné, titre de Ted gardé, `titre_openalex` et `annee_openalex` remplis, fiche toujours masquée et absente du détail public) ; second candidat refusé ; rejeter sans toucher la fiche ; DOI déjà porté par une autre fiche refusé ; fiche d'avant l'import ni réécrite ni cherchée ; ligne « Aucun » indécidable ; rejeter après acceptation remet la fiche, refusé si elle est publiée ; **arrêt sur budget bas** (en-têtes : 0,01 $ restants) après un seul appel ; **OpenAlex injoignable** : arrêt dit, rien d'écrit ; 401 et 403 sur les quatre procédures. | `vitest` | échouaient : `server/sources/doiParTitre.ts` absent |
| `b1477b22` DOI par le titre | `server/sources/doiParTitre.ts`, procédures, outil d'enregistrement. | les deux fichiers de test | 10 + 14 tests verts |
| `4384f1b2` Test : le résumé | `server/sources-rapprochements-base.test.ts` : recherche des DOI disponible ; les comptes ne prennent que les énoncés. | `pnpm test:sources` | échouait avant `f81a489d` |
| `f81a489d` La section « DOI par le titre » | `client/src/pages/admin/sources/DoiParTitre.tsx`, en tête de `/admin/sources/rapprochements` ; le résumé mis à jour. | `pnpm test:sources`, `pnpm check` | 7 fichiers, 44 tests verts ; types sans erreur |
| `483814c4` Inventaire des procédures | `pnpm inventaire:procedures` : `doiParTitre.estimation` et `.liste`, réservées. | — | — |

### Vérifications

Sur le dernier commit, base de test rechargée par `pnpm test:db:load` :

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 159 fichiers, 2 072 tests verts, 1 ignoré (déjà ignoré dans `main`) |
| `pnpm test:sources` (migration, axes, import, relecture, rapprochements, publication, **DOI par le titre**) | 7 fichiers, 44 tests verts |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussie |
| `pnpm test:standalone` | 2 fichiers, 158 tests verts. Sans session : 138 pages `/admin`, toutes renvoyées à la connexion, aucune donnée reçue ; compte ordinaire : 138 écrans « Accès réservé » ; 265 pages publiques ouvertes sans refus |
| `pnpm test:smoke` (dont `server/fiches-masquees.test.ts`) | 5 fichiers, 37 tests verts |
| `pnpm fil-ariane --verifier` | à jour : 410 pages (aucune page nouvelle) |
| `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour : 7 rubriques, 197 pages ; 205 redirections |
| `pnpm inventaire:procedures` | rejoué : deux lectures ajoutées, réservées ; aucune procédure publique nouvelle |

### Ce qui n'a pas pu être vérifié

- **La recherche sur les vraies fiches.** Testée sur trois réponses enregistrées, pas sur les ~110 titres de Ted (ils ne sont pas dans le dépôt). Combien sortiront « probable » dépend de la qualité des titres : ceux tirés d'une page Notion, parfois approximatifs, donneront surtout des « à relire », ou rien.
- **E0002 et E0055 sur la vraie base.** La nouvelle règle fait concorder un titre de la forme d'E0002 (test sur un titre inventé de même forme) ; le prochain aperçu de la publication le dira pour la vraie fiche. E0055 a un DOI : il n'est pas cherché par le titre, et reste à décider à la main (corriger son DOI sur la fiche, ou la publier telle quelle).
- **Le coût réel.** Estimé à 0,001 $ par recherche d'après la documentation et les réponses enregistrées ; la page affiche le coût lu dans les réponses, après coup.

### Ce qui reste ouvert

1. **Chercher de nouveau une fiche** dont Ted aurait corrigé le titre : non prévu (une fiche déjà cherchée ne l'est plus). Il faudrait retirer ses lignes « openalex-titre » encore « Candidate » ; rien n'est supprimé dans ce lot (règle 7).
2. **Un réimport du paquet** réécrit `entrees_notion` avec les valeurs du paquet (valeurs d'avant archivées) : `titre_openalex` et `annee_openalex` d'une fiche dont le DOI a été accepté reviendraient à vide. Le DOI, lui, reste sur la fiche (l'import ne réécrit jamais une fiche) et la publication par DOI continue de la lire ; seul le filtre « DOI vérifié » de `/admin/sources/fiches` ne la compterait plus.
3. **Le premier auteur** ne fait que ranger et informer, comme le brief le dit (« probable » = titre et année). Si Ted veut qu'un auteur absent fasse « à relire », c'est une ligne à changer dans `classerResultat`.
4. Le point 3 de « Ce qui reste ouvert » plus haut (recherche du DOI) est réglé par cette suite.

### Marche à suivre pour Ted

Après la fusion de cette pull request (aucune migration à appliquer) :

1. **Lancer la recherche.** Administration → « Rapprochements proposés » (`/admin/sources/rapprochements`), section « DOI par le titre ». La page dit combien de fiches masquées n'ont pas de DOI, combien de recherches restent à faire et leur coût estimé (environ 0,11 $ pour 110 fiches). Cliquez **« Lancer la recherche »** : elle avance par lots de 20 et affiche le bilan (fiches cherchées, avec ou sans résultat, propositions « probables », coût). Elle s'arrête seule si le budget OpenAlex du jour devient bas, et le dit ; relancez le lendemain. « Arrêter après ce lot » l'interrompt proprement. La relancer ne refait jamais une fiche déjà cherchée.
2. **Relire.** Le filtre « à décider » montre, fiche par fiche, votre titre et ses candidats, « probable » d'abord. Ouvrez le lien de l'article pour vérifier.
3. **Accepter** le bon candidat (un seul par fiche), avec une justification ; **rejeter** les autres si vous le souhaitez (sans effet sur la fiche). Votre titre est gardé ; celui d'OpenAlex est noté à part. Une erreur se corrige en rejetant le candidat accepté, tant que la fiche n'est pas publiée.
4. **Publier.** Sur `/admin/sources/fiches`, « Lire les DOI (aperçu) », puis « Appliquer » : comme pour les 59 premières, seules les fiches dont le titre concorde avec celui d'OpenAlex sont publiées. E0002 devrait y passer « concordant ». Les autres restent masquées et se publient une à une depuis leur fiche.

Requêtes à rejouer sur une copie de la vraie base : 15 à 17, en fin de rapport.

## Suite du 14.12 : mise à jour sur `main`, et un DOI déjà porté par une autre fiche

Même branche, même pull request (#14). `main` avait reçu depuis le 12.12 les pull requests #10 et #17 (lot P), #15 (axes), #16 et #19 (lot L3 et sa suite), #18 (mise en ligne). **Aucune migration** ; le fichier de migration du lot L3, déjà appliqué sur TiDB, n'est pas touché.

### Conflits résolus (`dab0d390`)

- `CLAUDE.md` : les deux côtés gardés — la ligne « DOI par le titre (lot L2, suite 2) » et celle des « Liens automatiques de la littérature (lot L3) » ; dans le tableau des lots, la ligne L2 de la branche, les lignes P et L3 de `main` (L3 avec sa suite du 14.12, pull request #19).
- `package.json` : tous les scripts gardés. `test:smoke` est celui de `main` (avec les suites du lot P) ; `test:sources` celui de `main` plus `server/sources-doi-titre-base.test.ts` ; `test:litterature` et `test:poids` ceux de `main`.
- `vitest.config.ts` : `DB_DEPENDENT_TESTS` garde les suites des deux côtés (`server/sources-doi-titre-base.test.ts`, `server/litterature-migration-base.test.ts`, `server/litterature-base.test.ts`…).
- Fusionnés sans conflit : `docs/admin/procedures-publiques.tsv` (rejoué ensuite par `pnpm inventaire:procedures`), le plan du site (aucune page nouvelle), le fil d'Ariane (vérifié par `pnpm fil-ariane`).

### La règle de concordance et le lot L3

`titresConcordants` (qui retire une parenthèse finale « (Auteur, année) ») n'est appelée que par `controlerUnDoi` et par la recherche du DOI par le titre. Le lot L3 ne l'appelle pas directement ; `lancerPilote`, qu'il réutilise pour « Enregistrer les candidats », s'en sert pour contrôler le DOI des liens déjà en base (méthode D, dont rien ne change). `pnpm test:litterature` le confirme (résultat plus bas).

### Le cas nouveau : le DOI trouvé est déjà en base

Après la méthode A en masse du lot L3 (environ 5 100 fiches « l3-… », publiques, chacune avec son DOI), un DOI trouvé par le titre sera souvent déjà porté par une autre fiche. Jusqu'ici, accepter était refusé (« Ce DOI est déjà celui de la fiche n° X ») sans dire quoi faire, et l'article restait en double : la fiche masquée de Ted d'un côté, la fiche publique de LOTUS de l'autre.

- **La liste dit le doublon.** Pour chaque candidat dont le DOI est déjà porté par une autre fiche : « Déjà en base : fiche n° X (clé), « titre », créée par … », où « créée par » vaut « méthode A du lot L3 (LOTUS) » (table `litterature_fiches`, ou clé « l3-… » si la table manque), « import des sources de Ted », « déjà en base, reliée à une Entrée de Ted » ou « déjà en base ». Le refus d'accepter dit la même chose et nomme le bouton à utiliser.
- **« Relier à la fiche existante n° X »** (`relierAFicheExistante`, procédure `sourcesTed.rapprochements.doiParTitre.relier`, `adminProcedure`, justification obligatoire), à la place d'« Accepter ». En une transaction :
  1. archive (`archive_valeurs`, origine « administration : DOI par le titre ») la proposition, la ligne d'`entrees_notion` de Ted, la fiche de l'import et chacun de ses liens vers les documents (`document_entree_liens`) et les énoncés (`enonce_entree_liens`) ;
  2. fait passer à la fiche X la ligne de Ted (`creee_par_import` 0, `rapprochee_par` « réunion », titre et année d'OpenAlex dans `titre_openalex` et `annee_openalex`, clé du paquet gardée) et ses liens (`UPDATE IGNORE` : un lien que la fiche X aurait déjà resterait où il est, archivé ; rien n'est supprimé) ;
  3. **ne réécrit jamais la fiche X** : elle reste telle quelle, et publique ;
  4. garde **masquée** la fiche de l'import : une nouvelle ligne d'`entrees_notion` (`creee_par_import` 1, `publique` 0, `rapprochee_par` « réunie », sans clé de paquet) et une note sur la fiche, « Réunie avec la fiche n° X (clé) le AAAA-MM-JJ : même DOI (…) », ajoutée après la note d'origine ;
  5. la proposition passe « Acceptée », justification « Relié à la fiche existante n° X (clé) — … ».
- **Refusé (409)**, sans rien écrire : si aucune autre fiche ne porte ce DOI (accepter suffit) ; si la fiche X est déjà reliée à une Entrée de Ted (deux Entrées pour une fiche : à régler à la main ; la liste le dit et n'offre pas le bouton) ; pour une fiche d'avant l'import, publiée, qui a déjà un DOI ou un autre candidat accepté ; une seconde fois.
- **Après la réunion** : rejeter ce candidat est refusé (la réunion ne se défait pas d'un clic ; les valeurs d'avant sont dans `archive_valeurs`), et **publier la fiche de l'import est refusé** (409 : l'article serait de nouveau en double). « Publier les fiches dont le DOI est vérifié » ne la voit pas (elle n'a pas de DOI).
- **Un réimport du paquet suit la réunion** : une Entrée dont la ligne porte « réunion » est rapprochée de la fiche X avant tout autre critère (et non plus, par son titre, de la fiche masquée d'origine) ; l'aperçu les compte (« dont réunies avec une fiche existante »). Ni fiche ni lien en double.
- **La page** (`/admin/sources/rapprochements`, section « DOI par le titre ») : l'encadré « Déjà en base », le bouton « Relier à la fiche existante n° X » à la place d'« Accepter ce DOI », et, une fois la fiche réunie, « Réunie avec la fiche n° X : l'Entrée de Ted et ses liens y sont passés. Cette fiche-ci reste masquée. » La fiche X s'ouvre sur `/admin/sources/entrees/X`, avec l'Entrée de Ted, ses documents et ses énoncés.

### Commit par commit

| Commit | Ce qui est fait | Vérification | Résultat |
|---|---|---|---|
| `dab0d390` Fusion de `main` | Conflits ci-dessus. | `pnpm install --frozen-lockfile`, `pnpm check` | réussis |
| `fc6e2f8c` Test d'abord : DOI déjà porté | `server/sources-doi-titre-base.test.ts`, nouvelle suite (7 cas) : le doublon dans la liste ; accepter refusé avec la marche à suivre ; relier (fiche existante identique octet pour octet, ligne et liens déplacés, cinq archives) ; fiche de l'import masquée avec sa note, fiche existante publique (détail public) ; relier deux fois ou rejeter après, refusés sans changement ; réimport (plan : fiche existante, « réunion », pas de création) ; refus sans autre porteur ou porteur déjà relié. Plus `relier` dans « tout est réservé ». | `vitest`, base de test | 9 échecs sur 21, pour les bonnes raisons (procédure absente, champ absent, message) |
| `bf2c9c33` Test d'abord : publier la fiche réunie | Publier la fiche de l'import après sa réunion est refusé (409). | `vitest`, base de test | échouait (`{ ok: true }`) |
| `1d1b7080` Relier à la fiche existante | `relierAFicheExistante`, `porteursDesDoi`, message du refus, garde de rejet, `FicheReunie` dans la publication, réimport (« réunion »), procédure `relier`, page. | le fichier de test | 22 tests verts |

### Vérifications

Sur le dernier commit du code (`1d1b7080`), base de test rechargée par `pnpm test:db:load` avant chaque suite sur base :

| Vérification | Résultat |
|---|---|
| `pnpm check` | sans erreur |
| `pnpm test` (sans base) | 174 fichiers, 2 247 tests verts, 1 ignoré (déjà ignoré dans `main`) |
| `pnpm test:litterature` (lot L3, règle de concordance) | 2 fichiers, 42 tests verts |
| `pnpm test:sources` (dont **DOI par le titre**, 22 cas) | 7 fichiers, 52 tests verts |
| `pnpm test:smoke` (dont `server/fiches-masquees.test.ts`) | 13 fichiers, 128 tests verts |
| `pnpm build:standalone` | réussie |
| `pnpm test:standalone` | 2 fichiers, 158 tests verts ; compte ordinaire : 141 pages `/admin`, toutes « Accès réservé » ; 265 pages publiques ouvertes sans session, aucun refus |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` (base à l'échelle, K = 1) | 4 fichiers, 65 tests verts, 1 ignoré |
| `pnpm fil-ariane` | à jour : 413 pages |
| `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour : 7 rubriques, 197 pages ; 205 redirections |
| `pnpm inventaire:procedures` | rejoué, inchangé : `relier` est une mutation réservée, aucune procédure publique nouvelle |
| CI de la pull request | verte sur `1d1b7080` ; rouge, comme attendu, sur `fc6e2f8c` (les tests avant le correctif : 9 échecs) |

### Ce qui n'a pas pu être vérifié

- **Les doublons réels.** Combien de DOI trouvés par le titre seront déjà portés par une fiche « l3-… » dépend de l'application de LOTUS en production, pas encore finie le 14.12. La requête 18 les compte.
- **La page dans un navigateur, avec un doublon.** Le garde-fou ouvre `/admin/sources/rapprochements` (sans session, compte ordinaire, administrateur), sur une base de test sans candidat ; l'encadré et le bouton ne sont vérifiés que par les types et les tests de la procédure.

### Ce qui reste ouvert

1. **Défaire une réunion** : non prévu (refusé). Les valeurs d'avant sont dans `archive_valeurs` (raison « réunion (rapprochement DOI n° …) ») ; un script de `deploy/` le ferait si Ted en a besoin.
2. **Deux Entrées de Ted pour une même fiche** (la fiche X déjà reliée à une Entrée) : refusé, signalé, à régler à la main — `entrees_notion` n'admet qu'une ligne par fiche.
3. Le point 2 de « Ce qui reste ouvert » de la suite 2 vaut aussi ici : un réimport du paquet remet `titre_openalex` à la valeur du paquet (vide), valeur d'avant archivée.

### Marche à suivre pour Ted (remplace celle de la suite 2)

Après la fusion de cette pull request (aucune migration à appliquer) :

1. **Attendre la fin de l'application de LOTUS** (méthode A du lot L3, `/admin/bibliographie/lotus`) : les fiches « l3-… » doivent exister pour que les doublons soient vus.
2. **Lancer la recherche.** `/admin/sources/rapprochements`, section « DOI par le titre » : lire le nombre de recherches et le coût estimé (environ 0,11 $ pour 110 fiches), puis « Lancer la recherche ».
3. **Relire et décider**, filtre « à décider » : ouvrir le lien de l'article ; **« Accepter ce DOI »** pour le bon candidat d'une fiche sans doublon ; pour un candidat marqué « Déjà en base : fiche n° X … », **« Relier à la fiche existante n° X »** (votre Entrée, ses documents et ses énoncés passent à cette fiche ; la vôtre reste masquée, avec une note). Une justification est demandée à chaque fois. Si la fiche X est « déjà reliée à une Entrée », la page le dit : à régler à la main.
4. **Publier.** `/admin/sources/fiches` : « Publier les fiches dont le DOI est vérifié » (aperçu, puis « Appliquer »). Les fiches réunies n'y figurent pas : leur article est déjà public sous la fiche X.

Requêtes à rejouer sur une copie de la vraie base : 15 à 19, en fin de rapport.

## Les tables

Toutes en `utf8mb4_bin`, créées par `CREATE TABLE IF NOT EXISTS`. Les clés étrangères ne relient que des tables nouvelles entre elles ; un lien vers `bibliography_entries` est une colonne indexée, sans clé étrangère (comme le reste du schéma).

| Table | Rôle | Clé de réimport |
|---|---|---|
| `sources_imports` | Un import : empreinte du paquet, format, origine, statut (`en_cours`, `applique`, `echec`), comptes, auteur, dates | — |
| `sources_import_journal` | Le journal d'un import, ligne par ligne (`cree`, `remplace`, `relie`, `inchange`, `conflit`, `echec`) | — |
| `archive_valeurs` | Toute ligne avant qu'une valeur en soit remplacée : table, identifiant, valeurs (JSON), raison, origine | — |
| `documents_travail` | Les documents : notion_id, titre, type, nature, rubrique, texte Markdown, indices d'origine, **origine** (vide à l'import : `ted`, `ia` avec `origine_ia`, `mixte`, `inconnue`), **statut** (`a_classer`, `integre`, `exclu`), **public** (0 par défaut, et aucune procédure ne le change) | `notion_id` |
| `document_entree_liens` | Document ↔ fiche de la bibliographie | la paire |
| `entrees_notion` | Ce que le paquet dit d'une Entrée, à côté de la fiche (qui n'est jamais réécrite) : clé du paquet, méthode « Notion (Ted) », fiche créée ou reliée (et par quoi : identifiant du site, DOI, titre), valeurs du paquet ; **publication** d'une fiche créée par l'import (`publique`, 0 par défaut ; `publiee_le`, `publiee_par`) | `bibliography_entry_id` |
| `enonces` | Tous les champs du modèle de Ted ; clé ; méthode (`notion`, `lotus`, `texte`, `ia`, `saisie`) ; type et identifiant du sujet et de l'objet une fois rapprochés ; extrait exact ; dates ; `statut_modifie_le` quand le statut a été changé sur le site | `cle` |
| `enonce_document_liens`, `enonce_entree_liens` | Énoncé ↔ document, énoncé ↔ fiche | la paire |
| `termes` | Les termes du paquet | titre normalisé |
| `lieux_periodes` | Les lieux-périodes, avec latitude, longitude, début et fin (texte, et année quand elle se lit) | nom normalisé |
| `theme_axe` | Un thème (`thematic_axes`) sous un axe (`research_axes`) — écrit seulement par le script des axes | `thematic_axis_id` |
| `rapprochements_proposes` | Les propositions : énoncé, champ, cible (type, identifiant, libellé), méthode, indice, statut (`Candidate`, `Acceptée`, `Rejetée`), confiance, justification, décision | `(objet_table, objet_id, champ, cible_cle)` |

## L'import, règle par règle

- **Entrées.** Une Entrée du paquet est rapprochée d'une fiche par `id_sur_le_site`, puis par DOI (normalisé : sans `https://doi.org/`, en minuscules), puis par titre normalisé (accents, casse, ponctuation). Trouvée : elle est **reliée** (`entrees_notion`), la fiche n'est pas touchée. Absente : une fiche est **ajoutée** à `bibliography_entries`, clé `notion-ted-<empreinte>`, avec dans ses notes « Ajoutée par l'import des sources de Ted (Notion), le <date> », et `entrees_notion.methode = 'Notion (Ted)'`, `creee_par_import = 1`, **`publique = 0`** : elle reste masquée jusqu'à sa publication (suite du 11.12). Un DOI porté par plusieurs fiches est relié à la plus ancienne, et l'aperçu le signale.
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
- **Entrées sans DOI** : la recherche par titre, auteur et année devait passer par le client OpenAlex du lot L1, qui n'était pas dans `main` aux étapes 0 à 4. Rien n'est proposé ; la page le dit et compte les Entrées concernées. Le client est maintenant dans `main` (et sert déjà à « Publier les fiches dont le DOI est vérifié ») ; la recherche par titre n'a pas été branchée dans la suite du 11.12, qui ne la demandait pas (voir « Ce qui reste ouvert »).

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

Suite du 11.12, sur le dernier commit ; base de test rechargée par `pnpm test:db:load` après la modification de la migration :

| Vérification | Résultat |
|---|---|
| `pnpm test` (sans base) | 157 fichiers, 2 055 tests verts, 1 ignoré (déjà ignoré dans `main`) |
| `pnpm test:sources` (migration, axes, import, relecture, rapprochements, **publication**) | 6 fichiers, 30 tests verts |
| `pnpm check` | sans erreur |
| `pnpm build:standalone` | réussie |
| `pnpm test:standalone` | 2 fichiers, 158 tests verts. Sans session : 138 pages `/admin` (dont `/admin/sources/fiches`), toutes renvoyées à la connexion, aucune donnée reçue ; compte ordinaire : 138 écrans « Accès réservé » ; 265 pages publiques ouvertes sans refus |
| `pnpm test:smoke` (dont `server/fiches-masquees.test.ts`) | 5 fichiers, 37 tests verts |
| `pnpm fil-ariane` | refait : 410 pages |
| `pnpm rubriques --verifier`, `pnpm redirections --verifier` | à jour : 7 rubriques, 197 pages ; 205 redirections |
| `pnpm inventaire:procedures` | rejoué : douze lectures `sourcesTed` ajoutées, toutes réservées ; aucune procédure publique nouvelle |

L'intégration continue joue `pnpm test:sources` après le test de fumée (workflow `api-smoke.yml`, étape « Sources de Ted (lot L2) »).

## Ce qui n'a pas pu être vérifié

- **Le vrai paquet.** Il n'est pas dans le dépôt et ne doit pas y entrer : l'import n'a tourné que sur des paquets synthétiques au même format. Cowork a confronté la version 2 du paquet aux règles du code, hors du dépôt ; l'aperçu attendu sur la copie du 14.11 : 201 Entrées (15 déjà présentes, 14 par identifiant du site et 1 par titre ; 186 nouvelles), 195 documents, 328 énoncés, 7 termes, 43 lieux-périodes, aucune erreur. Ted le lira avant d'appliquer.
- **La publication par DOI sur le vrai paquet.** Testée sur la réponse enregistrée d'OpenAlex (trois DOI), pas sur le réseau. Sur les 186 fiches nouvelles, Cowork en attend 64 au DOI vérifié dans OpenAlex : l'aperçu en fera deux appels (lots de 100) ; le nombre de concordantes dépend de la règle du pilote (mots communs des titres), et sera lu dans l'aperçu.
- **TiDB Cloud Starter.** La migration a été jouée sur TiDB 8.5 en local, pas sur le service géré.
- **La taille.** Le paquet réel fait quelques mégaoctets ; le serveur accepte 50 Mo de JSON et la procédure 40 Mo de texte. Un import de 198 documents tient dans une transaction ; non mesuré sur TiDB Cloud.
- **Les rapprochements sur la vraie base** : leur nombre et leur qualité dépendent des noms écrits dans `plants` et `molecules`. À relire sur la copie (requêtes plus bas).

## Ce qui reste ouvert

1. **Validation de Ted, avant le script des axes** : créer AX11 « Art olfactif et installations » ; renommer le second AX1 (« Variétés fantômes ») en AX12 ; et le fichier de correspondance thème → axe (`deploy/axes/correspondance-themes-axes.tsv`, vide dans le dépôt). Le script s'applique après, pas avant.
2. **Les fiches ajoutées sont masquées** (réglé dans la suite du 11.12, décision de Ted) : la colonne de visibilité est dans `entrees_notion`, une table nouvelle ; `bibliography_entries` n'est pas touchée. Une nouvelle procédure publique qui lirait `bibliography_entries` devra passer par `server/db/fichesMasquees.ts` : `server/fiches-masquees.test.ts` le vérifiera si elle est dans le harnais du test de fumée (toute procédure publique de lecture y est, avec un argument minimal).
3. **Recherche du DOI des Entrées qui n'en ont pas** (étape 4) : réglé par la suite 2 (recherche par le titre, l'année et le premier auteur, voir plus haut). Avant elle : 121 des 186 fiches nouvelles n'ont qu'un titre (56 tirés des références canoniques de Ted, 65 du titre d'une page) : elles restent masquées jusqu'à ce que Ted les publie une à une.
4. **Hors périmètre, relevé sans corriger** : le schéma Drizzle de `research_axes` déclare `axis_code` unique et ignore `code`, contrairement à la base ; les couleurs d'axes écrites en dur pour AX1–AX6 (`BibliographiePage.tsx`, `ReseauAxes.tsx`) donneront la couleur par défaut à AX11 et AX12.
5. **Trois pages d'association** : retirées de la version 2 du paquet par Cowork ; rien à exclure. La page des documents permet toujours de marquer un document « exclu ».
6. **`publiee_le` et `publiee_par`** disent le dernier changement de publication (publiée ou masquée de nouveau) ; l'historique complet est dans `archive_valeurs`.

## Marche à suivre pour Ted

Dans cet ordre. **La fusion de la pull request #13 déclenche le déploiement sur Render** : la migration doit donc passer avant elle. Sinon, les pages `/admin/sources/*` répondraient une erreur de base (le reste du site, lui, répond normalement : sans la table `entrees_notion`, aucune fiche n'est masquée).

### 1. Sauvegarde de TiDB

Dans TiDB Cloud, ouvrez le cluster, page « Backup », et vérifiez qu'une sauvegarde de moins de 24 heures existe (ou lancez-en une si le bouton est proposé). La migration n'ajoute que des tables, mais c'est la règle avant toute écriture.

### 2. La migration, dans sa version finale

1. Ouvrez l'éditeur SQL du cluster (« SQL Editor »), choisissez la base du site, et vérifiez que les tables n'existent pas déjà :
   ```sql
   SELECT table_name FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name IN ('sources_imports','documents_travail','entrees_notion','enonces','rapprochements_proposes');
   ```
   La réponse doit être vide. (Si `entrees_notion` existait déjà, d'une version antérieure du fichier, arrêtez-vous : la version finale porte trois colonnes de plus, que `CREATE TABLE IF NOT EXISTS` n'ajouterait pas.)
2. Ouvrez `deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted.sql` **sur la branche de la pull request #13, à son dernier commit** (sur GitHub : onglet « Files changed », le fichier, « View file », puis « Raw »). Copiez **tout** le fichier, collez-le dans l'éditeur, exécutez.
3. Rejouer le fichier ne fait rien de plus (`IF NOT EXISTS`).

**Retour arrière**, seulement si besoin et avant tout import : `deploy/schema/migrations/2026-12-11-lot-l2-sources-de-ted-retour.sql`, de la même façon. Après un import, il effacerait les documents, énoncés et journaux importés, et la publication des fiches (qui redeviendraient visibles) : exportez d'abord. Les fiches ajoutées à la bibliographie resteraient (on les retrouve par `entry_key LIKE 'notion-ted-%'`).

### 3. Contrôle : 13 tables et trois colonnes nouvelles

```sql
-- 13
SELECT COUNT(*) FROM information_schema.tables
 WHERE table_schema = DATABASE()
   AND table_name IN ('sources_imports','sources_import_journal','archive_valeurs','documents_travail',
     'document_entree_liens','entrees_notion','enonces','enonce_document_liens','enonce_entree_liens',
     'termes','lieux_periodes','theme_axe','rapprochements_proposes');

-- trois lignes : publique (tinyint, NOT NULL, défaut 0), publiee_le (timestamp, NULL), publiee_par (int, NULL)
SELECT column_name, column_type, is_nullable, column_default FROM information_schema.columns
 WHERE table_schema = DATABASE() AND table_name = 'entrees_notion'
   AND column_name IN ('publique','publiee_le','publiee_par')
 ORDER BY ordinal_position;
```

### 4. Fusion de la pull request #13

Une fois les deux contrôles bons. Le déploiement suit (workflow « Image Docker », après le garde-fou sur le même commit).

### 5. Téléverser le paquet (version 2), lire l'aperçu, appliquer

1. Connecté en administrateur : Administration → « Import des sources de Ted » (`/admin/sources/import`). Choisissez le fichier JSON du paquet, **version 2**. Il est lu dans le navigateur, puis envoyé pour l'aperçu ; il n'est enregistré nulle part tel quel. Ne le déposez jamais dans le dépôt.
2. **L'aperçu n'écrit rien.** Attendu (relecture de Cowork, copie du 14.11) : 201 Entrées, dont 15 déjà présentes (14 par identifiant du site, 1 par titre) et 186 nouvelles ; 195 documents ; 328 énoncés ; 7 termes ; 43 lieux-périodes ; aucune erreur, aucune valeur coupée, aucun statut hors des quatre valeurs. Les 186 nouvelles deviendront des fiches **masquées**. En cas d'écart ou de doute, n'appliquez pas.
3. **« Appliquer »** écrit le paquet dont vous avez lu l'aperçu (si le fichier a changé entre-temps, le site refuse). Le journal s'affiche, et reste consultable dans « Imports précédents ». Un second import du même paquet ne crée rien de plus et ne change pas la publication des fiches.

### 6. Publier les fiches dont le DOI est vérifié

1. Administration → « Fiches créées par l'import (sources de Ted) » (`/admin/sources/fiches`). La liste montre les 186 fiches, toutes « masquées ».
2. **« Lire les DOI (aperçu) »** : le site lit auprès d'OpenAlex le DOI de chaque fiche masquée qui en a un (65 attendues : 64 vérifiées par Cowork, 1 inconnue d'OpenAlex), par lots de 100, et les classe : concordant (le titre d'OpenAlex est celui de la fiche), DOI d'un autre article, introuvable. Rien n'est écrit. Relisez la liste.
3. **« Appliquer : publier N fiches concordantes »** : le site relit les DOI et ne publie que les concordantes ; chaque ligne est archivée d'abord, la date et votre compte sont notés.
4. Les autres restent masquées. Chacune se publie (ou se masque de nouveau) depuis la liste ou depuis sa fiche (`/admin/sources/entrees/<id>`), boutons « Publier la fiche » et « Masquer la fiche ».

### Ensuite

- **Relire** : `/admin/sources/documents` (classer, dire qui a écrit chaque document) ; `/admin/sources/enonces` (changer un statut, avec date et justification) ; la fiche d'une Entrée s'ouvre depuis l'un ou l'autre.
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

-- 10. Fiches créées par l'import : masquées ou publiées (avant toute publication : 186 masquées, 0 publiée)
SELECT publique, COUNT(*) FROM entrees_notion WHERE creee_par_import = 1 GROUP BY publique;

-- 11. Aucune fiche seulement reliée n'est masquée (toutes creee_par_import = 0, publique sans effet)
SELECT COUNT(*) FROM entrees_notion WHERE creee_par_import = 0;   -- 15

-- 12. Ce que voit le public : le total de la bibliographie sans les fiches masquées
SELECT COUNT(*) FROM bibliography_entries b
 WHERE b.id NOT IN (SELECT bibliography_entry_id FROM entrees_notion WHERE creee_par_import = 1 AND publique = 0);  -- 1 501 avant publication

-- 13. Les fiches masquées qui ont un DOI (celles que lira « Publier les fiches dont le DOI est vérifié »)
SELECT COUNT(*) FROM entrees_notion n JOIN bibliography_entries b ON b.id = n.bibliography_entry_id
 WHERE n.creee_par_import = 1 AND n.publique = 0 AND b.doi IS NOT NULL AND b.doi <> '';

-- 14. Après une publication : qui, quand, et l'archive
SELECT publiee_par, DATE(publiee_le), COUNT(*) FROM entrees_notion WHERE publiee_le IS NOT NULL GROUP BY 1, 2;
SELECT COUNT(*) FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND origine = 'administration : publication des fiches';

-- 15. Suite 2 : les fiches à chercher par le titre (créées par l'import, masquées, sans DOI, pas encore cherchées)
SELECT COUNT(*) FROM entrees_notion n JOIN bibliography_entries b ON b.id = n.bibliography_entry_id
 WHERE n.creee_par_import = 1 AND n.publique = 0 AND (b.doi IS NULL OR b.doi = '')
   AND NOT EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'bibliography_entries'
                    AND r.objet_id = b.id AND r.champ = 'doi' AND r.methode = 'openalex-titre');

-- 16. Après la recherche : propositions par type, classe et statut
SELECT cible_type, SUBSTRING_INDEX(indice, ' · ', 1) AS classe, statut, COUNT(*) FROM rapprochements_proposes
 WHERE methode = 'openalex-titre' GROUP BY 1, 2, 3;

-- 17. Après les acceptations : fiches qui ont reçu un DOI, et leurs archives
SELECT COUNT(*) FROM rapprochements_proposes WHERE methode = 'openalex-titre' AND statut = 'Acceptée';
SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE origine = 'administration : DOI par le titre' GROUP BY table_nom;
-- et la requête 4 (un DOI porté par plusieurs fiches) doit rester vide.

-- 18. Suite du 14.12 : candidats dont le DOI est déjà porté par une autre fiche, par origine de la fiche
SELECT CASE WHEN b.entry_key LIKE 'l3-%' THEN 'méthode A du lot L3'
            WHEN n.id IS NULL THEN 'déjà en base' ELSE 'reliée à une Entrée de Ted' END AS origine,
       r.statut, COUNT(*)
  FROM rapprochements_proposes r
  JOIN bibliography_entries b ON LOWER(b.doi) = LOWER(r.cible_cle) AND b.id <> r.objet_id
  LEFT JOIN entrees_notion n ON n.bibliography_entry_id = b.id AND n.rapprochee_par <> 'réunion'
 WHERE r.methode = 'openalex-titre' AND r.cible_type = 'DOI'
 GROUP BY 1, 2;

-- 19. Après les réunions : Entrées passées à une fiche existante, fiches de l'import gardées masquées, archives
SELECT COUNT(*) FROM entrees_notion WHERE rapprochee_par = 'réunion';
SELECT COUNT(*), SUM(publique) FROM entrees_notion WHERE rapprochee_par = 'réunie';   -- SUM(publique) doit valoir 0
SELECT table_nom, COUNT(*) FROM archive_valeurs WHERE raison LIKE 'réunion (rapprochement DOI%' GROUP BY table_nom;
```
