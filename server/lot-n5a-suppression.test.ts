/**
 * Lot N5a, partie A : une fiche que seule la file de lecture (litterature_file) désigne se supprime.
 * Base de test, lignes inventées puis retirées.
 *
 * Avant le lot, `citationsDeLaFiche` comptait la file comme une citation : elle a une ligne par
 * molécule, et aucune molécule ne pouvait être supprimée depuis l'administration. La file n'est plus
 * une citation : ses lignes sont archivées puis retirées avec la fiche, dans la même transaction. Un
 * lot de lecture (litterature_lots) ou une lecture LOTUS restent des citations.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { cloner, lignes } from "./test-support/nettoyageLignes";
import { withMysqlConnection } from "./db/mysqlPool";
import { ORIGINE_SUPPRESSION } from "./db/citationsFiche";

const ID = 9_780_000;
const ENTRE = [ID, ID + 99];
const FILE_SEULE = ID + 1; // molécule que seule la file désigne
const FILE_ET_COUPLE = ID + 2; // molécule de la file, et d'une composition
const FILE_ET_LOT = ID + 3; // molécule de la file, et d'un lot de lecture fini
const PLANTE_FILE = ID + 11; // plante que seule la file désigne
const PLANTE = ID + 12;
const ESSAI = "Essai N5A";

const admin = () =>
  appRouter.createCaller({ ...createPublicContext(), user: { id: 1, openId: "n5a-admin", name: "Admin", role: "admin" } as TrpcContext["user"] });

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plant_molecules WHERE molecule_id BETWEEN ? AND ? OR plant_id BETWEEN ? AND ?", [...ENTRE, ...ENTRE]);
    await conn.query("DELETE FROM litterature_file WHERE entite_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM litterature_lots WHERE entite_id BETWEEN ? AND ?", ENTRE);
    for (const t of ["molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query(
      "DELETE FROM archive_valeurs WHERE origine = ? AND (ligne_id BETWEEN ? AND ? OR JSON_EXTRACT(valeurs, '$.entite_id') BETWEEN ? AND ?)",
      [ORIGINE_SUPPRESSION, ...ENTRE, ...ENTRE]
    );
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const dansLaFile = (type: "molecule" | "plante", id: number, rang: number) =>
  withMysqlConnection(conn =>
    conn.query("INSERT INTO litterature_file (id, entite_type, entite_id, rang, origine, etat, cout_usd) VALUES (?, ?, ?, ?, 'essai', 'en attente', 0)", [
      ID + 50 + rang,
      type,
      id,
      rang,
    ])
  );

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const id of [FILE_SEULE, FILE_ET_COUPLE, FILE_ET_LOT]) await cloner(conn, "molecules", { id, name: `${ESSAI} molécule ${id}` });
    for (const id of [PLANTE_FILE, PLANTE]) await cloner(conn, "plants", { id, name: `${ESSAI} plante ${id}` });
    await cloner(conn, "plant_molecules", { plant_id: PLANTE, molecule_id: FILE_ET_COUPLE });
    await conn.query(
      "INSERT INTO litterature_lots (id, nature, methode, entite_type, entite_id, etat, cout_usd, appels_openalex) VALUES (?, 'file', 'B', 'molecule', ?, 'fini', 0, 0)",
      [ID + 90, FILE_ET_LOT]
    );
  });
  await dansLaFile("molecule", FILE_SEULE, 1);
  await dansLaFile("molecule", FILE_ET_COUPLE, 2);
  await dansLaFile("molecule", FILE_ET_LOT, 3);
  await dansLaFile("plante", PLANTE_FILE, 4);
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

const reste = (table: string, id: number) =>
  withMysqlConnection(async conn => (await lignes(conn, `SELECT id FROM \`${table}\` WHERE id = ?`, [id])).length === 1);
const fileDe = (type: string, id: number) =>
  withMysqlConnection(conn => lignes(conn, "SELECT id FROM litterature_file WHERE entite_type = ? AND entite_id = ?", [type, id]));

describe("lot N5a, A : la file de lecture n'empêche pas une suppression", () => {
  it("la fenêtre : aucune citation, la file comptée à part", async () => {
    const i = await admin().moleculesAdmin.getDeletionImpact({ id: FILE_SEULE });
    expect(i.citations).toEqual([]);
    expect(i.total).toBe(0);
    expect(i.file).toBe(1);
    const p = await admin().plantsAdmin.getDeletionImpact({ id: PLANTE_FILE });
    expect([p.total, p.file]).toEqual([0, 1]);
  });

  it("une molécule que seule la file désigne se supprime ; sa ligne de file est archivée, puis retirée", async () => {
    const [ligneDeFile] = await fileDe("molecule", FILE_SEULE);
    await admin().moleculesAdmin.delete({ id: FILE_SEULE });
    expect(await reste("molecules", FILE_SEULE)).toBe(false);
    expect(await fileDe("molecule", FILE_SEULE)).toEqual([]);
    await withMysqlConnection(async conn => {
      const a = await lignes(conn, "SELECT ligne_id, valeurs, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'litterature_file' AND ligne_id = ?", [
        ORIGINE_SUPPRESSION,
        ligneDeFile.id,
      ]);
      expect(a).toHaveLength(1);
      const v = typeof a[0].valeurs === "string" ? JSON.parse(a[0].valeurs as string) : a[0].valeurs;
      expect(v).toMatchObject({ entite_type: "molecule", entite_id: FILE_SEULE, rang: 1, etat: "en attente" });
      expect(String(a[0].raison)).toMatch(/file de lecture/i);
    });
  });

  it("une plante que seule la file désigne se supprime aussi", async () => {
    await admin().plantsAdmin.delete({ id: PLANTE_FILE });
    expect(await reste("plants", PLANTE_FILE)).toBe(false);
    expect(await fileDe("plante", PLANTE_FILE)).toEqual([]);
  });

  it("une molécule citée ailleurs est refusée, avec la liste ; sa ligne de file reste", async () => {
    await expect(admin().moleculesAdmin.delete({ id: FILE_ET_COUPLE })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(admin().moleculesAdmin.delete({ id: FILE_ET_COUPLE })).rejects.toThrow(/1 ligne désigne.*Composition des plantes : 1/s);
    expect(await reste("molecules", FILE_ET_COUPLE)).toBe(true);
    expect(await fileDe("molecule", FILE_ET_COUPLE)).toHaveLength(1);
    const i = await admin().moleculesAdmin.getDeletionImpact({ id: FILE_ET_COUPLE });
    expect(i.citations.map(c => c.table)).toEqual(["plant_molecules"]);
    expect(i.file).toBe(1);
  });

  it("un lot de lecture fini reste une citation", async () => {
    await expect(admin().moleculesAdmin.delete({ id: FILE_ET_LOT })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    const i = await admin().moleculesAdmin.getDeletionImpact({ id: FILE_ET_LOT });
    expect(i.citations.map(c => c.table)).toEqual(["litterature_lots"]);
    expect(await fileDe("molecule", FILE_ET_LOT)).toHaveLength(1);
  });
});
