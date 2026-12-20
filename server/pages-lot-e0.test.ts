/**
 * Lot E0 — ce que renvoient les procédures dont dépendaient les pages qui
 * plantaient. Le garde-fou (standalone-garde-fou.test.ts) ouvre les pages
 * dans Chromium ; ce test-ci regarde la réponse du serveur sur la base de
 * test (deploy/test-db/load.mjs : 3 lignes par table).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { enrichLandraceTerpenes } from "./terpene-enrichment";

/** Compte administrateur : plusieurs procédures vérifiées ici sont réservées depuis le lot D0. */
const ADMIN_USER = {
  id: 999_001,
  openId: "test-admin",
  name: "Administrateur de test",
  email: "admin@exemple.test",
  loginMethod: "test",
  role: "admin" as const,
  createdAt: new Date("2026-01-01T12:00:00Z"),
  updatedAt: new Date("2026-01-01T12:00:00Z"),
  lastSignedIn: new Date("2026-01-01T12:00:00Z"),
};

const caller = appRouter.createCaller({
  req: { headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
  user: ADMIN_USER,
});

describe("lot E0 : procédures des pages réparées", () => {
  beforeAll(() => {
    const name = new URL(process.env.DATABASE_URL ?? "mysql://x/absente").pathname.slice(1);
    if (!/_test$/.test(name)) throw new Error("Ce test demande la base de test (nom en « _test »).");
  });

  // /protocoles : la page cherche le niveau « expert » dans byDifficulty.
  it("protocols.getStats : total, et deux listes de décomptes", async () => {
    const stats = await caller.protocols.getStats();
    expect(Number(stats.total)).toBe(3);

    expect(Array.isArray(stats.byDifficulty)).toBe(true);
    expect(Array.isArray(stats.byCategory)).toBe(true);
    const sum = (rows: Array<{ count: unknown }>) => rows.reduce((total, row) => total + Number(row.count), 0);
    expect(sum(stats.byDifficulty)).toBe(3);
    expect(sum(stats.byCategory)).toBe(3);
    expect(stats.byDifficulty[0]).toHaveProperty("difficulty_level");
    expect(stats.byCategory[0]).toHaveProperty("category");
  });
});

/**
 * Suite du 06.12 — pannes relevées par la session du lot E sur la base de
 * test, et points 6 et 8 de « Ce qui reste ouvert ».
 */
describe("lot E0, suite du 06.12 : procédures des pages réparées", () => {
  beforeAll(() => {
    const name = new URL(process.env.DATABASE_URL ?? "mysql://x/absente").pathname.slice(1);
    if (!/_test$/.test(name)) throw new Error("Ce test demande la base de test (nom en « _test »).");
  });

  const sum = (rows: Array<{ count: unknown }>) => rows.reduce((total, row) => total + Number(row.count), 0);

  // Point 6 : même faute que protocols.getStats (une ligne prise pour la liste).
  it("recipes.getStats : total, et deux listes de décomptes", async () => {
    const stats = await caller.recipes.getStats();
    expect(Number(stats.total)).toBe(3);
    expect(Array.isArray(stats.byDifficulty)).toBe(true);
    expect(Array.isArray(stats.byCollection)).toBe(true);
    expect(sum(stats.byDifficulty)).toBe(3);
    expect(sum(stats.byCollection)).toBe(3);
    expect(stats.byDifficulty[0]).toHaveProperty("difficulty_level");
    expect(stats.byCollection[0]).toHaveProperty("collection");
  });

  // /admin/liaison-cigarillos-molecules : « g.map is not a function ».
  it("cigarilloMoleculeLinks.list : la liste des liaisons, pas la première", async () => {
    const links = await caller.cigarilloMoleculeLinks.list();
    expect(Array.isArray(links)).toBe(true);
    expect(links).toHaveLength(3);
    expect(links[0]).toMatchObject({ cigarillo_recipe_id: expect.any(Number), molecule_id: expect.any(Number) });
    expect(links[0]).toHaveProperty("recipe_name");
    expect(links[0]).toHaveProperty("molecule_name");

    const filtered = await caller.cigarilloMoleculeLinks.list({ moleculeId: 2 });
    expect(filtered.map((link: { molecule_id: number }) => link.molecule_id)).toEqual([2]);
  });

  it("cigarilloMoleculeLinks.stats : les décomptes de la table, pas des zéros", async () => {
    expect(await caller.cigarilloMoleculeLinks.stats()).toEqual({ totalLinks: 3, recipesWithLinks: 3, moleculesLinked: 3 });
  });

  // /inventory-dashboard : SUM() d'une colonne DECIMAL arrive en texte.
  it("rawMaterials.getInventoryStats : des nombres", async () => {
    const stats = await caller.rawMaterials.getInventoryStats();
    expect(stats.totalEntries).toBe(3);
    expect(stats.totalValue).toBe(6); // 1.00 + 2.00 + 3.00
    expect(stats.recentEntries).toHaveLength(3);
  });

  // /recipe-network : la vraie composition, celle de la fiche recette.
  it("recette.getNetwork : les liens sont ceux de la fiche recette", async () => {
    const network = await caller.recette.getNetwork();
    expect(network.shown).toEqual({ recettes: 3, molecules: 3, liens: 3 });
    expect(network.totalRecettes).toBe(3);
    // Une relation, une table (lot N4a) : la composition ne se lit plus que
    // dans molecules_recettes ; recette_molecules, vidée par n4-recettes.mjs,
    // n'est plus lue.
    expect(network.bySource).toEqual({ molecules_recettes: 3, recette_molecules: 0 });
    expect(network.tables).toEqual({ molecules_recettes: 3 });

    for (const recetteId of [1, 2, 3]) {
      const fiche = await caller.recette.getById({ id: recetteId });
      const onSheet = (fiche?.molecules ?? []).map(molecule => `molecule-${molecule.id}`).sort();
      const onGraph = network.links.filter(link => link.source === `recipe-${recetteId}`).map(link => link.target).sort();
      expect(onGraph).toEqual(onSheet);
      expect(network.nodes.find(node => node.id === `recipe-${recetteId}`)?.name).toBe(fiche?.recette.name);
    }
  });
});

/**
 * Point 8 — l'enrichissement des landraces écrivait du texte dans la colonne
 * JSON dominant_terpenes. Deux landraces d'essai, retirées à la fin : l'une
 * sans valeur (elle reçoit un objet JSON), l'autre avec une valeur (elle la
 * garde : l'enrichissement ne touche pas à une valeur existante).
 */
describe("lot E0, suite du 06.12 : l'enrichissement des landraces écrit du JSON", () => {
  const SLUGS = ["essai-lot-e0-sans-valeur", "essai-lot-e0-avec-valeur"] as const;
  const EXISTING = { myrcene: 12, limonene: 3 };

  const cleanUp = () =>
    withMysqlConnection(async connection => {
      await connection.query(
        "DELETE FROM landrace_terpenes WHERE landrace_id IN (SELECT id FROM cannabis_landraces WHERE slug IN (?, ?))",
        [...SLUGS]
      );
      await connection.query("DELETE FROM cannabis_landraces WHERE slug IN (?, ?)", [...SLUGS]);
    });

  beforeAll(async () => {
    const name = new URL(process.env.DATABASE_URL ?? "mysql://x/absente").pathname.slice(1);
    if (!/_test$/.test(name)) throw new Error("Ce test demande la base de test (nom en « _test »).");
    await cleanUp();
    await withMysqlConnection(async connection => {
      // Noms que l'enrichissement reconnaît (table PROFILES).
      await connection.query("INSERT INTO cannabis_landraces (name, slug, dominant_terpenes) VALUES (?, ?, NULL)", [
        "Afghan Kush essai",
        SLUGS[0],
      ]);
      await connection.query("INSERT INTO cannabis_landraces (name, slug, dominant_terpenes) VALUES (?, ?, ?)", [
        "Durban Poison essai",
        SLUGS[1],
        JSON.stringify(EXISTING),
      ]);
    });
  });

  afterAll(cleanUp);

  it("une landrace sans valeur reçoit un objet JSON ; une valeur existante n'est pas remplacée", async () => {
    const result = await enrichLandraceTerpenes();
    expect(result.results.filter((entry: { status: string }) => entry.status === "enriched")).toHaveLength(2);

    const rows = await withMysqlConnection(async connection => {
      const [found] = await connection.query(
        `SELECT slug, JSON_TYPE(dominant_terpenes) AS forme, dominant_terpenes AS valeur,
                (SELECT COUNT(*) FROM landrace_terpenes WHERE landrace_id = cannabis_landraces.id) AS terpenes
           FROM cannabis_landraces WHERE slug IN (?, ?) ORDER BY slug DESC`,
        [...SLUGS]
      );
      return found as Array<{ slug: string; forme: string; valeur: Record<string, number>; terpenes: number }>;
    });

    expect(rows.map(row => [row.slug, row.forme, Number(row.terpenes)])).toEqual([
      [SLUGS[0], "OBJECT", 5],
      [SLUGS[1], "OBJECT", 5],
    ]);
    // Afghan Kush dans la table du code : nom → nombre entier.
    expect(rows[0]!.valeur).toEqual({ Myrcene: 45, "β-Caryophyllene": 18, Linalool: 15, Limonene: 12, "α-Pinene": 8 });
    expect(rows[1]!.valeur).toEqual(EXISTING);
  });

  it("les landraces de la base de test, qui ont déjà leurs terpènes, ne sont pas touchées", async () => {
    const rows = await withMysqlConnection(async connection => {
      const [found] = await connection.query("SELECT slug, JSON_TYPE(dominant_terpenes) AS forme FROM cannabis_landraces WHERE slug LIKE 'slug-%' ORDER BY id");
      return found as Array<{ slug: string; forme: string }>;
    });
    expect(rows.map(row => row.forme)).toEqual(["ARRAY", "ARRAY", "ARRAY"]);
  });
});
