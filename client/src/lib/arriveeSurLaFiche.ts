import { AGE_MAX_D_UN_PASSAGE } from "@shared/dessin/corolleVue";

/**
 * Lots X2b et X2c : sur une fiche, l'explorateur est loin sous le haut de la page. Quand on y arrive par
 * « Mettre au centre », le dessin vient en haut de l'écran : d'un coup, sans défilement animé, et au
 * même endroit que le mouvement soit allumé ou éteint.
 *
 * Le dessin, et non le cadre de l'explorateur (lot X2c, décision de Ted) : dans ce cadre, le dessin
 * commence sous la question, les rendus, les catégories et les réglages, et restait sous l'écran d'un
 * téléphone. Tant que la lecture n'est pas arrivée, il n'y a pas encore de dessin : c'est l'attente
 * dessinée qui vient en haut, ou à défaut le cadre de l'explorateur (`cibleDeLArrivee`).
 *
 * Deux images d'attente d'abord, comme `montrerLaListe` : la fiche suivante vient de remplacer la
 * précédente, et la page doit avoir pris sa hauteur. La marge (`scroll-margin-top`) garde ce qui est
 * placé sous l'en-tête et sous la barre du fil d'Ariane.
 *
 * Puis une garde courte. La fiche finit de se charger : ses sections du dessus grandissent, son contenu
 * entre en glissant de quelques pixels sans changer la hauteur de la page, et le navigateur compense
 * lui-même une partie de ces écarts. Relevé dans Chromium : sans garde, le cadre finit de 7 à 13 px
 * trop haut, sous la barre du fil d'Ariane. Tant que ce qui est placé quitte sa place, il y est remis,
 * image par image, pendant deux secondes et demie au plus.
 *
 * Quand le dessin est monté, il se place lui-même (`replacer`), avant de décider si son arrivée se
 * joue : elle ne se joue que s'il est à l'écran. La garde repart alors pour deux secondes et demie.
 * Passé l'âge d'un passage (huit secondes), plus rien ne se place.
 *
 * Dès que le lecteur reprend la main (molette, doigt, clic, clavier), plus rien ne se place. Seuls ses
 * gestes le disent : un défilement de la page ne distingue pas le lecteur du navigateur qui compense.
 *
 * Lot X2d : le lien « Voir ses relations », en haut de la fiche, et une adresse qui finit par
 * « #explorer-les-relations » placent la page de la même façon, au même endroit. Il n'y a pas de passage :
 * ni attente dessinée, ni voyage ; le cadre de l'explorateur tant que la lecture n'est pas arrivée, puis
 * le cadre du dessin.
 */
export const IMAGES_D_ATTENTE = 2;
export const GARDE_DU_PLACEMENT = 2500;
const GESTES = ["wheel", "touchstart", "pointerdown", "mousedown", "keydown"] as const;
/** Un demi-pixel : en deçà, ce qui est placé est à sa place. */
const TOLERANCE = 0.5;

export interface SuiviDeLArrivee {
  /** Le premier placement est fait. */
  place: () => void;
  /** Le lecteur a repris la main : plus rien ne se place, et le focus ne lui est pas pris. */
  geste: () => void;
}

export interface Placement {
  /** Le dessin vient d'être monté : il vient en haut de l'écran, tout de suite. Sans effet avant le premier placement, après un geste, ou passé huit secondes. */
  replacer: () => void;
  arreter: () => void;
}

/**
 * Ce qui vient en haut de l'écran : le cadre du dessin (la corolle, ou les anneaux d'un centre qui les garde) ;
 * en l'attendant, l'attente dessinée ; à défaut, le cadre de l'explorateur.
 */
const CIBLES = ["[data-cadre-de-la-corolle]", "[data-cadre-des-anneaux]", "[data-attente-de-la-corolle]"] as const;
export function cibleDeLArrivee(cadre: HTMLElement | null): HTMLElement | null {
  for (const c of CIBLES) {
    const el = cadre?.querySelector<HTMLElement>(c);
    if (el) return el;
  }
  return cadre;
}

/**
 * Place la cible en haut de l'écran, puis la garde. Rend de quoi replacer quand le dessin arrive, et de quoi tout arrêter.
 * `images` : les images d'attente avant le premier placement ; aucune pour le lien « Voir ses relations »
 * (lot X2d), cliqué dans une page déjà posée : la page se place dans le geste même.
 */
export function placerALArrivee(cible: () => HTMLElement | null, suivi: SuiviDeLArrivee, images = IMAGES_D_ATTENTE): Placement {
  const debut = performance.now();
  let image = 0;
  let fin = 0;
  let ecoute = true;
  let pose = false;
  let place: HTMLElement | null = null;
  let haut = 0;
  const placer = (el: HTMLElement) => {
    el.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
    place = el;
    haut = el.getBoundingClientRect().top;
  };
  const arreter = () => {
    cancelAnimationFrame(image);
    window.clearTimeout(fin);
    if (ecoute) for (const g of GESTES) window.removeEventListener(g, auGeste, true);
    ecoute = false;
  };
  const auGeste = () => {
    arreter();
    suivi.geste();
  };
  const garder = () => {
    image = requestAnimationFrame(() => {
      const el = cible();
      if (!el) return;
      if (el !== place || Math.abs(el.getBoundingClientRect().top - haut) > TOLERANCE) placer(el);
      garder();
    });
  };
  const lancerLaGarde = () => {
    cancelAnimationFrame(image);
    window.clearTimeout(fin);
    fin = window.setTimeout(() => cancelAnimationFrame(image), GARDE_DU_PLACEMENT);
    garder();
  };
  const premier = () => {
    const el = cible();
    if (el) placer(el);
    pose = true;
    suivi.place();
    if (el) lancerLaGarde();
  };
  const attendre = (reste: number) => {
    image = requestAnimationFrame(() => (reste > 1 ? attendre(reste - 1) : premier()));
  };
  for (const g of GESTES) window.addEventListener(g, auGeste, { capture: true, passive: true });
  if (images > 0) attendre(images);
  else premier();
  return {
    replacer: () => {
      if (!pose || !ecoute || performance.now() - debut > AGE_MAX_D_UN_PASSAGE) return;
      const el = cible();
      if (!el) return;
      placer(el);
      lancerLaGarde();
    },
    arreter,
  };
}
