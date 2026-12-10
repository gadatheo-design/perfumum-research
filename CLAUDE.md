# PERFUMUM — consignes pour les sessions Claude Code

PERFUMUM est hébergé par Manus et doit pouvoir tourner ailleurs : un service web Docker (Render, Francfort) relié à une base MySQL 8 ou TiDB (TiDB Cloud Starter, Francfort). Le code doit rester utilisable sur tout hébergeur Docker.

État du chantier : `docs/RAPPORT-LOT-1.md`, puis un rapport par lot (`docs/RAPPORT-LOT-<x>.md`). Guide d'installation : `docs/DEPLOIEMENT.md`.

## Règles

1. **Pas de production.** Ne jamais se connecter à la base de production ni à un service Manus. Aucune donnée réelle n'est nécessaire : tests unitaires, base de test vide ou données synthétiques.
2. **Branche dédiée.** Partir de `main`, sur une branche dédiée au lot. Ne rien pousser sur `main` et ne pas fusionner soi-même la pull request.
3. **Le mode Manus continue de marcher.** `PERFUMUM_PLATFORM` garde `manus` comme valeur par défaut dans le code ; seul le Dockerfile de production choisit `standalone`. Toute nouveauté est inactive tant que sa variable n'est pas définie.
4. **Rien ne disparaît.** Ne supprimer aucune fonctionnalité ni aucune page. Une page cassée se répare ou se signale dans le rapport.
5. **Aucun secret.** Ni secret ni adresse de base réelle dans le dépôt ; les exemples de configuration prennent des valeurs fictives.
6. **Petits commits vérifiés.** Petits commits, messages en français, chacun avec sa raison. Tests et construction verts avant chaque poussée. Si une vérification ne peut pas tourner dans l'environnement, le dire dans le rapport plutôt que la contourner.
7. **Données : un script, une archive, aucune suppression.** Toute modification de données passe par un script dans `deploy/` : `--liste` par défaut (n'écrit rien), `--appliquer` pour écrire. Les valeurs d'origine sont copiées dans une table d'archive avant l'écriture. Rien n'est supprimé.
8. **Dire d'où vient une donnée.** L'interface distingue donnée importée, calculée, générée (IA) et validée.
9. **Le test d'abord.** Un test qui doit échouer avant un correctif est poussé avant ce correctif.
10. **Fin de lot.** Pull request en brouillon « Lot <x> — <titre> » et `docs/RAPPORT-LOT-<x>.md`. Le rapport donne, commit par commit, ce qui est fait, chaque vérification et son résultat, ce qui n'a pas pu être vérifié, ce qui reste ouvert, et les requêtes à rejouer sur une copie de la vraie base.
11. **Aucun lot sans brief.** Ne commencer aucun lot de la liste ci-dessous sans un brief écrit pour lui. Relever ce qu'on croise hors périmètre, sans corriger.

## Commandes

| Commande | Rôle |
|---|---|
| `pnpm install --frozen-lockfile` | Dépendances. pnpm **10.4.1** (champ `packageManager`). |
| `pnpm test` | Tests unitaires, sans base. |
| `pnpm test:integration` | Tests qui demandent une base de test peuplée (`DATABASE_URL`). |
| `pnpm check` | Types. Demande jusqu'à 8 Go de mémoire. |
| `pnpm build:standalone` | Construction en mode autonome. `pnpm build` : mode Manus. |
| `pnpm test:standalone` | Garde-fou : démarre le site construit en mode autonome sans variable Manus, appelle chaque procédure de lecture, rend chaque carte dans Chromium ; échoue si une requête part vers Manus. Puis la garde de l'administration : chaque page `/admin` sans session, avec un compte ordinaire, avec un administrateur, et chaque page publique sans session. Demande `DATABASE_URL` (base de test), `pnpm build:standalone` et Chromium. |
| `pnpm test:smoke` | Test de fumée de l'API et champs sensibles, sur la base de test (`DATABASE_URL`, compte `root`). |
| `pnpm inventaire:procedures` | Réécrit `docs/admin/procedures-publiques.tsv` (base de test). |
| `pnpm redirections` | Refait la table des redirections (`client/src/config/redirections.json`) à partir du plan du site et de `App.tsx`. `--verifier` n'écrit rien. |
| `pnpm rubriques` | Refait les pages de rubrique (`client/src/config/rubriques.json`) à partir du plan du site. `--verifier` n'écrit rien. |
| `python3 analyze-navigation.py` | Audit de navigation : routes, menu, liens cassés. |
| `docker build --platform linux/amd64 -t perfumum .` | Image de production. |

`server/scripts/` est perdu (jamais versionné, absent de l'espace Manus) : `serve-physical-tests.mjs`, `zenodo-olfactory-pilot.mjs`, `pred-o3-import.mjs`. Leurs commandes `pnpm` ont été retirées ; leur documentation est gardée, annotée. Les deux tests qui lisaient ces fichiers sont ignorés tant qu'ils sont absents. Ne pas réinventer ces scripts sans demande ; détail dans `docs/RAPPORT-LOT-1.md`.

## À savoir avant de modifier

- **Overrides pnpm.** pnpm 10.4.1 ignore ceux de `pnpm-workspace.yaml`. Ils sont dans `package.json` (`pnpm.overrides`) ; garder les deux listes identiques.
- **Tests avec base.** Une nouvelle suite qui interroge la base s'ajoute à `DB_DEPENDENT_TESTS` dans `vitest.config.ts`.
- **`LIMIT ?` interdit dans `.execute(`.** MySQL 8 le refuse. Utiliser `sqlInt()` (`server/db/sqlInt.ts`) ; `server/sql-limit-placeholder.test.ts` veille.
- **Connexions à la base.** Toujours `withMysqlConnection()` (qui rend la connexion même en cas d'erreur), `getMysqlConnection()` avec `finally`, ou `createAppPool()` (`server/db/mysqlPool.ts`) ; jamais `mysql.createPool` ni `createConnection` directement (un test veille). Pour du SQL brut sur l'instance Drizzle : `queryRows()` (`server/db/rawQuery.ts`), jamais `db.$client.promise()`, qui n'existe pas.
- **Porte d'accès** (`SITE_ACCESS_PASSWORD`, `server/_core/accessGate.ts`). Elle est montée avant toutes les routes ; `/healthz` est enregistré avant elle et doit le rester.
- **Fichiers.** Les adresses enregistrées sont relatives (`/files/<clé>`). Ne jamais écrire en dur une adresse du stockage Manus. Les 19 images de l'interface qui en venaient ont été retirées, pas recopiées : n'en réintroduire aucune (`server/client-assets.test.ts` veille).
- **Cartes.** Leaflet seulement, par `LeafletMap` (`client/src/components/LeafletMap.tsx`) et `client/src/lib/leafletHelpers.ts`. Le fond de carte ne s'écrit qu'à un endroit, `client/src/lib/mapTiles.ts` (OpenStreetMap par défaut, `VITE_MAP_TILES_URL` et `VITE_MAP_ATTRIBUTION` à la construction) ; l'attribution reste affichée. Une nouvelle page de carte s'ajoute à `MAP_PAGES` dans `server/standalone-garde-fou.test.ts`.
- **Lieux des cartes.** Trois cartes placent leurs marqueurs d'après un nom de lieu écrit dans la base : la table, ses synonymes et la recherche sont dans `client/src/lib/placeCoordinates.ts`. Une valeur nouvelle s'ajoute d'abord à `server/test-support/lieux-de-la-base.ts` (le test échoue), puis à la table. Le contour des zones se lit par `zoneRings()` (`client/src/lib/zoneCoordinates.ts`) : dans la forme `Polygon`, les paires de la base sont `[latitude, longitude]`, l'inverse de GeoJSON — ne pas les inverser tant que les données ne sont pas normalisées.
- **Géocodage.** Toujours `geocodePlace()` (`server/_core/geocoding.ts`) : c'est lui qui respecte la politique de Nominatim (une requête par seconde, User-Agent, 20 lieux au plus par appel).
- **Services externes.** Une procédure qui appelle `invokeLLM` commence par `assertLlmAvailable()` (`server/_core/aiAvailability.ts`) et s'ajoute à `server/test-support/ai-procedures.ts` ; un test veille. Un service absent répond `PRECONDITION_FAILED`, jamais une erreur 500 ; la page le dit avec `ServiceDisabledBanner`. État de chaque service : `/admin/services`.
- **Profil radar 50 × 6.** C'est la valeur par défaut de la colonne, pas une mesure : le traiter comme « non renseigné ».
- **Liens internes.** Toute adresse écrite en dur dans le menu (`navigationConfig.ts`), les visites guidées (`guidedTours.ts`, `GuidedNavigationContext.tsx`), `Sourcing.tsx` et `MatierePremierePage.tsx` doit mener à une route déclarée dans `App.tsx`, redirections suivies (`server/liens-internes.test.ts`, workflow `liens-internes.yml`). Pour retirer une entrée sans la perdre : la mettre en commentaire avec la date, les commentaires ne sont pas lus. Un fichier de plus à surveiller s'ajoute à `SOURCES`.
- **Plan du site.** `docs/plan-du-site.tsv` dit, adresse par adresse, ce que le site doit servir : page gardée, page renommée, adresse redirigée. `server/plan-du-site.test.ts` le rejoue contre `App.tsx`. Depuis l'étape 5 du lot E, les 481 lignes sont conformes : `docs/plan-du-site-ecarts.txt` est vide et doit le rester (`PLAN_DU_SITE_ECARTS=ecrire pnpm exec vitest run server/plan-du-site.test.ts` la refait, sans jamais y ajouter une adresse). Toute modification du tableur se dit dans le rapport, ligne par ligne.
- **Redirections.** Aucune ne s'écrit dans `App.tsx`. Une adresse qui ne fait plus que mener à une page se déclare dans le plan ; `pnpm redirections` refait la table, que `App.tsx` déroule (`routesDeRedirection`, composant `Redirection` : paramètre, requête et ancre gardés, entrée d'historique remplacée). La table ne se modifie pas à la main ; une redirection mène à une page en un seul saut (le test du plan veille).
- **Renommer une page.** Changer l'adresse de sa route dans `App.tsx`, relancer `pnpm redirections`, puis repointer les liens : `pnpm exec tsx tools/repointer-liens.ts --rubrique <rubrique du plan>` liste, `--appliquer` écrit. L'outil réécrit aussi l'adresse lue par `useRoute`. Il ne voit pas ce qui n'est pas une adresse : les motifs de `DynamicBreadcrumb.tsx` (expressions régulières des fiches), les onglets de la barre mobile (`activePattern`, `MobileBottomNav.tsx`), les libellés par segment de `Breadcrumbs.tsx` — à reprendre à la main. Si `pnpm check` refuse une clé en double dans `DynamicBreadcrumb.tsx`, la table décrivait déjà la nouvelle adresse : mettre un des deux en commentaire. `server/adresses-publiques.test.ts` veille sur les 69 pages publiques renommées. Une redirection ne remplace jamais une page.
- **Menu et pages de rubrique.** Le menu (`client/src/config/navigationConfig.ts`) a sept groupes, un par rubrique publique du plan ; une entrée est une ligne de sort « menu », sous son adresse canonique et son titre. `server/navigationConfig.test.ts` compare le menu au tableur dans les deux sens : pour ajouter, retirer ou renommer une entrée, modifier d'abord le tableur. La page d'une rubrique (`/rubriques/<nom>`, composant `Rubrique`) liste les lignes « menu » et « rubrique » ; elle lit `rubriques.json`, que `pnpm rubriques` tire du tableur et qui ne se modifie pas à la main. « Administration » n'est pas une ligne publique : elle s'écrit à part (`ADMIN_ENTRY`). La barre mobile (`MobileBottomNav.tsx`) garde les cinq onglets de l'ancien menu, en attente d'une décision.
- **`mobile-touch.css` l'emporte sur Tailwind.** Cette feuille n'est dans aucune couche : tout bouton reçoit 44 px au moins et 20 px de marge intérieure, tout lien est `inline-flex`, tout bouton d'icône est `flex` (un `lg:hidden` n'y cache rien). Pour passer outre, une classe prioritaire (`px-2!`, `xl:hidden!`) ; pour un lien qui doit remplir sa case, `w-full`.
- **`/recettes/<…>` ne s'écrit plus.** Cette adresse redirige vers les fiches de cigarillos. Une fiche recette s'écrit `/recette/<id>`, une fiche de cigarillo `/recettes-cigarillos/<slug>` (un test veille).
- **En-tête et pied de page.** Une page publique affiche l'en-tête du site une fois, son pied de page une fois, et un seul fil d'Ariane. Une page qui les porte déjà se déclare avec `LazyRouteRaw`, pas sous `WithLayout` ni `LazyRoute`. Le garde-fou ouvre chaque page gardée du plan et compte ; les exceptions, chacune avec sa raison, sont dans `server/test-support/pages-gardees.ts`. Une page d'administration n'est comptée que si elle figure dans `PAGES_ADMIN_COMPTEES` (même fichier).
- **Administration.** Les outils de travail (imports, liaisons, sourcing, inventaire, formulaires) sont servis sous `/admin`. Le menu public n'y mène que par l'entrée « Administration » ; le menu d'administration est dans `client/src/config/adminMenu.ts`, affiché en tête de la page `/admin` (`server/administration.test.ts` veille). Le préfixe `/admin` range, il ne protège pas : les droits sont portés par chaque procédure.
- **Pages réparées.** Une page réparée après une panne s'ajoute à `CRASH_PAGES` dans `server/standalone-garde-fou.test.ts` : elle doit s'ouvrir dans Chromium, onglets compris, sans erreur dans la console. Si la panne dépend d'une donnée, l'écrire dans la base de test le temps du test (`KNOWN_PLACES`).
- **Ce que rend la base.** Une colonne `DECIMAL` (et un `SUM()` dessus) arrive en texte : la convertir avant `toFixed`, sans changer une valeur absente en 0 (`decimalToNumber`, `formatDecimal`, `client/src/lib/decimal.ts`). Une colonne JSON arrive déjà décodée, objet ou tableau : ne jamais l'afficher telle quelle (`formatTerpeneList`, `client/src/lib/terpeneList.ts`). `db.execute` rend `[lignes, champs]` : les lignes sont le premier élément, pas le premier élément du premier élément.
- **Listes déroulantes.** Jamais de `<SelectItem value="">` : Radix le refuse et la page plante. Pour une entrée « Tous » ou « Aucun » : `EMPTY_SELECT_VALUE`, `toSelectValue()` et `fromSelectValue()` (`client/src/lib/selectEmptyValue.ts`) ; `server/select-item-vide.test.ts` veille.
- **Source externe injoignable.** Une procédure qui interroge une source externe à chaque appel (PubChem, Nominatim) répond `SERVICE_UNAVAILABLE` quand elle ne répond pas, jamais une erreur 500 ; la page le dit (`isSourceUnavailableError`, `client/src/hooks/useServices.ts`) et ne retente pas l'appel. Dans le garde-fou, le réseau du serveur est coupé : la page s'ajoute à `EXPECTED_ERRORS` avec le texte qu'elle doit afficher.
- **Accès à l'administration.** Tout `/admin/*` passe par une seule garde, `AdminGate` (`client/src/components/AdminGate.tsx`), qui vise le préfixe (`shared/adminAddress.ts`) : une page rangée sous `/admin` n'a rien à déclarer. La garde n'est qu'un confort : c'est le serveur qui protège. Une procédure appelée seulement par des pages d'administration est une `adminProcedure` (401 sans session, 403 sans rôle administrateur) ; `server/acces-reserve.test.ts` le vérifie en lisant le client, et `tools/reserver-procedures.ts` fait le changement à partir d'une liste. Une mutation publique s'ajoute à `MUTATIONS_PUBLIQUES` du même test, avec sa raison. Ce qu'une mutation publique écrit est borné par son schéma d'entrée (`analytics.trackEvent` : `metadata` de 2 Ko au plus). Après la connexion, l'adresse de retour passe par `safeNextPath()` (`shared/safeNextPath.ts`) : un chemin du même site, rien d'autre.
- **Données réservées.** Les tables réservées et les champs sensibles sont listés dans `server/test-support/champs-sensibles.ts` : aucune procédure publique ne lit les unes ni ne renvoie les autres (`server/champs-sensibles.test.ts`, avec le test de fumée). Une procédure qui sert à la fois une page publique et l'administration reste publique et retire ces champs de sa réponse hors administration : `publicView()` (`server/_core/publicView.ts`). Inventaire : `pnpm inventaire:procedures` écrit `docs/admin/procedures-publiques.tsv`.
- **Intégration continue.** `pnpm test` tourne à chaque poussée (workflow « Tests (pnpm test) », base MySQL jetable).
- **Déploiement automatique.** Le travail « Déployer sur Render » du workflow « Image Docker » ne fait rien sans le secret `RENDER_DEPLOY_HOOK_URL`, ne tourne que sur `main` et attend le garde-fou sur le même commit (`.github/scripts/`, `docs/DEPLOIEMENT.md` étape 9). L'adresse du hook ne s'affiche jamais.

## Lots

| Lot | Objet | État |
|---|---|---|
| A | Dépendances Manus (cartes, géocodage, modèle de langage, génération d'images) | Fusionné dans `main` (pull request #2). Rapport : `docs/RAPPORT-LOT-A.md`. |
| B | API | Fusionné dans `main` (pull requests #3, puis #2). Rapport : `docs/RAPPORT-LOT-B.md`. |
| E0 | Réparations visibles : pages en panne, liens morts, redirections, outils du hub, déploiement automatique | Fusionné dans `main` (pull requests #4, puis #6 pour la suite du 06.12). Rapport : `docs/RAPPORT-LOT-E0.md`. |
| D0 | Protéger avant d'ouvrir : garde de `/admin`, procédures réservées, champs sensibles | Fusionné dans `main` (pull request #7). Rapport : `docs/RAPPORT-LOT-D0.md`. |
| E | Navigation : le site mis en accord avec `docs/plan-du-site.tsv` | Étapes 0 à 4 : fusionnées dans `main` (pull request #5). Étapes 5 (69 adresses publiques renommées) et 6 (menu en sept rubriques, pages de rubrique, bloc de l'accueil) : faites, dans la pull request #8, « Lot E — étapes 5 et 6 ». Rapport : `docs/RAPPORT-LOT-E.md`. |
| D | Administration | Ensuite, après E. |
| C | API ouverte | Ensuite, après D. |

Aucun lot sans brief (règle 11).
