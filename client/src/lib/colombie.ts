/**
 * Gamme Colombie : de la recette de la liste à sa fiche.
 *
 * La liste (`ColombieLine`) numérote ses huit recettes de 1 à 8 et les nomme
 * « Colombie I » à « Colombie VIII ». La fiche (`RecetteColombie`, servie à
 * `/gammes/colombie/recette/:id`) range les mêmes huit recettes, avec le même
 * numéro et le même nom, sous une clé tirée du nom : « colombie-i » à
 * « colombie-viii ». La clé se déduit donc du nom, sans table de plus ;
 * `server/liens-morts.test.ts` vérifie que les deux fichiers s'accordent.
 */
export function cleDeRecetteColombie(nom: string): string {
  return nom.trim().toLowerCase().replace(/\s+/g, "-");
}
