/**
 * Lot N4 : le type d'une synergie entre deux molécules (`molecule_synergies.type`).
 *
 * Les deux tables qui portaient la même relation (`terpene_synergies` et `molecule_synergies`)
 * n'en font plus qu'une : `molecule_synergies`. Une synergie reprise de `terpene_synergies` n'a
 * pas de type (colonne facultative depuis le lot N4a) : le serveur rend alors `null`, et une page
 * écrit « type non précisé ». La note de compatibilité de `terpene_synergies` (0 à 100, rouge,
 * jaune, vert, sans source) n'est gardée que dans l'archive : elle n'est plus lue ni montrée, et
 * aucun type ne se déduit d'une note.
 */

export const TYPES_SYNERGIE = [
  "potentialisation",
  "stabilisation",
  "transformation",
  "masquage",
  "neutralisation",
] as const;

export type TypeSynergie = (typeof TYPES_SYNERGIE)[number];

/** Ce qu'une page écrit pour une synergie sans type. */
export const TYPE_NON_PRECISE = "type non précisé";

/**
 * Clé d'une synergie sans type, pour un filtre ou un compte par type (une liste déroulante refuse
 * une valeur vide). Ce n'est jamais une valeur de la base.
 */
export const CLE_TYPE_NON_PRECISE = "non_precise";

/** La clé de filtre ou de compte d'une synergie : son type, ou `CLE_TYPE_NON_PRECISE`. */
export function cleTypeSynergie(type: string | null | undefined): string {
  return type ? type : CLE_TYPE_NON_PRECISE;
}

/** Le libellé d'un type (ou de sa clé) : « Potentialisation »…, ou « type non précisé ». */
export function libelleTypeSynergie(type: string | null | undefined): string {
  if (!type || type === CLE_TYPE_NON_PRECISE) return TYPE_NON_PRECISE;
  return type.charAt(0).toUpperCase() + type.slice(1);
}
