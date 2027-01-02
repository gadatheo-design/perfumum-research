/**
 * Lot N3d, C10 : une fiche de plante masquée (table plantes_masquees) n'apparaît dans aucune
 * réponse publique : listes, recherche rapide et globale, recherche croisée, cartes, réseaux,
 * plantes d'une molécule, détail. Les comptes publics ne la comptent pas. L'administration la
 * voit, avec la mention « masquée ». Démasquée, elle revient.
 *
 * Sur la base de test, une plante au nom et au nom latin uniques (le jeton) est reliée à la
 * molécule 1, au terroir 1 et à l'article 1 ; puis :
 *
 *   - avant qu'elle soit masquée, le harnais du test de fumée (chaque procédure publique de
 *     lecture, sans session) la trouve : le test sait la voir ;
 *   - masquée, aucune réponse publique ne contient le jeton, et les comptes baissent d'une fiche ;
 *   - l'administration la voit, marquée « masquée » ;
 *   - démasquée, elle revient ;
 *   - sans la table plantes_masquees (migration pas encore appliquée), les lectures publiques
 *     répondent normalement.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { oublierLesColonnes } from "./db/colonnesFouillees";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { NETWORK_CUT, callProcedure, createPublicContext, publicQueries } from "./test-support/appel-procedures";
import { cloner } from "./test-support/nettoyageLignes";

const JETON = "n3dmasque5c2e8";
const ID = 9_710_000;
const PLANTE = ID + 1;
const NOM = `AAA plante masquée ${JETON}`;
const LATIN = `Aaaplanta ${JETON}`;

const publique = () => appRouter.createCaller(createPublicContext()) as any;
const admin = () =>
  appRouter.createCaller({
    ...createPublicContext(),
    user: { id: 1, openId: "plantes-masquees-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
  }) as any;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

async function nettoyer() {
  await sql("DELETE FROM plantes_masquees WHERE plant_id = ?", [PLANTE]);
  await sql("DELETE FROM plant_molecules WHERE plant_id = ?", [PLANTE]);
  await sql("DELETE FROM plant_terroirs WHERE plant_id = ?", [PLANTE]);
  await sql("DELETE FROM bibliography_entity_links WHERE entity_type = 'plant' AND entity_id = ?", [PLANTE]);
  await sql("DELETE FROM litterature_liens WHERE plant_id = ?", [PLANTE]);
  await sql("DELETE FROM litterature_lots WHERE note = ?", [JETON]);
  await sql("DELETE FROM plants WHERE id = ?", [PLANTE]);
}

/** Les procédures publiques dont la réponse contient le jeton. */
async function quiLaMontre(): Promise<string[]> {
  const montrent: string[] = [];
  for (const nom of publicQueries()) {
    const r = await callProcedure(nom);
    if (r.kind === "ok" && JSON.stringify(r.output ?? null).includes(JETON)) montrent.push(nom);
  }
  // Les appels qu'un argument minimal ne fait pas : la plante, sa molécule, sa recherche.
  const p = publique();
  const directs: Array<[string, () => Promise<unknown>]> = [
    ["plantStatistics.getPlantWithDetails(plante)", () => p.plantStatistics.getPlantWithDetails({ plantId: PLANTE })],
    ["plants.catalogue(search)", () => p.plants.catalogue({ search: JETON })],
    // La réponse d'une recherche répète la saisie (le jeton) : seule la partie « plantes » compte.
    ["search.rapide(jeton)", async () => (await p.search.rapide({ query: JETON })).plants],
    ["search.global(jeton)", async () => (await p.search.global({ query: JETON })).plants],
    ["advancedSearch.crossSearch(jeton)", () => p.advancedSearch.crossSearch({ searchQuery: JETON })],
    ["advancedSearch.crossSearch(molécule 1)", () => p.advancedSearch.crossSearch({ moleculeIds: [1] })],
    ["molecules.getPlantsByMolecule(1)", () => p.molecules.getPlantsByMolecule({ moleculeId: 1, limit: 200 })],
    ["network.getMoleculePlantsWithPercentages(1)", () => p.network.getMoleculePlantsWithPercentages({ moleculeId: 1, limit: 200 })],
    ["plantMoleculeLinks.getByMolecule(1)", () => p.plantMoleculeLinks.getByMolecule({ moleculeId: 1, limit: 200 })],
    ["plantMoleculeLinks.reseau", () => p.plantMoleculeLinks.reseau({})],
    ["plantStatistics.searchByMolecule(1)", () => p.plantStatistics.searchByMolecule({ moleculeId: 1 })],
    ["crossLinks.getPlantsByTerroir(1)", () => p.crossLinks.getPlantsByTerroir(1)],
    ["parcoursOlfactif.plantesDuTerroir(1)", () => p.parcoursOlfactif.plantesDuTerroir({ terroirId: 1, limit: 200 })],
    ["bibliography.getById(1)", () => p.bibliography.getById(1)],
    // Lot R1 : la plante est dans la composition rapportée par la fiche 1, et dans le volet
    // « pourquoi ce lien ? » de son couple.
    ["articles.page(1)", () => p.articles.page({ id: 1 })],
    ["litterature.apports(plante)", () => p.litterature.apports({ type: "plante", id: PLANTE, page: 1 })],
    ["litterature.apports(molécule 1)", () => p.litterature.apports({ type: "molecule", id: 1, page: 1 })],
    ["relations.pourquoi(plante, molécule 1)", () => p.relations.pourquoi({ a: { type: "plante", id: PLANTE }, b: { type: "molécule", id: 1 } })],
    ["relations.pourquoi(article 1, plante)", () => p.relations.pourquoi({ a: { type: "article", id: 1 }, b: { type: "plante", id: PLANTE } })],
    ["relations.voisins(article 1)", () => p.relations.voisins({ type: "article", id: 1, limit: 100 })],
    // Lot R4 : le portrait de la plante (NOT_FOUND une fois masquée), et celui de la plante 1,
    // qui partage avec elle le terroir 1 (rien ne doit y mener à la plante masquée).
    ["figures.portrait(plante)", () => p.figures.portrait({ type: "plante", id: PLANTE })],
    ["figures.portrait(plante 1)", () => p.figures.portrait({ type: "plante", id: 1 })],
  ];
  for (const [nom, appel] of directs) {
    try {
      if (JSON.stringify((await appel()) ?? null).includes(JETON)) montrent.push(nom);
    } catch {
      // Une procédure qui refuse l'argument ne montre rien.
    }
  }
  return montrent;
}

async function comptes() {
  const p = publique();
  const catalogue = (await p.plants.catalogue({})) as { total: number };
  const recherche = (await p.plants.catalogue({ search: "AAA plante" })) as { total: number };
  return { catalogue: Number(catalogue.total), recherche: Number(recherche.total) };
}

beforeAll(async () => {
  vi.stubGlobal("fetch", async () => {
    throw new Error(NETWORK_CUT);
  });
  await nettoyer();
  await withMysqlConnection(async conn => {
    await cloner(conn, "plants", { id: PLANTE, name: NOM, latin_name: LATIN, notes: `Importé depuis Wikidata — ${JETON}`, family: "Aaaceae" });
  });
  await sql(
    "INSERT INTO plant_molecules (plant_id, molecule_id, percentage_typical, is_signature, source) VALUES (?, 1, 99, 1, ?)",
    [PLANTE, `essai ${JETON}`]
  );
  await withMysqlConnection(async conn => {
    await cloner(conn, "plant_terroirs", { plant_id: PLANTE, terroir_id: 1, local_name: `nom local ${JETON}` });
  });
  await sql("INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id) VALUES (1, 'plant', ?)", [PLANTE]);
  // Lot R1 : la fiche 1 rapporte le couple plante – molécule 1 (méthode A).
  await sql("INSERT INTO litterature_lots (nature, etat, note) VALUES ('essai', 'fini', ?)", [JETON]);
  const lot = Number((await sql("SELECT id FROM litterature_lots WHERE note = ?", [JETON]))[0].id);
  await sql(
    `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
     VALUES ('couple', ?, 1, 1, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, 1, ?)`,
    [PLANTE, PLANTE, lot]
  );
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await nettoyer();
});

describe("lot N3d, C10 : une plante masquée n'apparaît dans aucune réponse publique", () => {
  let avant: string[] = [];
  let comptesAvant = { catalogue: 0, recherche: 0 };

  it("avant d'être masquée, le harnais la trouve", async () => {
    avant = await quiLaMontre();
    comptesAvant = await comptes();
    expect(avant).toEqual(
      expect.arrayContaining([
        "plants.catalogue",
        "plantStatistics.getPlantWithDetails(plante)",
        "plants.catalogue(search)",
        "search.rapide(jeton)",
        "search.global(jeton)",
        "molecules.getPlantsByMolecule(1)",
        "plantMoleculeLinks.getByMolecule(1)",
        "articles.page(1)",
        "litterature.apports(molécule 1)",
        "relations.pourquoi(plante, molécule 1)",
        "relations.voisins(article 1)",
        "figures.portrait(plante)",
      ])
    );
    expect(comptesAvant.recherche).toBeGreaterThanOrEqual(1);
  }, 30 * 60_000);

  it("masquée, aucune procédure publique de lecture ne la rend, et les comptes ne la comptent pas", async () => {
    await sql("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'C10 : essai', 'essai')", [PLANTE]);
    oublierLesColonnes(); // lot S2 : la recherche garde ses colonnes, et les masques, une minute
    expect(await quiLaMontre()).toEqual([]);
    const apres = await comptes();
    expect(apres.catalogue).toBe(comptesAvant.catalogue - 1);
    expect(apres.recherche).toBe(comptesAvant.recherche - 1);
    // Le détail public : rien (la page répond 404).
    expect(await publique().plantStatistics.getPlantWithDetails({ plantId: PLANTE })).toBeNull();
  }, 30 * 60_000);

  it("l'administration la voit, avec la mention « masquée »", async () => {
    const d = await admin().plantStatistics.getPlantWithDetails({ plantId: PLANTE });
    expect(d?.plant?.name ?? d?.name).toBe(NOM);
    expect(d?.masquee).toMatchObject({ raison: "C10 : essai" });
    const liste = await admin().plantsAdmin.listPaginated({ search: JETON });
    const lignes = (liste?.items ?? liste?.plants ?? liste) as Array<{ id: number; masquee?: unknown }>;
    expect(lignes.find(l => Number(l.id) === PLANTE)).toMatchObject({ masquee: expect.anything() });
  });

  it("démasquée, elle revient", async () => {
    await sql("DELETE FROM plantes_masquees WHERE plant_id = ?", [PLANTE]);
    oublierLesColonnes(); // lot S2 : la recherche garde ses colonnes, et les masques, une minute
    const p = publique();
    expect(JSON.stringify(await p.plants.catalogue({ search: JETON }))).toContain(JETON);
    expect(JSON.stringify(await p.plantStatistics.getPlantWithDetails({ plantId: PLANTE }))).toContain(JETON);
    expect(await comptes()).toEqual(comptesAvant);
  });

  it("sans la table plantes_masquees, les lectures publiques répondent normalement", async () => {
    await sql("RENAME TABLE plantes_masquees TO plantes_masquees_n3d_tmp");
    oublierLesColonnes(); // lot S2 : la recherche garde ses colonnes, et les masques, une minute
    try {
      const p = publique();
      expect(JSON.stringify(await p.plants.catalogue({ search: JETON }))).toContain(JETON);
      expect(JSON.stringify(await p.search.rapide({ query: JETON }))).toContain(JETON);
      expect(JSON.stringify(await p.plantStatistics.getPlantWithDetails({ plantId: PLANTE }))).toContain(JETON);
    } finally {
      await sql("RENAME TABLE plantes_masquees_n3d_tmp TO plantes_masquees");
    }
  });
});
