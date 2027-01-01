/**
 * Lot X2b : sur une fiche, l'explorateur est loin sous le haut de la page. Quand on y arrive par
 * « Mettre au centre », son cadre vient en haut de l'écran : d'un coup, sans défilement animé, et au
 * même endroit que le mouvement soit allumé ou éteint.
 *
 * Deux images d'attente d'abord, comme `montrerLaListe` : la fiche suivante vient de remplacer la
 * précédente, et la page doit avoir pris sa hauteur. La marge (`scroll-margin-top` du cadre) le garde
 * sous l'en-tête et sous la barre du fil d'Ariane.
 *
 * Puis une garde courte. La fiche finit de se charger : ses sections du dessus grandissent, son contenu
 * entre en glissant de quelques pixels sans changer la hauteur de la page, et le navigateur compense
 * lui-même une partie de ces écarts. Relevé dans Chromium : sans garde, le cadre finit de 7 à 13 px
 * trop haut, sous la barre du fil d'Ariane. Tant que le cadre quitte sa place, il y est remis, image
 * par image, pendant deux secondes et demie au plus.
 *
 * Dès que le lecteur reprend la main (molette, doigt, clic, clavier), plus rien ne se place. Seuls ses
 * gestes le disent : un défilement de la page ne distingue pas le lecteur du navigateur qui compense.
 */
export const IMAGES_D_ATTENTE = 2;
export const GARDE_DU_PLACEMENT = 2500;
const GESTES = ["wheel", "touchstart", "pointerdown", "mousedown", "keydown"] as const;
/** Un demi-pixel : en deçà, le cadre est à sa place. */
const TOLERANCE = 0.5;

export interface SuiviDeLArrivee {
  /** Le cadre est en haut de l'écran. */
  place: () => void;
  /** Le lecteur a repris la main : plus rien ne se place, et le focus ne lui est pas pris. */
  geste: () => void;
}

/** Place le cadre en haut de l'écran, puis le garde. Rend de quoi tout arrêter. */
export function placerALArrivee(cadre: () => HTMLElement | null, suivi: SuiviDeLArrivee): () => void {
  let image = 0;
  let fin = 0;
  let ecoute = true;
  let haut = 0;
  const placer = (el: HTMLElement) => {
    el.scrollIntoView({ block: "start", inline: "nearest", behavior: "instant" });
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
      const el = cadre();
      if (!el) return;
      if (Math.abs(el.getBoundingClientRect().top - haut) > TOLERANCE) placer(el);
      garder();
    });
  };
  const attendre = (reste: number) => {
    image = requestAnimationFrame(() => {
      if (reste > 1) return attendre(reste - 1);
      const el = cadre();
      if (el) placer(el);
      suivi.place();
      if (!el) return;
      fin = window.setTimeout(() => cancelAnimationFrame(image), GARDE_DU_PLACEMENT);
      garder();
    });
  };
  for (const g of GESTES) window.addEventListener(g, auGeste, { capture: true, passive: true });
  attendre(IMAGES_D_ATTENTE);
  return arreter;
}
