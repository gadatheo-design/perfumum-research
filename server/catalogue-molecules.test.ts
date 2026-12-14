/**
 * Catalogue des molécules (lot P, étape 3), sur la base de test.
 *
 * `molecules.catalogue` sert la page Molécules page par page : limite par
 * défaut, total renvoyé, filtres appliqués par le serveur, aucune colonne
 * lourde. `molecules.catalogueFacets` donne ce que proposent les listes
 * déroulantes, que la page tirait de la table entière.
 *
 * Le test écrit des valeurs d'essai dans la molécule 2, puis les remet.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { invalidateMoleculeCache } from "./cache";
import { MOLECULE_HEAVY_FIELDS } from "./db/molecules";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { weightOf } from "./test-support/poids-des-reponses";

type Page = {
  items: Record<string, any>[];
  total: number;
  totalAll: number;
  limit: number;
  offset: number;
  nextOffset: number | null;
};
const molecules = (appRouter.createCaller(createPublicContext()) as any).molecules as {
  catalogue(input?: Record<string, unknown>): Promise<Page>;
  catalogueFacets(): Promise<{ total: number; families: string[]; chemicalClasses: string[]; olfactiveProfiles: string[] }>;
};

const COLUMNS = ["family", "olfactiveProfile", "emotionalResonance", "concentration", "validation_status", "molecularWeight"];
let saved: Record<string, unknown> | undefined;
let count = 0;

beforeAll(async () => {
  const dbName = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : « ${dbName} » n'est pas une base de test.`);
  await withMysqlConnection(async connection => {
    const [rows] = (await connection.query(`SELECT ${COLUMNS.join(", ")} FROM molecules WHERE id = 2`)) as unknown as [Record<string, unknown>[]];
    saved = rows[0];
    await connection.query(
      "UPDATE molecules SET family = ?, olfactiveProfile = ?, emotionalResonance = ?, concentration = ?, validation_status = ?, molecularWeight = ? WHERE id = 2",
      ["Famille-essai", "terre mouillée, Humus-essai", "Apaisement-essai", "5%", "brouillon", 154]
    );
    const [totals] = (await connection.query("SELECT COUNT(*) AS n FROM molecules")) as unknown as [{ n: number }[]];
    count = Number(totals[0].n);
  });
  invalidateMoleculeCache();
});

afterAll(async () => {
  if (saved) {
    await withMysqlConnection(connection =>
      connection.query(`UPDATE molecules SET ${COLUMNS.map(column => `${column} = ?`).join(", ")} WHERE id = 2`, COLUMNS.map(column => saved![column]))
    );
    invalidateMoleculeCache();
  }
  await closeAllPools().catch(() => undefined);
});

const ids = (page: Page) => page.items.map(item => item.id);

describe("molecules.catalogue", () => {
  it("sans argument : 48 cartes au plus, le total et le décalage de la suite", async () => {
    const page = await molecules.catalogue();
    expect(page.limit).toBe(48);
    expect(page.offset).toBe(0);
    expect(page.items.length).toBe(Math.min(48, count));
    expect(page.total).toBe(count);
    expect(page.totalAll).toBe(count);
    expect(page.nextOffset).toBe(count > 48 ? 48 : null);
  });

  it("refuse plus de 200 lignes par page", async () => {
    await expect(molecules.catalogue({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(molecules.catalogue({ limit: 200 })).resolves.toBeTruthy();
  });

  it("les pages se suivent sans trou ni doublon", async () => {
    const first = await molecules.catalogue({ limit: 2 });
    const second = await molecules.catalogue({ limit: 2, offset: 2 });
    expect(first.items.length).toBe(2);
    expect(first.nextOffset).toBe(2);
    expect(ids(second).some(id => ids(first).includes(id))).toBe(false);
    const whole = await molecules.catalogue({ limit: 4 });
    expect([...ids(first), ...ids(second)]).toEqual(ids(whole));
  });

  it("`cursor` vaut `offset` : c'est ce qu'envoie une liste qui se prolonge", async () => {
    const byOffset = await molecules.catalogue({ limit: 2, offset: 1 });
    const byCursor = await molecules.catalogue({ limit: 2, cursor: 1 });
    expect(ids(byCursor)).toEqual(ids(byOffset));
  });

  it("filtre par famille, côté serveur", async () => {
    const page = await molecules.catalogue({ family: "Famille-essai" });
    expect(ids(page)).toEqual([2]);
    expect(page.total).toBe(1);
    expect(page.totalAll).toBe(count);
  });

  it("cherche dans le nom, le profil olfactif et la résonance, sans tenir compte de la casse", async () => {
    expect(ids(await molecules.catalogue({ search: "HUMUS-ESSAI" }))).toEqual([2]);
    expect(ids(await molecules.catalogue({ search: "apaisement-essai" }))).toEqual([2]);
  });

  it("filtre par note olfactive, par gamme et par statut de validation", async () => {
    expect(ids(await molecules.catalogue({ profiles: ["humus-essai"] }))).toEqual([2]);
    expect(ids(await molecules.catalogue({ gamme: "petrichor", family: "Famille-essai" }))).toEqual([2]);
    expect(ids(await molecules.catalogue({ gamme: "glaciaire", family: "Famille-essai" }))).toEqual([]);
    expect(ids(await molecules.catalogue({ validation: "brouillon", family: "Famille-essai" }))).toEqual([2]);
    expect(ids(await molecules.catalogue({ validation: "valide", family: "Famille-essai" }))).toEqual([]);
  });

  it("applique les bornes des curseurs : concentration lue dans le texte, masse molaire", async () => {
    // « 5% » est hors des bornes par défaut de la page (0,0001 à 0,1).
    expect(ids(await molecules.catalogue({ family: "Famille-essai", concentration: [0.0001, 0.1] }))).toEqual([]);
    expect(ids(await molecules.catalogue({ family: "Famille-essai", concentration: [1, 10] }))).toEqual([2]);
    expect(ids(await molecules.catalogue({ family: "Famille-essai", molecularWeight: [0, 100] }))).toEqual([]);
    expect(ids(await molecules.catalogue({ family: "Famille-essai", molecularWeight: [100, 200] }))).toEqual([2]);
  });

  it("filtre par famille chimique, d'après la table de liaison", async () => {
    const linked = await withMysqlConnection(async connection => {
      const [rows] = (await connection.query("SELECT moleculeId FROM molecule_chemical_families WHERE chemicalFamilyId = 1")) as unknown as [{ moleculeId: number }[]];
      return [...new Set(rows.map(row => row.moleculeId))].sort((a, b) => a - b);
    });
    expect(linked.length).toBeGreaterThan(0);
    const page = await molecules.catalogue({ chemicalFamilyId: 1, limit: 200 });
    expect(ids(page).sort((a, b) => a - b)).toEqual(linked.slice(0, 200));
    expect(page.total).toBe(linked.length);
  });

  it("ne renvoie aucune colonne lourde, et une page pleine pèse moins de 500 Ko", async () => {
    const page = await molecules.catalogue({ limit: 200 });
    for (const item of page.items) {
      for (const heavy of MOLECULE_HEAVY_FIELDS) expect(Object.keys(item), heavy).not.toContain(heavy);
    }
    expect(Object.keys(page.items[0])).toEqual(expect.arrayContaining(["id", "name", "family", "olfactiveProfile", "radarIntensity"]));
    expect(weightOf(page)).toBeLessThan(500 * 1024);
  });

  it("la vue « export » porte les colonnes du fichier CSV", async () => {
    const page = await molecules.catalogue({ vue: "export", limit: 2 });
    expect(Object.keys(page.items[0])).toEqual(expect.arrayContaining(["id", "name", "casNumber", "smiles", "flavornetPercepts"]));
  });
});

describe("molecules.catalogueFacets", () => {
  it("donne les familles, les classes et les notes olfactives de tout le catalogue", async () => {
    const facets = await molecules.catalogueFacets();
    expect(facets.total).toBe(count);
    expect(facets.families).toContain("Famille-essai");
    expect(facets.olfactiveProfiles).toEqual(expect.arrayContaining(["terre mouillée", "Humus-essai"]));
    expect(Array.isArray(facets.chemicalClasses)).toBe(true);
  });
});
