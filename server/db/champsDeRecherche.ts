/**
 * Lot S2 : ce que les deux recherches générales fouillent d'une molécule, d'une plante et d'une recette.
 * `quickSearch` (l'en-tête) et `globalSearch` lisent cette liste, et elle seule ; un champ de plus s'ajoute
 * ici. Le nom d'abord. Le libellé est ce qu'un résultat affiche quand son nom ne porte pas le mot.
 */
export interface ChampFouille {
  /** La colonne, telle que la base la nomme. */
  colonne: string;
  libelle: string;
  /** Une liste JSON de noms : le résultat donne celui qui porte le mot. */
  liste?: true;
}
export interface TypeFouille {
  table: string;
  /** Combien de champs, en tête, sont des noms : trois lettres y trouvent un début de mot. */
  noms: number;
  champs: readonly ChampFouille[];
}

export const TYPES_FOUILLES = {
  molecules: {
    table: "molecules",
    noms: 1,
    champs: [
      { colonne: "name", libelle: "nom" },
      { colonne: "name_en", libelle: "nom anglais" },
      { colonne: "iupac_name", libelle: "nom IUPAC" },
      { colonne: "cas_number", libelle: "numéro CAS" },
      { colonne: "pubchem_synonyms", libelle: "synonyme", liste: true },
      { colonne: "family", libelle: "famille" },
      { colonne: "olfactiveProfile", libelle: "profil olfactif" },
    ],
  },
  plants: {
    table: "plants",
    noms: 2,
    champs: [
      { colonne: "name", libelle: "nom" },
      { colonne: "latin_name", libelle: "nom latin" },
      { colonne: "synonyms", libelle: "synonyme", liste: true },
      { colonne: "family", libelle: "famille" },
    ],
  },
  recettes: {
    table: "recettes",
    noms: 1,
    champs: [
      { colonne: "name", libelle: "nom" },
      { colonne: "description", libelle: "description" },
      { colonne: "category", libelle: "catégorie" },
      { colonne: "formula", libelle: "formule" },
    ],
  },
} as const satisfies Record<string, TypeFouille>;
export type NomDeType = keyof typeof TYPES_FOUILLES;
