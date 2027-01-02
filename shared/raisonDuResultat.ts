/**
 * Lot S2 : pourquoi une ligne est un résultat, quand son nom affiché ne porte pas le mot cherché.
 */
export interface RaisonDuResultat {
  /** Le champ qui porte le mot : « synonyme », « nom anglais », « famille »… */
  champ: string;
  /** Le synonyme même, tel qu'il est écrit. */
  synonyme?: string;
  /** Ce qui a fait trouver la ligne quand ce n'est pas la saisie entière : un terme du dictionnaire, ou un de ses mots. */
  terme?: string;
}

export function direLaRaison({ champ, synonyme, terme }: RaisonDuResultat): string {
  const ou = synonyme ? `${champ} : ${synonyme}` : champ;
  if (!terme) return ou;
  return champ === "nom" ? `par le terme « ${terme} »` : `par le terme « ${terme} » (${ou})`;
}
