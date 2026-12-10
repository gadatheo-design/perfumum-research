/**
 * Ordre alphabétique naturel des listes publiques (lot P, étape 4), sur la
 * base de test (MySQL 8 ou TiDB).
 *
 * Le test renomme le temps de son passage quatre molécules, trois plantes,
 * trois recettes et trois terroirs, puis remet les noms. Chaque liste
 * publique rangée par nom doit les rendre dans l'ordre naturel, pas dans
 * celui des codes de caractères (utf8mb4_bin).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invalidateMoleculeCache, invalidatePlantCache, invalidateRecetteCache } from "./cache";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";

const caller = appRouter.createCaller(createPublicContext()) as any;
/** `plants.list` est réservée à l'administration depuis l'étape 5 du lot P. */
const admin = appRouter.createCaller(createAdminContext()) as any;

/** Noms d'essai, dans l'ordre naturel attendu. Ordre binaire : Benzaldéhyde, zingérone, Éthanol, α-Pinène. */
const NATUREL = ["essai-tri α-Pinène", "essai-tri Benzaldéhyde", "essai-tri Éthanol", "essai-tri zingérone"];
/** Dans quel ordre les noms sont écrits sur les lignes (pour que l'ordre des identifiants ne soit pas l'ordre attendu). */
const ECRITURE = [3, 0, 2, 1];

const TABLES = ["molecules", "plants", "recettes", "terroirs"] as const;
type Table = (typeof TABLES)[number];
const saved: Record<Table, { id: number; name: string }[]> = { molecules: [], plants: [], recettes: [], terroirs: [] };
/** Identifiants des lignes renommées, dans l'ordre naturel de leurs noms d'essai. */
const expected: Record<Table, number[]> = { molecules: [], plants: [], recettes: [], terroirs: [] };

function invalidate() {
  invalidateMoleculeCache();
  invalidatePlantCache();
  invalidateRecetteCache();
}

beforeAll(async () => {
  const dbName = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : « ${dbName} » n'est pas une base de test.`);
  await withMysqlConnection(async connection => {
    for (const table of TABLES) {
      const [rows] = (await connection.query(`SELECT id, name FROM ${table} ORDER BY id LIMIT 4`)) as unknown as [{ id: number; name: string }[]];
      saved[table] = rows;
      // Avec trois lignes : les trois premiers noms d'essai, écrits dans un ordre mêlé.
      const order = rows.length === 4 ? ECRITURE : [2, 0, 1];
      const byName: { id: number; rank: number }[] = [];
      for (let i = 0; i < rows.length; i++) {
        await connection.query(`UPDATE ${table} SET name = ? WHERE id = ?`, [NATUREL[order[i]], rows[i].id]);
        byName.push({ id: rows[i].id, rank: order[i] });
      }
      expected[table] = byName.sort((a, b) => a.rank - b.rank).map(row => row.id);
    }
  });
  invalidate();
});

afterAll(async () => {
  await withMysqlConnection(async connection => {
    for (const table of TABLES) {
      for (const row of saved[table]) await connection.query(`UPDATE ${table} SET name = ? WHERE id = ?`, [row.name, row.id]);
    }
  }).catch(() => undefined);
  invalidate();
  await closeAllPools().catch(() => undefined);
});

/** Les lignes renommées, dans l'ordre où la liste les rend. */
const renamed = (rows: { id: number }[], table: Table) => rows.map(row => row.id).filter(id => expected[table].includes(id));

describe("ordre naturel des listes publiques", () => {
  it("molecules.catalogue (page Molécules)", async () => {
    const page = await caller.molecules.catalogue({ search: "essai-tri", limit: 200 });
    expect(renamed(page.items, "molecules")).toEqual(expected.molecules);
  });

  it("molecules.listPage (listes chargées page par page)", async () => {
    const page = await caller.molecules.listPage({ search: "essai-tri", limit: 1000 });
    expect(renamed(page.items, "molecules")).toEqual(expected.molecules);
  });

  it("recherche rapide", async () => {
    const result = await caller.search.rapide({ query: "essai-tri" });
    expect(renamed(result.molecules.items, "molecules")).toEqual(expected.molecules);
    expect(renamed(result.plants.items, "plants")).toEqual(expected.plants);
    expect(renamed(result.recettes.items, "recettes")).toEqual(expected.recettes);
  });

  it("plants.catalogue (page Plantes), plants.listPage et plants.list", async () => {
    const page = await caller.plants.catalogue({ search: "essai-tri", limit: 200 });
    expect(renamed(page.items, "plants")).toEqual(expected.plants);
    const listPage = await caller.plants.listPage({ search: "essai-tri", limit: 500, fields: ["name"] });
    expect(renamed(listPage.items, "plants")).toEqual(expected.plants);
    expect(renamed(await admin.plants.list(), "plants")).toEqual(expected.plants);
  });

  it("recettes.catalogue, tri par nom dans les deux sens", async () => {
    const asc = await caller.recettes.catalogue({ search: "essai-tri", sort: "name-asc", limit: 200 });
    expect(renamed(asc.items, "recettes")).toEqual(expected.recettes);
    const desc = await caller.recettes.catalogue({ search: "essai-tri", sort: "name-desc", limit: 200 });
    expect(renamed(desc.items, "recettes")).toEqual([...expected.recettes].reverse());
  });

  it("terroirs.getAll et parcoursOlfactif.terroirs", async () => {
    expect(renamed(await caller.terroirs.getAll(), "terroirs")).toEqual(expected.terroirs);
    const page = await caller.parcoursOlfactif.terroirs({ search: "essai-tri", limit: 200 });
    expect(renamed(page.items, "terroirs")).toEqual(expected.terroirs);
  });
});
