/**
 * Le rôle d'un couple plante–molécule (plant_molecules.role), tel que les pages l'affichent.
 *
 * Lot N3d, C8 : un couple venu d'une source sur la pyrolyse porte le rôle « fumée ». Il dit ce
 * qu'une source a trouvé dans la fumée de la plante (combustion, pyrolyse), pas dans la plante :
 * les pages de composition le montrent à part, sous son libellé, après les autres couples
 * (`server/db/couplesParPages.ts` les range ainsi).
 */
export const ROLE_FUMEE = "fumée" as const;
export const LIBELLE_FUMEE = "Dans sa fumée, selon la source";
/** Sous l'intertitre des couples « fumée ». */
export const EXPLICATION_FUMEE = "Molécules relevées dans la fumée de la plante (pyrolyse, combustion) par la source citée, pas dans la plante elle-même.";

const LIBELLES: Record<string, string> = {
  majeur: "Majeur",
  secondaire: "Secondaire",
  trace: "Trace",
  variable: "Variable",
  [ROLE_FUMEE]: LIBELLE_FUMEE,
};

export function estDansLaFumee(role: string | null | undefined): boolean {
  return role === ROLE_FUMEE;
}

/** Le libellé d'un rôle ; null sans rôle ; une valeur inconnue telle quelle. */
export function libelleDuRole(role: string | null | undefined): string | null {
  if (!role) return null;
  return LIBELLES[role] ?? role;
}

/** L'indice du premier couple « fumée » d'une liste rangée (-1 s'il n'y en a pas) : là où l'intertitre se place. */
export function premierDansLaFumee(couples: ReadonlyArray<{ role?: string | null }> | null | undefined): number {
  return couples ? couples.findIndex(c => estDansLaFumee(c.role)) : -1;
}
