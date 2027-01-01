/** Les pages du site que propose la recherche de l'en-tête, par un mot de leur titre ou un mot-clé (lot S2). */
import { trouve } from "@shared/comparerLesMots";

const PAGES = [
  { title: "Graphe Molécules-Recettes", path: "/graphe-molecules-recettes", keywords: ["graphe", "visualisation", "d3"] },
  { title: "Matrice Synergies", path: "/matrice-synergies", keywords: ["synergie", "combinaison", "matrice"] },
  { title: "Corrélations Parfum × Tabac × Cannabis", path: "/correlations", keywords: ["corrélation", "inter-domaine", "cannabis", "tabac", "parfum", "molécule commune", "triple"] },
  { title: "Comparaison Terpènes", path: "/comparateur-terpenes", keywords: ["comparer", "comparaison", "terpène"] },
  { title: "Comparaison Radar", path: "/comparaison-radar", keywords: ["radar", "profil", "olfactif"] },
  { title: "Galerie Botaniques", path: "/galerie-botaniques", keywords: ["galerie", "image", "botanique"] },
  { title: "Terpènes", path: "/profils-terpeniques", keywords: ["terpène", "molécule"] },
  { title: "Résines CBD", path: "/programmes-recherche/resines-cbd", keywords: ["résine", "cbd", "recette"] },
];

export const pagesTrouvees = (saisie: string): Array<{ title: string; path: string }> =>
  PAGES.filter(({ title, keywords }) => [title, ...keywords].some(texte => trouve(texte, saisie) > 0));
