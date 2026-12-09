/**
 * La barre du bas, sur téléphone (lot E, étape 7) : quatre onglets.
 *
 *   Accueil · Découvrir · Rechercher · Menu
 *
 * « Accueil » et « Découvrir » mènent à une page ; « Rechercher » ouvre la
 * recherche globale et « Menu » le menu mobile des sept rubriques : ils n'ont
 * pas d'adresse.
 *
 * L'onglet allumé ne se reconnaît plus au début de l'adresse. « Découvrir »
 * s'allume sur la page de la rubrique et sur chaque page que le plan du site
 * (`docs/plan-du-site.tsv`) range dans cette rubrique : la table est celle du
 * fil d'Ariane (`client/src/config/filAriane.json`, « pnpm fil-ariane »), où
 * le parent d'une page publique est la page de sa rubrique.
 * `server/adresses-publiques.test.ts` compare la règle au tableur.
 */
import { pageDuFil } from "@/lib/filAriane";

export type CleOngletMobile = "accueil" | "decouvrir" | "rechercher" | "menu";
export type OngletMobile = { cle: CleOngletMobile; libelle: string; adresse?: string };

const ACCUEIL = "/";
const RUBRIQUE_DECOUVRIR = "/rubriques/decouvrir";

export const ONGLETS_MOBILES: readonly OngletMobile[] = [
  { cle: "accueil", libelle: "Accueil", adresse: ACCUEIL },
  { cle: "decouvrir", libelle: "Découvrir", adresse: RUBRIQUE_DECOUVRIR },
  { cle: "rechercher", libelle: "Rechercher" },
  { cle: "menu", libelle: "Menu" },
];

/** L'onglet qui s'allume à cette adresse, s'il y en a un. La requête et l'ancre ne comptent pas. */
export function ongletAllume(adresse: string): "accueil" | "decouvrir" | null {
  const chemin = (adresse.split(/[?#]/)[0] ?? "") || ACCUEIL;
  if (chemin === ACCUEIL) return "accueil";
  const page = pageDuFil(chemin);
  if (!page) return null;
  return page.adresse === RUBRIQUE_DECOUVRIR || page.parent === RUBRIQUE_DECOUVRIR ? "decouvrir" : null;
}
