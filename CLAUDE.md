# PERFUMUM — consignes pour les sessions Claude Code

PERFUMUM est hébergé par Manus et doit pouvoir tourner ailleurs : un service web Docker (Render, Francfort) relié à une base MySQL 8 ou TiDB (TiDB Cloud Starter, Francfort). Le code doit rester utilisable sur tout hébergeur Docker.

État du chantier : `docs/RAPPORT-LOT-1.md`, puis un rapport par lot (`docs/RAPPORT-LOT-<x>.md`). Guide d'installation : `docs/DEPLOIEMENT.md`.

## Règles

1. **Pas de production.** Ne jamais se connecter à la base de production ni à un service Manus. Aucune donnée réelle n'est nécessaire : tests unitaires, base de test vide ou données synthétiques.
2. **Branche dédiée.** Tant que la pull request #2 n'est pas fusionnée, partir de `claude/charming-edison-6tnuvl`, pas de `main` : elle porte les lots 1, 1 bis, A et B. Ne rien pousser sur `main` et ne pas fusionner la pull request : Manus pousse lui-même sur `main`, la fusion se fera au moment de la bascule.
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
| `pnpm test:standalone` | Garde-fou : démarre le site construit en mode autonome sans variable Manus, appelle chaque procédure de lecture, rend chaque carte dans Chromium ; échoue si une requête part vers Manus. Demande `DATABASE_URL` (base de test), `pnpm build:standalone` et Chromium. |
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

## Lots

| Lot | Objet | État |
|---|---|---|
| A | Dépendances Manus (cartes, géocodage, modèle de langage, génération d'images) | Sur cette branche (`claude/charming-edison-6tnuvl`). Rapport : `docs/RAPPORT-LOT-A.md`. |
| B | API | Fusionné dans cette branche (pull request #3). Rapport : `docs/RAPPORT-LOT-B.md`. |
| E | Navigation | Ensuite. |
| D | Administration | Ensuite, après E. |
| C | API ouverte | Ensuite, après D. |

Aucun lot sans brief (règle 11).
