# Rapport du lot A — couper les dernières dépendances à Manus

État au 04.12.2026, suites du 03.12 et du 04.12 comprises. Les étapes 0 à 6 sont faites et poussées sur `claude/charming-edison-6tnuvl` (pull request #2), ainsi que la suite demandée le 03.12 après lecture de ce rapport et ses deux réglages du 04.12 : voir « Suite du 03.12 » et « Suite du 04.12 ». Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus.

## L'essentiel

- **Cartes.** Les 13 fichiers qui passaient par Google Maps passent par Leaflet. Fond par défaut : tuiles standard d'OpenStreetMap, avec l'attribution exigée ; `VITE_MAP_TILES_URL` et `VITE_MAP_ATTRIBUTION` changent de fournisseur à la construction. `Map.tsx` a disparu, plus rien ne lit `VITE_FRONTEND_FORGE_*`.
- **Géocodage.** Nominatim à la place du relais de Manus : une requête par seconde, User-Agent de l'application, 20 lieux au plus par appel avec ce qui reste.
- **Modèle de langage.** Les 12 procédures qui l'appellent répondent `PRECONDITION_FAILED`, « Fonction d'IA désactivée sur cette installation », jamais 500. Huit écrans affichent un bandeau et grisent leurs boutons. `/admin/services` montre l'état de six services.
- **Génération d'images : le brief partait d'une prémisse fausse.** `variety-images.ts` n'appelle pas `generateImage` mais `generateImageKey`, qui fabrique un nom de fichier. La génération d'images de Manus n'a plus aucun appelant. J'ai appliqué le même traitement à la vraie dépendance externe de ces procédures : le stockage. Détail plus bas.
- **Garde-fou.** `pnpm test:standalone` démarre le vrai serveur en mode autonome sans variable Manus, appelle les 1 020 procédures de lecture et rend 13 pages de carte dans Chromium : aucune requête vers un domaine contenant « manus », « forge » ou « butterfly-effect ». Il a révélé une page de carte cassée avant ce lot (`/carte-terroirs`), réparée.
- **Non vérifié : le rendu sur de vraies données et de vraies tuiles.** La base de test a trois lignes par table et le test ne laisse sortir aucune requête. À vérifier par Cowork sur une copie de la base ; la liste est plus bas.

## Étape 0

| Commit | Contenu |
|---|---|
| `596b1da1` (0a) | `CLAUDE.md` : règle 2 (partir de `claude/charming-edison-6tnuvl` tant que la pull request #2 n'est pas fusionnée), règles 7 à 11 (scripts de données `--liste` / `--appliquer` avec archive, provenance affichée, test avant correctif, fin de lot, aucun lot sans brief), liste des lots A, B, E, D, C. |
| `33eccf04` (0b) | `docs/DEPLOIEMENT.md`, d'après la lecture de Cowork du 29.11.2026. Étape 7 : emplacement des clés SSH, mention du bouton « Connect » retirée, empreinte de la clé d'hôte de Francfort, essai d'écriture d'abord, repli par `scp -s` et la page « Shell », contrôle par `sha256sum -c`, résultat attendu de `--liste` (49 lignes, 2 colonnes). Étape 8 : `node deploy/verifier-tidb.mjs` après tout déploiement qui touche la base. Étape 10 : sauvegardes de TiDB Cloud Starter. |
| `a54c089b` (0c) | `.dockerignore` exclut `deploy/test-db/`. Vérifié sur le contexte de construction exporté : `verifier-tidb.mjs`, `migrate-media-urls.mjs` et `schema/` y sont, `test-db/` n'y est plus. `server/image-deploy-contents.test.ts` (3 tests) veille. |

Un point de 0b que je n'ai pas pu confirmer : l'identifiant du service se lit dans l'adresse `dashboard.render.com/web/srv-…`. Je l'ai marqué « à vérifier » dans le guide.

## Ce qui est fait, commit par commit

Les tests sont poussés avant les correctifs (règle 9). Cinq poussées ; deux sont donc rouges par construction, c'est dit à chaque fois.

### Poussée 1 — trois tests, rouges

| Commit | Contenu |
|---|---|
| `31e1ca4d` | `server/cartes-leaflet.test.ts` (11 tests) : fond de carte par défaut et réglable, plus de Google Maps ni de `VITE_FRONTEND_FORGE_*`, `Map.tsx` disparu, les 13 fichiers existent toujours. |
| `85b94928` | `server/geocodage-nominatim.test.ts` (17 tests) : débit, User-Agent, mémoire, erreurs typées, lots de 20, curseur. Réseau et base simulés. |
| `1f71f712` | `server/ai-disabled.test.ts` (24 tests) et `server/test-support/ai-procedures.ts` : les 12 procédures d'IA, la garde devant chaque `invokeLLM`, l'envoi d'images, `system.services`. |

Vérifié à cet état, dans une copie de travail propre : les trois fichiers échouent (modules absents).

### Poussée 2 — étapes 1 à 4, verte

| Commit | Contenu |
|---|---|
| `b974d6b9` | Socle : `client/src/lib/mapTiles.ts` (seul endroit où s'écrit l'adresse des tuiles), `LeafletMap.tsx` réécrit (carte créée une seule fois, suit la taille de son cadre, échelle, plein écran), `leafletHelpers.ts` (marqueur rond, marqueur HTML, fenêtre, cadrage, regroupement), `leafletGlobal.ts`. Paquets `leaflet.markercluster` et ses types. `Dockerfile` et `docker.yml` transmettent `VITE_MAP_*` à la construction. `TerroirMapLeaflet.tsx` prend le fond commun à la place des tuiles CARTO. |
| `f1b402c2` | Cartes des terroirs : `TerroirMap`, `TerroirsMap`, `CarteTerroirsRecherche`, `CarteInteractiveTerroirs`, `CarteTerroirsPlantes`. |
| `8ac0e028` | Cartes des plantes et des variétés : `CarteContent`, `CarteVarietes`, `CartePlantesGPS`, `CarteOrigines`, `GhostVarietiesExplorer`. |
| `1895481f` | `admin/EuropeanaMap`, `SourcingHub`, `PatrimoineMenace`. |
| `7c49d92a` | `Map.tsx` supprimé, paquets `@googlemaps/markerclusterer` et `@types/google.maps` retirés, `VITE_FRONTEND_FORGE_*` retirées de `.env.manus.example`, de `main.yml` et du README. |
| `da790f10` | `server/_core/geocoding.ts` et `geographicOrigins.geocode` / `geocodeBatch` : Nominatim, file unique à 1,1 s, mémoire de 500 réponses, erreurs typées. `GEOCODING_PROVIDER` (`nominatim` par défaut, `disabled`), `NOMINATIM_URL`. Aucune table de cache n'existait : aucune n'est créée. |
| `c3eca88c` | `assertLlmAvailable()` devant les 12 appels à `invokeLLM` (`ai` ×5, `ai-enrich-molecule` ×2, `ai-enrich-plant` ×2, `ai-enrich-raw-material` ×2, `bibliography` ×1). En mode autonome, `LLM_PROVIDER` absent vaut `disabled`. |
| `466a871a` | `system.services`, page `/admin/services`, `useServices()`, `ServiceDisabledBanner`, entrée dans le menu d'administration et le fil d'Ariane. |
| `db7b8bf1` | Bandeau et boutons grisés sur huit écrans d'IA. |
| `3898a5b8` | `varietyImages.upload`, `batchUpload`, `importInatImage` : `PRECONDITION_FAILED` quand le stockage est désactivé ou non configuré ; bandeau sur les trois écrans d'envoi. |
| `fe1d08c6` | `admin/TerroirsGeocode` : « Géocoder par lot de 20 », « Lot suivant », nombre restant, attribution, bandeau. |
| `dfb0b58c` | `.env.example`, `.env.docker.example`, `docs/DEPLOIEMENT.md`, `CLAUDE.md` (trois points à savoir : cartes, géocodage, services externes). |

Vérifié à cet état : `pnpm test` (1 585 tests) et `pnpm build:standalone` verts.

### Poussée 3 — le garde-fou, rouge sur deux pages

| Commit | Contenu |
|---|---|
| `54079d5d` | `server/standalone-garde-fou.test.ts`, `server/test-support/outbound-recorder.mjs`, commande `pnpm test:standalone`, paquet `playwright-core` (développement), tâche d'intégration continue `garde-fou-autonome.yml`. |

Vérifié à cet état : 30 vérifications sur 32 passent, 2 échouent. `/carte-terroirs` n'affiche aucune carte ; sur `/ghost-varieties-explorer`, le bouton qui ouvre la carte n'a pas de nom.

### Poussée 4 — deux correctifs, verte

| Commit | Contenu |
|---|---|
| `8c9e65f0` | `/carte-terroirs` : la carte se crée une fois les terroirs chargés. Défaut antérieur au lot : l'effet qui crée la carte ne passait qu'au premier rendu, où la page affiche un bloc d'attente à la place du cadre. Boutons de zoom en bas à droite : le compteur de terroirs les recouvrait. |
| `aabf012c` | `/ghost-varieties-explorer` : les boutons liste et carte reçoivent un nom (« Vue liste », « Vue carte »). |

### Poussée 5 — complément du garde-fou et ce rapport, verte

| Commit | Contenu |
|---|---|
| `353cf0d6` | Le garde-fou donne un contour à une zone géographique le temps du rendu et attend un polygone sur `/patrimoine-menace` : la base de test n'en sème aucun, le portage des polygones n'était donc pas exercé. Passe sans correctif. |
| `a75408ba` et suivant | Ce rapport. |

## Suite du 03.12

Après lecture du rapport : accord pour l'étape 6, décisions sur les points ouverts, et trois défauts antérieurs au lot que tes vérifications sur la copie du 14.11 ont fait apparaître.

### Décisions

| Point | Décision | Fait |
|---|---|---|
| Étape 6 | Accord : retirer `.manus/` de l'arbre. Tu as vérifié les 2 006 fichiers : hôte, utilisateur et nom de la base de Manus, mais aucun mot de passe, aucune adresse électronique, aucune requête sur `users`. L'historique les garde. | `17a22c7b`. `.gitignore` et `.dockerignore` gardent leur ligne `.manus/` : le dossier ne reviendra pas par accident. |
| 2. Tuiles OpenStreetMap | Fond par défaut tant que le site est privé ; fournisseur à choisir à l'ouverture publique. | Rien à changer. |
| 3. `LLM_PROVIDER` absent | D'accord : `disabled` en mode autonome. | Déjà en place. |
| 4. `STORAGE_PROVIDER` absent | Même règle : `disabled` en mode autonome, affiché par `/admin/services` ; le mode Manus garde son défaut. Avec un test. | `142d20db` (test), `7de5550a`. |
| 5 et 6. Géocodage sans archive ni provenance, `geocodeBatch` ouvert à tout compte | Au lot D. Rien ne presse : sur la vraie base, les 20 lignes de `geographic_origins` ont leurs coordonnées. | Rien de changé. |
| 7 à 14 | Gardés dans le rapport. | Voir « Ce qui reste ouvert ». |

### Ce que tu as vérifié sur les données réelles

Copie du 14.11, mêmes données que TiDB. Ce sont tes chiffres ; je n'ai pas eu accès à la base.

- Coordonnées hors du globe : 0. Textes contenant `<` ou `>` dans `terroirs` et `geographic_origins` : 0. Les deux changements de comportement du portage (marqueur non posé, texte échappé) ne touchent donc aucune ligne.
- `plant_extractions` est vide : le défaut de `extractionMethodsAdmin.getStats` (point 7) répond 500 quel que soit le contenu, la requête étant refusée par la base.
- Points posables : 58 terroirs, 20 origines, 123 plantes. Le regroupement n'a rien de critique à ces volumes.

### Commits

Poussée 6 — l'étape 6 et trois tests, rouges par construction (règle 9).

| Commit | Contenu |
|---|---|
| `17a22c7b` | `.manus/` retiré de l'arbre : 2 006 fichiers de `.manus/db`. |
| `142d20db` | `server/stockage-defaut-autonome.test.ts` (12 tests) : défaut du stockage selon le mode. 4 échouent avant le correctif. |
| `7de035c7` | `server/lieux-des-cartes.test.ts` (48 tests) et `server/test-support/lieux-de-la-base.ts` : les valeurs que tu as relevées, et les deux formes de contour. Échoue avant le correctif (fichiers absents). |
| `0456ed40` | Garde-fou : « Colombia », « Chypre », « Vallée de la Bekaa, Liban », une zone dans chaque forme, la mention de position dans la fenêtre, le stockage désactivé par défaut. 5 vérifications sur 32 échouent avant les correctifs. |

Poussée 7 — les correctifs et ce rapport, verte.

| Commit | Contenu |
|---|---|
| `7de5550a` | `getStorageProvider()` : absent ou vide en mode autonome, `disabled`. `/admin/services` dit ce qu'il faut régler. Exemples de configuration et guide mis à jour. |
| `6a86a97d` | `client/src/lib/zoneCoordinates.ts` : `zoneRings()` lit les deux formes de contour. `PatrimoineMenace` s'en sert. |
| `dae2c388` | `client/src/lib/placeCoordinates.ts` : tables de lieux, synonymes, recherche. `CarteVarietes` s'en sert, sans décalage aléatoire, avec la mention de position. |
| `480e56b3` | `SourcingHub` et `GhostVarietiesExplorer` lisent la table commune ; lieux ajoutés. |
| ce commit | `CLAUDE.md` (un point à savoir : lieux des cartes) et ce rapport. |

### 1. PatrimoineMenace : les 7 zones manquantes

La page ne lisait que la liste de `{lat, lng}`. `zoneRings()` lit aussi l'objet `{"type":"Polygon","coordinates":[[[a,b],…]]}`, en prenant chaque paire pour `[latitude, longitude]`, comme elle est écrite dans la base. L'ordre n'est pas ramené à la norme GeoJSON ; l'en-tête du fichier et `CLAUDE.md` le disent, pour que personne ne le « corrige ». Les tests portent sur les deux formes, avec les débuts de contour que tu as cités (« Méditerranée occidentale » `[36, -6]`, « Sumatra » `[1, 98]`).

En plus de ce que tu demandais : les deux formes sont lues aussi quand elles arrivent en texte JSON, un polygone troué garde ses trous, un point illisible ou hors du globe est écarté, et un contour de moins de trois points n'est pas dessiné.

### 2. CarteVarietes : les 35 variétés sans marqueur

- **Synonymes.** La recherche ignore la casse, les accents et les espaces, puis passe par une table de synonymes vers la clé unique de la table. Les 7 variantes retrouvent leur entrée : Colombia → Colombie, Mexico → Mexique, Jamaica → Jamaïque, South Africa → Afrique du Sud, Thailand → Thaïlande, Macédoine du Nord → Macédoine, États-Unis → USA.
- **Pays ajoutés** : Angola, Bulgarie, France, Italie, Liban (pour « Lebanon »), Pays-Bas, République dominicaine (pour « Dominican Republic »).
- **Décalage aléatoire retiré.** Chaque variété est au centre de son pays, au même endroit à chaque affichage. Le regroupement ne s'arrête plus au zoom 12 : les variétés d'un même pays étant exactement au même point, un clic sur leur groupe les écarte en étoile.
- **Fenêtre** : « Position : centre du pays d'origine (approximative) ». *Remplacée le 04.12 par « Position approximative : centre du pays ou de la région indiqués ».*

En plus : « région, pays » retombe sur le pays quand la région est inconnue (avant, seule la partie avant la virgule était essayée). J'ai aussi ajouté quelques écritures anglaises courantes des mêmes pays (United States, North Macedonia, Italy, Netherlands, Bulgaria, Cyprus, Israel, Nepal), qui ne sont pas dans ta liste.

### 3. SourcingHub et GhostVarietiesExplorer

- `SourcingHub` : Chypre, Israël, Népal ajoutés. Deux écritures d'un même pays partagent maintenant une seule épingle, qui porte la première écriture rencontrée.
- `GhostVarietiesExplorer` : « Vallée de la Bekaa, Liban » et « Virginie, États-Unis » ajoutés. Pas de repli sur le pays seul : ces lieux sont précis, un centre de pays les placerait à tort.
- **Le test** : `server/test-support/lieux-de-la-base.ts` porte tes 14 + 3 + 2 valeurs, et `server/lieux-des-cartes.test.ts` vérifie que chacune trouve une position. Il vérifie aussi que chaque entrée des trois tables se retrouve elle-même. Il ne lit pas la base : quand une valeur nouvelle y apparaît, la requête 4 la montre, et elle s'ajoute au fichier.

### Vérifications de la suite

| Vérification | Résultat |
|---|---|
| Tests avant correctifs | Rouges comme attendu : 4 tests du stockage, le fichier des lieux entier, 5 vérifications du garde-fou. |
| `pnpm test` | 118 fichiers, 1 645 tests passés, 1 ignoré. |
| `pnpm check` | Vert. |
| `pnpm check:full` | Les 6 erreurs d'avant le lot. |
| `@ts-nocheck` | 32 fichiers, comme avant. |
| `pnpm build:standalone` | Vert. |
| `pnpm test:smoke` | 18 tests passés. |
| `pnpm test:standalone` | 32 vérifications passées : les trois lieux relevés ont leur marqueur, les deux formes de zone se dessinent, la fenêtre porte la mention, le stockage est « désactivé ». |
| Captures | Regardées pour `/carte-varietes` (fenêtre, mention) et `/patrimoine-menace` (deux polygones). |

### Ce que la suite laisse ouvert

1. **CarteVarietes, regroupement coupé.** L'interrupteur de regroupement est gardé. Coupé, les variétés d'un même pays s'empilent au même point et seule celle du dessus se clique : c'est la contrepartie d'une position fixe. La liste à côté de la carte les montre toutes. *Décidé le 04.12 : l'interrupteur reste, activé à l'ouverture.*
2. **La mention « centre du pays d'origine »** s'affiche aussi pour les entrées qui sont des régions (« Kerala, Inde »), où la position est le centre de la région. *Corrigé le 04.12, voir plus bas.*
3. **GhostVarietiesExplorer** n'a pas de regroupement : deux variétés au même dernier lieu s'empilent. Antérieur au lot.
4. **`STORAGE_PROVIDER` avec une valeur inconnue** (une faute de frappe) vaut `manus` dans les deux modes, comme `LLM_PROVIDER` ; `/admin/services` affiche alors « non configuré ».
5. **Stockage désactivé, `/files/` n'est pas servi.** Sur Render, `STORAGE_PROVIDER=local` est donc indispensable, sinon les 49 fichiers migrés ne s'affichent plus. Le guide le demandait déjà à l'étape 6 ; il le dit maintenant en toutes lettres.
6. **`PatrimoineMenace`** contient une table de lieux morte (`getCoordinatesForOrigin`, jamais appelée) : les plantes y sont placées par leurs coordonnées. Relevé, non retiré.
7. **Non vérifié** : le rendu des 15 zones et des 96 variétés sur la vraie base. Les tests portent sur tes valeurs et sur des contours fictifs de même forme.

### Suite du 04.12

Tes réponses au compte rendu de la suite.

| Point | Décision | Fait |
|---|---|---|
| Écritures anglaises de pays ajoutées hors de ta liste | Acceptées. | Rien à changer. |
| `SourcingHub` : une seule épingle pour deux écritures d'un même pays | Acceptée. | Rien à changer. |
| Interrupteur de regroupement de `CarteVarietes` | Gardé, activé par défaut. | Il l'était déjà. Un test le fixe (`bfebb9b4`). |
| Mention de position | « Position approximative : centre du pays ou de la région indiqués », partout. | `bfebb9b4` (tests), puis ce commit. |

La mention n'existe qu'à un endroit de l'interface : la fenêtre des marqueurs de `/carte-varietes`. `SourcingHub` et `GhostVarietiesExplorer` n'en portent pas ; je n'en ai pas ajouté.

| Commit | Contenu |
|---|---|
| `bfebb9b4` | Tests, poussés avant le correctif (règle 9) : `server/lieux-des-cartes.test.ts` attend la nouvelle mention et refuse l'ancienne, le garde-fou l'attend dans la fenêtre ouverte. Un test de plus fixe l'interrupteur : présent, activé à l'ouverture. Avant le correctif : 1 test unitaire échoue. |
| ce commit | `client/src/pages/CarteVarietes.tsx` : la mention, et le commentaire qui l'explique. Ce rapport. |

| Vérification | Résultat |
|---|---|
| `pnpm test` | 118 fichiers, 1 646 tests passés, 1 ignoré. |
| `pnpm check` | Vert. |
| `pnpm build:standalone` | Vert. |
| `pnpm test:standalone` | 32 vérifications passées ; la fenêtre ouverte de `/carte-varietes` porte la nouvelle mention. |

### L'image à déployer

L'intégration continue publie une image par commit poussé, sous l'étiquette `sha-` suivie des 40 caractères du commit.

- **Image de la suite du 03.12** : `sha-dfb5d1f388cf152ebb494473475c53f79d17222f`. Elle ne contient pas la mention du 04.12.
- **Décidé le 04.12** : pas d'image à part pour la mention ; elle sera déployée le jour de la bascule, avec `main`. L'intégration continue construit tout de même une image pour chaque commit poussé sur la branche ; celle du sommet se lit ainsi :

```bash
git rev-parse origin/claude/charming-edison-6tnuvl
```

Variable à ne pas oublier sur l'hébergeur : `STORAGE_PROVIDER=local` (point 5 ci-dessus).

## Étape 4 : ce que le brief demandait, ce qui existe

Le brief demandait de désactiver proprement l'appel à `generateImage` dans `server/routers/variety-images.ts`. Il n'y en a pas :

- `variety-images.ts` appelle `generateImageKey()`, une fonction locale qui fabrique le nom du fichier dans le stockage.
- Le module de génération d'images de Manus (`server/_core/imageGeneration.ts`) a été supprimé par le commit `3d92cc10` (août 2026), arrivé sur la branche avec le lot 1 ; il n'avait aucun appelant.

Ce que j'ai fait à la place :

- `/admin/services` porte une ligne « Génération d'images : aucun fournisseur, désactivé », pour que l'état soit dit.
- Les trois procédures d'envoi de `variety-images.ts` dépendent du stockage. Elles répondent maintenant `PRECONDITION_FAILED` avec un message clair quand il est désactivé ou non configuré, et les écrans le disent.

## Les cartes, une par une

Commun aux 13 fichiers.

- **Gardé** : marqueurs, info-bulles au survol, fenêtres d'information, regroupements, filtres, légendes, cadrage sur les points, zoom, plein écran, échelle.
- **Perdu, propre à Google** : vue satellite, Street View, choix du type de carte.
- **Changé** : les textes venus de la base sont échappés avant d'entrer dans une fenêtre ou un marqueur (un `<` s'affiche tel quel au lieu d'être lu comme du HTML) ; une coordonnée illisible ou hors du globe ne pose pas de marqueur ; le cadrage ne zoome pas au-delà d'un seuil sur un point isolé (10 par défaut) ; les fenêtres ont les marges de Leaflet.

| Fichier | Adresse | Gardé | Perdu ou changé |
|---|---|---|---|
| `components/TerroirMap.tsx` | aucune page ne le monte | Regroupement (rayon 80, jusqu'au zoom 12, même pastille) et son interrupteur, filtres. | Zoom en bas à droite. Un filtre vide retire les marqueurs. Non rendu : voir « non vérifié ». |
| `components/TerroirsMap.tsx` | `/terroirs`, onglet carte | Marqueurs ronds, fenêtres, sélection. | Cadrage plafonné au zoom 14. Les marqueurs se posent dans un effet. |
| `components/content/CarteContent.tsx` | `/plantes`, onglet carte | Marqueurs par climat, fenêtres, filtres. | Centre de départ (30, 0, zoom 2) réellement appliqué. Un filtre vide retire les marqueurs. Reste en `@ts-nocheck`. |
| `pages/CarteTerroirsRecherche.tsx` | `/carte-terroirs-recherche` | Épingles par pays, fenêtres, légende cliquable. | Cadrage plafonné au zoom 8. |
| `pages/CarteVarietes.tsx` | `/carte-varietes`, `/carte-origines` | Épingles par type de plante, fenêtres, filtres, recentrage depuis la liste. | Une fenêtre par marqueur au lieu d'une fenêtre partagée. La carte est recréée au retour de la vue liste. |
| `pages/CarteInteractiveTerroirs.tsx` | `/carte-interactive-terroirs` | Marqueurs par climat, fenêtres, panneau du terroir choisi, filtres. | Plus d'animation de chute des marqueurs. |
| `pages/CartePlantesGPS.tsx` | `/carte-plantes-gps` | Épingles par catégorie, fenêtres, filtres par catégorie, climat et molécule. | — |
| `pages/admin/EuropeanaMap.tsx` | `/admin/europeana-map`, `/europeana-map` | Pastilles chiffrées par pays, fenêtres, choix du thème. | Les marqueurs se mettent à jour dans un effet, plus pendant le rendu. |
| `pages/CarteOrigines.tsx` | `/outils/carte-origines` | Marqueurs ronds, fenêtres, recherche par molécule. | La pose des marqueurs quitte un `useMemo` pour un effet. |
| `pages/SourcingHub.tsx` | `/sourcing-hub`, bouton Carte | Épingles par pays, fenêtre listant les fournisseurs. | Les épingles se posent aussi quand les fournisseurs arrivent après la carte. |
| `pages/CarteTerroirsPlantes.tsx` | `/carte-terroirs-plantes` | Marqueurs, fenêtres, filtres. | La carte remplit son cadre. |
| `pages/PatrimoineMenace.tsx` | `/patrimoine-menace`, bouton « Afficher la carte » | Zones en polygones, marqueurs ronds des plantes, fenêtres. | Les marqueurs des plantes suivent les filtres UICN et CITES. Reste en `@ts-nocheck`. |
| `pages/GhostVarietiesExplorer.tsx` | `/ghost-varieties-explorer`, bouton Vue carte | Pastilles avec le nom, sélection dans le panneau latéral. | Boutons liste / carte nommés. |

Hors des 13 : `components/TerroirMapLeaflet.tsx` (`/carte-terroirs`) était déjà en Leaflet. Son fond clair CARTO devient le fond commun (OpenStreetMap standard), et la page est réparée.

**En mode Manus aussi**, les cartes passent par Leaflet et le géocodage par Nominatim : le relais cartographique n'est plus appelé nulle part. Le mode Manus continue de marcher, sans clé de carte.

## Fichiers touchés

Étapes 0 à 5 : 70 fichiers, sans compter ce rapport : 17 ajoutés, 1 supprimé, 52 modifiés. La suite du 03.12 est listée à la fin de cette section.

**Ajoutés.** `.github/workflows/garde-fou-autonome.yml` · `client/src/components/ServiceDisabledBanner.tsx` · `client/src/hooks/useServices.ts` · `client/src/lib/leafletGlobal.ts`, `leafletHelpers.ts`, `mapTiles.ts` · `client/src/pages/admin/ServicesStatus.tsx` · `server/_core/aiAvailability.ts`, `geocoding.ts`, `services.ts` · `server/ai-disabled.test.ts`, `cartes-leaflet.test.ts`, `geocodage-nominatim.test.ts`, `image-deploy-contents.test.ts`, `standalone-garde-fou.test.ts` · `server/test-support/ai-procedures.ts`, `outbound-recorder.mjs`.

**Supprimé.** `client/src/components/Map.tsx`.

**Modifiés — cartes.** `client/src/components/LeafletMap.tsx`, `TerroirMap.tsx`, `TerroirMapLeaflet.tsx`, `TerroirsMap.tsx`, `content/CarteContent.tsx` · `client/src/pages/CarteInteractiveTerroirs.tsx`, `CarteOrigines.tsx`, `CartePlantesGPS.tsx`, `CarteTerroirsPlantes.tsx`, `CarteTerroirsRecherche.tsx`, `CarteVarietes.tsx`, `GhostVarietiesExplorer.tsx`, `PatrimoineMenace.tsx`, `SourcingHub.tsx`, `admin/EuropeanaMap.tsx`.

**Modifiés — géocodage, IA, stockage, services.** `server/_core/llm.ts`, `systemRouter.ts` · `server/routers/ai.ts`, `ai-enrich-molecule.ts`, `ai-enrich-plant.ts`, `ai-enrich-raw-material.ts`, `bibliography.ts`, `geographic-origins.ts`, `variety-images.ts` · `client/src/App.tsx`, `components/DynamicBreadcrumb.tsx`, `pages/Admin.tsx` · `client/src/components/AIClassificationSuggestion.tsx`, `AIEnrichButton.tsx`, `PlantVarietyImageUpload.tsx`, `iNaturalistImportModal.tsx` · `client/src/pages/AIClassificationBatch.tsx`, `AdminAIClassification.tsx`, `BibliographiePage.tsx`, `admin/AIBatchEnrich.tsx`, `admin/AIBatchEnrichMolecules.tsx`, `admin/BibliographicEnrichment.tsx`, `admin/TerroirsGeocode.tsx`, `admin/VarietyImagesAdmin.tsx`.

**Modifiés — configuration et guides.** `.dockerignore`, `.env.example`, `.env.docker.example`, `.env.manus.example`, `.github/workflows/docker.yml`, `.github/workflows/main.yml`, `Dockerfile`, `README.md`, `CLAUDE.md`, `docs/DEPLOIEMENT.md`, `package.json`, `pnpm-lock.yaml`, `vitest.config.ts`.

**Suite du 03.12.** Supprimés : les 2 006 fichiers de `.manus/db`. Ajoutés : `client/src/lib/placeCoordinates.ts`, `zoneCoordinates.ts` · `server/lieux-des-cartes.test.ts`, `stockage-defaut-autonome.test.ts`, `test-support/lieux-de-la-base.ts`. Modifiés : `client/src/pages/CarteVarietes.tsx`, `GhostVarietiesExplorer.tsx`, `PatrimoineMenace.tsx`, `SourcingHub.tsx` · `server/storage.ts`, `server/_core/services.ts`, `server/standalone-garde-fou.test.ts` · `.env.example`, `.env.docker.example`, `docs/DEPLOIEMENT.md`, `CLAUDE.md`.

## Résultat de chaque vérification

État à la fin des étapes 0 à 5, dans la session. Les vérifications de la suite du 03.12 sont dans sa section.

| Vérification | Résultat |
|---|---|
| `pnpm test` | 116 fichiers, 1 585 tests passés, 1 ignoré. |
| `pnpm check` | Vert. |
| `pnpm check:full` | 6 erreurs, les mêmes qu'avant le lot (`TerroirMapPage.tsx` ×2, `DataIntegrityTab.tsx` ×3, `ZenodoTermReview.tsx` ×1). Aucune dans les fichiers portés. |
| `@ts-nocheck` | 32 fichiers, comme avant. |
| `pnpm build:standalone` | Vert. |
| `pnpm test:smoke` (MySQL 8, base de test) | 18 tests passés. |
| `pnpm test:standalone` (MySQL 8, Chromium) | 32 vérifications passées ; relancé trois fois de suite pour écarter un résultat instable. |
| Garde-fou, essai inverse | Avec `NOMINATIM_URL` pointé sur un domaine « forge », le test échoue (2 vérifications) : il détecte bien ce qu'il doit détecter. |
| Contenu de l'image (0c) | Vérifié sur le contexte de construction exporté. |
| Intégration continue, `dfb0b58c` (poussée 2) | Types, construction du client, test de fumée, audit de navigation : verts. |
| Intégration continue, `aabf012c` (poussée 4) | Les mêmes, verts. Garde-fou du mode autonome : vert, pour sa première exécution hors de la session. Image Docker (« Construire et publier ») : construite. |

Ce que le garde-fou a vu passer.

- **Procédures de lecture** : 1 020 appelées sans argument. 437 ont répondu, 582 ont refusé l'appel faute d'argument (`BAD_REQUEST`, attendu), 1 a répondu 500 (`extractionMethodsAdmin.getStats`, voir « reste ouvert »). Le serveur est resté debout.
- **Sorties du serveur** (toutes refusées par le test, aucune vers Manus) : `api.gbif.org` (16), `query.wikidata.org` (16), `eutils.ncbi.nlm.nih.gov` (2), `powo.science.kew.org` (2), `services.tropicos.org` (2), `nominatim.openstreetmap.org` (2). Ce sont les sources scientifiques que certaines procédures de lecture interrogent, et le géocodage.
- **Sorties du navigateur** sur les 13 pages : `tile.openstreetmap.org` (286 tuiles), `fonts.googleapis.com` (28, les polices du site), `exemple.test` (3, des images fictives de la base de test). Rien vers Manus ni vers Google Maps.
- **Par carte** : tuiles demandées à la bonne adresse, attribution « © OpenStreetMap contributors » et son lien, marqueurs des données de test posés (1 à 15 selon la page), un polygone de zone sur `/patrimoine-menace`, fenêtre ouverte au clic sur les 11 pages qui en ont une ; sur les 2 autres, le clic ouvre un panneau de la page.

## Ce qui n'a pas pu être vérifié

1. **Le rendu réel de chaque carte.** Le test rend les pages avec trois lignes par table et une image vide à la place des tuiles. Il ne dit rien de l'aspect avec des centaines de marqueurs, de la lisibilité des regroupements, ni des vraies tuiles. À regarder sur une copie de la base, page par page (adresses dans le tableau des cartes) : les marqueurs sont-ils au bon endroit, les fenêtres lisibles, les filtres justes, le regroupement utile.
2. **Trois cartes ne placent un marqueur que si le lieu figure dans une table de lieux connus** : `CarteVarietes` (pays d'origine), `SourcingHub` (pays), `GhostVarietiesExplorer` (dernier lieu documenté). Le test met un lieu connu dans une ligne de la base de test le temps du rendu, puis rétablit la valeur. *Suite du 03.12 : les valeurs absentes de la vraie base ont été ajoutées, voir plus haut.*
3. **`TerroirMap.tsx`** : aucune page ne le monte. Porté, vérifié par les types seulement. Un test échoue le jour où une page l'importe sans l'ajouter au garde-fou.
4. **Les vraies tuiles d'OpenStreetMap et le vrai Nominatim.** Aucune requête n'est sortie. Le géocodage est testé contre des réponses simulées, pas contre le service.
5. **`PatrimoineMenace`** attend `geographic_zones.coordinates` sous la forme d'une liste de `{lat, lng}`, comme l'ancienne page. La base de test ne sème aucun contour : le garde-fou en donne un à une zone le temps du rendu, et le polygone se dessine. *Suite du 03.12 : la vraie base contient deux formes, toutes deux lues maintenant.*
6. **L'image Docker dans la session.** `docker build` y a échoué sur un quota de Docker Hub (429) au téléchargement de `node:22-slim`, avant toute étape du projet. L'intégration continue l'a construite sur `aabf012c` ; je ne l'ai ni démarrée ni inspectée.
7. **L'état rouge du garde-fou en intégration continue.** Sur `54079d5d`, la tâche a été annulée par la poussée suivante : l'échec voulu n'a été constaté que dans la session.
8. **Le mode Manus** : construit (`pnpm build` vert en intégration continue), non exécuté — la règle 1 interdit de joindre un service Manus.
9. **L'envoi réel d'un fichier** et **un appel réel au modèle de langage** : seuls les refus sont testés.

## Ce qui reste ouvert

Décisions à prendre.

1. **Étape 6** : retirer `.manus/` de l'arbre. *Fait le 03.12, sur ton accord.*
2. **Tuiles d'OpenStreetMap en production.** Elles sont gratuites, sans garantie de service, et leur politique d'usage interdit l'usage intensif. Pour un site public fréquenté, prévoir un fournisseur de tuiles et le régler par `VITE_MAP_TILES_URL` (variable de dépôt GitHub du même nom, lue par `docker.yml`). *Décidé le 03.12 : fond par défaut tant que le site est privé.* Le site envoie bien l'en-tête Referer que la politique exige (aucun en-tête ne le supprime).
3. **`LLM_PROVIDER` absent vaut `disabled` en mode autonome.** Avant, il valait `manus` et échouait à l'appel. Le choix d'un fournisseur est hors de ce lot. *Accepté le 03.12.*
4. **`STORAGE_PROVIDER` absent vaut encore `manus`**, même en mode autonome : `/admin/services` affiche alors « non configuré ». Le guide demande de le régler ; faut-il le même défaut que pour le modèle de langage ? *Décidé le 03.12 : oui. Fait.*
5. **Le géocodage écrit directement dans `geographic_origins`**, comme avant le lot : pas de script `deploy/`, pas de table d'archive (règle 7), et rien ne dit à l'écran que la coordonnée est calculée (règle 8). Le traitement par lot n'écrit que dans des lignes sans coordonnées ; le géocodage d'une seule fiche, réservé à l'administration, remplace celles de la fiche choisie. À reprendre dans un lot qui a un brief. *Décidé le 03.12 : au lot D.*
6. **`geocodeBatch` est ouvert à tout compte connecté**, pas réservé à l'administration (`geocode`, lui, l'est). Inchangé ; à trancher au lot D. *Confirmé le 03.12.*

Relevé hors périmètre, non corrigé.

7. **`extractionMethodsAdmin.getStats` répond 500** : la requête lit `plant_extractions.method_id`, la colonne s'appelle `extraction_method_id`. Procédure réservée aux comptes connectés, donc hors du test de fumée du lot B.
8. **Sept autres appels à `storagePut`** ne sont pas gardés (`batch-import`, `ghost-variety-links`, `leaf-economies`, `plants`, `upload` ×2, `wikidata-sync`) : stockage désactivé, ils répondent encore 500.
9. **`AIChatBox` appelle `trpc.ai.chat`**, une procédure qui n'existe pas.
10. **`TerroirMapLeaflet`** insère le nom et le pays du terroir dans ses info-bulles sans les échapper (antérieur au lot). Sur `/carte-terroirs`, le panneau des filtres couvre une bonne part de la carte.
11. **`PatrimoineMenace`** : le composant `ZoneSpeciesPanel` reste inatteignable, comme avant.
12. **L'intégration continue ne lance pas `pnpm test`** tant qu'aucune base n'y est configurée : les trois tests rouges de la poussée 1 n'y ont rien fait échouer.
13. **Polices** : le site charge ses polices depuis `fonts.googleapis.com`. Ce n'est pas Manus, mais c'est un tiers.
14. **Deux pages de carte restent en `@ts-nocheck`** : `CarteContent.tsx`, `PatrimoineMenace.tsx`.

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule.

```sql
-- 1. Travail de géocodage restant : nombre de lieux, donc de lots de 20
--    (compter 1,1 s par lieu).
SELECT COUNT(*) AS sans_coordonnees, CEIL(COUNT(*) / 20) AS lots
FROM geographic_origins
WHERE latitude IS NULL OR longitude IS NULL;

-- 2. Coordonnées hors du globe : ces lignes n'ont plus de marqueur.
SELECT 'terroirs' AS t, id, name, latitude, longitude FROM terroirs
 WHERE latitude NOT BETWEEN -90 AND 90 OR longitude NOT BETWEEN -180 AND 180
UNION ALL
SELECT 'geographic_origins', id, name, latitude, longitude FROM geographic_origins
 WHERE latitude NOT BETWEEN -90 AND 90 OR longitude NOT BETWEEN -180 AND 180
UNION ALL
SELECT 'plants', id, name, latitude, longitude FROM plants
 WHERE latitude NOT BETWEEN -90 AND 90 OR longitude NOT BETWEEN -180 AND 180;

-- 3. Nombre de marqueurs par carte : dit où le regroupement compte.
SELECT (SELECT COUNT(*) FROM terroirs WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS terroirs,
       (SELECT COUNT(*) FROM geographic_origins WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS origines,
       (SELECT COUNT(*) FROM plants WHERE latitude IS NOT NULL AND longitude IS NOT NULL) AS plantes;

-- 4. Lieux à comparer aux tables écrites dans les pages : ceux qui n'y
--    figurent pas n'ont pas de marqueur.
--    CarteVarietes.tsx (countryCoordinates)
SELECT country_of_origin, COUNT(*) AS n FROM plant_varieties
 WHERE country_of_origin IS NOT NULL GROUP BY country_of_origin ORDER BY n DESC;
--    SourcingHub.tsx (COUNTRY_COORDS)
SELECT country, COUNT(*) AS n FROM extended_suppliers
 WHERE country IS NOT NULL GROUP BY country ORDER BY n DESC;
--    GhostVarietiesExplorer.tsx (LOCATION_COORDS)
SELECT last_documented_location, COUNT(*) AS n FROM ghost_varieties
 WHERE last_documented_location IS NOT NULL GROUP BY last_documented_location ORDER BY n DESC;

-- 5. Forme des zones de PatrimoineMenace. Relevé du 03.12 : 8 listes de
--    {lat, lng} (ARRAY) et 7 objets Polygon (OBJECT), toutes deux lues.
SELECT JSON_TYPE(coordinates) AS forme, COUNT(*) AS n FROM geographic_zones GROUP BY forme;
SELECT id, name, JSON_TYPE(coordinates) AS type, JSON_LENGTH(coordinates) AS points,
       JSON_EXTRACT(coordinates, '$[0]') AS premier_point
FROM geographic_zones;

-- 6. Textes qui contiennent du HTML : ils s'affichent maintenant tels quels
--    dans les fenêtres des cartes.
SELECT 'terroirs' AS t, COUNT(*) AS n FROM terroirs
 WHERE name REGEXP '[<>]' OR reputation REGEXP '[<>]' OR notes REGEXP '[<>]'
UNION ALL
SELECT 'geographic_origins', COUNT(*) FROM geographic_origins
 WHERE name REGEXP '[<>]' OR historical_context REGEXP '[<>]';

-- 7. Point 7 du relevé : la requête telle qu'elle devrait être écrite.
SELECT COUNT(DISTINCT extraction_method_id) AS n FROM plant_extractions;
```

Sur la copie, avec le site en mode autonome :

```bash
DATABASE_URL=mysql://…/perfumum_test pnpm test:db:load
pnpm build:standalone
DATABASE_URL=mysql://…/perfumum_test GARDE_FOU_ARTEFACTS=./captures pnpm test:standalone
```

`GARDE_FOU_ARTEFACTS` dépose une capture par carte et un résumé (`resume.json`). Le test refuse toute base dont le nom ne finit pas par `_test`.
