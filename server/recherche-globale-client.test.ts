/**
 * Recherche de l'en-tête (lot P, étape 2) : elle ne télécharge plus de liste.
 *
 * `GlobalSearch` est monté dans App.tsx, donc sur toutes les pages. Dès la
 * première lettre tapée, il chargeait toutes les recettes et tous les
 * accords pour les filtrer dans le navigateur (et, avant le lot B, toutes
 * les molécules). Il ne doit plus appeler que la recherche faite par le
 * serveur, `search.rapide`.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const source = fs.readFileSync(path.resolve(import.meta.dirname, "..", "client", "src", "components", "GlobalSearch.tsx"), "utf8");
const code = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");

describe("recherche de l'en-tête", () => {
  it("n'appelle que la recherche faite par le serveur", () => {
    const calls = [...code.matchAll(/trpc\.([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)\.(?:useQuery|useInfiniteQuery|useSuspenseQuery|fetch)\b/g)].map(match => match[1]);
    expect(calls.length).toBeGreaterThan(0);
    expect([...new Set(calls)]).toEqual(["search.rapide"]);
  });

  it("ne charge aucune liste entière", () => {
    expect(code).not.toMatch(/useAllMolecules|useAllPlantMoleculeLinks|loadAllPages/);
    expect(code).not.toMatch(/\.list\.useQuery|\.listPage\.useQuery|\.getAll\.useQuery/);
  });
});
