# Rapport du lot E — Navigation

État au 06.12.2026, après les étapes 0, 1, 1 bis, 2 et 3. Pull request en brouillon : #5, « Lot E — Navigation ». Branche `claude/friendly-maxwell-m9lf29`, partie du sommet de `main` (`0e0acc5`, qui porte la fusion du lot E0 et les trois fichiers du brief). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus.

Brief : `docs/BRIEF-LOT-E-2026-12-06.md` et son complément. Plan suivi : `docs/plan-du-site.tsv`, tel qu'il est versé dans le dépôt.

## L'essentiel

- **Le plan est rejoué contre le code à chaque poussée.** `server/plan-du-site.test.ts` vérifie les règles du tableur, puis compare chacune des 481 lignes au routeur. 351 lignes sont conformes ; les 130 autres sont dans `docs/plan-du-site-ecarts.txt`, chacune avec son constat. La liste ne peut que diminuer.
- **L'audit de navigation lit le menu.** Sur le menu d'avant le lot E0, il échoue sur les cinq liens morts ; sur le menu d'aujourd'hui, il n'en trouve aucun.
- **Les cinq pages « en erreur de procédure » du 16.11 s'ouvrent sans erreur** sur la base de test. Le garde-fou les ouvre désormais à chaque poussée.
- **L'étape 1 est faite** : entrée « Traditions olfactives » rétablie, `/terroirs` et `/varietes` redirigées vers leur onglet, huit secondes déclarations retirées du routeur, une route masquée rendue, MoleculesHub corrigée, dix pages ramenées à un en-tête et un pied de page.
- **Le tableur n'a pas été modifié.**
- **L'étape 1 bis est faite** (ton accord du 06.12). Plus aucune adresse n'affiche deux en-têtes ou deux pieds de page : 142 routes corrigées, une ligne chacune. Un seul fil d'Ariane par page, celui de l'en-tête, sauf sur treize fiches dont le fil porte le nom de l'objet. Le garde-fou ouvre les 396 pages gardées et compte. `/galerie-botaniques` a retrouvé sa route. L'audit de navigation ne compte plus les routes en commentaire.
- **L'étape 2 est faite.** Les huit pages qui affichaient « Sign in to continue » s'ouvrent sans session, avec l'en-tête et le pied de page du site. Leurs trois écritures restent, visibles seulement de qui peut s'en servir. Aucun droit d'accès n'a changé côté serveur.
- **L'étape 3 est faite.** Une seule table de redirections, produite à partir du tableur par `pnpm redirections`, et un seul composant, qui garde le paramètre, la requête et l'ancre et remplace l'entrée d'historique. 85 adresses y sont. `/gammes` et `/outils` servent leur page ; `/dashboard` mène à `/admin`.
- **À savoir.** Huit pages plantent sur la base de test, hors du périmètre du lot : les cinq déjà relevées, et trois croisées à l'étape 1 bis. Voir « Pannes relevées ».

## L'état des 481 lignes

| | Après l'étape 2 | Après l'étape 3 |
|---|---|---|
| Conformes | 278 | 351 |
| En écart | 203 | 130 |

Les lignes conformes sont 276 pages gardées à leur adresse (dont `/gammes` et `/outils`, depuis l'étape 3) et 75 adresses qui redirigent vers leur cible. Au début de l'étape 0, la liste des écarts comptait 206 lignes.

| Constat | Lignes | Étape qui le lève |
|---|---|---|
| Page renommée : l'adresse canonique n'est pas encore servie, l'ancienne affiche encore sa page | 120 | 4 (51 outils sous `/admin`) et 5 (69 pages publiques) |
| Adresse redirigée, mais vers l'adresse actuelle de sa cible, qui n'a pas encore son adresse canonique | 10 | 4 (huit lignes) et 5 (`/admin/europeana-map`, `/cannabis-landraces`) |

Le détail, ligne par ligne, est dans `docs/plan-du-site-ecarts.txt`.

**Garde-fou 3 du brief.** Avant de rediriger, j'ai comparé, pour chaque ligne « rediriger », le composant servi à l'adresse et celui servi à l'adresse actuelle de la cible. Ils étaient identiques partout, sauf les trois exceptions prévues : `/gammes-hub` et `/outils-hub` (leur page est passée à l'adresse courte) et `/dashboard`. Aucune redirection de l'étape 3 n'a remplacé une page par une autre.

## Modifications de `docs/plan-du-site.tsv`

Aucune.

## Suppositions [H] vérifiées

| Supposition | Verdict | Comment |
|---|---|---|
| `/resines-encens`, `/plantes/par-molecule`, `/europeana-map`, `/ghost-variety/:id` s'affichent sans l'en-tête du site | Confirmée, pour les quatre | Chromium : aucun en-tête, aucun pied de page. Corrigé. |
| Les cinq pages en « erreur de procédure » le 16.11 n'ont pas été revérifiées (complément) | Elles s'ouvrent | `/admin/data-quality`, `/conservation`, `/graphe-familles-chimiques`, `/reseau`, `/smiles` : onglets ouverts, aucune procédure en échec, console vide. Sur la base de test, connecté en administrateur. Ce n'est pas la vraie base : voir « Ce qui n'a pas pu être vérifié ». |
| MoleculesHub écrit `/molecules?tab=…` alors qu'elle est servie à `/molecules-hub` (brief, « à vérifier dans un navigateur ») | Confirmée | Un clic sur le deuxième onglet mène à `/molecules?tab=familles`, qui affiche la page Molécules : on quitte la page à onglets. Corrigé. |
| `/terroirs` et `/varietes` ouvrent l'onglet Plantes | Confirmée | Corrigé. |
| `/parcours-olfactif` « charge sans erreur » sans session (étape 2, vu en passant) | Infirmée | Sans session, la page affiche « Sign in to continue », comme les sept autres pages de l'étape 2. Avec session, elle s'affichait sans en-tête. Corrigé à l'étape 2. |

Les autres suppositions [H] du tableur (30 lignes) concernent des pages qui se recoupent ou d'anciennes versions : elles ne commandent aucune action des étapes 0 et 1.

## Ce qui est fait, commit par commit

### Étape 0

| Commit | Contenu |
|---|---|
| `c7d1b4f` | `server/plan-du-site.test.ts` et `server/test-support/plan-du-site.ts`. Première partie, les règles du tableur : 481 lignes, neuf colonnes, sept rubriques publiques et « admin », valeurs connues, 37 lignes à trancher, dix entrées de menu au plus par rubrique (66 publiques, 10 d'administration), adresses canoniques uniques, cibles jamais redirigées, « admin » si et seulement si l'adresse canonique commence par `/admin`, 84 redirections et un retrait, neuf onglets. Seconde partie, le code : chaque route de `App.tsx` a sa ligne, et chaque ligne est conforme ou figure dans `docs/plan-du-site-ecarts.txt` avec le même constat. La lecture de `App.tsx` (`client-routes.ts`) donne maintenant le composant servi. Le test tourne dans le workflow « Liens internes ». |
| `206e618` | `analyze-navigation.py` lit `client/src/config/navigationConfig.ts`, hors commentaires, et sort avec le code 1 s'il trouve un lien cassé. |
| `642958b` | Garde-fou : les cinq pages en erreur de procédure le 16.11, ouvertes dans Chromium, onglets compris. |

Le tableur n'avait pas à être copié : il était déjà dans `docs/` (complément).

### Étape 1

| Commit | Contenu |
|---|---|
| `c60a279` | Les tests, poussés seuls avant les correctifs (règle 9). Seize échecs attendus : huit adresses déclarées deux fois, une route masquée, l'entrée de menu, `/terroirs`, `/varietes`, dix pages à zéro ou deux en-têtes, l'onglet de MoleculesHub. |
| `9da756f` | Menu : « Traditions Olfactives » revient et mène à `/civilisations`, en attendant l'étape 5. |
| `0a526c1` | `/terroirs` et `/varietes` redirigent vers `/plantes?tab=terroirs` et `/plantes?tab=varietes`. `MAP_PAGES` : l'entrée de `TerroirsMap.tsx` ouvre `/terroirs-legacy` (voir ci-dessous). |
| `dbeff98` | Routeur : les huit secondes déclarations passent en commentaire daté ; `/san-andres/echantillon/new` est déclarée avant `/san-andres/echantillon/:id`. |
| `4587e16` | MoleculesHub écrit l'onglet sur l'adresse où elle est servie. |
| `6b7bae6` | Dix pages : un en-tête, un pied de page. Page Molécules : un seul fil d'Ariane. |
| `4c4f1d1` | Garde-fou : l'entrée de `TerroirsMap.tsx` n'attend plus de bulle Leaflet (la page ouvre une fiche au clic). |

**Ce que le lot E0 avait déjà fait**, vérifié et laissé tel quel : `/tabacs-niche` dans le menu, les trois entrées retirées en commentaire, `/accords` et `/formules-reference`, `/outils/generateur-formules`, les huit pages qui plantaient.

**`MAP_PAGES` et `/terroirs`.** L'entrée de `components/TerroirsMap.tsx` ouvrait `/terroirs`, puis l'onglet « Carte ». Or `/terroirs` affichait l'Atlas des plantes : la carte rendue était celle de `CarteContent`, déjà couverte par l'entrée suivante, et `TerroirsMap` n'était pas testée. Seule la page Terroirs la monte, à `/terroirs-legacy` : l'entrée ouvre maintenant cette adresse. À l'étape 5, elle suivra la page à `/anciennes/terroirs`.

**En-têtes : ce qui a été fait, page par page.**

| Adresse | Avant | Correction |
|---|---|---|
| `/molecules` | 2 en-têtes, 2 pieds de page, 3 fils d'Ariane | La page porte son en-tête : route sans habillage (`LazyRouteRaw`). Le `<Breadcrumbs />` de la page, qui répétait le fil d'Ariane de l'en-tête, passe en commentaire daté. |
| `/molecules-hub`, `/recettes`, `/outils-hub`, `/reseau-axes`, `/graphe-relations` | 2 en-têtes, 2 pieds de page | Route sans habillage. Le contenu des pages n'est pas touché. |
| `/resines-encens`, `/plantes/par-molecule` (et son alias `/plants/by-molecule`), `/europeana-map`, `/ghost-variety/:id` | Ni en-tête ni pied de page | Route habillée (`LazyRoute`). Le contenu des pages n'est pas touché. |

`/admin/europeana-map`, même composant, reste sans en-tête : c'est une adresse d'administration, que l'étape 3 redirige.

### Étape 1 bis

| Commit | Contenu |
|---|---|
| `7eea5a8` | Les tests, poussés seuls avant les correctifs (règle 9). Garde-fou : chaque page gardée du plan, ouverte dans Chromium, affiche un en-tête, un pied de page et un seul fil d'Ariane ; 254 pages en défaut sur 396. Plan du site : `/galerie-botaniques` sort de la liste des écarts. L'en-tête et le pied de page du site portent un repère (`data-site-header`, `data-site-footer`). Le serveur du garde-fou reçoit `TRUST_PROXY=1`, comme sur Render : chaque page du balayage a sa propre adresse pour le limiteur de débit. |
| `3ccf617` | En-têtes : 142 routes de `App.tsx` cessent d'habiller une page qui porte déjà son en-tête (`LazyRoute` devient `LazyRouteRaw`, ou la route perd `<WithLayout>`). Aucun fichier de page n'est touché. |
| `04c70b2` | `/galerie-botaniques` : la route est rétablie, le commentaire faux retiré. |
| `2d0f3ee` | Fil d'Ariane : un seul par page. La règle tient dans les composants (`Breadcrumbs`, `DynamicBreadcrumb`, `layout/Breadcrumb`, et un nouveau `FilDeLaPage` autour des fils écrits à la main dans 17 pages). |
| `1f7e4c8` | `analyze-navigation.py` lit le routeur hors commentaires. |

**En-têtes : comment les 142 routes ont été choisies.** Deux lectures, qui donnent la même liste : le code (la route habille la page, et le fichier de la page rend `<Header />`) et Chromium (deux en-têtes à l'écran). Avant de corriger, j'ai mesuré ce que ces pages affichent pendant le chargement des données, en retardant les réponses du serveur : toutes montrent déjà leur propre en-tête. Retirer l'habillage de la route ne les en prive donc à aucun moment.

**Les neuf pages à compte impair.** Elles avaient deux causes, que le compte mêlait.

| Pages | Ce qui se passait | Suite |
|---|---|---|
| `/prototypes`, `/laboratoire`, `/civilisations`, `/installations`, `/favoris` (2 en-têtes, 3 pieds) | Même cause que les autres (route qui habille), plus un petit pied de page écrit dans la page (« © 2025 PERFUMUM — Recherche Olfactive »), au-dessus de celui du site. | Route corrigée : un en-tête, un pied de page du site. Le petit pied de la page est du contenu : il reste, je ne l'ai pas touché. `/admin` et `/bio-mineralis` en ont un aussi. |
| `/prototypes/:code`, `/compare` (2 en-têtes, 1 pied) | Même cause. Mais la page n'écrit pas de pied de page dans un de ses états : « Prototype non trouvé », et « Aucune molécule sélectionnée ». | Route corrigée : un en-tête. Dans ces deux états, la page n'a plus de pied de page (elle n'avait que celui de la route). C'est du contenu de page : listé comme exception du test, avec sa raison. Voir aussi les pannes relevées, point `/compare`. |
| `/recherche/fondements-theoriques` (1 en-tête, 3 pieds), `/systeme` (2 en-têtes, 1 pied) | Faux positifs de mon premier comptage : deux citations signées par une balise `<footer>`, et un bandeau de titre écrit dans une balise `<header>`. | Rien à corriger. Le test compte maintenant l'en-tête et le pied de page du site par leur repère. |
| `/bio-mineralis` (1 en-tête, 2 pieds) | Le petit pied de page de la page, sous celui du site. | Rien à corriger côté route. |

**Fil d'Ariane : la règle appliquée.** Celui de l'en-tête partout. Le fil d'une page reste, et celui de l'en-tête se masque, quand trois conditions sont réunies : la page est une fiche (route à paramètre), elle donne un libellé à son fil (le nom de l'objet), et elle ne l'a pas déjà transmis à l'en-tête. Une page sans l'en-tête du site garde son fil comme avant. Rien n'est retiré des pages : leurs fils restent dans leur code.

Les pages où le fil de la page reste (treize adresses, douze pages, vues dans Chromium) :

| Adresse | Fil affiché | Ce que montrait l'en-tête |
|---|---|---|
| `/terpene/:id` | Résines CBD › Terpènes › nom | Molécules › Terpènes › Myrcène (libellé fixe, faux) |
| `/resine-cbd/:id` | Résines CBD › nom | Resine Cbd › 1 |
| `/etudes-climatiques/:id` | Études Climatiques › nom | … › 1 |
| `/archives-terrain/:id` | Archives Terrain › nom | … › 1 |
| `/protocoles-moleculaires/:id` | Protocoles Moléculaires › nom | … › 1 |
| `/san-andres/echantillon/:id` | San Andrés › Leaf Economies › espèce | San Andrés › Echantillon › 1 |
| `/ghost-variety/:id` | Variétés fantômes › nom | Ghost Variety › 1 |
| `/ghost-variety/:id/upload-image` (outil) | Variétés fantômes › nom › Ajouter une image | Ghost Variety › 1 › Upload Image |
| `/varietes/:id` | Variétés › nom | Variétés › 1 |
| `/plants/:id/edit` (outil) | Plantes › Modifier | Plantes › 1 › Edit |
| `/recettes-finales/:id`, `/final-recipes/:id` | Recettes Finales › nom | … › 1 |
| `/raw-materials/:id` | Matières Premières › nom | … › 1 |

Trois fiches transmettaient déjà le nom à l'en-tête (`/molecules/:id`, `/plantes/:id`, `/tabac/:id`) : l'en-tête y garde son fil, avec le nom.

**Fil d'Ariane : ce que la règle fait perdre.** Sur quelques pages sans paramètre, le fil de la page disait mieux que celui de l'en-tête, qui lit une table écrite à la main (`DynamicBreadcrumb.tsx`) : `/plants/new` (« Nouvelle plante », l'en-tête dit « New »), `/admin/plants/new` (« Plantes › Nouvelle », l'en-tête dit « Plants › New »), `/plantes/par-molecule` (« Plantes par molécule », l'en-tête dit « Par Molecule »), les trois pages `/contributor/…`. Sur la plupart des autres, c'est l'inverse : le fil de la page n'avait ni accents ni rubrique parente. Compléter la table de l'en-tête pour ces pages est une retouche de contenu, que je n'ai pas faite ; les nouveaux titres de l'étape 6 la rendront de toute façon nécessaire.

**Autre mécanisme possible, non retenu.** Les trois fiches citées plus haut transmettent leur nom à l'en-tête par `useBreadcrumbSegments`. Faire de même pour les onze autres donnerait un fil unique, toujours au même endroit ; il faudrait modifier chaque page. Tu as demandé de garder le fil de la page : c'est ce qui est fait.

**`/galerie-botaniques`.** La page ne fait que lire : ses onze fiches sont écrites dans son fichier, elle n'appelle pas le serveur, n'envoie ni ne supprime rien. Sa route est donc rétablie. Les fiches s'affichent sans illustration : leurs images venaient du stockage Manus et ont été retirées au lot A.

**Les exceptions du test** (`server/test-support/pages-gardees.ts`), chacune avec sa raison. `/parcours-olfactif` en faisait partie jusqu'à l'étape 2 :

| Page | Ce qu'elle affiche | Raison |
|---|---|---|
| `/login`, `/404` | Ni en-tête ni pied de page | Pages plein écran par construction. |
| `/compare`, `/prototypes/:code` | Un en-tête, pas de pied de page | L'état vide de la page n'en écrit pas (voir plus haut). |
| `/spectres-masse`, `/recette/:id`, `/storyline/:slug`, `/landraces/:slug` | Non comptées | Elles plantent sur la base de test (pannes relevées). |

Une page d'administration peut n'avoir ni en-tête ni pied de page du site : 68 sur 131 n'en ont pas. Leur coquille relève du lot D ; le test y vérifie seulement qu'aucun n'est en double.

### Étape 2

| Commit | Contenu |
|---|---|
| `6c3962c` | Le test, poussé seul avant le correctif (règle 9). Le garde-fou ouvre sans session les huit pages : chacune affiche son titre, un en-tête, un pied de page, et pas « Sign in to continue ». Les boutons des trois écritures ne s'affichent pas sans session, et restent là pour l'administrateur. `/parcours-olfactif` sort des exceptions du test de l'étape 1 bis. |
| `4f25b0d` | Le correctif. Dans les huit pages, `DashboardLayout` est remplacé par `PageOuverte`, une simple marge ; l'en-tête et le pied de page viennent de la route. `/parcours-olfactif` passe à `LazyRoute` ; les sept autres routes l'étaient déjà. |

Les huit pages : `/historic-cigarettes`, `/molecular-transformations`, `/perique-compounds`, `/tabacs-naturels`, `/tabacs-originaux`, `/tps-genes`, `/parcours-olfactif`, `/parcours/:code`.

**Les droits d'accès.** Rien ne change côté serveur. Les procédures de lecture de ces pages étaient déjà publiques : c'est le gabarit, et lui seul, qui fermait la page. Les trois écritures étaient déjà protégées par le serveur ; leur bouton suit maintenant la même règle, pour qu'un visiteur ne voie pas un bouton qui lui répondrait par un refus.

| Page | Écriture | Procédure | Qui voit le bouton |
|---|---|---|---|
| `/molecular-transformations` | « Ajouter une transformation » | `research.createMolecularTransformation` (administrateur) | L'administrateur |
| `/tps-genes`, onglet des liaisons | « Auto-liaison » | `autoLinkTpsGenesToMolecules` (session) | Un utilisateur connecté |
| `/tps-genes`, onglet des liaisons | Corbeille d'une liaison | `deleteTpsGeneMoleculeLink` (administrateur) | L'administrateur |

Avant, un utilisateur connecté sans le rôle d'administrateur voyait « Ajouter une transformation » et la corbeille, et recevait un refus au clic. Il ne les voit plus.

**Ce que la page perd.** `DashboardLayout` affichait une barre latérale à gauche, avec une seule entrée, « Accueil », et le nom de l'utilisateur connecté. Elle n'apparaît plus sur ces huit pages : l'en-tête du site porte le menu et le compte. Le fichier `DashboardLayout.tsx` reste, et sept pages d'administration s'en servent encore.

### Étape 3

| Commit | Contenu |
|---|---|
| `6e91772` | Les tests, poussés seuls avant le correctif (règle 9), avec ce qu'il leur faut pour lire une table : le lecteur de routes des tests (`client-routes.ts`) et le script qui dit ce que la table doit contenir (`tools/redirections.ts`). Plan du site : aucune redirection ne s'écrit dans `App.tsx` ; la table versionnée est celle que le script produit ; chaque ligne mène en un saut à une page. Liste des écarts ramenée à 130 lignes. Garde-fou : paramètre, requête, ancre et entrée d'historique ; les cinq adresses de gamme ; `/gammes` et `/outils` ; `/dashboard` ; chaque ligne de la table, ouverte dans Chromium. |
| `8f211b8` | La table (`client/src/config/redirections.json`, 85 lignes), le composant (`Redirection.tsx`), la commande `pnpm redirections`. `App.tsx` déroule la table et perd les 85 routes correspondantes. `/gammes` et `/outils` servent `GammesHub` et `OutilsHub`, qui écrivent leur nouvelle adresse au changement d'onglet. `/dashboard` redirige vers `/admin`. `analyze-navigation.py` lit la table. `LegacyRedirect.tsx` est retiré. |
| `4baa00f` | Les huit liens vers `/dashboard` mènent à `/admin`. |
| `d24a3bd` | Les liens vers les pages des gammes et des outils suivent leur adresse : menu, cartes de la vue d'ensemble, visites guidées, barre du bas sur mobile. |

**Comment la table se fait.** `pnpm redirections` lit deux fichiers et n'en écrit qu'un. Le tableur dit quelles adresses ne font plus que mener à une page. `App.tsx` dit où chaque page est servie aujourd'hui. La cible d'une redirection est cette adresse-là : l'adresse canonique si la page y est déjà, son adresse actuelle sinon. Une redirection mène donc toujours à une page en un seul saut.

Aux étapes 4 et 5, renommer une page tiendra en deux gestes : changer l'adresse de sa route dans `App.tsx`, relancer `pnpm redirections`. L'ancienne adresse entre alors dans la table, et les redirections qui visaient cette page suivent. La table ne se modifie pas à la main : le test du plan la compare à ce que le script produit, et le script refuse d'écrire si une adresse à rediriger affiche encore une page.

**Comment le routeur la lit.** Le routeur retient la première route qui correspond. La table a donc deux groupes : les 82 adresses fixes, déroulées avant toute page, et les 3 adresses à paramètre (`/plants/:id`, `/molecule/:id`, `/final-recipes/:id`), déroulées après toutes les pages. Ainsi `/plants/:id` ne prend pas `/plants/new`, et aucune route à paramètre d'une page ne masque une redirection fixe. Le test du plan vérifie cet ordre.

**Ce que garde une redirection.** Le paramètre, repris tel qu'il est écrit dans l'adresse ; la chaîne de requête ; l'ancre. Quand la redirection ouvre un onglet, l'onglet s'ajoute à la requête et l'emporte sur un `tab` déjà présent. L'entrée d'historique est remplacée : « Précédent » ramène à la page d'avant. Le garde-fou le vérifie dans Chromium, à l'ouverture directe et par un lien du site.

**Les 85 lignes.**

| Ce qu'était l'adresse | Lignes |
|---|---|
| Elle affichait en double la page de sa cible | 72 |
| Elle redirigeait déjà, par une ligne écrite à la main dans `App.tsx` (cinq gammes, `/accords`, `/formules-reference`, `/outils-formulation`, `/terroirs`, `/varietes`) | 10 |
| `/gammes-hub`, `/outils-hub` : leur page est passée à `/gammes` et à `/outils` | 2 |
| `/dashboard` : sa page, un message de diagnostic, n'est plus servie ; le fichier `DashboardMinimal` reste | 1 |

Neuf lignes ouvrent un onglet, comme le complément du brief les compte : `/accords`, `/formules-reference`, les cinq gammes, `/terroirs`, `/varietes`.

**Dix cibles provisoires.** Leur page n'a pas encore son adresse canonique ; la redirection mène à son adresse d'aujourd'hui.

| Adresse | Mène aujourd'hui à | Mènera à | Étape |
|---|---|---|---|
| `/gallery` | `/galerie` | `/admin/galerie` | 4 |
| `/batch-import` | `/galerie/import` | `/admin/galerie/import` | 4 |
| `/contributor/add` | `/contributor` | `/admin/contributions/ajouter` | 4 |
| `/contributor/links` | `/plant-molecule-linking` | `/admin/liaisons/plantes-molecules` | 4 |
| `/enrichment` | `/enrichissement` | `/admin/enrichissements` | 4 |
| `/plantes-varietes/new` | `/varietes/new` | `/admin/varietes/nouvelle` | 4 |
| `/stock-dashboard`, `/tableau-inventaire` | `/inventory-dashboard` | `/admin/inventaire` | 4 |
| `/admin/europeana-map` | `/europeana-map` | `/carte-europeana` | 5 |
| `/cannabis-landraces` | `/landraces` | `/landraces-cannabis` | 5 |

**`/admin/europeana-map` et `/admin/extraction-methods`** affichaient leur page sans l'en-tête du site. Elles mènent maintenant à la page publique, qui le porte. C'est ce que le tableur demande (« même composant que la page publique »).

**`/dashboard`.** La ligne est à trancher ; je l'ai appliquée telle qu'elle est écrite. Les huit liens repointés : trois sur l'accueil (« Accéder au Dashboard », « Dashboard Analytics », « Accéder »), deux dans les nouveautés, un sur la page Outils et un dans les visualisations (« Dashboard Statistiques »), et la dernière étape de la visite guidée (« Conclusion — Dashboard »). Je n'ai pas touché aux libellés. Un fait pour ta décision : plusieurs promettent des statistiques ou une synthèse du projet, et mènent maintenant à la page d'administration. `/statistiques` (les statistiques olfactives) correspondrait mieux à ces libellés.

**Un composant de redirection retiré.** `client/src/components/LegacyRedirect.tsx` portait `SimpleRedirect` et `LegacyRedirect`. Plus rien ne les utilise, et le brief veut un seul composant : le fichier est retiré. Ce n'est pas une page.

## Les six composants qu'aucune adresse n'atteint

Le brief en compte sept. `GenerateurFormules` est de nouveau servi depuis le lot E0 (`/outils/generateur-formules`). Les fichiers des six autres restent en place.

| Composant | Adresse où il était déclaré en second | Ce qu'il montre | Page servie à sa place |
|---|---|---|---|
| `Inventaire` (721 lignes) | `/inventaire` | « Inventaire » des matières du laboratoire (huiles essentielles, absolus, résinoïdes), avec filtres et un formulaire d'ajout. Lit `laboratoire.list`, écrit par `laboratoire.create`. | `RawMaterialsInventory` |
| `FormulesReference` (717 lignes) | `/formules-reference` | Les 16 formules de référence, lues dans un fichier du dépôt (`FORMULES_REFERENCE_16.json`) : filtre par famille, composition, molécules, profil radar, guide d'utilisation. Aucun appel au serveur. | Redirection vers l'onglet Formules de `/recettes` (`FormulesReferenceContent`, 402 lignes) |
| `ChemotypesExplorer` (382 lignes) | `/chemotypes` | « Explorateur de Chémotypes » : un onglet par chémotype des plantes qui en ont plus de deux. Lit `plants.list` en entier. | `Chemotypes` |
| `MatieresPremieres` (412 lignes) | `/matieres-premieres` | Liste filtrable des matières premières par type et par famille olfactive, avec compteurs. Lit `rawMaterials.getFiltered` et `rawMaterials.getStats`. | `RawMaterialsInventory` |
| `RawMaterials` (417 lignes) | `/raw-materials` | « Matières Premières » : grille ou regroupement par catégorie, origines botaniques et profils olfactifs. Lit `rawMaterials.getAll` et `contentStats.getAll`. | `RawMaterialsInventory` |
| `Statistics` (214 lignes) | `/statistiques` | « Statistiques Globales » : répartition par gamme, dix premières familles chimiques, évolution de la recherche, export PDF. Lit `molecules.getGlobalStats` et `molecules.getTimelineData`. | `OlfactiveStats` |

Les deux autres secondes déclarations n'avaient pas de composant propre : `/outils/editeur-formulation` (une redirection vers le hub, masquée par la page) et `/ifra` (`IFRACompliance`, toujours servie à `/conformite-ifra`).

## Résultat de chaque vérification

Environnement : MySQL 8.0 dans un conteneur local, schéma du 14.11 et lignes synthétiques (`pnpm test:db:load`), Chromium, site construit par `pnpm build:standalone`.

### Après les étapes 0 et 1

| Vérification | Résultat |
|---|---|
| `server/plan-du-site.test.ts` | 17 tests verts. 277 lignes conformes, 204 dans la liste des écarts, aucune hors liste. |
| `server/liens-internes.test.ts` | 12 tests verts. |
| `pnpm test` | 123 fichiers, 1 700 tests verts, 1 ignoré (celui d'avant le lot). |
| `pnpm check` | Aucune erreur de type. |
| `pnpm build:standalone` | Construit sans erreur, sur l'arbre qui porte tous les correctifs. |
| `python3 analyze-navigation.py` | Code 0 : aucun lien cassé, menu compris (99 adresses lues dans le menu). |
| Le même audit, sur le menu du commit `40d35a4` | Code 1 : cinq liens cassés, les cinq du brief. |
| `pnpm test:standalone` (garde-fou) | 68 tests verts sur 68, en 150 secondes, sur l'arbre final. Au premier passage complet, 67 sur 68 : la carte de `/terroirs-legacy` s'affichait (tuiles et marqueurs), mais le test attendait une bulle Leaflet au clic, alors que cette page ouvre une fiche. L'entrée de `MAP_PAGES` est corrigée (`popup: false`, commit `4c4f1d1`). |
| Tests de l'étape 1 sur le site d'avant les correctifs | Rouges, comme attendu : 3 échecs sans navigateur, 13 dans Chromium. |
| Balayage de toutes les adresses dans Chromium, sans session, avant les correctifs (essai à la main) | 479 adresses ouvertes. Résultats repris dans « Ce qui reste ouvert ». |
| Captures des dix pages corrigées (essai à la main) | Regardées une à une pour `/molecules`, `/resines-encens`, `/europeana-map`, `/ghost-variety/1` et `/plantes/par-molecule` : un en-tête, la page dessous, rien de recouvert. Sur `/ghost-variety/1` et `/plantes/par-molecule`, le fil d'Ariane de l'en-tête s'ajoute à celui que la page portait déjà : c'est le cas de la plupart des pages du site (point 1 de « Ce qui reste ouvert »). Les cinq autres ne sont vérifiées que par le garde-fou. |
| Intégration continue | Sur `4c4f1d1` (dernier commit de code) : « Liens internes » (avec le plan du site), « Procédures publiques de lecture », « Serveur autonome, procédures de lecture et cartes » et « Construire et publier » verts ; « Déployer sur Render » ignoré (hors `main`). Sur `c60a279` (les tests seuls) : « Liens internes » et le garde-fou rouges, comme attendu. |

### Après l'étape 1 bis

| Vérification | Résultat |
|---|---|
| Test de l'étape 1 bis sur le site d'avant les correctifs | Rouge, comme attendu : 254 pages en défaut sur 396 (deux en-têtes, deux ou trois fils d'Ariane, `/galerie-botaniques` sans page). |
| Le même, après les 142 routes | 18 pages en défaut, toutes pour un second fil d'Ariane écrit à la main. |
| Le même, à la fin | Vert : 396 pages gardées, en deux minutes. |
| `server/plan-du-site.test.ts` | 20 tests verts. 278 lignes conformes, 203 dans la liste des écarts. |
| `pnpm test` | 123 fichiers, 1 703 tests verts, 1 ignoré. |
| `pnpm check` | Aucune erreur de type. |
| `pnpm build:standalone` | Construit sans erreur. |
| `python3 analyze-navigation.py` | Code 0 : 481 routes lues hors commentaires, les mêmes que l'analyseur de TypeScript du test du plan ; aucun lien cassé. |
| Le même audit, sur le routeur d'avant le rétablissement de `/galerie-botaniques` | Code 1 : un lien cassé, celui de la recherche globale vers cette adresse. |
| `pnpm test:standalone` (garde-fou complet) | 76 tests verts sur 76, en 4 minutes 30 (150 secondes avant l'étape 1 bis). |
| Balayage des 481 adresses dans Chromium, après les correctifs (essai à la main, connecté) | Aucune adresse à deux en-têtes ou deux pieds de page. Aucune page avec l'en-tête du site et sans fil d'Ariane, hors l'accueil. |
| Captures (essai à la main, sans session) | `/varietes/1` et `/ghost-variety/1` : le fil de la page, avec le nom, et pas celui de l'en-tête. `/galerie-botaniques` : un en-tête, un fil, onze fiches sans illustration. `/programmes-recherche` : un seul fil. |
| Intégration continue | Sur `44ce7a1` (dernier commit de l'étape 1 bis) : « Liens internes », « Procédures publiques de lecture », « Construire et publier », et les contrôles que la pull request a déclenchés (« Build Client », « TypeScript Check », « Integration Tests », « audit-navigation ») verts. Le garde-fou y a été **annulé**, pas rouge : la poussée suivante est arrivée pendant qu'il tournait, et son workflow annule le passage en cours. Son résultat sur le code de l'étape 1 bis se lit donc sur le commit de l'étape 2. Sur `7eea5a8` (les tests seuls) : garde-fou rouge, comme attendu. |

### Après l'étape 2

| Vérification | Résultat |
|---|---|
| Test de l'étape 2 sur le site d'avant le correctif | Rouge, comme attendu : neuf échecs, les huit pages sans session et la rubrique Découvrir de l'étape 1 bis (`/parcours-olfactif`, sortie des exceptions). |
| Le même, après le correctif | Vert : huit pages sans session, deux pages rouvertes en administrateur pour leurs boutons. |
| `pnpm test:standalone` (garde-fou complet) | 86 tests verts sur 86, en 4 minutes 50. |
| `pnpm test` | 123 fichiers, 1 703 tests verts, 1 ignoré. |
| `pnpm check` | Aucune erreur de type. |
| `pnpm build:standalone` | Construit sans erreur. |
| `python3 analyze-navigation.py` | Code 0. |
| Les huit pages dans Chromium, sans session (essai à la main) | Titre affiché, un en-tête, un pied de page, aucun bouton d'écriture, console vide. Sur `/parcours/code-1`, le nom du parcours est le titre d'une carte, pas une balise de titre : le test le cherche comme texte. |
| Intégration continue | Sur `4f25b0d` : tous les contrôles verts, garde-fou compris (deux passages : la poussée et la pull request). C'est aussi le premier résultat vert du garde-fou dans l'intégration continue pour le code de l'étape 1 bis. Sur `6c3962c` (le test seul) : garde-fou rouge, comme attendu ; le reste vert. |

### Après l'étape 3

| Vérification | Résultat |
|---|---|
| Tests de l'étape 3 sur le site d'avant le correctif | Rouges, comme attendu : 6 échecs sans navigateur (plan du site, liens internes), 17 dans Chromium. |
| `server/plan-du-site.test.ts` | 23 tests verts. 351 lignes conformes, 130 dans la liste des écarts. |
| `server/liens-internes.test.ts` | 12 tests verts. Il lit la table avec `App.tsx` : chaque redirection mène à une page, jamais à une autre redirection. |
| `server/table-des-redirections.test.ts` | 7 tests verts : le calcul de l'adresse d'arrivée. |
| `pnpm redirections --verifier` | La table versionnée est à jour : 85 redirections (82 fixes, 3 à paramètre). |
| `pnpm test` | 124 fichiers, 1 713 tests verts, 1 ignoré. |
| `pnpm check` | Aucune erreur de type. Aussi sur le commit des tests seuls. |
| `pnpm build:standalone` | Construit sans erreur. |
| `python3 analyze-navigation.py` | Code 0 : 481 routes, table comprise ; aucun lien cassé. |
| `pnpm test:standalone` (garde-fou complet) | 101 tests verts sur 101, en 5 minutes 40. Les 85 lignes de la table sont ouvertes une à une dans Chromium : chacune arrive à l'adresse que la table donne. |
| Intégration continue | Sur `d24a3bd` : tous les contrôles verts, garde-fou compris. Sur `6e91772` (les tests seuls) : « Liens internes » (avec le plan du site) et le garde-fou rouges, comme attendu ; le reste vert, types compris. |

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Tout est vérifié sur la base de test. Les cinq pages en erreur de procédure s'y ouvrent ; je ne sais pas ce qu'elles font sur les données réelles. Requêtes en fin de rapport.
- **Les pages sans session, une à une.** Le garde-fou travaille connecté en administrateur, sauf pour les huit pages de l'étape 2. Le balayage sans session a été fait une fois, à la main, à trois pages de front : il a déclenché le limiteur de débit sur 117 pages. Les comptes d'en-têtes n'en dépendent pas ; les erreurs de procédure relevées sans session, si.
- **Les 85 redirections, au-delà de l'adresse d'arrivée.** Le garde-fou vérifie que chacune arrive à la bonne adresse, et le test du plan que cette adresse sert une page. Il ne rouvre pas la page d'arrivée pour chaque ligne ; les pages gardées sont ouvertes par le balayage de l'étape 1 bis.
- **L'aspect.** J'ai regardé les captures des dix pages corrigées, pas jugé leur mise en page au-delà de l'en-tête et du pied de page.

## Ce qui reste ouvert

### Décisions prises le 06.12, et ce qui en a été fait

| Point | Décision | État |
|---|---|---|
| 1. Deux en-têtes, deux fils d'Ariane | Étape 1 bis | Faite. Voir « Étape 1 bis ». |
| 2. `/galerie-botaniques` | Rétablir la route si la page ne fait que lire | Faite : elle ne fait que lire. |
| 3. `analyze-navigation.py` | Lire le routeur comme le test du plan | Fait. |
| 4 et 5. Pannes relevées | Confiées à la session « suite du lot E0 » | Je n'y ai pas touché. La liste est ci-dessous, avec trois pannes de plus. |
| 6. `/historique-formules` | La ligne reste à trancher | Rien de fait. |
| 7. `LeafEconomyForm` | À l'étape 4 | Voir l'étape 4. |
| 10. `CLAUDE.md` | En fin de lot | Pas encore touché. |
| 11. Pull request | En brouillon | Ouverte : #5. |

### Pannes relevées, non corrigées (hors périmètre)

**4. Huit pages plantent à l'ouverture, sur la base de test** (écran « An unexpected error occurred. »), rouvertes une à une. Les cinq premières lignes datent de l'étape 1 ; les trois dernières ont été croisées à l'étape 1 bis, en ouvrant les fiches avec un objet qui existe dans la base de test.

| Adresses | Erreur |
|---|---|
| `/inventory-dashboard`, `/tableau-inventaire`, `/stock-dashboard` | `toFixed is not a function` (colonne `DECIMAL` reçue en texte) |
| `/ms-spectra`, `/spectres-masse`, `/mass-spectrometry` | `Cannot read properties of undefined (reading 'sort')` |
| `/recette/:id` | `proportion.toFixed is not a function` (même famille) |
| `/galerie`, `/gallery` | `<Select.Item />` à valeur vide (un des 17 que la session « suite du lot E0 » traite) |
| `/admin/liaison-cigarillos-molecules` | `g.map is not a function` |
| `/landraces/:slug`, quand la fiche existe | `percentage.toFixed is not a function` (colonne `DECIMAL` reçue en texte) |
| `/storyline/:slug`, quand le fil narratif existe | `JSON.parse` d'une colonne qui ne contient pas du JSON. La valeur de la base de test est synthétique : à confirmer sur la vraie base, mais la lecture n'est pas protégée. |
| `/san-andres/echantillon/:id/edit` | `Cannot read properties of null (reading 'includes')` |

`/inventory-dashboard` est au menu actuel. Le plan garde ces huit pages : quatre dans l'espace public (`/spectres-masse`, `/recette/:id`, `/landraces/:slug`, `/storyline/:slug`), quatre sous `/admin`.

**5. `/molecule/:id`** : `bibliographySources.getPubChemLiterature` répond par une erreur 500 (« fetch failed ») quand PubChem ne répond pas. La page s'affiche ; la règle de `CLAUDE.md` voudrait une erreur typée.

**6. `/historique-formules`** : sans session, `formulas.getHistory` répond 401 et la page reste vide. La ligne est déjà à trancher.

**6 bis. `/compare` ne lit jamais sa sélection.** La page cherche `?ids=…` dans l'adresse que rend `useLocation()` de wouter, qui ne contient pas la chaîne de requête. `/compare?ids=1,2` affiche donc « Aucune molécule sélectionnée », comme `/compare`. Vu en ouvrant la page pour compter son pied de page ; la ligne est à trancher (quel comparateur garder), je n'ai rien corrigé.

### Pour les étapes suivantes

**7. `LeafEconomyForm` reconnaît le mode « nouveau » à l'adresse `/san-andres/echantillon/new`, écrite en dur** (`useRoute`). À l'étape 4, quand la page passera à `/admin/san-andres/echantillons/nouveau`, cette ligne du composant devra suivre.

**8. Liens internes vers une adresse redirigée : 474 chaînes dans 141 fichiers, pour 81 adresses**, relevées dans tout `client/src` après l'étape 3. Ils fonctionnent, par la redirection. Avant l'étape 3, ils étaient 124 dans 41 fichiers : les 75 adresses qui affichaient une page sont devenues des redirections.

| Adresse redirigée | Fichiers |
|---|---|
| `/molecule/:id` | 39 |
| `/plants/:id` | 31 |
| `/plants` | 18 |
| `/leaf-economies` | 15 |
| `/resines-cbd` | 14 |
| `/gammes/petrichor` | 11 |
| `/gammes/volcanique`, `/accords`, `/terroirs`, `/ms-spectra` | 10 chacune |
| `/gcms-chromatograms` | 9 |
| `/recherche-avancee`, `/compare-spectra` | 8 chacune |
| `/gammes/biolab` | 7 |
| 67 autres adresses | 1 à 6 chacune |

Le brief ne repointe les liens qu'à l'étape 5, pour les pages renommées. Les deux adresses les plus citées, `/molecule/:id` et `/plants/:id`, ne sont pas des pages renommées : aucune étape ne les repointe. Chaque clic sur un tel lien passe donc par une redirection, sans rechargement. Dis-moi si tu veux que l'étape 5 repointe aussi ces liens.

Cinq entrées du menu actuel visent une adresse redirigée : `/admin/extraction-methods`, `/compound-search`, `/gcms-chromatograms`, `/leaf-economies`, `/ms-spectra`. Elles fonctionnent ; l'étape 6 réécrit le menu.

**8 bis. Relevé à l'étape 3, hors périmètre, non corrigé.**

- `server/redirections.test.ts` existait avant le lot. Il ne lit pas le code : il compare des listes écrites dans le test à elles-mêmes. Il affirme encore que `/gammes` redirige vers `/gammes-hub`. Il passe, et ne protège rien. Je ne l'ai pas modifié ; le test réel est dans `server/plan-du-site.test.ts`, `server/table-des-redirections.test.ts` et le garde-fou.
- `client/src/components/layout/TabsContainer.tsx` exporte deux aides de redirection (`createLegacyRedirect` et un crochet voisin) que rien n'appelle.
- `server/wikidata.ts` écrit l'identifiant JSON-LD d'une molécule à l'adresse `/molecule/<id>`, qui redirige maintenant vers `/molecules/<id>`.
- Le fil d'Ariane de l'en-tête donne à `/statistiques` le parent « Dashboard » (`/dashboard`) : ce lien mène maintenant à `/admin`. La table de `DynamicBreadcrumb.tsx` est à revoir à l'étape 6, avec les nouveaux titres.
- Le service worker (garde-fou 9 du brief) : pas regardé à cette étape ; il concerne le menu, à l'étape 6.

**9. Le brief compte treize pages publiques à « écritures intégrées » ; le tableur en porte douze** : `/axes-recherche`, `/axes-recherche/:code`, `/landraces`, `/matieres-premieres/:id`, `/molecular-transformations`, `/molecules/:id`, `/plants-legacy`, `/recette/:id`, `/references-v3`, `/storyline/:slug`, `/tps-genes`, `/varietes/:id`. Aucune n'est modifiée.

**10. `CLAUDE.md` n'est pas touché.** La session « suite du lot E0 » le modifie (règle 2, périmée). J'y ajouterai en fin de lot la ligne du lot E et les notes sur le test du plan, pour ne pas créer de conflit maintenant.

**11. La pull request en brouillon « Lot E — Navigation » est ouverte : #5.**

## Requêtes à rejouer sur une copie de la vraie base

Lecture seule. Elles disent si les cinq pages en erreur de procédure le 16.11 s'ouvrent aussi sur les données réelles ; aucune n'est nécessaire au fonctionnement.

**1. Les cinq pages, dans un navigateur**, console ouverte, sur le site branché à la copie : `/admin/data-quality` (connecté), `/conservation`, `/graphe-familles-chimiques`, `/reseau`, `/smiles`, chaque onglet ouvert. Attendu : aucune ligne rouge dans la console, aucune requête `/api/trpc/…` en erreur dans l'onglet Réseau.

**2. Les procédures que ces pages appellent**, pour celles qui ne demandent pas d'argument. Attendu : aucune erreur 500.

| Page | Procédures |
|---|---|
| `/reseau`, `/graphe-familles-chimiques` | `network.getRelationships` |
| `/smiles` | `molecules.listWithSmiles`, `molecules.listChemicalClasses`, `molecules.getSmilesStats` |
| `/conservation` | `plants.list`, `plantVarieties.getExclusiveMolecules` |
| `/admin/data-quality` (connecté) | `dataQuality.getMetrics`, `dataCleanup.analyzeDuplicates`, `dataCleanup.analyzeLinkCoverage`, `dataCleanup.getMoleculesWithoutPlants`, `dataCleanup.getMoleculesWithoutRecettes`, `dataCleanup.getPlantsWithoutMolecules`, `dataCleanup.previewEnrichFormulas` |

**3. Taille de ce que charge `/conservation`** (le rapport du lot B note qu'elle charge `plants.list` en entier) :

```sql
SELECT COUNT(*) AS plantes FROM plants;
```
