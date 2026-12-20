/**
 * Catalogue des plantes (lot P, étape 3), sur la base de test.
 *
 * `plants.catalogue` sert la page Plantes, `plants.catalogueConservation`
 * la page Conservation : une page de cartes, le total, les filtres appliqués
 * par le serveur, aucune des 80 colonnes de la table en trop.
 * `plants.catalogueFacets` donne les décomptes que les pages tiraient de la
 * table entière.
 *
 * Le test écrit des valeurs d'essai dans les plantes 1 et 2, puis les remet.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invalidatePlantCache } from "./cache";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { weightOf } from "./test-support/poids-des-reponses";

type Page = { items: Record<string, any>[]; total: number; totalAll: number; limit: number; offset: number; nextOffset: number | null };
const plants = (appRouter.createCaller(createPublicContext()) as any).plants as {
  catalogue(input?: Record<string, unknown>): Promise<Page>;
  catalogueConservation(input?: Record<string, unknown>): Promise<Page>;
  catalogueFacets(): Promise<{
    total: number;
    categories: { category: string; count: number }[];
    conservation: Record<string, number>;
    threatened: number;
    natures: Record<string, number>;
  }>;
};

const COLUMNS = ["name", "latin_name", "family", "origin", "category", "climatic_axis", "conservation_status", "cites_appendix", "nature"];
const saved = new Map<number, Record<string, unknown>>();
let count = 0;
let threatened = 0;

beforeAll(async () => {
  const dbName = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : « ${dbName} » n'est pas une base de test.`);
  await withMysqlConnection(async connection => {
    for (const id of [1, 2]) {
      const [rows] = (await connection.query(`SELECT ${COLUMNS.join(", ")} FROM plants WHERE id = ?`, [id])) as unknown as [Record<string, unknown>[]];
      saved.set(id, rows[0]);
    }
    const update = `UPDATE plants SET ${COLUMNS.map(column => `${column} = ?`).join(", ")} WHERE id = ?`;
    await connection.query(update, ["Santal-essai", "Santalum fictum", "Santalaceae-essai", "Mysore-essai", "bois", "bois", "VU", "II", "espèce", 1]);
    await connection.query(update, ["Agar-essai", "Aquilaria ficta", "Thymelaeaceae-essai", "Assam-essai", "resine", "disparition", "CR", "NONE", null, 2]);
    const [totals] = (await connection.query(
      "SELECT COUNT(*) AS n, SUM(conservation_status IS NOT NULL AND conservation_status NOT IN ('NE', 'LC')) AS menacees FROM plants"
    )) as unknown as [{ n: number; menacees: number }[]];
    count = Number(totals[0].n);
    threatened = Number(totals[0].menacees);
  });
  invalidatePlantCache();
});

afterAll(async () => {
  await withMysqlConnection(async connection => {
    for (const [id, row] of saved) {
      await connection.query(`UPDATE plants SET ${COLUMNS.map(column => `${column} = ?`).join(", ")} WHERE id = ?`, [...COLUMNS.map(column => row[column]), id]);
    }
  });
  invalidatePlantCache();
  await closeAllPools().catch(() => undefined);
});

const ids = (page: Page) => page.items.map(item => item.id);

describe("plants.catalogue", () => {
  it("sans argument : 48 cartes au plus, le total et le décalage de la suite", async () => {
    const page = await plants.catalogue();
    expect(page.limit).toBe(48);
    expect(page.items.length).toBe(Math.min(48, count));
    expect(page.total).toBe(count);
    expect(page.totalAll).toBe(count);
    expect(page.nextOffset).toBe(count > 48 ? 48 : null);
  });

  it("refuse plus de 200 lignes par page", async () => {
    await expect(plants.catalogue({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les pages se suivent sans trou ni doublon, par `offset` comme par `cursor`", async () => {
    const whole = await plants.catalogue({ limit: 3 });
    const first = await plants.catalogue({ limit: 2 });
    const second = await plants.catalogue({ limit: 1, cursor: 2 });
    expect([...ids(first), ...ids(second)]).toEqual(ids(whole));
  });

  it("cherche dans le nom, le nom latin, la famille et l'origine, sans casse", async () => {
    expect(ids(await plants.catalogue({ search: "SANTAL-ESSAI" }))).toEqual([1]);
    expect(ids(await plants.catalogue({ search: "santalum fictum" }))).toEqual([1]);
    expect(ids(await plants.catalogue({ search: "santalaceae-essai" }))).toEqual([1]);
    expect(ids(await plants.catalogue({ search: "mysore-essai" }))).toEqual([1]);
  });

  it("filtre par catégorie et par axe climatique", async () => {
    expect(ids(await plants.catalogue({ search: "-essai", category: "resine" }))).toEqual([2]);
    expect(ids(await plants.catalogue({ search: "-essai", climaticAxis: "bois" }))).toEqual([1]);
    const page = await plants.catalogue({ search: "-essai", category: "bois", climaticAxis: "disparition" });
    expect(page.items).toEqual([]);
    expect(page.total).toBe(0);
    expect(page.totalAll).toBe(count);
  });

  it("filtre par nature (lot N4b) ; « non-precisee » retient les plantes sans nature", async () => {
    expect(ids(await plants.catalogue({ search: "-essai", nature: "espèce" }))).toEqual([1]);
    expect(ids(await plants.catalogue({ search: "-essai", nature: "non-precisee" }))).toEqual([2]);
    expect(ids(await plants.catalogue({ search: "-essai", nature: "variété" }))).toEqual([]);
    await expect(plants.catalogue({ nature: "autre" })).rejects.toThrow();
    const [santal] = (await plants.catalogue({ search: "santal-essai" })).items;
    expect(santal.nature).toBe("espèce");
  });

  it("ne renvoie que les colonnes d'une carte, et une page pleine pèse moins de 500 Ko", async () => {
    const page = await plants.catalogue({ limit: 200 });
    const card = ["id", "name", "latinName", "family", "category", "origin", "olfactiveSignature", "chemotypes", "climaticAxis", "botanicalStates", "imageUrl", "nature"];
    for (const item of page.items) expect(Object.keys(item).sort()).toEqual([...card].sort());
    expect(weightOf(page)).toBeLessThan(500 * 1024);
  });
});

describe("plants.catalogueConservation", () => {
  it("ne liste que les espèces menacées, de la plus menacée à la moins menacée", async () => {
    const page = await plants.catalogueConservation({ limit: 200 });
    expect(page.total).toBe(threatened);
    expect(page.totalAll).toBe(threatened);
    const order = ["EX", "EW", "CR", "EN", "VU", "NT", "DD", "LC"];
    const ranks = page.items.map(item => order.indexOf(item.conservation_status));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    for (const item of page.items) expect(["NE", "LC", null]).not.toContain(item.conservation_status);
    expect(ids(page).indexOf(2)).toBeLessThan(ids(page).indexOf(1)); // CR avant VU
  });

  it("porte les champs que lit la carte, dont le nombre de molécules liées", async () => {
    const page = await plants.catalogueConservation({ search: "santal-essai" });
    expect(ids(page)).toEqual([1]);
    const linked = await withMysqlConnection(async connection => {
      const [rows] = (await connection.query("SELECT COUNT(*) AS n FROM plant_molecules WHERE plant_id = 1")) as unknown as [{ n: number }[]];
      return Number(rows[0].n);
    });
    expect(page.items[0]).toEqual({
      id: 1,
      name: "Santal-essai",
      latin_name: "Santalum fictum",
      category: "bois",
      conservation_status: "VU",
      cites_appendix: "II",
      olfactive_signature: expect.anything(),
      molecule_count: linked,
    });
  });

  it("filtre par statut, par annexe CITES et par nom latin", async () => {
    expect(ids(await plants.catalogueConservation({ search: "-essai", status: "CR" }))).toEqual([2]);
    expect(ids(await plants.catalogueConservation({ search: "-essai", cites: "yes" }))).toEqual([1]);
    expect(ids(await plants.catalogueConservation({ search: "-essai", cites: "no" }))).toEqual([2]);
    expect(ids(await plants.catalogueConservation({ search: "AQUILARIA" }))).toEqual([2]);
  });

  it("48 lignes par défaut, 200 au plus", async () => {
    expect((await plants.catalogueConservation()).limit).toBe(48);
    await expect(plants.catalogueConservation({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("plants.catalogueFacets", () => {
  it("compte les plantes par catégorie et les espèces menacées par statut", async () => {
    const facets = await plants.catalogueFacets();
    expect(facets.total).toBe(count);
    expect(facets.categories.reduce((sum, entry) => sum + entry.count, 0)).toBe(count);
    expect(facets.categories.map(entry => entry.category)).toEqual(expect.arrayContaining(["bois", "resine"]));
    expect(facets.threatened).toBe(threatened);
    expect(Object.values(facets.conservation).reduce((sum, n) => sum + n, 0)).toBe(threatened);
    expect(facets.conservation.CR).toBeGreaterThanOrEqual(1);
    expect(facets.conservation.VU).toBeGreaterThanOrEqual(1);
    // Lot N4b : les plantes par nature, « non-precisee » pour une plante sans nature.
    expect(Object.values(facets.natures).reduce((sum, n) => sum + n, 0)).toBe(count);
    expect(facets.natures["espèce"]).toBeGreaterThanOrEqual(1);
    expect(facets.natures["non-precisee"]).toBeGreaterThanOrEqual(1);
  });
});
