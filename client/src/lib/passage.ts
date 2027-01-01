/**
 * Lot X2 : ce que la page retient entre le départ d'un centre et l'arrivée au suivant, pour que la
 * marque de l'ancien centre reparte d'où le regard l'a laissée. En mémoire vive seulement : ni dans
 * l'adresse, ni dans le fil d'enquête, ni dans le navigateur.
 *
 * Lot X2b : la page retient aussi qu'on arrive par « Mettre au centre », mouvement éteint compris,
 * pour mener au dessin de la fiche suivante (client/src/lib/arriveeSurLaFiche.ts). Sans mouvement,
 * elle ne retient que le centre visé et l'heure : ni attente dessinée, ni voyage.
 *
 * Un retour du navigateur, un lien direct, « Ouvrir la fiche » ou un changement de rendu ne passent
 * pas par ici : ni voyage, ni placement. Ce qui est retenu sert une fois, huit secondes au plus. En
 * plein écran, il s'oublie dès l'arrivée. Sur une fiche, l'attente et le voyage s'oublient dès que le
 * dessin est là (`arriveeAccueillie`) ; le centre visé reste, pour la même arrivée seulement, et
 * s'oublie à l'ouverture d'un autre centre, au premier geste du lecteur, ou après huit secondes.
 */
import { arriveeValable, type Passage } from "@shared/dessin";

type Centre = { type: string; id: number | string };
/** Une arrivée par « Mettre au centre » ; `passage` est vide quand le mouvement est éteint. */
export interface Arrivee {
  vers: Centre;
  heure: number;
  passage: Passage | null;
}

let retenue: Arrivee | null = null;

/** Au départ, mouvement allumé : d'où l'on vient, où l'on va, la place de la marque choisie, l'heure. */
export function retenirLePassage(passage: Passage | null): void {
  retenue = passage ? { vers: passage.vers, heure: passage.heure, passage } : null;
}

/** Au départ, mouvement éteint : où l'on va, et l'heure. Rien de plus. */
export function retenirLArrivee(vers: Centre, heure = Date.now()): void {
  retenue = { vers: { type: vers.type, id: vers.id }, heure, passage: null };
}

/** À l'arrivée : ce qui a été retenu pour ce centre, s'il a moins de huit secondes. La lecture ne l'efface pas. */
export function arriveeVers(centre: Centre, maintenant = Date.now()): Arrivee | null {
  return arriveeValable(retenue, centre, maintenant) ? retenue : null;
}

/** À l'arrivée : le passage qui vise ce centre, s'il a moins de huit secondes. */
export function passageVers(centre: Centre, maintenant = Date.now()): Passage | null {
  return arriveeVers(centre, maintenant)?.passage ?? null;
}

/**
 * Sur une fiche, le dessin est là : l'attente et le voyage ont servi. Il ne reste que le centre visé,
 * pour replacer le cadre et lui rendre le focus si la fiche remonte sa section pendant qu'elle finit
 * de se charger.
 */
export function arriveeAccueillie(): void {
  if (retenue) retenue = { ...retenue, passage: null };
}

/** Un passage ne sert qu'une fois. */
export function oublierLePassage(): void {
  retenue = null;
}
