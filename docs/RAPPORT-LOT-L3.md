# Rapport du lot L3 — liens automatiques de la littérature, d'après le pilote

Branche `claude/lot-l3-liens-litterature`, partie de `main` (62ea70a5) le 12.12.2026. Pull request #16, « Lot L3 — liens automatiques de la littérature », prête depuis le 13.12. Non fusionnée.

**Migration : déjà appliquée sur TiDB depuis le 14.12** (contrôle = 9 tables). Le fichier (`deploy/schema/migrations/2026-12-12-lot-l3-liens-litterature.sql`, empreinte Git `99eb36f0`, dernier commit `ae99c51d`) n'a pas changé depuis le 12.12 ; ni la suite du 13.12 ni celle du 14.12 ne le modifient. Il ne doit plus changer : la base de production a cette version.

## En bref

- Ted a jugé le pilote le 12.12 (145 candidats tirés au hasard, règle fixée avant le jugement). Les méthodes A (LOTUS par Wikidata, 30/30), B (OpenAlex, phrases exactes, 29/30), C (annotations Europe PMC, 30/30) et E (recherche sémantique sur un axe, 25/25, AX8 seulement) posent désormais des liens **automatiques, étiquetés comme tels**. D (liens déjà en base) ne change pas.
- Une migration crée **neuf tables nouvelles**. Elle ne touche à aucune table existante. Elle passe sur TiDB **avant la fusion**, qui déclenche le déploiement.
- La méthode A passe en masse : lecture de LOTUS plante par plante, aperçu sans écriture, application avec journal.
- B, C et E passent entité par entité :
  - à la demande, « Enregistrer les candidats » sur la page du pilote ;
  - ou en file quotidienne, dans un budget OpenAlex plafonné (0,50 $ par jour par défaut).
- Les fiches plante, molécule et axe gagnent un onglet « Littérature » :
  - « Rapporté dans » (A) ;
  - « Articles repérés automatiquement » (B, C), avec la mention « repéré automatiquement · mentionne · méthode · date » ;
  - « Suggestions » (E), sur un axe.
- Contrôle par échantillon : 20 liens automatiques par méthode, que Ted juge. Sous 90 % de justes après au moins 20 jugements, la page propose, en un clic, de passer la méthode en « proposé ».
- Retrait des liens d'un lot ou d'une méthode : en deux temps, chaque lien archivé d'abord. Rien n'est effacé sans trace.
- Aucun appel à `invokeLLM`. Toute écriture est une `adminProcedure`. Une seule lecture publique, `litterature.parEntite`, pour l'onglet.

## Étape 0 — le choix pour la méthode A en masse : Wikidata, plante par plante

Les deux voies comparées, sans rien écrire.

**1. Wikidata, plante par plante, en file lente (une requête toutes les deux secondes).** Mesuré le 12.12 depuis cet environnement, une requête LOTUS par plante (énoncés P703 et leur référence) :

| Plante | Durée | Énoncés |
|---|---|---|
| *Boswellia sacra* | 572 ms | 156 |
| *Santalum album* | 418 ms | 251 |
| *Iris pallida* | 146 ms | 36 |
| *Rosa × damascena* (Q1543461) | 61 ms | 0 |
| *Lavandula angustifolia* | 242 ms | 122 |

À deux secondes par plante, 1 000 plantes prennent environ 40 minutes. La base de l'audit du 24.10 comptait 3 782 plantes (`docs/research/2026-10-24-laboratoire-visualisation/notes/audit-donnees.md`). Seules les plantes qui ont un identifiant Wikidata sont lues. Pour toutes, il faudrait environ deux heures ; la requête L3.2 donne le nombre exact.

**2. L'export LOTUS déposé sur Zenodo, rapproché par identifiant Wikidata.** Cette voie n'a pas pu être mesurée : le réseau de cet environnement refuse `zenodo.org`. L'export est un fichier de plusieurs centaines de mégaoctets, à télécharger puis à indexer.

**Choix : Wikidata, plante par plante.** Raisons :

1. C'est la voie que Ted a mesurée (30/30). L'export Zenodo est une autre source, à une autre date, non mesurée.
2. Les données sont celles du jour. L'export date de son dépôt.
3. Le code existe et est testé : celui du pilote, `lotusQueryForTaxon`, rejoué sur des réponses enregistrées.
4. Les DOI viennent de la même requête, par les références Wikidata (WikiCite).
5. Le service Render n'a ni à télécharger ni à garder un gros fichier.
6. La lecture se reprend où elle s'est arrêtée. Une plante en erreur est notée et n'arrête pas le reste.

Le coût de cette voie est le temps (environ deux heures pour toutes les plantes), sans dépense OpenAlex : les métadonnées des articles se lisent ensuite par lots de 100 DOI, à 0,0001 $ le lot.

## Les tables

Fichier `deploy/schema/migrations/2026-12-12-lot-l3-liens-litterature.sql`. Retour arrière : `…-retour.sql`. Schéma Drizzle : `drizzle/schema-modules/litterature.ts`.

Aucune de ces tables n'a de clé étrangère vers une table existante. Seules leurs clés internes renvoient vers `litterature_lots` et `litterature_liens`.

| Table | Rôle |
|---|---|
| `litterature_lots` | Un lot : une écriture d'ensemble ou une lecture. Il porte sa nature (`lotus-lecture`, `lotus-application`, `entite`, `file`, `retrait`), sa méthode, son entité, son état, ses comptes, son coût, ses appels à OpenAlex, qui l'a lancé et quand. |
| `litterature_lot_journal` | Le journal d'un lot, ligne par ligne : action, objet, clé, détail. |
| `litterature_liens` | Les liens. Voir le détail ci-dessous. |
| `litterature_fiches` | La provenance d'une fiche de `bibliography_entries` créée pour un article trouvé dont le DOI manquait : méthode, lot, DOI, identifiant OpenAlex, date. |
| `litterature_lotus_lectures` | Ce que la lecture de LOTUS a lu, plante par plante : état et nombre d'énoncés. C'est une table de travail ; elle permet de reprendre la lecture. |
| `litterature_lotus_enonces` | Les énoncés LOTUS rapprochés d'une molécule de la base. C'est une table de travail, qui sert à l'aperçu et à l'application. |
| `litterature_file` | La file quotidienne : une entité par ligne, son rang, son origine (consultations ou liste), son état, son lot, son coût. |
| `litterature_reglages` | Les réglages : budget du jour, et le mode de chaque méthode (« automatique » ou « proposé »). L'ancienne valeur est archivée à chaque changement. |
| `litterature_jugements` | Les jugements du contrôle par échantillon : un par lien. |

Ce que porte une ligne de `litterature_liens` :

- **L'entité** : son type et son identifiant.
  - Pour A, le type est `couple`, avec la plante en `entite_id` et la molécule en `entite_id2`.
  - Sinon, le type est `plante`, `molecule` ou `axe`.
- **La fiche** : `bibliography_entry_id`.
- **La méthode, la source et la relation.**
- **L'extrait exact et sa position** (titre, résumé, section annotée).
- **Les autres entités** nommées dans l'extrait.
- **L'accès ouvert et la licence.**
- **Pour A** : la ligne de `plant_molecules` concernée (`plant_id`, `molecule_id`), le fait que le lot l'a créée (`couple_cree`), et la référence Wikidata.
- **L'état** : le statut (`automatique`, `proposé`, `validé`, `rejeté`, `retiré`), son motif et un détail.
- **La trace** : le lot de création, la date, le coût, la date de modification et son auteur.

Clé unique : entité (type, identifiants), fiche, méthode.

Les tables de travail (lots, journal, fiches, lectures LOTUS, file, réglages, jugements) sont rangées parmi les tables réservées (`server/test-support/champs-sensibles.ts`) : aucune procédure publique ne les lit. La lecture publique ne lit que `litterature_liens`, avec `bibliography_entries`, `plants` et `molecules`.

## Ce qui est automatique, ce qui reste proposé

| Méthode | Créé automatiquement | Proposé seulement |
|---|---|---|
| A. LOTUS par Wikidata | Le couple plante–molécule « rapporte la présence », avec l'article de la référence LOTUS. Un couple déjà présent dans `plant_molecules` n'est pas modifié : sa référence est portée par le lien. Un couple absent est créé, `source = 'LOTUS (Wikidata)'`, avec une note qui dit le lot et la date. | — |
| B. OpenAlex, phrases exactes | Le lien article ↔ entité « mentionne », avec la phrase exacte (titre ou résumé). | Les autres entités nommées dans la phrase. |
| C. Annotations Europe PMC | Le lien article ↔ entité « mentionne », avec le passage annoté exact. | Les autres entités reconnues dans le passage ; et C sur un axe, que la grille n'a pas mesuré. |
| E. Recherche sémantique | Le lien article ↔ axe « suggestion ». | — |

Points décidés dans ce lot, à relire par Ted :

- **« Mentionne », jamais « démontre ».** Aucun lien repéré dans un texte ne dit autre chose. L'onglet public le rappelle.
- **Une proposition peut devenir automatique.** Une entité d'abord proposée, parce qu'elle était nommée dans la phrase d'une autre, le devient quand son propre passage la trouve. L'ancienne ligne est archivée.
- **Une fiche créée pour un article trouvé est publique.** Ses métadonnées viennent d'OpenAlex. Sa provenance est dans `litterature_fiches` et dans sa note. Une fiche masquée du lot L2 reste masquée : un lien vers elle n'apparaît nulle part en public.
- **Licence libre** : CC BY, CC BY-SA, CC0 ou domaine public. Les licences NC et ND ne comptent pas. Sous licence libre, l'onglet montre le résumé entier, coupé à 20 000 caractères ; sinon, une phrase au plus de l'extrait, 320 caractères au plus.
- **Le mode « proposé » d'une méthode** vaut pour ses nouveaux liens seulement. Les liens déjà posés restent jusqu'à un retrait. En mode « proposé », A ne crée aucun couple.
- **Un lien validé par un administrateur n'est pas retiré avec son lot.** Valider un couple proposé (A) le crée dans `plant_molecules`.
- **Retrait d'un couple.** Retirer ou rejeter un couple que le lot L3 avait créé l'ôte de `plant_molecules`, après l'avoir archivé, seulement si :
  - plus aucun lien actif ne le soutient ;
  - et sa source est restée `LOTUS (Wikidata)`.
  Un couple qui existait avant le lot L3 n'est jamais touché.

## Le coût estimé de la file sur toutes les entités

- **Par entité.** Le passage d'une entité fait au plus 20 appels à OpenAlex. Sur les réponses enregistrées (Oliban, Iris, Linalol, AX4), il a coûté de 0,003 à 0,005 $ : 5 à 6 recherches et un lot de DOI. Au pire, 20 recherches, il coûte 0,02 $.
- **Nombre d'entités.** Environ 11 266 :
  - 7 473 molécules (inventaire du lot L1) ;
  - 3 782 plantes (audit du 24.10) ;
  - 11 axes.
  Les nombres exacts se relisent sur la copie de la base (requête L3.2).
- **Coût total.**

  | Hypothèse | Coût | Jours à 0,50 $ par jour |
  |---|---|---|
  | Basse (0,003 $ par entité) | 34 $ | environ 68 |
  | Moyenne (0,004 $ par entité) | **45 $** | **environ 90** |
  | Haute (0,005 $ par entité) | 56 $ | environ 113 |
  | Plafond (20 recherches partout) | 225 $ | — |

- **Méthode A en masse** : quelques centimes, à 0,0001 $ par lot de 100 DOI.
- La page de la file affiche l'estimation du reste, sur la base de 0,004 $ par entité en attente.

La file s'arrête :

- quand le budget du jour ne permet plus trois appels ;
- ou sur une réponse d'OpenAlex qui parle de budget ou de débit (429).

L'entité en cours reste alors en attente.

## Ce qui est fait, commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| 5c9b865a | Test de la migration : neuf tables, aucune table existante créée, clés internes seulement, retour arrière, Drizzle égal au SQL ; et le même parcours sur une base jetable. Échoue avant la migration. | Échec attendu : tables absentes. |
| 074e2a30 | La migration, son retour arrière, le schéma Drizzle. | `server/litterature-migration.test.ts` et `server/litterature-migration-base.test.ts` verts. |
| f7872630 | Test de la méthode A en masse, sur les réponses enregistrées de Wikidata et d'OpenAlex. Échoue : module absent. | Échec attendu. |
| 374b8595 | A en masse : lecture de LOTUS (reprise, erreurs notées), aperçu, application, journal ; routeur `litterature` ; outil d'enregistrement des réponses. | Cas A verts (comptes calibrés : 7 énoncés rapprochés, 4 couples, 3 à créer…). |
| 15101a63 | La pose des liens A devient une fonction partagée (pour le pilote et la file). | Cas A verts. |
| 4ad8542a | Test de « Enregistrer les candidats ». Échoue : module absent. | Échec attendu. |
| 729f8bf5 | « Enregistrer les candidats » d'une entité : A, B, C, E selon les décisions ; propositions ; fiches créées. | Cas verts : axe 4 (10 automatiques, 6 proposés) ; plante 150008 (18 automatiques, 3 proposés, 3 couples créés). |
| 08c2013d | Cas sur base regroupés dans un fichier joué en séquence. Test de la file. Échoue : module absent. | Échec attendu. |
| 9b7eb4d8 | File quotidienne : remplissage par consultations ou par liste, budget plafonné, passage automatique seulement avec `LITTERATURE_FILE_AUTO=1`. | Cas de la file verts. |
| ae99c51d | Migration : `molecule_id` et `rapproche_par` obligatoires dans `litterature_lotus_enonces`. Ce changement avait été oublié du commit 374b8595. | Migration rejouée, cas verts. |
| e076ca2f | Test de la section publique « Littérature ». Le test des fiches masquées gagne un lien de littérature vers sa fiche. Échoue : procédure absente. | Échec attendu : `No procedure found on path "litterature,parEntite"`. |
| 10d03bae | `litterature.parEntite` (publique) ; tables de travail rangées parmi les tables réservées. | 7 cas verts, dont la réponse sans les tables ; `server/fiches-masquees.test.ts` vert ; `server/champs-sensibles.test.ts` vert. |
| 7299b4bd | Onglet « Littérature » sur les fiches plante, molécule et axe. | `pnpm check` vert. |
| bd2496f8 | Test du contrôle par échantillon, des décisions et du retrait. Échoue : module absent. | Échec attendu. |
| b9bb4882 | Contrôle, décisions, retrait (`litterature.controle.*`, `litterature.retrait.*`, `litterature.liens.*`). | 32 cas sur base verts. |
| ec7596fa | Pages `/admin/bibliographie/lotus`, `/admin/bibliographie/file`, `/admin/bibliographie/controle` ; bouton du pilote ; trois lignes au plan du site ; fil d'Ariane refait. | `pnpm test` vert ; `pnpm fil-ariane`, `pnpm rubriques --verifier`, `pnpm redirections --verifier`. |
| dfafebdb | La présence des tables se vérifie par une requête vide sur chacune, plus par `information_schema` (MySQL y lève en interne l'erreur 3554, que le test de fumée compte). Seule une table absente rend « absente » ; toute autre erreur remonte. | `pnpm test:smoke` échouait avant (« 3554 ER_NO_SYSTEM_TABLE_ACCESS ×6 » sur `litterature.parEntite`) ; vert après. |
| adfa0740 | Rapport, `CLAUDE.md` (commande `pnpm test:litterature`, note du lot L3, ligne du tableau des lots). | — |
| dc4b1b58 | Rapport : résultats du garde-fou et du test de fumée. | — |
| 4d52aa9c | **Suite du 13.12.** `main` fusionnée dans la branche, après les pull requests #15 (correspondance des axes) et #10 (lot P). Un seul conflit, dans `CLAUDE.md` (tableau des lots) : les deux lignes gardées, P puis L3. Le plan du site n'a pas bougé dans `main` : toujours 491 lignes. | `pnpm fil-ariane` (413 pages, rien à réécrire), `pnpm rubriques --verifier`, `pnpm redirections --verifier` : à jour. |
| b84a5004 | Tests des liens de littérature de la base à l'échelle : `server/projection-litterature.test.ts` (sans base) et un cas dans `server/base-a-l-echelle.test.ts`. Échouent : module absent. | Échec attendu. |
| 7545a4e5 | Base à l'échelle : 30 liens de littérature par plante (`deploy/test-db/projection-litterature.mjs`, appelé par le chargeur après les migrations, seulement avec `TEST_DB_ECHELLE`). | 5 tests sans base verts ; base à l'échelle chargée (113 460 liens) ; `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` vert. |
| b77b465c | Inventaire des procédures rejoué (`pnpm inventaire:procedures`, base de test avec les deux migrations) : onze lignes de plus. `litterature.parEntite` est la seule publique, sans champ sensible ni table réservée ; les dix autres sont réservées. | — |

### Le plan du site

`docs/plan-du-site.tsv` passe de 488 à 491 lignes. Trois lignes nouvelles, toutes de rubrique « admin », de sort « rubrique », de niveau « outil » :

- `/admin/bibliographie/lotus` : « Méthode A en masse : LOTUS » ;
- `/admin/bibliographie/file` : « File quotidienne des liens de littérature » ;
- `/admin/bibliographie/controle` : « Contrôle par échantillon et retrait des liens de littérature ».

Elles sont au tableau de bord, dans la section « Bibliographie & Liaisons ». La description du pilote y dit maintenant qu'« Enregistrer les candidats » écrit.

## Vérifications

| Commande | Résultat |
|---|---|
| `pnpm test` | Vert : 158 fichiers, 2 063 tests (1 ignoré). |
| `pnpm test:litterature` | Vert : 2 fichiers, 34 tests. |
| `pnpm test:sources` | Vert : 6 fichiers, 30 tests. |
| `pnpm check` | Vert. |
| `pnpm build:standalone` | Vert. |
| `pnpm test:standalone` | Vert : 2 fichiers, 158 tests (site construit en mode autonome, Chromium, garde de l'administration comprise). |
| `pnpm test:smoke` | Rouge avant dfafebdb (erreur 3554 sur `litterature.parEntite`) ; vert après : 5 fichiers, 37 tests. |
| `pnpm fil-ariane` | 413 pages écrites (trois de plus). |
| `pnpm rubriques --verifier` | À jour : 7 rubriques, 197 pages. |
| `pnpm redirections --verifier` | À jour : 205 redirections. |

### Après la mise à jour sur `main` (13.12, code de 7545a4e5 ; les commits suivants ne changent que l'inventaire et la documentation)

| Commande | Résultat |
|---|---|
| `pnpm check` | Vert. |
| `pnpm test` | Vert : 168 fichiers, 2 178 tests (1 ignoré). |
| `pnpm test:litterature` | Vert : 2 fichiers, 34 tests. |
| `pnpm test:sources` | Vert : 6 fichiers, 30 tests. |
| `pnpm build:standalone` | Vert. |
| `pnpm test:standalone` | Vert : 2 fichiers, 158 tests. |
| `pnpm test:smoke` | Vert : 12 fichiers, 121 tests. |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` | Vert : 4 fichiers, 63 tests, sur la base à l'échelle (113 460 liens de littérature projetés). 725 procédures publiques de lecture, 826 réponses pesées, aucune au-dessus de 2 Mo. |
| `pnpm fil-ariane` | 413 pages, rien à réécrire. |
| `pnpm rubriques --verifier` | À jour : 7 rubriques, 197 pages. |
| `pnpm redirections --verifier` | À jour : 205 redirections. |

Chaque suite sur base est jouée sur une base de test rechargée (`pnpm test:db:load`) ; le test du poids, sur une base à part chargée avec `TEST_DB_ECHELLE=reelle`.

Les tests ne touchent jamais le réseau. Ils rejouent des réponses enregistrées :

- Wikidata et Europe PMC, enregistrées pour le pilote ;
- OpenAlex : `server/test-support/litterature/openalex-lot-doi-*.json`, enregistrées le 12.12 par `tools/enregistrer-reponses-litterature.ts` et réduites aux champs lus.

Aucune donnée de Ted n'est dans le dépôt.

## Suite du 13.12 : le poids de l'onglet « Littérature »

Le lot P a ajouté le test du poids (`pnpm test:poids`) : sur une base « à l'échelle », aucune lecture publique ne renvoie plus de 2 Mo. Mais `litterature_liens` naît d'une migration du lot L3 : elle n'est ni sur la copie du 14.11, ni dans le relevé de Cowork, et le chargeur laisse vide une table créée par une migration. L'onglet aurait été pesé sur une table vide.

Le chargeur y sème donc, à l'échelle seulement, un **volume projeté, pas relevé** :

- 30 liens par plante, soit 113 460 lignes pour 3 782 plantes : 10 « rapporté dans » (A, sur le couple plante–molécule), 10 B et 10 C « repérés automatiquement » ;
- tous au statut « automatique », donc publics ;
- les liens B et C avec un extrait d'environ 1 600 caractères et la licence `cc-by`, le cas le plus lourd : la page rend alors le résumé entier.

Le profil relevé (`deploy/test-db/echelle-reelle.json`) n'est pas touché : il ne change qu'avec des comptes de la vraie base. La projection est écrite à part, dans `deploy/test-db/projection-litterature.mjs`.

Mesure sur cette base, pour la plante 1 et la molécule 1 :

| Appel | Liens | Poids |
|---|---|---|
| plante, « Articles repérés automatiquement », page 1 | 20 (une page pleine) | 11,1 Ko |
| plante, « Rapporté dans » | 10 | 4,8 Ko |
| molécule, « Rapporté dans » | 6 | 3,0 Ko |

Les résumés de la base à l'échelle sont courts (ceux de `bibliography_entries`, allongés à la taille moyenne relevée). Le pire cas est borné par construction : 20 liens par page, un extrait coupé à 320 caractères, un résumé coupé à 20 000 caractères. Cela fait environ 420 Ko de résumés et d'extraits en caractères latins, et 1,6 Mo dans le cas extrême où chaque caractère pèserait quatre octets. C'est sous 2 Mo, mais sans grande marge dans ce cas extrême : à surveiller si l'on allonge la page ou le résumé.

## Suite du 14.12 : main intégrée une dernière fois avant la fusion

`main` a reçu la #17 (lot P, suite 2 : curseurs de la page Molécules, bibliographie paginée par le serveur, profil à 3 000 fiches) et la #18 (mise en ligne : `latest` après le garde-fou, vérification de `/healthz`).

- **Conflit, dans `CLAUDE.md` seulement**, résolu en gardant les lignes des deux côtés :
  - « Poids d'une réponse » : la phrase de la #17 sur les anticipations (`bibliography_entries` : 3 000 fiches) et celle du lot L3 sur le volume projeté de `litterature_liens` ;
  - tableau des lots : la ligne P de la #17, puis la ligne L3, qui dit maintenant que la migration est appliquée sur TiDB depuis le 14.12.
- **Fichiers touchés des deux côtés, sans conflit** :
  - plan du site : `main` n'y a rien ajouté, toujours 491 lignes ;
  - fil d'Ariane, rubriques, redirections : à jour, rien à réécrire ;
  - inventaire des procédures : rejoué, inchangé ;
  - profil à l'échelle : les 3 000 fiches de la #17 sont gardées (`anticipations`). Les 30 liens par plante se répartissent sur ces 3 000 fiches ; rien d'autre ne change.
- **Fichier de migration : non modifié.**
- **Bibliographie paginée et fiches du lot L3** : nouveau cas `server/litterature-bibliographie.cas.ts`, joué par `server/litterature-base.test.ts`. Une fiche créée comme le lot L3 la crée (`ficheDepuisOpenAlex`, clé « l3-… », provenance dans `litterature_fiches`) est rendue et comptée par `bibliography.list` et `bibliography.apercu`, les pages se suivent sans trou ni doublon, une fiche masquée du lot L2 n'est ni rendue ni comptée, et une fois publiée elle apparaît. Aucun correctif n'était nécessaire : le test passe sur le code fusionné et reste comme garde-fou.

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| ebe444e7 | Fusion de `main` (#17, #18). Conflit dans `CLAUDE.md` résolu comme ci-dessus. | `pnpm fil-ariane`, `pnpm rubriques --verifier`, `pnpm redirections --verifier` : à jour ; inventaire inchangé. |
| 82835dbc | Cas de la bibliographie paginée avec les fiches du lot L3 et les fiches masquées. | `server/litterature-base.test.ts` : 37 verts (5 nouveaux). |

Vérifications du 14.12, sur le code de 82835dbc (le commit suivant ne change que le rapport) :

| Commande | Résultat |
|---|---|
| `pnpm check` | Vert. |
| `pnpm build:standalone` | Vert. |
| `pnpm test` | Vert : 170 fichiers, 2 198 tests (1 ignoré). |
| `pnpm test:litterature` | Vert : 2 fichiers, 39 tests (5 de plus : la bibliographie paginée). |
| `pnpm test:sources` | Vert : 6 fichiers, 30 tests. |
| `pnpm test:smoke` | Vert : 13 fichiers, 128 tests. |
| `pnpm test:standalone` | Vert : 2 fichiers, 158 tests. |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` | Vert : 4 fichiers, 65 tests, sur la base à l'échelle rechargée (3 000 fiches, 113 460 liens de littérature projetés). 726 procédures publiques de lecture, 828 réponses pesées, aucune au-dessus de 2 Mo. |
| `pnpm fil-ariane` | 413 pages, rien à réécrire. |
| `pnpm rubriques --verifier` | À jour : 7 rubriques, 197 pages. |
| `pnpm redirections --verifier` | À jour : 205 redirections. |
| Intégration continue sur 3a18db93 | 16 contrôles verts, 2 sautés (déploiement sur Render, qui ne tourne que sur `main`). |

## Ce qui n'a pas pu être vérifié

- **L'export LOTUS de Zenodo** : hôte refusé par le réseau de cet environnement. Le choix de l'étape 0 ne repose donc pas sur une mesure de cette voie.
- **Les volumes réels** : nombre de plantes avec un identifiant Wikidata, énoncés rapprochés, DOI à lire. Ils ne se lisent que sur la copie de la base (requêtes ci-dessous).
- **TiDB.** La migration et les requêtes sont écrites pour MySQL 8 et TiDB 8.5, et testées sur MySQL 8 seulement. `ORDER BY RAND()` (échantillon) est pris en charge par TiDB, mais n'est pas essayé ici.
- **Le passage automatique de la file en production** (toutes les heures, `LITTERATURE_FILE_AUTO=1`). Il est testé ici pour son démarrage et son arrêt, pas sur la durée.

## Ce qui reste ouvert

- **Les consultations ne comptent que les molécules.** La base n'enregistre que les vues de fiches molécule (`analytics_events`) ; celles des plantes et des axes ne sont que dans Google Analytics. « Les plus consultées » range donc les molécules par vues, puis le reste par identifiant. Une liste de Ted passe toujours en tête.
- **La justesse d'E** n'a été mesurée que sur l'axe AX8. Elle s'applique à tous les axes, comme le veut la décision ; le contrôle par échantillon dira si cela tient.
- **D ne change pas** dans ce lot, comme demandé.
- **Les liens créés en masse le 4 mars** (10 923 dans `bibliography_entity_links`) ne sont pas touchés.
- **Hors périmètre, relevé sans corriger** : le doublon AX1 de `research_axes` (lot L2 ; la correspondance des axes est validée et fusionnée par la pull request #15, mais le script ne s'applique qu'à la main sur la base) porte des axes sur lesquels E peut tourner ; un passage de la file sur les deux AX1 fera deux séries de suggestions.

## Marche à suivre pour Ted

Dans cet ordre. **La fusion de la pull request déclenche le déploiement sur Render** : la migration passe avant elle. Sans les tables :

- les pages `/admin/bibliographie/lotus`, `/file` et `/controle` répondent « migration non appliquée » ;
- l'onglet « Littérature » est vide ;
- le reste du site ne change pas.

### 1. Sauvegarde de TiDB

Dans TiDB Cloud, page « Backup » du cluster : vérifier qu'une sauvegarde de moins de 24 heures existe, ou en lancer une.

### 2. La migration

**Faite le 14.12** : les 9 tables existent sur TiDB (contrôle = 9). Les étapes ci-dessous restent pour mémoire.

1. La migration du lot L2 doit être déjà passée (elle l'est depuis le 12.12). Le lot L3 archive dans `archive_valeurs`, créée par le lot L2.
2. Dans l'éditeur SQL du cluster, sur la base du site, vérifier que les tables n'existent pas :
   ```sql
   SELECT table_name FROM information_schema.tables
    WHERE table_schema = DATABASE() AND table_name LIKE 'litterature\_%';
   ```
   La réponse doit être vide.
3. Ouvrir `deploy/schema/migrations/2026-12-12-lot-l3-liens-litterature.sql` sur la branche de la pull request, à son dernier commit. Sur GitHub : « Files changed », le fichier, « View file », puis « Raw ». Copier **tout** le fichier, le coller dans l'éditeur, l'exécuter. Le rejouer ne fait rien de plus.
4. Contrôle : la requête suivante doit rendre `9`.
   ```sql
   SELECT COUNT(*) FROM information_schema.tables
    WHERE table_schema = DATABASE()
      AND table_name IN ('litterature_lots','litterature_lot_journal','litterature_liens','litterature_fiches',
        'litterature_lotus_lectures','litterature_lotus_enonces','litterature_file','litterature_reglages','litterature_jugements');
   ```

**Retour arrière**, seulement si besoin : `…-retour.sql`, de la même façon. Il supprime ces tables et leur contenu ; exporter d'abord.

Ce qui resterait après un retour arrière :

- les fiches créées pour des articles trouvés, repérables par `entry_key LIKE 'l3-%'` ;
- les couples créés dans `plant_molecules`, repérables par `source = 'LOTUS (Wikidata)'` et une note « Créé automatiquement par le lot L3 ».

Pour ôter ces couples avec une trace, utiliser plutôt « Retirer les liens d'un lot » avant le retour arrière.

### 3. Fusion de la pull request

Une fois le contrôle bon. Le déploiement suit.

### 4. Méthode A en masse

1. Administration → « Méthode A en masse : LOTUS » (`/admin/bibliographie/lotus`).
2. « Lancer une lecture ». Elle lit Wikidata une plante toutes les deux secondes, sans rien écrire dans les tables du site : environ 40 minutes pour 1 000 plantes. Si le service redémarre, « Reprendre » repart où elle s'est arrêtée.
3. « Aperçu » quand la lecture est finie. Il donne :
   - les plantes lues ;
   - les énoncés rapprochés ;
   - les couples déjà présents et ceux à créer ;
   - les DOI à lire ;
   - les liens nouveaux ;
   - le coût estimé ;
   - des exemples.

   Il n'écrit rien. En cas de doute, ne pas appliquer.
4. « Appliquer ». Le journal du lot dit chaque fiche, chaque couple et chaque lien écrits.

### 5. La file quotidienne

1. Administration → « File quotidienne des liens de littérature » (`/admin/bibliographie/file`).
2. Régler le budget du jour si 0,50 $ ne convient pas.
3. Remplir la file : « Ajouter les plus consultées », et/ou une liste, une entité par ligne (« plante 12 », « molecule 30002 », « axe 4 »), qui passe en tête.
4. Lancer un passage à la main, ou faire tourner la file seule toutes les heures. Pour la faire tourner seule : ajouter `LITTERATURE_FILE_AUTO=1` aux variables du service Render, puis redémarrer. Sans cette variable, rien ne tourne seul.
5. Pour une seule entité, à tout moment : page du pilote, lancer l'entité, puis « Enregistrer les candidats ».

### 6. Le contrôle par échantillon

1. Administration → « Contrôle et retrait des liens de littérature » (`/admin/bibliographie/controle`).
2. Pour chaque méthode, ouvrir l'échantillon (20 liens automatiques tirés au hasard, pas encore jugés), puis juger chacun juste ou faux.
3. La justesse se met à jour. Sous 90 % après au moins 20 jugements, la ligne passe en rouge. « Passer en « proposé » » fait alors attendre une validation à tous les nouveaux liens de la méthode. Les liens déjà posés restent ; « Retirer » les ôte, par lot ou pour toute la méthode, après un aperçu.
4. « Liens et propositions » liste les propositions à valider ou rejeter, une à une.

## Requêtes à rejouer sur une copie de la vraie base

```sql
-- L3.1 La migration ne crée que des tables nouvelles : aucune ne doit exister avant.
SELECT table_name FROM information_schema.tables
 WHERE table_schema = DATABASE() AND table_name LIKE 'litterature\_%';

-- L3.2 Combien d'entités la file aurait-elle à passer, et combien de plantes LOTUS lirait ?
SELECT (SELECT COUNT(*) FROM plants) AS plantes,
       (SELECT COUNT(*) FROM plants WHERE wikidata_qid IS NOT NULL AND wikidata_qid <> '') AS plantes_avec_qid,
       (SELECT COUNT(*) FROM molecules) AS molecules,
       (SELECT COUNT(*) FROM research_axes) AS axes;

-- L3.3 Les couples plante–molécule existants, et ceux déjà étiquetés LOTUS (aucun ne sera modifié).
SELECT source, COUNT(*) FROM plant_molecules GROUP BY source ORDER BY COUNT(*) DESC LIMIT 20;

-- L3.4 Les fiches dont le DOI est déjà en base (A et B les relient au lieu d'en créer).
SELECT COUNT(*) AS fiches, COUNT(doi) AS avec_doi, COUNT(DISTINCT LOWER(doi)) AS doi_distincts FROM bibliography_entries;

-- L3.5 Après l'application de A : ce qui a été écrit, par lot.
SELECT lot_id, methode, statut, COUNT(*), SUM(couple_cree) AS couples_crees
  FROM litterature_liens GROUP BY lot_id, methode, statut ORDER BY lot_id;

-- L3.6 Les liens existants du 4 mars ne bougent pas : 11 151 lignes, dont 10 923 du 4 mars.
SELECT COUNT(*), SUM(DATE(created_at) = '2026-03-04') FROM bibliography_entity_links;
```
