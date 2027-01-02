/**
 * Lot X2d : le lien « Voir ses relations », en haut d'une fiche plante ou molécule, mène au cadre
 * « Explorer les relations », qui est loin sous le haut de la page.
 *
 * Le cadre se déclare ici quand il est dans la page, avec de quoi y venir ; le lien ne paraît que s'il y
 * est, et lui demande de venir. En mémoire vive seulement : rien dans l'adresse que l'ancre du lien.
 */
import { useSyncExternalStore } from "react";

/** L'identifiant que porte le cadre : le lien est un vrai lien vers lui (`href="#explorer-les-relations"`). */
export const ANCRE_DES_RELATIONS = "explorer-les-relations";

const cadres = new Map<string, () => void>();
const ecouteurs = new Set<() => void>();
const prevenir = () => ecouteurs.forEach(f => f());
const ecouter = (f: () => void) => {
  ecouteurs.add(f);
  return () => {
    ecouteurs.delete(f);
  };
};

/** Le cadre d'un centre (« plante:12 ») est dans la page. Rend de quoi le retirer. */
export function declarerLeCadre(cle: string, venir: () => void): () => void {
  cadres.set(cle, venir);
  prevenir();
  return () => {
    if (cadres.get(cle) !== venir) return;
    cadres.delete(cle);
    prevenir();
  };
}

/** Vrai tant que le cadre de ce centre est dans la page. */
export function useCadreDesRelations(cle: string): boolean {
  return useSyncExternalStore(
    ecouter,
    () => cadres.has(cle),
    () => false
  );
}

/** Demande au cadre de venir en haut de l'écran. Faux s'il n'est pas dans la page : le lien agit alors seul. */
export function venirAuxRelations(cle: string): boolean {
  const venir = cadres.get(cle);
  if (!venir) return false;
  venir();
  return true;
}

/** L'adresse de la page finit par l'ancre du cadre. */
export const adresseVersLesRelations = (): boolean => window.location.hash === `#${ANCRE_DES_RELATIONS}`;
