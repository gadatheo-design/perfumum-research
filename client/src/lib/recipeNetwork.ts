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

/** Au-delà, le graphe n'est plus lisible ni fluide. */
export const MAX_NODES = 100;
export const MAX_LINKS = 200;

export function buildRecipeNetwork(
  recettes: ReadonlyArray<{ id: number; name: string }>,
  molecules: Array<{ id: number; name: string }>,
  random: () => number = Math.random
): { nodes: RecipeNetworkNode[]; links: RecipeNetworkLink[] } {
  const nodeMap = new Map<string, RecipeNetworkNode>();
  const linkArray: RecipeNetworkLink[] = [];

  // Ajouter les recettes comme nœuds
  recettes.forEach(recette => {
    nodeMap.set(`recipe-${recette.id}`, {
      id: `recipe-${recette.id}`,
      name: recette.name,
      type: "recipe",
    });
  });

  // Ajouter les molécules comme nœuds et créer les liens
  const moleculeUsageCount = new Map<number, number>();

  recettes.forEach(recette => {
    // Liens tirés au hasard, pour démonstration (voir l'en-tête du fichier).
    const randomMolecules = molecules.sort(() => random() - 0.5).slice(0, Math.floor(random() * 5) + 3);

    randomMolecules.forEach(molecule => {
      // Ajouter la molécule comme nœud
      if (!nodeMap.has(`molecule-${molecule.id}`)) {
        nodeMap.set(`molecule-${molecule.id}`, {
          id: `molecule-${molecule.id}`,
          name: molecule.name,
          type: "molecule",
          count: 0,
        });
      }

      // Incrémenter le compteur d'usage
      const currentCount = moleculeUsageCount.get(molecule.id) || 0;
      moleculeUsageCount.set(molecule.id, currentCount + 1);

      // Créer un lien entre la recette et la molécule
      linkArray.push({
        source: `recipe-${recette.id}`,
        target: `molecule-${molecule.id}`,
        value: random() * 10 + 1, // Valeur aléatoire pour la force du lien
      });
    });
  });

  // Mettre à jour les compteurs d'usage dans les nœuds
  moleculeUsageCount.forEach((count, moleculeId) => {
    const node = nodeMap.get(`molecule-${moleculeId}`);
    if (node) {
      node.count = count;
    }
  });

  return {
    nodes: Array.from(nodeMap.values()).slice(0, MAX_NODES), // Limiter à 100 nœuds pour la performance
    links: linkArray.slice(0, MAX_LINKS), // Limiter à 200 liens
  };
}
