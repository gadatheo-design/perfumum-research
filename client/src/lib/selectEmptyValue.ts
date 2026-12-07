/**
 * Entrée « Tous », « Aucun » ou « Ignorer » d'une liste déroulante.
 *
 * Radix refuse `<Select.Item value="">` : la valeur vide lui sert à vider la
 * sélection, et la page plante dès que la liste se rend. L'entrée reçoit
 * donc une valeur sentinelle, et l'état de la page garde "" quand rien n'est
 * choisi :
 *
 *   <Select value={toSelectValue(filtre)} onValueChange={v => setFiltre(fromSelectValue(v))}>
 *     <SelectItem value={EMPTY_SELECT_VALUE}>Tous</SelectItem>
 *
 * server/select-item-vide.test.ts veille à ce qu'aucune valeur vide ne revienne.
 */
export const EMPTY_SELECT_VALUE = "__aucune-valeur__";

/** État de la page (vide = rien de choisi) → valeur donnée à la liste. */
export function toSelectValue(value: string | null | undefined): string {
  return value ? value : EMPTY_SELECT_VALUE;
}

/** Valeur choisie dans la liste → état de la page ("" pour l'entrée « Tous »). */
export function fromSelectValue(value: string): string {
  return value === EMPTY_SELECT_VALUE ? "" : value;
}
