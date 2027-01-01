/**
 * Lot L0 : `search.global` trie avant de couper, sur la base de test.
 *
 * Pour chacun des onze types, douze fiches inventées : onze « Goudron poudré n » (les lettres
 * « oud », pas le mot), puis, créée en dernier, « Oud de Papouasie ». Les lignes sont retirées à la fin.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { globalSearch } from "./db/analytics";
import { crossSearch } from "./db/plants-cross-search";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { cloner } from "./test-support/nettoyageLignes";

const BASE = 9_720_000;
const FIN = BASE + 99;
const HAN = BASE + 50;
const TABLES = {
  molecules: ["molecules", "name"],
  recettes: ["recettes", "name"],
  plants: ["plants", "name"],
  accords: ["accords", "name"],
  terpProfiles: ["terp_profiles", "name"],
  finalRecipes: ["final_recipes", "name"],
  civilisations: ["traditions_olfactives", "name"],
  prototypes: ["prototypes", "name"],
  glossary: ["glossary", "term"],
  rawMaterials: ["raw_materials", "name"],
  terroirs: ["terroirs", "name"],
} as const;
/** Codes uniques trop courts pour le jeton de `cloner`. */
const CODES: Record<string, string> = { terp_profiles: "profile_id", final_recipes: "recipe_id", prototypes: "code" };
const code = (table: string, n: number) => (CODES[table] ? { [CODES[table]]: `L0-${n}` } : {});
const TYPES = Object.keys(TABLES) as Array<keyof typeof TABLES>;

const contexte = (user?: TrpcContext["user"]) => ({ ...createPublicContext(), ...(user ? { user } : {}) });
const visiteur = appRouter.createCaller(contexte());
const admin = appRouter.createCaller(contexte({ id: 1, openId: "l0-admin", name: "Admin", role: "admin" } as TrpcContext["user"]));

async function nettoyer() {
  await withMysqlConnection(async conn => {
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", [BASE, FIN]);
    for (const [table] of Object.values(TABLES)) await conn.query(`DELETE FROM \`${table}\` WHERE id BETWEEN ? AND ?`, [BASE, FIN]);
  });
}

beforeAll(async () => {
  const nom = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(nom)) throw new Error(`Refus : « ${nom} » n'est pas une base de test.`);
  await nettoyer();
  await withMysqlConnection(async conn => {
    for (const [table, colonne] of Object.values(TABLES)) {
      // Du plus grand numéro au plus petit : l'ordre de création n'est pas l'ordre alphabétique.
      for (let n = 1; n <= 11; n++) await cloner(conn, table, { id: BASE + n, ...code(table, n), [colonne]: `Goudron poudré ${12 - n}` });
      await cloner(conn, table, { id: BASE + 12, ...code(table, 12), [colonne]: "Oud de Papouasie" });
    }
    await cloner(conn, "plants", { id: HAN, name: "海南沉香" });
  });
}, 60_000);

afterAll(async () => {
  await nettoyer();
  await closeAllPools().catch(() => undefined);
});

describe("search.global : ramasser, trier, couper", () => {
  it("la fiche qui porte le mot sort, seule et première, dans chaque type", async () => {
    const r = await globalSearch("oud", 50, true);
    for (const type of TYPES) expect(r[type].map(x => x.name), type).toEqual(["Oud de Papouasie"]);
    expect(r.plants[0]).toMatchObject({ matchType: "exact", id: BASE + 12 });
    // Onze types, et un mot du corpus (lot S2).
    expect(r.mots.map(m => m.cle)).toEqual(["ud"]);
    expect(r.total).toBe(12);
    expect(r.correspondances).toBe(12);
  });

  it("à rang égal, l'ordre alphabétique ; le total compte les lignes rendues, `correspondances` toutes", async () => {
    const r = await globalSearch("goudron", 50, true);
    for (const type of TYPES) {
      expect(r[type].map(x => x.name), type).toEqual([1, 2, 3, 4, 5, 6].map(n => `Goudron poudré ${n}`));
    }
    expect(r.total).toBe(66);
    expect(r.correspondances).toBe(121);
  });

  it("deux appels identiques rendent la même page", async () => {
    expect(await globalSearch("goudron", 50, true)).toEqual(await globalSearch("goudron", 50, true));
  });

  it("une requête chinoise n'est plus jetée", async () => {
    expect((await globalSearch("沉香", 50, true)).plants.map(p => p.id)).toEqual([HAN]);
  });

  it("une plante masquée ne sort pas pour un visiteur, et sort pour l'administration", async () => {
    expect((await visiteur.search.global({ query: "Papouasie" })).plants).toHaveLength(1);
    await withMysqlConnection(conn => conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai L0', 'essai')", [BASE + 12]));
    const vue = await visiteur.search.global({ query: "Papouasie" });
    expect(vue.plants).toEqual([]);
    expect(vue.correspondances).toBe(10);
    expect((await admin.search.global({ query: "Papouasie" })).plants).toHaveLength(1);
    await withMysqlConnection(conn => conn.query("DELETE FROM plantes_masquees WHERE plant_id = ?", [BASE + 12]));
  });
});

describe("recherche croisée : les mêmes mots", () => {
  it("« oud » trouve l'oud, pas le goudron", async () => {
    const r = await crossSearch({ searchQuery: "oud" });
    for (const liste of [r.plants, r.molecules, r.terroirs]) expect(liste.map(x => x.name)).toEqual(["Oud de Papouasie"]);
  });
  it("une requête courte ou non latine reste cherchée", async () => {
    expect((await crossSearch({ searchQuery: "沉香" })).plants.map(p => p.id)).toEqual([HAN]);
    expect((await crossSearch({ searchQuery: "11" })).plants.map(p => p.name)).toEqual(["Goudron poudré 11"]);
  });
});
