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
export const REPONSES_LOURDES_CONNUES: Record<string, string> = {};

/** Pages de liste qui chargent plus de 500 Ko au premier affichage, avec l'étape qui la corrige. */
export const PAGES_LOURDES_CONNUES: Record<string, string> = {
};
