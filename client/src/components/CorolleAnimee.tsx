/**
 * Lot X2 : la corolle, montée dans la page. Ce composant ne dessine rien : il donne la chaîne de
 * `dessinerCorolle` au lecteur de transitions (client/src/lib/lecteurDeLaCorolle.ts), qui joue le
 * mouvement de continuité puis remplace le document par cette chaîne. Au repos, il pose la visée
 * (un fragment de shared/dessin/) et fait pâlir par des classes ; le style reste dans shared/dessin/.
 */
import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from "react";
import type { ImageDeLaCorolle, SceneDeLaCorolle } from "@shared/dessin";
import { LecteurDeLaCorolle } from "@/lib/lecteurDeLaCorolle";

export interface PoigneeDeLaCorolle {
  /** Le départ vers un autre centre : `fin` navigue, une fois. */
  partir(cle: string, duree: number, fin: () => void): void;
  element(): HTMLDivElement | null;
}

interface Proprietes {
  svg: string;
  scene: SceneDeLaCorolle;
  mouvement: boolean;
  /** La durée du mouvement vers cette scène, en millisecondes. */
  duree: number;
  /** L'arrivée d'un changement de centre : l'image d'où partir, et le point à effacer. */
  depart?: ImageDeLaCorolle | null;
  fantome?: string | null;
  /** Lot X2c : appelé chaque fois qu'un dessin est monté, avant que son arrivée ne se décide ; à l'arrivée sur une fiche, il le place en haut de l'écran (sans effet après un geste du lecteur, ou passé huit secondes). */
  auMontage?: () => void;
  /** Le fragment de `dessinerLaVisee`, posé au repos. */
  visee: string;
  /** Les marques qui restent claires ; null : rien ne pâlit. */
  clairs: ReadonlySet<string> | null;
  etiquette: string;
}

/** Ce qui pâlit avec une marque : elle, son trait, sa pointe, son nom en marge et son filet. */
const ATTRIBUTS_D_UNE_MARQUE = ["data-marque", "data-trait", "data-pointe", "data-nom", "data-filet"] as const;

/** Pose ou retire une classe, sans laisser d'attribut vide : au repos, le document reste celui de la fonction pure. */
export function classer(e: Element, classe: string, oui: boolean) {
  if (e.classList.contains(classe) === oui) return;
  e.classList.toggle(classe, oui);
  if (!e.classList.length) e.removeAttribute("class");
}

function palir(racine: Element, clairs: ReadonlySet<string> | null) {
  for (const attribut of ATTRIBUTS_D_UNE_MARQUE)
    for (const e of Array.from(racine.querySelectorAll(`[${attribut}]`))) classer(e, "pale", clairs !== null && !clairs.has(e.getAttribute(attribut)!));
}

/** Le dessin est-il à l'écran, ou va-t-il y être dès qu'il sera monté ? */
function aLEcran(el: HTMLElement, hauteur: number): boolean {
  const r = el.getBoundingClientRect();
  return r.top < window.innerHeight && r.top + Math.max(r.height, hauteur) > 0;
}

export const CorolleAnimee = forwardRef<PoigneeDeLaCorolle, Proprietes>(function CorolleAnimee({ svg, scene, mouvement, duree, depart, fantome, auMontage, visee, clairs, etiquette }, ref) {
  const hote = useRef<HTMLDivElement | null>(null);
  const lecteur = useRef<LecteurDeLaCorolle | null>(null);
  // Un mouvement vient de finir : la visée se repose sur le document de la nouvelle scène.
  const [repos, setRepos] = useState(0);
  const dernier = useRef({ scene, mouvement, duree, depart, fantome });
  dernier.current = { scene, mouvement, duree, depart, fantome };

  useLayoutEffect(() => {
    const el = hote.current;
    if (!el) return;
    // Avant de décider si l'arrivée se joue, et à chaque dessin monté ensuite : sur un écran étroit, le dessin est
    // refait à la largeur mesurée, et ses boutons de catégorie viennent au-dessus de lui.
    auMontage?.();
    const l = (lecteur.current ??= new LecteurDeLaCorolle(el));
    const o = dernier.current;
    // Le voyage d'arrivée ne se joue que si le dessin est à l'écran quand sa lecture arrive.
    const voyage = o.depart && aLEcran(el, o.scene.geometrie.hauteur) ? o.depart : null;
    let synchrone = true;
    l.montrer(svg, o.scene, { mouvement: o.mouvement, duree: o.duree, depart: voyage, fantome: voyage ? o.fantome : null, fin: () => !synchrone && setRepos(x => x + 1) });
    synchrone = false;
  }, [svg]);

  useLayoutEffect(() => {
    const racine = hote.current?.querySelector("svg");
    if (!racine) return;
    const l = lecteur.current;
    if (!l?.enMouvement && !l?.enDepart) {
      const dessus = racine.querySelector("g[data-visee]");
      if (dessus) dessus.innerHTML = visee;
    }
    palir(racine, clairs);
  }, [svg, visee, clairs, repos]);

  useEffect(
    () => () => {
      lecteur.current?.detruire();
      lecteur.current = null;
    },
    []
  );

  useImperativeHandle(
    ref,
    () => ({
      partir: (cle, d, fin) => (lecteur.current ? lecteur.current.partir(cle, d, fin) : fin()),
      element: () => hote.current,
    }),
    []
  );

  // Le SVG vient de la grammaire du site (shared/dessin/), qui échappe chaque texte ; c'est le lecteur qui le monte.
  return <div ref={hote} data-dessin={etiquette} data-corolle={`${scene.centre.type}:${scene.centre.id}`} />;
});
