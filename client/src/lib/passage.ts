/**
 * Lot X2 : ce que la page retient entre le départ d'un centre et l'arrivée au suivant, pour que la
 * marque de l'ancien centre reparte d'où le regard l'a laissée. En mémoire vive seulement : ni dans
 * l'adresse, ni dans le fil d'enquête, ni dans le navigateur.
 *
 * Un retour du navigateur, un lien direct ou un changement de rendu ne passent pas par ici : pas de
 * voyage.
 */
import { passageValable, type Passage } from "@shared/dessin";

let retenu: Passage | null = null;

/** Au départ : d'où l'on vient, où l'on va, la place de la marque choisie, l'heure. */
export function retenirLePassage(passage: Passage | null): void {
  retenu = passage;
}

/** À l'arrivée : le passage qui vise ce centre, s'il a moins de huit secondes. La lecture ne l'efface pas. */
export function passageVers(centre: { type: string; id: number | string }, maintenant = Date.now()): Passage | null {
  return passageValable(retenu, centre, maintenant) ? retenu : null;
}

/** Un passage ne sert qu'une fois. */
export function oublierLePassage(): void {
  retenu = null;
}
