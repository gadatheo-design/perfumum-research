/**
 * Recherche rapide côté serveur (lot P, étape 2), sur la base de test.
 *
 * `search.rapide` cherche dans les noms, les synonymes et le numéro CAS,
 * sans tenir compte de la casse ni des accents, et renvoie pour chaque type
 * 20 résultats au plus avec le total ; lot S2 : par mots, voir lot-s2-base.test.ts. Aucune colonne lourde ne sort.
 *
 * Le synonyme et le nom accentué du test sont écrits dans la base de test
 * le temps du test, puis remis comme ils étaient.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { weightOf } from "./test-support/poids-des-reponses";

const caller = appRouter.createCaller(createPublicContext());
const search = (query: string, limit?: number) =>
  (caller as unknown as { search: { rapide(input: { query: string; limit?: number }): Promise<Record<string, any>> } }).search.rapide({ query, limit });

type Saved = { name: string; pubchem_synonyms: unknown; cas_number: string | null };
let saved: Saved | undefined;

beforeAll(async () => {
  const dbName = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : « ${dbName} » n'est pas une base de test.`);
  await withMysqlConnection(async connection => {
    const [rows] = (await connection.query("SELECT name, CAST(pubchem_synonyms AS CHAR) AS pubchem_synonyms, cas_number FROM molecules WHERE id = 2")) as unknown as [Saved[]];
    saved = rows[0];
    await connection.query("UPDATE molecules SET name = ?, pubchem_synonyms = ?, cas_number = ? WHERE id = 2", [
      "Éthanol d'essai",
      JSON.stringify(["Licaréol-essai", "esprit de vin"]),
      "64-17-5",
    ]);
  });
});

afterAll(async () => {
  if (saved) {
    await withMysqlConnection(connection =>
      connection.query("UPDATE molecules SET name = ?, pubchem_synonyms = ?, cas_number = ? WHERE id = 2", [
        saved!.name,
        saved!.pubchem_synonyms,
        saved!.cas_number,
      ])
    );
  }
  await closeAllPools().catch(() => undefined);
});

describe("search.rapide", () => {
  it("renvoie, pour chaque type, 20 résultats au plus et le total", async () => {
    const result = await search("name");
    for (const type of ["molecules", "plants", "recettes"]) {
      expect(Array.isArray(result[type].items), type).toBe(true);
      expect(result[type].items.length, type).toBeLessThanOrEqual(20);
      expect(result[type].total, type).toBeGreaterThanOrEqual(result[type].items.length);
    }
    expect(result.molecules.total).toBeGreaterThan(0);
    expect(result.plants.total).toBeGreaterThan(0);
    expect(result.recettes.total).toBeGreaterThan(0);
    expect(result.total).toBe(result.molecules.total + result.plants.total + result.recettes.total + result.mots.total);
  });

  it("le total compte tout ce qui correspond, même au-delà de la limite", async () => {
    const result = await search("name", 1);
    expect(result.molecules.items).toHaveLength(1);
    expect(result.molecules.total).toBeGreaterThan(1);
  });

  it("trouve une molécule par son nom, sans casse ni accents", async () => {
    for (const query of ["éthanol d'essai", "ETHANOL D'ESSAI", "ethanol d"]) {
      const result = await search(query);
      expect(result.molecules.items.map((m: { id: number }) => m.id), query).toContain(2);
    }
  });

  it("trouve une molécule par un synonyme", async () => {
    const result = await search("licareol-essai");
    expect(result.molecules.items.map((m: { id: number }) => m.id)).toEqual([2]);
    expect(result.molecules.total).toBe(1);
  });

  it("trouve une molécule par son numéro CAS", async () => {
    const result = await search("64-17-5");
    expect(result.molecules.items.map((m: { id: number }) => m.id)).toEqual([2]);
  });

  it("trouve une plante par son nom latin", async () => {
    const result = await search("exemplum fictum");
    expect(result.plants.total).toBeGreaterThan(0);
    expect(result.plants.items[0]).toHaveProperty("latinName");
  });

  it("un joker de la saisie est cherché tel quel", async () => {
    const result = await search("%");
    expect(result.molecules.total).toBe(0);
  });

  it("ne renvoie que les champs de la liste de résultats", async () => {
    const result = await search("name");
    expect(Object.keys(result.molecules.items[0]).sort()).toEqual(["casNumber", "family", "id", "name", "raison"]);
    expect(Object.keys(result.plants.items[0]).sort()).toEqual(["family", "id", "latinName", "name", "raison"]);
    expect(Object.keys(result.recettes.items[0]).sort()).toEqual(["category", "id", "name", "raison"]);
    // 60 résultats au plus, quelques champs courts : loin des listes entières.
    expect(weightOf(result)).toBeLessThan(20_000);
  });

  it("refuse une limite au-dessus de 20 et une saisie vide", async () => {
    await expect(search("name", 21)).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(search("   ")).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
