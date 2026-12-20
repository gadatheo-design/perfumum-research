/**
 * Doses d'une recette (lot N4, 20.12).
 *
 * Les proportions par défaut de molecules_recettes (30 pour une molécule de
 * cœur, 15 de tête, 20 de fond, 1 sans rôle) et celles de recette_molecules
 * (100 ÷ le nombre d'ingrédients) ont été vidées par
 * deploy/nettoyage/n4-recettes.mjs : une proportion vide veut dire « dose non
 * documentée ». Ce module dit, en un seul endroit, comment la lire, l'écrire
 * et calculer avec :
 *
 *   - une dose vide n'est jamais 0 %, ni une part calculée présentée comme une
 *     dose ;
 *   - un calcul qui pondère par les doses pondère également dès qu'une dose
 *     manque, et le dit (`MESSAGE_PONDERATION_EGALE`) ;
 *   - rien n'est jamais écrit à partir d'un calcul.
 *
 * Partagé entre le serveur et les pages ; testé par server/doses-recette.test.ts.
 */

export const DOSE_NON_DOCUMENTEE = "dose non documentée";
export const MESSAGE_PONDERATION_EGALE = "doses non documentées : pondération égale";

/** Une proportion telle que la base la rend (DECIMAL en texte), ou `null` si elle est vide. */
export function lireDose(valeur: unknown): number | null {
  if (valeur === null || valeur === undefined) return null;
  if (typeof valeur === "number") return Number.isFinite(valeur) ? valeur : null;
  if (typeof valeur !== "string") return null;
  const texte = valeur.trim().replace(",", ".");
  if (texte === "") return null;
  const n = Number(texte);
  return Number.isFinite(n) ? n : null;
}

/** « 12,5 % », ou « dose non documentée ». */
export function afficherDose(valeur: unknown): string {
  const dose = lireDose(valeur);
  if (dose === null) return DOSE_NON_DOCUMENTEE;
  const arrondie = Math.round(dose * 100) / 100;
  return `${arrondie.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} %`;
}

export type Ponderation = {
  /** Un poids par dose, dans le même ordre, de somme 1 (tableau vide si aucune dose). */
  poids: number[];
  /** Vrai si une dose au moins manque : tous les poids sont égaux, et l'écran le dit. */
  egale: boolean;
};

/**
 * Poids de chaque molécule dans un calcul (radar, profil, recommandation).
 * Toutes les doses connues et de somme positive : chaque poids est la dose
 * rapportée à la somme. Sinon, poids égaux, et `egale` le signale.
 */
export function ponderer(doses: ReadonlyArray<unknown>): Ponderation {
  const n = doses.length;
  if (n === 0) return { poids: [], egale: false };
  const lues = doses.map(lireDose);
  const toutes = lues.every((d): d is number => d !== null && d >= 0);
  const somme = toutes ? (lues as number[]).reduce((s, d) => s + d, 0) : 0;
  if (!toutes || somme <= 0) {
    return { poids: lues.map(() => 1 / n), egale: true };
  }
  return { poids: (lues as number[]).map(d => d / somme), egale: false };
}

/** Une dose manque-t-elle dans cette composition ? */
export function dosesIncompletes(doses: ReadonlyArray<unknown>): boolean {
  return doses.some(d => lireDose(d) === null);
}

/**
 * Une formule saisie dans l'administration peut-elle être enregistrée ?
 * `null` si oui, sinon la raison. Toutes les doses vides : permis (doses non
 * documentées). Toutes renseignées : leur total fait 100 %. En partie : le
 * total des doses renseignées ne dépasse pas 100 %.
 */
export function verifierFormule(doses: ReadonlyArray<number | null>): string | null {
  const connues = doses.filter((d): d is number => d !== null);
  if (connues.some(d => d < 0 || d > 100)) return "Une dose est hors de 0 à 100 %";
  const total = Math.round(connues.reduce((s, d) => s + d, 0) * 100) / 100;
  if (connues.length === 0) return null;
  if (connues.length === doses.length) {
    return total === 100 ? null : "Le total des proportions doit être exactement 100 %";
  }
  return total <= 100 ? null : "Le total des doses renseignées dépasse 100 %";
}
