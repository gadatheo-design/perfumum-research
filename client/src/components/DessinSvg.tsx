/**
 * Lots R4 et X1 : ce qu'il faut autour d'une figure du site : l'insérer, mesurer sa place, lire les
 * variables du thème, télécharger un export. Le dessin lui-même est dans shared/dessin/.
 */
import { useEffect, useState } from "react";
import { VARIABLES_DU_DESSIN } from "@shared/dessin";

const LARGEUR_PAR_DEFAUT = 720;

export const pluriel = (k: number, un: string, plusieurs = `${un}s`) => `${k} ${k > 1 ? plusieurs : un}`;

export function telecharger(nom: string, type: string, contenu: string) {
  const url = URL.createObjectURL(new Blob([contenu], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = nom;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Les variables du thème, telles que la page les calcule (thème clair ou sombre). */
export function variablesResolues(): Record<string, string> {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(VARIABLES_DU_DESSIN.map(v => [v, style.getPropertyValue(v).trim()]));
}

/** La largeur du conteneur, suivie. */
export function useLargeur(ref: React.RefObject<HTMLElement | null>): number {
  const [largeur, setLargeur] = useState(LARGEUR_PAR_DEFAUT);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const mesurer = () => setLargeur(Math.round(el.clientWidth) || LARGEUR_PAR_DEFAUT);
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, [ref]);
  return largeur;
}

export function DessinSvg({ svg, className, etiquette }: { svg: string; className?: string; etiquette?: string }) {
  // Le SVG vient de la grammaire du site (shared/dessin/), qui échappe chaque texte.
  return <div className={className} data-dessin={etiquette} dangerouslySetInnerHTML={{ __html: svg }} />;
}
