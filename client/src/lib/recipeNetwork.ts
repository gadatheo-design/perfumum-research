/**
 * Nœuds et liens du graphe de /recipe-network.
 *
 * Sorti de la page au lot E0 pour pouvoir être testé sans navigateur
 * (server/recipe-network.test.ts). La logique est celle de la page.
 *
 * ATTENTION — les liens ne viennent pas de la base : chaque recette est
 * reliée à quelques molécules tirées au hasard, comme la page le faisait
 * déjà (« pour démonstration »). Ils changent à chaque affichage.
 */

export type RecipeNetworkNode = {
  id: string;
  name: string;
  type: "recipe" | "molecule";
  /** Pour une molécule : nombre de recettes reliées. */
  count?: number;
};

export type RecipeNetworkLink = { source: string; target: string; value: number };

/** Au-delà, le graphe n'est plus lisible ni fluide : seul un échantillon est affiché. */
export const MAX_NODES = 100;
export const MAX_LINKS = 200;

export function buildRecipeNetwork(
  recettes: ReadonlyArray<{ id: number; name: string }>,
  molecules: ReadonlyArray<{ id: number; name: string }>,
  random: () => number = Math.random
): { nodes: RecipeNetworkNode[]; links: RecipeNetworkLink[] } {
  const nodeMap = new Map<string, RecipeNetworkNode>();
  const links: RecipeNetworkLink[] = [];
  // Copie : le tri ne doit pas déranger la liste reçue (le cache des requêtes).
  const pool = [...molecules];

  // Une recette entre avec ses molécules et ses liens, ou pas du tout :
  // jusqu'au lot E0, nœuds et liens étaient coupés chacun de son côté, et un
  // lien pouvait désigner un nœud coupé (« node not found » dans d3).
  for (const recette of recettes) {
    // Liens tirés au hasard, pour démonstration (voir l'en-tête du fichier).
    const randomMolecules = pool.sort(() => random() - 0.5).slice(0, Math.floor(random() * 5) + 3);

    const newMolecules = randomMolecules.filter(molecule => !nodeMap.has(`molecule-${molecule.id}`));
    if (nodeMap.size + 1 + newMolecules.length > MAX_NODES) break;
    if (links.length + randomMolecules.length > MAX_LINKS) break;

    nodeMap.set(`recipe-${recette.id}`, { id: `recipe-${recette.id}`, name: recette.name, type: "recipe" });
    for (const molecule of newMolecules) {
      nodeMap.set(`molecule-${molecule.id}`, { id: `molecule-${molecule.id}`, name: molecule.name, type: "molecule", count: 0 });
    }
    for (const molecule of randomMolecules) {
      const node = nodeMap.get(`molecule-${molecule.id}`);
      if (node) node.count = (node.count ?? 0) + 1;
      links.push({
        source: `recipe-${recette.id}`,
        target: `molecule-${molecule.id}`,
        value: random() * 10 + 1, // Valeur aléatoire pour la force du lien
      });
    }
  }

  return { nodes: Array.from(nodeMap.values()), links };
}
