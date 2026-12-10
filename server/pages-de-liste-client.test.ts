/**
 * Pages de liste (lot P, étape 3) : elles ne téléchargent plus la table.
 *
 * Chaque page de liste demande au serveur une page de résultats, filtrée et
 * triée par lui. Elle n'appelle plus ni la liste entière, ni le chargement de
 * toutes les pages l'une après l'autre.
 *
 * Une page s'ajoute ici avec le test qui doit échouer, avant son correctif.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const PAGES: { page: string; file: string; catalogue: RegExp; interdit: RegExp[] }[] = [
  {
    page: "Molécules",
    file: "client/src/pages/Molecules.tsx",
    catalogue: /trpc\.molecules\.catalogue\.useInfiniteQuery/,
    interdit: [/useAllMolecules/, /molecules\??\.(list|listPage|getAll)\??\.(useQuery|fetch)/],
  },
  {
    page: "Plantes",
    file: "client/src/components/content/PlantsContent.tsx",
    catalogue: /trpc\.plants\.catalogue\.useInfiniteQuery/,
    interdit: [/plants\??\.(list|getAll|getWithImages)\??\.(useQuery|fetch)/],
  },
  {
    page: "Conservation",
    file: "client/src/pages/Conservation.tsx",
    catalogue: /trpc\.plants\.catalogueConservation\.useInfiniteQuery/,
    interdit: [/plants\??\.(list|getAll|getWithImages)\??\.(useQuery|fetch)/, /plantsConservation\??\.listThreatened/],
  },
  {
    page: "Recettes",
    file: "client/src/components/content/RecettesContent.tsx",
    catalogue: /trpc\.recettes\.catalogue\.useInfiniteQuery/,
    interdit: [/recettes\??\.(list|listWithRadar|getAll|getAllWithMolecules)\??\.(useQuery|fetch)/],
  },
  {
    page: "Parcours olfactif",
    file: "client/src/pages/ParcoursOlfactif.tsx",
    catalogue: /trpc\.parcoursOlfactif\.terroirs\.useInfiniteQuery/,
    interdit: [
      /useAllMolecules/,
      /useAllPlantMoleculeLinks/,
      /plants\??\.(list|getAll|getWithImages)\??\.(useQuery|fetch)/,
      /terroirs\??\.getAll/,
      /plantTerroirs\??\.getAll/,
    ],
  },
];

function codeOf(file: string): string {
  const source = fs.readFileSync(path.resolve(import.meta.dirname, "..", file), "utf8");
  return source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
}

describe.each(PAGES)("page de liste $page", ({ file, catalogue, interdit }) => {
  it("demande ses résultats au serveur, page par page", () => {
    expect(codeOf(file)).toMatch(catalogue);
  });

  it("ne charge plus la table entière", () => {
    const code = codeOf(file);
    for (const pattern of interdit) expect(code).not.toMatch(pattern);
  });
});
