/**
 * Dépassements connus (lot P) : ce qui pesait trop lourd avant les
 * correctifs, mesuré le 10.12 sur la base de test à l'échelle
 * (docs/perf/reponses-publiques.tsv, docs/perf/pages-publiques.tsv).
 *
 * Ces deux listes ne peuvent que raccourcir :
 *   - une réponse ou une page qui dépasse sans y figurer fait échouer le test ;
 *   - une entrée qui ne dépasse plus le fait échouer aussi, jusqu'à ce qu'on
 *     la retire.
 * On n'y ajoute rien. À la fin du lot, elles sont vides.
 */

/** Procédures publiques de lecture dont une réponse dépasse 2 Mo, avec l'étape qui la corrige. */
export const REPONSES_LOURDES_CONNUES: Record<string, string> = {
  "network.getRelationships": "étape 5",
  "molecules.search": "étape 5 : limite non bornée",
  "molecules.getSimilar": "étape 5 : limite non bornée",
  "parcoursOlfactif.getPlantsWithFilters": "étape 3 (Parcours olfactif)",
  "plantStatistics.searchByMolecule": "étape 5",
  "plants.getWithGPS": "étape 5",
  "plants.getWithImages": "étape 5",
  "plants.list": "étape 3 (Plantes)",
  "plantsConservation.listThreatened": "étape 3 (Conservation)",
  "sustainableAlternatives.listThreatenedWithAlternatives": "étape 5",
  "recettes.getAllWithMolecules": "étape 5",
  "recommendations.similarMolecules": "étape 5 : limite non bornée",
};

/** Pages de liste qui chargent plus de 500 Ko au premier affichage, avec l'étape qui la corrige. */
export const PAGES_LOURDES_CONNUES: Record<string, string> = {
  "/molecules": "étape 3 (Molécules)",
  "/plantes": "étape 3 (Plantes)",
  "/conservation": "étape 3 (Conservation)",
  "/parcours-olfactif": "étape 3 (Parcours olfactif)",
};
