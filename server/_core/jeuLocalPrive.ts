/**
 * Lot X1 : le jeu local privé (`JEU_LOCAL_PRIVE=/chemin/formes.json`), des formes que Ted dépose sur le
 * site d'essai. Lu une fois, au démarrage, gardé en mémoire ; jamais écrit, ni en base ni ailleurs.
 *
 * Il n'est servi que sur un site d'essai (`SITE_LECTURE_SEULE=1`) : posée par erreur sur le site public,
 * la variable ne publie rien. Un fichier mal formé est refusé en entier ; le journal dit le rang et le
 * champ, jamais une valeur.
 */
import { readFileSync } from "node:fs";
import { lireJeuPrive, pourComparer, porteLaGraphie, type FormePrivee } from "../../shared/formes";
import { siteEnLectureSeule } from "./lectureSeule";

let lu: { chemin: string; formes: FormePrivee[] } | null = null;

/** Lit le fichier s'il ne l'a pas été. Un refus laisse le site sans jeu privé, et le dit au journal. */
export function formesPrivees(): readonly FormePrivee[] {
  const chemin = process.env.JEU_LOCAL_PRIVE?.trim();
  if (!chemin) return [];
  if (!siteEnLectureSeule()) return [];
  if (lu?.chemin !== chemin) {
    let formes: FormePrivee[] = [];
    try {
      formes = lireJeuPrive(readFileSync(chemin, "utf8"));
      console.log(`[Jeu local privé] ${formes.length} forme(s) lue(s), non publiée(s).`);
    } catch (erreur) {
      const code = (erreur as { code?: string }).code;
      console.error(`[Jeu local privé] ${code ? `fichier illisible (${code})` : (erreur as Error).message} Aucune forme n'est servie.`);
    }
    lu = { chemin, formes };
  }
  return lu.formes;
}

/** Au démarrage : lit le fichier, ou dit pourquoi il ne l'est pas. */
export function annoncerLeJeuPrive(): void {
  if (process.env.JEU_LOCAL_PRIVE?.trim() && !siteEnLectureSeule()) console.warn("[Jeu local privé] JEU_LOCAL_PRIVE est ignorée sans SITE_LECTURE_SEULE=1.");
  formesPrivees();
}

export const formesPriveesDe = (type: string, id: number): FormePrivee[] => formesPrivees().filter(f => f.cible?.type === type && f.cible.id === id);

/** Les formes dont la graphie, la translittération ou le sens porte ce qui est cherché. */
export const chercherDansLeJeuPrive = (q: string): FormePrivee[] => {
  const exacte = pourComparer(q);
  return formesPrivees()
    .filter(f => [f.graphie, f.translitteration, f.sens].some(t => porteLaGraphie(t, q)))
    .sort((a, b) => Number(pourComparer(b.graphie) === exacte) - Number(pourComparer(a.graphie) === exacte));
};
