/**
 * /recipe-network (lot E0, puis suite du 06.12).
 *
 * Lot E0 : le graphe garde au plus 100 nœuds et 200 liens. Les deux coupes
 * étaient indépendantes : dès que la base dépassait 100 nœuds, des liens
 * désignaient un nœud coupé, d3 répondait « node not found » et la page
 * plantait. La base de test (3 recettes, 4 molécules) ne peut pas le montrer
 * dans le garde-fou.
 *
 * Suite du 06.12 : les liens ne sont plus tirés au hasard. Ils viennent des
 * deux tables de composition que lit la fiche recette, réunies comme elle le
 * fait (server/db/recettes.ts, getRecetteWithRelations) : molecules_recettes
 * d'abord, puis les couples que seule recette_molecules connaît.
 */
import { describe, expect, it } from "vitest";
import {
  buildRecipeNetwork,
  mergeCompositionLinks,
  MAX_LINKS,
  MAX_NODES,
  type CompositionRow,
} from "../shared/recipeNetwork";

const row = (recetteId: number, moleculeId: number, proportion: string | number | null = null, role: string | null = null): CompositionRow => ({
  recetteId,
  recetteName: `Recette ${recetteId}`,
  moleculeId,
  moleculeName: `Molécule ${moleculeId}`,
  proportion,
  role,
});

/** `recettes` recettes de `perRecipe` molécules, prises à la suite dans un fonds de `molecules`. */
function composition(recettes: number, perRecipe: number, molecules: number): CompositionRow[] {
  const rows: CompositionRow[] = [];
  for (let recette = 1; recette <= recettes; recette++) {
    for (let index = 0; index < perRecipe; index++) {
      rows.push(row(recette, ((recette * 7 + index * 3) % molecules) + 1, String((index + 1) * 2.5)));
    }
  }
  return rows;
}

describe("composition des recettes : les deux tables réunies comme sur la fiche", () => {
  it("un couple présent dans les deux tables ne compte qu'une fois, lu dans molecules_recettes", () => {
    const merged = mergeCompositionLinks([row(1, 10, "12.50", "cœur")], [row(1, 10, 40, "tête"), row(1, 11, 5, "fond")]);
    expect(merged.map(link => [link.recetteId, link.moleculeId, link.proportion, link.role, link.source])).toEqual([
      [1, 10, 12.5, "cœur", "molecules_recettes"],
      [1, 11, 5, "fond", "recette_molecules"],
    ]);
  });

  it("une proportion DECIMAL arrive en texte et devient un nombre ; une proportion absente reste absente", () => {
    const merged = mergeCompositionLinks([row(1, 10, "0.75"), row(1, 11, null), row(1, 12, "")], []);
    expect(merged.map(link => link.proportion)).toEqual([0.75, null, null]);
  });
});

describe("graphe des recettes : nœuds et liens", () => {
  it.each([
    { cas: "base de test", recettes: 3, perRecipe: 1, molecules: 3 },
    { cas: "ordre de grandeur de la vraie base", recettes: 480, perRecipe: 9, molecules: 556 },
    { cas: "plus de 100 recettes d'une seule molécule", recettes: 150, perRecipe: 1, molecules: 556 },
  ])("$cas : plafonds tenus, chaque lien relie deux nœuds gardés", ({ recettes, perRecipe, molecules }) => {
    const all = mergeCompositionLinks(composition(recettes, perRecipe, molecules), []);
    const { nodes, links, shown, withComposition } = buildRecipeNetwork(all);
    expect(nodes.length).toBeLessThanOrEqual(MAX_NODES);
    expect(links.length).toBeLessThanOrEqual(MAX_LINKS);

    const kept = new Set(nodes.map(node => node.id));
    expect(links.filter(link => !kept.has(link.source) || !kept.has(link.target))).toEqual([]);
    // L'échantillon gardé n'est pas vide : des recettes, avec leurs molécules.
    expect(nodes.some(node => node.type === "recipe")).toBe(true);
    expect(nodes.some(node => node.type === "molecule")).toBe(true);
    expect(links.length).toBeGreaterThan(0);

    // Les décomptes disent ce qui est montré et ce que la base contient.
    expect(shown).toEqual({
      recettes: nodes.filter(node => node.type === "recipe").length,
      molecules: nodes.filter(node => node.type === "molecule").length,
      liens: links.length,
    });
    expect(withComposition.recettes).toBe(recettes);
    expect(withComposition.liens).toBe(all.length);
  });

  it("une recette entre avec toute sa composition, ou pas du tout", () => {
    const all = mergeCompositionLinks(composition(480, 9, 556), []);
    const { nodes, links } = buildRecipeNetwork(all);
    for (const node of nodes.filter(candidate => candidate.type === "recipe")) {
      const drawn = links.filter(link => link.source === node.id).length;
      const recorded = all.filter(link => `recipe-${link.recetteId}` === node.id).length;
      expect(drawn).toBe(recorded);
    }
  });

  it("une recette trop grande pour le graphe est passée, pas les suivantes", () => {
    const giant = Array.from({ length: 150 }, (_, index) => row(1, index + 1, 1));
    const { nodes } = buildRecipeNetwork(mergeCompositionLinks([...giant, row(2, 500, 10), row(3, 501, 20)], []));
    expect(nodes.filter(node => node.type === "recipe").map(node => node.id)).toEqual(["recipe-2", "recipe-3"]);
  });

  it("le lien porte la proportion de la base, et la molécule le nombre de recettes qui l'emploient", () => {
    const all = mergeCompositionLinks([row(1, 10, "25.00", "cœur"), row(2, 10, null)], [row(3, 10, 5, "fond")]);
    const { nodes, links, bySource } = buildRecipeNetwork(all);
    expect(links.map(link => [link.source, link.target, link.proportion, link.role, link.origin])).toEqual([
      ["recipe-1", "molecule-10", 25, "cœur", "molecules_recettes"],
      ["recipe-2", "molecule-10", null, null, "molecules_recettes"],
      ["recipe-3", "molecule-10", 5, "fond", "recette_molecules"],
    ]);
    // L'épaisseur suit la proportion ; sans proportion, le trait le plus fin.
    expect(links[0]!.value).toBeGreaterThan(links[2]!.value);
    expect(links[2]!.value).toBeGreaterThan(links[1]!.value);
    expect(links.every(link => Number.isFinite(link.value) && link.value > 0)).toBe(true);
    expect(nodes.find(node => node.id === "molecule-10")?.count).toBe(3);
    expect(bySource).toEqual({ molecules_recettes: 2, recette_molecules: 1 });
  });

  it("aucun lien dans la base : graphe vide, sans erreur", () => {
    expect(buildRecipeNetwork([])).toMatchObject({ nodes: [], links: [], shown: { recettes: 0, molecules: 0, liens: 0 } });
  });
});
