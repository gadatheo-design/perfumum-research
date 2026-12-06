# Rapport du lot E — Navigation

État au 06.12.2026, après les étapes 0 et 1. Les étapes 2 à 6 attendent ton accord. Branche `claude/friendly-maxwell-m9lf29`, partie du sommet de `main` (`0e0acc5`, qui porte la fusion du lot E0 et les trois fichiers du brief). Aucune donnée modifiée, aucune migration, aucune connexion à la production ni à un service Manus.

Brief : `docs/BRIEF-LOT-E-2026-12-06.md` et son complément. Plan suivi : `docs/plan-du-site.tsv`, tel qu'il est versé dans le dépôt.

## L'essentiel

- **Le plan est rejoué contre le code à chaque poussée.** `server/plan-du-site.test.ts` vérifie les règles du tableur, puis compare chacune des 481 lignes au routeur. 277 lignes sont conformes ; les 204 autres sont dans `docs/plan-du-site-ecarts.txt`, chacune avec son constat. La liste ne peut que diminuer.
- **L'audit de navigation lit le menu.** Sur le menu d'avant le lot E0, il échoue sur les cinq liens morts ; sur le menu d'aujourd'hui, il n'en trouve aucun.
- **Les cinq pages « en erreur de procédure » du 16.11 s'ouvrent sans erreur** sur la base de test. Le garde-fou les ouvre désormais à chaque poussée.
- **L'étape 1 est faite** : entrée « Traditions olfactives » rétablie, `/terroirs` et `/varietes` redirigées vers leur onglet, huit secondes déclarations retirées du routeur, une route masquée rendue, MoleculesHub corrigée, dix pages ramenées à un en-tête et un pied de page.
- **Le tableur n'a pas été modifié.**
- **Trois choses à savoir avant de continuer.**
  1. Le défaut « deux en-têtes » ne touche pas que la page Molécules : 135 adresses publiques l'ont encore, dont 30 des 66 entrées du futur menu. Je n'ai corrigé que les pages que le brief et le rapport du lot E0 nomment. Voir « Ce qui reste ouvert », point 1.
  2. La ligne `/galerie-botaniques` du tableur demande de garder une page qui n'a plus de route depuis longtemps. Point 2.
  3. Cinq pages plantent sur la base de test, hors du périmètre du lot. Point 4.

## L'état des 481 lignes

| | Lignes |
|---|---|
| Conformes | 277 |
| En écart | 204 |

Les lignes conformes sont 273 pages gardées à leur adresse, `/accords` et `/formules-reference` (redirigées par le lot E0) et, depuis l'étape 1, `/terroirs` et `/varietes`. Au début de l'étape 0, la liste comptait 206 lignes.

| Constat | Lignes | Étape qui le lève |
|---|---|---|
| Page renommée : l'adresse canonique n'est pas encore servie, l'ancienne affiche encore sa page | 120 | 4 (51 outils sous `/admin`) et 5 (69 pages publiques) |
| Adresse à rediriger qui affiche encore sa page | 63 | 3 |
| Adresse à rediriger dont la cible n'existe pas encore (page à renommer) | 10 | 3, puis 4 ou 5 |
| `/gammes`, `/outils` : gardées, mais redirigent vers `/gammes-hub` et `/outils-hub` ; et les huit adresses qui dépendent d'elles (`/gammes-hub`, `/outils-hub`, cinq gammes, `/outils-formulation`) | 10 | 3 |
| `/galerie-botaniques` : aucune route | 1 | Décision (point 2) |

Le détail, ligne par ligne, est dans `docs/plan-du-site-ecarts.txt`.

**Garde-fou 3 du brief, contrôlé d'avance.** Pour chaque ligne « rediriger », j'ai comparé le composant servi aujourd'hui à l'adresse et celui servi à l'adresse actuelle de la cible. Ils sont identiques partout, sauf les exceptions prévues : `/dashboard`, `/gammes-hub`, `/outils-hub`. Aucune redirection de l'étape 3 ne remplacera donc une page par une autre.

## Modifications de `docs/plan-du-site.tsv`

Aucune.

## Suppositions [H] vérifiées

| Supposition | Verdict | Comment |
|---|---|---|
| `/resines-encens`, `/plantes/par-molecule`, `/europeana-map`, `/ghost-variety/:id` s'affichent sans l'en-tête du site | Confirmée, pour les quatre | Chromium : aucun en-tête, aucun pied de page. Corrigé. |
| Les cinq pages en « erreur de procédure » le 16.11 n'ont pas été revérifiées (complément) | Elles s'ouvrent | `/admin/data-quality`, `/conservation`, `/graphe-familles-chimiques`, `/reseau`, `/smiles` : onglets ouverts, aucune procédure en échec, console vide. Sur la base de test, connecté en administrateur. Ce n'est pas la vraie base : voir « Ce qui n'a pas pu être vérifié ». |
| MoleculesHub écrit `/molecules?tab=…` alors qu'elle est servie à `/molecules-hub` (brief, « à vérifier dans un navigateur ») | Confirmée | Un clic sur le deuxième onglet mène à `/molecules?tab=familles`, qui affiche la page Molécules : on quitte la page à onglets. Corrigé. |
| `/terroirs` et `/varietes` ouvrent l'onglet Plantes | Confirmée | Corrigé. |
| `/parcours-olfactif` « charge sans erreur » sans session (étape 2, vu en passant) | Infirmée | Sans session, la page affiche « Sign in to continue », comme les sept autres pages de l'étape 2. Avec session, elle s'affiche sans en-tête. Rien n'est corrigé ici : c'est l'étape 2. |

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

## Ce qui n'a pas pu être vérifié

- **La vraie base.** Tout est vérifié sur la base de test. Les cinq pages en erreur de procédure s'y ouvrent ; je ne sais pas ce qu'elles font sur les données réelles. Requêtes en fin de rapport.
- **Les pages sans session, une à une.** Le garde-fou travaille connecté en administrateur. Le balayage sans session a été fait une fois, à la main, à trois pages de front : il a déclenché le limiteur de débit sur 117 pages. Les comptes d'en-têtes n'en dépendent pas ; les erreurs de procédure relevées sans session, si.
- **L'aspect.** J'ai regardé les captures des dix pages corrigées, pas jugé leur mise en page au-delà de l'en-tête et du pied de page.

## Ce qui reste ouvert

### Demande une décision de ta part

**1. Deux en-têtes : 135 adresses publiques.** Le balayage compte, avant les correctifs, 148 adresses qui affichent deux fois l'en-tête et le pied de page. Six sont corrigées. Restent 135 adresses publiques (109 pages gardées, dont 30 des 66 entrées du futur menu : `/plantes`, `/familles`, `/synergies`, `/chemotypes`, `/glossaire`, `/a-propos`, `/bibliographie`, `/axes-recherche`, `/comparateur`, `/recherche`, `/visualisations`…) et 17 outils de travail. La cause est partout la même : la page porte son en-tête, et la route l'habille encore. La correction est celle faite ici pour six pages : une ligne par route dans `App.tsx`, sans toucher au contenu. Sept pages demandent un regard de plus : elles affichent trois pieds de page, ou deux en-têtes pour un seul pied (`/prototypes`, `/laboratoire`, `/civilisations`, `/installations`, `/favoris`, `/compare`, `/prototypes/:code`), et deux autres un en-tête pour deux ou trois pieds (`/bio-mineralis`, `/recherche/fondements-theoriques`). Je propose de le faire en une étape « 1 bis », avec un test du garde-fou qui ouvre chaque page gardée. Je ne l'ai pas fait sans ton accord : le brief ne nommait que la page Molécules.

Dans le même ordre d'idées, la plupart des pages affichent deux fils d'Ariane : celui de l'en-tête et le leur. Je n'ai retiré le second que sur la page Molécules, comme demandé. Lequel garder ailleurs ?

**2. `/galerie-botaniques`.** Le tableur garde cette page à son adresse, présentée sur la page de sa rubrique. Dans `App.tsx`, sa route est en commentaire (« intégré dans /plants?tab=gallery »), et l'adresse mène à la page introuvable. Or `/plants` affiche aujourd'hui l'Atlas des plantes, qui n'a pas d'onglet galerie : la galerie n'est plus atteinte que par `/plants-legacy`. Le fichier `GalerieBotaniques.tsx` existe. La recherche globale et le fil d'Ariane proposent encore cette adresse. Deux lectures possibles : rétablir la route (la ligne s'applique telle qu'elle est écrite), ou changer la ligne. Je n'ai fait ni l'un ni l'autre.

**3. L'audit `analyze-navigation.py` compte les routes en commentaire.** Il lit `App.tsx` par expressions régulières : `/galerie-botaniques` lui paraît déclarée. S'il lisait le routeur comme le test du plan, il échouerait aujourd'hui sur cette adresse (lien de la recherche globale). Je ne l'ai pas durci avant ta décision sur le point 2.

### Pannes relevées, non corrigées (hors périmètre)

**4. Cinq pages plantent à l'ouverture, sur la base de test** (écran « An unexpected error occurred. »), rouvertes une à une pour écarter le limiteur de débit :

| Adresses | Erreur |
|---|---|
| `/inventory-dashboard`, `/tableau-inventaire`, `/stock-dashboard` | `toFixed is not a function` (colonne `DECIMAL` reçue en texte) |
| `/ms-spectra`, `/spectres-masse`, `/mass-spectrometry` | `Cannot read properties of undefined (reading 'sort')` |
| `/recette/:id` | `proportion.toFixed is not a function` (même famille) |
| `/galerie`, `/gallery` | `<Select.Item />` à valeur vide (un des 17 que la session « suite du lot E0 » traite) |
| `/admin/liaison-cigarillos-molecules` | `g.map is not a function` |

`/inventory-dashboard` est au menu actuel. Le plan garde ces cinq pages : deux dans l'espace public (`/spectres-masse`, `/recette/:id`), trois sous `/admin`.

**5. `/molecule/:id`** : `bibliographySources.getPubChemLiterature` répond par une erreur 500 (« fetch failed ») quand PubChem ne répond pas. La page s'affiche ; la règle de `CLAUDE.md` voudrait une erreur typée.

**6. `/historique-formules`** : sans session, `formulas.getHistory` répond 401 et la page reste vide. La ligne est déjà à trancher.

### Pour les étapes suivantes

**7. `LeafEconomyForm` reconnaît le mode « nouveau » à l'adresse `/san-andres/echantillon/new`, écrite en dur** (`useRoute`). À l'étape 4, quand la page passera à `/admin/san-andres/echantillons/nouveau`, cette ligne du composant devra suivre.

**8. Liens internes vers une adresse redirigée : 124 chaînes dans 41 fichiers**, relevées dans tout `client/src`. Ils fonctionnent, par la redirection.

| Adresse redirigée | Fichiers |
|---|---|
| `/gammes` | 16 |
| `/gammes/petrichor` | 11 |
| `/accords`, `/gammes/volcanique`, `/terroirs` | 10 chacune |
| `/gammes/biolab` | 7 |
| `/varietes` | 6 |
| `/gammes/glaciaire`, `/gammes/mossi` | 4 chacune |
| `/formules-reference` | 2 |
| `/outils`, `/outils-formulation` | 1 chacune |

Ce nombre montera à l'étape 3, puis redescendra à l'étape 5, quand les liens seront repointés.

**9. Le brief compte treize pages publiques à « écritures intégrées » ; le tableur en porte douze** : `/axes-recherche`, `/axes-recherche/:code`, `/landraces`, `/matieres-premieres/:id`, `/molecular-transformations`, `/molecules/:id`, `/plants-legacy`, `/recette/:id`, `/references-v3`, `/storyline/:slug`, `/tps-genes`, `/varietes/:id`. Aucune n'est modifiée.

**10. `CLAUDE.md` n'est pas touché.** La session « suite du lot E0 » le modifie (règle 2, périmée). J'y ajouterai en fin de lot la ligne du lot E et les notes sur le test du plan, pour ne pas créer de conflit maintenant.

**11. La pull request en brouillon « Lot E — Navigation » n'est pas ouverte.** Dis-moi si tu la veux dès maintenant.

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
