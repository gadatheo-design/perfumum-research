/**
 * La base « à l'échelle » ressemble à la vraie base (lot P, suite du 12.12).
 *
 * Sur la base chargée par TEST_DB_ECHELLE=reelle pnpm test:db:load, chaque
 * table du relevé de Cowork (deploy/test-db/echelle-reelle.json) a le nombre
 * de lignes et la taille moyenne de ligne du profil. Sans cela, le test des
 * 2 Mo mesure une base plus légère que la vraie et laisse passer une réponse
 * qui dépasserait en production.
 *
 * Une ligne est pesée comme Cowork l'a fait : toutes ses colonnes, en JSON.
 * Les 300 premières lignes de chaque table servent d'échantillon.
 *
 * Sur la base de test ordinaire, le test est passé, sauf si
 * POIDS_EXIGER_ECHELLE=1. Lancement : pnpm test:poids
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { moleculeCount, SCALE_MIN_MOLECULES } from "./test-support/poids-des-reponses";

const profil = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "..", "deploy", "test-db", "echelle-reelle.json"), "utf8")
) as { tables: Record<string, number>; octetsParLigne?: Record<string, number> };

/** Tolérance sur la taille moyenne : la base rend les dates et le JSON un peu autrement que le chargeur. */
const TAILLE_MIN = 0.9;
/** Lignes refusées par une clé unique (INSERT IGNORE du chargeur) : quelques-unes au plus. */
const LIGNES_MIN = 0.98;

let molecules = 0;
const mesures = new Map<string, { lignes: number; octets: number }>();

beforeAll(async () => {
  molecules = await moleculeCount();
  if (molecules < SCALE_MIN_MOLECULES) return;
  await withMysqlConnection(async connection => {
    for (const table of Object.keys(profil.tables)) {
      const nom = "`" + table.replaceAll("`", "``") + "`";
      const [[compte]] = (await connection.query(`SELECT COUNT(*) AS n FROM ${nom}`)) as unknown as [{ n: number }[]];
      const [lignes] = (await connection.query(`SELECT * FROM ${nom} LIMIT 300`)) as unknown as [Record<string, unknown>[]];
      const total = lignes.reduce((somme, ligne) => somme + Buffer.byteLength(JSON.stringify(ligne), "utf8"), 0);
      mesures.set(table, { lignes: Number(compte.n), octets: lignes.length ? total / lignes.length : 0 });
    }
  });
}, 300_000);

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

describe("base à l'échelle : volumes et taille des lignes du profil", () => {
  it("la base de test est à l'échelle", ctx => {
    if (molecules < SCALE_MIN_MOLECULES && process.env.POIDS_EXIGER_ECHELLE !== "1") ctx.skip();
    expect(molecules, "TEST_DB_ECHELLE=reelle pnpm test:db:load").toBeGreaterThanOrEqual(SCALE_MIN_MOLECULES);
  });

  it.each(Object.entries(profil.tables))("%s : le nombre de lignes du profil", (table, attendu, ctx) => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const lignes = mesures.get(table)?.lignes ?? 0;
    expect(lignes).toBeGreaterThanOrEqual(Math.floor(attendu * LIGNES_MIN));
    expect(lignes).toBeLessThanOrEqual(attendu + 5);
  });

  // Table née d'une migration du lot L3, hors du relevé : volume projeté
  // (deploy/test-db/projection-litterature.mjs), 30 liens par plante.
  it("litterature_liens : 30 liens par plante, dont une page entière de liens repérés pour la plante 1", async ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    await withMysqlConnection(async connection => {
      const [[total]] = (await connection.query("SELECT COUNT(*) AS n FROM litterature_liens")) as unknown as [{ n: number }[]];
      expect(Number(total.n)).toBe(profil.tables.plants * 30);
      const [[reperes]] = (await connection.query(
        "SELECT COUNT(*) AS n FROM litterature_liens WHERE entite_type = 'plante' AND entite_id = 1 AND methode IN ('B', 'C') AND statut = 'automatique'"
      )) as unknown as [{ n: number }[]];
      expect(Number(reperes.n)).toBe(20);
    });
  });

  it.each(Object.entries(profil.octetsParLigne ?? {}))(
    "%s : la taille moyenne de ligne du profil",
    (table, attendu, ctx) => {
      if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
      expect(Math.round(mesures.get(table)?.octets ?? 0)).toBeGreaterThanOrEqual(Math.floor(attendu * TAILLE_MIN));
    }
  );
});
