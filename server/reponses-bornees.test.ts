/**
 * Réponses bornées (lot P, étape 5), sur la base de test.
 *
 * Onze procédures publiques rendaient encore plus de 2 Mo sur la base à
 * l'échelle : des tables entières (80 colonnes par plante, colonnes lourdes
 * des molécules) ou une limite que l'appelant fixait sans plafond. Chacune
 * rend maintenant les colonnes que sa page affiche, ou une page de lignes.
 *
 * Le poids lui-même se mesure sur la base à l'échelle (pnpm test:poids) ;
 * ce test vérifie la forme des réponses, sur n'importe quelle base de test.
 */
import { afterAll, describe, expect, it } from "vitest";
import { closeAllPools } from "./db/mysqlPool";
import { MOLECULE_HEAVY_FIELDS } from "./db/molecules";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";

const caller = appRouter.createCaller(createPublicContext()) as any;
const admin = appRouter.createCaller(createAdminContext()) as any;

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

const keysOf = (row: Record<string, unknown>) => Object.keys(row).sort();
/** Colonnes d'une plante qu'aucune liste n'affiche. */
const PLANT_ONLY_ON_DETAIL = ["traditionalUse", "absorbeUse", "habitat", "synonyms", "koppenDescription", "notes"];

describe("limites plafonnées", () => {
  it.each([
    ["molecules.search", (limit: number) => caller.molecules.search({ query: "name", limit })],
    ["molecules.getSimilar", (limit: number) => caller.molecules.getSimilar({ id: 1, limit })],
    ["recommendations.similarMolecules", (limit: number) => caller.recommendations.similarMolecules({ moleculeId: 1, limit })],
  ])("%s refuse plus de 50 résultats", async (_name, call) => {
    await expect(call(51)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(call(50)).resolves.toBeDefined();
  });

  // Lot N3d : la clé du cache de search.global ignorait la limite, et une limite de 100 000
  // recevait la réponse d'une limite de 50 ; avec la limite dans la clé, elle rendait 3,8 Mo
  // sur la base à l'échelle. Les pages demandent 10, 30, 50 ou 100.
  it("search.global refuse plus de 200 résultats", async () => {
    await expect(caller.search.global({ query: "a", limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.search.global({ query: "a", limit: 0 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.search.global({ query: "a", limit: 200 })).resolves.toBeDefined();
    await expect(caller.search.global({ query: "a" })).resolves.toBeDefined();
  });

  it("molecules.search cherche dans le nom et la formule, sans casse, et garde sa forme", async () => {
    const all = (await caller.molecules.listPage({ limit: 5, fields: ["id", "name", "chemicalFormula"] })).items as Record<string, any>[];
    const sample = all[0];
    const result = await caller.molecules.search({ query: String(sample.name).toUpperCase(), limit: 5 });
    expect(Object.keys(result).sort()).toEqual(["molecules", "total"]);
    expect(result.molecules.length).toBeLessThanOrEqual(5);
    expect(result.total).toBe(result.molecules.length);
    expect(result.molecules.map((molecule: { id: number }) => molecule.id)).toContain(sample.id);
    for (const molecule of result.molecules) {
      const text = `${molecule.name} ${molecule.chemicalFormula ?? ""}`.toLowerCase();
      expect(text).toContain(String(sample.name).toLowerCase());
    }
    const none = await caller.molecules.search({ query: "aucune-molécule-de-ce-nom", limit: 5 });
    expect(none).toEqual({ molecules: [], total: 0 });
    const jokers = await caller.molecules.search({ query: "100%_", limit: 5 });
    expect(jokers.molecules).toEqual([]);
  });
});

describe("pages de molécules : 500 lignes au plus", () => {
  // À 1 000 lignes, la page pesait 1,89 Mo sur la base à l'échelle : trop
  // près de 2 Mo pour des lignes qui, dans la vraie base, sont plus longues.
  it.each([
    ["molecules.listPage", (limit: number) => caller.molecules.listPage({ limit })],
    ["parcoursOlfactif.getMoleculesWithFilters", (limit: number) => caller.parcoursOlfactif.getMoleculesWithFilters({ limit })],
    ["moleculeScientificData.getWithCas", (limit: number) => caller.moleculeScientificData.getWithCas({ limit })],
  ])("%s", async (_name, call) => {
    await expect(call(501)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const page = await call(500);
    expect(page.limit).toBe(500);
  });
});

describe("plants.listPage", () => {
  it("rend une page, le total et le décalage de la suite ; 500 lignes au plus", async () => {
    const reference = (await admin.plants.list()) as Record<string, any>[];
    const page = await caller.plants.listPage();
    expect(page.limit).toBe(100);
    expect(page.total).toBe(reference.length);
    expect(page.items.map((plant: { id: number }) => plant.id)).toEqual(reference.slice(0, 100).map(plant => plant.id));
    expect(page.nextOffset).toBe(reference.length > 100 ? 100 : null);
    await expect(caller.plants.listPage({ limit: 501 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("sans `fields` : la plante entière, comme plants.list ; avec : ces colonnes et l'identifiant", async () => {
    const reference = (await admin.plants.list()) as Record<string, any>[];
    const whole = await caller.plants.listPage({ limit: 2 });
    expect(whole.items[0]).toEqual(reference[0]);
    const slim = await caller.plants.listPage({ limit: 2, fields: ["name", "latinName"] });
    expect(keysOf(slim.items[0])).toEqual(["id", "latinName", "name"]);
    expect(slim.items[0]).toMatchObject({ id: reference[0].id, name: reference[0].name, latinName: reference[0].latinName });
    await expect(caller.plants.listPage({ fields: ["colonne_inconnue"] })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les pages se suivent sans trou ni doublon", async () => {
    const reference = (await admin.plants.list()) as Record<string, any>[];
    const ids: number[] = [];
    for (let offset: number | null = 0; offset !== null; ) {
      const page = await caller.plants.listPage({ limit: 2, offset, fields: ["name"] });
      ids.push(...page.items.map((plant: { id: number }) => plant.id));
      offset = page.nextOffset;
      if (ids.length > reference.length) break;
    }
    expect(ids).toEqual(reference.map(plant => plant.id));
  });

  it("`withGps` ne garde que les plantes placées sur la carte", async () => {
    const reference = (await admin.plants.list()) as Record<string, any>[];
    const placed = reference.filter(plant => plant.latitude !== null && plant.longitude !== null);
    const page = await caller.plants.listPage({ limit: 500, withGps: true, fields: ["latitude", "longitude"] });
    expect(page.total).toBe(placed.length);
    for (const plant of page.items) {
      expect(plant.latitude).not.toBeNull();
      expect(plant.longitude).not.toBeNull();
    }
  });

  it("plants.list, la table entière, est réservée à l'administration", async () => {
    await expect(caller.plants.list()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });
});

describe("listes de plantes : les colonnes que la page affiche", () => {
  it("plants.getWithGPS (carte des plantes)", async () => {
    const rows = (await caller.plants.getWithGPS()) as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    expect(keysOf(rows[0])).toEqual(
      ["category", "climaticAxis", "dominantMolecules", "family", "id", "latinName", "latitude", "longitude", "name", "olfactiveSignature", "origin"].sort()
    );
  });

  it("plantsConservation.listThreatened (patrimoine menacé)", async () => {
    const rows = (await caller.plantsConservation.listThreatened({})) as Record<string, unknown>[];
    expect(rows.length).toBeGreaterThan(0);
    expect(keysOf(rows[0])).toEqual(
      [
        "citesAppendix",
        "conservationNotes",
        "conservationStatus",
        "id",
        "latinName",
        "latitude",
        "longitude",
        "name",
        "notes",
        "origin",
        "sustainableAlternatives",
        "threatFactors",
      ].sort()
    );
    const reference = ((await admin.plants.list()) as Record<string, any>[]).filter(plant =>
      ["EX", "EW", "CR", "EN", "VU", "NT", "DD"].includes(plant.conservationStatus)
    );
    expect(rows.map(row => row.id).sort()).toEqual(reference.map(plant => plant.id).sort());
    const one = reference[0];
    expect(rows.find(row => row.id === one.id)).toMatchObject({
      name: one.name,
      latinName: one.latinName,
      conservationStatus: one.conservationStatus,
      conservationNotes: one.conservationNotes,
      threatFactors: one.threatFactors,
    });
  });

  it("sustainableAlternatives.listThreatenedWithAlternatives (alternatives durables)", async () => {
    const rows = (await caller.sustainableAlternatives.listThreatenedWithAlternatives()) as Record<string, any>[];
    expect(rows.length).toBeGreaterThan(0);
    for (const key of PLANT_ONLY_ON_DETAIL.filter(key => key !== "notes")) expect(rows[0]).not.toHaveProperty(key);
    expect(rows[0]).toMatchObject({ id: expect.any(Number), name: expect.any(String) });
    for (const row of rows) {
      expect(Array.isArray(row.alternatives)).toBe(true);
      expect(row.alternativeCount).toBe(row.alternatives.length);
      for (const alternative of row.alternatives) expect(alternative.threatenedPlantId).toBe(row.id);
    }
    // Rangées par nom, comme avant.
    const reference = ((await admin.plants.list()) as Record<string, any>[]).filter(
      plant => ["CR", "EN", "VU", "NT"].includes(plant.conservationStatus) || ["I", "II"].includes(plant.citesAppendix)
    );
    expect(rows.map(row => row.id).sort()).toEqual(reference.map(plant => plant.id).sort());
  });
});

describe("recettes et réseau : plus de molécule entière dans une liste", () => {
  it("recettes.getAllWithMolecules garde sa forme ; chaque molécule n'y porte que son identité", async () => {
    const rows = (await caller.recettes.getAllWithMolecules()) as Record<string, any>[];
    for (const row of rows) {
      expect(keysOf(row)).toEqual(["molecules", "recette"]);
      expect(row.recette).toMatchObject({ id: expect.any(Number) });
      for (const link of row.molecules) {
        expect(keysOf(link)).toEqual(["molecule", "proportion"]);
        expect(keysOf(link.molecule)).toEqual(["casNumber", "family", "id", "name"]);
      }
    }
  });

  it("network.getRelationships : des entités réduites à ce que le graphe affiche, toutes comptées", async () => {
    const network = await caller.network.getRelationships();
    expect(keysOf(network)).toEqual(["entities", "relationships"]);
    expect(keysOf(network.entities)).toEqual(["accords", "civilisations", "molecules", "prototypes", "recettes"]);
    const total = (await caller.molecules.listPage({ limit: 1 })).total;
    expect(network.entities.molecules.length).toBe(total);
    if (network.entities.molecules.length) expect(keysOf(network.entities.molecules[0])).toEqual(["id", "name"]);
    for (const molecule of network.entities.molecules.slice(0, 5)) {
      for (const heavy of MOLECULE_HEAVY_FIELDS) expect(molecule).not.toHaveProperty(heavy);
    }
    for (const kind of ["accords", "civilisations", "recettes"] as const) {
      if (network.entities[kind].length) expect(keysOf(network.entities[kind][0])).toEqual(["id", "name"]);
    }
    if (network.entities.prototypes.length) {
      expect(keysOf(network.entities.prototypes[0])).toEqual(["code", "color", "id", "name"]);
    }
    expect(keysOf(network.relationships)).toEqual(
      ["civilisationAccords", "moleculeFamilies", "prototypeChemicalFamilies", "recetteAccords", "recetteCivilisations", "recetteFamilies"].sort()
    );
  });
});

describe("advancedSearch.crossSearch : les liaisons sont comptées, pas toutes rendues", () => {
  // Les deux pages qui l'appellent demandent `includeRelations` pour afficher
  // deux totaux ; aucune ne lit les lignes. À l'échelle, elles pesaient 4 Mo
  // de plus que le reste de la réponse (pnpm test:poids le mesure).
  it("rend les totaux exacts et 1 000 liaisons au plus par type", async () => {
    const result = await caller.advancedSearch.crossSearch({ includeRelations: true });
    expect(result.relations.plantTerroirs.length).toBeLessThanOrEqual(1000);
    expect(result.relations.plantMolecules.length).toBeLessThanOrEqual(1000);
    expect(result.stats.totalPlantTerroirLinks).toBeGreaterThanOrEqual(result.relations.plantTerroirs.length);
    expect(result.stats.totalPlantMoleculeLinks).toBeGreaterThanOrEqual(result.relations.plantMolecules.length);
    expect(result.stats).toHaveProperty("relationsTronquees");
    const without = await caller.advancedSearch.crossSearch({});
    expect(without.relations).toEqual({ plantTerroirs: [], plantMolecules: [] });
  });
});

describe("listes de plantes sans appelant : une page, 500 lignes au plus", () => {
  it.each([
    ["parcoursOlfactif.getPlantsWithFilters", (input: Record<string, unknown>) => caller.parcoursOlfactif.getPlantsWithFilters(input)],
    ["plants.getWithImages", (input: Record<string, unknown>) => caller.plants.getWithImages(input)],
    ["plantStatistics.searchByMolecule", (input: Record<string, unknown>) => caller.plantStatistics.searchByMolecule({ moleculeName: "", ...input })],
  ])("%s", async (_name, call) => {
    const page = await call({ limit: 2 });
    expect(keysOf(page)).toEqual(["items", "limit", "nextOffset", "offset", "total"]);
    expect(page.items.length).toBeLessThanOrEqual(2);
    expect(page.total).toBeGreaterThanOrEqual(page.items.length);
    await expect(call({ limit: 501 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

// Suite du 12.12 : sur la base à l'échelle aux volumes réels (relevés de
// Cowork), ces deux lectures rendaient 4,3 Mo et 2,7 Mo.
describe("research.getTransformationRecipeImpacts : une page de liaisons et leur total", () => {
  it("rend 50 liaisons par défaut, 200 au plus, le total et le décalage", async () => {
    const first = await caller.research.getTransformationRecipeImpacts();
    expect(first.success).toBe(true);
    expect(first.limit).toBe(50);
    expect(first.offset).toBe(0);
    expect(first.impacts.length).toBeLessThanOrEqual(50);
    expect(first.total).toBeGreaterThanOrEqual(first.impacts.length);
    await expect(caller.research.getTransformationRecipeImpacts({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(caller.research.getTransformationRecipeImpacts({ transformationId: 1.5 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les pages se suivent sans trou ni doublon", async () => {
    const all = await caller.research.getTransformationRecipeImpacts({ limit: 200 });
    const ids: number[] = [];
    for (let offset = 0; offset < Math.min(all.total, 6); offset += 2) {
      const page = await caller.research.getTransformationRecipeImpacts({ limit: 2, offset });
      expect(page.total).toBe(all.total);
      ids.push(...page.impacts.map((impact: { id: number }) => impact.id));
    }
    expect(ids).toEqual(all.impacts.slice(0, ids.length).map((impact: { id: number }) => impact.id));
  });
});

describe("advancedSearch.crossSearch : 1 000 lignes au plus par liste, toutes comptées", () => {
  it("borne chaque liste, garde les totaux exacts et suit le décalage de chaque type", async () => {
    const full = await caller.advancedSearch.crossSearch({});
    const totals = { terroirs: full.stats.totalTerroirs, plants: full.stats.totalPlants, molecules: full.stats.totalMolecules };
    for (const key of ["terroirs", "plants", "molecules"] as const) {
      expect(full[key].length).toBe(Math.min(1000, totals[key]));
    }
    expect(full.stats.listesTronquees).toBe(Object.values(totals).some(total => total > 1000));
    const one = await caller.advancedSearch.crossSearch({ limit: 1 });
    expect(one.molecules.length).toBe(Math.min(1, full.molecules.length));
    expect(one.stats.totalMolecules).toBe(full.stats.totalMolecules);
    expect(one.stats.totalPlants).toBe(full.stats.totalPlants);
    expect(one.stats.listesTronquees).toBe(full.stats.totalMolecules > 1 || full.stats.totalPlants > 1 || full.stats.totalTerroirs > 1);
    if (full.molecules.length > 1) {
      // La suite d'une liste ne déplace pas les autres.
      const next = await caller.advancedSearch.crossSearch({ limit: 1, offsets: { molecules: 1 } });
      expect(next.molecules[0].id).toBe(full.molecules[1].id);
      expect(next.plants.map((plant: { id: number }) => plant.id)).toEqual(one.plants.map((plant: { id: number }) => plant.id));
    }
    await expect(caller.advancedSearch.crossSearch({ limit: 1001 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
