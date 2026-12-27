/**
 * Lot N4f : n2-creations.mjs --annexe=n4f (et n2-rattachements, sans ligne) sur la base de test.
 *
 * - --liste n'écrit rien ; --appliquer crée, rejoué ne crée plus rien ;
 * - un homonyme (par le nom ou le nom latin) bloque et se signale, les autres fiches se créent ;
 * - le QID n'est posé que sur un verdict « ok », et pas s'il est déjà porté par une autre fiche ;
 * - nature « espèce », catégorie « autre », statut « brouillon », provenance dans la note ;
 * - la fiche est visible d'un visiteur : catalogue public et page.
 *
 * Noms, DOI et QID inventés ; clés E981 à E986 ; identifiants à partir de 9 880 001. Les cas se
 * jouent en séquence.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as creations from "../deploy/nettoyage/n2-creations.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as rattachements from "../deploy/nettoyage/n2-rattachements.mjs";

const ID = 9_880_000;
const PAR_NOM = ID + 1; // porte en name un binôme à créer
const PAR_LATIN = ID + 2; // porte en latin_name, autrement écrit, un binôme à créer
const PORTEUR_QID = ID + 3; // une autre fiche porte déjà le QID vérifié de E984
const OK = "E981";
const ECART = "E982";
const SANS_LIGNE = "E983";
const QID_PRIS = "E984";
const HOMONYME_NOM = "E985";
const HOMONYME_LATIN = "E986";
const CLES = [OK, ECART, SANS_LIGNE, QID_PRIS, HOMONYME_NOM, HOMONYME_LATIN];

const creation = (cle: string, binome: string) => ({
  "clé": cle,
  "nom et nom latin": binome,
  famille: "Fictaceae",
  "nom écrit par la source": `${binome} Inv.`,
  "source (article)": "Untel, Revue inventée, 2001",
  "source (DOI)": "10.9999/invente",
  "lieu dans la source": "Table 1",
  "famille d'après": "Table 1",
});
const decisions = {
  creations: [
    creation(OK, "Fictus primus"),
    creation(ECART, "Fictus secundus"),
    creation(SANS_LIGNE, "Fictus tertius"),
    creation(QID_PRIS, "Fictus quartus"),
    creation(HOMONYME_NOM, "Fictus quintus"),
    creation(HOMONYME_LATIN, "Fictus sextus"),
  ],
  rattachements: [],
  qidVerifies: new Map([
    [OK, { qid: "Q990000981", verdict: "ok" }],
    [ECART, { qid: "", verdict: "écart" }],
    [QID_PRIS, { qid: "Q990000984", verdict: "ok" }],
    [HOMONYME_NOM, { qid: "Q990000985", verdict: "ok" }],
    [HOMONYME_LATIN, { qid: "Q990000986", verdict: "ok" }],
  ]),
};
const lancer = (conn: PoolConnection, appliquer: boolean) => creations.executer(conn, { appliquer, annexe: "n4f", decisions });
const cles = (conn: PoolConnection) => lignes(conn, "SELECT cle, ligne_id FROM nettoyage_cles WHERE cle IN (?) ORDER BY cle", [CLES]);
const plantes = async (conn: PoolConnection) => Number((await lignes(conn, "SELECT COUNT(*) AS n FROM plants", []))[0].n);
const ficheDe = async (conn: PoolConnection, cle: string) =>
  (await lignes(conn, "SELECT p.* FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id WHERE k.cle = ?", [cle]))[0];

async function nettoyer(conn: PoolConnection) {
  const crees = (await cles(conn)).map(c => Number(c.ligne_id));
  if (crees.length) {
    await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'plants' AND ligne_id IN (?)", [crees]);
    await conn.query("DELETE FROM plants WHERE id IN (?)", [crees]);
  }
  await conn.query("DELETE FROM nettoyage_cles WHERE cle IN (?)", [CLES]);
  await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", { id: PAR_NOM, name: "Fictus quintus", latin_name: null, wikidata_qid: null }, ID);
    await cloner(conn, "plants", { id: PAR_LATIN, name: "Une matière inventée", latin_name: " fictus SEXTUS", wikidata_qid: null }, ID);
    await cloner(conn, "plants", { id: PORTEUR_QID, name: "Une résine inventée", latin_name: "Alius nomen", wikidata_qid: "Q990000984" }, ID);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N4f : la création des fiches d'espèce", () => {
  it("--liste : dit ce qu'il ferait, les homonymes signalés, le QID ou la raison de son absence ; n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await plantes(conn);
      const r = await lancer(conn, false);
      expect(r).toMatchObject({ ecrit: false, aCreer: 4, creees: 0, signalees: 2, avecQid: 1, sansQid: 3 });
      expect(await plantes(conn)).toBe(avant);
      expect(await cles(conn)).toEqual([]);
      const texte = creations.decrire(r);
      expect(texte).toContain("n4f-creations.tsv");
      expect(texte).toMatch(/E981 Fictus primus : à créer .*catégorie autre ; QID Q990000981/);
      expect(texte).toMatch(/E982 Fictus secundus : à créer .*sans QID \(verdict « écart »\)/);
      expect(texte).toMatch(/E983 Fictus tertius : à créer .*sans QID \(clé absente de n4f-qid-verifies\.tsv\)/);
      expect(texte).toMatch(/E984 Fictus quartus : à créer .*sans QID \(Q990000984 « ok », mais déjà porté par plants 9880003 Une résine inventée\)/);
      expect(texte).toMatch(/E985 Fictus quintus : SIGNALÉE — une fiche porte déjà ce nom : 9880001/);
      expect(texte).toMatch(/E986 Fictus sextus : SIGNALÉE — une fiche porte déjà ce nom : 9880002/);
      expect(texte).toContain("DOI 10.9999/invente, Table 1");
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer : crée les fiches libres, laisse les homonymes ; champs, nature et provenance", async () => {
    await withMysqlConnection(async conn => {
      const avant = await plantes(conn);
      const r = await lancer(conn, true);
      expect(r).toMatchObject({ ecrit: true, creees: 4, signalees: 2 });
      expect(await plantes(conn)).toBe(avant + 4);
      expect((await cles(conn)).map(c => c.cle)).toEqual([OK, ECART, SANS_LIGNE, QID_PRIS]);
      expect(await ficheDe(conn, OK)).toMatchObject({
        name: "Fictus primus",
        latin_name: "Fictus primus",
        family: "Fictaceae",
        kingdom: "Plantae",
        category: "autre",
        material_type: null,
        validation_status: "brouillon",
        nature: "espèce",
        wikidata_qid: "Q990000981",
        notes:
          "Fiche d'espèce créée par le nettoyage (lot N4f, 27.12.2026).\n" +
          "Nom écrit par la source : « Fictus primus Inv. » (Untel, Revue inventée, 2001, DOI 10.9999/invente, Table 1).\n" +
          "Famille d'après : Table 1.",
      });
      for (const cle of [ECART, SANS_LIGNE, QID_PRIS]) expect(await ficheDe(conn, cle)).toMatchObject({ wikidata_qid: null, nature: "espèce" });
      const archives = await lignes(conn, "SELECT origine FROM archive_valeurs WHERE table_nom = 'plants' AND ligne_id = ?", [(await ficheDe(conn, OK)).id]);
      expect(archives.map((a: Ligne) => a.origine)).toEqual(["nettoyage-N4f"]);
    });
  });

  it("rejoué : plus rien à créer, rien d'écrit", async () => {
    await withMysqlConnection(async conn => {
      const avant = await plantes(conn);
      const r = await lancer(conn, true);
      expect(r).toMatchObject({ ecrit: false, creees: 0, aCreer: 0, dejaCreees: 4, signalees: 2 });
      expect(await plantes(conn)).toBe(avant);
    });
  });

  it("rattachements de l'annexe : aucune ligne, rien à poser", async () => {
    await withMysqlConnection(async conn => {
      const r = await rattachements.executer(conn, { appliquer: true, annexe: "n4f" });
      expect(r).toMatchObject({ arrete: false, lignes: 0, poses: 0, ecrit: false });
    });
  });

  it("le statut « brouillon » ne cache rien : un visiteur trouve la fiche dans le catalogue et ouvre sa page", async () => {
    const id = Number((await withMysqlConnection(conn => ficheDe(conn, OK))).id);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const visiteur = appRouter.createCaller(createPublicContext()) as any;
    const catalogue = await visiteur.plants.catalogue({ search: "Fictus primus" });
    expect(catalogue.items.map((p: Ligne) => p.id)).toContain(id);
    const page = await visiteur.plantStatistics.getPlantWithDetails({ plantId: id });
    expect(page.plant).toMatchObject({ id, validationStatus: "brouillon", notes: expect.stringContaining("10.9999/invente") });
    const relations = await visiteur.relations.sousGraphe({ centre: { type: "plante", id } });
    expect(relations.centre).toMatchObject({ nature: "espèce", adresse: `/plantes/${id}` });
  });
});
