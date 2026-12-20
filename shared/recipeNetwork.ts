/**
 * Graphe de /recipe-network : recettes, molécules, et les liens que la base
 * enregistre entre elles.
 *
 * Jusqu'au 06.12.2026, les liens étaient tirés au hasard à chaque affichage.
 * Ils viennent maintenant de la table de composition que lit la fiche recette
 * (server/db/recettes.ts, getRecetteWithRelations) : molecules_recettes
 * (proportion en %, rôle). Jusqu'au lot N4 (20.12), recette_molecules
 * complétait les couples que la première ne connaissait pas ; elle y a été
 * reportée (deploy/nettoyage/n4-recettes.mjs) puis vidée. La fusion de deux
 * listes reste possible ici (`recetteMolecules`, facultatif), pour les tests.
 *
 * Partagé entre le serveur, qui construit le graphe, et la page, qui
 * l'affiche ; testé sans base par server/recipe-network.test.ts.
 */

export type CompositionSource = "molecules_recettes" | "recette_molecules";

/** Une ligne de composition telle que la base la rend (DECIMAL en texte). */
export type CompositionRow = {
  recetteId: number;
  recetteName: string;
  moleculeId: number;
  moleculeName: string;
  proportion: string | number | null;
  role: string | null;
};

export type CompositionLink = Omit<CompositionRow, "proportion"> & {
  /** Proportion enregistrée, ou `null` si elle ne l'est pas — jamais 0 par défaut. */
  proportion: number | null;
  source: CompositionSource;
};

export type RecipeNetworkNode = {
  id: string;
  name: string;
  type: "recipe" | "molecule";
  /** Pour une molécule : nombre de recettes de la base qui l'emploient, montrées ou non. */
  count?: number;
};

export type RecipeNetworkLink = {
  source: string;
  target: string;
  /** Épaisseur du trait : suit la proportion, de 1 (non renseignée) à 11. */
  value: number;
  proportion: number | null;
  role: string | null;
  /** Table d'où vient le lien. */
  origin: CompositionSource;
};

export type RecipeNetwork = {
  nodes: RecipeNetworkNode[];
  links: RecipeNetworkLink[];
  /** Ce que le graphe montre. */
  shown: { recettes: number; molecules: number; liens: number };
  /** Ce que la base enregistre : recettes qui ont une composition, molécules employées, liens. */
  withComposition: { recettes: number; molecules: number; liens: number };
  /** Liens de la base, par table d'origine, une fois les deux tables réunies. */
  bySource: Record<CompositionSource, number>;
};

/** Au-delà, le graphe n'est plus lisible ni fluide : seul un échantillon est affiché. */
export const MAX_NODES = 100;
export const MAX_LINKS = 200;

function toNumber(value: string | number | null): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value !== "string" || value.trim() === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Réunit les deux tables comme la fiche recette : toutes les lignes de
 * molecules_recettes, puis celles de recette_molecules dont le couple
 * recette-molécule n'y figure pas.
 */
export function mergeCompositionLinks(
  moleculesRecettes: ReadonlyArray<CompositionRow>,
  recetteMolecules: ReadonlyArray<CompositionRow> = []
): CompositionLink[] {
  const seen = new Set<string>();
  const merged: CompositionLink[] = [];
  const add = (rows: ReadonlyArray<CompositionRow>, source: CompositionSource) => {
    for (const row of rows) {
      const key = `${row.recetteId}:${row.moleculeId}`;
      if (seen.has(key)) continue;
      seen.add(key);
      merged.push({ ...row, proportion: toNumber(row.proportion), source });
    }
  };
  add(moleculesRecettes, "molecules_recettes");
  add(recetteMolecules, "recette_molecules");
  return merged;
}

/** Épaisseur du trait pour une proportion : 1 sans proportion, jusqu'à 11 pour 100 et plus. */
function linkValue(proportion: number | null): number {
  if (proportion === null || proportion <= 0) return 1;
  return 1 + Math.min(proportion, 100) / 10;
}

/**
 * Nœuds et liens à afficher. Les recettes sont prises dans l'ordre reçu ; une
 * recette entre avec toute sa composition, ou pas du tout (un lien ne désigne
 * jamais un nœud absent, ce qui faisait planter d3). Une recette qui ne tient
 * pas dans les plafonds est passée, les suivantes sont essayées.
 */
export function buildRecipeNetwork(links: ReadonlyArray<CompositionLink>): RecipeNetwork {
  const byRecipe = new Map<number, CompositionLink[]>();
  const usage = new Map<number, number>();
  const bySource: Record<CompositionSource, number> = { molecules_recettes: 0, recette_molecules: 0 };
  for (const link of links) {
    const list = byRecipe.get(link.recetteId);
    if (list) list.push(link);
    else byRecipe.set(link.recetteId, [link]);
    usage.set(link.moleculeId, (usage.get(link.moleculeId) ?? 0) + 1);
    bySource[link.source] += 1;
  }

  const nodes = new Map<string, RecipeNetworkNode>();
  const drawn: RecipeNetworkLink[] = [];
  let recettes = 0;

  for (const [recetteId, composition] of byRecipe) {
    if (nodes.size >= MAX_NODES || drawn.length >= MAX_LINKS) break;
    const newMolecules = new Set(composition.map(link => link.moleculeId).filter(id => !nodes.has(`molecule-${id}`)));
    if (nodes.size + 1 + newMolecules.size > MAX_NODES) continue;
    if (drawn.length + composition.length > MAX_LINKS) continue;

    const recipeNode = `recipe-${recetteId}`;
    nodes.set(recipeNode, { id: recipeNode, name: composition[0]!.recetteName, type: "recipe" });
    recettes += 1;
    for (const link of composition) {
      const moleculeNode = `molecule-${link.moleculeId}`;
      if (!nodes.has(moleculeNode)) {
        nodes.set(moleculeNode, { id: moleculeNode, name: link.moleculeName, type: "molecule", count: usage.get(link.moleculeId) ?? 0 });
      }
      drawn.push({
        source: recipeNode,
        target: moleculeNode,
        value: linkValue(link.proportion),
        proportion: link.proportion,
        role: link.role,
        origin: link.source,
      });
    }
  }

  return {
    nodes: Array.from(nodes.values()),
    links: drawn,
    shown: { recettes, molecules: nodes.size - recettes, liens: drawn.length },
    withComposition: { recettes: byRecipe.size, molecules: usage.size, liens: links.length },
    bySource,
  };
}
