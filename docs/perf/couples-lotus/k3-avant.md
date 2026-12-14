## perfumum_echelle_test : plant_molecules = 94 452 couples

_Mesure « avant » : code de 864e64a4, avant le correctif. L'outil y écrivait « molécule 1 » pour l'appel de `plants.getMolecules` qui portait sur la plante 1 ; corrigé depuis (369faa67)._

- dont « LOTUS (Wikidata) » : 62 968 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 791 (2485 couples) ; la molécule : 1 (2334 plantes) ;
- 849 appels ordinaires, 303 appels sur ces deux entités ;
- au-dessus de 2 Mo : `molecules.getPlantsByMolecule` (minimal, 4,34 Mo), `network.getMoleculePlantsWithPercentages` (minimal, 4,46 Mo), `network.getPlantMoleculesWithPercentages` (minimal, 2,57 Mo), `plantMoleculeLinks.getByMolecule` (minimal, 4,34 Mo), `plantMoleculeLinks.getByPlant` (minimal, 2,65 Mo), `plantStatistics.getPlantMoleculesWithIfra` (minimal, 2,77 Mo), `plantVarieties.getWithMolecules` (minimal, 2,75 Mo), `plants.getMolecules` (minimal, 2,65 Mo), `molecules.getPlantsByMolecule` (molécule 1, 4,34 Mo), `network.getMoleculePlantsWithPercentages` (molécule 1, 4,46 Mo), `network.getPlantMoleculesWithPercentages` (plante 791, 7,31 Mo), `plantMoleculeLinks.getByMolecule` (molécule 1, 4,34 Mo), `plantMoleculeLinks.getByPlant` (plante 791, 7,56 Mo), `plantStatistics.getPlantMoleculesWithIfra` (plante 791, 7,54 Mo), `plants.getMolecules` (plante 791, 7,56 Mo), `plants.getMolecules` (molécule 1, 2,65 Mo) ;
- en échec : `tabacs.getWithMolecules` (plante 791 : INTERNAL_SERVER_ERROR Cannot read properties of undefined (reading 'length') ← Cannot read properties of undefined (reading 'length')).

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plantMoleculeLinks.getByPlant` | plante 791 | 7,56 Mo | 263 ms |
| `plants.getMolecules` | plante 791 | 7,56 Mo | 301 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 791 | 7,54 Mo | 738 ms |
| `network.getPlantMoleculesWithPercentages` | plante 791 | 7,31 Mo | 262 ms |
| `network.getMoleculePlantsWithPercentages` | minimal | 4,46 Mo | 166 ms |
| `network.getMoleculePlantsWithPercentages` | molécule 1 | 4,46 Mo | 205 ms |
| `molecules.getPlantsByMolecule` | minimal | 4,34 Mo | 181 ms |
| `plantMoleculeLinks.getByMolecule` | minimal | 4,34 Mo | 176 ms |
| `molecules.getPlantsByMolecule` | molécule 1 | 4,34 Mo | 193 ms |
| `plantMoleculeLinks.getByMolecule` | molécule 1 | 4,34 Mo | 194 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plants.getFamilyStats` | aucun | 128 Ko | 6921 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,99 Mo | 6663 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 1,99 Mo | 6439 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 1292 ms |
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 1264 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 1162 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 988 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | plante 791 | 7,54 Mo | 738 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 114 Ko | 720 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 663 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 523 ms |
| `networkGraph.getFullNetworkData` | aucun | 686 Ko | 395 ms |
| `plantStatistics.getPlantMoleculesWithIfra` | minimal | 2,77 Mo | 268 ms |
| `network.getPlantMoleculesWithPercentages` | plante 791 | 7,31 Mo | 262 ms |
| `network.getMoleculePlantsWithPercentages` | molécule 1 | 4,46 Mo | 205 ms |
