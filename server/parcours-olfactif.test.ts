/**
 * Parcours olfactif (lot P, étape 3), sur la base de test.
 *
 * La page téléchargeait les terroirs, les plantes, les molécules et les deux
 * tables de liaisons pour les croiser dans le navigateur. Elle demande
 * maintenant au serveur le niveau affiché, page par page :
 *   parcoursOlfactif.terroirs, .plantesDuTerroir, .moleculesDeLaPlante,
 * et quatre nombres à parcoursOlfactif.totaux.
 *
 * Les anciennes procédures servent de référence : même contenu, même filtre.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comparerNaturel } from "../shared/ordreNaturel";
import { closeAllPools } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

type Page = {
  items: Record<string, any>[];
  total: number;
  totalAll: number;
  limit: number;
  offset: number;
  nextOffset: number | null;
};
const caller = appRouter.createCaller(createPublicContext()) as any;
const parcours = caller.parcoursOlfactif;

let terroirs: Record<string, any>[] = [];
let plantTerroirs: { plantId: number; terroirId: number }[] = [];
let plants: Record<string, any>[] = [];
let links: { plantId: number; moleculeId: number }[] = [];
let molecules: Record<string, any>[] = [];

/** Toutes les pages d'une ancienne procédure paginée. */
async function everyPage(fetch: (offset: number) => Promise<Page>): Promise<Record<string, any>[]> {
  const rows: Record<string, any>[] = [];
  for (let offset = 0; ; ) {
    const page = await fetch(offset);
    rows.push(...page.items);
    if (page.nextOffset === null) return rows;
    offset = page.nextOffset;
  }
}

beforeAll(async () => {
  terroirs = await caller.terroirs.getAll();
  plantTerroirs = await caller.plantTerroirs.getAll();
  plants = await everyPage(offset => caller.plants.listPage({ limit: 500, offset }));
  links = (await everyPage(offset => caller.plantMoleculeLinks.listPage({ limit: 1000, offset }))) as typeof links;
  molecules = await everyPage(offset => caller.molecules.listPage({ limit: 1000, offset }));
}, 120_000);

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

const ids = (rows: Record<string, any>[]) => rows.map(row => row.id);
const byName = (rows: Record<string, any>[]) =>
  [...rows].sort((a, b) => comparerNaturel(a.name, b.name) || a.id - b.id);

describe("parcoursOlfactif.terroirs", () => {
  it("sans argument : 48 terroirs au plus, par ordre alphabétique, et le total", async () => {
    const page: Page = await parcours.terroirs();
    expect(page.limit).toBe(48);
    expect(page.total).toBe(terroirs.length);
    expect(page.totalAll).toBe(terroirs.length);
    expect(ids(page.items)).toEqual(ids(byName(terroirs)).slice(0, 48));
    expect(page.nextOffset).toBe(terroirs.length > 48 ? 48 : null);
  });

  it("une carte ne porte que ce que la page affiche, et le nombre de plantes du terroir", async () => {
    const page: Page = await parcours.terroirs({ limit: 200 });
    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual(["climateType", "country", "id", "name", "plantCount", "region"]);
      const same = terroirs.find(terroir => terroir.id === item.id)!;
      expect(item).toMatchObject({ name: same.name, country: same.country, region: same.region, climateType: same.climateType });
      expect(item.plantCount).toBe(plantTerroirs.filter(link => link.terroirId === item.id).length);
    }
  });

  it("refuse plus de 200 lignes par page", async () => {
    await expect(parcours.terroirs({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les pages se suivent sans trou ni doublon, par `offset` comme par `cursor`", async () => {
    const whole: Page = await parcours.terroirs({ limit: 3 });
    const first: Page = await parcours.terroirs({ limit: 2 });
    const second: Page = await parcours.terroirs({ limit: 2, offset: 2 });
    const byCursor: Page = await parcours.terroirs({ limit: 2, cursor: 2 });
    expect(first.nextOffset).toBe(terroirs.length > 2 ? 2 : null);
    expect([...ids(first.items), ...ids(second.items)].slice(0, 3)).toEqual(ids(whole.items));
    expect(ids(byCursor.items)).toEqual(ids(second.items));
  });

  it("filtre par recherche (nom, pays, région, sans casse), par climat et par pays", async () => {
    const sample = terroirs[terroirs.length - 1];
    const expected = (keep: (terroir: Record<string, any>) => boolean) => ids(byName(terroirs.filter(keep)));
    const contains = (query: string) => (terroir: Record<string, any>) =>
      [terroir.name, terroir.country, terroir.region].some(text => text?.toLowerCase().includes(query.toLowerCase()));

    for (const query of [sample.name.toUpperCase(), sample.country, String(sample.region ?? sample.name).slice(0, 6), "100%", "_"]) {
      const page: Page = await parcours.terroirs({ search: query, limit: 200 });
      expect(ids(page.items), `recherche « ${query} »`).toEqual(expected(contains(query)).slice(0, 200));
      expect(page.total).toBe(expected(contains(query)).length);
      expect(page.totalAll).toBe(terroirs.length);
    }
    const byClimate: Page = await parcours.terroirs({ climate: sample.climateType, limit: 200 });
    expect(ids(byClimate.items)).toEqual(expected(terroir => terroir.climateType === sample.climateType).slice(0, 200));
    const byCountry: Page = await parcours.terroirs({ country: sample.country, limit: 200 });
    expect(ids(byCountry.items)).toEqual(expected(terroir => terroir.country === sample.country));
    const unknown: Page = await parcours.terroirs({ climate: "climat-inconnu" });
    expect(unknown).toMatchObject({ items: [], total: 0, nextOffset: null });
  });
});

describe("parcoursOlfactif.plantesDuTerroir", () => {
  const plantsOf = (terroirId: number) => {
    const wanted = new Set(plantTerroirs.filter(link => link.terroirId === terroirId).map(link => link.plantId));
    return plants.filter(plant => wanted.has(plant.id));
  };

  it("rend les plantes du terroir, le total et le nombre de molécules de chacune", async () => {
    const terroirId = plantTerroirs[0].terroirId;
    const expected = byName(plantsOf(terroirId));
    const page: Page = await parcours.plantesDuTerroir({ terroirId });
    expect(page.limit).toBe(48);
    expect(page.total).toBe(expected.length);
    expect(ids(page.items)).toEqual(ids(expected).slice(0, 48));
    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual(["category", "family", "id", "latinName", "moleculeCount", "name", "origin"]);
      const same = plants.find(plant => plant.id === item.id)!;
      expect(item).toMatchObject({
        name: same.name,
        latinName: same.latinName,
        family: same.family,
        origin: same.origin,
        category: same.category,
      });
      expect(item.moleculeCount).toBe(links.filter(link => link.plantId === item.id).length);
    }
  });

  it("filtre par catégorie, par famille et par recherche (nom, nom latin)", async () => {
    const terroirId = plantTerroirs[0].terroirId;
    const all = plantsOf(terroirId);
    const sample = all[0];
    const call = (input: Record<string, unknown>): Promise<Page> => parcours.plantesDuTerroir({ terroirId, ...input });

    expect((await call({ category: sample.category })).total).toBe(all.filter(plant => plant.category === sample.category).length);
    expect((await call({ category: "catégorie-inconnue" })).total).toBe(0);
    expect((await call({ family: sample.family })).total).toBe(all.filter(plant => plant.family === sample.family).length);
    expect((await call({ family: "famille-inconnue" })).total).toBe(0);
    expect(ids((await call({ search: sample.name.toUpperCase() })).items)).toContain(sample.id);
    if (sample.latinName) expect(ids((await call({ search: sample.latinName.toLowerCase() })).items)).toContain(sample.id);
    const none = await call({ search: "aucune-plante-de-ce-nom" });
    expect(none.total).toBe(0);
    expect(none.totalAll).toBe(all.length);
  });

  it("un terroir sans plante ou inconnu rend une liste vide", async () => {
    const page: Page = await parcours.plantesDuTerroir({ terroirId: 2_000_000_000 });
    expect(page).toMatchObject({ items: [], total: 0, totalAll: 0, nextOffset: null });
  });

  it("refuse plus de 200 lignes par page", async () => {
    await expect(parcours.plantesDuTerroir({ terroirId: 1, limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("parcoursOlfactif.moleculesDeLaPlante", () => {
  const moleculesOf = (plantId: number) => {
    const wanted = new Set(links.filter(link => link.plantId === plantId).map(link => link.moleculeId));
    return molecules.filter(molecule => wanted.has(molecule.id));
  };

  it("rend les molécules de la plante, chacune une fois, et le total", async () => {
    const plantId = links[0].plantId;
    const expected = byName(moleculesOf(plantId));
    const page: Page = await parcours.moleculesDeLaPlante({ plantId });
    expect(page.limit).toBe(48);
    expect(page.total).toBe(expected.length);
    expect(ids(page.items)).toEqual(ids(expected).slice(0, 48));
    for (const item of page.items) {
      expect(Object.keys(item).sort()).toEqual(["casNumber", "chemicalClass", "family", "id", "name", "olfactiveProfile"]);
      const same = molecules.find(molecule => molecule.id === item.id)!;
      expect(item).toMatchObject({
        name: same.name,
        casNumber: same.casNumber,
        family: same.family,
        chemicalClass: same.chemicalClass,
        olfactiveProfile: same.olfactiveProfile,
      });
    }
  });

  it("filtre par famille, par classe chimique (« gamme » de la page) et par recherche (nom, profil olfactif)", async () => {
    const plantId = links[0].plantId;
    const all = moleculesOf(plantId);
    const sample = all[0];
    const call = (input: Record<string, unknown>): Promise<Page> => parcours.moleculesDeLaPlante({ plantId, ...input });

    expect((await call({ family: sample.family })).total).toBe(all.filter(molecule => molecule.family === sample.family).length);
    expect((await call({ family: "famille-inconnue" })).total).toBe(0);
    expect((await call({ gamme: sample.chemicalClass })).total).toBe(
      all.filter(molecule => molecule.chemicalClass === sample.chemicalClass).length
    );
    expect((await call({ gamme: "classe-inconnue" })).total).toBe(0);
    expect(ids((await call({ search: sample.name.toUpperCase() })).items)).toContain(sample.id);
    if (sample.olfactiveProfile) {
      expect(ids((await call({ search: sample.olfactiveProfile.toLowerCase() })).items)).toContain(sample.id);
    }
    const none = await call({ search: "aucune-molécule-de-ce-nom" });
    expect(none.total).toBe(0);
    expect(none.totalAll).toBe(all.length);
  });

  it("une plante sans molécule ou inconnue rend une liste vide", async () => {
    const page: Page = await parcours.moleculesDeLaPlante({ plantId: 2_000_000_000 });
    expect(page).toMatchObject({ items: [], total: 0, totalAll: 0, nextOffset: null });
  });
});

describe("parcoursOlfactif.totaux et getFilterOptions", () => {
  it("totaux : les quatre nombres que la page comptait dans le navigateur", async () => {
    expect(await parcours.totaux()).toEqual({
      terroirs: terroirs.length,
      plants: plants.length,
      molecules: molecules.length,
      links: plantTerroirs.length + links.length,
    });
  });

  it("getFilterOptions : les mêmes listes, triées, sans valeur vide", async () => {
    const distinct = (values: unknown[]) => Array.from(new Set(values.filter(Boolean) as string[])).sort();
    expect(await parcours.getFilterOptions()).toEqual({
      climates: distinct(terroirs.map(terroir => terroir.climateType)),
      countries: distinct(terroirs.map(terroir => terroir.country)),
      plantCategories: distinct(plants.map(plant => plant.category)),
      olfactiveFamilies: distinct(plants.map(plant => plant.family)),
      moleculeFamilies: distinct(molecules.map(molecule => molecule.family)),
      gammes: distinct(molecules.map(molecule => molecule.chemicalClass)),
    });
  });
});
