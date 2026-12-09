/**
 * Le fil d'Ariane de l'en-tête, d'après le plan du site (lot E, étape 7).
 *
 * La table est `client/src/config/filAriane.json`, que « pnpm fil-ariane »
 * tire de `docs/plan-du-site.tsv` : pour chaque page que le site garde, son
 * adresse canonique, son titre, et son parent — la page de sa rubrique pour
 * une page publique, le tableau de bord pour une page d'administration.
 * Elle ne se modifie pas à la main : pour changer un libellé ou un parent,
 * modifier le tableur, puis relancer la commande.
 *
 * Une adresse que le plan ne garde pas (redirigée, inconnue) n'a pas de fil :
 * aucun libellé n'est fabriqué à partir de l'adresse.
 */
import donnees from "@/config/filAriane.json";

export type PageDuFil = { adresse: string; titre: string; parent?: string };
export type SegmentDuFil = { label: string; path: string };

const pages = donnees.pages as PageDuFil[];

/** Les adresses fixes, lues d'abord : `/plantes/par-molecule` avant `/plantes/:id`. */
const fixes = new Map(pages.filter(page => !page.adresse.includes(":")).map(page => [page.adresse, page]));

/** Les adresses à paramètre : chaque `:nom` vaut un segment quelconque. */
const aParametre = pages
  .filter(page => page.adresse.includes(":"))
  .map(page => ({
    page,
    motif: new RegExp(`^${page.adresse.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/:[A-Za-z]+/g, "[^/]+")}$`),
  }));

/** Sans requête, sans ancre, sans barre finale. */
function cheminDe(adresse: string): string {
  const chemin = adresse.split(/[?#]/)[0] ?? "";
  return chemin.length > 1 ? chemin.replace(/\/+$/, "") : chemin;
}

/** La page du plan servie à cette adresse, s'il y en a une. */
export function pageDuFil(adresse: string): PageDuFil | undefined {
  const chemin = cheminDe(adresse);
  return fixes.get(chemin) ?? aParametre.find(({ motif }) => motif.test(chemin))?.page;
}

/**
 * Le fil d'une adresse, sans l'accueil (le composant l'affiche toujours en
 * tête) : la rubrique, puis la page. Vide pour l'accueil et pour une adresse
 * que le plan ne garde pas.
 */
export function chaineDuFil(adresse: string): SegmentDuFil[] {
  const chemin = cheminDe(adresse);
  if (chemin === "/") return [];
  const page = pageDuFil(chemin);
  if (!page) return [];

  const chaine: SegmentDuFil[] = [{ label: page.titre, path: chemin }];
  // Les parents sont des adresses fixes ; la garde du nombre de tours évite une boucle si la table était fautive.
  let parent = page.parent;
  for (let tour = 0; parent !== undefined && parent !== "/" && tour < 8; tour++) {
    const ancetre = fixes.get(parent);
    if (!ancetre) break;
    chaine.unshift({ label: ancetre.titre, path: ancetre.adresse });
    parent = ancetre.parent;
  }
  return chaine;
}
