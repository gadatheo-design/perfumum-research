# PERFUMUM — Brief du lot E (Navigation)

2026-12-06 · @Ted

## Objet du lot

Le lot E met la navigation du site en accord avec le plan du site du 6 décembre 2026, sans supprimer aucune page ni aucune fonction. Le plan est le fichier `plan-du-site.tsv` joint à ce brief : une ligne par adresse, 481 lignes.

À la fin du lot :

1. chaque adresse du tableur répond comme sa ligne le dit : gardée à son adresse canonique, redirigée vers sa cible, ou retirée ;
2. le menu public compte 66 entrées en sept rubriques, et aucun outil de travail n'y figure ;
3. sept pages de rubrique présentent les pages qui ne sont pas au menu ;
4. les 51 outils de travail aujourd'hui servis dans l'espace public ont une adresse sous `/admin` ;
5. un test rejoue le tableur contre le code et passe.

Ce brief s'adresse à une session Claude Code qui travaille dans le dépôt `gadatheo-design/perfumum-research`. Il complète `CLAUDE.md` et ne le remplace pas : en cas de désaccord entre les deux, `CLAUDE.md` l'emporte et le rapport le dit.

## Point de départ

### À lire d'abord

- `CLAUDE.md`, en entier.
- `docs/RAPPORT-LOT-B.md`, section « Ce qui reste ouvert ».
- `plan-du-site.tsv`, joint. Le copier tel quel dans `docs/plan-du-site.tsv` au premier commit. Il devient la source unique de la navigation ; toute modification du fichier se dit dans le rapport, ligne par ligne.

### Base de travail

Partir du sommet de `main` : la pull request #2 y a été fusionnée le 4 décembre (commit `40d35a4`). Si `CLAUDE.md` dit autre chose au moment de commencer, le suivre. Branche dédiée, pull request en brouillon « Lot E — Navigation ».

Une autre session répare treize pages qui plantaient le 16 novembre. Ne pas toucher à leur contenu ; ce lot ne change que leur adresse. Se recaler sur cette session avant l'étape 5 si elle n'est pas encore fusionnée.

| Défaut au 16.11 | Adresses |
| --- | --- |
| Plantage de l'interface | `/graphe-relations`, `/heatmap-correlations`, `/landraces`, `/protocoles`, `/recipe-network`, `/reseau-axes`, `/reseau-plantes-terroirs`, `/terpene-profiles` |
| Erreur de procédure | `/admin/data-quality`, `/conservation`, `/graphe-familles-chimiques`, `/reseau`, `/smiles` |

### Lire le tableur

| Colonne | Sens |
| --- | --- |
| `route` | L'adresse actuelle. |
| `rubrique` | L'une des sept rubriques publiques, ou « admin ». |
| `adresse_canonique` | L'adresse future d'une page gardée. Si elle diffère de `route`, l'ancienne adresse redirige vers elle. |
| `sort` | menu, rubrique (présentée sur la page de sa rubrique), hors-menu, rediriger, retirer. |
| `cible` | Pour « rediriger » et « retirer » : l'adresse canonique d'une page gardée. Jamais une adresse elle-même redirigée. |
| `titre` | Le libellé à afficher dans le menu et sur la page de rubrique. |
| `niveau` | découverte, approfondissement, données, sources ; « outil » pour l'administration. |
| `a_trancher` | « oui » : décision en attente (37 lignes). Appliquer la ligne telle qu'elle est écrite et ne rien décider de plus. |
| `remarque` | Constat ou précision. [H] marque une supposition à vérifier avant d'agir. |

Pour une ligne « rediriger » ou « retirer », `adresse_canonique` répète `cible`, et la rubrique, le titre et le niveau sont ceux de la page cible. Quand une redirection vise un onglet, la remarque le nomme (« onglet Accords »).

### Quatre décisions prises le 6 décembre

1. Les dix pages de données fournisseurs passent sous `/admin/sourcing`.
2. Les pages qui exigent une connexion à cause du gabarit `DashboardLayout` deviennent publiques.
3. Absorbe X reste sur le site, hors du menu.
4. Les 80 adresses d'administration déjà en place gardent leur nom. Les harmoniser relève du lot D.

### État du code au 6 décembre

Relevé par lecture du commit `40d35a4`. À revérifier avant d'agir.

- Cinq entrées du menu mènent à une adresse sans route : `/traditions-olfactives`, `/timeline-civilisations`, `/comparaison-genres`, `/classification-phylogenetique`, `/tabacs-niche`. L'audit `analyze-navigation.py` ne les voit pas : il ne lit pas `client/src/config/navigationConfig.ts`.
- `/accords` et `/formules-reference` redirigent vers `/recettes-hub`, qui n'a pas de route.
- Neuf adresses sont déclarées deux fois dans `App.tsx` ; la première déclaration gagne. Sept composants ne sont donc atteints par aucune adresse : `ChemotypesExplorer`, `FormulesReference`, `GenerateurFormules`, `Inventaire`, `MatieresPremieres`, `RawMaterials`, `Statistics`.
- `PlantsHub` ne lit que `?tab` : `/terroirs` et `/varietes` ouvrent l'onglet Plantes.
- Huit pages publiques rendent `DashboardLayout`, qui affiche « Sign in to continue » sans session : `/historic-cigarettes`, `/molecular-transformations`, `/perique-compounds`, `/tabacs-naturels`, `/tps-genes`, `/parcours-olfactif`, `/parcours/:code`, `/tabacs-originaux`. Leurs procédures de lecture sont publiques.
- Le menu vit dans `navigationConfig.ts`, lu par `Header.tsx`, `MegaMenuOptimized.tsx`, `MobileMenu.tsx` et `MobileBottomNav.tsx`.
- D'autres fichiers portent des adresses en dur : `Footer.tsx`, `DynamicBreadcrumb.tsx`, `SearchSidebar.tsx`, `SeeAlso.tsx`, `guidedTours.ts`, et environ 700 liens `href="/…"` dans les pages.
- Deux tests citent des adresses : `server/navigationConfig.test.ts` (les quatre groupes actuels et une dizaine d'adresses) et `MAP_PAGES` dans `server/standalone-garde-fou.test.ts` (treize pages de carte, dont cinq changent d'adresse).

## Périmètre

### Ce que le lot fait

- Les adresses : routes, redirections, renommages, selon le tableur.
- Le menu public et le menu d'administration.
- Les sept pages de rubrique.
- L'ouverture des huit pages à gabarit de connexion.
- La mise à jour des liens internes qui visent une adresse renommée.

### Ce que le lot ne fait pas

| Hors périmètre | Pourquoi | Où cela ira |
| --- | --- | --- |
| Protéger l'accès à `/admin` et aux procédures | Déplacer une page sous `/admin` change son adresse, pas ses droits. Ajouter des gardes ici risquerait de fermer l'accès dans l'un des deux modes, Manus ou autonome. | Lot D |
| Renommer les 80 adresses d'administration en place | Décision du 6 décembre. | Lot D |
| Trancher les 37 lignes `a_trancher = oui` | Ce sont des décisions de Théo. | Rapport |
| Modifier le contenu d'une page | Le lot porte sur la navigation. | — |
| Filtres côté serveur des écrans lourds, ordre alphabétique naturel | Le rapport du lot B les renvoie au « lot E », mais ce sont des travaux d'API et de base. | Un brief à part, à décider |
| Modifier des données ou appliquer une migration | Aucune donnée n'est nécessaire. | — |
| Les deux entrées non conventionnelles (état des fonds, planche d'herbier) | Ce sont des essais, pas des fonctions. | — |

Un point du lot B entre dans ce lot parce qu'il touche l'en-tête : la page Molécules affiche deux fois l'en-tête et le fil d'Ariane.

## Les étapes

Sept étapes, dans cet ordre. Chacune laisse le site en état de marche et peut être livrée seule. Le test d'une étape est poussé avant son correctif (règle 9).

| Étape | Livrable | Lignes du tableur |
| --- | --- | --- |
| 0 | Le plan dans le dépôt, son test, l'audit étendu au menu | 481 |
| 1 | Les réparations qui ne demandent aucune décision | une quinzaine |
| 2 | Les huit pages à gabarit de connexion ouvertes | 8 |
| 3 | Les adresses en double redirigées | 89 |
| 4 | Les outils de travail sous `/admin` | 51 |
| 5 | Les adresses publiques renommées, rubrique par rubrique | 69 |
| 6 | Le menu et les sept pages de rubrique | 66 au menu, 127 en rubrique |

Après chaque étape : `pnpm test`, `pnpm check`, `pnpm build:standalone`, `python3 analyze-navigation.py`. Aux étapes 2, 4, 5 et 6, aussi `pnpm test:standalone`, qui demande une base de test et Chromium. Si une vérification ne peut pas tourner, le rapport le dit.

### Étape 0 — Le plan et son test

- Copier `plan-du-site.tsv` dans `docs/`.
- Écrire `server/plan-du-site.test.ts`, sans base. Première partie, les règles du tableur : 481 lignes, neuf colonnes, sept rubriques publiques, dix entrées de menu au plus par rubrique, adresses canoniques uniques parmi les lignes gardées, chaque cible égale à l'adresse canonique d'une ligne gardée et jamais à une adresse redirigée, « admin » si et seulement si l'adresse commence par `/admin`.
- Seconde partie, la conformité du code : pour chaque ligne, le test lit `App.tsx` et la table de redirections, et dit si l'adresse se comporte comme le plan le demande.
- Les lignes non conformes sont comparées à une liste versionnée, `docs/plan-du-site-ecarts.txt`. Le test échoue si une ligne en écart n'y figure pas, ou si une ligne conforme y figure encore. La liste ne fait que diminuer ; elle est vide à la fin du lot.
- Étendre `analyze-navigation.py` à `navigationConfig.ts`. L'audit doit alors échouer sur les cinq liens morts du menu.

### Étape 1 — Réparer sans rien décider

| Défaut | Correction |
| --- | --- |
| Menu : `/tabacs-niche` | Pointer vers `/programmes-recherche/tabacs-niche`. |
| Menu : `/traditions-olfactives` | Pointer vers `/civilisations` jusqu'au renommage de l'étape 5. |
| Menu : `/timeline-civilisations`, `/comparaison-genres`, `/classification-phylogenetique` | Aucune page correspondante n'est identifiée. Retirer l'entrée et le dire dans le rapport. |
| `/accords`, `/formules-reference` | Rediriger vers `/recettes?tab=accords` et `/recettes?tab=formules`. |
| `/terroirs`, `/varietes` | Rediriger vers `/plantes?tab=terroirs` et `/plantes?tab=varietes`. `/terroirs` figure dans `MAP_PAGES`. |
| Neuf adresses déclarées deux fois | Retirer du routeur la seconde déclaration, sans effet. Garder les fichiers des composants. Décrire dans le rapport ce que montre chacun des sept composants inatteints. |
| Page Molécules | Un seul en-tête, un seul fil d'Ariane. |
| `MoleculesHub` | Au changement d'onglet, la page écrit `/molecules?tab=…` alors qu'elle est servie à `/molecules-hub`. À vérifier dans un navigateur, puis corriger. |
| [H] Quatre pages sans en-tête du site : `/resines-encens`, `/plantes/par-molecule`, `/europeana-map`, `/ghost-variety/:id` | Vérifier dans un navigateur. Si c'est confirmé, leur donner l'en-tête et le pied de page publics. |

Vérification : l'audit de navigation ne trouve plus aucun lien cassé, menu compris.

### Étape 2 — Ouvrir les huit pages

- Vérifier d'abord `/parcours-olfactif` sans session : l'essai du 16 novembre le note « charge sans erreur » alors que le code rend `DashboardLayout`.
- Remplacer `DashboardLayout` par l'en-tête et le pied de page publics sur les huit pages listées plus haut.
- Trois écritures restent sur ces pages : `research.createMolecularTransformation`, `research.autoLinkTpsGenesToMolecules`, `research.deleteTpsGeneMoleculeLink`. Le serveur les protège déjà. N'afficher leurs boutons qu'à une session qui peut s'en servir ; ne rien changer côté serveur.
- Test, dans le garde-fou autonome : chacune des huit pages, ouverte sans session, affiche son titre et pas « Sign in to continue ».

### Étape 3 — Rediriger les adresses en double

- Concerne les 88 lignes « rediriger » et la ligne « retirer ».
- Une seule table de redirections, produite à partir du tableur par un script versionné, et un seul composant de redirection. Il conserve les paramètres de l'adresse, la chaîne de requête et l'ancre, et remplace l'entrée d'historique.
- À cette étape, la cible est l'adresse actuelle de la page gardée. Elle deviendra l'adresse canonique à l'étape 5, sans passer par deux redirections.
- Treize redirections visent un onglet (`?tab=`) : accords, formules, bio-lab, glaciaire, mossi, petrichor, volcanique, calculateurs (trois adresses), formulation, terroirs, varietes.
- `/gammes` et `/outils` : y servir `GammesHub` et `OutilsHub`. `/gammes-hub` et `/outils-hub` redirigent vers elles. Ces deux pages écrivent leur propre adresse au changement d'onglet : la mettre à jour.
- `/dashboard` : rediriger vers `/admin`, garder le fichier `DashboardMinimal`, repointer les huit liens internes. La ligne est à trancher.
- Test : la redirection d'une adresse à paramètre garde le paramètre, la requête et l'ancre.

### Étape 4 — Les outils de travail sous `/admin`

- Concerne les 51 lignes gardées dont la rubrique est « admin » et dont la route ne commence pas par `/admin`. La nouvelle adresse est `adresse_canonique` ; l'ancienne entre dans la table de redirections.
- Retirer ces pages et les pages `/admin/…` du menu public.
- Sur la page `/admin`, placer en tête les dix entrées du menu d'administration (lignes « admin » de sort « menu »). Ne pas construire de nouvelle coquille d'administration : c'est le lot D.
- Mettre à jour les liens des pages pivots : `ImportsHub`, `Admin`, `LinkingDashboard`, `SourcingHub`.
- Ne changer aucun droit d'accès. Le rapport liste, pour le lot D, les pages sous `/admin` lisibles sans session et les procédures publiques qu'elles appellent, `extendedSuppliers.getAll` en tête.
- `MAP_PAGES` : `/sourcing-hub` devient `/admin/sourcing`.

### Étape 5 — Renommer les adresses publiques

Concerne les 69 lignes publiques gardées dont `adresse_canonique` diffère de `route`. Un commit par rubrique, dans cet ordre.

| Rubrique | Adresses renommées |
| --- | --- |
| Découvrir | 5 |
| Traditions et patrimoine | 5 |
| Molécules | 8 |
| Relations | 10 |
| Projet et sources | 11 |
| Matières et formules | 13 |
| Plantes et terroirs | 17 |

Pour chaque rubrique :

1. servir la page à son adresse canonique et verser l'ancienne adresse dans la table de redirections ;
2. repointer vers l'adresse canonique les redirections de l'étape 3 qui visaient cette page ;
3. mettre à jour les liens internes : pages, pied de page, fil d'Ariane, « Voir aussi », recherche latérale, visites guidées ;
4. mettre à jour `MAP_PAGES` et les tests qui citent l'adresse.

Trois points d'attention.

- Le nom d'un paramètre dans le tableur est indicatif (`/nicotiana/especes/:id`). Garder dans le code le nom que lit le composant.
- Plusieurs renommages placent une fiche sous une liste : `/civilisation/:id` devient `/traditions-olfactives/:id`, `/recettes/:slug` devient `/recettes-cigarillos/:slug`. Déclarer les routes fixes avant les routes à paramètre.
- `/recettes/:slug` sert aujourd'hui les fiches de cigarillos, pas les recettes. Après le renommage, cette adresse redirige ; elle ne doit pas être réutilisée.

### Étape 6 — Le menu et les pages de rubrique

**Le menu.** Réécrire `navigationConfig.ts` : sept groupes, un par rubrique, dans l'ordre du tableau ci-dessous. Le libellé d'une entrée est la colonne `titre`. Dans un groupe, les sections suivent le niveau de lecture : Découvrir, Approfondir, Données, Sources. Garder les trois exports actuels, que lisent l'en-tête et les menus mobiles.

| Rubrique | Entrées, dans l'ordre (adresses canoniques) |
| --- | --- |
| Découvrir | `/fils-narratifs`, `/explorer-par-odeur`, `/galerie-olfactive`, `/atlas`, `/parcours-olfactif`, `/parfums`, `/glossaire` |
| Plantes et terroirs | `/plantes`, `/carte-plantes-gps`, `/tabacotheque`, `/landraces-cannabis`, `/phylogenetique`, `/arbre-genealogique`, `/chronologie-botanique`, `/herbier-des-disparus`, `/conservation`, `/plantes/par-molecule` |
| Molécules | `/molecules`, `/familles`, `/familles-chimiques`, `/muscs`, `/chemotypes`, `/synergies`, `/voies-biosynthetiques`, `/recherche-percepts`, `/structures`, `/hub-analyse` |
| Matières et formules | `/matieres-premieres`, `/matieres-premieres-rares`, `/resines-encens`, `/extraction-procedes`, `/recettes`, `/gammes`, `/prototypes`, `/recettes-finales`, `/outils`, `/ifra` |
| Traditions et patrimoine | `/traditions-olfactives`, `/odeurs-situees`, `/archives-olfactives`, `/osmotheque`, `/molecules-disparues`, `/cigarettes-historiques`, `/archives-terrain`, `/carte-europeana`, `/patrimoine-et-conservation` |
| Relations | `/recherche`, `/visualisations`, `/comparateur`, `/graphe-plante-molecule`, `/graphe-terroir-plante-molecule`, `/graphe-molecules-recettes`, `/reseau-liaisons`, `/flux-recettes`, `/correlations`, `/statistiques` |
| Projet et sources | `/a-propos`, `/manifeste`, `/contribuer`, `/methodologie/absorbe`, `/methodes-analytiques`, `/axes-recherche`, `/programmes-recherche`, `/protocoles`, `/affirmations-et-preuves`, `/bibliographie` |

Réécrire `server/navigationConfig.test.ts` contre le tableur : chaque adresse du menu est l'adresse canonique d'une ligne publique de sort « menu », et inversement.

**Les pages de rubrique.** Un seul composant, servi à `/rubriques/:nom`, alimenté par le tableur. Il liste les lignes de sort « menu » et « rubrique » de la rubrique, groupées par niveau, avec leur titre. Aucun compteur écrit en dur. Le titre de chaque groupe du menu mène à sa page de rubrique.

| Adresse | Phrase d'introduction |
| --- | --- |
| `/rubriques/decouvrir` | Entrer dans PERFUMUM par un récit, une sensation, une image, un lieu ou un parfum connu. |
| `/rubriques/plantes-et-terroirs` | Les plantes aromatiques, leurs variétés, leurs terroirs et leur conservation. |
| `/rubriques/molecules` | Les molécules odorantes : catalogue, familles, synergies, biosynthèse et analyses. |
| `/rubriques/matieres-et-formules` | Ce qu'on tire des plantes et ce qu'on en compose : matières premières, extraction, recettes, accords et gammes. |
| `/rubriques/traditions-et-patrimoine` | Les usages, les archives et ce qui a disparu ou menace de disparaître. |
| `/rubriques/relations` | Chercher, comparer, relier et mesurer à travers les plantes, les molécules, les matières et les recettes. |
| `/rubriques/projet-et-sources` | Le projet, sa méthode, la recherche en cours et les sources. |

**L'accueil.** Ajouter un bloc de sept liens vers les pages de rubrique. Ne pas refondre la page.

## Garde-fous

1. **Rien ne disparaît.** Aucun fichier de page n'est supprimé dans ce lot, même pour un composant inatteint ou une page vide. Une page qui change d'adresse garde tout ce qu'elle fait.
2. **Aucune redirection en chaîne.** Une redirection mène en un seul saut à une page servie. Le test de l'étape 0 le contrôle.
3. **Une redirection ne remplace pas une page.** Seules deviennent des redirections les adresses dont le composant est déjà servi à l'adresse cible. Deux exceptions, voulues : `/gammes-hub` et `/outils-hub`, dont la page passe à l'adresse courte. Le cas de /dashboard, page vide, est à trancher.
4. **Aucun droit d'accès ne change**, sauf l'ouverture des huit pages de l'étape 2.
5. **Les treize pages en réparation** ne sont modifiées que pour leur adresse.
6. **Les lignes à trancher** s'appliquent telles qu'elles sont écrites. Les pages concernées restent servies ; aucune n'entre au menu.
7. **Une supposition [H] se vérifie avant d'agir.** Si elle est fausse, ne pas corriger le tableur en silence : le dire dans le rapport.
8. **Pas de production, aucune donnée, aucune migration.** Le mode Manus continue de marcher.
9. **Le service worker** (`client/public/sw.js`) met au moins la page d'accueil en cache. Vérifier qu'il ne sert pas une ancienne version du menu après déploiement ; changer le nom du cache si besoin.
10. **Hors périmètre croisé en route** : le relever dans le rapport, sans corriger.

## Rapport et questions ouvertes

### Ce que `docs/RAPPORT-LOT-E.md` doit contenir

En plus de ce que demande la règle 10 de `CLAUDE.md` :

- l'état des 481 lignes : conformes, en écart, et pourquoi ;
- chaque modification apportée à `docs/plan-du-site.tsv`, ligne par ligne ;
- le sort de chaque supposition [H] vérifiée : confirmée ou infirmée ;
- ce que montre chacun des sept composants inatteints ;
- les liens internes qui visent encore une adresse redirigée, avec leur nombre ;
- pour le lot D : les pages sous `/admin` lisibles sans session et les procédures publiques qu'elles appellent ;
- les treize pages publiques de contenu qui portent des écritures (remarque « écritures intégrées » du tableur), sans les modifier.

### Questions laissées à Théo

Le lot ne les tranche pas. Le rapport peut apporter des faits qui aident à décider.

| Question | Lignes |
| --- | --- |
| Des comptes de visiteurs sont-ils prévus ? | `/favoris`, `/mes-favoris`, `/mon-dashboard` |
| Retirer les quatre anciennes versions ? | `/plants-legacy`, `/varietes-legacy`, `/terroirs-legacy`, `/accords-legacy` |
| Quels comparateurs de molécules garder en vue ? | `/comparaison`, `/comparateur-avance`, `/compare`, `/compare-molecules-advanced` |
| Quelle carte de terroirs, quelle vue plante–molécule, quelle recherche générale ? | `/carte-interactive-terroirs`, `/carte-terroirs-plantes`, `/reseau-plantes-molecules`, `/recherche-globale` |
| Laquelle des deux bases de références fait foi ? | `/bibliographie-hub`, `/references-v3` |
| Lequel des trois calendriers du projet ? | `/timeline`, `/timeline/interactive` |
| Quelle présentation de la méthode ABSORBE ? | `/methode`, `/absorbe-scale` |
| Rétablir le générateur de formules ? | `/outils/generateur-formules`, `/historique-formules`, `/outil-formulation` |
| Des contributeurs extérieurs sont-ils prévus ? | `/contributor`, `/contributor/simple` |
| Garder les deux anciennes pages à onglets ? | `/laboratoire`, `/molecules-hub` |
| Neuf cas isolés | `/dashboard`, `/recherche-radicale`, `/enhanced-radar`, `/accords-dedies`, `/prototypes/:code`, `/raw-materials/:id`, `/conformite-ifra`, `/admin/coconut-batch`, `/molecule-recette-linking` |

Trois questions dépassent le tableur.

- Les filtres côté serveur et l'ordre alphabétique naturel, renvoyés au « lot E » par le rapport du lot B : faut-il un brief à part ?
- Les redirections sont faites dans le navigateur. Faut-il aussi des redirections 301 côté serveur pour les moteurs de recherche ?
- Le bloc « D'où viennent les données » de la page Projet et sources demande un contenu à écrire : il n'est pas dans ce lot.
