## perfumum_echelle_test : plant_molecules = 157 420 couples

_Mesure « avant » : code de 864e64a4, avant le correctif. L'outil y écrivait « molécule 1 » pour l'appel de `plants.getMolecules` qui portait sur la plante 1 ; corrigé depuis (369faa67)._

- dont « LOTUS (Wikidata) » : 125 936 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 791 (3000 couples) ; la molécule : 1 (3134 plantes) ;
- 849 appels ordinaires, 303 appels sur ces deux entités ;
- au-dessus de 2 Mo : `molecules.getPlantsByMolecule` (minimal, 5,84 Mo), `network.getMoleculePlantsWithPercentages` (minimal, 5,99 Mo), `network.getPlantMoleculesWithPercentages` (minimal, 5,12 Mo), `networkGraph.getFilteredNetworkData` (aucun, 3,08 Mo), `networkGraph.getFilteredNetworkData` (showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui, 3,08 Mo), `plantMoleculeLinks.getByMolecule` (minimal, 5,84 Mo), `plantMoleculeLinks.getByPlant` (minimal, 5,29 Mo), `plantStatistics.getPlantMoleculesWithIfra` (minimal, 5,35 Mo), `plantVarieties.getWithMolecules` (minimal, 5,47 Mo), `plants.getMolecules` (minimal, 5,29 Mo), `molecules.getPlantsByMolecule` (molécule 1, 5,84 Mo), `network.getMoleculePlantsWithPercentages` (molécule 1, 5,99 Mo), `network.getPlantMoleculesWithPercentages` (plante 791, 8,83 Mo), `plantMoleculeLinks.getByMolecule` (molécule 1, 5,84 Mo), `plantMoleculeLinks.getByPlant` (plante 791, 9,13 Mo), `plantStatistics.getPlantMoleculesWithIfra` (plante 791, 9,05 Mo), `plants.getMolecules` (plante 791, 9,13 Mo), `plants.getMolecules` (molécule 1, 5,29 Mo) ;
- en échec : `tabacs.getWithMolecules` (plante 791 : INTERNAL_SERVER_ERROR Cannot read properties of undefined (reading 'length') ← Cannot read properties of undefined (reading 'length')).

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plantMoleculeLinks.getByPlant` | plante 791 | 9,13 Mo | 303 ms |
| `plants.getMolecules` | plante 791 | 9,13 Mo | 279 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 791 | 9,05 Mo | 832 ms |
| `network.getPlantMoleculesWithPercentages` | plante 791 | 8,83 Mo | 308 ms |
| `network.getMoleculePlantsWithPercentages` | minimal | 5,99 Mo | 244 ms |
| `network.getMoleculePlantsWithPercentages` | molécule 1 | 5,99 Mo | 258 ms |
| `molecules.getPlantsByMolecule` | minimal | 5,84 Mo | 220 ms |
| `plantMoleculeLinks.getByMolecule` | minimal | 5,84 Mo | 250 ms |
| `molecules.getPlantsByMolecule` | molécule 1 | 5,84 Mo | 255 ms |
| `plantMoleculeLinks.getByMolecule` | molécule 1 | 5,84 Mo | 230 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `networkGraph.getFilteredNetworkData` | aucun | 3,08 Mo | 7639 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 3,08 Mo | 7452 ms |
| `plants.getFamilyStats` | aucun | 128 Ko | 6984 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 2034 ms |
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 1964 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 1645 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 41 Ko | 1287 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 1187 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 791 | 9,05 Mo | 832 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 660 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 637 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | minimal | 5,35 Mo | 521 ms |
| `networkGraph.getFullNetworkData` | aucun | 731 Ko | 481 ms |
| `correlations.getCorrelationStats` | aucun | 0 Ko | 312 ms |
| `network.getPlantMoleculesWithPercentages` | plante 791 | 8,83 Mo | 308 ms |
