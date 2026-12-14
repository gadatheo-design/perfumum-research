## perfumum_echelle_test : plant_molecules = 314 840 couples

- dont « LOTUS (Wikidata) » : 283 356 ; plantes avec au moins un couple : 3782 ;
- la plante qui en porte le plus : 1 (3000 couples) ; la molécule : 1 (3678 plantes) ;
- 856 appels ordinaires, 265 appels sur ces deux entités ;
- au-dessus de 2 Mo : `plants.getEndangered` (aucun, 2,33 Mo) ;
- en échec : aucun.

Les 10 réponses les plus lourdes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `plants.getEndangered` | aucun | 2,33 Mo | 398 ms |
| `crossLinks.getSimilarMolecules` | limit=100000 | 1,46 Mo | 144 ms |
| `network.getMoleculePlantTerroirNetwork` | aucun | 1,38 Mo | 123 ms |
| `advancedSearch.moleculesByPlant` | minimal | 1,37 Mo | 52 ms |
| `bibliography.exportBibTeX` | aucun | 1,35 Mo | 38 ms |
| `moleculeScientificData.getWithCas` | limit=500 | 1,32 Mo | 70 ms |
| `molecules.listPage` | limit=500 | 1,31 Mo | 68 ms |
| `parcoursOlfactif.getMoleculesWithFilters` | limit=500 | 1,31 Mo | 74 ms |
| `advancedSearch.rawMaterialsByMolecule` | minimal | 1,23 Mo | 42 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1724 ms |

Procédures qui parcourent les couples, les plus lentes :

| Procédure | Argument | Poids | Durée |
|---|---|---|---|
| `correlations.getCrossDomainMolecules` | limit=200 | 100 Ko | 7060 ms |
| `plants.getFamilyStats` | aucun | 128 Ko | 6669 ms |
| `correlations.getCrossDomainMolecules` | aucun | 25 Ko | 6153 ms |
| `plantVarieties.getExclusiveMolecules` | aucun | 1 Ko | 2765 ms |
| `parcoursOlfactif.getStats` | aucun | 0 Ko | 2740 ms |
| `networkGraph.getFilteredNetworkData` | aucun | 1,23 Mo | 1724 ms |
| `networkGraph.getFilteredNetworkData` | showPlants=oui showTerroirs=oui showMolecules=oui showRawMaterials=oui | 1,23 Mo | 1417 ms |
| `linkingCoverage.getPlantMoleculeAuditStats` | aucun | 21 Ko | 1069 ms |
| `plantTerroirs.getNetworkStats` | aucun | 0 Ko | 971 ms |
| `molecularInteractions.getGraphData` | aucun | 99 Ko | 684 ms |
| `networkGraph.getFullNetworkData` | aucun | 815 Ko | 568 ms |
| `correlations.getCorrelationStats` | aucun | 0 Ko | 550 ms |
| `correlations.getTopFamilies` | aucun | 0 Ko | 521 ms |
| `molecules.getGlobalStats` | aucun | 254 Ko | 151 ms |
| `visualizations.getPropertyCorrelation` | minimal | 522 Ko | 148 ms |
