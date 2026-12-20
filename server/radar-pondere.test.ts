/**
 * Lot N4a, 1.1 : la moyenne radar d'une recette, sur la base de test
 * (server/db/radarPondere.ts, lue par db-recettes-radar.ts et
 * db-recommendations.ts).
 *
 * - toutes les doses connues : moyenne pondérée par les doses ;
 * - une dose manque : moyenne simple, et `ponderationEgale` le dit ;
 *   jamais une dose vide comptée 1 à côté d'une dose de 30 ;
 * - aucune molécule : 50, sans message.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
import { MOYENNES_RADAR_SQL, PONDERATION_EGALE_SQL } from "./db/radarPondere";

const ID = 9_741_000;
const R = (n: number) => ID + n;
const M = (n: number) => ID + 100 + n;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM molecules_recettes WHERE recette_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM recettes WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (let n = 1; n <= 3; n++) await cloner(conn, "recettes", { id: R(n), name: `Essai N4 radar ${n}` });
    await cloner(conn, "molecules", { id: M(1), name: "Essai N4 radar A", radar_intensity: 90 });
    await cloner(conn, "molecules", { id: M(2), name: "Essai N4 radar B", radar_intensity: 10 });
    // Recette 1 : 30 et 10 → (90 × 30 + 10 × 10) / 40 = 70.
    await conn.query("INSERT INTO molecules_recettes (molecule_id, recette_id, proportion) VALUES (?, ?, 30), (?, ?, 10)", [M(1), R(1), M(2), R(1)]);
    // Recette 2 : 30 et une dose vide → moyenne simple 50 (et non (90 × 30 + 10 × 1) / 31 ≈ 87).
    await conn.query("INSERT INTO molecules_recettes (molecule_id, recette_id, proportion) VALUES (?, ?, 30), (?, ?, NULL)", [M(1), R(2), M(2), R(2)]);
    // Recette 3 : aucune molécule.
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N4a : moyenne radar pondérée", () => {
  it("pondère par les doses connues ; pondère également et le dit quand une dose manque", async () => {
    await withMysqlConnection(async conn => {
      const rows = await lignes(
        conn,
        `SELECT r.id, ${MOYENNES_RADAR_SQL}, ${PONDERATION_EGALE_SQL}
           FROM recettes r
           LEFT JOIN molecules_recettes mr ON mr.recette_id = r.id
           LEFT JOIN molecules m ON m.id = mr.molecule_id
          WHERE r.id BETWEEN ? AND ?
          GROUP BY r.id ORDER BY r.id`,
        [ID, ID + 999]
      );
      const parId = Object.fromEntries(rows.map(r => [Number(r.id) - ID, { intensite: Number(r.avgIntensity), egale: Number(r.ponderationEgale) }]));
      expect(parId[1]).toEqual({ intensite: 70, egale: 0 });
      expect(parId[2]).toEqual({ intensite: 50, egale: 1 });
      expect(parId[3]).toEqual({ intensite: 50, egale: 0 });
    });
  });
});
