# Rapport du lot P — des pages rapides

Branche `claude/ecstatic-thompson-un2jx4`, partie de `main` (`319dfd8`, après la fusion des pull requests #7 et #8). Pull request en brouillon : #10, « Lot P — des pages rapides ». Rapport écrit le 10.12.2026, complété le 12.12 (section « Suite du 12.12 » : fusion de `main`, mesure sur les volumes réels).

## L'essentiel

> **Suite du 12.12.** Avec les volumes réels relevés par Cowork, deux lectures publiques dépassaient 2 Mo ; elles sont réglées et aucune ne dépasse plus 2 Mo. Les chiffres de cette section-ci sont ceux du 10.12 ; ceux du 12.12 sont dans la section « Suite du 12.12 ».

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

## Suite du 12.12 : mise à jour sur `main`, mesure sur les volumes réels

Demandée après la relecture de Cowork du 12.12. Même branche, même pull request (#10).

### En bref

- **`main` est fusionné dans la branche** (lot E étape 7, lots L et L2, requêtes paramétrées), avec trois conflits réglés en gardant les deux côtés.
- **La base à l'échelle porte maintenant les comptes réels** relevés par Cowork : 24 tables, de 49 011 descripteurs Pyrfume à 0 ligne pour `molecule_recettes`, et la taille moyenne d'une ligne pour 21 d'entre elles.
- **Avec ces volumes, deux lectures publiques dépassaient 2 Mo** : `research.getTransformationRecipeImpacts` (4,3 Mo) et `advancedSearch.crossSearch` (2,8 Mo). Les deux sont réglées : une page de liaisons avec son total pour la première, 1 000 lignes au plus par liste pour la seconde, totaux exacts. **Aucune lecture publique ne dépasse 2 Mo** : 724 procédures, 825 réponses pesées.
- **Les quatre pages de liste restent sous 500 Ko** : Molécules 454 Ko, Plantes 15 Ko, Recettes 23 Ko, Conservation 125 Ko (Parcours olfactif : 321 Ko).
- **La plus proche de la limite est `bibliography.list`** : 1,77 Mo pour les 1 687 fiches, sans plafond. Elle dépassera 2 Mo vers 1 900 fiches. Non changée ; à décider (plus bas).

### La fusion de `main` : conflits et résolution

Commit `b045120`, fusion de `main` (`62ea70a`) dans la branche (`5df198d`).

| Fichier | Conflit | Résolution |
|---|---|---|
| `package.json` | `test:smoke` : `main` y avait ajouté `server/fiches-masquees.test.ts` (lot L2), la branche ses sept suites du lot P. `main` ajoutait aussi `fil-ariane` et `test:sources`. | Les deux listes réunies ; `fil-ariane` et `test:sources` gardés. Overrides pnpm inchangés des deux côtés. |
| `CLAUDE.md` | Les deux côtés avaient ajouté des notes « À savoir » et des lignes au tableau des lots. | Toutes les notes gardées. Tableau des lots dans l'ordre A, B, E0, D0, E (ligne de `main` : étape 7 fusionnée), L, L2, P, D, C. |
| `docs/admin/procedures-publiques.tsv` | Fichier généré, modifié des deux côtés. | Refait par `pnpm inventaire:procedures` sur l'arbre fusionné : 724 lectures publiques ; 713 procédures publiques, 324 réservées, 11 exceptions listées. |

Sans conflit de texte, mais vérifié :

- **Les six fichiers communs avec la pull request #9** (`GlobalSearch.tsx`, `PlantsContent.tsx`, `Molecules.tsx`, `ParcoursOlfactif.tsx`, `GlobalSearchAdvanced.tsx`, `linkifyMolecules.tsx`) : git les a fusionnés seul. Les liens repointés par la #9 sont présents (`/molecules/<id>`, `/plantes/<id>`, `/recette/<id>`, `/profils-terpeniques`, `/programmes-recherche/resines-cbd`) ; il ne reste ni `/molecule/<id>` ni `/plants/<id>`. Les chargements paginés du lot P sont gardés.
- **Client OpenAlex (lot L) et requêtes paramétrées (#12)** : aucun fichier du lot P ne les touche.
- **Fiches masquées (lot L2)** : aucune procédure modifiée par le lot P ne lit `bibliography_entries`. `server/fiches-masquees.test.ts` passe, sur MySQL 8 (dans `pnpm test:smoke`) et sur TiDB 8.5.0.
- **Plan du site** : le lot P ne le modifie pas ; `server/plan-du-site.test.ts` et les tests qui comptent ses lignes passent dans `pnpm test`.

Vérifications refaites sur l'arbre fusionné, avant d'aller plus loin : `pnpm check` sans erreur ; `pnpm test` 164 fichiers, 2 106 tests passés, 1 ignoré ; `pnpm build:standalone` passe ; `pnpm test:smoke` 12 fichiers, 118 tests ; `pnpm test:sources` 6 fichiers, 30 tests ; `pnpm test:standalone` 2 fichiers, 158 tests ; `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` vert (ancien profil) ; suites du lot et fiches masquées sur TiDB 8.5.0, 5 fichiers, 56 tests.

### Le profil corrigé

`deploy/test-db/echelle-reelle.json`, champ `origine` : « Comptes de la copie de la vraie base du 14.11.2026, relevés par Cowork le 12.12.2026 : nombre de lignes et taille moyenne d'une ligne (toutes les colonnes, en JSON), comptes seulement, aucun contenu. »

| Table | Profil du 10.12 | Profil du 12.12 | Octets par ligne visés |
|---|---|---|---|
| `pyrfume_olfactory_descriptors` | 300 | 49 011 | 211 |
| `plant_molecules` | 40 000 (estimé) | 31 484 | 357 |
| `bibliography_entity_links` | 300 | 11 151 | 209 |
| `molecules` | 7 473 | 7 473 | 3 185 |
| `transformation_recipe_impacts` | 300 | 7 458 | 447 |
| `pyrfume_molecule_mapping` | 300 | 7 373 | 275 |
| `molecules_recettes` | 12 300 (estimé) | 4 326 | 240 |
| `plants` | 3 782 | 3 782 | 2 432 |
| `olfactive_emissions` | 300 | 1 967 | 636 |
| `molecule_analytical_methods` | 300 | 1 906 | 320 |
| `plant_terroirs` | 300 | 1 758 | 296 |
| `bibliography_entries` | 300 | 1 687 | 1 049 |
| `pyrfume_embeddings` | 300 | 1 042 | 1 083 |
| `citations` | 300 | 741 | 366 |
| `analytics_events` | 300 | 714 | 282 |
| `tps_molecule_links` | 300 | 682 | 164 |
| `raw_materials` | 300 | 631 | 2 505 |
| `bibliography_cross_citations` | 300 | 622 | 350 |
| `recettes` | 492 | 492 | 1 101 |
| `recette_molecules` | 12 300 (estimé) | 406 | 133 |
| `tps_genes` | 300 | 307 | 355 |
| `terroirs` | 300 | 93 | — |
| `accords` | 300 | 32 | — |
| `molecule_recettes` | 12 300 (estimé) | 0 | — |

Les autres tables gardent 300 lignes, ce qu'aucune ne dépasse sur la vraie base. La base à l'échelle compte 215 539 lignes (174 148 avec l'ancien profil).

**La taille des lignes.** Le chargeur (`deploy/test-db/taille-des-lignes.mjs`) allonge les textes libres de chaque ligne, à parts égales, jusqu'à la taille visée, en respectant la longueur déclarée de chaque colonne. Ne s'allongent ni un identifiant, ni un nom, ni un code, ni une colonne que le code interprète (numéro CAS, adresse, DOI…), ni une colonne d'index unique, ni une étiquette rangée en texte. Deux ajustements ont été faits en chemin, chacun avec son test :

1. `pyrfume_embeddings` n'a pas de texte libre : son poids réel est un vecteur. Sa colonne `embedding_vector` reçoit un tableau de nombres.
2. Une première version allongeait aussi `molecules.family`, `chemicalFamily` et `olfactiveProfile`, des étiquettes rangées en `text`. Chaque molécule synthétique apportait alors une famille longue et unique aux listes de filtres : `/molecules` passait à 1,3 Mo et `/parcours-olfactif` à 0,9 Mo, ce que la vraie base ne ferait pas (une famille y a peu de valeurs distinctes). Un nom de colonne qui contient famille, classe, catégorie, genre, ordre, origine, région, pays, profil, étiquette ou émotion n'est plus allongé ; la ligne garde sa taille par ses autres textes.

`server/base-a-l-echelle.test.ts` (dans `pnpm test:poids`) vérifie la base chargée : chaque compte à 2 % près, et la taille moyenne de chaque table à 90 % au moins de la cible. 46 tests, tous verts.

**Limite qui demeure** : le contenu reste synthétique. Les valeurs distinctes d'une étiquette sont plus nombreuses que dans la vraie base (une par ligne), ce qui surestime les listes de filtres ; les noms sont courts (11 octets en moyenne), ce qui sous-estime une liste de noms. Seule la mesure de Cowork sur une copie de la vraie base tranche.

### Mesures avant et après correction

Trois états, sur la base à l'échelle : le profil du 10.12 (fichiers versionnés le 10.12), le profil du 12.12 avant les correctifs de cette suite, et l'état final. Plus lourde réponse de chaque procédure, en Mo.

| Procédure | 10.12 | 12.12, avant | Après | Pages |
|---|---|---|---|---|
| `research.getTransformationRecipeImpacts` | 0,15 | **4,26** (7 458 lignes) | 0,11 (200 lignes au plus) | `/transformations-moleculaires` |
| `advancedSearch.crossSearch` | 1,65 | **2,81** (7 474 molécules) | 0,41 (1 000 par liste) | `/`, `/recherche-croisee` |
| `bibliography.list` | 0,28 | 1,77 | 1,77 (1 687 fiches) | `/bibliographie`, `/graphe-relations`, `/reseau-axes`, `/axes-recherche/:code` |
| `visualizations.getChemicalClassVsOlfactiveFamily` | 0,54 | 1,70 | 0,54 | `/visualisations-correlation` |
| `crossLinks.getSimilarMolecules` | 1,02 | 1,43 | 1,46 | `/molecules/:id` |
| `network.getMoleculePlantTerroirNetwork` | 1,40 | 1,40 | 1,38 | `/reseau-molecules-plantes`, `/vue-connexions` |
| `advancedSearch.moleculesByPlant` | 1,10 | 1,36 | 1,37 | `/relations-molecule-plante` |
| `molecules.listPage` (500 lignes) | 0,90 | 1,29 | 1,31 | 60 écrans (`useAllMolecules`) |
| `advancedSearch.rawMaterialsByMolecule` | 0,91 | 1,22 | 1,23 | `/relations-molecule-plante` |
| `ghostVarietyExtended.searchMolecules` | 0,59 | 1,17 | 0,59 | `/herbier-des-disparus/:id` |
| `plants.getWithGPS` | 1,08 | 1,13 | 1,11 | `/carte-plantes-gps` |
| `network.getNetworkEntities` | 1,13 | 1,12 | 1,10 | `/graphe-terroir-plante-molecule` |
| `ifraRestrictions.list` | 0,84 | 1,08 | 1,10 | `/ifra` |
| `molecules.catalogueFacets` | 0,27 | 1,08 | 0,27 | `/molecules` |

Compte : au-dessus de 2 Mo, 0 (10.12), 2 (12.12 avant), **0 après** ; au-dessus de 1 Mo, 6, 18, 12. Le fichier complet est `docs/perf/reponses-publiques.tsv`.

Les tables que la relecture demandait de surveiller :

- **`pyrfume_*`** : `pyrfume.*` ne rend une table entière nulle part en public ; la plus lourde lecture reste sous 0,1 Mo.
- **`transformation_recipe_impacts`** : c'était le premier dépassement, réglé.
- **`raw_materials`** (631 lignes de 2,5 Ko) : `rawMaterials.getAll` pèse 0,79 Mo ; les pages `/matieres-premieres` et `/comparaison-extractions` passent de 320 Ko à 810 Ko au premier affichage.
- **`olfactive_emissions`**, **`bibliography_entity_links`** : aucune de leurs lectures publiques ne dépasse 20 Ko. À côté, `bibliography.exportBibTeX` (publique, toutes les fiches en BibTeX) pèse 0,76 Mo.
- **`bibliography.list`** : 1,77 Mo, voir plus bas.

Les deux correctifs :

- **`research.getTransformationRecipeImpacts`** rend une page : 50 liaisons par défaut, 200 au plus, avec `total`, `limit` et `offset` ; les filtres passent en paramètres liés et les identifiants doivent être des entiers positifs. L'onglet « Impacts recettes » de `/transformations-moleculaires` affiche le total (« Total liaisons ») et feuillette la liste par 50, « Précédentes » / « Suivantes ». Toutes les liaisons restent lisibles.
- **`advancedSearch.crossSearch`** rend 1 000 lignes au plus par liste (terroirs, plantes, molécules), avec un décalage par type (`offsets`) ; `stats` garde les totaux exacts et dit par `listesTronquees` quand une liste est coupée. La fonction ne lit plus que les colonnes dont elle se sert, et les terroirs de chaque plante une seule fois (elle faisait 31 484 × 1 758 comparaisons sur la vraie base). La page `/recherche-croisee` compte avec les totaux et feuillette chaque onglet par tranches de 1 000 ; le panneau de l'accueil, qui montre six lignes par type, n'en demande que six. Sans filtre, toutes les molécules restent lisibles, 1 000 à la fois.

### Page par page

Premier affichage, sur la base à l'échelle, profil du 10.12 puis état final :

| Page | 10.12 | Après | Réponse la plus lourde après |
|---|---|---|---|
| `/molecules` | 438 Ko | 454 Ko | `molecules.catalogueFacets`, 275 Ko |
| `/plantes` | 14 Ko | 15 Ko | `plants.catalogue`, 14 Ko |
| `/recettes` | 18 Ko | 23 Ko | `recettes.catalogue`, 22 Ko |
| `/conservation` | 57 Ko | 125 Ko | `plantVarieties.getExclusiveMolecules`, 114 Ko |
| `/parcours-olfactif` | 324 Ko | 321 Ko | `parcoursOlfactif.getFilterOptions`, 153 Ko |
| `/recherche-croisee` | 1 851 Ko | 569 Ko | `advancedSearch.crossSearch`, 415 Ko |
| `/transformations-moleculaires` | 70 Ko | 70 Ko | l'onglet des liaisons n'est pas ouvert au premier affichage |
| `/bibliographie` | 519 Ko | 2 040 Ko | `bibliography.list`, 1 810 Ko |

Avec la première version du profil (étiquettes allongées), `/molecules` pesait 1 296 Ko et `/parcours-olfactif` 926 Ko ; c'était le profil, pas les pages (voir plus haut).

**55 pages publiques chargent plus de 500 Ko** au premier affichage (52 avec le profil du 10.12). Quatre passent au-dessus : `/matieres-premieres` et `/comparaison-extractions` (`rawMaterials.getAll`, 631 matières de 2,5 Ko), `/evolution-recettes` et `/laboratoire/recettes` (`recettes.list`, 552 Ko). Une passe en dessous (`/analyses`). Les pages qui calculent sur toutes les molécules montent, jusqu'à 120 % : leurs colonnes demandées comptent des textes libres, plus longs maintenant. La plus lourde reste `/graphe-plante-molecule` (8,5 Mo, 31 484 liaisons au lieu de 40 000). La liste complète est `docs/perf/pages-publiques.tsv`.

### Ce qui dépasse encore 2 Mo

**Aucune réponse publique.** Les plus proches :

- **`bibliography.list` : 1,77 Mo** pour 1 687 fiches, toutes rendues : la procédure accepte une `limit` sans plafond et n'en impose aucune. À 1 049 octets par fiche, elle passera 2 Mo vers 1 900 fiches, soit environ 220 de plus que l'import du 12.12. Elle n'est pas changée ici : ses quatre pages (`/bibliographie`, `/graphe-relations`, `/reseau-axes`, `/axes-recherche/:code`) filtrent et comptent sur toutes les fiches dans le navigateur, et les passer au serveur est un travail par page. Elle porte le filtre des fiches masquées (lot L2), qui reste en place. À décider avant le prochain import (plus bas).
- **`crossLinks.getSimilarMolecules` : 1,46 Mo** avec la plus grande limite acceptée (sans plafond, déjà relevé au 10.12).
- **`network.getMoleculePlantTerroirNetwork` : 1,38 Mo**, `advancedSearch.moleculesByPlant` : 1,37 Mo.

**Pages au-dessus de 2 Mo au premier affichage**, en somme de leurs réponses (aucune réponse seule ne dépasse 2 Mo) : 28 pages, surtout les écrans qui chargent toutes les molécules par pages de 500 (`useAllMolecules`), les deux graphes de liaisons et `/graphe-relations`, `/reseau-axes` (qui lisent `bibliography.list`). `/bibliographie` est juste en dessous (2 040 Ko). Ce n'est pas le critère du brief ; c'est le point 1 de « Ce qui reste ouvert ».

### Ce qui est fait, commit par commit

| Commit | Objet |
|---|---|
| `b045120` | Fusion de `main` : conflits de `package.json`, `CLAUDE.md`, inventaire refait. |
| `3dca23e` | Tests rouges : la base à l'échelle porte les volumes réels et la taille des lignes (`server/profil-echelle.test.ts`, `server/base-a-l-echelle.test.ts`, ajouté à `pnpm test:poids` et à `DB_DEPENDENT_TESTS`). |
| `c467593` | Profil aux comptes réels, allongement des lignes, vecteur des embeddings. |
| `3de1248` | Tests rouges : liaisons transformation-recette et recherche croisée bornées. |
| `affec4b` | Liaisons transformation-recette : une page de 50 et leur total. |
| `cde011a` | Recherche croisée : 1 000 lignes au plus par liste, toutes comptées. Corrige aussi le test rouge, qui supposait moins de 1 000 lignes par liste. |
| `0df9ac8` | Test rouge : le chargeur n'allonge pas les étiquettes rangées en texte. |
| `2f5b274` | Base à l'échelle : les étiquettes ne s'allongent plus. |
| `f9f613a` | Test du parcours olfactif : la seconde page suit le nombre de terroirs (93 dans la vraie base, 300 dans l'ancien profil). |
| (ce commit) | Mesures refaites, `CLAUDE.md`, cette section. |

Chaque test rouge a été poussé avant son correctif (règle 9).

### Vérifications

Sur l'arbre final, en local (MySQL 8 et TiDB 8.5.0 dans Docker) :

| Vérification | Résultat |
|---|---|
| `pnpm check` | Aucune erreur. |
| `pnpm test` | 165 fichiers, 2 160 tests passés, 1 ignoré. |
| `pnpm build:standalone`, `pnpm build` | Passent. |
| `pnpm test:smoke` (MySQL 8) | 12 fichiers, 121 tests passés, fiches masquées comprises. |
| `pnpm test:sources` | 6 fichiers, 30 tests passés. |
| `pnpm test:standalone` | 2 fichiers, 158 tests passés : aucune requête vers Manus, garde de l'administration, chaque page publique ouverte sans session (dont `/transformations-moleculaires` et `/recherche-croisee`). |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` (base à l'échelle, profil du 12.12) | 4 fichiers, 62 tests passés : profil vérifié (46 tests), 724 lectures publiques, 825 réponses pesées, aucune au-dessus de 2 Mo, les cinq pages de liste sous 500 Ko, parcours du Parcours olfactif dans Chromium. |
| Suites du lot et fiches masquées sur TiDB 8.5.0 | 5 fichiers, 59 tests passés. |
| `server/reponses-bornees.test.ts` | 24 tests, verts sur la petite base, la base à l'échelle et TiDB. |
| `node deploy/verifier-tidb.mjs` sur TiDB 8.5.0 | « OK » aux deux lignes de l'ordre alphabétique naturel ; 22 OK, 2 écarts (`getExclusiveMolecules`, qui attend les chiffres de la vraie base, comme au 10.12). |
| `pnpm mesure:reponses`, `pnpm mesure:pages` | Refaits sur la base à l'échelle ; fichiers versionnés. |
| `pnpm inventaire:procedures` | Rejoué : inventaire inchangé. |
| Intégration continue | Voir la pull request. |

Un incident de méthode : une première série de mesures a été faussée parce que j'ai lancé la seconde pendant que la première finissait ; en s'arrêtant, la première a arrêté la base sous la seconde. Les mesures de ce rapport viennent d'une série lancée seule, sans erreur.

### Ce qui n'a pas pu être vérifié

- **La vraie base** : les comptes sont réels, le contenu synthétique. Les poids réels dépendent de la longueur des noms et du nombre de valeurs distinctes ; Cowork peut rejouer les requêtes 1 et 2 sur une copie qui ne quitte pas sa machine.
- **TiDB Cloud** : la collation est essayée sur TiDB 8.5.0 en conteneur. La marche à suivre plus bas le vérifie sur la base déployée.
- **`pnpm test:integration` en entier** : non relancé ; il garde ses échecs connus, qui attendent des données réelles. `server/crossSearch.test.ts` garde ses trois échecs (« France », « alcohol », « lavande »), les mêmes sans ma modification.
- **Le mode Manus** : `pnpm build` passe ; aucune page n'a été ouverte dans ce mode.

### Réponses de Cowork aux requêtes 3, 5, 6 et 7

- **Requête 3** (volumes) : reprise dans le profil (plus haut). Les estimations du 10.12 étaient hautes pour les liaisons (40 000 au lieu de 31 484 ; 12 300 au lieu de 4 326 et 406) et basses pour les autres tables.
- **Requête 5** : 491 molécules contiennent « lin ». La recherche rapide en rend 20 par type et le total.
- **Requête 6** : l'ordre attendu commence par « (±)-Epoxyisophorone », puis les noms en « (+)- ». La requête 6 est la clé de tri de `ordreNaturel()` : c'est donc l'ordre que rendent les listes publiques sur la vraie base, la ponctuation avant les lettres.
- **Requête 7** : sur 7 473 molécules, 7 383 n'ont pas de concentration (la page les montre toujours) ; 85 ont une valeur qui commence par un chiffre, dont **17 hors des curseurs par défaut** (0,0001 à 0,1 %) : la page Molécules ne les montre pas tant qu'on ne touche pas au curseur. C'était le cas avant le lot ; je ne l'ai pas changé. À décider (plus bas).

### Ce qui reste ouvert, et décisions pour vous

1. **`bibliography.list`** : la plafonner et passer ses quatre pages au serveur avant le prochain import, ou attendre la mesure de Cowork. Sans changement, la réponse passera 2 Mo vers 1 900 fiches.
2. **Les 17 molécules cachées par les curseurs par défaut** de `/molecules` : élargir la plage par défaut (aucune molécule cachée tant qu'on ne filtre pas), ou garder le comportement actuel.
3. **55 pages au-dessus de 500 Ko**, dont 28 au-dessus de 2 Mo en somme : déjà ouvert au 10.12 (point 1 de « Ce qui reste ouvert »). Les volumes réels l'aggravent pour les écrans qui calculent sur toutes les molécules.
4. **`rawMaterials.getAll`** (0,79 Mo, 631 matières entières) : deux pages au-dessus de 500 Ko.

### Après la fusion : marche à suivre pour Ted

La fusion de la pull request déclenche le déploiement sur Render. Une fois le déploiement terminé :

1. Ouvrir le service sur Render, onglet **Shell**.
2. Lancer :

   ```bash
   node deploy/verifier-tidb.mjs
   ```

3. Lire les deux lignes qui commencent par « ordre alphabétique naturel ». Chacune doit commencer par **« OK »**. La première compare six noms écrits dans la requête à l'ordre attendu ; la seconde affiche les premières molécules de la base, à lire.
4. Si l'une dit « ÉCART », ne rien changer et transmettre la ligne : elle dit ce que TiDB Cloud a renvoyé. Le script ne fait que lire (des `SELECT`, des `SHOW`, des `EXPLAIN`) et n'affiche ni l'adresse de la base ni son hôte.

Les lignes « ÉCART » de `getExclusiveMolecules` sont attendues tant que les chiffres de référence n'ont pas été relevés sur la vraie base.

## Suite 2 du 13.12 : curseurs de la page Molécules, bibliographie paginée

Deux décisions de Ted, après la fusion de la pull request #10. Branche repartie de `main` (`f65f55f`, après la #15), pull request « Lot P — suite 2 : curseurs et bibliographie paginée ».

### En bref

- **Page Molécules** : au premier affichage, aucune molécule n'est écartée par un curseur. Une borne n'est envoyée au serveur que si la personne déplace le curseur. Le total affiché égale le nombre de molécules de la base (testé dans Chromium sur la base à l'échelle).
- **Bibliographie** : `bibliography.list` rend une page (48 fiches par défaut, 200 au plus, total exact), filtrée et triée par le serveur. `/bibliographie` feuillette. Ses trois autres onglets lisent un aperçu calculé par le serveur (`bibliography.apercu`). Les fiches masquées restent écartées partout.
- **Profil à l'échelle** : `bibliography_entries` porté à 3 000 fiches. `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` passe avec ce volume : aucune lecture publique au-dessus de 2 Mo.

### 1. Page Molécules : tout afficher par défaut

La page envoyait toujours au catalogue les bornes de ses curseurs, même à leur position de départ. Les bornes de concentration (0,0001 à 0,1 %) écartaient les molécules dont la valeur sort de cette plage : 17 sur la copie du 14.11 (requête 7 de Cowork). Une molécule sans concentration passait déjà ; ce n'est pas changé.

Ce qui change : `bornesDuCurseur()` (`shared/catalogueMolecules.ts`) ne rend une borne que si le curseur a quitté sa position de départ (`CURSEURS_PAR_DEFAUT`). Le filtre du catalogue (`matchesMolecule`) n'est pas modifié : il n'écarte rien quand on ne lui envoie pas de borne.

**J'ai étendu la règle aux autres curseurs de la page** : les six axes du radar (0 à 100), le point d'ébullition (0 à 500 °C) et la masse molaire (0 à 500 g/mol). Les bornes de départ des deux derniers écartaient aussi des molécules : une molécule de masse 812 ou qui bout à 640 °C disparaissait au premier affichage. Sans cette extension, le test demandé par le brief (« le total égale le nombre de molécules ») ne peut pas être vrai dès qu'une molécule de la base dépasse 500. Les curseurs du radar ne changent rien en pratique (0 à 100 couvre toutes les valeurs). Si Ted ne voulait que la concentration, il suffit de revenir aux bornes fixes pour les deux autres dans `Molecules.tsx`.

Le test (`server/pages-de-liste.test.ts`, base à l'échelle, dans Chromium) écrit le temps du test trois valeurs hors bornes (concentration « 5% », point d'ébullition 640, masse 812) sur trois molécules, ouvre `/molecules` et attend que le total affiché égale `COUNT(*)` ; il remet les valeurs d'origine ensuite. Il a été poussé rouge (`fc64e7d`, « 30 000 ms sans que le total corresponde »), puis vert avec le correctif (`2f30d80`). Deux tests unitaires de `bornesDuCurseur` sont dans `server/catalogue-molecules-filtres.test.ts`.

### 2. Bibliographie publique paginée par le serveur

**Avant.** `bibliography.list` acceptait déjà des filtres, une limite et un décalage, mais sans plafond ni valeur par défaut : sans argument, elle rendait toutes les fiches (1 687 fiches, 1,85 Mo sur la base à l'échelle du 12.12). Quatre pages publiques l'appelaient sans limite : `/bibliographie`, `/reseau-axes`, `/graphe-relations` et le dialogue de liaison de `/axes-recherche/:code`.

**Après.**

| | Avant | Après |
|---|---|---|
| Entrée | aucune borne | `limit` 1 à 200, 48 par défaut ; `offset` ou `cursor` ; filtres bornés (texte de 50 ou 200 caractères, entiers) ; `tri` |
| Réponse | `{ entries, total }` | `{ entries, total, limit, offset, nextOffset }` : les deux clés d'avant sont gardées |
| Tri | année, puis date d'ajout | même ordre par défaut (`recentes`), plus `titre` et `auteurs` dans l'ordre alphabétique naturel, et `ajout` ; l'identifiant départage, pour que les pages se suivent sans trou ni doublon |
| Recherche | `LIKE` sensible à la casse et aux accents (colonnes en `utf8mb4_bin`) | sans casse ni accents (`motifContient`, collation `utf8mb4_unicode_ci`), sur le titre, les auteurs et la clé |
| Fiches masquées (lot L2) | écartées | écartées, dans la page, dans son compte et dans l'aperçu : les conditions sont écrites une fois (`conditionsBibliographie`, `server/db/bibliography.ts`) |

Les limites et les tris sont dans `shared/catalogueBibliographie.ts`, lu par la page et par le serveur.

**L'aperçu.** `/bibliographie` montre, hors de la liste, les cinq ajouts les plus récents (onglet « Vue d'ensemble »), le nombre de fiches et les trois premières par domaine (« Par domaine ») et par année (« Chronologie »). Ces trois onglets calculaient sur la liste entière téléchargée. `bibliography.apercu` les calcule sur le serveur, avec les mêmes filtres que la liste : les cinq récentes en lignes complètes (elles s'affichent en cartes), les autres avec les colonnes que la page affiche (titre, auteurs, année, revue, type, domaine). La page montre les mêmes nombres et les mêmes fiches qu'avant.

**Les pages, une par une.**

| Page | Ce qu'elle montre | Ce qu'elle demande maintenant |
|---|---|---|
| `/bibliographie`, onglet « Parcourir » | toute la liste filtrée | 48 fiches, puis « Afficher les suivantes » ; « N références affichées sur T » ; un choix de tri en plus |
| `/bibliographie`, trois autres onglets | récentes, par domaine, par année | `bibliography.apercu` |
| `/reseau-axes` | 20 références et leur nombre | `limit: 20`, et le total de la réponse |
| `/graphe-relations` | 50 références dans le graphe | `limit: 50` |
| `/axes-recherche/:code`, dialogue « lier une référence » | 50 références, filtrées par la saisie | `limit: 50`, la recherche faite par le serveur (même champs, sans casse) |
| `/admin/bibliographie` | toute la liste filtrée | 200 fiches à la fois, puis « Afficher les suivantes » |
| `CitationManager`, `/admin/bibliographic-enrichment` | 50 et 20 fiches | inchangé (ils fixaient déjà leur limite) |

**Les exports publics.** `bibliography.exportChicago` rend une fiche : rien à changer. `bibliography.exportBibTeX` reste complet : il lit toutes les fiches publiques, sans limite, en une réponse. Sa taille est mesurée par `pnpm test:poids` : **1,42 Mo à 3 000 fiches** (0,80 Mo à 1 687). À environ 470 octets par fiche synthétique, il passerait 2 Mo vers 4 400 fiches. Le test `server/catalogue-bibliographie.test.ts` vérifie qu'il contient une notice par fiche publique.

**Le profil.** `deploy/test-db/echelle-reelle.json` porte `bibliography_entries` à 3 000 lignes. Le relevé de Cowork (1 687) reste écrit, dans `server/profil-echelle.test.ts` et dans une nouvelle rubrique `anticipations` du profil, qui donne la raison (« Demande de Ted du 13.12.2026 (lot P, suite 2) : le lot L3 créera une fiche par article trouvé automatiquement »). Le test du profil vérifie les deux nombres et la raison.

### Mesures, base à l'échelle (3 000 fiches)

| Réponse | 12.12 (1 687 fiches) | 13.12 (3 000 fiches) |
|---|---|---|
| `bibliography.list`, sans argument | 1 853 535 octets, 1 687 fiches | 52 681 octets, 48 fiches |
| `bibliography.list`, la plus grande page | 1 853 535 octets (`limit=100000`) | 219 475 octets (`limit=200`) |
| `bibliography.apercu` | — | 96 049 octets |
| `bibliography.exportBibTeX` | 797 917 octets | 1 417 219 octets |
| Réponses publiques au-dessus de 2 Mo | 0 | 0 (848 réponses pesées ; la plus lourde : 1,54 Mo) |

| Page, premier affichage | 12.12 | 13.12 |
|---|---|---|
| `/bibliographie` | 2 088 800 octets | 384 034 octets |
| `/reseau-axes` | 2 438 679 octets | 607 137 octets |
| `/graphe-relations` | 6 873 700 octets | 5 075 038 octets (le reste : molécules et plantes du graphe, point ouvert du 10.12) |
| `/molecules` | 465 341 octets | 465 341 octets |
| Pages au-dessus de 500 Ko | 55 | 54 |

`docs/perf/reponses-publiques.tsv`, `docs/perf/pages-publiques.tsv` et `docs/admin/procedures-publiques.tsv` (une procédure de plus, `bibliography.apercu`, publique) sont rejoués.

### Ce qui est fait, commit par commit

| Commit | Ce qui est fait | Vérification |
|---|---|---|
| `fc64e7d` | Test rouge : au premier affichage de `/molecules`, le total égale le nombre de molécules | Rouge sur la base à l'échelle : 1 échec (« Matcher did not succeed in 30000ms ») |
| `2f30d80` | Un curseur ne filtre que si on le déplace (`bornesDuCurseur`, `CURSEURS_PAR_DEFAUT`) ; deux tests unitaires | `pnpm check` ; `pnpm test` (2 167 tests) ; `server/pages-de-liste.test.ts` vert sur la base à l'échelle (7 tests) |
| `12f3935` | Tests rouges : bibliographie paginée (`server/catalogue-bibliographie.test.ts`, nouvelle suite dans `DB_DEPENDENT_TESTS` et `pnpm test:smoke`) ; profil à 3 000 fiches | Rouges : 5 échecs sur 7 (base de test), 2 sur 55 (profil). Le filtre et l'export complet passaient déjà |
| `a6b850e` | `bibliography.list` paginée, `bibliography.apercu`, conditions communes, recherche sans casse ; cinq pages ; profil à 3 000 fiches ; test de `/bibliographie` dans Chromium | Suites bibliographie, fiches masquées et `bibliography.test.ts` vertes (35 tests) ; `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` vert à 3 000 fiches (64 tests) |
| (ce commit) | Mesures et inventaire rejoués, `CLAUDE.md`, ce rapport | Voir plus bas |

### Vérifications

Sur l'arbre du dernier commit, en local :

| Vérification | Résultat |
|---|---|
| `pnpm check` | vert |
| `pnpm test` | vert : 166 fichiers, 2 168 tests (1 ignoré, comme sur `main`) |
| `pnpm build` (mode Manus) et `pnpm build:standalone` | verts |
| `pnpm test:smoke` (MySQL 8, base de test) | vert : 13 fichiers, 128 tests, dont la nouvelle suite de la bibliographie et les fiches masquées |
| `pnpm test:sources` | vert : 6 fichiers, 30 tests |
| `pnpm test:standalone` | vert : 158 tests (procédures de lecture, `bibliography.apercu` compris ; cartes ; garde de l'administration) |
| `POIDS_EXIGER_ECHELLE=1 pnpm test:poids` (base rechargée à 3 000 fiches) | vert : 64 tests, dont `/molecules` (total = nombre de molécules) et `/bibliographie` (48, 96, recherche) dans Chromium |
| TiDB 8.5.0 : `catalogue-bibliographie`, `fiches-masquees`, `ordre-naturel-base` | verts : 19 tests (tri par titre dans l'ordre naturel et recherche sans casse compris) |
| `pnpm fil-ariane` | à jour, aucun changement (410 pages) |
| `pnpm rubriques --verifier` | à jour (7 rubriques, 197 pages) |
| `pnpm redirections --verifier` | à jour (205 redirections) |
| `pnpm mesure:reponses`, `pnpm mesure:pages`, `pnpm inventaire:procedures` | rejoués |

### Ce qui n'a pas pu être vérifié

- La vraie base et TiDB Cloud. Les poids viennent de la base synthétique à l'échelle ; l'export BibTeX réel dépend de la longueur réelle des fiches (résumés, mots-clés).
- `pnpm test:integration` en entier : pas relancé, ses échecs connus attendent des données réelles.
- Le rendu des onglets « Par domaine » et « Chronologie » n'est vérifié que par le garde-fou (ouverture sans erreur) et par le test de l'aperçu côté serveur, pas par une comparaison d'écran avec l'état d'avant.

### Ce qui reste ouvert

1. **L'export BibTeX public** est complet en une réponse : 1,42 Mo à 3 000 fiches, 2 Mo vers 4 400 fiches synthétiques. Si le lot L3 dépasse ce volume, il faudra le lire page par page (le brief l'autorise) ou en faire un fichier daté, comme les exports du lot C.
2. **Curseurs de la page Molécules** : la règle « ne filtre que si on le déplace » vaut pour tous les curseurs, pas seulement la concentration (voir plus haut). À confirmer par Ted.
3. **54 pages au-dessus de 500 Ko**, dont `/graphe-relations` (5,1 Mo, molécules et plantes) : point ouvert depuis le 10.12, inchangé.

### Relevé hors périmètre

- Les filtres « type d'entité liée » et « axe » de la bibliographie passent par une liste d'identifiants (`IN (…)`) lue en mémoire : sur un axe très relié, la requête grandit avec le nombre de liens. Pas corrigé.
- `bibliography.exportBibTeX` accepte une liste d'identifiants sans plafond ; elle ne filtre qu'en mémoire, la réponse reste bornée par la bibliographie. Pas corrigé.

### Requêtes à rejouer par Cowork

Sur la copie de la vraie base, lecture seule :

```sql
-- 8. Fiches de la bibliographie et longueur moyenne d'une fiche (ce que l'export BibTeX écrit).
--    Sur la copie du 14.11, la table entrees_notion (lot L2) n'existe pas : toutes les fiches sont publiques.
--    Sur une base où elle existe, retirer les fiches masquées :
--    WHERE id NOT IN (SELECT bibliography_entry_id FROM entrees_notion WHERE creee_par_import = 1 AND publique = 0)
SELECT COUNT(*) AS fiches,
       ROUND(AVG(CHAR_LENGTH(CONCAT_WS(' ', title, authors, journal, booktitle, publisher, doi, url, abstract)))) AS caracteres_moyens
  FROM bibliography_entries;

-- 9. Molécules qu'écartaient les bornes de départ du point d'ébullition et de la masse (0 à 500).
SELECT SUM(boilingPoint > 500) AS ebullition_au_dessus_de_500,
       SUM(molecularWeight > 500) AS masse_au_dessus_de_500
  FROM molecules;
```

La requête 8 dit à combien de fiches l'export BibTeX passerait 2 Mo sur la vraie base ; la requête 9, combien de molécules l'extension de la règle aux autres curseurs fait apparaître.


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
