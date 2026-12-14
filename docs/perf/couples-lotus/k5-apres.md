## perfumum_echelle_test : plant_molecules = 157 420 couples

- dont « LOTUS (Wikidata) » : 125 936 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 791 (3000 couples) ; la molécule : 1 (3134 plantes) ;
- 856 appels ordinaires, 265 appels sur ces deux entités ;
- au-dessus de 2 Mo : aucune ;
- en échec : aucun.

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plants.getEndangered` | aucun | 1,47 Mo | 224 ms |
| `crossLinks.getSimilarMolecules` | limit=100000 | 1,46 Mo | 159 ms |
| `network.getMoleculePlantTerroirNetwork` | aucun | 1,38 Mo | 104 ms |
| `advancedSearch.moleculesByPlant` | minimal | 1,37 Mo | 54 ms |
| `bibliography.exportBibTeX` | aucun | 1,35 Mo | 34 ms |
| `moleculeScientificData.getWithCas` | limit=500 | 1,32 Mo | 72 ms |
| `molecules.listPage` | limit=500 | 1,31 Mo | 67 ms |
| `parcoursOlfactif.getMoleculesWithFilters` | limit=500 | 1,31 Mo | 68 ms |
| `advancedSearch.rawMaterialsByMolecule` | minimal | 1,23 Mo | 42 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1505 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plants.getFamilyStats` | aucun | 128 Ko | 6659 ms |
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 2092 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 2074 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 1554 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1505 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 1,23 Mo | 1382 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 41 Ko | 1312 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 1063 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 721 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 653 ms |
| `networkGraph.getFullNetworkData` | aucun | 731 Ko | 482 ms |
| `correlations.getCorrelationStats` | aucun | 0 Ko | 274 ms |
| `correlations.getTopFamilies` | aucun | 0 Ko | 269 ms |
| `molecules.getGlobalStats` | aucun | 254 Ko | 151 ms |
| `molecules.getRecetteAuditStats` | aucun | 191 Ko | 139 ms |
