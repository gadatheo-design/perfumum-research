# Rapport du lot E — Navigation

État au 10.12.2026, après les étapes 0 à 7 et les quatre retouches de l'étape 7 : le lot est fait, finitions comprises. Les étapes 5 et 6 sont dans `main` depuis le 10.12 (pull request #8, `319dfd8`). L'étape 7 et ses retouches sont dans la pull request #9, « Lot E — étape 7, finitions », sur la branche `claude/lot-e-etape-7-179682913521844`, partie de la tête de la #8 et tournée vers `main` depuis cette fusion. Son point e (`mobile-touch.css`) a été relu le 10.12 : la mise en couche est gardée, et quatre retouches l'ont suivie — voir « Retouches de l'étape 7 ». Les étapes 0 à 4 sont dans `main` : la pull request #5, « Lot E — Navigation », a été fusionnée le 09.12 (`b21db32`). Les étapes 5 et 6 vont dans une autre pull request, « Lot E — étapes 5 et 6 », sur la branche `claude/lot-e-etapes-5-6-179682310322819` (décision du 07.12) : la pull request #8. Branche `claude/friendly-maxwell-m9lf29`, partie du sommet de `main` (`0e0acc5`, qui porte la fusion du lot E0 et les trois fichiers du brief). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus.

Brief : `docs/BRIEF-LOT-E-2026-12-06.md` et son complément. Plan suivi : `docs/plan-du-site.tsv`, tel qu'il est versé dans le dépôt.

## L'essentiel

- **Le plan est rejoué contre le code à chaque poussée.** `server/plan-du-site.test.ts` vérifie les règles du tableur, puis compare chacune des 481 lignes au routeur. 410 lignes sont conformes ; les 71 autres sont dans `docs/plan-du-site-ecarts.txt`, chacune avec son constat. La liste ne peut que diminuer.
- **L'audit de navigation lit le menu.** Sur le menu d'avant le lot E0, il échoue sur les cinq liens morts ; sur le menu d'aujourd'hui, il n'en trouve aucun.
- **Les cinq pages « en erreur de procédure » du 16.11 s'ouvrent sans erreur** sur la base de test. Le garde-fou les ouvre désormais à chaque poussée.
- **L'étape 1 est faite** : entrée « Traditions olfactives » rétablie, `/terroirs` et `/varietes` redirigées vers leur onglet, huit secondes déclarations retirées du routeur, une route masquée rendue, MoleculesHub corrigée, dix pages ramenées à un en-tête et un pied de page.
- **Le tableur n'a pas été modifié.**
- **L'étape 1 bis est faite** (ton accord du 06.12). Plus aucune adresse n'affiche deux en-têtes ou deux pieds de page : 142 routes corrigées, une ligne chacune. Un seul fil d'Ariane par page, celui de l'en-tête, sauf sur treize fiches dont le fil porte le nom de l'objet. Le garde-fou ouvre les 396 pages gardées et compte. `/galerie-botaniques` a retrouvé sa route. L'audit de navigation ne compte plus les routes en commentaire.
- **L'étape 2 est faite.** Les huit pages qui affichaient « Sign in to continue » s'ouvrent sans session, avec l'en-tête et le pied de page du site. Leurs trois écritures restent, visibles seulement de qui peut s'en servir. Aucun droit d'accès n'a changé côté serveur.
- **L'étape 3 est faite.** Une seule table de redirections, produite à partir du tableur par `pnpm redirections`, et un seul composant, qui garde le paramètre, la requête et l'ancre et remplace l'entrée d'historique. 85 adresses y sont. `/gammes` et `/outils` servent leur page ; `/dashboard` mène à `/admin`.
- **L'étape 4 est faite.** Les 51 outils de travail (imports, liaisons, audits, sourcing, inventaire, formulaires) sont servis sous `/admin` ; leurs anciennes adresses y mènent. Le menu public ne mène plus à l'administration que par l'entrée « Administration ». La page `/admin` porte en tête les dix entrées du menu d'administration. Aucun droit d'accès n'a changé : sans session, 93 des 131 pages d'administration affichent encore leurs données, les pages de sourcing en tête. La liste est en annexe, pour le lot D.
- **L'étape 5 est faite** (09.12). Les 69 pages publiques renommées sont servies à leur adresse canonique, rubrique par rubrique ; leurs anciennes adresses y mènent en un saut. La table compte 205 redirections. 298 liens internes sont repointés dans le code du client ; dix-neuf liens qui donnaient un identifiant de recette à l'adresse des cigarillos mènent maintenant à la fiche recette. **Les 481 lignes du plan sont conformes : `docs/plan-du-site-ecarts.txt` est vide.** `/recette/:id` et `/admin/liaison-cigarillos-molecules` portent l'en-tête et le pied de page du site. Aucun droit d'accès n'a changé.
- **L'étape 6 est faite** (09.12). Le menu a sept groupes, un par rubrique du plan, et 66 entrées : exactement les lignes publiques de sort « menu », sous leur adresse canonique et leur titre. Chaque rubrique a sa page, `/rubriques/<nom>`, qui liste ses 197 pages au total (lignes « menu » et « rubrique »), tirées du tableur. L'accueil porte un bloc de sept liens. **Trois choses à savoir** : le menu de l'en-tête s'affiche à partir de 1280 px de large au lieu de 1024 ; la barre du bas, sur téléphone, garde ses cinq onglets d'avant, faute de place pour sept ; l'entrée « Administration » reste, à part. Voir « Étape 6 ».
- **L'étape 7 est faite** (09.12), dans la pull request #9. Plus aucun lien du client ne passe par une redirection, et un test l'interdit. Les liens morts de l'étape 5 mènent à une page ou sont retirés. Les deux pages qui plantaient encore s'ouvrent. Le fil d'Ariane, la barre du bas (quatre onglets) et l'en-tête (dès 1024 px, titres courts) suivent le tableur. `mobile-touch.css` ne vaut plus que pour les écrans tactiles, dans une couche. Sur grand écran, les boutons reprennent leur taille et les pages raccourcissent. Voir « Étape 7 ».
- **Les quatre retouches de l'étape 7 sont faites** (10.12), dans la même pull request. Sur téléphone : tous les onglets d'une fiche se voient (plus aucun onglet hors de sa liste, sur les 396 pages, aux deux écrans) ; les marges de côté et l'écart entre deux cartes reviennent à 1,5 rem ; la barre du bas reste sur l'écran d'une page plus large que lui ; dix-neuf pages dont une rangée de boutons ne revenait pas à la ligne ne défilent plus de côté. Il reste 49 pages qui défilent de côté sur téléphone (71 avant l'étape 7), dont 24 à cause d'une liste d'onglets qui ne peut pas rétrécir : relevé, non corrigé. Voir « Retouches de l'étape 7 ».
- **`main` est fusionné dans la branche** (07.12), avec la suite du lot E0. Un seul conflit, dans le garde-fou. Six des huit pannes relevées sont réparées par cette suite ; il en reste deux, voir « Pannes relevées ».

## L'état des 481 lignes

| | Après l'étape 2 | Après l'étape 3 | Après l'étape 4 | Après l'étape 5 |
|---|---|---|---|---|
| Conformes | 278 | 351 | 410 | 481 |
| En écart | 203 | 130 | 71 | 0 |

Les 481 lignes sont conformes : 396 pages gardées, servies à leur adresse canonique (dont les 51 outils passés sous `/admin` à l'étape 4 et les 69 pages publiques renommées à l'étape 5), et 85 adresses qui redirigent vers leur cible. Au début de l'étape 0, la liste des écarts comptait 206 lignes ; `docs/plan-du-site-ecarts.txt` est vide, et le test du plan refuse qu'une ligne y revienne.

L'étape 5 a levé les 71 derniers écarts, rubrique par rubrique :

| Rubrique | Adresses renommées | Écarts après la rubrique |
|---|---|---|
| Découvrir | 5 | 66 |
| Traditions et patrimoine | 5 (et `/admin/europeana-map`, qui atteint `/carte-europeana`) | 60 |
| Molécules | 8 | 52 |
| Relations | 10 | 42 |
| Projet et sources | 11 | 31 |
| Matières et formules | 13 | 18 |
| Plantes et terroirs | 17 (et `/cannabis-landraces`, qui atteint `/landraces-cannabis`) | 0 |

**Garde-fou 3 du brief.** Avant de rediriger, j'ai comparé, pour chaque ligne « rediriger », le composant servi à l'adresse et celui servi à l'adresse actuelle de la cible. Ils étaient identiques partout, sauf les trois exceptions prévues : `/gammes-hub` et `/outils-hub` (leur page est passée à l'adresse courte) et `/dashboard`. Aucune redirection de l'étape 3 n'a remplacé une page par une autre.

## Modifications de `docs/plan-du-site.tsv`

Aucune, étape 7 comprise. Les pages de rubrique de l'étape 6 (`/rubriques/:nom`) n'y ont pas de ligne : le test du plan admet cette seule route sans ligne, parce qu'elle affiche le plan (exception gardée, décision du 09.12).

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

### Étape 4

| Commit | Contenu |
|---|---|
| `1e9984d` | Les tests, poussés seuls avant le correctif (règle 9). `server/administration.test.ts` : chaque outil de la rubrique « admin » est servi à son adresse sous `/admin` et son ancienne adresse y mène en un saut ; le menu public ne mène à aucun d'eux, sauf au tableau de bord ; `/admin` affiche en tête les dix entrées du menu d'administration ; les quatre pages pivots, et tout le client, atteignent ces outils sans redirection. `tools/repointer-liens.ts`, dont le test se sert. Deux assertions de `server/navigationConfig.test.ts` qui ne lisaient que du texte lisent maintenant le menu. Garde-fou : la carte de `SourcingHub` à `/admin/sourcing`, le menu en tête de `/admin`, le formulaire d'échantillon à ses deux nouvelles adresses ; le balayage des pages gardées ouvre chaque page à l'adresse où elle est servie et vérifie que cette adresse ne change pas. |
| `00ea6e0` | Les 51 routes prennent leur adresse sous `/admin` dans `App.tsx`. La table des redirections, refaite par `pnpm redirections`, passe de 85 à 136 lignes. `LeafEconomyForm` compare son adresse aux deux nouvelles. La liste des écarts passe de 130 à 71 lignes. |
| `ced695b` | Le menu public : huit entrées mises en commentaire avec la date, une entrée repointée, l'entrée « Administration » gardée. |
| `b04e36b` | Le menu d'administration (`client/src/config/adminMenu.ts`), affiché en tête de la page `/admin` ; les liens de cette page suivent les adresses. |
| `c55a2b3` | Les liens vers les outils, dans tout le client : pages pivots `ImportsHub`, `LinkingDashboard` et `SourcingHub`, table du fil d'Ariane, cartes des hubs, accueil, visites guidées. |

**Les 51 pages déplacées.** Chaque route a changé d'adresse là où elle était déclarée, sans changer d'habillage (`Route`, `LazyRoute` ou `LazyRouteRaw`, comme avant). Aucune page n'est supprimée, aucune n'est remplacée par une redirection : c'est l'ancienne adresse qui redirige.

| Sous | Pages | Anciennes adresses |
|---|---|---|
| `/admin/liaisons` | 11 | `/linking-dashboard`, `/coverage-goal`, `/h2-linking`, `/h3-linking`, `/molecule-recette-linking`, `/molecule-recette-dragdrop`, `/plant-molecule-linking`, `/plant-terroir-linking`, `/plant-terroir-dragdrop`, `/reference-entity-link-manager`, `/suggest-reference-links` |
| `/admin/sourcing` | 10 | `/sourcing-hub`, `/sourcing`, `/sourcing/cannabis`, `/sourcing/colombie`, `/sourcing/france`, `/sourcing/inde`, `/sourcing/madagascar`, `/sourcing/north-america`, `/sourcing/tabac`, `/fournisseurs` |
| `/admin/imports` | 5 | `/imports`, `/bulk-import-references`, `/csv-validation-import`, `/molecule-recette-import-csv`, `/plant-terroir-import-csv` |
| `/admin/enrichissements` | 4 | `/enrichissement`, `/conformite-ifra`, `/outils/enrichissement-pubchem`, `/sources/pyrfume` |
| `/admin/audits` | 3 | `/molecule-recette-audit`, `/plant-molecule-audit`, `/plant-terroir-audit` |
| `/admin/statistiques`, `/admin/tableau-recherche` | 3 | `/analytics`, `/analytics/advanced`, `/dashboard/recherche` |
| `/admin/contributions` | 2 | `/contributor`, `/contributor/simple` |
| `/admin/galerie` | 2 | `/galerie`, `/galerie/import` |
| Formulaires de création et de modification | 8 | `/plants/new`, `/plants/:id/edit`, `/varietes/new`, `/matieres-premieres/nouvelle`, `/ghost-variety/new`, `/ghost-variety/:id/upload-image`, `/san-andres/echantillon/new`, `/san-andres/echantillon/:id/edit` |
| `/admin/bibliographie`, `/admin/gestion`, `/admin/inventaire` | 3 | `/bibliographie-globale`, `/gestion`, `/inventory-dashboard` |

**La table des redirections : 136 lignes** (130 adresses fixes, 6 à paramètre). Les 51 anciennes adresses y sont entrées. Les huit redirections de l'étape 3 qui visaient une de ces pages mènent maintenant à son adresse sous `/admin`, toujours en un saut : `/gallery`, `/batch-import`, `/contributor/add`, `/contributor/links`, `/enrichment`, `/plantes-varietes/new`, `/stock-dashboard`, `/tableau-inventaire`. Je n'ai rien écrit à la main dans la table : j'ai déplacé les routes, puis relancé `pnpm redirections`.

**Aucun droit d'accès n'a changé.** Avant de déplacer, j'ai cherché une règle qui déciderait d'un droit d'après le préfixe `/admin` : il n'y en a ni dans le client (aucun garde de route, aucun test du préfixe) ni dans le serveur (la porte d'accès ne regarde pas l'adresse de la page ; les droits sont portés par chaque procédure). Une page qui s'ouvrait sans session avant l'étape s'ouvre donc toujours sans session, à sa nouvelle adresse. Le préfixe range, il ne protège pas : c'est l'objet du lot D, et de l'annexe de ce rapport.

**Le menu public.** Huit entrées en sortent, mises en commentaire avec la date et, pour les pages déplacées, leur ancienne adresse :

| Entrée | Adresse |
|---|---|
| Hub Imports | `/admin/imports` (était `/imports`) |
| Hub Sourcing | `/admin/sourcing` (était `/sourcing-hub`) |
| Tableau de Bord Inventaire | `/admin/inventaire` (était `/inventory-dashboard`) |
| Enrichissement PubChem | `/admin/enrichissements` (était `/enrichissement`) |
| Tableau de complétude | `/admin/completude` |
| Enrichissement Phylo | `/admin/phylo-enrichment` |
| Enrichissement Bibliographique | `/admin/bibliographic-enrichment` |
| Couverture APIs | `/admin/api-coverage` |

L'entrée « Procédés d'Extraction » visait `/admin/extraction-methods`, qui redirige depuis l'étape 3 vers la page publique `/methodes-extraction` : elle y mène directement, sans l'étiquette ADMIN. L'entrée « Administration » (`/admin`) reste dans le groupe Projet. C'est la seule porte vers l'administration depuis le menu ; ni l'en-tête ni le pied de page n'en ont d'autre. Si je l'avais retirée aussi, plus rien ne menait à `/admin` : je la garde jusqu'à l'étape 6, qui réécrit le menu. Dis-moi si tu la veux ailleurs.

**Le menu d'administration.** `client/src/config/adminMenu.ts` porte les dix lignes « admin » de sort « menu », à leur adresse canonique, avec le titre du plan, dans l'ordre du plan : Tableau de bord, File de révision IA, Complétude, Qualité des données, État des services, Validation des contributions, Enrichissements, Imports et exports, Liaisons, Sourcing. La page `/admin` les affiche sous son titre, avant ses statistiques et ses cartes. Le test compare la liste au plan ; le garde-fou vérifie dans Chromium que ce sont les dix premiers liens de la page. Je n'ai pas construit de coquille d'administration : les autres pages d'administration n'affichent pas ce menu.

**Les liens.** Une fois les routes déplacées, tout lien du site vers un outil serait passé par la redirection de son ancienne adresse. `tools/repointer-liens.ts` les a réécrits : 172 adresses dans 59 fichiers (chaînes, gabarits comme `/plants/${id}/edit`, et clés d'objet). Six autres l'ont été à la main, sur les pages pivots : quatre liens de `Admin` et un d'`ImportsHub` passaient par une redirection de l'étape 3 (`/batch-import`, `/admin/extraction-methods`, `/admin/europeana-map`, `/accords`), et le lien « Page dédiée » de `SourcingHub` composait son adresse (`/sourcing/${cat}`), ce que ni le script ni le test ne savaient lire — ses deux adresses sont maintenant écrites en toutes lettres.

Le brief ne demandait que les quatre pages pivots. Je suis allé au-delà pour deux raisons. La table du fil d'Ariane de l'en-tête (`DynamicBreadcrumb.tsx`) est indexée par adresse : sans ses 38 lignes mises à jour, les pages déplacées perdaient leur titre dans le fil. Et les outils se renvoient les uns aux autres. Le script est versionné, liste par défaut et n'écrit qu'avec `--appliquer` ; il servira à l'étape 5 (`--rubrique` prend le nom d'une rubrique du plan). Un test échoue si une adresse écrite en dur vise de nouveau l'ancienne adresse d'un outil.

**`LeafEconomyForm`** (point 7 des décisions). Le formulaire lit sa propre adresse pour savoir s'il crée ou s'il modifie. Ses deux comparaisons suivent les nouvelles adresses. Le garde-fou l'ouvre en création (titre « Nouvel échantillon », par la nouvelle et par l'ancienne adresse) et en modification. En modification, il plante sur la base de test, comme avant l'étape : c'est la panne déjà relevée (`climaticAxis` et `usage` y sont du texte qui n'est pas du JSON). Le test vérifie donc autre chose que l'affichage : le formulaire demande l'échantillon au serveur, ce qu'il ne fait que s'il s'est reconnu en modification. Les dix autres composants qui lisent leur adresse (`useRoute`) comparent tous une adresse où une page est servie ; aucun n'a bougé à cette étape. Ils sont listés au point 7, pour l'étape 5.

**Pour le lot D : ce qu'un visiteur sans session obtient sous `/admin`.** J'ai ouvert les 131 pages de la rubrique « admin » sans session, sur la base de test, en notant l'écran affiché et la réponse de chaque procédure. Le détail est en annexe.

| Ce que fait la page sans session | Pages |
|---|---|
| Elle affiche ses données | 93 |
| Elle affiche un écran de connexion ou de refus | 20, dont 16 où des lectures répondent quand même |
| Elle s'affiche sans rien demander au serveur à l'ouverture (formulaires, imports) | 14 |
| Le serveur refuse toutes ses lectures | 4 |

- **Les fournisseurs d'abord.** `/admin/sourcing` et ses sept pages par pays ou par filière affichent les fournisseurs sans session : `extendedSuppliers.getAll`, `getByCountry`, `getCannabisSuppliers` et `getTabacSuppliers` sont publiques. `/admin/sourcing/fournisseurs` affiche « Accès réservé » ; `/admin/sourcing/reseau` ne lit rien au serveur.
- **158 procédures différentes ont répondu sans session** à l'ouverture de ces pages (hors `auth.*`).
- **Lecture des fichiers des pages**, sans rien lancer : ils appellent 219 procédures publiques, 129 réservées à une session et 77 à l'administrateur. Parmi les publiques, deux écritures au sens de tRPC, `sparql.europeanaQuery` et `sparql.internalQuery` (des requêtes de lecture envoyées en POST), et six lectures dont le nom évoque un traitement : `bibliography.enrichFromDOI`, `bibliography.enrichFromTitle`, `europeana.enrichPlantQidBatch`, `taxonomyEnrichment.enrichPlantTaxonomy`, `taxonomyEnrichment.runBatchEnrichment`, `tropicosEnrichment.batchSearchNames`. J'ai lu la troisième : elle ne modifie rien, mais elle part à chaque ouverture de `/admin/europeana-qid-batch`, sans session, et interroge Europeana. Je n'ai pas lu les cinq autres.
- **Limites.** La base de test, pas la vraie. Les lectures faites à l'ouverture seulement : ni les onglets, ni les boutons. La lecture des fichiers s'arrête au fichier de la page : les appels de ses composants n'y sont pas. Je n'ai appelé aucune écriture.

**Relevé à l'étape 4, hors périmètre, non corrigé.**

- L'accueil mène à trois outils d'administration (`/admin`, `/admin/sparql-explorer`, `/admin/sourcing/reseau`), et une visite guidée passe par `/admin/contributions/ajouter` (c'était `/contributor`). Ces liens fonctionnent. Le brief ne retire les outils que du menu ; l'accueil et les visites guidées relèvent de l'étape 6 ou du lot D.
- Sur la page `/admin`, la carte « Import par Lot » annonce un import de données JSON ou CSV et mène à l'import d'images de la galerie. C'était déjà le cas (`/batch-import`).
- `client/src/components/MegaMenu.tsx`, un ancien menu, n'est importé nulle part : l'en-tête utilise `MegaMenuOptimized`, qui lit `navigationConfig.ts`. Le script y a repointé cinq liens, que personne ne voit.
- Le rapport de l'étape 3 comptait cinq entrées du menu visant une adresse redirigée. C'était faux : il y en avait seize, pour quatorze adresses. Le chiffre corrigé est au point 8.

### Fusion de `main` (07.12)

| Commit | Contenu |
|---|---|
| `8b41b5f` | Fusion de `main` (`f87d792`, qui porte la pull request #6, suite du lot E0 : 24 commits). Un conflit, dans `server/standalone-garde-fou.test.ts` : le lot E avait sorti l'ouverture d'une page et de ses onglets dans une fonction, que la suite du lot E0 a enrichie sur place (erreurs attendues d'une source injoignable, page hors de la mise en page commune). La fonction porte les deux. |
| `b8de715`, `5ab923c`, `7b42326`, puis le commit de ce rapport | Après la fusion : deux pages réparées sortent de la liste des exceptions du balayage ; une étape d'intégration continue devenue redondante est retirée ; `CLAUDE.md` décrit ce que le lot apporte ; ce rapport. |

**Ce que la fusion change pour le lot E.**

- **Les pages réparées.** `/spectres-masse` et `/landraces/:slug` affichent maintenant un en-tête et un pied de page : elles quittent `PAGES_HORS_REGLE`, et le balayage les compte comme les autres. `/recette/:id` ne plante plus, mais s'affiche sans en-tête ni pied de page : sa route n'a pas la mise en page commune. L'exception reste, avec ce qu'on y attend aujourd'hui (aucun des deux) ; elle sera levée au début de l'étape 5, test d'abord, avec `/admin/liaison-cigarillos-molecules` (décision du 07.12).
- **Les adresses de `CRASH_PAGES`.** La suite du lot E0 y a ajouté douze adresses telles qu'elles étaient le 06.12. Huit redirigent depuis les étapes 3 et 4 (`/inventory-dashboard`, `/tableau-inventaire`, `/stock-dashboard`, `/ms-spectra`, `/mass-spectrometry`, `/galerie`, `/gallery`, `/molecule/1`). Je les ai laissées : le test suit la redirection jusqu'à la page, et vérifie donc aussi que l'ancienne adresse arrive sur une page qui s'ouvre.
- **`pnpm test` dans l'intégration continue.** La suite du lot E0 ajoute un workflow qui le lance à chaque poussée. L'étape que j'avais ajoutée au travail « Liens internes » pour `server/administration.test.ts` (`a0c63b7`) faisait donc double emploi : je l'ai retirée.
- **`CLAUDE.md`.** La règle 2 y est déjà corrigée par la suite du lot E0. J'y ai ajouté ce que le lot E apporte et qu'une autre session doit savoir : le plan du site et son test, la table des redirections (l'ancienne note parlait de `SimpleRedirect`, qui n'existe plus), la façon de renommer une page, la règle de l'en-tête et du pied de page, les outils sous `/admin`, les commandes `pnpm redirections` et `analyze-navigation.py`, et l'état du lot.

### Étape 5

Faite le 09.12, sur la branche `claude/lot-e-etapes-5-6-179682310322819`. Deux consignes du 07.12 n'ont pas pu être suivies à la lettre, parce que la pull request #5 n'était pas encore fusionnée au moment du travail. La branche ne part pas de `main` mais de la tête de la #5 (`d59f730`), dont l'étape 5 dépend : la nouvelle pull request, basée sur `main`, montrait donc aussi les étapes 0 à 4 tant que la #5 n'était pas fusionnée. Elle l'a été le 09.12, et `main` est fusionné dans la branche (`81e7581`) : la pull request ne montre plus que les étapes 5 et 6. Et l'étape a été poussée en une fois, à la fin, plutôt qu'après chaque rubrique : je ne voulais pas ajouter de commits à la #5, déjà vérifiée. `main` n'a pas bougé pendant l'étape (`f87d792`) : il n'y avait rien à fusionner avant chaque rubrique.

**Le test d'abord, pour chaque rubrique.** `server/adresses-publiques.test.ts` porte la liste des rubriques faites (`RUBRIQUES_RENOMMEES`). Une rubrique y entre dans un premier commit : le test échoue sur ses adresses. Le commit suivant la renomme. Il y a donc deux commits par rubrique, le test puis le renommage. Pour chaque rubrique faite, le test vérifie que chaque page est servie à son adresse canonique, que l'ancienne y mène en un saut, qu'aucune adresse écrite en dur dans le client ne vise encore l'ancienne, qu'aucune page ne lit encore son ancienne adresse (`useRoute`), et que la barre mobile allume encore un onglet pour une page qui en allumait un.

| Commit | Contenu |
|---|---|
| `f9ff09d` | `/recette/:id` quitte `PAGES_HORS_REGLE` ; la page d'administration est comptée comme une page publique (`PAGES_ADMIN_COMPTEES`). Garde-fou rouge sur les deux, constaté. |
| `b185509` | Les deux routes passent sous `LazyRoute`, une ligne chacune, comme à l'étape 1 bis. La fiche recette rendait elle-même l'en-tête et le pied de page pendant son chargement seulement : ces deux lignes partent de `RecetteDetail.tsx`, sinon la route les aurait doublés le temps du chargement. C'est la seule modification hors de `App.tsx`. |
| `c432647` (test), `2d59d57` — Découvrir | `/login` → `/connexion`, `/mon-dashboard` → `/mon-tableau-de-bord`, `/parcours/:code` → `/parcours-olfactif/:code`, `/storyline/:slug` → `/fils-narratifs/:slug`, `/storylines` → `/fils-narratifs`. 29 liens repointés dans 11 fichiers. `getLoginUrl()` (`client/src/const.ts`) nomme la page de connexion par sa nouvelle adresse ; aucun droit ne change. |
| `fbd66d0` (test), `b7277f5` — Traditions et patrimoine | `/civilisation/:id` → `/traditions-olfactives/:id`, `/civilisations` → `/traditions-olfactives`, `/europeana-map` → `/carte-europeana`, `/heritage-conservation` → `/patrimoine-et-conservation`, `/historic-cigarettes` → `/cigarettes-historiques`. 34 liens dans 19 fichiers. Deux liens de recherche visaient `/civilisations/:id`, adresse sans route : ils mènent à la fiche. |
| `feef4e6` (test), `b94c76f` — Molécules | `/chemical-families` → `/familles-chimiques`, `/familles/list` → `/familles/liste`, `/genomics-explorer` → `/explorateur-genomique`, `/molecular-transformations` → `/transformations-moleculaires`, `/molecules-hub` → `/hub-molecules`, `/perique-compounds` → `/composes-perique`, `/synergies-graph-visualization` → `/synergies/graphe`, `/tps-genes` → `/genes-tps`. 29 liens dans 11 fichiers. Les visites guidées comparent l'adresse exacte : elles visent `/hub-molecules`. |
| `1a29aa2` (test), `25fed18` — barre mobile | La barre de navigation mobile reconnaît ses onglets au début de l'adresse (`activePattern`), et le second fil d'Ariane (`Breadcrumbs.tsx`) nomme les segments d'adresse : le repointage ne voit ni l'un ni l'autre. Sept pages des trois premières rubriques n'allumaient plus leur onglet. Le test est ajouté, puis les motifs reçoivent les nouveaux préfixes (les anciens restent). Les rubriques suivantes le font dans leur commit. |
| `e4dec41` (test), `06389a6` — Relations | `/comparaison` → `/comparaison-avancee`, `/compare` → `/comparaison-molecules-simple`, `/compare-molecules-advanced` → `/comparaison-molecules-avancee`, `/compare-radar` → `/comparaison-radar`, `/compare-recettes` → `/comparaison-recettes`, `/compare-terpenes` → `/comparateur-terpenes`, `/enhanced-radar` → `/profils-radar-enrichis`, `/outils/visualisations-correlation` → `/visualisations-correlation`, `/recipe-network` → `/reseau-recettes`, `/sankey-flow` → `/flux-recettes`. 64 liens dans 28 fichiers. La requête suit : `/compare?ids=…` ouvre `/comparaison-molecules-simple?ids=…`. |
| `c571b32` (test), `1d7447e` — Projet et sources | `/absorbe-scale` → `/methodologie/echelle-absorbe-8-axes`, `/bibliographie-hub` → `/references-par-axe`, `/claims-and-proofs` → `/affirmations-et-preuves`, `/outils/export-bibliographique` → `/bibliographie/export`, `/projet/timeline` → `/projet/chronologie`, `/references-graph` → `/graphe-references`, `/references-v3` → `/references`, `/resine-cbd/:id` → `/programmes-recherche/resines-cbd/:id`, `/timeline` → `/calendrier-recherche`, `/timeline/bibliographie` → `/bibliographie/frise`, `/timeline/interactive` → `/feuille-de-route`. 38 liens dans 19 fichiers. |
| `4cd037a` (test) — Matières et formules | La rubrique entre dans la liste. Un test de plus : aucune adresse `/recettes/<…>` ne s'écrit dans le client (voir ci-dessous). |
| `d8e590e` | Voir « `/recettes/:slug` » ci-dessous. |
| `ce05005` — Matières et formules | `/accords-legacy` → `/anciennes/accords`, `/aromatic-rarities/:id` → `/matieres-premieres-rares/:id`, `/associations` → `/associations-resines-tabacs`, `/colombie` → `/gammes/colombie`, `/experimental-accords` → `/accords-experimentaux`, `/historique-formules` → `/outils/historique-formules`, `/outil-formulation` → `/outils/formulation-par-synergies`, `/raw-materials/:id` → `/matieres-premieres/:id/dossier`, `/recette/colombie/:id` → `/gammes/colombie/recette/:id`, `/recettes-leaf-economies` → `/recettes-radicales`, `/recettes-tl` → `/recettes-tagetes-lucida`, `/recettes/:slug` → `/recettes-cigarillos/:slug`, `/timeline-recettes` → `/evolution-recettes`. 29 liens dans 17 fichiers. La visite guidée « Accords » vise `/anciennes/accords` (complément du brief). |
| `a895807` (test), `00a0243` — Plantes et terroirs | `/ghost-varieties-explorer` → `/herbier-des-disparus`, `/ghost-variety/:id` → `/herbier-des-disparus/:id`, `/landraces` → `/landraces-cannabis`, `/landraces/:slug` → `/landraces-cannabis/:slug`, `/nicotiana-explorer` → `/nicotiana`, `/nicotiana-phylogeny` → `/nicotiana/phylogenie`, `/nicotiana-species/:speciesId` → `/nicotiana/especes/:speciesId`, `/outils/carte-origines` → `/carte-origines-molecules`, `/plants-legacy` → `/anciennes/plantes`, `/terp-profiles` → `/san-andres/profils-terpeniques`, `/terp-profiles/compare` → `/san-andres/profils-terpeniques/comparaison`, `/terroirs-legacy` → `/anciennes/terroirs`, `/timeline-botanique` → `/chronologie-botanique`, `/tobacco-landrace/:name` → `/landraces-tabac/:name`, `/tobacco-landraces` → `/landraces-tabac`, `/varietes-legacy` → `/anciennes/varietes`, `/variety-genealogy/:genus` → `/genealogie-varietes/:genus`. 75 liens dans 33 fichiers. Le plan écrit `/nicotiana/especes/:id` ; le code garde le nom que lit le composant, `:speciesId` (brief). |

**Les quatre points du brief, pour chaque rubrique.**

1. *Servir la page à son adresse canonique, verser l'ancienne dans la table.* La route change d'adresse dans `App.tsx`, avec la même enveloppe ; `pnpm redirections` refait la table à partir du plan : 205 lignes (186 fixes, 19 à paramètre), contre 136 après l'étape 4.
2. *Repointer les redirections de l'étape 3 qui visaient la page.* La table est refaite à partir du plan : chaque redirection vise l'adresse canonique de sa cible, en un saut. `/admin/europeana-map` atteint `/carte-europeana`, `/cannabis-landraces` atteint `/landraces-cannabis` ; le test du plan refuse une chaîne.
3. *Mettre à jour les liens internes.* `tools/repointer-liens.ts` a réécrit 298 adresses dans le code du client : menu, pied de page, fil d'Ariane de l'en-tête, « Voir aussi », recherche, visites guidées, pages. Il réécrit aussi l'adresse que lit une page avec `useRoute` : cinq pages ont suivi (`AromaticRarityDetailPage`, `RecetteColombie`, `NicotianaSpeciesDetail`, `TobaccoLandraceDetail`, `VarietyGenealogyPage`). Repris à la main, parce qu'une expression régulière ou un nom de segment n'est pas une adresse : deux motifs du fil d'Ariane (fiche de tradition, recette Colombie), le titre de la fiche de tradition dans l'historique de navigation, les motifs de la barre mobile, les libellés du second fil d'Ariane.
4. *Mettre à jour `MAP_PAGES` et les tests qui citent l'adresse.* Le garde-fou ouvre à leur nouvelle adresse les cartes (`/carte-europeana`, `/carte-origines-molecules`, `/herbier-des-disparus`, `/anciennes/terroirs`), les pages réparées (`/reseau-recettes`, `/landraces-cannabis`, `/landraces-cannabis/slug-1`), les pages de l'étape 2 (`/cigarettes-historiques`, `/transformations-moleculaires`, `/composes-perique`, `/genes-tps`, `/parcours-olfactif/code-1`), la page à onglets `/hub-molecules` et `/herbier-des-disparus/1`. `server/navigationConfig.test.ts` attend `/traditions-olfactives`, `/genes-tps` et `/bibliographie/export`. Le balayage de l'étape 1 bis ouvre de lui-même chaque page gardée à l'adresse où elle est servie.

**Les lignes « à trancher ».** Dix-huit des 69 lignes portent `a_trancher = oui`. Elles sont appliquées telles qu'écrites (garde-fou du brief) ; leurs pages restent servies, aucune n'entre au menu : `/mon-dashboard`, `/molecules-hub`, `/comparaison`, `/compare`, `/compare-molecules-advanced`, `/enhanced-radar`, `/absorbe-scale`, `/bibliographie-hub`, `/references-v3`, `/timeline`, `/timeline/interactive`, `/accords-legacy`, `/historique-formules`, `/outil-formulation`, `/raw-materials/:id`, `/plants-legacy`, `/terroirs-legacy`, `/varietes-legacy`.

**`/recettes/:slug`.** Le brief prévient : l'adresse sert les fiches de cigarillos, pas les recettes ; après le renommage elle redirige et ne doit pas être réutilisée. Vingt gabarits du client écrivaient `/recettes/<…>`. Un seul donnait un slug de cigarillo (la liste des cigarillos). Les dix-neuf autres donnaient un identifiant de recette — résultats de recherche, entités liées, recommandations, fiche matière première, fiche molécule, graphes, favoris des recettes — et ouvraient donc une fiche de cigarillo introuvable. Le repointage les aurait envoyés vers `/recettes-cigarillos/<identifiant de recette>`. Je les ai menés à la fiche recette, `/recette/<id>`, dans un commit à part, avant le renommage ; c'est une réparation de lien mort, comme à l'étape 1, et la seule de l'étape qui change ce qu'un clic ouvre. Un test interdit désormais toute adresse `/recettes/<…>` dans le client. Conséquence à connaître : les favoris de recettes sont gardés dans le navigateur, indexés par adresse ; un favori enregistré avant garde l'ancienne adresse, qui n'ouvrait déjà pas la recette, et son étoile ne s'allume plus dans la liste des recettes. Si tu préfères que ces dix-neuf liens restent comme ils étaient, le commit `d8e590e` se retire seul.

**Quatre doublons dans la table du fil d'Ariane.** `DynamicBreadcrumb.tsx` est indexée par adresse, et décrivait déjà quatre adresses canoniques qui n'avaient pas encore de route : `/traditions-olfactives`, `/familles-chimiques`, `/reseau-recettes`, `/accords-experimentaux`. Une fois l'ancienne clé réécrite, l'objet portait deux fois la même ; `pnpm check` le refuse. Dans chaque cas une des deux entrées est mise en commentaire, avec la date : celle qui décrit la page avec son parent est gardée.

**Relevé pendant l'étape, hors périmètre, non corrigé.**

- `ColombieLine` : le bouton d'une recette de la gamme construit `/recette/colombie-<n>`. Cette adresse tombe sur la fiche recette générale, qui ne trouve rien ; et la fiche Colombie attend une clé comme « colombie-i », pas un nombre. Aucun lien n'atteint donc `/gammes/colombie/recette/:id`. Réparer demande de décider comment on passe du numéro à la clé.
- Six liens visent une adresse qui n'a jamais eu de page : `/terp-profiles/<id>` (quatre fois : liste des profils, fiche recette, recettes TL, recherche globale), `/tobacco-landraces/<id>` (comparateur de landraces), `/ghost-variety/edit/<id>` (fiche de variété disparue). Il n'existe pas de fiche de profil terpénique.
- `RechercheGlobale` range d'autres types sous des adresses douteuses (`accord` et `prototype` mènent à la liste, pas à la fiche). Pas regardé au-delà.
- La table du fil d'Ariane de l'en-tête garde des motifs pour des adresses disparues depuis longtemps (`/plant/<id>`, `/leaf-economy/<id>`, `/raw-material/<id>`, `/terp-profiles/<id>`…) et des libellés anglais (« Mon Dashboard », « Sankey Flow »). Je n'ai touché qu'aux adresses. À revoir à l'étape 6, avec les titres du plan.
- La barre mobile a cinq onglets, découpés selon l'ancien menu. `/bibliographie/frise` (ex-`/timeline/bibliographie`) y passe de l'onglet « Atlas » à l'onglet « Biblio. », par son nouveau préfixe. L'étape 6 réécrit le menu ; la barre mobile est à reprendre avec lui.
- Les favoris sont gardés dans le navigateur, indexés par adresse. Un favori posé sur une page renommée garde l'ancienne adresse : il ouvre toujours la page, par la redirection, mais le bouton de favori de la page, à sa nouvelle adresse, ne le reconnaît plus.
- `client/src/pages/Journal.tsx` cite d'anciennes adresses dans le texte de ses entrées datées. C'est un journal : je ne l'ai pas réécrit.

### Étape 6 (09.12)

| Commit | Contenu |
|---|---|
| `76c4ee7` | Test, rouge avant l'étape : le menu contre le plan, les pages de rubrique, le bloc de l'accueil ; l'outil `tools/rubriques.ts` |
| `8f3663e` | Le menu, l'en-tête, le menu mobile, la page de rubrique, le bloc de l'accueil |

**Le menu.** `navigationConfig.ts` est réécrit d'après le tableur : sept groupes, un par rubrique publique, dans l'ordre du plan ; 66 entrées, une par ligne publique de sort « menu », sous son adresse canonique, avec son titre pour libellé ; dans un groupe, une section par niveau de lecture (Découvrir, Approfondir, Données, Sources) ; dans une section, l'ordre du tableau du brief. Les trois exports sont gardés. `server/navigationConfig.test.ts`, réécrit, compare le menu au tableur dans les deux sens, et vérifie d'abord que le tableau du brief et le tableur disent la même chose (c'est le cas : 66 adresses, les mêmes).

Ce que devient l'ancien menu (quatre groupes, 91 adresses) :

- 82 de ses adresses sont au nouveau menu ou sur une page de rubrique.
- Cinq menaient droit à un fil narratif (`/fils-narratifs/route-encens`, `tabac-rituel-amerindien`, `nardostachys-nard-perdu`, `burkina-faso-combustion-lente`, `atlas-mnemosyne`). On les atteint par `/fils-narratifs`, première entrée de « Découvrir ».
- Trois sont « hors-menu » dans le plan : `/absorbe-x/manifeste`, `/absorbe-x/notes-recherche`, `/absorbe-x/guide-laboratoire`. On les atteint par `/absorbe-x`, listée sur la page « Projet et sources ».
- `/admin` : voir ci-dessous.
- Les quinze entrées qui visaient une adresse redirigée ont disparu avec la réécriture : le menu ne passe plus par aucune redirection.

L'ancien fichier se relit par `git show 8aee31b:client/src/config/navigationConfig.ts`. Aucune page n'est retirée.

**L'entrée « Administration ».** Le brief veut que chaque adresse du menu soit une ligne publique de sort « menu » ; `CLAUDE.md` veut que le menu public mène à l'administration par l'entrée « Administration », et `server/administration.test.ts` l'exige. `/admin` n'est pas une ligne publique. J'ai gardé l'entrée, écrite à part (`ADMIN_ENTRY`) : elle s'affiche dans le panneau du dernier groupe, à côté de son titre, et à la fin du menu mobile. Le test du menu porte sur les sept groupes, et vérifie que cette entrée est la seule exception.

**L'en-tête.** Sept titres, dont « Traditions et patrimoine » et « Matières et formules », ne tiennent pas là où quatre mots courts tenaient.

- Le menu s'affiche à partir de **1280 px** de large (1024 avant). En dessous, c'est le bouton du menu mobile. Un écran de 1024 à 1279 px perd donc le menu déroulant et gagne le menu mobile.
- Les titres sont en 13 px, sans chevron. Le bouton de recherche garde son icône et son raccourci, sans le mot « Rechercher… ».
- Le panneau d'un groupe se décale pour rester dans la fenêtre (les derniers groupes débordaient à droite).
- Le titre du groupe, en tête de son panneau, mène à la page de la rubrique ; la phrase d'introduction est dessous. Le bouton de la barre, lui, ouvre et ferme le panneau, comme avant.

Mesuré dans Chromium à 390, 1024, 1279, 1280 et 1440 px : les sept titres sur une ligne, aucun défilement horizontal. Le garde-fou le vérifie à 1280 px.

**Une feuille de style qui l'emporte sur les classes.** `client/src/mobile-touch.css` n'est dans aucune couche : ses règles passent avant les classes Tailwind. Tout bouton reçoit 20 px de marge intérieure et 44 px au moins ; tout lien est `inline-flex` ; tout bouton d'icône est `flex`. Deux effets sur l'en-tête : les sept titres prenaient 1 061 px ; et les deux boutons mobiles (loupe, menu), que le code voulait cacher sur grand écran, restaient affichés à côté du menu — je l'ai vu sur ma construction, à 1280 et 1440 px, avant de corriger. Je n'ai pas ouvert le site d'avant l'étape pour le constater, mais la règle y est la même. Les boutons de l'en-tête prennent maintenant des classes prioritaires. La feuille elle-même n'est pas touchée : elle agit sur tout le site (hors périmètre, voir « Ce qui reste ouvert », point 14).

**Le menu mobile.** Un accordéon par rubrique, au lieu d'un par section : le titre mène à la page de la rubrique, le chevron déplie les entrées. « Administration » vient à la fin.

**Les pages de rubrique.** Un seul composant, `Rubrique`, servi à `/rubriques/:nom`, sous l'en-tête et le pied de page du site. Il liste les lignes de sort « menu » et « rubrique » de la rubrique, groupées par niveau de lecture, sous leur titre : les entrées du menu d'abord, dans l'ordre du menu, puis les autres par ordre alphabétique. La phrase d'introduction est celle du brief.

| Page | Pages listées | Dont au menu |
|---|---|---|
| `/rubriques/decouvrir` | 8 | 7 |
| `/rubriques/plantes-et-terroirs` | 31 | 10 |
| `/rubriques/molecules` | 34 | 10 |
| `/rubriques/matieres-et-formules` | 30 | 10 |
| `/rubriques/traditions-et-patrimoine` | 10 | 9 |
| `/rubriques/relations` | 38 | 10 |
| `/rubriques/projet-et-sources` | 46 | 10 |
| Total | 197 | 66 |

Le client ne lit pas le tableur : `pnpm rubriques` (`tools/rubriques.ts`) en tire `client/src/config/rubriques.json`, comme `pnpm redirections` tire la table des redirections. `server/rubriques.test.ts` refuse un fichier qui n'est plus celui que l'outil produit. Les comptes affichés sur la page sont ceux de la liste ; aucun n'est écrit. Une adresse `/rubriques/<autre chose>` affiche « Rubrique introuvable » et les sept liens.

Quinze lignes « à trancher » ont le sort « rubrique » : elles sont listées sur leur page de rubrique, comme le tableur le dit. Aucune n'est au menu.

**L'accueil.** Un bloc « Sept rubriques », après le bandeau du haut : sept liens, avec la phrase de chaque rubrique, tirés du menu. Le reste de la page ne change pas.

**Le fil d'Ariane.** Celui de l'en-tête nomme les sept pages de rubrique (« Accueil > Molécules »). Je n'ai pas refait sa table : une page garde le parent qu'elle avait, pas sa rubrique. Voir point 15.

**La barre du bas, sur téléphone.** Elle a cinq onglets : Accueil, Atelier, Atlas, Biblio., Projet — le découpage de l'ancien menu. Sept rubriques et l'accueil n'y tiennent pas. Je l'ai laissée telle quelle : ses onglets mènent à des pages servies, et le test de l'étape 5 veille toujours sur ses motifs. Ses libellés ne correspondent plus au menu. Le choix des onglets est le tien : voir point 12.

**Le service worker** (garde-fou 9 du brief). Vérifié : pour une page, un script ou une feuille de style, `client/public/sw.js` appelle d'abord le réseau et ne sert son cache que si le réseau ne répond pas, pendant 24 heures au plus. Le menu est dans les scripts : un visiteur en ligne reçoit le nouveau menu dès le déploiement. Je n'ai pas changé le nom du cache : ce changement ferait apparaître à chaque visiteur la fenêtre « Une nouvelle version de PERFUMUM est disponible », sans rien corriger. Un test garde l'ordre réseau puis cache.

**Tests modifiés.** `server/navigationConfig.test.ts` est réécrit ; ses anciennes assertions (les quatre groupes, des adresses citées une à une) sont remplacées par la comparaison au tableur. Deux seuils baissent, parce que le menu compte 74 adresses au lieu d'une centaine : `server/administration.test.ts` (plus de 90, maintenant plus de 70) et `server/liens-internes.test.ts` (au moins 100, maintenant au moins 70). `server/plan-du-site.test.ts` admet `/rubriques/:nom` sans ligne.

### Fusion de `main` (09.12, lot D0)

| Commit | Contenu |
|---|---|
| `6ee41d4` | Fusion de `main` (`4425d09`, qui porte la pull request #7, lot D0). Deux conflits, réglés en gardant les deux côtés : `package.json` (la commande `rubriques` du lot E ; `inventaire:procedures` et les suites ajoutées à `test:smoke` et `test:standalone` par le lot D0) et `CLAUDE.md` (commandes et notes des deux lots ; au tableau des lots, D0 fusionné). `client/src/App.tsx` s'est fusionné seul. |
| `b8b7dff` | Le test de la garde suit l'étape 5 : voir ci-dessous. Aucun droit d'accès ni aucune procédure modifiés. |

**Ce que la fusion change pour le lot E.**

- **La garde passe par `/connexion`.** `AdminGate` renvoie le visiteur sans session par `getLoginUrl()`, que l'étape 5 avait déjà fait pointer sur `/connexion?next=…` : le code fusionné était juste sans retouche. Le test du lot D0, lui, était écrit pour `/login` (attente de l'adresse d'arrivée, pages de référence, formulaire de connexion) : je l'ai fait passer par `/connexion`. Je ne l'ai pas lancé avant de le corriger ; il aurait échoué à la lecture (il attend `/login` comme adresse d'arrivée, et la garde arrive à `/connexion`).
- **`next` survit à l'ancienne adresse.** Un test de plus dans `server/garde-admin.test.ts` : `/login?next=/admin/services?vue=test` arrive à `/connexion` avec le même `next`, la connexion par le formulaire ramène à `/admin/services?vue=test`, et `/login?next=//exemple.test/admin` ramène à l'accueil du site.
- **Une clé de `REFUS_CONNUS` renommée.** `/historique-formules formulas.getHistory` devient `/outils/historique-formules formulas.getHistory` : la page a changé d'adresse à l'étape 5, sa raison ne change pas.
- **L'accueil et les sept pages de rubrique, sans session.** Le balayage du lot D0 ouvre chaque route à une adresse d'exemple : `/rubriques/:nom` y devient `/rubriques/nom-1`, qui n'est pas une rubrique. Un test de plus ouvre `/` et les sept adresses de `rubriques.json` sans session : aucun refus (401 ou 403), aucun renvoi à la connexion, pas d'écran « Accès réservé ».
- **Commentaires.** `AdminGate.tsx`, `shared/safeNextPath.ts` et `server/login-next.test.ts` disaient `/login?next=…` : ils disent `/connexion`.

### Étape 7, finitions (09.12)

Brief du 09.12, après la relecture de la pull request #8 par Cowork. Branche `claude/lot-e-etape-7-179682913521844`, partie de la tête de la #8 (`18c8b40`) ; pull request #9, « Lot E — étape 7, finitions », en brouillon. Pour chaque point, le test est poussé seul, rouge, avant son correctif (règle 9). `main` n'a pas bougé pendant l'étape (`4425d09`, déjà dans la branche) : chaque « fusion de `main` avant le point » a répondu « déjà à jour ». Aucun droit d'accès, aucune procédure, aucune donnée modifiés ; aucune page ne charge ses données autrement. Le tableur n'est pas modifié.

| Point | Commit de test | Commit du correctif | Contenu |
|---|---|---|---|
| a | `3882109` | `f472b96` | Plus aucun lien du client ne passe par une redirection ; identifiants JSON-LD |
| b | `44c5252` | `e6750dd` | Les liens morts relevés à l'étape 5 |
| c | `f94cdfb` | `6884a91` | `StorylineDetail` et `LeafEconomyForm` ne plantent plus |
| d | `73a0d54` | `55b422c` | Le fil d'Ariane de l'en-tête est tiré du tableur |
| e | `37308aa` | `c32cc1b`, puis `6b39322` | `mobile-touch.css` : écrans tactiles seulement, dans une couche ; le clic du garde-fou sur un marqueur de carte |
| f | `860983e` | `26f6f50` | La barre du bas : quatre onglets |
| g | `f0fef9b` | `f2fdf9c` | L'en-tête dès 1024 px, sous des titres courts |
| h | — | `b573086` | `server/redirections.test.ts` lit la vraie table |

Les points ont été faits dans l'ordre a, b, c, d, h, f, g, puis e : le test du point e est poussé à sa place, son correctif en dernier, après les captures et un balayage de tout le site.

**a. Liens vers une adresse redirigée.** Le relevé de l'étape 5 comptait 468 chaînes ; la réécriture du menu, à l'étape 6, en avait déjà retiré quinze. Il en restait 453, dans 138 fichiers :

- 306 sont repointées par `tools/repointer-liens.ts --rediriger --appliquer` (option nouvelle, qui ouvre les lignes « rediriger ») : `/molecule/<id>` → `/molecules/<id>` (54), `/plants/<id>` → `/plantes/<id>` (37), `/plants` → `/plantes` (31), et 77 autres adresses. Paramètre, requête et ancre sont gardés. Le commit modifie 137 fichiers du client (son message en annonce 135).
- 147 étaient dans la table du fil d'Ariane, écrite à la main : elles ont disparu au point d, avec la table.
- À la main, ce que l'outil ne voit pas : `useNavigationHistory.ts` reconnaissait une fiche molécule à `/molecule/` ; il la reconnaît à `/molecules/`.

Le test `server/liens-rediriges.test.ts` interdit maintenant, dans `client/src`, toute adresse écrite en dur qui est une ligne « rediriger » du plan, tout début d'adresse (« /molecule/ ») et toute adresse redirigée citée dans un texte ou un fichier JSON. Ses exceptions sont dans `server/test-support/liens-rediriges.ts` ; il y en a deux, et une exception qui ne sert plus fait échouer le test :

| Fichier | Raison |
|---|---|
| `client/src/config/redirections.json` | La table des redirections : elle nomme chaque adresse quittée, par construction |
| `client/src/pages/Journal.tsx`, `/compare-molecules-advanced` | Texte daté du journal (01.12.2025) : il dit à quelle adresse la page a été créée ce jour-là ; ce n'est pas un lien |

**Identifiants JSON-LD.** `server/wikidata.ts` est le seul générateur du dépôt. L'identifiant d'une fiche sans QID suit l'adresse servie : `/molecules/<id>` (c'était `/molecule/<id>`, qui redirige) et `/plantes/<id>` (c'était `/plant/<id>`, qu'aucune route ne sert). Seule la chaîne change ; la procédure et ses droits restent tels quels. `server/wikidata.test.ts` vérifie que l'identifiant est l'adresse d'une page servie. Relevé, non corrigé : `client/index.html` écrit `og:url` à `https://perfumum.manus.space/`.

**b. Liens morts relevés à l'étape 5.**

| Lien | Ce qui est fait |
|---|---|
| `/comparaison-molecules-simple?ids=…` | **Réparé.** `Compare.tsx` lit sa sélection par `useSearch()` de wouter ; `useLocation()` ne rend que le chemin, la page se croyait toujours sans sélection. |
| `/tobacco-landraces/<id>` (`LandraceComparator`) | **Repointé** vers `/landraces-tabac/<nom>`, la fiche du landrace de tabac, qui lit un nom. |
| `/terp-profiles/<id>` dans `RecettesTL`, `RecetteDetail`, `RechercheGlobale` (trois fois) | **Repointé** vers `/san-andres/profils-terpeniques`, la liste : c'est la seule page qui montre ces profils. |
| `/terp-profiles/<id>` dans `TerpProfiles` (« Voir la fiche → ») | **Retiré**, en commentaire daté : il n'existe pas de fiche de profil terpénique, et le lien partait de la liste elle-même. |
| `/ghost-variety/edit/<id>` (`GhostVarietyDetail`, « Modifier ») | **Retiré**, en commentaire daté : le formulaire des variétés disparues ne sait que créer. |
| `ColombieLine`, bouton d'une recette | **Appliqué.** Le passage du numéro à la clé se déduit sans ambiguïté : les deux fichiers portent les mêmes huit recettes, même numéro, même nom (« Colombie I » → `colombie-i`). La règle est dans `client/src/lib/colombie.ts` ; le test compare les deux listes. Le bouton mène à `/gammes/colombie/recette/<clé>`. |

`server/liens-morts.test.ts` (8 tests) et deux tests du garde-fou (la sélection s'affiche ; le bouton d'une recette Colombie mène à sa fiche).

**c. Les deux pages qui plantaient.** `safeJsonArray()` (`client/src/lib/utils.ts`) lit la colonne avec `safeJsonParse` et un tableau par défaut, et rend un tableau vide pour toute valeur lisible qui n'est pas un tableau (texte, nombre, objet). `StorylineDetail` s'en sert pour `cross_storyline_ids` (c'était un `JSON.parse` nu), `LeafEconomyForm` pour `climaticAxis` et `usage` (une valeur illisible devenait `null`, puis `null.includes` plantait). C'est une protection, pas une réparation de données : aucune donnée n'est modifiée, et la façon de charger ne change pas. Les deux pages entrent dans `CRASH_PAGES` : le garde-fou les ouvre sur la base de test, où ces colonnes portent un texte quelconque. `/fils-narratifs/:slug` sort des exceptions du balayage des en-têtes : la fiche affiche un en-tête et un pied de page.

**d. Le fil d'Ariane.** `pnpm fil-ariane` (`tools/fil-ariane.ts`) tire `client/src/config/filAriane.json` du tableur : 403 pages — les 396 pages gardées et les sept pages de rubrique —, chacune avec son titre du plan et son parent. `server/fil-ariane.test.ts` refuse un fichier qui n'est plus celui de l'outil.

- Une page publique : Accueil › sa rubrique › son titre. Une page de rubrique : Accueil › son titre.
- Une page d'administration : Accueil › Tableau de bord › son titre (130 pages ; `/admin` : Accueil › Tableau de bord).
- Une adresse fixe l'emporte sur une adresse à paramètre (`/plantes/par-molecule` avant `/plantes/:id`).
- Une adresse que le plan ne garde pas (redirigée le temps du saut, inconnue) n'a pas de fil. L'ancien composant fabriquait un libellé à partir de l'adresse (« Ghost Variety › 1 ») : plus maintenant.
- La table écrite à la main (500 entrées, 19 motifs, les parents de l'ancien menu, des libellés anglais) est retirée : `DynamicBreadcrumb.tsx` passe de 773 à 155 lignes. Elle se relit par `git show 73a0d54:client/src/components/DynamicBreadcrumb.tsx`.
- Les treize fiches dont le fil porte le nom de l'objet ne sont pas touchées : le fil de la page s'y affiche, l'en-tête masque le sien. Les trois fiches qui transmettent leur nom à l'en-tête continuent de le faire.

Deux conséquences à connaître. Le fil a toujours trois niveaux : une fiche (`/molecules/1`) a pour parent sa rubrique, pas la liste (`/molecules`) — c'est la règle du brief, appliquée à la lettre. Et le libellé d'une fiche sans nom transmis est le titre du plan, pas son code (`/prototypes/:code` affichait le code).

**h. `server/redirections.test.ts`.** **Réécrit, pas retiré.** Il lit `client/src/config/redirections.json` et les routes de `App.tsx`, pour les mêmes adresses qu'avant : sept redirections (`/gammes-hub` → `/gammes`, `/outils-hub` → `/outils`, cinq gammes devenues des onglets de `/gammes`), huit adresses qui sont des pages, aucune redirection vers un ancien hub, et l'onglet de chaque gamme existe dans `GammesHub.tsx`. L'affirmation fausse (`/gammes` → `/gammes-hub`) est remplacée par son inverse, lu dans la table. Trois adresses que l'ancien test citait n'ont ni route ni ligne du plan : `/gammes/bio-lab`, `/formulation`, `/outils/calculateur`. Le test le constate ; rien n'est corrigé (voir point 20).

**f. La barre du bas, sur téléphone.** Quatre onglets : Accueil · Découvrir · Rechercher · Menu.

- `client/src/lib/barreMobile.ts` porte les onglets et la règle qui en allume un. « Découvrir » mène à `/rubriques/decouvrir` et s'allume sur cette page et sur les quinze pages que le tableur range dans la rubrique, lues dans la table du fil d'Ariane. Plus aucun motif d'adresse n'est écrit dans le composant.
- « Rechercher » ouvre la recherche globale telle qu'elle est (l'événement `open-global-search`, celui du bouton de l'en-tête).
- « Menu » ouvre le menu mobile des sept rubriques. La barre monte son propre menu : il s'ouvre aussi sur une page sans en-tête.
- La barre se cache à 1024 px, comme le bouton du menu mobile.

Le test de l'étape 5 (« une page qui allumait un onglet en allume encore un ») est remplacé par trois tests (`server/adresses-publiques.test.ts`) : les quatre onglets ; « Découvrir » s'allume sur chaque page gardée de la rubrique et sur elles seules, pour les 396 pages gardées ; aucun motif dans le composant. Le garde-fou ouvre la barre sur un téléphone.

À savoir : le tableur range dans « Découvrir » `/connexion`, `/404`, `/favoris`, `/mes-favoris` et `/mon-tableau-de-bord`. L'onglet s'y allume donc aussi. C'est ce que dit le plan ; si ce n'est pas voulu, c'est une ligne du tableur à déplacer (point 21). Les anciens onglets Atelier, Atlas, Biblio. et Projet n'existent plus ; leurs pages restent, au menu.

**g. L'en-tête.** Le menu s'affiche dès 1024 px. Chaque groupe a un titre court (`court`, dans `navigationConfig.ts`), pour la barre seulement : Découvrir, Plantes, Molécules, Matières, Traditions, Relations, Projet. Le bouton garde le titre complet pour nom (`aria-label`) ; le panneau l'affiche en tête, comme avant ; le menu mobile, le bloc de l'accueil et les pages de rubrique gardent le titre complet. La recherche réduite, le séparateur et le bouton du menu mobile basculent au même seuil. Le test de l'en-tête de l'étape 6 tourne à 1024 et à 1280 px : sept groupes sur une ligne, aucun défilement horizontal, chaque panneau dans la fenêtre sous son titre complet, ni bouton de menu mobile ni barre du bas.

**e. `mobile-touch.css`.** Fait en dernier, après les captures et un balayage de tout le site. **Deux écarts à la lettre du brief, et des effets visibles : à relire avant de fusionner.** Le correctif tient en un commit (`c32cc1b`) ; `git revert` le retire sans toucher au reste.

Ce qui change dans le code :

- `client/src/mobile-touch.css` est tout entière dans la couche `components` : une classe de Tailwind (couche `utilities`) l'emporte toujours. Tout ce qui agrandit ou réarrange un élément pour le doigt est sous `@media (pointer: coarse)`. Aucune règle n'est retirée.
- **Premier écart : deux règles restent pour tous les écrans**, parce qu'elles ne concernent pas le doigt : le contour de l'élément atteint au clavier (`*:focus-visible`) et « réduire les animations » (`prefers-reduced-motion`). Le test les nomme comme seules exceptions.
- **Second écart : `client/src/index.css` est touché, à trois endroits.** Cette feuille porte, hors de toute couche, trois blocs qui redisent les mêmes tailles de bouton (44 px sous 768 px ; 48 px sur écran tactile ; marges sous 374 px). Sans y toucher, la demande n'aurait rien changé sur un écran tactile : ces blocs auraient continué de l'emporter sur les classes Tailwind. Ils sont passés dans la même couche, sur place, sans rien retirer. Le reste d'`index.css` n'est pas touché (voir point 19).
- Une règle ajoutée dans la feuille : `button.flex` garde ses 44 px. `index.css` remet `min-height` à zéro pour la classe `.flex`, dans la même couche ; sans cette règle, les onglets et les listes déroulantes tombaient à 10–34 px sur téléphone (mesuré avant de l'ajouter).
- L'animation `spin` de la feuille est renommée `pull-to-refresh-spin`. Elle portait le même nom que celle de Tailwind et la remplaçait : un indicateur de chargement (`animate-spin`) tournait décalé de la moitié de sa largeur.

Ce que le test vérifie : `server/mobile-touch.test.ts` lit la feuille (une seule couche ; tout sous `pointer: coarse` sauf les deux exceptions ; aucun `!important` hors « réduire les animations » ; les cibles de 44 px gardées ; l'ordre d'import). Le garde-fou pose des éléments dans Chromium. À la souris : un bouton nu n'a ni 44 px ni la marge de la feuille, un lien nu reste `inline`, la classe `hidden` cache un bouton d'icône, la classe `block` tient sur un lien. Au doigt : un bouton nu a 44 px et la marge de la feuille, un lien nu est `inline-flex`, et les classes `hidden`, `p-0 min-h-0` et `block` l'emportent.

**Captures, avant et après.** Dix pages, grand écran (1440 × 900, souris) et téléphone (390 × 844, tactile), base de test. « Avant » : `f2fdf9c`. « Après » : **depuis le 10.12, l'état après les retouches** (`5076430`) ; les vingt captures « après » ont été reprises, celles du point e seul sont dans l'historique du dépôt (`c32cc1b`). Dossier `docs/captures/lot-e-etape-7/`.

| Page | Grand écran, avant | Grand écran, après | Téléphone, avant | Téléphone, après |
|---|---|---|---|---|
| Accueil `/` | ![](captures/lot-e-etape-7/accueil-grand-avant.jpg) | ![](captures/lot-e-etape-7/accueil-grand-apres.jpg) | ![](captures/lot-e-etape-7/accueil-telephone-avant.jpg) | ![](captures/lot-e-etape-7/accueil-telephone-apres.jpg) |
| Rubrique `/rubriques/molecules` | ![](captures/lot-e-etape-7/rubrique-grand-avant.jpg) | ![](captures/lot-e-etape-7/rubrique-grand-apres.jpg) | ![](captures/lot-e-etape-7/rubrique-telephone-avant.jpg) | ![](captures/lot-e-etape-7/rubrique-telephone-apres.jpg) |
| Molécules `/molecules` | ![](captures/lot-e-etape-7/molecules-grand-avant.jpg) | ![](captures/lot-e-etape-7/molecules-grand-apres.jpg) | ![](captures/lot-e-etape-7/molecules-telephone-avant.jpg) | ![](captures/lot-e-etape-7/molecules-telephone-apres.jpg) |
| Fiche molécule `/molecules/1` | ![](captures/lot-e-etape-7/fiche-molecule-grand-avant.jpg) | ![](captures/lot-e-etape-7/fiche-molecule-grand-apres.jpg) | ![](captures/lot-e-etape-7/fiche-molecule-telephone-avant.jpg) | ![](captures/lot-e-etape-7/fiche-molecule-telephone-apres.jpg) |
| Plantes `/plantes` | ![](captures/lot-e-etape-7/plantes-grand-avant.jpg) | ![](captures/lot-e-etape-7/plantes-grand-apres.jpg) | ![](captures/lot-e-etape-7/plantes-telephone-avant.jpg) | ![](captures/lot-e-etape-7/plantes-telephone-apres.jpg) |
| Fiche plante `/plantes/1` | ![](captures/lot-e-etape-7/fiche-plante-grand-avant.jpg) | ![](captures/lot-e-etape-7/fiche-plante-grand-apres.jpg) | ![](captures/lot-e-etape-7/fiche-plante-telephone-avant.jpg) | ![](captures/lot-e-etape-7/fiche-plante-telephone-apres.jpg) |
| Recettes `/recettes` | ![](captures/lot-e-etape-7/recettes-grand-avant.jpg) | ![](captures/lot-e-etape-7/recettes-grand-apres.jpg) | ![](captures/lot-e-etape-7/recettes-telephone-avant.jpg) | ![](captures/lot-e-etape-7/recettes-telephone-apres.jpg) |
| Fiche recette `/recette/1` | ![](captures/lot-e-etape-7/fiche-recette-grand-avant.jpg) | ![](captures/lot-e-etape-7/fiche-recette-grand-apres.jpg) | ![](captures/lot-e-etape-7/fiche-recette-telephone-avant.jpg) | ![](captures/lot-e-etape-7/fiche-recette-telephone-apres.jpg) |
| Administration `/admin` | ![](captures/lot-e-etape-7/admin-grand-avant.jpg) | ![](captures/lot-e-etape-7/admin-grand-apres.jpg) | ![](captures/lot-e-etape-7/admin-telephone-avant.jpg) | ![](captures/lot-e-etape-7/admin-telephone-apres.jpg) |
| Connexion `/connexion` | ![](captures/lot-e-etape-7/connexion-grand-avant.jpg) | ![](captures/lot-e-etape-7/connexion-grand-apres.jpg) | ![](captures/lot-e-etape-7/connexion-telephone-avant.jpg) | ![](captures/lot-e-etape-7/connexion-telephone-apres.jpg) |

Ce que j'y voyais après le point e seul, et ce que les mesures des mêmes pages disaient. Deux lignes ne valent plus depuis les retouches : les marges de côté sur téléphone sont revenues à 22 px, et les onglets d'une fiche se voient tous, sur les deux écrans.

| | Grand écran (souris) | Téléphone (tactile) |
|---|---|---|
| Boutons de moins de 44 px de haut, sur les dix pages | 0 avant ; 281 sur 321 après : ils reprennent la taille de leurs classes (36 ou 32 px) | 0 avant, 0 après |
| Hauteur des pages | 3 à 13 % de moins ; `/connexion` inchangée | 0 à 7 % de moins |
| En-tête et fil d'Ariane | Plus serrés : le bouton de recherche passe de 46 à 34 px de haut, la ligne du fil d'Ariane de 56 à 32 px | Inchangés |
| Marges de côté | Inchangées | **Plus étroites : 11 px au lieu de 22** à 390 px (voir ci-dessous) |
| Onglets d'une fiche | La deuxième rangée ne recouvre plus la première carte | Inchangés |

Aucune des dix pages n'est cassée : rien ne se recouvre de plus, rien ne sort de la fenêtre, aucun bouton ne disparaît.

**Les marges sur téléphone** *(réglé par la retouche 2, 10.12 : 1,5 rem et 1,5 rem, écrits dans `index.css`)*. C'est l'effet le plus visible, et il n'est pas demandé : il découle de la mise en couche. Sous 640 px, la feuille imposait au conteneur 1,5 rem de marge de côté, et aux grilles 1,5 rem entre deux cartes. `index.css` porte ses propres règles pour `.container` et `.grid`, hors de toute couche : elles l'emportent maintenant. À 390 px, la marge de côté passe de 22 à 11 px et l'écart entre deux cartes de 22 à 15 px. Le texte de l'accueil va presque d'un bord à l'autre : voir les deux captures de l'accueil. Si tu préfères les marges d'avant, il faut le dire dans `index.css` (point 19) ; je n'ai pas choisi à ta place.

**Tout le site, mesuré.** Les 396 pages gardées, ouvertes dans Chromium, aux deux écrans, une adresse de visiteur par page. Trois états : avant l'étape 7 (`f2fdf9c`), après son point e (`c32cc1b`), après les retouches (balayage du 10.12 sur `448b698`).

| Mesure | Grand écran : avant → point e → retouches | Téléphone : avant → point e → retouches |
|---|---|---|
| Pages ouvertes, erreurs d'ouverture | 396, 0 à chaque fois | 396, 0 à chaque fois |
| Boutons de moins de 44 px | 19 → 5 531 (attendu) → 5 531 | 81 → 83 → 87 |
| Onglets qui sortent de leur liste | 488, sur 125 pages → 13, sur 2 pages → **0** | 488, sur 125 pages → 488, sur 125 pages → **0** |
| Boutons dont le texte dépasse | 24, sur 18 pages → 13, sur 9 pages → 13, sur 9 pages | 171, sur 64 pages → 146, sur 59 pages → 178, sur 69 pages |
| Pages qui défilent de côté | 0 → 0 → 0 | 71 → 64 → **49** |
| Défilement de côté, cumulé | 0 → 0 → 0 | 10 057 px → 8 056 px → 7 311 px |
| Hauteur moyenne d'une page | 2 380 px → 2 224 px → 2 224 px | 3 888 px → 3 768 px → 3 895 px |

Le balayage des retouches date d'avant le correctif de la fiche plante (`5076430`) : il comptait 50 pages et 7 328 px ; `/plantes/1`, remesurée à part après ce correctif, ne défile plus (17 px → 0), d'où 49 et 7 311. Le détail de la troisième colonne est dans « Retouches de l'étape 7 ».

Sur grand écran, je n'ai trouvé aucune page dégradée. Les onglets ne sortent plus de leur liste : à 44 px, chacun dépassait une liste de 36 px, sur 125 pages. Les boutons « de moins de 20 px » que le balayage relève après le correctif sont des cases à cocher (16 px), des interrupteurs (18 px) et, sur `/resines-encens`, 55 liens de texte « Conditions & références » : leur taille écrite, que la feuille gonflait à 44 px. Les marqueurs des cartes Leaflet s'affichent comme avant (vu sur `/carte-europeana`) ; les boutons de zoom reprennent la taille de Leaflet.

**Les cartes : le garde-fou a échoué, puis son clic a été corrigé (`6b39322`).** Le premier passage complet du garde-fou sur le point e a donné 145 sur 150 : sur cinq pages de carte, le clic sur le premier marqueur n'ouvrait plus sa fenêtre. Un marqueur HTML (`htmlMarker`) est une boîte de taille nulle, dont le contenu, la pastille, est ce que le visiteur voit. La feuille donnait à cette boîte 44 px de côté, à la souris aussi : un carré invisible, à côté de la pastille, et c'est dans ce carré que le test cliquait. J'ai vérifié avant de toucher au test que rien n'a changé pour le visiteur : dans Chromium, avant et après le point e, sur `/carte-terroirs-recherche`, `/carte-plantes-gps` et `/carte-europeana`, un clic de souris sur la pastille ouvre la fenêtre, et la touche Entrée aussi. Le test clique maintenant le contenu du marqueur quand sa boîte est vide ; il n'est ni ignoré ni assoupli, et les quatorze pages de carte passent. Ce qui change vraiment : à la souris, le carré invisible de 44 px à côté de chaque pastille n'est plus cliquable. Au doigt, tout est comme avant — y compris un défaut que j'ai vu au passage : sur `/carte-terroirs-recherche`, un toucher sur la première pastille n'ouvre pas la fenêtre, avant comme après (non cherché plus loin, point 23).

**Sur téléphone, dix-huit pages défilent un peu plus de côté** *(retouche 4, 10.12 : seize ne défilent plus du tout, `/graphe-plante-molecule` défile de 2 px, `/admin/variety-images` reste à 100 px)*. C'est la dégradation que j'ai trouvée ; elle est petite, et je la signale ici plutôt que de la corriger.

- Trois pages se mettent à défiler de côté, de 4 à 7 px : `/admin/molecule-kg-enrichment` (7 px), `/chronologie-botanique` (4 px), `/varietes/1` (4 px).
- Quinze pages qui défilaient déjà défilent de 1 à 29 px de plus : `/admin/variety-images` (71 → 100), `/arbre-genealogique` (175 → 188), `/admin/molecules` (52 → 64), `/programmes-recherche/resines-cbd` (90 → 102), `/graphe-plante-molecule` (25 → 35), `/admin/sourcing` (18 → 27), `/admin/synergies`, `/laboratoire/matrice-interactive`, `/admin/validation`, `/admin/gbif-enrichment`, `/admin/thermal-matrix`, `/admin/enrichissements`, `/outils/generateur-formules`, `/synergies/graphe`, `/comparateur-terpenes`.
- Dans l'autre sens : dix pages ne défilent plus de côté (`/structures`, `/hub-molecules`, `/patrimoine-menace`, `/graphe-references-axes`, `/bibliographie`, `/archives-olfactives` et quatre autres), et quarante défilent moins.

La cause, sur les quatre pages que j'ai ouvertes pour la chercher (`/admin/molecule-kg-enrichment`, `/admin/molecules`, `/arbre-genealogique`, `/varietes/1`) : une rangée de boutons qui ne revient pas à la ligne. La règle « bouton d'icône » de la feuille s'appliquait aussi aux boutons « icône et texte » et leur donnait 7,5 px de marge intérieure ; la classe Tailwind du bouton l'emporte maintenant (9 ou 11 px), et chaque bouton gagne 4 à 8 px de large. Sur `/admin/variety-images`, c'est une rangée d'onglets, pour la même raison. Je n'ai pas ouvert les treize autres une à une. C'est ce que demande le brief ; ces rangées débordaient déjà, ou tenaient à 8 px près. Exemple, `/admin/molecule-kg-enrichment` à 390 px :

| Avant | Après le point e | Après les retouches |
|---|---|---|
| ![](captures/lot-e-etape-7/debordement-telephone-avant.jpg) | ![](captures/lot-e-etape-7/debordement-telephone-apres.jpg) | ![](captures/lot-e-etape-7/debordement-telephone-retouches.jpg) |

Sur la capture « après le point e », la barre du bas est coupée : dès qu'une page est plus large que l'écran, la barre s'étire à la largeur de la page. C'était déjà le cas sur les 71 pages qui défilaient de côté ; sur `/arbre-genealogique`, l'onglet « Menu » est hors de l'écran, avant comme après (point 22 ; réglé par la retouche 3).

Deux autres choses vues sur téléphone :

- `/recherche-croisee` : six boutons de filtre font 37,5 px de haut au lieu de 44. Ils portent la classe `min-h-10` : c'est une classe Tailwind qui l'emporte, comme demandé.
- Quatre pages sont plus hautes, de 9 à 54 px (`/galerie-botaniques`, `/recherche/fondements-theoriques`, `/admin/gbif-enrichment`, `/explorer-par-odeur`) ; 374 sont plus courtes.

**Une panne plus ancienne, vue en regardant les fiches** *(corrigée par la retouche 1, 10.12)*. Une liste d'onglets (`TabsList`, `client/src/components/ui/tabs.tsx`) a une hauteur fixe de 36 px. Quand ses onglets tiennent sur plusieurs rangées, les rangées suivantes sortent de la liste. Sur téléphone, seule la première rangée se voit : une rangée sur neuf pour les 18 onglets de `/molecules/1`, une sur quatre pour les 17 onglets de `/plantes/1`. Les autres sont cachées sous la première carte, avant comme après le correctif. Sur grand écran, la deuxième rangée déborde sous la liste. 115 listes d'onglets en grille n'ont pas de hauteur libre. Le remède tient en une ligne (`h-9` → `h-auto min-h-9`) ; je l'ai essayé sans le garder, pour la capture de droite. Il change l'aspect de toutes les pages à onglets : c'est une décision à part (point 18).

| `/molecules/1` à 390 px, avant | Après le point e | Après les retouches |
|---|---|---|
| ![](captures/lot-e-etape-7/onglets-fiche-molecule-avant.jpg) | ![](captures/lot-e-etape-7/onglets-fiche-molecule-apres.jpg) | ![](captures/lot-e-etape-7/onglets-fiche-molecule-retouches.jpg) |
| `/plantes/1` : ![](captures/lot-e-etape-7/onglets-fiche-plante-avant.jpg) | ![](captures/lot-e-etape-7/onglets-fiche-plante-apres.jpg) | ![](captures/lot-e-etape-7/onglets-fiche-plante-retouches.jpg) |

### Retouches de l'étape 7 (10.12)

Quatre retouches demandées le 10.12 après la relecture de la #9, sur la même branche. Chacune a son test, poussé seul avant son correctif. Aucun droit d'accès, aucune procédure, aucune façon de charger les données n'est touché. Le tableur n'est pas modifié.

| Retouche | Test (rouge, poussé seul) | Correctif |
|---|---|---|
| 1. Onglets sur plusieurs rangées | `25a618d`, puis `6b0d5c7` | `d155ea5`, puis `9d7b1e4` |
| 2. Marges sur téléphone | `4cd6f70` | `53737c0` |
| 3. Barre du bas | `c3e9f81` | `57baa11` |
| 4. Rangées de boutons | `bc64ee0`, puis `ad1b064` | `448b698`, puis `5076430` |

Un dernier commit corrige un test de l'étape 7, b, qui échouait une fois sur trois (« gamme Colombie ») : une course dans le test, pas une panne de la page. Détail dans « Résultat de chaque vérification ».

**1. Onglets sur plusieurs rangées (point 18).** `TabsList` porte `h-auto min-h-9` au lieu de `h-9` : une liste sur une rangée garde ses 36 px, une liste sur plusieurs rangées grandit avec elles.

- Le garde-fou ouvre `/molecules/1` et `/plantes/1` à 390 px : aucun onglet hors de sa liste (18 et 17 avant), aucun onglet recouvert, et le dernier se clique, sans forcer le clic.
- Le balayage du site après ce seul correctif : 0 onglet hors de sa liste sur grand écran (13 avant), et 2 sur téléphone, sur `/graphe-molecules-familles-chimiques`. Cette liste fixait elle-même sa hauteur (`h-9`), et ses onglets font 44 px sur un écran tactile. Un second test lit chaque `<TabsList>` du client et refuse une hauteur fixe ; il en a trouvé deux, corrigées (`h-9` → `min-h-9` dans `ChemicalFamilyHierarchyGraph`, `h-7` → `min-h-7` dans `EntityQidPicker`, que le balayage n'ouvre pas).
- Le balayage final : **0 onglet hors de sa liste, aux deux écrans, sur les 396 pages.**
- Ce que cela change à l'œil. Sur téléphone, `/molecules/1` montre ses 18 onglets sur neuf rangées : la liste fait 582 px de haut, et la page 4 918 px au lieu de 4 251. `/plantes/1` : 17 onglets sur quatre rangées, 250 px. Deux libellés de `/molecules/1` touchent le bord de leur case (« Origines géographiques », « Parfums emblématiques »). Sur grand écran, `/molecules/1` et `/plantes/1` gagnent 32 px, six autres pages 2 px. À la souris, la liste d'`EntityQidPicker` devrait passer de 28 à 30 px : calculé d'après ses classes, non mesuré.

| `/molecules/1` à 390 px, après les retouches | `/plantes/1` |
|---|---|
| ![](captures/lot-e-etape-7/onglets-fiche-molecule-retouches.jpg) | ![](captures/lot-e-etape-7/onglets-fiche-plante-retouches.jpg) |

**2. Marges sur téléphone (points e et 19).** Jusqu'à 640 px, `index.css` donne à `.container` 1,5 rem de marge de côté et à `.grid` 1,5 rem d'écart : ce que la feuille tactile imposait avant sa mise en couche.

- Le bloc est **hors couche**, comme les règles d'`index.css` qu'il doit battre (0,75 rem et 1 rem), et placé après la dernière d'entre elles : c'est sa place qui le fait gagner. C'est une règle hors couche de plus, contre la consigne que j'avais écrite dans `CLAUDE.md` ; je ne vois pas d'autre moyen sans mettre en couche tout `index.css` (point 19, qui attend). La consigne est précisée.
- Les deux règles quittent `mobile-touch.css`, où elles ne servaient plus ; un commentaire dit où elles sont. La borne est celle de la feuille, `max-width: 640px` : 640 px compris.
- `server/marges-telephone.test.ts` rejoue la cascade des règles hors couche d'`index.css` à 320, 360, 375, 390, 414 et 640 px, et vérifie qu'au-delà rien ne change (0,75 rem à 700 px, 1,5 rem à 800 px, 2 rem à 1280 px). Le garde-fou mesure à 390 px, sur l'accueil et sur `/rubriques/molecules` : chaque conteneur a 1,5 rem de chaque côté, chaque grille 1,5 rem d'écart, et l'écart mesuré entre deux éléments qui se suivent est bien 1,5 rem (22,5 px, le rem valant 15 px sur téléphone).
- **Comme avant l'étape 7, la règle de `.grid` vaut pour toute grille**, pas seulement pour des cartes : l'en-tête d'une carte (22 px entre l'icône, le titre et la description, au lieu des 6 px de sa classe) et une liste d'onglets en grille (22 px entre deux onglets). C'est l'état d'avant l'étape 7, retrouvé tel quel.
- Effet sur le défilement de côté : 36 pages qui défilaient déjà défilent de 1 à 13 px de plus qu'après le point e (11 px en médiane), parce que leur contenu trop large dispose de 22 px de moins. Comparé à l'état d'avant l'étape 7, qui avait ces mêmes marges, une seule page défile davantage : `/admin/variety-images` (71 → 100 px), depuis le point e.

**3. Barre du bas (point 22).** Le point 22 ne disait que la moitié du défaut. Sur une page plus large que l'écran, Chromium ancre un élément fixe à une fenêtre agrandie à la largeur de la page, et dont la hauteur suit. La barre s'y étirait, et elle s'y posait : sur `/arbre-genealogique` (578 px de large, écran de 390 × 844), « Menu » était à 464 px de la gauche, et la barre à 1 188 px du haut, sous le bas de l'écran. On ne la voyait pas du tout ; la capture « après le point e » ci-dessous le montre.

- `max-w-[100vw]` : la barre ne s'étire plus à la largeur de la page.
- Un ancrage (`client/src/lib/ancrageEcran.ts`, branché dans `MobileBottomNav`) : quand la fenêtre où s'ancre un élément fixe est plus large que ce que l'écran montre, la barre se pose au bas de la fenêtre visuelle (`window.visualViewport`), à sa largeur, et l'y suit. Tant que la page tient dans l'écran, rien n'est écrit sur la barre. Un zoom des doigts sur une page qui tient dans l'écran n'ancre rien, la barre de défilement d'un ordinateur non plus.
- `server/ancrage-ecran.test.ts` vérifie le calcul sur sept cas, avec les nombres que Chromium donne. Le garde-fou ouvre `/arbre-genealogique` à 390 px, puis élargit la page à 800 px : les quatre onglets tiennent dans l'écran, en largeur et en hauteur, et « Menu » ouvre le menu des sept rubriques. La page est élargie par le test parce que, depuis la retouche 4, elle ne défile plus de côté d'elle-même.
- Mesuré sur une page qui défile encore de côté, `/admin/variety-images` (490 px de large) : barre de 0 à 390 px, à 783–844 px du haut ; « Menu » de 300 à 372 px.

| `/arbre-genealogique` à 390 px, après le point e : pas de barre | Après les retouches | `/admin/variety-images`, plus large que l'écran, après les retouches |
|---|---|---|
| ![](captures/lot-e-etape-7/rangee-arbre-genealogique-apres.jpg) | ![](captures/lot-e-etape-7/rangee-arbre-genealogique-retouches.jpg) | ![](captures/lot-e-etape-7/barre-page-large-retouches.jpg) |

**4. Les dix-huit pages qui défilaient un peu plus de côté.** Je les ai ouvertes une à une à 390 px, en relevant l'élément qui sort de l'écran.

- **Seize ont la même cause** : une rangée `flex` sans retour à la ligne. Sur quinze, elle porte des boutons ; sur `/admin/thermal-matrix`, des chiffres. Même remède partout : `flex-wrap` sur la rangée, et sur la rangée « titre à gauche, boutons à droite » qui la contient, avec un écart (`gap-2`) pour que les deux lignes ne se touchent pas. 23 rangées dans 16 fichiers.
- `/chronologie-botanique` avait une autre cause, une marge négative plus grande que la marge du conteneur : les marges de la retouche 2 la règlent, sans autre changement.
- **`/admin/variety-images` est laissée** (100 px) : sa cause est une liste d'onglets qui ne peut pas rétrécir, pas une rangée de boutons. Il en reste aussi 2 px sur `/graphe-plante-molecule` (35 px avant). Voir le point 24.
- **Trois pages de plus, même cause, même remède.** Les marges de la retouche 2 faisaient défiler à leur tour `/bibliographie` (2 px) et `/admin/bibliographie` (4 px) ; et le balayage final a trouvé `/plantes/1`, sans session, à 17 px (10 avant l'étape 7, 6 après le point e) : deux rangées de boutons de l'en-tête de la fiche, dont « Contribuer (connexion requise) », affiché sans session. 4 rangées dans 3 fichiers.
- Le garde-fou ouvre ces dix-neuf pages à 390 px (`/plantes/1` sans session) et cherche un bouton, un lien ou un onglet qui sort de l'écran par la droite, hors d'une boîte qui défile. Il ne compte pas les pixels, qui dépendent de la police. Avant le correctif, il en trouvait sur quinze pages, puis sur `/plantes/1`.

Défilement de côté à 390 px, avant l'étape 7 → après le point e → après les retouches :

| Page | px | Page | px |
|---|---|---|---|
| `/admin/molecule-kg-enrichment` | 0 → 7 → 0 | `/arbre-genealogique` | 175 → 188 → 0 |
| `/chronologie-botanique` | 0 → 4 → 0 | `/comparateur-terpenes` | 75 → 76 → 0 |
| `/varietes/1` | 0 → 4 → 0 | `/admin/enrichissements` | 43 → 47 → 0 |
| `/admin/gbif-enrichment` | 211 → 215 → 0 | `/graphe-plante-molecule` | 25 → 35 → **2** |
| `/admin/molecules` | 52 → 64 → 0 | `/laboratoire/matrice-interactive` | 49 → 55 → 0 |
| `/admin/synergies` | 106 → 112 → 0 | `/outils/generateur-formules` | 56 → 60 → 0 |
| `/admin/thermal-matrix` | 5 → 9 → 0 | `/programmes-recherche/resines-cbd` | 90 → 102 → 0 |
| `/admin/validation` | 31 → 36 → 0 | `/admin/sourcing` | 18 → 27 → 0 |
| `/admin/variety-images` | 71 → 100 → **100** | `/synergies/graphe` | 43 → 45 → 0 |
| `/bibliographie` | 21 → 0 → 0 | `/plantes/1` (sans session) | 10 → 6 → 0 |
| `/admin/bibliographie` | 0 → 0 → 0 | | |

`/bibliographie` et `/admin/bibliographie` valaient 2 et 4 px entre la retouche 2 et leur correctif.

**Ce qui défile encore de côté sur téléphone : 49 pages** (71 avant l'étape 7). Je les ai ouvertes une à une pour en classer la cause, sans rien y corriger :

- **24 pages : une liste d'onglets qui ne peut pas rétrécir** (point 24). De 2 px (`/graphe-plante-molecule`) à 1 175 px (`/visualisations`).
- **10 pages : une rangée de boutons ou de liens qui ne revient pas à la ligne**, la cause des dix-huit, sur des pages qui défilaient déjà avant l'étape 7 et qui n'étaient pas dans la demande : `/admin/api-coverage`, `/admin/coconut-batch`, `/admin/historique`, `/admin/pubchem-batch`, `/admin/variety-genealogy-import`, `/gammes/colombie`, `/admin/enrichissements/ifra`, `/admin/enrichissements/pubchem-fiches`, `/recette/1`, `/recherche-compose`. Le même remède s'y applique (point 25).
- **15 pages : autre chose** — un graphe ou un dessin plus large que l'écran, un tableau, ou un élément que la sonde n'a pas su désigner (`/graphe-relations`, 734 px ; `/reseau-liaisons`, `/admin/lotus-enrichment`, `/outils/calculateur-cout`, `/admin/import-csv-preview`, et dix autres de 1 à 33 px). Non cherché plus loin.

**Deux mesures en hausse sur téléphone, que je signale.** Les boutons dont le texte dépasse : 178 sur 69 pages, contre 146 sur 59 après le point e et 171 sur 64 avant l'étape 7 ; ce sont pour l'essentiel des onglets en grille serrée, dont le libellé est plus large que la case (sur `/plantes/1`, des cases de 50 px pour « États botaniques »), et ils se voient maintenant qu'ils ne sont plus cachés. Les boutons de moins de 44 px : 87 contre 83, quatre de plus sur `/reseau-molecules-plantes` ; je n'ai pas cherché lesquels.

### Retouche du 29.12 : le menu du téléphone s'arrêtait en route

Demandée par Ted le 29.12. Pull request à part, en brouillon : « Lot E — retouche : le menu du téléphone finit sa course ». Aucune migration, aucune donnée touchée.

**Le défaut.** Le panneau du menu entre en glissant depuis la droite. Un appui dessus avant la fin du glissement l'arrêtait pour de bon : il restait décalé, une partie hors de l'écran, jusqu'à sa fermeture. Trouvé en cherchant pourquoi `server/lexique-garde-fou.test.ts` (« au menu du téléphone (380 px) ») échouait une fois sur deux sur un même commit de la pull request #53 : ce test appuyait parfois avant la fin.

**La cause.** Le panneau est à la fois animé et déplaçable au doigt. À chaque appui, framer-motion arrête l'animation en cours pour laisser prendre l'élément, et ne la relance pas s'il n'est pas tiré.

| Commit | Ce qu'il fait |
|---|---|
| `fddc70c` | Le garde-fou appuie sur une rubrique pendant que le panneau glisse, et attend qu'il arrive à sa place. Échoue avant la correction (décalage relevé : 164 px). Un cas de plus, vert avant comme après : tiré un peu, le panneau revient ; tiré loin, il se ferme. |
| `ad1cb92` | `dragSnapToOrigin` sur le panneau (`MobileMenu.tsx`) : l'appui met le glissement en pause, le doigt levé le relance. |

**Vérifié ici.** Types et construction sans erreur. Les trois cas nouveaux : 2 échecs sur 3 avant la correction, 3 sur 3 après, deux fois de suite. Sur le code final (`ad1cb92`) : `pnpm test`, 2 809 réussis, 1 ignoré ; `pnpm test:standalone`, 229 sur 229, lancé en trois files. Suites sur base sans navigateur (fumée, poids, lots) non rejouées : aucun code du serveur ne change.

**Non vérifié :** sur un vrai téléphone ; les appuis du test sont simulés dans Chromium.

**Relevé, non corrigé.** `client/src/components/GuidedNavigation.tsx` (la barre des visites guidées) est construite de la même façon, animée et déplaçable : le même arrêt y est probable. Non essayé.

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

### Après l'étape 4

| Vérification | Résultat |
|---|---|
| Tests de l'étape 4 sur le site d'avant le correctif (`1e9984d`) | Rouges, comme attendu : 9 échecs sans navigateur (7 dans `server/administration.test.ts`, 2 dans `server/navigationConfig.test.ts`), 4 dans Chromium (la carte de `SourcingHub` à `/admin/sourcing`, le menu d'administration, le formulaire d'échantillon en création et en modification). `pnpm check` : aucune erreur de type sur ce commit. |
| `server/administration.test.ts` | 13 tests verts. |
| `server/plan-du-site.test.ts` | 23 tests verts. 410 lignes conformes, 71 dans la liste des écarts. |
| `server/liens-internes.test.ts`, `server/navigationConfig.test.ts` | 12 et 18 tests verts. |
| `pnpm redirections --verifier` | La table versionnée est à jour : 136 redirections (130 fixes, 6 à paramètre). |
| `pnpm exec tsx tools/repointer-liens.ts --rubrique admin` | 0 adresse à réécrire, 0 à reprendre à la main. |
| `pnpm test` | 125 fichiers, 1 726 tests verts, 1 ignoré. |
| `pnpm check` | Aucune erreur de type. |
| `pnpm build:standalone` | Construit sans erreur. |
| `python3 analyze-navigation.py` | Code 0 ; aucun lien cassé. |
| `pnpm test:standalone` (garde-fou complet) | 104 tests verts sur 104, en 5 minutes 45. Les 396 pages gardées sont ouvertes à l'adresse où elles sont servies, et aucune ne change d'adresse ; les 136 lignes de la table arrivent à l'adresse que la table donne. |
| Balayage sans session des 131 pages d'administration | Fait une fois, à la main, sur le site construit et la base de test, une adresse par page pour le limiteur de débit. Résultat en annexe. Ce n'est pas un test : aucun droit ne change à cette étape, il n'y a rien à faire passer au vert. |
| Intégration continue | Sur `a0c63b7` : tous les contrôles verts, garde-fou compris. Sur `1e9984d` (les tests seuls) : le garde-fou rouge, comme attendu ; le reste vert, types compris — le test sans navigateur n'était pas encore rejoué par l'intégration continue (voir ci-dessous). |

Au moment de l'étape 4, `pnpm test` n'était pas rejoué par l'intégration continue : son travail « Integration Tests » s'arrête avec un avis quand le secret `CI_DATABASE_URL` n'est pas configuré, ce qui est le cas. Le test de l'étape 4 ne demande ni base ni navigateur ; je l'ai ajouté au travail « Liens internes », à côté du test du plan (commit `a0c63b7`). `server/navigationConfig.test.ts` et le reste de `pnpm test` ne tournaient donc que sur un poste. Depuis la fusion de `main`, un workflow lance `pnpm test` à chaque poussée, et cette étape ajoutée est retirée (voir « Fusion de `main` »).

### Après la fusion de `main` (07.12)

| Vérification | Résultat |
|---|---|
| `pnpm test` | 129 fichiers, 1 763 tests verts, 1 ignoré. |
| `pnpm check` | Aucune erreur de type. |
| `pnpm build:standalone` | Construit sans erreur. |
| `python3 analyze-navigation.py` | Code 0 ; aucun lien cassé. |
| `pnpm redirections --verifier` | À jour : 136 redirections. |
| `pnpm test:standalone` (garde-fou complet) | 116 tests verts sur 116, en 6 minutes 54 : les 104 du lot E et les 12 pages ajoutées par la suite du lot E0. |
| Balayage des pages gardées, relancé après la mise à jour des exceptions | 8 rubriques vertes : `/spectres-masse` et `/landraces/:slug` comptées comme les autres. |
| Intégration continue | Sur `7b42326` : les seize contrôles verts, garde-fou et `pnpm test` compris ; deux travaux de déploiement ignorés, comme sur toute branche autre que `main`. |

### Après l'étape 5 (09.12)

Après chaque rubrique, sur l'arbre de la rubrique : `pnpm test`, `pnpm check`, `pnpm build:standalone`, `python3 analyze-navigation.py`, `pnpm redirections --verifier`, puis `pnpm test:standalone` en entier.

| Rubrique | `pnpm test` | Types, construction, audit | Garde-fou complet |
|---|---|---|---|
| Les deux pages sans en-tête | 129 fichiers, 1 764 tests | verts | balayage des pages gardées : rouge sur les deux pages avant le correctif (constaté), 9 tests verts après, dont `/recette/1` sans erreur dans la console |
| Découvrir | 130 fichiers, 1 769 tests | verts | 116 sur 116 |
| Traditions et patrimoine | 1 772 tests | verts | 116 sur 116 |
| Molécules | 1 775 tests | verts | 116 sur 116 |
| Relations | 1 782 tests | verts | 116 sur 116 |
| Projet et sources | 1 786 tests | verts | 116 sur 116 |
| Matières et formules | 1 791 tests | verts | 116 sur 116 |
| Plantes et terroirs | 1 795 tests, 1 ignoré | verts ; table à jour, 205 redirections | 116 sur 116 |

Chaque commit de test a été vu rouge avant son correctif : sur les adresses de la rubrique, et, selon la rubrique, sur le menu attendu, la barre mobile ou les pages qui lisent leur adresse.

`pnpm check` a échoué quatre fois en cours de rubrique, sur une clé en double dans la table du fil d'Ariane (voir « Étape 5 ») ; chaque fois corrigé avant le commit. Aucun commit de renommage n'a été fait sur un arbre rouge.

**Intégration continue.** L'étape a été poussée en une fois (voir « Étape 5 ») : l'intégration continue ne l'a rejouée que sur la tête de la branche, pas commit par commit. Les commits de test, rouges par construction, n'ont donc été vus rouges que sur le poste. Le résultat sur la tête de la branche se lit dans la pull request « Lot E — étapes 5 et 6 ».

### Après l'étape 6 (09.12)

| Vérification | Résultat |
|---|---|
| Le commit de test `76c4ee7`, avant l'étape | rouge, comme attendu : 18 tests en échec (14 sur le menu, 4 sur les pages de rubrique et l'accueil) |
| `pnpm test` | vert : 131 fichiers, 1 802 tests, 1 ignoré |
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `python3 analyze-navigation.py` | code 0 |
| `pnpm redirections --verifier`, `pnpm rubriques --verifier` | à jour : 205 redirections ; 7 rubriques, 197 pages listées |
| `pnpm test:standalone`, en entier | vert : 126 tests sur 126, dont les dix de l'étape 6 |

Les dix tests de l'étape 6 dans le garde-fou : chacune des sept pages de rubrique affiche, par niveau, exactement les adresses et les titres du tableur, sous un en-tête, un pied de page et un fil d'Ariane, sans erreur dans la console ; une rubrique inconnue le dit ; l'accueil porte les sept liens dans l'ordre ; à 1280 px, l'en-tête montre sept groupes sur une ligne, chaque panneau reste dans la fenêtre, porte les entrées du plan, et son titre mène à la page de la rubrique.

Un premier passage du garde-fou a donné 125 sur 126 : mon test de l'en-tête voyait deux panneaux à la fois, le temps que celui du groupe quitté se referme. Le test désigne maintenant le panneau par son groupe ; le site n'était pas en cause.

J'ai regardé les captures : l'en-tête à 1280 et 1440 px avec un panneau ouvert, le menu mobile à 390 px, la page « Projet et sources », le bloc de l'accueil.

**Intégration continue.** Le commit de test `76c4ee7` est poussé seul, avant l'étape (règle 9) : le contrôle « pnpm test » y est rouge, comme attendu, et le contrôle des types vert. La poussée de l'étape a interrompu son garde-fou, encore en cours. Le résultat sur la tête de la branche se lit dans la pull request #8.

### Après la fusion du lot D0 (09.12)

Sur `b8b7dff`, base de test, poste de la session.

| Vérification | Résultat |
|---|---|
| `pnpm test` | vert : 135 fichiers, 1 847 tests, 1 ignoré |
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm redirections --verifier`, `pnpm rubriques --verifier` | à jour : 205 redirections ; 7 rubriques, 197 pages listées |
| `python3 analyze-navigation.py` | code 0, aucun lien cassé |
| `pnpm test:standalone`, en entier | vert : 135 tests sur 135 — 126 du garde-fou, 9 de la garde de l'administration |

Ce que la garde de l'administration a compté :

- sans session : 131 pages `/admin`, toutes renvoyées à `/connexion?next=<adresse>`, aucune n'a reçu de donnée ;
- compte ordinaire : 131 pages `/admin`, toutes sur l'écran « Accès réservé » ;
- administrateur : la garde laisse passer les 131 ;
- aucune page « admin » du plan n'est encore à une adresse publique ;
- 265 pages publiques ouvertes sans session : aucun refus, en dehors de celui déjà connu (`/outils/historique-formules`, historique personnel) ;
- connexion par le formulaire, cinq valeurs de `next` : `/admin/services?vue=test` y ramène, les quatre valeurs hors du site ramènent à l'accueil ;
- par l'ancienne adresse `/login?next=…` : même formulaire, même `next`, même arrivée ;
- l'accueil et les sept pages de rubrique, sans session : aucun refus.

### Après l'étape 7 (09.12)

Sur `6b39322`, base de test, poste de la session.

| Vérification | Résultat |
|---|---|
| Chaque commit de test, avant son correctif | rouge, comme attendu : a, 4 tests (deux sur les liens, deux sur JSON-LD) ; b, 8 tests et 2 du garde-fou ; c, 3 tests et les 2 pages de `CRASH_PAGES` ; d, 6 tests et 6 du garde-fou ; e, 3 tests et 2 du garde-fou ; f, les 3 tests de la barre et 1 du garde-fou ; g, les 4 tests des titres courts et l'en-tête à 1024 px |
| `pnpm test` | vert : 140 fichiers, 1 872 tests, 1 ignoré |
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm redirections --verifier`, `pnpm rubriques --verifier`, `pnpm fil-ariane --verifier` | à jour : 205 redirections ; 7 rubriques, 197 pages listées ; 403 pages du fil d'Ariane |
| `python3 analyze-navigation.py` | code 0 |
| `pnpm test:standalone`, en entier | vert : 150 tests sur 150 — 141 du garde-fou, 9 de la garde de l'administration. Un premier passage a donné 145 sur 150 : cinq pages de carte, voir « Étape 7 », e |
| Balayage de tout le site, avant et après le point e | 396 pages, deux écrans, aucune erreur d'ouverture ; résultats dans « Étape 7 », e |

Ce que le garde-fou vérifie de plus qu'après l'étape 6 : `/comparaison-molecules-simple?ids=1,2` affiche sa sélection ; le bouton d'une recette Colombie mène à sa fiche ; `/fils-narratifs/slug-1` et `/admin/san-andres/echantillons/1/modifier` s'ouvrent sans erreur dans la console ; le fil d'Ariane de l'en-tête, lu sur cinq pages et une page de rubrique, et le nom de l'objet gardé sur une fiche ; la feuille tactile, à la souris et au doigt ; la barre du bas sur un téléphone (quatre onglets, l'onglet allumé, la recherche, le menu des sept rubriques) ; l'en-tête à 1024 et à 1280 px.

**Intégration continue.** Chaque commit de test est poussé seul : le contrôle « pnpm test » y est rouge, comme attendu, et redevient vert au commit suivant. Le test du point e (`37308aa`) est resté rouge pendant les points h, f et g, poussés avant son correctif : sur `b573086`, `26f6f50` et `f2fdf9c`, « pnpm test » échoue sur ses trois tests et sur eux seuls. Le résultat sur la tête de la branche se lit dans la pull request #9.

### Après les retouches de l'étape 7 (10.12)

Sur le code de `5076430`, base de test, poste de la session. Seuls un test du garde-fou et ce rapport ont changé depuis.

| Vérification | Résultat |
|---|---|
| Chaque commit de test, avant son correctif | rouge, comme attendu, sur le poste : retouche 1, les deux tests du garde-fou (18 et 17 onglets hors de leur liste), puis le test qui lit le client (deux hauteurs fixes) ; retouche 2, 12 tests et 2 du garde-fou ; retouche 3, le test du calcul (fichier absent) et 1 du garde-fou (« Menu » à 464 px de la gauche, la barre à 1 188 px du haut) ; retouche 4, 1 test du garde-fou, sur quinze pages, puis sur `/plantes/1` |
| `pnpm test` | vert : 143 fichiers, 1 896 tests, 1 ignoré |
| `pnpm check` | vert |
| `pnpm build:standalone` | vert |
| `pnpm test:standalone`, en entier | vert : 156 tests sur 156 — 147 du garde-fou, 9 de la garde de l'administration. Trois passages : 156 sur 156 sur `448b698` ; 155 sur 156 sur `5076430` ; 156 sur 156 après la correction du test, voir ci-dessous |
| Balayage de tout le site, après la retouche 1, après la retouche 4 et sur `448b698` | 396 pages, deux écrans, aucune erreur d'ouverture ; résultats dans « Étape 7 », e, et dans « Retouches de l'étape 7 » |

Non rejoués, parce que ni le tableur, ni le menu, ni une route n'ont changé : `pnpm redirections --verifier`, `pnpm rubriques --verifier`, `pnpm fil-ariane --verifier`, `python3 analyze-navigation.py`. L'intégration continue rejoue l'audit de navigation et les liens internes.

**Le passage à 155 sur 156.** Le test « gamme Colombie : le bouton d'une recette mène à sa fiche », écrit à l'étape 7, b, a lu le titre « COLOMBIE » au lieu de « Colombie I ». Ce n'est pas la page : c'est une course dans le test. Après le clic, l'adresse change tout de suite, mais le morceau de la fiche se charge encore ; pendant ce temps React garde l'ancienne page dans le document, cachée, et le test lisait son titre. Rejoué seul, il échouait une fois sur trois. Il attend maintenant que l'ancienne page soit retirée avant de lire le titre ; ce qu'il exige n'a pas changé. Rejoué seul dix fois : dix réussites. La course existait depuis l'étape 7 ; les retouches ne l'ont pas créée, elles ont pu la rendre plus fréquente (la page Colombie est plus longue à dessiner), je ne l'ai pas mesuré.

Ce que le garde-fou vérifie de plus qu'après l'étape 7, à 390 px : sur `/molecules/1` et `/plantes/1`, tous les onglets dans leur liste, aucun recouvert, le dernier cliquable ; sur l'accueil et `/rubriques/molecules`, 1,5 rem de marge de côté et 1,5 rem d'écart ; sur `/arbre-genealogique` élargie à 800 px, les quatre onglets de la barre du bas dans l'écran et « Menu » qui ouvre le menu ; sur dix-neuf pages, aucun bouton, lien ni onglet hors de l'écran par la droite.

**Intégration continue.** Les poussées se sont suivies de près, et une poussée annule les contrôles encore en cours de la précédente. « pnpm test » est rouge, comme attendu, sur les deux commits de test de la retouche 1 (`25a618d`, `6b0d5c7`). Sur les quatre autres commits de test (`4cd6f70`, `c3e9f81`, `bc64ee0`, `ad1b064`), les contrôles ont été annulés avant de finir : leur rouge n'est établi que sur le poste. Tout est vert sur `448b698` et sur `5076430` : 14 contrôles réussis, 2 ignorés (dont le déploiement sur Render, hors de `main`).

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Tout est vérifié sur la base de test. Les cinq pages en erreur de procédure s'y ouvrent ; je ne sais pas ce qu'elles font sur les données réelles. Requêtes en fin de rapport.
- **Les pages sans session, une à une.** *Réglé par le lot D0 (09.12) : sa garde ouvre chaque page sans session, une adresse de visiteur par page ; 265 pages publiques, aucun refus.* Avant lui : le garde-fou travaille connecté en administrateur, sauf pour les huit pages de l'étape 2. Le balayage sans session a été fait une fois, à la main, à trois pages de front : il a déclenché le limiteur de débit sur 117 pages. Les comptes d'en-têtes n'en dépendent pas ; les erreurs de procédure relevées sans session, si.
- **Les 205 redirections, au-delà de l'adresse d'arrivée.** Le garde-fou vérifie que chacune arrive à la bonne adresse, et le test du plan que cette adresse sert une page. Il ne rouvre pas la page d'arrivée pour chaque ligne ; les pages gardées sont ouvertes par le balayage de l'étape 1 bis.
- **Les droits, sur la vraie base et au-delà de l'ouverture.** Le relevé sans session de l'étape 4 dit ce qui répond à l'ouverture de chaque page d'administration, sur la base de test. Il ne dit rien des onglets, des boutons ni des écritures : je n'en ai appelé aucune.
- **Le formulaire d'échantillon en modification.** Il plante sur la base de test (panne déjà relevée) ; je n'ai pas pu voir son titre « Modifier … » à la nouvelle adresse. Le garde-fou vérifie qu'il s'y reconnaît en modification, pas qu'il s'affiche.
- **L'aspect.** J'ai regardé les captures des dix pages corrigées, pas jugé leur mise en page au-delà de l'en-tête et du pied de page.
- **L'étape 6 sur un vrai téléphone et dans un autre navigateur.** Tout est mesuré dans Chromium, à cinq largeurs. Je n'ai ouvert ni Safari ni Firefox, ni un écran tactile.
- **Le menu au clavier.** Le bouton d'un groupe ouvre son panneau au clic ; je n'ai pas vérifié le parcours à la tabulation ni un lecteur d'écran.
- **Le service worker après un vrai déploiement.** Sa stratégie est lue dans le source et gardée par un test ; je n'ai pas simulé un visiteur qui revient avec un ancien cache.
- **L'étape 5, commit par commit, dans l'intégration continue.** Poussée en une fois : seule la tête de la branche y est rejouée. Chaque rubrique est vérifiée sur le poste.
- **La barre mobile et les fils d'Ariane, à l'œil.** Le test vérifie les motifs de la barre mobile dans le source ; je n'ai pas ouvert les 69 pages en largeur de téléphone.
- **Les 19 liens vers une fiche recette.** Le test vérifie l'adresse écrite ; je n'ai pas cliqué chacun des dix-neuf dans un navigateur. La fiche `/recette/1` s'ouvre sans erreur dans le garde-fou.
- **L'étape 7 sur un vrai téléphone.** « Tactile » veut dire ici Chromium réglé en téléphone (390 × 844, `pointer: coarse`). Je n'ai ouvert ni un vrai téléphone, ni Safari, ni Firefox, ni une tablette, ni un portable à écran tactile — sur ce dernier, la feuille s'applique ou non selon le pointeur que le navigateur déclare.
- **Le point e, page par page, à l'œil.** J'ai regardé les quarante captures des dix pages et celles de dix autres pages que les mesures désignaient. Les 396 pages sont mesurées, pas regardées : une mesure ne voit pas une page devenue laide.
- **Les 306 liens repointés, un à un.** Le test vérifie qu'aucun ne vise plus une adresse redirigée, et le test du plan que chaque adresse d'arrivée sert une page. Je ne les ai pas cliqués.
- **Les deux pages protégées au point c, sur la vraie base.** Cowork n'y a trouvé aucune valeur fautive ; je n'ai vu que la base de test.
- **La barre du bas quand le doigt déplace la page.** Sur une page plus large que l'écran, l'ancrage est vérifié à l'ouverture et après un élargissement de la page. Le suivi du doigt (glissement de côté, zoom) n'a pas pu être rejoué : dans Chromium réglé en téléphone, le geste simulé ne déplace pas la page. Il n'est vérifié que par le calcul (`server/ancrage-ecran.test.ts`). Et tout repose sur ce que fait Chromium émulé : je n'ai pas vu un vrai téléphone, ni Safari, où un élément fixe ne s'ancre peut-être pas de la même façon.
- **Les retouches, à l'œil, au-delà des captures.** J'ai regardé les captures des dix pages et celles des retouches. Les 396 pages sont mesurées, pas regardées. `EntityQidPicker`, dont la liste d'onglets est retouchée, n'est ouvert ni par le balayage ni par le garde-fou.
- **Le dernier balayage du site** date d'avant le correctif de la fiche plante (`5076430`) : `/plantes/1` a été remesurée à part, les 395 autres pages non.
- **Le fil d'Ariane des 403 pages dans un navigateur.** Le test le calcule pour chaque page du plan ; le garde-fou le lit dans Chromium sur six pages.

## Ce qui reste ouvert

### Décisions prises le 06.12, et ce qui en a été fait

| Point | Décision | État |
|---|---|---|
| 1. Deux en-têtes, deux fils d'Ariane | Étape 1 bis | Faite. Voir « Étape 1 bis ». |
| 2. `/galerie-botaniques` | Rétablir la route si la page ne fait que lire | Faite : elle ne fait que lire. |
| 3. `analyze-navigation.py` | Lire le routeur comme le test du plan | Fait. |
| 4 et 5. Pannes relevées | Confiées à la session « suite du lot E0 » | Je n'y ai pas touché. La suite du lot E0 en a réparé six sur huit, et le point 5 (pull request #6, fusionnée). |
| 6. `/historique-formules` | La ligne reste à trancher | Rien de fait. |
| 7. `LeafEconomyForm` | À l'étape 4 | Fait à l'étape 4 : le formulaire lit ses deux nouvelles adresses. |
| 10. `CLAUDE.md` | En fin de lot, après la session « suite du lot E0 » | Fait le 07.12, après la fusion de la #6 et avant celle de la #5, pour que `main` décrive ce qu'il porte. À compléter après les étapes 5 et 6. |
| 11. Pull request | En brouillon | Ouverte : #5. |

### Pannes relevées (hors périmètre)

**4. Huit pages plantaient à l'ouverture, sur la base de test** (écran « An unexpected error occurred. »). La suite du lot E0 en a réparé six (pull request #6) ; le garde-fou les ouvre à chaque poussée.

| Adresses | Erreur | État au 07.12 |
|---|---|---|
| `/admin/inventaire` (était `/inventory-dashboard`) | `toFixed is not a function` (colonne `DECIMAL` reçue en texte) | Réparée |
| `/spectres-masse` (et `/ms-spectra`, `/mass-spectrometry`, qui y mènent) | `Cannot read properties of undefined (reading 'sort')` | Réparée |
| `/recette/:id` | `proportion.toFixed is not a function` | Réparée. La fiche s'affiche sans en-tête ni pied de page : à corriger au début de l'étape 5. |
| `/admin/galerie` (était `/galerie`) | `<Select.Item />` à valeur vide | Réparée |
| `/admin/liaison-cigarillos-molecules` | `g.map is not a function` | Réparée. Sans en-tête ni pied de page : à corriger au début de l'étape 5. |
| `/landraces/:slug`, quand la fiche existe | `percentage.toFixed is not a function` | Réparée |
| `/storyline/:slug` (aujourd'hui `/fils-narratifs/:slug`), quand le fil narratif existe | `JSON.parse` d'une colonne qui ne contient pas du JSON. La valeur de la base de test est synthétique : à confirmer sur la vraie base, mais la lecture n'est pas protégée. | Plantait encore le 07.12. *Protégée à l'étape 7, point c.* |
| `/admin/san-andres/echantillons/:id/modifier` (était `/san-andres/echantillon/:id/edit`) | `Cannot read properties of null (reading 'includes')` : `climaticAxis` et `usage` sont lues comme du JSON, et la base de test y porte du texte quelconque. À confirmer sur la vraie base (requête 4). | Plantait encore le 07.12. *Protégée à l'étape 7, point c.* |

Les deux dernières étaient de la même famille : une colonne de texte lue comme du JSON, sans protection. *Réglé à l'étape 7, point c* : les huit pages s'ouvrent, et le garde-fou les ouvre à chaque poussée. Sur la copie de la vraie base du 14.11, Cowork n'a trouvé aucune valeur fautive.

**5. `/molecule/:id`** : `bibliographySources.getPubChemLiterature` répondait par une erreur 500 quand PubChem ne répond pas. Réparé par la suite du lot E0 : erreur typée, et la page le dit.

**6. `/historique-formules`** : sans session, `formulas.getHistory` répond 401 et la page reste vide. La ligne est déjà à trancher.

**6 bis. `/compare` ne lit jamais sa sélection.** *Réglé à l'étape 7, point b* (la page est servie à `/comparaison-molecules-simple` depuis l'étape 5). La page cherchait `?ids=…` dans l'adresse que rend `useLocation()` de wouter, qui ne contient pas la chaîne de requête. `/compare?ids=1,2` affichait donc « Aucune molécule sélectionnée », comme `/compare`. La ligne reste à trancher (quel comparateur garder).

### Pour les étapes suivantes

**7. Dix composants lisent leur propre adresse** (`useRoute`), comme le faisait `LeafEconomyForm`, traité à l'étape 4. *Réglé à l'étape 5* pour les cinq dont la page a changé d'adresse : `AromaticRarityDetailPage`, `NicotianaSpeciesDetail`, `RecetteColombie`, `TobaccoLandraceDetail`, `VarietyGenealogyPage` ; un test veille. Les cinq autres n'ont pas bougé (`LeafEconomyDetail`, `MatierePremierePage`, `OdeurSitueeDetail`, `PrototypeDetail`, `TestExtractionDetail`).

**8. Liens internes vers une adresse redirigée.** *Réglé à l'étape 7, point a : il n'en reste aucun, et un test l'interdit.* État d'avant : **468 chaînes dans 139 fichiers, pour 81 adresses**, relevées dans tout `client/src` après l'étape 4 (474 chaînes dans 141 fichiers après l'étape 3), et toujours 468 après l'étape 5 : ce sont les lignes « rediriger » du plan, que l'étape 5 ne touche pas. Aucune ne vise l'ancienne adresse d'un outil passé sous `/admin`, ni, depuis l'étape 5, celle d'une page publique renommée. Ils fonctionnent, par la redirection. Avant l'étape 3, ils étaient 124 dans 41 fichiers : les 75 adresses qui affichaient une page sont devenues des redirections.

| Adresse redirigée | Fichiers |
|---|---|
| `/molecule/:id` | 39 |
| `/plants/:id` | 31 |
| `/plants` | 18 |
| `/leaf-economies` | 15 |
| `/resines-cbd` | 14 |
| `/gammes/petrichor` | 11 |
| `/gammes/volcanique`, `/terroirs`, `/ms-spectra` | 10 chacune |
| `/accords`, `/gcms-chromatograms` | 9 chacune |
| `/recherche-avancee`, `/compare-spectra` | 8 chacune |
| `/gammes/biolab` | 7 |
| 67 autres adresses | 1 à 6 chacune |

Le brief ne repointe les liens qu'à l'étape 5, pour les pages renommées ; c'est fait. Les deux adresses les plus citées, `/molecule/:id` et `/plants/:id`, ne sont pas des pages renommées : aucune étape ne les repointe, et l'étape 5 les a laissées. Chaque clic sur un tel lien passe donc par une redirection, sans rechargement. La question reste posée : veux-tu qu'un commit de plus repointe aussi ces 468 liens ? L'outil sait le faire si on lui ouvre les lignes « rediriger ».

Quinze entrées du menu d'avant l'étape 6 visaient une adresse redirigée, pour treize adresses : `/terroirs`, `/aromatic-rarities`, `/final-recipes`, `/analysis-hub` (deux fois), `/smiles`, `/genealogy`, `/leaf-economies`, `/gcms-chromatograms`, `/ms-spectra`, `/compound-search`, `/percepts`, `/stats-olfactives`, `/recherche-avancee` (deux fois). Elles fonctionnaient ; la réécriture du menu, à l'étape 6, les a toutes retirées. Le rapport de l'étape 3 en comptait cinq : c'était faux, il y en avait seize (ces quinze et `/admin/extraction-methods`, repointée à l'étape 4).

**8 bis. Relevé à l'étape 3, hors périmètre.** Trois des quatre points sont réglés à l'étape 7.

- `server/redirections.test.ts` existait avant le lot. Il ne lit pas le code : il compare des listes écrites dans le test à elles-mêmes. Il affirme encore que `/gammes` redirige vers `/gammes-hub`. Il passe, et ne protège rien. *Réglé à l'étape 7, point h : réécrit, il lit la vraie table.*
- `client/src/components/layout/TabsContainer.tsx` exporte deux aides de redirection (`createLegacyRedirect` et un crochet voisin) que rien n'appelle. **Toujours ouvert.**
- `server/wikidata.ts` écrivait l'identifiant JSON-LD d'une molécule à l'adresse `/molecule/<id>`, qui redirige vers `/molecules/<id>`. *Réglé à l'étape 7, point a.*
- Le fil d'Ariane de l'en-tête donne à `/statistiques` le parent « Dashboard » (`/dashboard`) : ce lien menait à `/admin`. *Réglé à l'étape 7, point d : la table est tirée du tableur.*
- Le service worker (garde-fou 9 du brief) : regardé à l'étape 6, voir « Étape 6 ».

**9. Le brief compte treize pages publiques à « écritures intégrées » ; le tableur en porte douze** : `/axes-recherche`, `/axes-recherche/:code`, `/landraces`, `/matieres-premieres/:id`, `/molecular-transformations`, `/molecules/:id`, `/plants-legacy`, `/recette/:id`, `/references-v3`, `/storyline/:slug`, `/tps-genes`, `/varietes/:id`. Aucune n'est modifiée.

**10. `CLAUDE.md` est à jour pour les étapes 0 à 7** : les commandes `pnpm rubriques` et `pnpm fil-ariane`, le menu et les pages de rubrique, les liens sans redirection, le fil d'Ariane, la barre du bas, l'en-tête, la feuille `mobile-touch.css`, le tableau des lots.

**11. Pull requests.** #5, « Lot E — Navigation » : étapes 0 à 4, passée de brouillon à prête le 09.12, contrôles verts sur `d59f730`, fusionnée dans `main` le 09.12 (`b21db32`). #8, « Lot E — étapes 5 et 6 » : ouverte en brouillon le 09.12 sur la branche `claude/lot-e-etapes-5-6-179682310322819`, empilée sur la #5 ; contrôles verts sur `8aee31b` (étape 5). `main` y est fusionné depuis la fusion de la #5 (`81e7581`, sans changement de contenu ni conflit) : la #8 ne montre plus que les étapes 5 et 6. `main` y est fusionné une seconde fois après le lot D0 (`6ee41d4`, deux conflits réglés en gardant les deux côtés), et la #8 passe de brouillon à prête le 09.12 (tête `18c8b40`, contrôles verts). #9, « Lot E — étape 7, finitions » : ouverte en brouillon le 09.12 sur la branche `claude/lot-e-etape-7-179682913521844`, empilée sur la #8. La #8 est fusionnée dans `main` le 10.12 (`319dfd8`) ; `main` est alors fusionné dans la branche de la #9 (`a97432b`, sans changement de contenu ni conflit) et la #9 est tournée vers `main` : elle ne montre que l'étape 7.

### Après l'étape 6

**12. La barre du bas, sur téléphone : quels onglets ?** *Réglé à l'étape 7, point f : Accueil · Découvrir · Rechercher · Menu (décision du 09.12).* Elle gardait Accueil, Atelier, Atlas, Biblio., Projet. Avec sept rubriques, il faut choisir : par exemple Accueil, trois rubriques et un onglet « Menu » qui ouvre le menu complet ; ou Accueil, Recherche et « Menu ». Je n'ai pas choisi à ta place.

**13. Les pages de rubrique n'ont pas de ligne dans le tableur.** *Décision du 09.12 : on garde l'exception.* Le plan compte 481 adresses ; `/rubriques/:nom` n'y est pas, et le test l'admet par une exception écrite. Si tu préfères qu'elles y soient, il faut dire à quelle rubrique et à quel sort elles appartiennent ; plusieurs comptes du test changent alors (481 lignes, 396 pages gardées).

**14. `client/src/mobile-touch.css`.** *Réglé à l'étape 7, point e, avec des effets visibles à relire.* Elle imposait ses marges et ses tailles à tous les boutons et à tous les liens du site, sur grand écran aussi, et annulait les classes qui cachent un bouton d'icône.

**15. Le fil d'Ariane ne suit pas les rubriques.** *Réglé à l'étape 7, point d.* `DynamicBreadcrumb.tsx` était une table écrite à la main, avec les parents de l'ancien menu et quelques libellés anglais. 

**16. L'accueil menait encore à d'anciennes adresses** (par exemple `/plants`, première des « cinq portes »). *Réglé à l'étape 7, point a.*

**17. Le menu commence à 1280 px.** *Réglé à l'étape 7, point g : dès 1024 px, sous des titres courts (décision du 09.12).* Si tu voulais le garder dès 1024 px, il faut des titres plus courts dans la barre (« Plantes », « Matières », « Traditions », « Projet »), le titre complet restant dans le panneau.

### Après l'étape 7

**18. Les onglets sur plusieurs rangées sont cachés** — *réglé le 10.12 (retouche 1) : `TabsList` porte `h-auto min-h-9`, plus aucun onglet ne sort de sa liste sur les 396 pages, aux deux écrans.* Constat d'origine : `TabsList` (`client/src/components/ui/tabs.tsx`) a une hauteur fixe de 36 px ; une liste en grille dont les onglets tiennent sur plusieurs rangées laisse les suivantes sortir, sous le contenu. Sur téléphone, `/molecules/1` ne montre qu'une rangée d'onglets sur neuf, `/plantes/1` une sur quatre ; 125 pages ont au moins un onglet qui sort de sa liste sur téléphone, avant comme après l'étape 7. Remède essayé, non poussé : `h-9` → `h-auto min-h-9`, une ligne, qui change l'aspect de toutes les pages à onglets. Captures dans « Étape 7 », e. **C'est la panne la plus gênante que j'aie vue sur téléphone ; elle demande une décision.**

**19. `client/src/index.css` porte environ 1 700 lignes hors de toute couche** — *les marges de côté et l'écart des grilles sur téléphone sont réglés le 10.12 (retouche 2), par un bloc hors couche de plus ; le reste attend, avec l'aspect (ta décision du 10.12).* Elles l'emportent sur les classes Tailwind comme le faisait `mobile-touch.css` : marges de `.container` et écarts de `.grid` par largeur d'écran, champs de saisie à 16 px et 44 px, `table { display: block }` sur écran tactile, et d'autres. L'étape 7 n'en a mis en couche que trois blocs, ceux des boutons. Deux suites possibles : les marges de côté sur téléphone (11 px depuis le point e, 22 avant) se règlent là ; et tant que ces règles sont hors couche, une classe Tailwind posée sur un conteneur, une grille ou un champ peut rester sans effet.

**20. Trois adresses sans route ni ligne du plan** *(attend : un relevé à part, plus tard — ta décision du 10.12)* : `/gammes/bio-lab`, `/formulation`, `/outils/calculateur`. L'ancien `server/redirections.test.ts` les citait comme servies ; elles affichent la page 404. Le test réécrit le constate. En cherchant les liens morts du point b, j'ai relevé une quarantaine d'autres adresses écrites dans le client qui ne mènent à aucune route (des liens bâtis à partir d'une donnée, pour la plupart) et des images absentes : je ne les ai ni vérifiées une à une ni corrigées. `server/liens-internes.test.ts` ne surveille que le menu, les visites guidées et deux pages.

**21. L'onglet « Découvrir » s'allume sur `/connexion`, `/404`, `/favoris`, `/mes-favoris` et `/mon-tableau-de-bord`** *(attend : à trancher dans le tableur, avec les lignes « à trancher » — ta décision du 10.12)* : le tableur range ces pages dans la rubrique « Découvrir ». Si ce n'est pas voulu, c'est le tableur qu'il faut changer, pas la barre.

**22. La barre du bas sort de l'écran sur une page plus large que lui** — *réglé le 10.12 (retouche 3) : la barre garde la largeur de l'écran et reste à son bas. Le constat ci-dessous ne disait que la largeur ; la barre passait aussi sous l'écran.* Sur téléphone, 64 pages défilent de côté (71 avant le point e) ; la barre s'y étire à la largeur de la page, et l'onglet « Menu », le dernier, peut se trouver hors de l'écran (`/arbre-genealogique`). Le défaut est celui de ces pages, pas de la barre ; il existait avec les cinq onglets. Les trois pages qui défilent de côté depuis le point e et les quinze qui défilent davantage sont listées dans « Étape 7 », e.

**23. Relevés en passant, non corrigés** *(`og:url` attend le choix du nom de domaine ; `/recherche-croisee` attend l'aspect ; la pastille de carte au doigt, plus tard — tes décisions du 10.12)*. `client/index.html` écrit `og:url` à `https://perfumum.manus.space/`. Le fil d'Ariane a toujours trois niveaux : une fiche a pour parent sa rubrique, pas sa liste (règle du brief). `/recherche-croisee` : six boutons de filtre à 37,5 px sur téléphone (`min-h-10`). `/carte-terroirs-recherche`, au doigt : un toucher sur la première pastille n'ouvre pas sa fenêtre (vu une fois, dans Chromium réglé en téléphone, avant comme après le point e ; non cherché plus loin). Sur écran tactile, la boîte de 44 px d'un marqueur de carte est posée à côté de sa pastille, pas centrée dessus.

**24. Une liste d'onglets qui ne peut pas rétrécir fait défiler 24 pages de côté sur téléphone** (relevé le 10.12, non corrigé). `TabsList` est par défaut `inline-flex w-fit`, et `index.css` lui interdit le retour à la ligne sous 768 px (`[data-slot="tabs-list"] { flex-wrap: nowrap; overflow-x: auto }`, hors couche) : la règle veut une bande qui défile dans sa boîte, mais une boîte `w-fit` ne descend pas sous la largeur de son contenu, et c'est la page qui s'élargit. De 2 px (`/graphe-plante-molecule`) à 1 175 px (`/visualisations`) ; parmi elles `/plantes`, `/gammes`, `/outils`, `/terroirs/1`, et `/admin/variety-images`, la seule des dix-huit pages de la retouche 4 qui reste telle quelle. Une piste, **non essayée** : borner la liste à la largeur de son parent (`max-w-full`), pour que la bande défile dans sa boîte comme la règle le prévoit. Elle change toutes les listes d'onglets sur téléphone : c'est une décision à part, comme l'était le point 18.

**25. Dix autres pages ont une rangée de boutons qui ne revient pas à la ligne** (relevé le 10.12, non corrigé : elles ne sont pas dans les dix-huit, et défilaient déjà de côté avant l'étape 7). La liste est dans « Retouches de l'étape 7 ». Même remède, `flex-wrap`. Quinze autres pages défilent de côté pour une autre raison, non cherchée.

**26. Relevés pendant les retouches, non corrigés.** La règle `.grid { gap: 1.5rem }` d'`index.css` vaut pour toute grille sous 640 px, l'en-tête d'une carte et une liste d'onglets compris : c'est l'état d'avant l'étape 7, demandé tel quel, et il se réglera avec le point 19. Sur téléphone, la liste d'onglets de `/molecules/1` fait 582 px de haut (neuf rangées de 44 px, séparées de 22 px) : tout se voit, mais il faut faire défiler un écran presque entier avant le contenu. Des onglets en grille serrée ont un libellé plus large que leur case (`/plantes/1` : cinq colonnes de 50 px). Sur une page plus large que l'écran, l'en-tête du site, lui, n'est pas ancré comme la barre du bas ; je ne l'ai pas regardé.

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

**4. Le formulaire d'échantillon de San Andrés, en modification** (`/admin/san-andres/echantillons/:id/modifier`). Il plantait sur la base de test parce que deux colonnes de texte, lues comme du JSON, n'en contiennent pas. Combien d'échantillons réels sont dans ce cas ? *Depuis l'étape 7, point c, le formulaire ne plante plus : une valeur illisible est lue comme une liste vide. Relevé de Cowork sur la copie du 14.11 : six listes et cinq NULL pour chaque colonne, aucune valeur fautive.* La requête reste utile après un import : attendu, 0 sur les deux lignes ; sinon, ces échantillons s'affichent sans leurs axes ou leurs usages.

```sql
SELECT COUNT(*) AS echantillons,
       SUM(climatic_axis IS NOT NULL AND climatic_axis <> '' AND NOT JSON_VALID(climatic_axis)) AS axes_illisibles,
       SUM(`usage` IS NOT NULL AND `usage` <> '' AND NOT JSON_VALID(`usage`)) AS usages_illisibles
FROM leaf_economies;
```

**4 bis. Les fils narratifs croisés** (`/fils-narratifs/:slug`), protégés au même point c. Relevé de Cowork sur la copie du 14.11 : sept NULL et une liste JSON. Après un import, attendu : 0.

```sql
SELECT COUNT(*) AS fils,
       SUM(cross_storyline_ids IS NOT NULL AND cross_storyline_ids <> '' AND NOT JSON_VALID(cross_storyline_ids)) AS croisements_illisibles
FROM storylines;
```

**5. Pour le lot D : ce que les pages de sourcing montrent sans session.** Sur le site branché à la copie, sans se connecter, ouvrir `/admin/sourcing` et `/admin/sourcing/tabac`. Sur la base de test, les fournisseurs s'affichent. Combien de lignes, et avec quels contacts, sont ainsi lisibles ?

```sql
SELECT COUNT(*) AS fournisseurs FROM extended_suppliers;
```

## Annexe — pour le lot D : les pages sous `/admin`, ouvertes sans session

Relevé du 06.12.2026, après l'étape 4, sur le site construit en mode autonome et la base de test. Chaque page de la rubrique « admin » du plan (131) est ouverte dans Chromium sans session ; les fiches le sont avec l'objet 1. Sont notés : l'écran affiché, et la réponse de chaque procédure appelée à l'ouverture. Une procédure « répond » quand le serveur rend un résultat ; `auth.*` n'est pas compté. L'étape 4 n'a changé aucun de ces droits : avant elle, les mêmes pages répondaient de la même façon, à leur ancienne adresse.

**a. 93 pages affichent leurs données sans session**

| Adresse | Page | Procédures qui répondent sans session |
|---|---|---|
| `/admin/sourcing` | Sourcing | `extendedSuppliers.getAll` |
| `/admin/sourcing/amerique-du-nord` | Sourcing Amérique du Nord | `extendedSuppliers.getByCountry` |
| `/admin/sourcing/cannabis` | Sourcing cannabis | `extendedSuppliers.getCannabisSuppliers` |
| `/admin/sourcing/colombie` | Sourcing Colombie | `extendedSuppliers.getByCountry` |
| `/admin/sourcing/france` | Sourcing France | `extendedSuppliers.getByCountry` |
| `/admin/sourcing/inde` | Sourcing Inde | `extendedSuppliers.getByCountry` |
| `/admin/sourcing/madagascar` | Sourcing Madagascar | `extendedSuppliers.getByCountry` |
| `/admin/sourcing/tabac` | Sourcing tabac | `extendedSuppliers.getTabacSuppliers` |
| `/admin` | Tableau de bord | `admin.getStats` |
| `/admin/accords` | Gestion des accords | `accords.list`, `families.list` |
| `/admin/ai-batch-enrich` | Enrichissement IA par lot | `plants.getBatchEnrichStats`, `rawMaterials.getBatchEnrichStats`, `system.services` |
| `/admin/ai-batch-enrich-molecules` | Enrichissement IA des molécules | `molecules.getBatchEnrichStats`, `system.services` |
| `/admin/api-coverage` | Couverture des API | `apiCoverage.getGlobalCoverage` |
| `/admin/audits/molecules-recettes` | Audit molécules–recettes | `molecules.getAllRecetteRelationsWithNames`, `molecules.getRecetteAuditStats`, `molecules.getRecetteSuggestions` |
| `/admin/audits/plantes-molecules` | Audit plantes–molécules | `linkingCoverage.getPlantMoleculeAuditStats` |
| `/admin/audits/plantes-terroirs` | Audit plantes–terroirs | `plantTerroirs.getAllWithNames`, `plantTerroirs.getAuditStats`, `plantTerroirs.getSuggestions` |
| `/admin/bibliographic-enrichment` | Enrichissement bibliographique | `bibliography.getLinkStats`, `bibliography.getStats`, `bibliography.list`, `system.services` |
| `/admin/bibliographie` | Gestion de la bibliographie | `bibliography.getLinkedAxes`, `bibliography.getStats`, `bibliography.list`, `researchAxes.list` |
| `/admin/bundle-visualizer` | Visualisation du bundle | `admin.getBundleStats` |
| `/admin/chebi-batch` | Enrichissement ChEBI | `molecules.getEnrichmentStats` |
| `/admin/chemical-family-linking` | Liaison molécules–familles chimiques | `chemicalFamilies.listWithCount`, `molecules.listPage` |
| `/admin/cinema-smellscapes` | Smellscapes cinématographiques | `cinemaSmellscapes.stats` |
| `/admin/coconut-batch` | Enrichissement COCONUT par lot | `coconut.getEnrichmentStats` |
| `/admin/coconut-enrichment` | Enrichissement COCONUT | `coconutEnrichment.getStats` |
| `/admin/data-quality` | Qualité des données | `dataCleanup.analyzeDuplicates`, `dataCleanup.analyzeLinkCoverage`, `dataCleanup.getMoleculesWithoutPlants`, `dataCleanup.getMoleculesWithoutRecettes`, `dataCleanup.getPlantsWithoutMolecules`, `dataCleanup.previewEnrichFormulas`, `dataQuality.getMetrics` |
| `/admin/duplicates` | Gestion des doublons | `duplicates.analyzeMolecules`, `duplicates.analyzePlants` |
| `/admin/enrichissements/ifra` | Statuts IFRA et enrichissement | `ifra.getEnrichmentStats`, `ifra.getMoleculesByStatus`, `ifra.getStats` |
| `/admin/enrichissements/pubchem-fiches` | Enrichissement PubChem par fiche | `pubchem.getAllMoleculesToEnrich`, `pubchem.getEnrichmentStats`, `pubchem.getMoleculesToEnrich` |
| `/admin/enrichissements/pyrfume` | Intégration Pyrfume | `pyrfume.getDatasets`, `pyrfume.getKnownDatasets`, `pyrfume.getStats`, `pyrfume.getUnmappedMolecules` |
| `/admin/europeana` | Explorateur Europeana | `europeana.stats` |
| `/admin/europeana-qid-batch` | Enrichissement QID des plantes | `europeana.enrichPlantQidBatch` |
| `/admin/familles` | Gestion des familles | `families.list` |
| `/admin/galerie` | Galerie d'images de travail (plante ensuite sur la base de test) | `gallery.getStats`, `gallery.list`, `plants.list` |
| `/admin/gbif-batch` | Enrichissement GBIF par lot | `gbif.getStats` |
| `/admin/gbif-enrichment` | Enrichissement GBIF | `gbifEnrichment.getStats` |
| `/admin/goodscents-import` | Import GoodScents | `goodscents.getCoverageStats`, `goodscents.getTopDescriptors` |
| `/admin/historique` | Historique des modifications | `history.getRecent` |
| `/admin/import-export-plants` | Import et export des plantes | `plantVarieties.getAll`, `plants.list` |
| `/admin/imports/molecules-recettes` | Import CSV molécules–recettes | `molecules.listPage`, `recettes.list` |
| `/admin/imports/plantes-terroirs` | Import CSV plantes–terroirs | `plantTerroirs.getAllWithNames`, `plants.list`, `terroirs.getAll` |
| `/admin/inventaire` | Inventaire du stock (plante ensuite sur la base de test) | `rawMaterials.getAll`, `rawMaterials.getAllInventory`, `rawMaterials.getInventoryStats` |
| `/admin/iucn-enrichment` | Enrichissement UICN | `iucnEnrichment.getStats` |
| `/admin/knapsack-batch` | KNApSAcK : liaisons plante–molécule | `knapsack.getStats` |
| `/admin/knowledge-graph` | Graphe de connaissances | `sparql.internalQuery` |
| `/admin/liaison-cigarillos-molecules` | Liaison cigarillos–molécules (plante ensuite sur la base de test) | `cigarilloMoleculeLinks.list`, `cigarilloMoleculeLinks.stats`, `molecules.listPage`, `recipes.getAll` |
| `/admin/liaison-recettes-molecules` | Liaison recettes–molécules | `molecules.listPage`, `recettes.list` |
| `/admin/liaisons` | Liaisons | `linkingCoverage.getStats` |
| `/admin/liaisons/h2-plantes-menacees` | Liaisons H2, plantes menacées | `leafEconomies.list`, `referenceEntityLinks.getStats`, `v3References.getAll` |
| `/admin/liaisons/h3-traditions` | Liaisons H3, traditions olfactives | `civilisations.list`, `v3References.list` |
| `/admin/liaisons/molecules-recettes` | Liaison molécules–recettes | `molecules.listPage`, `recettes.getAllWithMolecules`, `recettes.list` |
| `/admin/liaisons/molecules-recettes-en-masse` | Liaisons molécules–recettes en masse | `molecules.getAllRecetteRelationsWithNames`, `molecules.listPage`, `recettes.list` |
| `/admin/liaisons/objectif-couverture` | Objectif de couverture des liaisons | `linkingCoverage.getPlantMoleculeAuditStats`, `linkingCoverage.getStats`, `molecules.listPage`, `plants.list` |
| `/admin/liaisons/plantes-molecules` | Liaisons plantes–molécules | `contributor.getAllPlantMoleculeLinks`, `contributor.getEnrichmentStats`, `contributor.getOrphanMolecules`, `contributor.getOrphanPlants`, `contributor.getPlantMoleculeStats` |
| `/admin/liaisons/plantes-terroirs` | Liaison plantes–terroirs | `plantTerroirs.getAll`, `plantTerroirs.getNetworkStats`, `plants.list`, `terroirs.getAll` |
| `/admin/liaisons/plantes-terroirs-en-masse` | Liaisons plantes–terroirs en masse | `plantTerroirs.getAllWithNames`, `plants.list`, `terroirs.getAll` |
| `/admin/liaisons/references-entites` | Liaisons références–entités | `molecules.listPage`, `plants.list`, `referenceEntityLinks.getAll`, `v3References.getAll` |
| `/admin/lotus-batch` | LOTUS : liaisons plante–molécule par lot | `gbif.getPlantsToEnrich`, `lotus.getStats` |
| `/admin/lotus-enrichment` | Enrichissement LOTUS | `lotusEnrichment.getStats` |
| `/admin/matieres` | Gestion des matières premières | `laboratoire.list` |
| `/admin/matieres/nouvelle` | Nouvelle matière première | `extractionMethods.getAll`, `plants.list`, `terroirs.getAll` |
| `/admin/molecule-manager` | Doublons et relations des molécules | `moleculeManager.getDuplicateGroups`, `moleculeManager.getStats` |
| `/admin/molecule-origins` | Origines géographiques des molécules | `geographicOrigins.list`, `geographicOrigins.listWithMoleculeCount`, `molecules.listPage` |
| `/admin/molecule-qid-enrichment` | Enrichissement QID des molécules | `moleculesQid.getMoleculesWithoutQid`, `moleculesQid.getQidCoverageStats` |
| `/admin/molecules` | Gestion des molécules | `molecules.listPage` |
| `/admin/nose` | NOSE, ontologie olfactive | `olfactiveEmissions.getStats`, `olfactiveExperiences.getStats`, `olfactiveExperiences.list` |
| `/admin/phylo-enrichment` | Enrichissement phylogénétique | `gbif.getStats`, `ncbiTaxonomy.getStatus`, `phyloBatch.getGenera`, `powoKew.getStatus` |
| `/admin/plant-molecules` | Gestion plantes–molécules | `contributor.getPlantMoleculeStats` |
| `/admin/plantes/:id/modifier` | Modifier une plante | `plants.getById` |
| `/admin/plants-manage` | Gestion des plantes | `plantsAdmin.getCoverageStats`, `plantsAdmin.listPaginated` |
| `/admin/pubchem-batch` | Enrichissement PubChem par lot | `molecules.getEnrichmentStats` |
| `/admin/pubchem-iupac-batch` | Noms IUPAC via PubChem | `pubchemIupac.getIupacStats` |
| `/admin/qid-cas-validator` | Validation des QID par le CAS | `moleculesQid.getQidCoverageStats` |
| `/admin/recettes` | Gestion des recettes | `recettes.list` |
| `/admin/reclassify-molecules` | Reclassification des matières premières | `dataCleanup.getMisclassifiedMolecules` |
| `/admin/references` | Gestion des références | `molecules.listPage` |
| `/admin/san-andres/echantillons/:id/modifier` | Modifier un échantillon (plante ensuite sur la base de test) | `leafEconomies.getById` |
| `/admin/services` | État des services | `system.services` |
| `/admin/smiles-batch` | Enrichissement SMILES | `smilesEnrichment.getSmilesStats` |
| `/admin/sparql-explorer` | Explorateur SPARQL | `sparql.noseStats` |
| `/admin/statistiques` | Tableau de bord analytique | `molecules.listPage`, `recettes.list` |
| `/admin/statistiques/avancees` | Tableau de bord analytique avancé | `analytics.getActivityTimeline`, `analytics.getDashboardStats`, `analytics.getMostViewedMolecules`, `analytics.getMostViewedRecipes`, `analytics.getPopularSearches`, `analytics.getStatistics`, `molecules.listPage`, `recettes.list` |
| `/admin/storylines` | Gestion des fils narratifs | `storylines.getStats`, `storylines.list` |
| `/admin/synergies` | Gestion des synergies | `synergies.getAllMoleculeSynergies`, `synergies.list` |
| `/admin/tableau-recherche` | Tableau de bord de recherche | `favorites.list`, `molecules.listPage`, `prototypes.list`, `recettes.list`, `synergies.list` |
| `/admin/taxonomy-enrichment` | Enrichissement taxonomique | `taxonomyEnrichment.getPlantsWithoutFamily`, `taxonomyEnrichment.getTaxonomyCoverageStats` |
| `/admin/terroirs-geocode` | Géocodage des terroirs | `geographicOrigins.list`, `system.services` |
| `/admin/thermal-matrix` | Matrice thermique ABSORBE | `rawMaterials.getThermalMatrix` |
| `/admin/tropicos-enrichment` | Enrichissement Tropicos | `tropicosEnrichment.getStats` |
| `/admin/v3-migration` | Migration bibliographique v3 | `crossref.getCitationStats`, `sparql.getCacheStats`, `v3Migration.getMigrationStats`, `v3Migration.previewMigration` |
| `/admin/varietes/nouvelle` | Nouvelle variété | `plantVarieties.getPlants` |
| `/admin/variety-images` | Images des variétés | `system.services`, `varietyImages.getAll`, `varietyImages.getStats`, `varietyImages.getTerroirsWithImages` |
| `/admin/wikidata-batch` | Enrichissement Wikidata | `wikidata.getStats`, `wikidata.listEnrichedMolecules` |
| `/admin/wikimedia-batch` | Images botaniques Wikimedia | `wikimediaImages.getStats` |

**b. 20 pages affichent un écran de connexion ou de refus ; pour 16 d'entre elles, des lectures répondent quand même**

| Adresse | Page | Écran affiché | Procédures qui répondent sans session |
|---|---|---|---|
| `/admin/ai-classification` | Classification IA en masse | « Sign in to continue » | `ai.getUnclassifiedStats`, `system.services` |
| `/admin/ai-classification-batch` | Classification IA par lot de 50 | « Sign in to continue » | `ai.getUnclassifiedMoleculesWithPlants`, `ai.getUnclassifiedStats`, `system.services` |
| `/admin/classification-review` | File de révision IA | « Sign in to continue » | `classificationReviews.getPending`, `classificationReviews.getStats` |
| `/admin/completude` | Complétude | « Accès restreint » | — |
| `/admin/contributions` | Contributions reçues | « Accès réservé » | `plantContributions.getStats` |
| `/admin/contributions/ajouter-simple` | Contribution simplifiée | « Connexion requise » | `molecules.listPage`, `plants.list` |
| `/admin/enrichissements` | Enrichissements | « Connectez-vous » | `molecules.getEnrichmentStats`, `molecules.getUnenriched`, `molecules.getUnenrichedForChEBI` |
| `/admin/galerie/import` | Import d'images par lot | « Connexion requise » | `batchImport.getCsvTemplate` |
| `/admin/gcms-import` | Import GC-MS | « Accès réservé » | — |
| `/admin/gestion` | Gestion du projet | « Accès restreint » | `molecules.listPage`, `plants.list`, `recettes.list` |
| `/admin/herbier-des-disparus/:id/image` | Image d'une variété disparue | « Connexion requise » | `ghostVarieties.getById` |
| `/admin/herbier-des-disparus/nouvelle` | Nouvelle variété disparue | « Connexion requise » | `ghostVarietyExtended.getMoleculesForLinking`, `ghostVarietyExtended.getPlantsForLinking` |
| `/admin/import-export` | Import et export des données | « Connexion requise » | `importExport.getStats` |
| `/admin/imports/csv-validation` | Import CSV avec validation | « Connexion requise » | — |
| `/admin/niche-plant-linking` | Liaisons des plantes de niche | « Sign in to continue » | `contributor.getOrphanPlants`, `contributor.getPlantMoleculeStats`, `molecules.listPage` |
| `/admin/notifications` | Notifications | « Sign in to continue » | `notifications.list` |
| `/admin/orphan-molecules` | Molécules orphelines | « Sign in to continue » | `orphanMolecules.getStats`, `orphanMolecules.list` |
| `/admin/progress-report` | Rapport de progression | « Sign in to continue » | `progressReports.getLatest`, `progressReports.getReport`, `progressReports.listSnapshots` |
| `/admin/sourcing/fournisseurs` | Annuaire des fournisseurs | « Accès réservé » | — |
| `/admin/validation` | Validation des contributions | « Accès refusé » | `validation.getStats` |

**c. 14 pages s'affichent sans rien demander au serveur à l'ouverture** (formulaires et pages d'import : leurs appels partent à l'envoi)

`/admin/contributions/ajouter`, `/admin/import-csv`, `/admin/import-csv-preview`, `/admin/imports`, `/admin/imports/liaisons-references`, `/admin/liaisons/references-suggestions`, `/admin/lotus-batch-genus`, `/admin/lotus-plant-linker`, `/admin/molecule-kg-enrichment`, `/admin/molecules/new`, `/admin/plantes/nouvelle`, `/admin/san-andres/echantillons/nouveau`, `/admin/sourcing/reseau`, `/admin/wikidata-sync`.

**d. 4 pages dont le serveur refuse toutes les lectures sans session**

| Adresse | Page | Procédures refusées |
|---|---|---|
| `/admin/data-quality-remediation` | Remédiation des données | `dataQualityRemediation.getDashboard`, `dataQualityRemediation.getLiveOrphanAudit`, `dataQualityRemediation.listCases`, `dataQualityRemediation.previewBibliographyNormalization`, `dataQualityRemediation.previewIntermediateConfidenceCas`, `dataQualityRemediation.previewSourcedOlfactoryProfiles`, `dataQualityRemediation.previewSourcedPlantMoleculeRelations` |
| `/admin/variety-genealogy-import` | Import de généalogies de variétés | `varietyGenealogyImport.getTemplate` |
| `/admin/zenodo-term-comparator` | Comparateur de termes Zenodo | `zenodoTermComparator.getOverview`, `zenodoTermComparator.listComparisons` |
| `/admin/zenodo-term-review` | Revue des termes Zenodo | `zenodoOlfactoryPilot.exportFinalizations`, `zenodoOlfactoryPilot.getFinalizationPreview`, `zenodoOlfactoryPilot.getOverview`, `zenodoOlfactoryPilot.listProposals` |
