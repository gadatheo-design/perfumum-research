/**
 * Lot N2, compléments du 16.12 (point 3) : les références « signaler » du lot
 * N1 — une colonne d'une fiche à part entière, ou une référence facultative,
 * qui vise une fiche absente — sont vidées (NULL) après archive ; la fiche qui
 * les porte reste. deploy/nettoyage/n2-references-orphelines.mjs.
 *
 * Exceptions : une référence que N2 redirige (fusion) ou reporte (suppression) ;
 * une colonne NOT NULL, signalée, jamais forcée.
 *
 * Données synthétiques ; le script est restreint ici aux tables du test.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error module .mjs sans types
import * as refs from "../deploy/nettoyage/n2-references-orphelines.mjs";
// @ts-expect-error module .mjs sans types
import { ORIGINE_N2 } from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error module .mjs sans types
import { restituer } from "../deploy/nettoyage/commun.mjs";

const ID = 9_820_000;
const ABSENT = 9_899_800;
const ESSAI = "n2_essai_references";

const VIDEE = ID + 1; // matière dont la plante manque : vidée
const PAR_FUSION = ID + 2; // la plante manquante est une fiche absorbée : laissée
const PAR_SUPPRESSION = ID + 3; // la plante manquante est une suppression de l'annexe : laissée

const une = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params))[0];

const options = {
  tables: ["raw_materials", ESSAI],
  decisions: { suppressions: [{ table: "plants", id: String(ABSENT + 3), nom: "N2 supprimée", "report des références": "", raison: "test" }] },
  referencesEnPlus: [
    { genre: "cle", table: ESSAI, colonne: "plant_id", cible: "plants", nulle: false, categorie: "fiche", action: "signaler", ligne: "id", origine: "test" },
  ],
};

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM raw_materials WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  await conn.query(`DROP TABLE IF EXISTS \`${ESSAI}\``);
  await conn.query("DELETE FROM fusions WHERE absorbe_id BETWEEN ? AND ?", [ABSENT, ABSENT + 99]);
  await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
}

async function etat(conn: PoolConnection) {
  return {
    matieres: await lignes(conn, "SELECT id, plant_id FROM raw_materials WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999]),
    essai: await lignes(conn, `SELECT * FROM \`${ESSAI}\` ORDER BY id`),
    archives: await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]),
  };
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    await cloner(conn, "raw_materials", { id: VIDEE, name: "N2 matière orpheline", plant_id: ABSENT + 1, terroir_id: null }, ID);
    await cloner(conn, "raw_materials", { id: PAR_FUSION, name: "N2 matière d'une absorbée", plant_id: ABSENT + 2, terroir_id: null }, ID);
    await cloner(conn, "raw_materials", { id: PAR_SUPPRESSION, name: "N2 matière d'une supprimée", plant_id: ABSENT + 3, terroir_id: null }, ID);
    await conn.query("INSERT INTO fusions (table_nom, garde_id, absorbe_id, raison, origine) VALUES ('plants', 1, ?, 'test', ?)", [ABSENT + 2, ORIGINE_N2]);
    await conn.query(`CREATE TABLE \`${ESSAI}\` (id INT PRIMARY KEY, plant_id INT NOT NULL)`);
    await conn.query(`INSERT INTO \`${ESSAI}\` VALUES (1, ?)`, [ABSENT + 4]);
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2 : les références orphelines des fiches (compléments du 16.12)", () => {
  it("--liste n'écrit rien et dit, référence par référence, ce qui serait vidé, laissé ou signalé", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await refs.executer(conn, { ...options, appliquer: false });
      expect(await etat(conn)).toEqual(avant);
      const plante = r.references.find((x: Ligne) => x.table === "raw_materials" && x.colonne === "plant_id");
      expect(plante.lignes).toBe(1);
      expect(plante.laissees).toBe(2);
      expect(r.nonNulles).toEqual([expect.objectContaining({ table: ESSAI, colonne: "plant_id", lignes: 1 })]);
      const texte = refs.decrire(r);
      expect(texte).toContain("Rien n'a été écrit");
      expect(texte).toMatch(/NOT NULL/);
    });
  });

  it("--appliquer archive puis vide ; la fiche reste ; les exceptions ne bougent pas ; l'archive restitue", async () => {
    await withMysqlConnection(async conn => {
      const r = await refs.executer(conn, { ...options, appliquer: true });
      expect(r.videes).toBe(1);
      const m = await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [VIDEE]);
      expect(m.plant_id).toBeNull();
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [PAR_FUSION])).plant_id).toBe(ABSENT + 2);
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [PAR_SUPPRESSION])).plant_id).toBe(ABSENT + 3);
      expect((await une(conn, `SELECT plant_id FROM \`${ESSAI}\` WHERE id = 1`, [])).plant_id).toBe(ABSENT + 4);

      const archive = await une(conn, "SELECT id, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'raw_materials' AND ligne_id = ?", [ORIGINE_N2, VIDEE]);
      expect(String(archive.raison)).toMatch(/plant_id/);
      await conn.query("SET FOREIGN_KEY_CHECKS = 0");
      await restituer(conn, archive.id, { remplacer: true });
      await conn.query("SET FOREIGN_KEY_CHECKS = 1");
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [VIDEE])).plant_id).toBe(ABSENT + 1);
      await conn.query("UPDATE raw_materials SET plant_id = NULL WHERE id = ?", [VIDEE]);
    });
  });

  it("un second --appliquer ne fait rien de plus", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await refs.executer(conn, { ...options, appliquer: true });
      expect(r.videes).toBe(0);
      expect(await etat(conn)).toEqual(avant);
    });
  });
});
