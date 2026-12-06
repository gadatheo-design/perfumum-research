/**
 * /recipe-network (lot E0).
 *
 * Le graphe garde au plus 100 nœuds et 200 liens. Les deux coupes étaient
 * indépendantes : dès que la base dépassait 100 nœuds, des liens désignaient
 * un nœud coupé, d3 répondait « node not found » et la page plantait. La base
 * de test (3 recettes, 4 molécules) ne peut pas le montrer dans le garde-fou.
 */
import { describe, expect, it } from "vitest";
import { buildRecipeNetwork, MAX_LINKS, MAX_NODES } from "../client/src/lib/recipeNetwork";

/** Suite pseudo-aléatoire reproductible. */
function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

const rows = (count: number, label: string) => Array.from({ length: count }, (_, index) => ({ id: index + 1, name: `${label} ${index + 1}` }));

describe("graphe des recettes : nœuds et liens", () => {
  it.each([
    { recettes: 3, molecules: 4 }, // base de test
    { recettes: 40, molecules: 556 }, // plus de 100 nœuds, molécules coupées
    { recettes: 150, molecules: 556 }, // plus de 100 recettes : aucune molécule gardée
  ])("$recettes recettes, $molecules molécules : chaque lien relie deux nœuds gardés", ({ recettes, molecules }) => {
    const { nodes, links } = buildRecipeNetwork(rows(recettes, "Recette"), rows(molecules, "Molécule"), seeded(7));
    expect(nodes.length).toBeLessThanOrEqual(MAX_NODES);
    expect(links.length).toBeLessThanOrEqual(MAX_LINKS);

    const kept = new Set(nodes.map(node => node.id));
    const dangling = links.filter(link => !kept.has(link.source) || !kept.has(link.target));
    expect(dangling).toEqual([]);
    // L'échantillon gardé n'est pas vide : des recettes, avec leurs molécules.
    expect(nodes.some(node => node.type === "recipe")).toBe(true);
    expect(nodes.some(node => node.type === "molecule")).toBe(true);
    expect(links.length).toBeGreaterThan(0);
  });

  it("ne modifie pas la liste de molécules reçue", () => {
    const molecules = rows(50, "Molécule");
    const before = molecules.map(molecule => molecule.id);
    buildRecipeNetwork(rows(5, "Recette"), molecules, seeded(3));
    expect(molecules.map(molecule => molecule.id)).toEqual(before);
  });
});
