# Rapport du lot D0 — protéger avant d'ouvrir

État au 09.12.2026. Branche `claude/ecstatic-thompson-un2jx4`, partie de `main` (`f87d792`, la fusion de la pull request #6). Le lot a été écrit le 08.12 sur ce `main` ; le 09.12, `main` a reçu le lot E (étapes 0 à 4, pull request #5, `b21db32`) et a été fusionné dans la branche. **Tous les chiffres « après » de ce rapport sont ceux du 09.12, mesurés après cette fusion** ; quand le chiffre du 08.12 diffère, il est donné à côté. Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus. `client/src/App.tsx` n'est touché que sur une ligne (la garde entoure le routeur) : aucune route ajoutée, déplacée ni retirée.

## L'essentiel

- **Sous `/admin`, plus rien ne s'ouvre sans session administrateur.** Le lot E a rangé les 131 pages d'administration sous `/admin` et mesuré que 93 d'entre elles affichaient leurs données sans session. Maintenant : 0 sur 131. Un compte ordinaire voit « Accès réservé » sur les 131. Une seule garde, sur le préfixe : elle a couvert les 48 pages arrivées avec le lot E sans une ligne de plus.
- **C'est le serveur qui protège.** 395 procédures passent en `adminProcedure` : 243 lectures publiques, 2 mutations publiques, 150 procédures à connexion seule. Une procédure réservée répond 401 sans session, 403 sans rôle administrateur.
- **Aucune procédure publique ne rend plus de donnée réservée**, à deux exceptions listées et tranchées le 09.12 : la note des tabacs (`internalNotes`, descriptive, elle reste publique) et la liste des échantillons de la fiche plante (gardée, sans ses champs de stock).
- **Aucune page publique ne reçoit de refus** : 264 pages publiques ouvertes sans session, 0 refus. Deux choses changent pour un visiteur : la cloche des notifications ne s'affiche plus que pour un administrateur, et l'onglet « Échantillons » de la fiche plante ne montre plus lot, quantités, emplacement ni prix.
- **Mutations publiques : 3, chacune justifiée.** Les deux autres (SPARQL) sont réservées. **Exports complets** (`importExport.*`, `export.*`) : tous réservés.
- **Deux correctifs de plus, demandés le 09.12, tests poussés d'abord** : après la connexion, `next` ne mène qu'à un chemin du même site ; `analytics.trackEvent` n'écrit plus qu'un `metadata` de 2 Ko au plus.
- **Ce qui reste ouvert est attribué** (section « Ce qui reste ouvert ») : les contacts de fournisseurs écrits en dur dans le client vont au lot V, et le site reste derrière la porte d'accès d'ici là ; les 366 lectures publiques sans appelant vont au lot C ; le nom de la colonne des notes de tabacs, au lot D.

## Avant / après

Site construit en mode autonome, base de test rechargée, Chromium. Trois états :

- **avant** : `main` du 08.12 (`f87d792`), sans ce lot ;
- **08.12** : ce lot seul, sur ce `main` (`d9d3dff`) ;
- **09.12** : sommet de la branche, après la fusion du lot E.

### Pages

| | Avant | 08.12 | 09.12 |
|---|---|---|---|
| Pages sous `/admin` (routes de `App.tsx`) | 83 | 83 | 131 |
| … ouvertes sans session (pas de renvoi à la connexion) | 82 | 0 | 0 |
| … qui reçoivent des données sans session | 72 | 0 | 0 |
| … ouvertes à un compte ordinaire (sans « Accès réservé ») | 83 | 0 | 0 |
| … fermées à un administrateur | 0 | 0 | 0 |
| Pages rangées « admin » par le plan du site, encore à une adresse publique | 60 | 60 | 0 |
| … qui reçoivent un refus, puis renvoient à la connexion (≈ 8 s) | non mesuré | 36 | — |
| Pages publiques ouvertes sans session | 326 | 326 | 264 |
| … qui reçoivent un refus (401 ou 403) | 1 (`/historique-formules`, historique personnel) | 1, la même | 1, la même, laissée et listée |

Le lot E, de son côté, a ouvert sans session les 131 pages de la rubrique « admin » après les avoir rangées sous `/admin` (`docs/RAPPORT-LOT-E.md`, annexe, relevé du 06.12) : **93 affichaient leurs données**. Sur le même périmètre, la garde en laisse 0. Le nombre de pages baisse (471 pages hors redirections le 08.12, 397 le 09.12) parce que le lot E a remplacé les doublons par des redirections.

### Procédures

Ces chiffres sont les mêmes le 08.12 et le 09.12 : le lot E ne change aucune procédure.

| | Avant | Après |
|---|---|---|
| Procédures | 1 489 | 1 489 |
| Lectures publiques | 956 | 713 |
| Lectures à connexion seule | 31 | 13 |
| Lectures réservées à l'administration | 34 | 295 |
| Mutations publiques | 5 | 3 |
| Mutations à connexion seule | 317 | 185 |
| Mutations réservées à l'administration | 146 | 280 |
| Procédures appelées seulement par des pages d'administration, et pas réservées | 375 | 0 |
| Procédures `importExport.*` et `export.*` non réservées | 6 sur 17 | 0 |

Lectures publiques, selon les pages qui les appellent (`docs/admin/procedures-publiques.tsv`) :

| Appelée par | Avant | 08.12 | 09.12 |
|---|---|---|---|
| des pages publiques seulement | 293 | 291 | 292 |
| des pages publiques et des pages d'administration | 56 | 52 | 51 |
| des pages d'administration seulement | 223 | 0 | 0 |
| aucune page | 384 | 370 | 370 |

### Champs sensibles

Mesure : chaque lecture publique est appelée sans session sur la base de test, où chaque table a des lignes. La réponse est fouillée par nom de champ et par valeur semée ; les tables lues sont relevées dans le journal général de MySQL.

| | Avant | Après |
|---|---|---|
| Lectures publiques qui rendent un champ sensible | 31 | 9, toutes listées (note des tabacs) |
| Lectures publiques qui lisent une table réservée | 36 | 2, listées (échantillons de la fiche plante) |
| Champs sensibles distincts rendus | 31 | 1 (`internal_notes`) |
| … dont fournisseurs : courriel, téléphone, personne de contact, conditions de paiement, prix | 4 procédures chacun | 0 |

Avant, par table réservée lue : `extended_suppliers` 10 procédures, `plant_samples` 6, `analytics_events` 5, `inventory_entries` 3, `classification_snapshots` 3, `classification_reviews` 3, `plant_contributions` 2, `modification_history` 2, `notifications` 1, `molecule_contributions` 1, `extended_supplier_materials` 1.

Lectures à connexion seule : les 13 qui restent sont appelées de même, par un compte ordinaire. Aucune ne rend un champ sensible ni ne lit une table réservée ; trois sont personnelles (`formulas.getHistory`, `moleculeNotes.listMine`, `sharedCollections.listMine`), les dix autres n'ont pas d'appelant dans le client. Le test le vérifie désormais (`server/champs-sensibles.test.ts`).

## Ce qui change pour qui

| Qui | Ce qui change |
|---|---|
| Visiteur sans session | `/admin/*` : renvoi à la connexion. La cloche des notifications n'est plus affichée. Fiche plante, onglet « Échantillons » : plus de lot, de quantités, d'emplacement, de conditions de stockage, de prix ni de fournisseur. |
| Compte ordinaire (mode Manus seulement : en mode autonome, la seule connexion est celle de l'administrateur) | `/admin/*` : page « Accès réservé ». Les 150 procédures à connexion seule des pages d'administration lui répondent 403 : imports, enrichissements, validations, éditions faites depuis l'administration. |
| Administrateur | Rien. La réponse des procédures mixtes est entière pour lui. |

## Les décisions prises

1. **Ce qu'est une page d'administration.** Une page sous `/admin`, ou une page que `docs/plan-du-site.tsv` range dans la rubrique « admin ». La garde du navigateur ne vise que le préfixe, comme demandé. Le classement des procédures comptait aussi les 60 pages que le plan rangeait « admin » à une adresse publique : sans cela, leurs procédures (fournisseurs, stock, journaux) seraient restées publiques jusqu'à la fusion du lot E. Depuis cette fusion, les deux définitions désignent les mêmes 131 pages.
2. **Connexion seule ne suffit pas.** Une procédure à connexion seule (`protectedProcedure`) appelée seulement par des pages d'administration devient `adminProcedure`, lecture ou écriture : 150 procédures. En mode Manus, toute personne qui se connecte au portail obtient un compte ordinaire.
3. **Lectures que personne n'appelle.** Réservées seulement si elles rendaient un champ sensible ou lisaient une table réservée : 15. Les autres restent publiques : 370, dont 366 ne rendent rien de réservé et 4 rendent la note des tabacs (points 4 et 5 de « Ce qui reste ouvert »).
4. **Procédures mixtes.** Gardées publiques ; la réponse perd ses champs réservés hors administration (`publicView`, `server/_core/publicView.ts`). Deux procédures : `plantSamples.getByPlant`, `plantStatistics.getPlantWithDetails`.
5. **Notifications.** `notifications.list` était appelée par la cloche, sur des pages publiques. Les notifications sont dans la liste des données sensibles du brief : la procédure est réservée et la cloche ne s'affiche plus que pour un administrateur.
6. **Tables ajoutées de mon chef aux tables réservées** : `gestion_agenda`, `gestion_budget`, `gestion_mentorat`. Aucune procédure publique ne les lit ; elles sont là pour que cela reste vrai.
7. **Page « Accès réservé ».** Rendue sur place par la garde, sans route propre : rien à déclarer dans `App.tsx`, ni dans le plan du lot E.

## Mutations publiques (étape 5)

Le relevé du 29.11 en comptait 5.

| Mutation | Décision | Raison |
|---|---|---|
| `auth.logout` | Publique | Efface le cookie de session de celui qui l'appelle. Rien d'autre n'est écrit. |
| `analytics.trackEvent` | Publique | Compte une consultation (fiche vue, recherche) depuis les pages publiques : c'est le visiteur anonyme qu'elle compte. Écrit une ligne dans `analytics_events`, bornée depuis le 09.12 : `metadata` de 2 Ko au plus, objet ou texte ; `entityType` de 50 caractères ; `entityId` entier. |
| `formulation.calculateDilution` | Publique | Calcul pur, sans lecture ni écriture en base ; mutation par sa forme seulement. |
| `sparql.europeanaQuery` | **Réservée** | Appelée par trois pages d'administration seulement ; envoie une requête libre à Europeana. |
| `sparql.internalQuery` | **Réservée** | Mêmes pages ; exécute une requête libre et écrit dans un cache. |

La connexion elle-même (`POST /api/auth/login`, mode autonome) n'est pas une procédure tRPC : elle reste ouverte, par nature. Le test `server/acces-reserve.test.ts` échoue sur toute mutation publique absente de `MUTATIONS_PUBLIQUES`.

## Exports complets (étape 6)

Les 17 procédures `importExport.*` et `export.*` sont réservées. Avant : les 11 exports proprement dits l'étaient déjà (lot B) ; restaient 4 lectures publiques (`downloadTemplateCSV`, `downloadTemplateJSON`, `listTemplates`, `getStats`) et 2 écritures à connexion seule (`importData`, `linkMoleculesToPlants`). Les pages qui les appellent sont toutes des pages d'administration : aucune page publique ne perd un export. Le lot C les remplacera par des fichiers publics datés.

## Ce qui est fait, commit par commit

| Commit | Objet | Vérification |
|---|---|---|
| `56f4cce` | L'appel minimal des procédures (`server/test-support/appel-procedures.ts`) sort du test de fumée pour servir aux nouveaux tests. | `pnpm test:smoke` : vert, mêmes 956 procédures. |
| `a4abb0e` | **Étape 1.** Inventaire avant tout correctif : `docs/admin/procedures-publiques.tsv`, `tools/inventaire-procedures.ts`, lecture du client (`appels-client.ts`), listes des tables réservées et des champs sensibles, mesure d'exposition. | Inventaire produit. **Poussé sans relancer `pnpm test` en entier** : un test de règle échouait (voir `c887d20`). |
| `c12209e` | **Étape 2.** Les tests, avant les correctifs : `server/acces-reserve.test.ts`, `server/champs-sensibles.test.ts`, `server/garde-admin.test.ts`, `shared/adminAddress.ts`. | Rouges comme attendu : 372 procédures à réserver (375 une fois corrigée la lecture des routes déclarées deux fois, `1e6b512`), 31 + 36 expositions, 82 pages ouvertes. Intégration continue rouge sur ce commit, voulu (règle 9). |
| `c887d20` | Deux aides de test respectent les règles du dépôt : connexion rendue dans un `finally`, délai sur un `fetch`. | `server/pool-release.test.ts` et `server/outbound-timeouts.test.ts` : verts. |
| `1e6b512` | **Étape 3.** `AdminGate`, la page « Accès réservé », une ligne dans `App.tsx`. | `garde-admin` : 0 page ouverte sans session, 83 « Accès réservé ». |
| `d52eba6` | **Étape 4.** `adminProcedure` : 401 sans session, 403 sans rôle. | `acces-reserve` : le test 401/403 passe sur toutes les procédures réservées. |
| `6055e0b` | **Étapes 4 à 6.** 391 procédures en `adminProcedure` (`tools/reserver-procedures.ts`) ; cloche des notifications ; tests existants alignés. | `pnpm test` : 127 fichiers, 1 732 tests verts. `acces-reserve` : 13/13. |
| `05c4405` | **Étape 4.** Procédures mixtes : `publicView`, fiche plante ; 4 dernières procédures réservées ; listes d'exceptions. | `pnpm test:smoke` : 4 fichiers, 30 tests verts. `server/public-view.test.ts` : 3/3. |
| `468520d` | Inventaire d'après ; nouvelle valeur « exception listée ». | 713 lectures publiques, 0 « à réserver », 0 « à nettoyer ». |
| `325d53a` | Tests d'intégration alignés sur les nouveaux refus (4 fichiers, 15 tests) ; garde-fou : mesure des 60 pages du plan encore à une adresse publique. | Intégration : mêmes 134 échecs que `main`, aucun nouveau. `garde-admin` : 6 tests verts ; `champs-sensibles` : 5 tests verts. |
| `d9d3dff` | Ce rapport (version du 08.12), `CLAUDE.md`. | Intégration continue : tous les contrôles verts. |
| `f264ecc` | **09.12.** Fusion de `main` (lot E, étapes 0 à 4). Deux conflits, `package.json` et `CLAUDE.md`, résolus en gardant les deux côtés. | `pnpm test` : 131 fichiers verts sur l'arbre fusionné, sans rien retoucher. |
| `5089a10` | Deux tests, avant leurs correctifs : `server/login-next.test.ts`, `server/analytics-track-event.test.ts`. La règle de `next` sort de `Login.tsx` sans changer (`shared/safeNextPath.ts`) pour être testée. | Rouges comme attendu : 3 tests sur `next`, 13 sur `trackEvent`. Poussé rouge, voulu (règle 9). |
| `34daa09` | `next` ne mène qu'à un chemin du même site : adresse absolue, « // », barre inverse, caractères de contrôle et espaces sont refusés ; l'adresse est résolue comme le fait le navigateur et doit rester sur le site. | `login-next` : 8/8. |
| `1a8a104` | `analytics.trackEvent` : `metadata` objet ou texte de 2 Ko au plus (en octets), `entityType` de 50 caractères, `entityId` entier dans sa colonne ; le reste est refusé avant toute écriture. | `analytics-track-event` : 21/21, dont les six formes d'appel du site, inchangées. |
| `066a1b5` | Garde-fou : connexion par le formulaire, dans Chromium, avec cinq valeurs de `next`. | `garde-admin` : 7 tests verts. |
| `ff295a1` | Inventaire rejoué après la fusion. | 713 lectures publiques ; 397 pages, 131 d'administration, toutes sous `/admin`. |
| ce commit | Ce rapport mis à jour : chiffres du 09.12, réponses de Cowork, décisions. | — |

## Résultat de chaque vérification

Au sommet de la branche, le 09.12, après la fusion du lot E, dans cet environnement (MySQL 8 en conteneur, base de test rechargée, Chromium).

| Vérification | Résultat |
|---|---|
| `pnpm test` | 133 fichiers, 1 808 tests verts, 1 ignoré (comme sur `main`). |
| `pnpm check` | Aucune erreur. |
| `pnpm build:standalone` | Construit. |
| `pnpm build` (mode Manus) | Construit. |
| `pnpm test:smoke` (fumée, corrections du lot B, pages du lot E0, champs sensibles) | 4 fichiers, 31 tests verts : 713 lectures publiques appelées, aucune erreur serveur, aucun champ sensible, aucune table réservée hors exceptions. |
| `pnpm test:standalone` (garde-fou autonome, puis garde de l'administration) | 2 fichiers, 123 tests verts. Garde : 131 pages `/admin`, 0 ouverte sans session, 0 qui reçoit des données, 0 sans « Accès réservé » pour un compte ordinaire, 0 fermée à l'administrateur ; 0 page d'administration à une adresse publique ; 264 pages publiques, 0 refus ; connexion par le formulaire, `next` reste sur le site. |
| `pnpm test:integration` (hors les suites ci-dessus) | 134 échecs sur 610, **les mêmes que sur `main`** (`b21db32`) : ces tests attendent les données réelles (« au moins 30 sources »). Aucun échec nouveau ; les 15 tests que les nouveaux refus cassaient sont alignés. |
| `pnpm inventaire:procedures` | Rejoué : 713 lectures publiques, 9 + 2 exceptions listées. |
| Intégration continue, version du 08.12 (`d9d3dff`) | Tous les contrôles verts, vérifiés aussi par Cowork. |

## Ce qui n'a pas pu être vérifié

1. **Le mode Manus, dans un navigateur.** La garde passe par `useAuth` et `getLoginUrl()`, communs aux deux modes, et `pnpm build` construit. Mais le renvoi au portail Manus et le retour après connexion ne se testent pas sans service Manus. Le garde-fou ne tourne qu'en mode autonome.
2. **Les données réelles.** La mesure d'exposition se fait sur la base de test. Une procédure qui ne rend un champ sensible que pour certaines lignes (un JSON libre, par exemple) n'est pas vue. D'où les requêtes ci-dessous.
3. **Les arguments.** Chaque procédure est appelée avec un argument minimal. 5 lectures publiques répondent « ligne introuvable », 10 dépendent d'une source externe coupée, 1 n'a reçu aucun argument valide : leur réponse n'a pas été lue. Elles sont marquées dans la colonne `mesure` de l'inventaire.
4. ~~Les 131 pages du lot E.~~ **Vérifié le 09.12.** Le lot E est fusionné dans la branche ; `pnpm test:standalone` a relu `App.tsx` et ouvert les 131 pages sous `/admin` avec les trois visiteurs, sans qu'une ligne de la garde ni du test ait changé.
5. **L'appel écrit en dur.** La lecture du client reconnaît `trpc.a.b.useQuery`, `utils.a.b`, et les adresses `/api/trpc/…` écrites en dur. Un appel construit autrement lui échapperait ; je n'en ai pas trouvé.

## Ce qui reste ouvert

Chaque point porte la décision du 09.12.

1. **Contacts de fournisseurs écrits en dur dans le client.** Courriels : `RecetteColombie.tsx` (17), `SourcingFrance.tsx` (4), `SourcingInde.tsx` (4), `SourcingMadagascar.tsx` (4), `SourcingColombie.tsx` (2). Téléphones : `SourcingFrance.tsx` (4), `SourcingInde.tsx` (4), `SourcingColombie.tsx` (2). Les pages de sourcing sont maintenant sous `/admin` ; `/recette/colombie/:id` est une page publique, et elle affiche le contact de ses fournisseurs. Ces données ne passent par aucune procédure : elles sont dans le code du site, que tout navigateur télécharge, même pour une page gardée. **Décision : pas dans ce lot.** Le lot V (« dire vrai ») les sortira du code et les rangera en base derrière une procédure réservée, avec un script de `deploy/` (`--liste` puis `--appliquer`) ; il retirera aussi les « partenaires » sans source des pages Sourcing. **Le site reste derrière la porte d'accès d'ici là.**
2. **Les pages d'administration encore à une adresse publique.** Elles étaient 60 le 08.12 ; 36 renvoyaient le visiteur à la connexion après huit secondes environ. **Réglé le 09.12 par la fusion du lot E** : il n'en reste aucune, les 131 pages d'administration sont sous `/admin` et passent par la garde. Le garde-fou continue de relever ce cas à chaque lancement : une page que le plan rangerait « admin » sans la déplacer y paraîtrait.
3. **Comptes ordinaires en mode Manus.** Un compte au rôle `user` reçoit « Accès réservé » sous `/admin`. **Décision : rien à faire.** La copie de la vraie base compte 2 comptes `admin` et 6 comptes `user` ; sur Render, en mode autonome, seul l'administrateur local se connecte.
4. **366 lectures publiques sans appelant.** Elles ne rendent aucun champ sensible sur la base de test. **Décision : au lot C**, qui ouvrira ce qui doit l'être et réservera le reste. Liste : `appelee_par = aucune` et `acces = publique` dans l'inventaire.
5. **`tabacs.internalNotes`.** Neuf procédures publiques la rendent et les pages des tabacs l'affichent. **Décision : publique.** Sur la vraie base, 25 tabacs sur 38 ont une note, et elles sont descriptives. Les neuf exceptions restent dans `CHAMPS_PERMIS` ; le changement de nom de la colonne ira au lot D.
6. **Chercheurs.** `research.getResearchers` fait `SELECT * FROM researchers`, qui contient une colonne `email`. Elle ne rend aujourd'hui qu'une liste vide, par un défaut connu (elle prend la première ligne pour la liste : `CLAUDE.md`, « Ce que rend la base »). **Décision : rien à faire aujourd'hui.** La vraie base compte 11 chercheurs et aucun courriel ; le jour où le défaut sera corrigé, `server/champs-sensibles.test.ts` échouera et il faudra trancher.
7. **Fiche plante.** L'onglet « Échantillons » garde identifiant, partie de la plante, état, année, qualité. **Décision : laissé tel quel.** `plant_samples` est vide sur la vraie base : l'onglet ne montre rien.

## Relevé hors périmètre

Relevés en chemin. Deux ont été corrigés le 09.12, à la demande ; les autres ne le sont pas.

1. ~~`Login.tsx` accepte tout `next` qui commence par `/` : `//exemple.test` y passe, donc un renvoi vers un autre site après connexion.~~ **Corrigé le 09.12** (`34daa09`, test `server/login-next.test.ts`, et dans Chromium par le garde-fou).
2. **Écritures à connexion seule sur des pages publiques** : 185 mutations restent ouvertes à tout compte connecté : une page publique les appelle (`rawMaterials.update`, `researchAxes.delete`, par exemple), ou aucune page. En mode autonome, seul l'administrateur se connecte ; en mode Manus, tout compte du portail. À revoir avec le lot D.
3. ~~`analytics.trackEvent` accepte un champ `metadata` sans forme ni taille (`z.unknown()`, corps jusqu'à 50 Mo) : un visiteur peut remplir `analytics_events`.~~ **Corrigé le 09.12** (`1a8a104`, test `server/analytics-track-event.test.ts`). Reste vrai : chaque appel écrit une ligne ; c'est le limiteur de débit (300 appels par quart d'heure et par adresse) qui borne leur nombre, et la limite de 50 Mo du corps de requête vaut toujours pour tout le serveur.
4. **Procédures publiques qui déclenchent un appel sortant** à chaque appel (`bibliography.searchEuropePMC`, `searchOpenAlex`, etc.) : à borner avant l'ouverture, avec le lot C.
5. **Appels du client à des procédures qui n'existent pas** : `ExportBibliographique.tsx:44` (`bibliography.generateBulkCitations`), `ImportCSV.tsx:21-22` (`importMolecules`, `importPlants`).
6. ~~Routes déclarées deux fois dans `App.tsx` : `/inventaire` et `/ifra`.~~ Réglé par le lot E, qui a mis en commentaire la seconde déclaration de chacune.
7. **`ExtractionMethodsAdmin.tsx`** n'a pas de route.
8. **Deux lectures à connexion seule échouent** sur la base de test avec une erreur serveur : `extractionMethodsAdmin.getStats` (requête refusée) et `varietyGenealogyImport.getHistory`. Le test de fumée ne couvre que les lectures publiques ; elles n'ont pas d'appelant dans le client.
9. **`pnpm test:integration`** : 134 tests échouent sur la base de test, sur `main` comme ici, parce qu'ils attendent les données réelles.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule. Aucune ne rend un courriel ni un téléphone. Rejouées sur la base de test : elles s'exécutent toutes.

**Rejouées par Cowork sur la copie de la vraie base, le 09.12** (lecture seule) :

| Requête | Réponse | Conséquence |
|---|---|---|
| 1. Comptes | 2 comptes `admin` (1 local, celui de Render ; 1 Google, de l'époque Manus) ; 6 comptes `user` (courriel 2, Google 3, Apple 1) | Sur Render, seul l'administrateur local se connecte : aucun compte ne perd un accès dont il se servait. |
| 2. Fournisseurs | `extended_suppliers` : 26 lignes, 0 courriel, 0 téléphone, 11 personnes de contact. `verified_suppliers` : 0 ligne | Les 11 personnes de contact sont derrière des procédures réservées. Les courriels et téléphones de fournisseurs ne sont pas en base : ils sont dans le code du client (point ouvert 1). |
| 3. Note des tabacs | 25 notes sur 38, descriptives (« Tabac oriental bulgare de haute qualité. Profil floral et miellé… ») | Elles restent publiques. |
| 4. Échantillons | `plant_samples` : 0 ligne | L'onglet « Échantillons » ne montre rien ; laissé tel quel. |
| 5. Chercheurs | 11 lignes, 0 courriel | Rien à protéger aujourd'hui ; le test veille. |
| 6. Notifications et contributions | 4 notifications ; 0 contribution de plante, 0 de molécule | Les 4 notifications ne sont plus lisibles que par un administrateur. |

Les requêtes d'origine, pour les rejouer plus tard :

```sql
-- 1. Qui peut entrer dans l'administration, et qui n'y entre plus.
SELECT role, loginMethod, COUNT(*) AS comptes, MAX(lastSignedIn) AS derniere_connexion
FROM users GROUP BY role, loginMethod;
-- Attendu : au moins un compte « admin ». Tout compte « user » actif qui
-- travaillait dans l'administration doit passer « admin » avant l'ouverture.

-- 2. Ce que les procédures réservées protègent : y a-t-il des données ?
SELECT 'extended_suppliers' AS t, COUNT(*) AS lignes,
       SUM(email IS NOT NULL AND email <> '') AS avec_courriel,
       SUM(phone IS NOT NULL AND phone <> '') AS avec_telephone,
       SUM(contact_person IS NOT NULL AND contact_person <> '') AS avec_contact
FROM extended_suppliers
UNION ALL
SELECT 'verified_suppliers', COUNT(*),
       SUM(email IS NOT NULL AND email <> ''),
       SUM(phone IS NOT NULL AND phone <> ''),
       SUM(contact_person IS NOT NULL AND contact_person <> '')
FROM verified_suppliers;

-- 3. La note des tabacs : descriptive ou interne ? (point ouvert 5)
SELECT COUNT(*) AS tabacs,
       SUM(internalNotes IS NOT NULL AND internalNotes <> '') AS avec_note
FROM tabacs;
SELECT id, LEFT(internalNotes, 200) AS debut
FROM tabacs WHERE internalNotes IS NOT NULL AND internalNotes <> '' LIMIT 20;

-- 4. Échantillons : combien de fiches plante publiques en montrent ? (point ouvert 7)
SELECT COUNT(*) AS echantillons, COUNT(DISTINCT plant_id) AS plantes FROM plant_samples;

-- 5. Chercheurs : y a-t-il des courriels à protéger ? (point ouvert 6)
SELECT COUNT(*) AS chercheurs, SUM(email IS NOT NULL AND email <> '') AS avec_courriel
FROM researchers;

-- 6. Notifications et contributions en attente : ce que la cloche et les
--    pages publiques ne montrent plus.
SELECT 'notifications' AS t, COUNT(*) AS lignes FROM notifications
UNION ALL SELECT 'plant_contributions', COUNT(*) FROM plant_contributions
UNION ALL SELECT 'molecule_contributions', COUNT(*) FROM molecule_contributions;
```

Et, sur une copie du site branchée à cette copie de la base, sans session :

```bash
# Chaque appel doit répondre 401.
curl -s -o /dev/null -w '%{http_code}\n' 'https://<copie>/api/trpc/extendedSuppliers.getAll'
curl -s -o /dev/null -w '%{http_code}\n' 'https://<copie>/api/trpc/importExport.exportMoleculesCSV'
curl -s -o /dev/null -w '%{http_code}\n' 'https://<copie>/api/trpc/notifications.list?input=%7B%22json%22%3A%7B%22limit%22%3A20%7D%7D'
# /healthz doit répondre 200.
curl -s -o /dev/null -w '%{http_code}\n' 'https://<copie>/healthz'
```

Puis, sur la base de test, l'inventaire complet : `pnpm test:db:load && pnpm inventaire:procedures`.

## Annexe — procédures changées (395)

Toutes passent en `adminProcedure`. ✎ : écriture (mutation). ◐ : était à connexion seule ; sans marque : était publique.

| Routeur | Nombre | Procédures |
|---|---|---|
| `admin` | 3 | `enrichMoleculeData` ✎ ◐, `getBundleStats`, `getStats` |
| `ai` | 4 | `classifyAllUnclassified` ✎ ◐, `classifyMoleculesBatchEnhanced` ✎ ◐, `getUnclassifiedMoleculesWithPlants`, `getUnclassifiedStats` |
| `aiEnrichMolecule` | 1 | `enrich` ✎ ◐ |
| `analytics` | 6 | `getActivityTimeline`, `getDashboardStats`, `getMostViewedMolecules`, `getMostViewedRecipes`, `getPopularSearches`, `getStatistics` |
| `apiCoverage` | 2 | `getGenraCoverage`, `getGlobalCoverage` |
| `apiEnrichments` | 5 | `autoEnrich` ✎ ◐, `getEnrichments` ◐, `removeEnrichment` ✎ ◐, `saveEnrichment` ✎ ◐, `searchPlants` ◐ |
| `batchImport` | 3 | `getCsvTemplate`, `importZip` ✎ ◐, `validateCsv` ✎ ◐ |
| `bibliography` | 16 | `create` ✎ ◐, `delete` ✎ ◐, `exportAPA`, `getByRecette`, `getLinkStats`, `getLinkedAxes`, `importBibTeX` ✎ ◐, `importCSV` ✎ ◐, `linkToMolecule` ✎ ◐, `linkToPlant` ✎ ◐, `linkToRecette` ✎ ◐, `linkToTerroir` ✎ ◐, `search`, `searchEuropePMC`, `searchSemanticScholar`, `update` ✎ ◐ |
| `chemicalFamilies` | 3 | `getForMolecule`, `linkMolecule` ✎ ◐, `unlinkMolecule` ✎ ◐ |
| `cigarilloMoleculeLinks` | 4 | `create` ✎ ◐, `delete` ✎ ◐, `list`, `stats` |
| `cinemaSmellscapes` | 11 | `executeFreeSparql`, `getFilmDetails`, `getPrebuiltQueries`, `list`, `remove` ✎ ◐, `save` ✎ ◐, `searchFilmsByDirector`, `searchFilmsByLocation`, `searchFilmsByOlfactoryTheme`, `stats`, `updateNotes` ✎ ◐ |
| `classificationReviews` | 7 | `approve` ✎ ◐, `getById`, `getPending`, `getStats`, `modifyAndApply` ✎ ◐, `reject` ✎ ◐, `skip` ✎ ◐ |
| `coconut` | 2 | `getEnrichmentStats`, `getUnenriched` |
| `coconutEnrichment` | 1 | `getStats` |
| `completude` | 4 | `globalStats` ◐, `plants` ◐, `rawMaterials` ◐, `terroirs` ◐ |
| `contributor` | 11 | `checkLinkExists`, `createPlantMoleculeLink` ✎ ◐, `deletePlantMoleculeLink` ✎ ◐, `findMoleculeDuplicates`, `findPlantDuplicates`, `getAllPlantMoleculeLinks`, `getEnrichmentStats`, `getOrphanMolecules`, `getOrphanPlants`, `getPlantMoleculeStats`, `searchMolecules` |
| `crossref` | 2 | `batchFetchCitations` ✎ ◐, `getCitationStats` |
| `dataCleanup` | 12 | `analyzeDuplicates`, `analyzeLinkCoverage`, `deleteMisclassified` ✎ ◐, `executeEnrichFormulas` ✎ ◐, `executeMergeDuplicates` ✎ ◐, `getMisclassifiedMolecules`, `getMoleculesWithoutPlants`, `getMoleculesWithoutRecettes`, `getPlantsWithoutMolecules`, `previewEnrichFormulas`, `reclassifyAllBatch` ✎ ◐, `reclassifyToRawMaterial` ✎ ◐ |
| `dataQuality` | 1 | `getMetrics` |
| `descriptorLinks` | 7 | `getIntegrityReport` ◐, `getMoleculesByDescriptor`, `getPlantsByDescriptor`, `linkMoleculeToDescriptor` ✎ ◐, `linkPlantToDescriptor` ✎ ◐, `unlinkMoleculeFromDescriptor` ✎ ◐, `unlinkPlantFromDescriptor` ✎ ◐ |
| `duplicates` | 4 | `analyzeMolecules`, `analyzePlants`, `getMoleculeDuplicateDetails`, `getPlantDuplicateDetails` |
| `europeana` | 7 | `enrichPlantQidBatch`, `getAnnotations`, `iiifFullTextSearch`, `saveQidBatch` ✎ ◐, `searchAnnotations`, `stats`, `thematicSearch` |
| `europeanaBookmarks` | 5 | `isBookmarked`, `list`, `remove` ✎ ◐, `save` ✎ ◐, `stats` |
| `extendedSuppliers` | 6 | `getAll`, `getByCategory`, `getByCountry`, `getById`, `getCannabisSuppliers`, `getTabacSuppliers` |
| `gallery` | 1 | `getStats` |
| `gbif` | 2 | `getPlantsToEnrich`, `getStats` |
| `gbifEnrichment` | 2 | `getStats`, `searchSpecies` |
| `gcmsImport` | 5 | `importBatch` ✎ ◐, `importFromCsv` ✎ ◐, `preview` ✎ ◐, `searchMolecule` ◐, `searchPlant` ◐ |
| `geographicOrigins` | 1 | `geocodeBatch` ✎ ◐ |
| `ghostVarieties` | 2 | `create` ✎ ◐, `getById` |
| `ghostVarietyExtended` | 2 | `getMoleculesForLinking`, `getPlantsForLinking` |
| `ghostVarietyLinks.images` | 1 | `upload` ✎ ◐ |
| `goodscents` | 3 | `getCoverageStats`, `getTopDescriptors`, `importBatch` ✎ ◐ |
| `history` | 2 | `getByEntity`, `getRecent` |
| `ifra` | 2 | `getMoleculesByStatus`, `getStats` |
| `importExport` | 6 | `downloadTemplateCSV`, `downloadTemplateJSON`, `getStats`, `importData` ✎ ◐, `linkMoleculesToPlants` ✎ ◐, `listTemplates` |
| `iucnEnrichment` | 1 | `getStats` |
| `knapsack` | 2 | `enrichBatch` ✎ ◐, `getStats` |
| `laboratoire` | 3 | `getById`, `getFiltered`, `list` |
| `leafEconomies` | 1 | `uploadImage` ✎ ◐ |
| `linkingCoverage` | 5 | `executeAutoLink` ✎ ◐, `executePlantMoleculeAutoLink` ✎ ◐, `getStats`, `previewAutoLink` ◐, `previewPlantMoleculeAutoLink` ◐ |
| `lotus` | 1 | `getStats` |
| `lotusEnrichment` | 2 | `getGenusSpecies`, `getStats` |
| `moleculeContributions` | 3 | `getAll` ◐, `getByMolecule`, `review` ✎ ◐ |
| `moleculeManager` | 10 | `addPlantMoleculeRelation` ✎ ◐, `getCategoryDistribution`, `getDataQualityStats`, `getDuplicateGroups`, `getMalformedPlants`, `getPlantMoleculeRelations`, `getStats`, `mergeAllDuplicates` ✎ ◐, `mergeDuplicates` ✎ ◐, `removePlantMoleculeRelation` ✎ ◐ |
| `molecules` | 13 | `bulkImportRecettes` ✎ ◐, `createMultipleRecettes` ✎ ◐, `enrichBatchChEBIServer` ✎ ◐, `enrichBatchPubChemServer` ✎ ◐, `enrichFromChEBI` ✎ ◐, `getAllRecetteRelationsWithNames`, `getBatchEnrichStats`, `getByRecette`, `getEnrichmentStats`, `getForBatchEnrich`, `getRecetteSuggestions`, `getUnenriched`, `getUnenrichedForChEBI` |
| `moleculesAdmin` | 5 | `delete` ✎ ◐, `enrichFromWikidata` ✎ ◐, `getDeletionImpact`, `getFullById`, `updateFields` ✎ ◐ |
| `moleculesQid` | 6 | `applyBatchQid` ✎ ◐, `applyMoleculeQid` ✎ ◐, `batchValidateQids`, `getMoleculesWithoutQid`, `getQidCoverageStats`, `searchMoleculeQidWikidata` |
| `ncbiTaxonomy` | 3 | `getLineage`, `getStatus`, `searchByName` |
| `notifications` | 4 | `delete` ✎ ◐, `list`, `markAllAsRead` ✎ ◐, `markAsRead` ✎ ◐ |
| `olfactiveEmissions` | 3 | `create` ✎ ◐, `getStats`, `importFromCsv` ✎ ◐ |
| `olfactiveExperiences` | 3 | `create` ✎ ◐, `getStats`, `list` |
| `orphanMolecules` | 3 | `batchClassify` ✎ ◐, `getStats`, `list` |
| `phyloBatch` | 2 | `getCoverageReport`, `getGenera` |
| `plantContributions` | 5 | `approve` ✎ ◐, `getAll` ◐, `getByPlant`, `getStats`, `reject` ✎ ◐ |
| `plantMoleculeLinks` | 1 | `getByPlantWithDetails` |
| `plantSamples` | 2 | `getAll`, `getById` |
| `plantStatistics` | 2 | `getOverview`, `search` |
| `plantTerroirs` | 8 | `bulkImport` ✎ ◐, `create` ✎ ◐, `createMultiple` ✎ ◐, `delete` ✎ ◐, `getAllWithNames`, `getAuditStats`, `getByPlant`, `getSuggestions` |
| `plants` | 3 | `getBatchEnrichStats`, `getById`, `getForBatchEnrich` |
| `plantsAdmin` | 8 | `delete` ✎ ◐, `enrichFromGBIF` ✎ ◐, `enrichFromWikidata` ✎ ◐, `getCoverageStats`, `getDeletionImpact`, `getFullById`, `listPaginated`, `updateFields` ✎ ◐ |
| `powoKew` | 2 | `getStatus`, `searchByName` |
| `predO3` | 2 | `getDescriptors`, `getStats` |
| `predO3Associations` | 5 | `getAllAssociations`, `getAssociationStats`, `getAssociationsByDescriptor`, `searchMoleculeInAssociations`, `searchPlantInAssociations` |
| `progressReports` | 4 | `createSnapshot` ✎ ◐, `getLatest`, `getReport`, `listSnapshots` |
| `pubchem` | 6 | `enrichBatch` ✎ ◐, `enrichBatchAuto` ✎ ◐, `enrichMolecule` ✎ ◐, `getAllMoleculesToEnrich`, `getEnrichmentStats`, `getMoleculesToEnrich` |
| `pubchemExtended` | 2 | `getCoverageStats`, `getMoleculesToEnrich` |
| `pubchemIupac` | 4 | `fetchAndUpdateIupac` ✎ ◐, `fetchBatchServer` ✎ ◐, `getIupacStats`, `getMissingIupac` |
| `pyrfume` | 7 | `getDatasets`, `getKnownDatasets`, `getStats`, `getUnmappedMolecules`, `runCidMatching` ✎ ◐, `searchByDescriptor`, `seedDatasets` ✎ ◐ |
| `rawMaterials` | 7 | `create` ✎ ◐, `getAllInventory`, `getBatchEnrichStats`, `getForBatchEnrich`, `getInventory`, `getInventoryStats`, `getThermalMatrix` |
| `recipeContributions` | 2 | `getAll` ◐, `review` ✎ ◐ |
| `referenceCitations` | 6 | `create` ✎ ◐, `delete` ✎ ◐, `getGraph`, `getStats`, `list`, `verify` ✎ ◐ |
| `referenceEntityLinks` | 8 | `applySuggestions` ✎ ◐, `bulkImportFromCSV` ✎ ◐, `delete` ✎ ◐, `getAll`, `getForReference`, `getStats`, `suggestLinks`, `update` ✎ ◐ |
| `smilesEnrichment` | 1 | `getSmilesStats` |
| `sparql` | 15 | `artworksBatch`, `artworksForMolecule`, `clearSparqlCache` ✎ ◐, `europeanaQuery` ✎, `europeanaTemplates`, `federatedEnrich`, `federatedOpenAlex`, `federatedWikidata`, `freeQuery` ✎ ◐, `getCacheStats`, `internalQuery` ✎, `moleculeWikidataInfo`, `noseStats`, `papersForMoleculeWithFallback`, `queryTemplates` |
| `sparqlQid` | 2 | `getQidCatalog`, `searchEntitiesWithQid` |
| `sparqlSaved` | 5 | `list`, `remove` ✎ ◐, `save` ✎ ◐, `stats`, `updateNotes` ✎ ◐ |
| `storylines` | 3 | `create` ✎ ◐, `delete` ✎ ◐, `getStats` |
| `suppliers` | 4 | `getAll`, `getById`, `getMaterials`, `getStats` |
| `taxonomyEnrichment` | 6 | `applyBatchTaxonomy` ✎ ◐, `applyTaxonomy` ✎ ◐, `enrichPlantTaxonomy`, `getPlantsWithoutFamily`, `getTaxonomyCoverageStats`, `runBatchEnrichment` |
| `territoriesAdmin` | 2 | `getAllTerritories`, `getGBIFTerritorySuggestions` |
| `terroirContributions` | 2 | `getAll` ◐, `review` ✎ ◐ |
| `tropicosEnrichment` | 6 | `batchSearchNames`, `getDistribution`, `getImages`, `getStats`, `getSynonyms`, `searchName` |
| `v3Migration` | 3 | `getMigrationStats`, `previewMigration`, `runMigration` ✎ ◐ |
| `validation` | 8 | `getPendingMolecules` ◐, `getPendingPlants` ◐, `getStats`, `notifyAdminPendingContributions` ✎ ◐, `rejectMolecule` ✎ ◐, `rejectPlant` ✎ ◐, `validateMolecule` ✎ ◐, `validatePlant` ✎ ◐ |
| `varietyGenealogyImport` | 3 | `getTemplate` ◐, `preview` ✎ ◐, `validate` ✎ ◐ |
| `varietyImages` | 9 | `bulkLinkPlants` ✎ ◐, `getAll`, `getStats`, `getTerroirsWithImages`, `importInatImage` ✎ ◐, `searchPlants`, `searchTerroirs`, `updateImagePlant` ✎ ◐, `verify` ✎ ◐ |
| `wikidata` | 9 | `clearMoleculeQid` ✎ ◐, `clearPlantQid` ✎ ◐, `getStats`, `listEnrichedMolecules`, `listEnrichedPlants`, `searchMolecule`, `searchPlant`, `setMoleculeQid` ✎ ◐, `setPlantQid` ✎ ◐ |
| `wikidataKg` | 1 | `getKGCoverageStats` |
| `wikidataPhylo` | 4 | `getChildTaxa`, `getChromosomeData`, `getFullPhyloProfile`, `getHybridParents` |
| `wikidataSync` | 1 | `getStats` |
| `wikimediaImages` | 1 | `getStats` |
