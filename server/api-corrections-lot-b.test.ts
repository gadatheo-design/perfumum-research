/**
 * Lot B, étape 2 — non-régression des procédures corrigées.
 *
 * Le test de fumée (api-smoke.test.ts) vérifie qu'elles ne plantent plus ;
 * celui-ci vérifie ce qu'elles renvoient sur la base de test
 * (deploy/test-db/load.mjs : 3 lignes par table, plus une 4e molécule qui
 * double le nom de la première, sans QID Wikidata ni numéro CAS).
 */
import { beforeAll, describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import { getDb } from "./db";
import { getMysqlConnection } from "./db/mysqlPool";
import { queryRows } from "./db/rawQuery";
import { appRouter } from "./routers";
import { main as verifierMain } from "./verifier-tidb";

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

const anonymous = appRouter.createCaller({
  req: { headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
  user: null,
});

describe("lot B : procédures corrigées", () => {
  beforeAll(() => {
    const name = new URL(process.env.DATABASE_URL ?? "mysql://x/absente").pathname.slice(1);
    if (!/_test$/.test(name)) throw new Error("Ce test demande la base de test (nom en « _test »).");
  });

  it("dataQuality.getMetrics compte les recettes dans `recettes`", async () => {
    const metrics = await caller.dataQuality.getMetrics();
    expect(Number((metrics?.recipes as { total: unknown }).total)).toBe(3);
  });

  it("moleculeManager : décomptes sans plant_molecules.id", async () => {
    const molecules = await caller.moleculeManager.getMolecules();
    expect(molecules.find(m => m.id === 1)?.plantLinks).toBe(1);
    expect(molecules.find(m => m.id === 4)?.plantLinks).toBe(0);

    const plants = await caller.moleculeManager.getPlants();
    expect(plants.map(p => p.moleculeLinks)).toEqual([1, 1, 1]);

    const { relations, total } = await caller.moleculeManager.getPlantMoleculeRelations({});
    expect(total).toBe(3);
    expect(relations[0]).toMatchObject({ plant_id: 1, molecule_id: 1, molecule_cas: "101-01-1" });
  });

  it("moleculeManager.getDuplicateGroups détaille les doublons (formule, plantes, recettes)", async () => {
    const groups = await caller.moleculeManager.getDuplicateGroups();
    expect(groups).toHaveLength(1);
    expect(groups[0].ids).toEqual([1, 4]);
    expect(groups[0].molecules[0]).toMatchObject({
      id: 1,
      chemical_formula: "chemicalFormula-1",
      plant_links: 1,
      recipe_links: 1,
    });
    expect(groups[0].molecules[1]).toMatchObject({ id: 4, plant_links: 0, recipe_links: 0 });
  });

  it("network.getRelationships relie civilisations et accords", async () => {
    const network = (await caller.network.getRelationships()) as Record<string, unknown>;
    expect(JSON.stringify(network)).toContain("accord");
  });

  it("wikidata.listEnrichedPlants renvoie le nom courant", async () => {
    const page = await caller.wikidata.listEnrichedPlants({});
    expect(page.total).toBe(3);
    expect(page.items[0]).toMatchObject({ id: 1, common_name: "name-1" });
  });

  it("plantVarieties.getExclusiveMolecules ne garde que les molécules propres aux plantes menacées", async () => {
    const all = await caller.plantVarieties.getExclusiveMolecules({});
    expect(all.map(m => m.id)).toEqual([1, 2, 3]);
    expect(all[0]).toMatchObject({ totalPlantCount: 1, linkSources: ["source-1"], linksWithoutSource: 0 });
    // La plante 3 est « CR » : sa molécule sort dès que CR n'est plus retenu.
    const onlyExtinct = await caller.plantVarieties.getExclusiveMolecules({ statuses: ["EX", "EW"] });
    expect(onlyExtinct.map(m => m.id)).toEqual([1, 2]);
    expect(await caller.plantVarieties.getExclusiveMolecules({ statuses: [] })).toEqual([]);
  });

  it("molecules.listWithSmiles pagine et cherche", async () => {
    const page = await caller.molecules.listWithSmiles({});
    expect(page.total).toBe(4);
    const found = await caller.molecules.listWithSmiles({ search: "name-2" });
    expect(found.molecules.map(m => m.id)).toEqual([2]);
    expect(found.total).toBe(1);
    expect((await caller.molecules.listWithSmiles({ limit: 1, offset: 1 })).molecules).toHaveLength(1);
  });

  it("wikidataKg.getMoleculeKG : une molécule sans QID est un résultat, pas une erreur", async () => {
    expect(await caller.wikidataKg.getMoleculeKG({})).toEqual({ status: "sans_qid", qid: null });
    expect(await caller.wikidataKg.getMoleculeKG({ moleculeId: 4 })).toEqual({ status: "sans_qid", qid: null });
    expect(await caller.wikidataKg.getMoleculeKG({ moleculeId: 999_999 })).toEqual({
      status: "molecule_introuvable",
      qid: null,
    });
  });

  it("cinemaSmellscapes.list lit les colonnes JSON déjà décodées", async () => {
    const { items } = await caller.cinemaSmellscapes.list({});
    expect(items).toHaveLength(3);
    expect(items[0].tags).toEqual([]);
    expect(items[0].linkedMoleculeIds).toEqual([]);
  });

  it("GROUP_CONCAT n'est plus coupé à 1 024 octets, sur aucun des deux accès à la base", async () => {
    const sqlText = "SELECT GROUP_CONCAT(REPEAT('x', 3000)) AS liste FROM molecules";
    const expected = 4 * 3000 + 3; // 4 molécules, 3 virgules

    const db = await getDb();
    const viaDrizzle = await queryRows<{ liste: string }>(db!, sqlText);
    expect(viaDrizzle[0].liste).toHaveLength(expected);

    const conn = await getMysqlConnection();
    try {
      const [rows] = await conn.query(sqlText);
      expect((rows as { liste: string }[])[0].liste).toHaveLength(expected);
      const [warnings] = await conn.query("SHOW WARNINGS");
      expect(warnings).toEqual([]);
    } finally {
      await conn.end();
    }
  });

  it("molecules.listPage pagine, cherche, choisit les champs et donne le total", async () => {
    const first = await caller.molecules.listPage({ limit: 2 });
    expect(first).toMatchObject({ total: 4, limit: 2, offset: 0, nextOffset: 2 });
    expect(first.items.map(m => m.id)).toEqual([1, 4]); // tri par nom, puis identifiant
    const second = await caller.molecules.listPage({ limit: 2, offset: 2 });
    expect(second.items.map(m => m.id)).toEqual([2, 3]);
    expect(second.nextOffset).toBeNull();

    // Par défaut : pas de colonnes lourdes.
    expect(Object.keys(first.items[0])).toContain("olfactiveProfile");
    expect(Object.keys(first.items[0])).not.toContain("pubchemSynonyms");
    expect(Object.keys(first.items[0])).not.toContain("wikidataKgData");

    const light = await caller.molecules.listPage({ fields: ["name"] });
    expect(Object.keys(light.items[0]).sort()).toEqual(["id", "name"]);
    const heavy = await caller.molecules.listPage({ fields: ["references"] });
    expect(Object.keys(heavy.items[0]).sort()).toEqual(["id", "references"]);

    const found = await caller.molecules.listPage({ search: "102-02" });
    expect(found.items.map(m => m.id)).toEqual([2]);
    expect(found.total).toBe(1);

    expect((await caller.molecules.listPage()).limit).toBe(100);
    await expect(caller.molecules.listPage({ limit: 1001 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("les liaisons plante–molécule sont paginées", async () => {
    const page = await caller.plantMoleculeLinks.listPage({ limit: 2 });
    expect(page).toMatchObject({ total: 3, nextOffset: 2 });
    expect(page.items[0]).toMatchObject({ plantId: 1, moleculeId: 1, plantName: "name-1" });
    const light = await caller.plantMoleculeLinks.listPage({ fields: ["percentageTypical"], plantId: 2 });
    expect(light.total).toBe(1);
    expect(Object.keys(light.items[0]).sort()).toEqual(["moleculeId", "percentageTypical", "plantId"]);
    expect((await caller.contributor.getAllPlantMoleculeLinks({ limit: 1, offset: 1 })).items).toHaveLength(1);
    expect((await caller.parcoursOlfactif.getMoleculesWithFilters({ search: "name-3" })).total).toBe(1);
    expect((await caller.moleculeScientificData.getWithCas()).total).toBe(3);
  });

  it("les exports complets sont réservés aux administrateurs", async () => {
    for (const call of [
      () => anonymous.export.molecules(),
      () => anonymous.importExport.exportMoleculesJSON(),
      () => anonymous.importExport.exportPlantesCSV(),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    }
  });

  it("étape 5 : mêmes résultats avec moins de requêtes", async () => {
    const stats = await caller.referenceCitations.getStats();
    // Depuis le lot N4a, les citations entre fiches se lisent dans
    // bibliography_cross_citations : « cites » et « is_cited_by » ; la ligne
    // « co_cited » de la base de test n'est pas une citation.
    expect(stats).toMatchObject({ totalCitations: 2, totalCitingReferences: 2, totalCitedReferences: 2 });

    const genus = await caller.lotusEnrichment.getGenusSpecies({ genus: "Exemplum" });
    expect(genus.speciesCount).toBe(3);
    expect(genus.species.map(sp => sp.existingMoleculeLinks)).toEqual([1, 1, 1]);

    // Références et entités partagent les mots « name » : des suggestions
    // sortent, sauf pour les liens qui existent déjà (référence n ↔ entité n).
    const suggestions = await caller.referenceEntityLinks.suggestLinks({ minScore: 1, limit: 500 });
    expect(Array.isArray(suggestions)).toBe(true);
    for (const s of suggestions) {
      expect(["molecule", "plant"]).toContain(s.entityType);
    }
  });

  it("deploy/verifier-tidb : tourne sur la base, en lecture seule, sans la nommer", async () => {
    const before = await queryRows<{ n: number }>((await getDb())!, "SELECT COUNT(*) AS n FROM molecules");
    const lines: string[] = [];
    const code = await verifierMain(line => lines.push(line));
    // La base de test n'a pas les 135 molécules de la vraie : deux écarts attendus.
    expect(code).toBe(1);
    expect(lines.find(l => l.includes("group_concat_max_len"))).toMatch(/^OK {5}@@session\.group_concat_max_len : 1048576/);
    expect(lines.filter(l => l.startsWith("ÉCART"))).toHaveLength(2);
    expect(lines.filter(l => l.includes("EXPLAIN")).every(l => l.startsWith("OK"))).toBe(true);
    expect(lines.filter(l => l.includes("durée ")).length).toBe(11);
    expect(lines.at(-1)).toMatch(/^Bilan : \d+ OK, 2 écart\(s\)\.$/);
    const output = lines.join("\n");
    expect(output).not.toMatch(/perfumum_test|127\.0\.0\.1|perfumum-test|mysql:\/\//);
    const after = await queryRows<{ n: number }>((await getDb())!, "SELECT COUNT(*) AS n FROM molecules");
    expect(after[0].n).toBe(before[0].n);
  });

  it("correlations.getCrossDomainMolecules et plants.getEndangered gardent leur forme", async () => {
    expect(await caller.correlations.getCrossDomainMolecules({})).toMatchObject({ molecules: [] });
    // Finitions L3 (15.12) : une page, avec le total.
    const endangered = await caller.plants.getEndangered();
    expect(endangered.items.map(p => p.id)).toEqual([1, 3]); // EX et CR ; EW n'est pas dans la liste par défaut
    expect(endangered.total).toBe(2);
    expect(endangered.items[0]).toMatchObject({ top_molecules: "name-1" });
    expect((await caller.plants.getEndangered({ status: [] })).items).toEqual([]);
  });

  it("les procédures « mes… » sont réservées", async () => {
    for (const call of [
      () => anonymous.formulas.getHistory(),
      () => anonymous.moleculeNotes.listMine(),
      () => anonymous.sharedCollections.listMine(),
    ]) {
      const error = await call().then(
        () => null,
        (e: unknown) => e
      );
      expect(error).toBeInstanceOf(TRPCError);
      expect((error as TRPCError).code).toBe("UNAUTHORIZED");
    }
  });
});
