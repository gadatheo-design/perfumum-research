/**
 * Filtres et tris de la page Recettes (lot P, étape 3) : le serveur applique
 * les conditions de l'ancienne page, ligne pour ligne.
 */
import { describe, expect, it } from "vitest";
import { compareRecettes, matchesRecette, type RecetteCatalogueRow } from "../shared/catalogueRecettes";

const recette = (over: Partial<RecetteCatalogueRow> = {}): RecetteCatalogueRow => ({
  id: 1,
  name: "Encens du matin",
  category: "encens",
  formula: "Base C3, 12 % d'oliban",
  intensity: 40,
  ...over,
});

describe("matchesRecette", () => {
  it("cherche dans le nom, sans casse ; une recette sans nom ne passe jamais", () => {
    expect(matchesRecette(recette(), {})).toBe(true);
    expect(matchesRecette(recette(), { search: "ENCENS" })).toBe(true);
    expect(matchesRecette(recette(), { search: "oliban" })).toBe(false);
    expect(matchesRecette(recette({ name: null }), {})).toBe(false);
  });

  it("la gamme vient de la catégorie ; la famille est la catégorie exacte", () => {
    expect(matchesRecette(recette(), { gamme: "civilisations" })).toBe(true);
    expect(matchesRecette(recette(), { gamme: "glaciaire" })).toBe(false);
    expect(matchesRecette(recette(), { family: "encens" })).toBe(true);
    expect(matchesRecette(recette(), { family: "tabac" })).toBe(false);
  });

  it("le prototype est cherché dans la formule", () => {
    expect(matchesRecette(recette(), { prototypeCode: "C3" })).toBe(true);
    expect(matchesRecette(recette(), { prototypeCode: "C1" })).toBe(false);
    expect(matchesRecette(recette({ formula: null }), { prototypeCode: "C3" })).toBe(false);
  });
});

describe("compareRecettes", () => {
  const rows = [
    recette({ id: 1, name: "Myrrhe", intensity: 70 }),
    recette({ id: 2, name: "ambre", intensity: null }),
    recette({ id: 3, name: "Élémi", intensity: 20 }),
  ];
  const order = (sort: Parameters<typeof compareRecettes>[0]) => [...rows].sort(compareRecettes(sort)).map(row => row.id);

  it("par défaut, les plus récentes d'abord", () => {
    expect(order("recent")).toEqual([3, 2, 1]);
  });

  it("par nom, dans les deux sens, sans casse ni accents", () => {
    expect(order("name-asc")).toEqual([2, 3, 1]);
    expect(order("name-desc")).toEqual([1, 3, 2]);
  });

  it("par intensité, une intensité absente valant 0", () => {
    expect(order("intensity-asc")).toEqual([2, 3, 1]);
    expect(order("intensity-desc")).toEqual([1, 3, 2]);
  });
});
