## perfumum_echelle_test : plant_molecules = 94 452 couples

- dont « LOTUS (Wikidata) » : 62 968 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 791 (2485 couples) ; la molécule : 1 (2334 plantes) ;
- 856 appels ordinaires, 265 appels sur ces deux entités ;
- au-dessus de 2 Mo : aucune ;
- en échec : aucun.

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `crossLinks.getSimilarMolecules` | limit=100000 | 1,46 Mo | 149 ms |
| `network.getMoleculePlantTerroirNetwork` | aucun | 1,38 Mo | 97 ms |
| `advancedSearch.moleculesByPlant` | minimal | 1,37 Mo | 54 ms |
| `bibliography.exportBibTeX` | aucun | 1,35 Mo | 39 ms |
| `moleculeScientificData.getWithCas` | limit=500 | 1,32 Mo | 72 ms |
| `molecules.listPage` | limit=500 | 1,31 Mo | 70 ms |
| `parcoursOlfactif.getMoleculesWithFilters` | limit=500 | 1,31 Mo | 63 ms |
| `advancedSearch.rawMaterialsByMolecule` | minimal | 1,23 Mo | 43 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1549 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 1,23 Mo | 1328 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plants.getFamilyStats` | aucun | 128 Ko | 6798 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1549 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 1,23 Mo | 1328 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 1230 ms |
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 1212 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 1016 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 925 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 114 Ko | 721 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 705 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 505 ms |
| `networkGraph.getFullNetworkData` | aucun | 686 Ko | 454 ms |
| `correlations.getCorrelationStats` | aucun | 0 Ko | 168 ms |
| `correlations.getTopFamilies` | aucun | 0 Ko | 162 ms |
| `visualizations.getPropertyCorrelation` | minimal | 522 Ko | 154 ms |
| `molecules.getGlobalStats` | aucun | 254 Ko | 144 ms |
