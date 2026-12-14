## perfumum_echelle_test : plant_molecules = 314 840 couples

_Mesure « avant » : code de 864e64a4, avant le correctif. L'outil y écrivait « molécule 1 » pour l'appel de `plants.getMolecules` qui portait sur la plante 1 ; corrigé depuis (369faa67)._

- dont « LOTUS (Wikidata) » : 283 356 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 1 (3000 couples) ; la molécule : 1 (3678 plantes) ;
- 849 appels ordinaires, 303 appels sur ces deux entités ;
- au-dessus de 2 Mo : `molecules.getPlantsByMolecule` (minimal, 6,85 Mo), `network.getMoleculePlantsWithPercentages` (minimal, 7,04 Mo), `network.getPlantMoleculesWithPercentages` (minimal, 8,83 Mo), `networkGraph.getFilteredNetworkData` (aucun, 5,14 Mo), `networkGraph.getFilteredNetworkData` (showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui, 5,14 Mo), `plantMoleculeLinks.getByMolecule` (minimal, 6,85 Mo), `plantMoleculeLinks.getByPlant` (minimal, 9,13 Mo), `plantStatistics.getPlantMoleculesWithIfra` (minimal, 9,05 Mo), `plantVarieties.getWithMolecules` (minimal, 9,44 Mo), `plants.getEndangered` (aucun, 2,33 Mo), `plants.getMolecules` (minimal, 9,13 Mo), `molecules.getPlantsByMolecule` (molécule 1, 6,85 Mo), `network.getMoleculePlantsWithPercentages` (molécule 1, 7,04 Mo), `network.getPlantMoleculesWithPercentages` (plante 1, 8,83 Mo), `plantMoleculeLinks.getByMolecule` (molécule 1, 6,85 Mo), `plantMoleculeLinks.getByPlant` (plante 1, 9,13 Mo), `plantStatistics.getPlantMoleculesWithIfra` (plante 1, 9,05 Mo), `plants.getMolecules` (plante 1, 9,13 Mo), `plants.getMolecules` (molécule 1, 9,13 Mo) ;
- en échec : aucun.

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plantVarieties.getWithMolecules` | minimal | 9,44 Mo | 406 ms |
| `plantMoleculeLinks.getByPlant` | minimal | 9,13 Mo | 290 ms |
| `plants.getMolecules` | minimal | 9,13 Mo | 288 ms |
| `plantMoleculeLinks.getByPlant` | plante 1 | 9,13 Mo | 265 ms |
| `plants.getMolecules` | plante 1 | 9,13 Mo | 260 ms |
| `plants.getMolecules` | molécule 1 | 9,13 Mo | 259 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | minimal | 9,05 Mo | 795 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 1 | 9,05 Mo | 815 ms |
| `network.getPlantMoleculesWithPercentages` | minimal | 8,83 Mo | 311 ms |
| `network.getPlantMoleculesWithPercentages` | plante 1 | 8,83 Mo | 363 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 5,14 Mo | 10708 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 5,14 Mo | 10570 ms |
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 6973 ms |
| `plants.getFamilyStats` | aucun | 128 Ko | 6708 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 6286 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 2870 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 1 Ko | 2862 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 1171 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 1041 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 1 | 9,05 Mo | 815 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | minimal | 9,05 Mo | 795 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 670 ms |
| `networkGraph.getFullNetworkData` | aucun | 815 Ko | 527 ms |
| `correlations.getCorrelationStats` | aucun | 0 Ko | 508 ms |
| `correlations.getTopFamilies` | aucun | 0 Ko | 478 ms |
