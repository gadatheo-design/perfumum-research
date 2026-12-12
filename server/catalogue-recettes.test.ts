/**
 * Catalogue des recettes (lot P, étape 3), sur la base de test.
 *
 * `recettes.catalogue` sert la page Recettes page par page : limite par
 * défaut, total renvoyé, filtres et tri appliqués par le serveur. Les cartes
 * sont celles de `recettes.listWithRadar`, que la page recevait en entier.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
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
  families: string[];
};
const caller = appRouter.createCaller(createPublicContext()) as any;
const catalogue = (input?: Record<string, unknown>): Promise<Page> => caller.recettes.catalogue(input);

let all: Record<string, any>[] = [];

beforeAll(async () => {
  all = await caller.recettes.listWithRadar();
});

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

const ids = (rows: Record<string, any>[]) => rows.map(row => row.id);

describe("recettes.catalogue", () => {
  it("sans argument : 48 cartes au plus, les plus récentes d'abord, et le total", async () => {
    const page = await catalogue();
    const named = all.filter(recette => recette.name);
    expect(page.limit).toBe(48);
    expect(page.total).toBe(named.length);
    expect(page.totalAll).toBe(all.length);
    expect(ids(page.items)).toEqual(ids([...named].sort((a, b) => b.id - a.id)).slice(0, 48));
    expect(page.nextOffset).toBe(named.length > 48 ? 48 : null);
  });

  it("renvoie les cartes telles que la page les recevait", async () => {
    const page = await catalogue({ limit: 1 });
    const same = all.find(recette => recette.id === page.items[0].id);
    expect(page.items[0]).toEqual(same);
  });

  it("refuse plus de 200 lignes par page", async () => {
    await expect(catalogue({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les pages se suivent sans trou ni doublon, par `offset` comme par `cursor`", async () => {
    const whole = await catalogue({ limit: 3 });
    const first = await catalogue({ limit: 2 });
    const second = await catalogue({ limit: 1, cursor: 2 });
    expect([...ids(first.items), ...ids(second.items)]).toEqual(ids(whole.items));
  });

  it("filtre par nom et par catégorie, côté serveur", async () => {
    const sample = all.find(recette => recette.name && recette.category)!;
    const byName = await catalogue({ search: String(sample.name).toUpperCase() });
    expect(ids(byName.items)).toContain(sample.id);
    for (const item of byName.items) expect(String(item.name).toLowerCase()).toContain(String(sample.name).toLowerCase());
    const byFamily = await catalogue({ family: sample.category, limit: 200 });
    expect(byFamily.total).toBe(all.filter(recette => recette.name && recette.category === sample.category).length);
    for (const item of byFamily.items) expect(item.category).toBe(sample.category);
    expect((await catalogue({ search: "aucune-recette-de-ce-nom" })).items).toEqual([]);
  });

  it("trie par nom et par intensité", async () => {
    const byName = await catalogue({ sort: "name-asc", limit: 200 });
    const names = byName.items.map(item => item.name as string);
    expect(names).toEqual([...names].sort((a, b) => a.localeCompare(b, "fr")));
    const byIntensity = await catalogue({ sort: "intensity-desc", limit: 200 });
    const intensities = byIntensity.items.map(item => item.intensity || 0);
    expect(intensities).toEqual([...intensities].sort((a, b) => b - a));
  });

  it("applique les bornes du radar, comme recettes.listWithRadar", async () => {
    const expected = await caller.recettes.listWithRadar({ intensityMin: 1, freshnessMax: 99 });
    const page = await catalogue({ intensityMin: 1, freshnessMax: 99, limit: 200 });
    expect(page.totalAll).toBe(expected.length);
    expect(page.total).toBe(expected.filter((recette: any) => recette.name).length);
  });

  it("donne les catégories présentes, pour la liste déroulante", async () => {
    const page = await catalogue({ limit: 1 });
    expect(page.families).toEqual([...new Set(all.map(recette => recette.category).filter(Boolean))]);
  });
});
