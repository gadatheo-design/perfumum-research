/**
 * Lot N5a, partie D : deploy/nettoyage/n5-preparations.mjs, sur la base de test, avec des
 * préparations et des plantes inventées puis retirées. Les décisions passent en paramètre.
 *
 * Un rattachement, un détachement (plante proposée vide : plant_id vidé) ; un refus quand la plante
 * actuelle a changé ; un refus quand la plante proposée est masquée ; un refus quand elle n'existe pas.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as preparations from "../deploy/nettoyage/n5-preparations.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { restituer } from "../deploy/nettoyage/commun.mjs";

const ID = 9_783_000;
const ENTRE: [number, number] = [ID, ID + 999];
const ORIGINE = "nettoyage-N5a";

const [ACTUELLE, PROPOSEE, AUTRE, MASQUEE, ABSENTE] = [ID + 1, ID + 2, ID + 3, ID + 4, ID + 5];
const [RATTACHEE, DETACHEE, CHANGEE, VERS_MASQUEE, VERS_ABSENTE] = [ID + 11, ID + 12, ID + 13, ID + 14, ID + 15];

const decisions = [
  { preparation: RATTACHEE, plante_actuelle: ACTUELLE, plante_proposee: PROPOSEE, raison: "la préparation nomme une autre espèce" },
  { preparation: DETACHEE, plante_actuelle: ACTUELLE, plante_proposee: "", raison: "ce n'est pas une préparation de cette plante" },
  { preparation: CHANGEE, plante_actuelle: ACTUELLE, plante_proposee: PROPOSEE, raison: "essai" },
  { preparation: VERS_MASQUEE, plante_actuelle: ACTUELLE, plante_proposee: MASQUEE, raison: "essai" },
  { preparation: VERS_ABSENTE, plante_actuelle: ACTUELLE, plante_proposee: ABSENTE, raison: "essai" },
].map(d => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, String(v)])));

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", ENTRE);
    for (const t of ["raw_materials", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND ligne_id BETWEEN ? AND ?", [ORIGINE, ...ENTRE]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const id of [ACTUELLE, PROPOSEE, AUTRE, MASQUEE]) await cloner(conn, "plants", { id, name: `N5A plante ${id}` });
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'essai-N5a')", [MASQUEE]);
    for (const id of [RATTACHEE, DETACHEE, VERS_MASQUEE, VERS_ABSENTE]) await cloner(conn, "raw_materials", { id, name: `N5A préparation ${id}`, plant_id: ACTUELLE });
    await cloner(conn, "raw_materials", { id: CHANGEE, name: `N5A préparation ${CHANGEE}`, plant_id: AUTRE });
  });
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

const executer = (appliquer: boolean) => withMysqlConnection(conn => preparations.executer(conn, { appliquer, decisions }));
const plantes = () =>
  withMysqlConnection(async conn =>
    Object.fromEntries((await lignes(conn, "SELECT id, plant_id FROM raw_materials WHERE id BETWEEN ? AND ? ORDER BY id", ENTRE)).map(l => [l.id, l.plant_id]))
  );
const derniere = (r: unknown) => preparations.decrire(r).trim().split("\n").at(-1);
const etat = (r: { lignes: Array<{ preparation: number; etat: string; motif?: string }> }, id: number) => r.lignes.find(l => l.preparation === id);

describe("lot N5a, D : l'annexe", () => {
  it("21 préparations : 17 changent de fiche, 4 sont détachées", () => {
    const d = preparations.lireDecisions();
    expect(d).toHaveLength(21);
    expect(d.filter((l: { plante_proposee: string }) => l.plante_proposee === "")).toHaveLength(4);
    expect(new Set(d.map((l: { preparation: string }) => l.preparation)).size).toBe(21);
  });
});

describe("lot N5a, D : les préparations sur la base", () => {
  it("--liste : n'écrit rien, dit les refus", async () => {
    const avant = await plantes();
    const r = await executer(false);
    expect(await plantes()).toEqual(avant);
    expect(etat(r, RATTACHEE)).toMatchObject({ etat: "a-faire" });
    expect(etat(r, DETACHEE)).toMatchObject({ etat: "a-faire" });
    expect(etat(r, CHANGEE)).toMatchObject({ etat: "refusee", motif: expect.stringMatching(new RegExp(`${AUTRE}`)) });
    expect(etat(r, VERS_MASQUEE)).toMatchObject({ etat: "refusee", motif: expect.stringMatching(/masquée/) });
    expect(etat(r, VERS_ABSENTE)).toMatchObject({ etat: "refusee", motif: expect.stringMatching(/n'existe pas/) });
    expect(derniere(r)).toBe("Lignes : 2 à écrire, 0 écrites.");
  });

  it("--appliquer : un rattachement, un détachement, archivés d'abord ; les refus ne bougent pas", async () => {
    const r = await executer(true);
    expect(derniere(r)).toBe("Lignes : 2 à écrire, 2 écrites.");
    expect(await plantes()).toEqual({
      [RATTACHEE]: PROPOSEE,
      [DETACHEE]: null,
      [CHANGEE]: AUTRE,
      [VERS_MASQUEE]: ACTUELLE,
      [VERS_ABSENTE]: ACTUELLE,
    });
    await withMysqlConnection(async conn => {
      const a = await lignes(conn, "SELECT ligne_id, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'raw_materials' AND ligne_id BETWEEN ? AND ? ORDER BY ligne_id", [
        ORIGINE,
        ...ENTRE,
      ]);
      expect(a.map(l => l.ligne_id)).toEqual([RATTACHEE, DETACHEE]);
      expect(String(a[0].raison)).toMatch(/N5a/);
    });
  });

  it("rejoué : rien à écrire", async () => {
    const r = await executer(true);
    expect(etat(r, RATTACHEE)).toMatchObject({ etat: "deja-faite" });
    expect(etat(r, DETACHEE)).toMatchObject({ etat: "deja-faite" });
    expect(derniere(r)).toBe("Lignes : 0 à écrire, 0 écrites.");
  });

  it("l'archive restitue la plante d'origine", async () => {
    await withMysqlConnection(async conn => {
      const [a] = await lignes(conn, "SELECT id FROM archive_valeurs WHERE origine = ? AND table_nom = 'raw_materials' AND ligne_id = ?", [ORIGINE, RATTACHEE]);
      await restituer(conn, a.id, { remplacer: true });
    });
    expect((await plantes())[RATTACHEE]).toBe(ACTUELLE);
  });
});
