# Rapport du lot P — des pages rapides

Branche `claude/ecstatic-thompson-un2jx4`, partie de `main` (`319dfd8`, après la fusion des pull requests #7 et #8). Pull request en brouillon : #10, « Lot P — des pages rapides ». Rapport écrit le 10.12.2026.

## L'essentiel

- **Aucune procédure publique ne renvoie plus de 2 Mo** sur la base de test à l'échelle : 11 avant, 0 après. 724 lectures publiques sont appelées, sans argument, avec la plus grande limite acceptée, puis avec toutes leurs options : 823 réponses pesées. 21 appels ne rendent rien à peser (15 dépendent d'une source externe, coupée dans la session ; 5 répondent « ligne introuvable » ; 1 n'a pas d'argument valide). La plus lourde pèse 1,7 Mo (`advancedSearch.crossSearch`).
- **La recherche de l'en-tête** fait un appel, `search.rapide` : 20 résultats par type et le total. Elle ne télécharge plus aucune liste.
- **Premier affichage** des pages de liste, sur la même base :

| Page | Avant | Après |
|---|---|---|
| Molécules (`/molecules`) | 13,7 Mo | 438 Ko |
| Plantes (`/plantes`) | 6,4 Mo | 14 Ko |
| Recettes (`/recettes`) | 183 Ko | 18 Ko |
| Conservation (`/conservation`) | 6,5 Mo | 57 Ko |
| Parcours olfactif (`/parcours-olfactif`) | 37,6 Mo | 324 Ko |

- **Ordre alphabétique naturel** : TiDB 8.5.0 accepte la collation `utf8mb4_unicode_ci`, avec un défaut qu'il faut contourner (voir plus bas). Les listes publiques ne rangent plus les majuscules avant les minuscules ni « α-… » après « z ».
- **Ce qui n'est pas atteint** : 52 pages publiques chargent encore plus de 500 Ko au premier affichage (59 avant). La cible du brief ne portait que sur Molécules, Plantes, Recettes et Conservation ; les autres sont listées plus bas, avec leur raison.
- **Une régression faite puis réparée pendant le lot** : en réservant `plants.list` à l'administration, j'ai fermé huit pages publiques qui l'appelaient encore. L'intégration continue l'a vu au commit suivant ; c'est réparé dans `6099815`, avec un test qui empêche d'y revenir.
- **Ces chiffres sont ceux d'une base synthétique.** Le nombre de lignes est celui de la vraie base ; le contenu ne l'est pas. Les mesures sont à rejouer par Cowork sur une copie de la vraie base (dernière partie).

## La base de mesure

La base de test avait trois lignes par table : elle ne dit rien du poids d'une réponse. Le chargeur (`deploy/test-db/load.mjs`) sait maintenant semer une base « à l'échelle » avec `TEST_DB_ECHELLE=reelle` : 7 473 molécules, 3 782 plantes, 492 recettes, 40 000 liaisons plante–molécule et 300 lignes dans chaque autre table, toutes synthétiques (profil `deploy/test-db/echelle-reelle.json`). Sans la variable, rien ne change.

Deux limites à garder en tête :

- Le nombre de liaisons (40 000) et celui des autres tables (300) sont des estimations : le brief ne donne que les molécules, les plantes et les recettes.
- Les textes synthétiques sont courts. Sur la vraie base, `molecules.list` pesait 19,6 Mo ; la même table synthétique en pèse 13,7 environ. Les poids réels seront donc plus hauts que ceux de ce rapport : de 40 % environ pour une ligne de molécule, à peu près égaux pour une ligne de plante (6,2 Mo réels, 6,4 Mo ici).

Deux outils versionnés, qui n'écrivent rien dans la base :

- `pnpm mesure:reponses` appelle chaque lecture publique sans session et écrit `docs/perf/reponses-publiques.tsv` : une ligne par appel, avec le poids, le nombre de lignes et les pages qui appellent la procédure.
- `pnpm mesure:pages` ouvre chaque page publique dans Chromium, sur le site construit en mode autonome, et écrit `docs/perf/pages-publiques.tsv` : nombre de réponses de l'API, poids décompressé, poids transféré, réponse la plus lourde.

L'état d'avant le lot est gardé dans `docs/perf/avant-reponses-publiques.tsv` et `docs/perf/avant-pages-publiques.tsv`.

## Avant / après, procédure par procédure

### Les onze procédures nommées par la sonde du 24.11

Le brief parle de 18 procédures de plus de 2 Mo et en nomme onze. Je n'ai pas la liste des sept autres : le tableau suivant porte sur les onze, et le suivant sur toutes celles qui dépassaient 2 Mo sur la base à l'échelle.

| Procédure (sonde du 24.11) | Poids réel | État sur `main` avant le lot | Après le lot |
|---|---|---|---|
| `importExport.exportMoleculesJSON` | 30,5 Mo | Réservée à l'administration (lot D0). Page : `/admin/import-export`. | Inchangée, comme demandé. |
| `molecules.list`, `molecules.getAll` | 19,6 Mo | Retirées au lot B, remplacées par `molecules.listPage` (pages de 1 000 lignes au plus). | `molecules.listPage` : 500 lignes au plus par page, 922 Ko au plus sur la base à l'échelle. |
| `parcoursOlfactif.getMoleculesWithFilters` | 19,6 Mo | Paginée au lot B (1 000 lignes au plus, 1,8 Mo). Plus aucune page ne l'appelle. | 500 lignes au plus, 922 Ko. |
| `plantMoleculeLinks.getAll` | 16,6 Mo | Retirée au lot B, remplacée par `plantMoleculeLinks.listPage`. | Inchangée : 426 Ko par page de 1 000 liaisons. |
| `contributor.getAllPlantMoleculeLinks` | 16,6 Mo | Réservée à l'administration. Page : `/admin/liaisons/plantes-molecules`. | Inchangée, comme demandé. |
| `parcoursOlfactif.getEnrichedPlantMoleculeLinks` | 16,6 Mo | Paginée au lot B. Plus aucune page ne l'appelle. | Inchangée : 426 Ko au plus. |
| `export.molecules` | 13,7 Mo | Réservée à l'administration. Aucune page ne l'appelle. | Inchangée, comme demandé. |
| `moleculeScientificData.getWithCas` | 12,0 Mo | Paginée au lot B (1 000 lignes au plus, 1,8 Mo). Plus aucune page ne l'appelle. | 500 lignes au plus, 922 Ko. |
| `plants.list` | 6,2 Mo | Publique, table entière, 80 colonnes : 6,4 Mo sur la base à l'échelle. 17 pages publiques et 12 pages d'administration. | Réservée à l'administration, marquée dépréciée ; deux exports de l'administration l'appellent encore. Les pages lisent `plants.catalogue` ou `plants.listPage`. |
| `recettes.getAllWithMolecules` | 5,3 Mo | Publique, 3,7 Mo sur la base à l'échelle. Pages : `/graphe-molecules-recettes`, `/admin/liaisons/molecules-recettes`. | 255 Ko : une seule requête, quatre champs par molécule. |

### Les réponses de plus de 2 Mo sur la base à l'échelle

| Procédure | Avant | Appelée avant par | Après |
|---|---|---|---|
| `network.getRelationships` | 16,3 Mo (aucun) | `/graphe-familles-chimiques`, `/hub-molecules`, `/reseau` | 479 Ko (aucun) |
| `molecules.search` | 14,8 Mo (limit=100000) | `/gammes/raretes`, `/plantes/:id`, `/prototypes/c1`, `/prototypes/c2`, `/prototypes/c3`, `/prototypes/c4`, `/recette/:id` ; administration : `/admin/api-coverage`, `/admin/bibliographic-enrichment`, `/admin/contributions`, `/admin/molecule-manager`, `/admin/nose`, `/admin/sparql-explorer` | 91 Ko (limit=50) |
| `molecules.getSimilar` | 14,5 Mo (limit=100000) | `/terpene/:id` | 96 Ko (limit=50) |
| `parcoursOlfactif.getPlantsWithFilters` | 6,4 Mo (aucun) | aucune page | 883 Ko (limit=500) |
| `plantStatistics.searchByMolecule` | 6,4 Mo (minimal) | aucune page | 883 Ko (limit=500) |
| `plants.getWithGPS` | 6,4 Mo (aucun) | `/carte-plantes-gps` | 1,1 Mo (aucun) |
| `plants.getWithImages` | 6,4 Mo (aucun) | aucune page | 883 Ko (limit=500) |
| `plants.list` | 6,4 Mo (aucun) | `/anciennes/plantes`, `/anciennes/terroirs`, `/carte-terroirs-recherche`, `/comparaison-plantes`, `/conservation`, `/explorer-par-odeur`, `/gammes`, `/graphe-axes-thematiques`, `/graphe-relations`, `/hub-molecules`, `/molecules`, `/parcours-olfactif`, `/plantes`, `/plantes/par-molecule`, `/recettes`, `/recherche`, `/recherche-profil-moleculaire` ; administration : `/admin/bibliographie`, `/admin/contributions/ajouter-simple`, `/admin/galerie`, `/admin/gestion`, `/admin/import-export-plants`, `/admin/imports/csv-validation`, `/admin/imports/plantes-terroirs`, `/admin/liaisons/objectif-couverture`, `/admin/liaisons/plantes-terroirs`, `/admin/liaisons/plantes-terroirs-en-masse`, `/admin/liaisons/references-entites`, `/admin/matieres/nouvelle` | réservée à l'administration, hors pesée |
| `plantsConservation.listThreatened` | 5,0 Mo (aucun) | `/patrimoine-menace` | 940 Ko (aucun) |
| `sustainableAlternatives.listThreatenedWithAlternatives` | 4,5 Mo (aucun) | `/alternatives-durables` | 827 Ko (aucun) |
| `recettes.getAllWithMolecules` | 3,7 Mo (aucun) | `/graphe-molecules-recettes` ; administration : `/admin/liaisons/molecules-recettes` | 255 Ko (aucun) |

Ce qui a été fait pour chacune :

- **Limite non bornée** (`molecules.search`, `molecules.getSimilar`, `recommendations.similarMolecules`) : la limite acceptée est plafonnée à 50. `molecules.search` cherche dans la base au lieu de charger la table ; `getSimilar` classe sur les six colonnes du radar, puis ne lit que les lignes retenues.
- **Table entière des plantes** (`plants.list`, `plants.getWithImages`, `plants.getWithGPS`, `plantStatistics.searchByMolecule`, `parcoursOlfactif.getPlantsWithFilters`) : pagination (`getWithImages`, `searchByMolecule`, `getPlantsWithFilters`), ou colonnes de la page seulement (`getWithGPS` : 11 colonnes au lieu de 80).
- **Listes de conservation** (`plantsConservation.listThreatened`, `sustainableAlternatives.listThreatenedWithAlternatives`) : colonnes de la page seulement ; les alternatives sont lues en une requête.
- **Graphe des relations** (`network.getRelationships`) : chaque entité est réduite à son identifiant et à son nom ; elle portait la ligne entière de la molécule.
- **`recettes.getAllWithMolecules`** : une requête au lieu d'une par recette, quatre champs par molécule.

Les plus lourdes aujourd'hui, à surveiller sur la vraie base :

| Procédure | Appel | Poids |
|---|---|---|
| `advancedSearch.crossSearch` | includeRelations=oui | 1,7 Mo |
| `network.getMoleculePlantTerroirNetwork` | aucun | 1,4 Mo |
| `network.getNetworkEntities` | aucun | 1,1 Mo |
| `advancedSearch.moleculesByPlant` | minimal | 1,1 Mo |
| `plants.getWithGPS` | aucun | 1,1 Mo |
| `crossLinks.getSimilarMolecules` | limit=100000 | 1,0 Mo |
| `plantsConservation.listThreatened` | aucun | 940 Ko |
| `advancedSearch.rawMaterialsByMolecule` | minimal | 933 Ko |
| `moleculeScientificData.getWithCas` | limit=500 | 922 Ko |
| `molecules.listPage` | limit=500 | 922 Ko |

### Une réponse que la pesée ne voyait pas

La pesée ne faisait varier que `limit`. En mesurant les pages, j'ai vu `/recherche-croisee` recevoir 5,4 Mo d'`advancedSearch.crossSearch`, que la pesée donnait à 1,5 Mo : la page passe l'option `includeRelations`, qui ajoute toutes les liaisons à la réponse. La pesée appelle maintenant chaque procédure une fois de plus, avec toutes ses options booléennes (onze procédures en ont). Seule `crossSearch` dépassait. Ses deux écrans n'affichent que le nombre de liaisons : la réponse les compte toutes, en rend 1 000 au plus par type, et dit par `stats.relationsTronquees` quand la liste est coupée.

## Avant / après, page par page

265 pages publiques sont ouvertes sans session. Le tableau donne celles qui chargeaient plus de 500 Ko avant le lot, ou qui en chargent plus de 500 après. Le fichier `docs/perf/pages-publiques.tsv` les donne toutes.

| Page | Avant | Après | Réponse la plus lourde après |
|---|---|---|---|
| `/graphe-plante-molecule` | 17,1 Mo | 10,6 Mo | `plantMoleculeLinks.listPage`, 273 Ko |
| `/reseau-plantes-molecules` | 17,1 Mo | 10,6 Mo | `plantMoleculeLinks.listPage`, 273 Ko |
| `/graphe-relations` | 21,1 Mo | 4,1 Mo | `recettes.list`, 369 Ko |
| `/graphe-axes-thematiques` | 37,9 Mo | 3,9 Mo | `recettes.list`, 369 Ko |
| `/hub-molecules` | 13,7 Mo | 3,7 Mo | `molecules.listPage`, 248 Ko |
| `/comparateur-terpenes` | 13,6 Mo | 3,6 Mo | `molecules.listPage`, 248 Ko |
| `/laboratoire/matrice-interactive` | 13,7 Mo | 3,4 Mo | `molecules.listPage`, 223 Ko |
| `/recherche` | 20,1 Mo | 3,3 Mo | `molecules.listPage`, 157 Ko |
| `/comparaison-molecules-simple` | 13,6 Mo | 3,2 Mo | `molecules.listPage`, 220 Ko |
| `/comparaison-molecules` | 14,0 Mo | 3,0 Mo | `recettes.list`, 369 Ko |
| `/graphe-molecules-recettes` | 17,3 Mo | 2,8 Mo | `recettes.getAllWithMolecules`, 255 Ko |
| `/comparaison-recettes` | 13,9 Mo | 2,3 Mo | `recettes.list`, 369 Ko |
| `/statistiques` | 13,6 Mo | 2,2 Mo | `molecules.listPage`, 153 Ko |
| `/comparateur-avance` | 13,9 Mo | 2,2 Mo | `recettes.list`, 369 Ko |
| `/laboratoire/statistiques` | 13,7 Mo | 2,2 Mo | `molecules.listPage`, 139 Ko |
| `/gammes/raretes` | 13,6 Mo | 2,2 Mo | `molecules.listPage`, 150 Ko |
| `/gammes/pheromones` | 13,6 Mo | 2,1 Mo | `molecules.listPage`, 147 Ko |
| `/outils/formulation-par-synergies` | 13,8 Mo | 2,0 Mo | `formulationTool.list`, 138 Ko |
| `/outils/calculateur-cout` | 13,6 Mo | 2,0 Mo | `molecules.listPage`, 139 Ko |
| `/visualisations-correlation` | 2,0 Mo | 2,0 Mo | `visualizations.getMolecularWeightVsBoilingPoint`, 871 Ko |
| `/recherche-profil-moleculaire` | 20,0 Mo | 2,0 Mo | `plants.listPage`, 102 Ko |
| `/comparaison-avancee` | 13,6 Mo | 2,0 Mo | `molecules.listPage`, 134 Ko |
| `/comparaison-radar` | 13,6 Mo | 2,0 Mo | `molecules.listPage`, 134 Ko |
| `/matrice-synergies` | 13,6 Mo | 1,9 Mo | `molecules.listPage`, 127 Ko |
| `/outils/editeur-formulation` | 13,6 Mo | 1,9 Mo | `molecules.listPage`, 127 Ko |
| `/bibliographie/export` | 13,9 Mo | 1,8 Mo | `recettes.list`, 369 Ko |
| `/recherche-croisee` | 5,6 Mo | 1,8 Mo | `advancedSearch.crossSearch`, 1,7 Mo |
| `/outils/generateur-formules` | 14,1 Mo | 1,7 Mo | `synergies.getAllForGenerator`, 548 Ko |
| `/ifra` | 14,5 Mo | 1,6 Mo | `ifraRestrictions.list`, 864 Ko |
| `/vue-connexions` | 1,5 Mo | 1,5 Mo | `network.getMoleculePlantTerroirNetwork`, 1,4 Mo |
| `/anciennes/plantes` | 6,5 Mo | 1,5 Mo | `plants.listPage`, 181 Ko |
| `/graphe-terroir-plante-molecule` | 1,4 Mo | 1,4 Mo | `network.getNetworkEntities`, 1,1 Mo |
| `/reseau-molecules-plantes` | 1,4 Mo | 1,4 Mo | `network.getMoleculePlantTerroirNetwork`, 1,4 Mo |
| `/comparaison-molecules-avancee` | 13,6 Mo | 1,4 Mo | `molecules.listPage`, 94 Ko |
| `/carte-terroirs-recherche` | 6,4 Mo | 1,3 Mo | `plants.listPage`, 172 Ko |
| `/comparaison-plantes` | 6,4 Mo | 1,3 Mo | `plants.listPage`, 171 Ko |
| `/anciennes/varietes` | 1,2 Mo | 1,2 Mo | `plantVarieties.getWithFilters`, 849 Ko |
| `/gammes` | 20,3 Mo | 1,2 Mo | `recettes.list`, 369 Ko |
| `/anciennes/terroirs` | 6,7 Mo | 1,1 Mo | `terroirs.getAll`, 233 Ko |
| `/carte-plantes-gps` | 6,4 Mo | 1,1 Mo | `plants.getWithGPS`, 1,1 Mo |
| `/patrimoine-menace` | 5,1 Mo | 1,1 Mo | `plantsConservation.listThreatened`, 940 Ko |
| `/alternatives-durables` | 4,7 Mo | 1,0 Mo | `sustainableAlternatives.listThreatenedWithAlternatives`, 827 Ko |
| `/references` | 13,9 Mo | 1018 Ko | `v3References.getAll`, 184 Ko |
| `/matieres-premieres/:id` | 916 Ko | 916 Ko | `recettes.list`, 369 Ko |
| `/reseau-axes` | 828 Ko | 828 Ko | `bibliography.list`, 289 Ko |
| `/reseau-plantes-terroirs` | 715 Ko | 715 Ko | `networkGraph.getFilteredNetworkData`, 481 Ko |
| `/analyses` | 679 Ko | 679 Ko | `molecule.getAllRelationships`, 679 Ko |
| `/plantes/par-molecule` | 6,4 Mo | 650 Ko | `plants.listPage`, 86 Ko |
| `/graphe-references-axes` | 642 Ko | 642 Ko | `v3References.list`, 184 Ko |
| `/recettes-tagetes-lucida` | 608 Ko | 608 Ko | `recettes.list`, 369 Ko |
| `/graphe-familles-chimiques` | 16,4 Mo | 582 Ko | `network.getRelationships`, 479 Ko |
| `/bibliographie` | 519 Ko | 519 Ko | `bibliography.list`, 289 Ko |
| `/reseau` | 16,3 Mo | 479 Ko | `network.getRelationships`, 479 Ko |
| `/voies-biosynthetiques` | 13,8 Mo | 470 Ko | `research.getTpsGeneMoleculeLinks`, 142 Ko |
| `/molecules` | 13,7 Mo | 438 Ko | `molecules.catalogueFacets`, 275 Ko |
| `/parcours-olfactif` | 37,6 Mo | 324 Ko | `parcoursOlfactif.getFilterOptions`, 156 Ko |
| `/conservation` | 6,5 Mo | 57 Ko | `plantVarieties.getExclusiveMolecules`, 47 Ko |
| `/plantes` | 6,4 Mo | 14 Ko | `plants.catalogue`, 14 Ko |
| `/mon-tableau-de-bord` | 13,6 Mo | 0 Ko | `plants.getCertificationStats`, 0 Ko |

Ce qui reste au-dessus de 500 Ko, par cause :

| Cause | Pages | Poids après |
|---|---|---|
| Graphe de toutes les liaisons plante–molécule | 2 : `/graphe-plante-molecule`, `/reseau-plantes-molecules` | 10,6 Mo, en 40 réponses de 273 Ko |
| Écran qui calcule sur toutes les molécules (colonnes réduites) | 26 | de 1,0 à 4,1 Mo, en 15 à 45 réponses ; une page de molécules y pèse 250 Ko au plus |
| Écran qui calcule sur toutes les plantes (colonnes réduites) | 6 : `/anciennes/plantes`, `/anciennes/terroirs`, `/carte-terroirs-recherche`, `/comparaison-plantes`, `/plantes/par-molecule`, `/recherche-profil-moleculaire` | de 650 Ko à 2,0 Mo |
| Une seule réponse, réduite par le lot mais encore lourde | 6 : `/recherche-croisee`, `/carte-plantes-gps`, `/patrimoine-menace`, `/alternatives-durables`, `/graphe-familles-chimiques`, `/graphe-molecules-recettes` | de 582 Ko à 2,8 Mo |
| Page que le lot n'a pas touchée | 12 : `/visualisations-correlation`, `/vue-connexions`, `/graphe-terroir-plante-molecule`, `/reseau-molecules-plantes`, `/anciennes/varietes`, `/matieres-premieres/:id`, `/reseau-axes`, `/reseau-plantes-terroirs`, `/analyses`, `/graphe-references-axes`, `/recettes-tagetes-lucida`, `/bibliographie` | de 519 Ko à 2,0 Mo, inchangé |

Sur l'ensemble des 265 pages, la somme des données chargées au premier affichage passe de 681 Mo à 129 Mo.

Un défaut relevé par la mesure : `/famille/:name` reçoit une erreur 400 de `plants.getByFamily` (voir le relevé hors périmètre). La mesure d'avant ne relevait pas encore les refus.

## Recherche globale (étape 2)

Revérifié sur `main` : depuis le lot B, la recherche de l'en-tête ne téléchargeait plus les molécules (elle demandait cinq lignes à `molecules.listPage`). Elle téléchargeait en revanche, dès la première lettre, toutes les recettes (`recettes.list`, 370 Ko environ sur la base à l'échelle) pour les filtrer dans le navigateur, et tous les accords (`accords.list`), qu'elle n'affichait pas.

`search.rapide` cherche dans la base, sans casse ni accents :

| Type | Colonnes cherchées |
|---|---|
| Molécules | nom, nom anglais, nom IUPAC, numéro CAS, synonymes PubChem, famille, profil olfactif |
| Plantes | nom, nom latin, synonymes, famille |
| Recettes | nom, description, catégorie |

Elle renvoie 20 résultats par type au plus et le total de chaque type ; les noms qui commencent par la saisie passent d'abord, puis l'ordre alphabétique naturel. La recherche de l'en-tête n'appelle plus qu'elle. Les plantes y gagnent un groupe de résultats, qui n'existait pas. Les pages statiques proposées par la recherche sont inchangées.

Une limite : la recherche est un `LIKE '%…%'` sur plusieurs colonnes, sans index. Sur la base à l'échelle, la requête 5 de la fin, qui parcourt les 7 474 molécules sans rien trouver, prend 50 ms sur MySQL 8 en local ; la durée sur TiDB Cloud est à mesurer.

## Listes publiques (étape 3)

Les cinq pages téléchargeaient une table entière et filtraient dans le navigateur. Chacune demande maintenant une page de 48 lignes (200 au plus) à une procédure qui filtre, trie et rend le total ; la suite vient à la demande (« Afficher les suivantes »).

| Page | Procédures | Ce qui change à l'écran |
|---|---|---|
| Molécules | `molecules.catalogue`, `molecules.catalogueFacets` | Rien de retiré. L'export CSV lit toutes les pages du même filtre. |
| Plantes | `plants.catalogue`, `plants.catalogueFacets` | Rien de retiré. |
| Conservation | `plants.catalogueConservation`, `plants.catalogueFacets` | La liste des espèces s'affiche : elle était vide sur `main`. |
| Recettes | `recettes.catalogue` | Rien de retiré. |
| Parcours olfactif | `parcoursOlfactif.terroirs`, `.plantesDuTerroir`, `.moleculesDeLaPlante`, `.totaux` | Chaque niveau est demandé quand on l'ouvre. |

Comment c'est fait :

- **Les règles de filtre n'ont pas été réécrites.** Le prédicat de chaque page (gammes, concentration, radar, statut UICN, tri) a été déplacé tel quel dans `shared/` (`catalogueMolecules.ts`, `cataloguePlantes.ts`, `catalogueRecettes.ts`, `gammes.ts`) ; le serveur et le client lisent le même code.
- **Le serveur garde un relevé léger en mémoire** (les colonnes qui servent aux filtres, une minute, vidé à chaque écriture), filtre et trie dessus, puis ne lit dans la base que les colonnes de la carte pour les lignes de la page. Aucune colonne lourde ne part dans une liste.
- **Les anciennes procédures restent**, marquées dépréciées : `plants.list` (réservée, voir étape 5), `recettes.listWithRadar`.

Constats faits en déplaçant les filtres :

- **Conservation** : la liste était vide sur `main`. La page lit `latin_name`, `conservation_status` et `molecule_count`, que `plants.list` ne rend pas.
- **Molécules** : le filtre par famille chimique ne rendait rien (mauvais nom d'argument) et celui des percepts Flavornet lisait une colonne absente du schéma. Le serveur applique les deux.
- **Molécules** : les curseurs par défaut ne gardent que les concentrations de 0,0001 à 0,1 %. Une molécule hors de cette plage n'apparaît pas tant qu'on ne touche pas au curseur. C'était déjà le cas ; je ne l'ai pas changé.
- **Recettes** : le filtre du prototype s'écrit `prototypeCode`. Le serveur refuse toute requête qui porte une clé `prototype`.

## Ordre alphabétique naturel (étape 4)

Ce que TiDB accepte, essayé sur TiDB 8.5.0 (conteneur local) et sur MySQL 8 :

| Essai | MySQL 8 | TiDB 8.5.0 |
|---|---|---|
| `ORDER BY nom COLLATE utf8mb4_unicode_ci` | Accepté, ordre sans casse ni accents. | Accepté. Demande le « nouveau cadre de collations », actif par défaut. |
| La même, avec la collation écrite seulement à la fin de la clé, la colonne dans la sélection et un `LIMIT` | Ordre correct. | **Accepté sans erreur, mais la collation est oubliée** : la liste sort dans l'ordre des codes de caractères. |
| La collation écrite deux fois, sur la colonne et sur la clé entière | Ordre correct. | Ordre correct. |
| `COLLATE` sur une colonne `ENUM` | Accepté. | **Refusé.** La colonne est convertie en texte (`CAST(… AS CHAR)`). |
| Changer la collation des colonnes dans le schéma | Non essayé : c'est une modification de la base, hors de ce lot. | Non essayé. |

Ce qui est choisi :

- **Le schéma n'est pas modifié.** La collation est demandée dans la requête (`ordreNaturel()`, `server/db/ordreNaturel.ts`), écrite deux fois à cause du défaut de TiDB.
- **Les lettres grecques** sont remplacées par leur nom dans la clé de tri : « α-pinène » se range à « alpha-pinène ».
- **Les catalogues** (Molécules, Plantes, Conservation, Recettes par nom, Parcours olfactif) sont rangés en mémoire par `comparerNaturel` (`shared/ordreNaturel.ts`), qui lit aussi les nombres comme des nombres (« C2 » avant « C10 »).
- **Les listes rangées par la base** (`molecules.listPage`, `plants.listPage`, `plants.list`, `terroirs.getAll`, la recherche rapide) suivent la collation. Elles ne lisent pas les nombres comme des nombres : SQL ne sait pas le faire simplement.
- `deploy/verifier-tidb.mjs` gagne un contrôle : il rejoue la clé de tri sur six noms écrits dans la requête, sans lire de table, et dit « OK » ou « ÉCART ».

Les autres listes rangées par nom, hors des pages de ce lot, gardent l'ordre de la base.

## Les autres chargements entiers (étape 5)

`molecules.list` n'existe plus depuis le lot B : les écrans qui l'appelaient passent par `useAllMolecules()`, qui lit `molecules.listPage` page après page jusqu'à la dernière. Le téléchargement complet était donc toujours là, découpé. Deux mesures :

- **Chaque écran demande ses colonnes.** Les 60 écrans qui appellent `useAllMolecules` passent `fields` : de 1 à 21 colonnes, 10 en moyenne, jamais une colonne lourde. Une page qui chargeait 13,7 Mo de molécules en charge de 1,0 à 4,1 Mo, selon ses colonnes et ce qu'elle charge d'autre.
- **Une page de molécules porte 500 lignes au plus** (1 000 avant) : aucune réponse n'approche 2 Mo, quelles que soient les colonnes.

Je n'ai pas remplacé ces chargements par des requêtes bornées, et voici pourquoi : ces écrans calculent sur l'ensemble (graphes, statistiques, matrices, comparateurs, listes déroulantes où l'on choisit une molécule parmi toutes). Borner chacun demande de déplacer son calcul sur le serveur, écran par écran, comme pour les cinq pages de l'étape 3. C'est le même travail, soixante fois ; il n'est pas fait dans ce lot. L'annexe liste les écrans.

Pour les plantes :

- `plants.listPage` (nouvelle) : pages de 100 lignes, 500 au plus, choix des colonnes, recherche, filtres.
- Les 24 écrans qui chargeaient `plants.list` passent par `useAllPlants({ fields })` : de 1 à 12 colonnes sur 80.
- `plants.list` est réservée à l'administration (`adminProcedure`) et marquée dépréciée. Deux exports de l'administration l'appellent encore (`AdminImportExport.tsx`, `ImportExportPlants.tsx`) ; ils sont à traiter avec les autres exports, au lot C.

Pour les liaisons plante–molécule (40 000 lignes, 18 Mo en entier) :

- `/graphe-axes-thematiques` les chargeait toutes sans en lire une seule. Le chargement est retiré ; le graphe est le même.
- `/graphe-plante-molecule` et `/reseau-plantes-molecules` dessinent toutes les liaisons : ils demandent maintenant les dix colonnes qu'ils lisent (17,1 Mo avant, 10,6 Mo après). Ils restent les deux pages les plus lourdes du site.
- `/mon-tableau-de-bord` chargeait toutes les molécules (13,6 Mo) pour faire la moyenne du radar des favoris. Il demande les six colonnes du radar, et seulement s'il y a des favoris : sans favori, la page ne charge plus aucune molécule.

### La régression, et ce qu'elle a appris

En réservant `plants.list`, j'ai cherché ses appelants par une recherche de texte. Quinze écrans l'écrivaient `trpc.plants?.list` et m'ont échappé ; huit pages publiques ont reçu un refus du serveur (`/anciennes/plantes`, `/anciennes/terroirs`, `/carte-terroirs-recherche`, `/comparaison-plantes`, `/graphe-axes-thematiques`, `/graphe-relations`, `/recherche`, `/recherche-profil-moleculaire`). J'avais poussé sans relancer `pnpm test:standalone` ; le garde-fou de l'intégration continue l'a vu sur le commit suivant. Réparé dans `6099815` : les quinze écrans sont passés à `useAllPlants`, et `server/listes-entieres.test.ts` lit le client comme l'inventaire du lot D0 (par la syntaxe, pas par le texte) pour vérifier qu'aucune page publique n'appelle `plants.list`.

Une correction à ce que j'ai écrit en cours de route : l'inventaire du lot D0 (`docs/admin/procedures-publiques.tsv`) voyait bien ces appels. C'est ma recherche de texte qui ne les voyait pas.

## Ce qui est fait, commit par commit

| Commit | Objet |
|---|---|
| `baabfc0` | Base de test à l'échelle (`TEST_DB_ECHELLE=reelle`). |
| `f6bc7a6` | `pnpm mesure:reponses`, `pnpm mesure:pages`, premières mesures. |
| `0e9f271` | Tests rouges : 2 Mo par réponse, 500 Ko par page de liste. Workflow « Poids des réponses et des pages », à part. |
| `d919139` | Liste des dépassements connus, qui ne peut que raccourcir. |
| `3635ecc` | Tests rouges de la recherche globale. |
| `8fadb2f` | Base à l'échelle : notes et pourcentages entre 1 et 100. |
| `5cbeea1` | Recherche globale : `search.rapide`. |
| `f2f933c` | Tests rouges du catalogue des molécules. |
| `a56e9d1` | Base à l'échelle : concentrations plausibles ; poids des pages avant correctif. |
| `7192bf4` | Molécules : `molecules.catalogue`. |
| `f831c5f` | Tests rouges des catalogues Plantes, Conservation, Recettes. |
| `f73b85d` | Plantes et Conservation : `plants.catalogue`, `plants.catalogueConservation`. |
| `99a0627` | Recettes : `recettes.catalogue`. |
| `c7b2725` | Tests rouges du Parcours olfactif. |
| `b900559` | Parcours olfactif : un niveau à la fois. |
| `2380d0c` | Tests rouges de l'ordre alphabétique naturel. |
| `7ec7a52` | Ordre alphabétique naturel. |
| `4cb70fd` | Test rouge du contrôle de la collation. |
| `63400f8` | `deploy/verifier-tidb.mjs` : contrôle de la collation. |
| `2871d1c` | Tests rouges : les onze réponses encore au-dessus de 2 Mo. |
| `3c80839` | Réponses bornées : limites plafonnées, colonnes réduites. |
| `e5f95ca` | Plantes : `plants.listPage`, `useAllPlants`, `plants.list` réservée. **Contient la régression.** |
| `cc1fbde` | Test rouge : 500 lignes par page de molécules. |
| `20d683b` | Pages de molécules : 500 lignes au plus. |
| `6099815` | Réparation : quinze écrans appelaient encore `plants.list`. |
| `09902b0` | Molécules : 52 écrans demandent leurs colonnes. |
| `669a673` | Test rouge : la pesée essaie aussi les options. |
| `fef0017` | Recherche croisée : liaisons comptées, 1 000 au plus rendues. |
| `603f9c4` | Graphes et tableau de bord : seules les colonnes lues sont chargées. |
| (ce commit) | Mesures après correctif, inventaire rejoué, ce rapport, `CLAUDE.md`. |

Chaque test rouge est poussé avant son correctif (règle 9) : les contrôles de l'intégration continue sont donc rouges sur ces commits-là, c'est voulu.

## Résultat de chaque vérification

Sur l'arbre final, en local (MySQL 8 et TiDB 8.5.0 dans Docker) :

| Vérification | Résultat |
|---|---|
| `pnpm check` | Aucune erreur. |
| `pnpm test` | 142 fichiers, 1 898 tests passés, 1 ignoré. |
| `pnpm build:standalone` | Passe. |
| `pnpm build` (mode Manus) | Passe. |
| `pnpm test:smoke` (MySQL 8) | 11 fichiers, 112 tests passés. |
| `pnpm test:standalone` | 2 fichiers, 135 tests passés : aucune requête vers Manus, les 131 pages `/admin` fermées sans session, aucune page publique refusée. |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` (base à l'échelle) | 3 fichiers, 16 tests passés : 724 lectures publiques, 823 réponses pesées, aucune au-dessus de 2 Mo ; `/molecules` 438 Ko, `/plantes` 14 Ko, `/recettes` 18 Ko, `/conservation` 57 Ko, `/parcours-olfactif` 324 Ko. |
| Suites du lot sur TiDB 8.5.0 (`ordre-naturel-base`, `recherche-rapide`, `reponses-bornees`, `parcours-olfactif`) | 4 fichiers, 50 tests passés. |
| `pnpm test:smoke` sur TiDB 8.5.0 | 9 fichiers sur 11 passent (106 tests). Les deux autres (`api-smoke`, `champs-sensibles`) ne peuvent pas tourner sur TiDB : ils lisent une variable et une table de MySQL (`log_output`, `performance_schema.events_errors_summary_global_by_error`) que TiDB n'a pas. Ils datent des lots B et D0. |
| `node deploy/verifier-tidb.mjs` (MySQL 8 et TiDB 8.5.0) | « OK » aux deux lignes de l'ordre alphabétique naturel. Les deux écarts affichés (`getExclusiveMolecules`) attendent les chiffres de la vraie base. |
| `pnpm mesure:reponses`, `pnpm mesure:pages`, `pnpm inventaire:procedures` | Rejoués ; fichiers versionnés. L'inventaire compte 724 lectures publiques (713 avant : douze nouvelles, `plants.list` réservée). |
| Les sept requêtes pour Cowork | Les requêtes 3, 5, 6 et 7 sont essayées sur MySQL 8 et sur TiDB 8.5.0 : elles s'exécutent. |
| Intégration continue | Sur `603f9c4`, dernier commit de code : tous les contrôles terminés sont verts (types, `pnpm test`, test de fumée, poids, liens, image Docker). Le garde-fou y tournait encore quand ce rapport a été écrit ; il est vert en local. Le commit du rapport ne change que des documents. L'état final est dans la pull request. |

## Ce qui n'a pas pu être vérifié

- **21 appels sans réponse à peser** : 15 procédures interrogent une source externe (PubChem, Nominatim, OpenAlex…), injoignable depuis la session ; 5 répondent « ligne introuvable » avec l'argument minimal ; 1 n'a pas d'argument valide trouvé. Leur poids n'est pas connu.
- **La vraie base.** Tout est mesuré sur des données synthétiques. Les poids réels, le nombre de liaisons et la durée des requêtes sont à relever par Cowork.
- **TiDB Cloud.** La collation est essayée sur TiDB 8.5.0 en conteneur, pas sur TiDB Cloud Starter. `node deploy/verifier-tidb.mjs` le dira sur la base déployée.
- **`pnpm test:integration` en entier** n'a pas été relancé : la suite a 134 échecs sur `main`, elle attend des données réelles. Les suites touchées par le lot ont été jouées une à une. `server/crossSearch.test.ts` garde trois échecs qui attendent « France », « alcohol » et « lavande » dans la base ; `server/csv-import.test.ts` en garde trois, les mêmes que sur `main`.
- **Le mode Manus** : `pnpm build` passe ; aucune page n'a été ouverte dans ce mode.
- **Les durées.** Le lot mesure des octets, pas des millisecondes.

## Ce qui reste ouvert

1. **52 pages au-dessus de 500 Ko**, dont les deux graphes de liaisons. Les faire descendre demande de porter leur calcul sur le serveur, page par page. À décider : lesquelles valent ce travail.
2. **Les deux graphes de liaisons** (`/graphe-plante-molecule`, `/reseau-plantes-molecules`) chargent et dessinent toutes les liaisons. Avec 40 000 liaisons, le graphe est illisible quel que soit son poids. À décider : ce que le graphe doit montrer (une plante, une famille, les liaisons « signature »).
3. **La recherche rapide n'a pas d'index.** À mesurer sur TiDB Cloud ; si elle est lente, il faudra un index plein texte ou une table de recherche, ce qui touche au schéma.
4. **Réponses proches de la limite**, à surveiller sur la vraie base : voir le tableau des plus lourdes.
5. **`advancedSearch.crossSearch` charge cinq tables entières à chaque appel**, côté serveur. La réponse est bornée ; le travail du serveur ne l'est pas.
6. **La pull request #9** (lot E, étape 7) touche six fichiers que ce lot modifie aussi (`GlobalSearch.tsx`, `PlantsContent.tsx`, `Molecules.tsx`, `ParcoursOlfactif.tsx`, `GlobalSearchAdvanced.tsx`, `linkifyMolecules.tsx`). `main` n'a pas bougé pendant le lot ; la seconde des deux à être fusionnée aura des conflits à régler.

## Relevé hors périmètre

Relevé sans corriger (règle 11) :

- `/famille/:name` reçoit toujours une erreur 400 : la page passe `{ family }` à `plants.getByFamily`, qui attend un texte. La procédure charge par ailleurs toute la table des plantes.
- La page d'accueil envoie deux fois le même lot de requêtes au premier affichage.
- `plantTerroirs.getAll` fait une requête par ligne ; `parcoursOlfactif.getStats` charge cinq tables pour compter.
- Des écrans lisent des champs qui n'existent pas dans ce que la base rend : `terroir.climate`, `plant.olfactiveFamily`, `plant.description`, `plant.olfactiveNotes`, `plant.commonName`, `plant.scientificName`, `molecule.gamme`, `certifications`, `ifraMaxPercent`. Ils affichent du vide à cet endroit.
- `GrapheMoleculesRecettes` et `MoleculeRecetteLinking` lisent des champs un niveau trop haut dans la réponse.
- `recettes.list` (370 Ko environ sur la base à l'échelle) est appelée par 19 fichiers.
- D'autres procédures acceptent une limite sans plafond (`crossLinks.getSimilarMolecules`, par exemple) : leur réponse reste sous 2 Mo sur la base à l'échelle.
- Le préchargement des plantes de `usePrefetch` n'est déclenché par aucun lien.
- `server/csv-import.test.ts` laisse des lignes dans la base de test après son passage.
- `MonDashboard.tsx` est sous `@ts-nocheck`.

## Requêtes à rejouer par Cowork

Toutes en lecture seule, sur une copie de la vraie base dont le nom finit par `_test`.

**1. Poids de chaque réponse publique.** Critère : aucune ligne au-dessus de 2 Mo.

```bash
DATABASE_URL='mysql://…/…_test' pnpm mesure:reponses --sortie /tmp/reponses-copie.tsv --verifier
```

**2. Poids de chaque page au premier affichage.** Critère : Molécules, Plantes, Recettes, Conservation sous 500 Ko.

```bash
pnpm build:standalone
```

```bash
DATABASE_URL='mysql://…/…_test' pnpm mesure:pages --sortie /tmp/pages-copie.tsv
```

**3. Volumes que le profil à l'échelle a dû estimer.**

```sql
SELECT 'plant_molecules' AS t, COUNT(*) AS n FROM plant_molecules
UNION ALL SELECT 'plant_terroirs', COUNT(*) FROM plant_terroirs
UNION ALL SELECT 'terroirs', COUNT(*) FROM terroirs
UNION ALL SELECT 'recette_molecules', COUNT(*) FROM recette_molecules
UNION ALL SELECT 'accords', COUNT(*) FROM accords
UNION ALL SELECT 'bibliography_entries', COUNT(*) FROM bibliography_entries;
```

**4. Collation sur la base déployée** (TiDB Cloud). Attendu : « OK » à la ligne « ordre alphabétique naturel ».

```bash
node deploy/verifier-tidb.mjs
```

**5. Durée de la recherche rapide**, la requête la plus lourde du lot :

```sql
SELECT id, name FROM molecules
 WHERE name COLLATE utf8mb4_unicode_ci LIKE '%lin%'
    OR iupac_name COLLATE utf8mb4_unicode_ci LIKE '%lin%'
    OR cas_number COLLATE utf8mb4_unicode_ci LIKE '%lin%'
    OR CAST(pubchem_synonyms AS CHAR) COLLATE utf8mb4_unicode_ci LIKE '%lin%'
 LIMIT 20;
```

**6. Ordre des premières molécules**, à lire : ni majuscules d'abord, ni lettres grecques à la fin.

```sql
SELECT name FROM molecules
 ORDER BY REPLACE(name COLLATE utf8mb4_unicode_ci, 'α', 'alpha') COLLATE utf8mb4_unicode_ci
 LIMIT 30;
```

**7. Molécules que les curseurs par défaut de la page Molécules cachent** (constat de l'étape 3) :

```sql
SELECT COUNT(*) AS total,
       SUM(concentration IS NULL OR concentration = '') AS sans_valeur,
       SUM(concentration REGEXP '^[0-9]') AS commence_par_un_chiffre,
       SUM(concentration REGEXP '^[0-9]' AND (concentration + 0 < 0.0001 OR concentration + 0 > 0.1)) AS hors_des_curseurs
  FROM molecules;
```

## Annexe — écrans qui chargent une liste entière, et colonnes demandées

### Toutes les molécules (`useAllMolecules`) — 60 appels dans 60 fichiers

| Fichier | Colonnes demandées | Chargé seulement à la demande |
|---|---|---|
| `components/EntityLinker.tsx` | 2 | oui |
| `components/SynergySuggestions.tsx` | 8 |  |
| `components/content/BioLabContent.tsx` | 2 |  |
| `components/content/GammesOverviewContent.tsx` | 3 |  |
| `components/content/GlaciaireContent.tsx` | 2 |  |
| `components/content/MoleculesContent.tsx` | 21 |  |
| `components/content/MossiContent.tsx` | 2 |  |
| `components/content/PetrichorContent.tsx` | 2 |  |
| `components/content/VolcaniqueContent.tsx` | 2 |  |
| `pages/AdminChemicalFamilyLinking.tsx` | 12 |  |
| `pages/AdminMolecules.tsx` | 9 |  |
| `pages/AdminReferences.tsx` | 3 |  |
| `pages/AdvancedSearch.tsx` | 10 |  |
| `pages/AnalyticsDashboard.tsx` | 8 |  |
| `pages/AnalyticsDashboardAdvanced.tsx` | 14 |  |
| `pages/BiosyntheticPathways.tsx` | 1 |  |
| `pages/CSVValidationImport.tsx` | 18 | oui |
| `pages/CalculateurCout.tsx` | 12 |  |
| `pages/ComparaisonAvancee.tsx` | 12 |  |
| `pages/ComparaisonMolecules.tsx` | 17 |  |
| `pages/ComparateurAvance.tsx` | 11 |  |
| `pages/Compare.tsx` | 16 |  |
| `pages/CompareMoleculesAdvanced.tsx` | 8 |  |
| `pages/CompareRadar.tsx` | 12 |  |
| `pages/CompareRecettes.tsx` | 12 |  |
| `pages/CompareTerpenes.tsx` | 18 |  |
| `pages/CoverageGoalDashboard.tsx` | 12 |  |
| `pages/DashboardRecherche.tsx` | 11 |  |
| `pages/ExplorerParOdeur.tsx` | 2 | oui |
| `pages/ExportBibliographique.tsx` | 9 |  |
| `pages/GammePheromones.tsx` | 12 |  |
| `pages/GammeRaretes.tsx` | 13 |  |
| `pages/Gammes.tsx` | 11 |  |
| `pages/GammesPetrichor.tsx` | 11 |  |
| `pages/GammesVolcanique.tsx` | 11 |  |
| `pages/GestionPage.tsx` | 11 |  |
| `pages/GrapheAxesThematiques.tsx` | 13 |  |
| `pages/GrapheMoleculesRecettes.tsx` | 13 |  |
| `pages/Ifra.tsx` | 3 |  |
| `pages/MatriceInteractive.tsx` | 15 |  |
| `pages/MatriceSynergies.tsx` | 11 |  |
| `pages/MoleculeRecetteDragDrop.tsx` | 11 |  |
| `pages/MoleculeRecetteImportCSV.tsx` | 11 |  |
| `pages/MoleculeRecetteLinking.tsx` | 12 |  |
| `pages/MonDashboard.tsx` | 6 | oui |
| `pages/NichePlantMoleculeLinking.tsx` | 6 |  |
| `pages/OlfactiveStats.tsx` | 13 |  |
| `pages/OutilFormulation.tsx` | 11 |  |
| `pages/RechercheAvancee.tsx` | 13 |  |
| `pages/RechercheProfilMoleculaire.tsx` | 8 |  |
| `pages/ReferenceEntityLinkManager.tsx` | 8 |  |
| `pages/ReferencesV3.tsx` | 3 |  |
| `pages/RelationsGraph.tsx` | 13 |  |
| `pages/SimplifiedContributorForm.tsx` | 12 |  |
| `pages/Statistiques.tsx` | 12 |  |
| `pages/admin/AdminMoleculesIndex.tsx` | 18 |  |
| `pages/admin/CigarilloMoleculeLinking.tsx` | 2 |  |
| `pages/admin/LiaisonRecettesMolecules.tsx` | 8 |  |
| `pages/admin/MoleculeOriginsAdmin.tsx` | 10 |  |
| `pages/outils/EditeurFormulation.tsx` | 11 |  |

### Toutes les plantes (`useAllPlants`) — 25 appels dans 24 fichiers

| Fichier | Colonnes demandées | Chargé seulement à la demande |
|---|---|---|
| `components/EntityLinker.tsx` | 1 | oui |
| `components/content/GammesOverviewContent.tsx` | 1 |  |
| `pages/CSVValidationImport.tsx` | 1 | oui |
| `pages/CarteTerroirsRecherche.tsx` | 12 |  |
| `pages/ChemotypesExplorer.tsx` | 4 |  |
| `pages/ComparePlants.tsx` | 11 |  |
| `pages/CoverageGoalDashboard.tsx` | 2 |  |
| `pages/ExplorerParOdeur.tsx` | 4 | oui |
| `pages/Gallery.tsx` | 3 |  |
| `pages/Gammes.tsx` | 7 |  |
| `pages/GestionPage.tsx` | 7 |  |
| `pages/GrapheAxesThematiques.tsx` | 8 |  |
| `pages/PlantTerroirDragDrop.tsx` | 8 |  |
| `pages/PlantTerroirImportCSV.tsx` | 8 |  |
| `pages/PlantTerroirLinking.tsx` | 8 |  |
| `pages/Plants.tsx` | 12 |  |
| `pages/Plants.tsx` | 12 |  |
| `pages/PlantsByMolecule.tsx` | 5 |  |
| `pages/RawMaterialForm.tsx` | 9 |  |
| `pages/RechercheAvancee.tsx` | 8 |  |
| `pages/RechercheProfilMoleculaire.tsx` | 6 |  |
| `pages/ReferenceEntityLinkManager.tsx` | 1 |  |
| `pages/RelationsGraph.tsx` | 7 |  |
| `pages/SimplifiedContributorForm.tsx` | 2 |  |
| `pages/Terroirs.tsx` | 9 |  |

### Toutes les liaisons plante–molécule (`useAllPlantMoleculeLinks`) — 3 appels dans 3 fichiers

| Fichier | Colonnes demandées | Chargé seulement à la demande |
|---|---|---|
| `pages/AdminImportExport.tsx` (export de l'administration) | toutes |  |
| `pages/GraphePlanteMolecule.tsx` | 10 |  |
| `pages/PlantMoleculeNetwork.tsx` | 10 |  |
