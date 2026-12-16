/**
 * Lot N2, deuxième complément (16.12) : l'application de LOTUS a déjà tourné
 * sur la vraie base, selon l'ancienne règle (une fiche par lecture). Avant les
 * fusions, deploy/nettoyage/n2-lotus-retrait.mjs la défait :
 *   - les liens de méthode A des lots « lotus-application » (finis ou
 *     interrompus) sont archivés, puis retirés, avec leurs jugements ; un lien
 *     validé ou rejeté par un administrateur reste ;
 *   - les couples qu'ils ont créés (couple_cree = 1, source « LOTUS
 *     (Wikidata) ») sont archivés, puis retirés, sauf si un autre lien les
 *     soutient ; un couple qui existait avant n'est jamais retiré ;
 *   - les fiches l3- créées par ces lots que plus rien ne désigne sont
 *     archivées, puis retirées, avec leur ligne de provenance ; une fiche
 *     réunie depuis par le lot L2 (entrees_notion) reste ;
 *   - les lectures (litterature_lotus_*) restent.
 * Une application en cours arrête le script sans rien écrire.
 * Données synthétiques.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as retrait from "../deploy/nettoyage/n2-lotus-retrait.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N2 } from "../deploy/nettoyage/fusionner.mjs";

const ID = 9_830_000;
const SOURCE = "LOTUS (Wikidata)";

const P1 = ID + 1;
const P2 = ID + 2;
const M1 = ID + 11;
const M2 = ID + 12;
const M3 = ID + 13;
const LOT_APP = ID + 21; // application finie
const LOT_APP2 = ID + 22; // application interrompue
const LOT_LECT = ID + 23; // lecture : reste
const LOT_B = ID + 24; // autre méthode : reste
const LOT_COURS = ID + 25; // application en cours : arrête le script
const F_SEULE = ID + 31; // fiche l3- que seul un lien retiré désigne : retirée
const F_REUNIE = ID + 32; // fiche l3- réunie par le lot L2 (entrees_notion) : reste
const F_B = ID + 33; // fiche l3- désignée aussi par un lien de méthode B : reste
const F_OLD = ID + 34; // fiche d'avant : reste
const L1 = ID + 41; // A, couple créé (P1, M1), fiche F_SEULE : retiré, couple retiré
const L2 = ID + 42; // A, couple d'avant (P1, M2) : retiré, couple gardé
const L3 = ID + 43; // A, lot interrompu, couple créé (P2, M1), fiche F_REUNIE : retiré, couple retiré
const L4 = ID + 44; // A, validé, couple créé (P2, M2) : gardé, couple gardé
const L5 = ID + 45; // A, jugé, fiche F_B : retiré avec son jugement
const L6 = ID + 46; // B, autre lot, fiche F_B : reste
const J5 = ID + 51;

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    // Lot N2 bis : chaque --appliquer ouvre un lot « retrait-lotus-n2 » et écrit son journal.
    await conn.query("DELETE FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE nature = ? OR id BETWEEN ? AND ?)", [retrait.NATURE_RETRAIT, ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lots WHERE nature = ?", [retrait.NATURE_RETRAIT]);
    await conn.query("DELETE FROM litterature_jugements WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_liens WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lotus_lectures WHERE lot_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    for (const t of ["litterature_lots", "bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

async function etat(conn: PoolConnection) {
  return {
    liens: await lignes(conn, "SELECT id, statut FROM litterature_liens WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999]),
    jugements: await lignes(conn, "SELECT id FROM litterature_jugements WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999]),
    couples: await lignes(conn, "SELECT plant_id, molecule_id, source FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id, molecule_id", [ID, ID + 999]),
    fiches: await lignes(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999]),
    provenance: await lignes(conn, "SELECT bibliography_entry_id FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ? ORDER BY 1", [ID, ID + 999]),
    lectures: await lignes(conn, "SELECT id FROM litterature_lotus_lectures WHERE lot_id BETWEEN ? AND ?", [ID, ID + 999]),
    archives: (await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]))[0].n,
  };
}

function lien(id: number, lot: number, methode: string, entite: [string, number, number], fiche: number, statut: string, couple: [number, number] | null, coupleCree: number) {
  return {
    id,
    entite_type: entite[0],
    entite_id: entite[1],
    entite_id2: entite[2],
    bibliography_entry_id: fiche,
    methode,
    source: methode === "A" ? "LOTUS" : "OpenAlex",
    relation: methode === "A" ? "rapporte la présence" : "mentionne",
    plant_id: couple?.[0] ?? null,
    molecule_id: couple?.[1] ?? null,
    couple_cree: coupleCree,
    statut,
    lot_id: lot,
  };
}

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const [id, name] of [[P1, "N2R plante un"], [P2, "N2R plante deux"]] as const) await cloner(conn, "plants", { id, name }, ID);
    for (const [id, name] of [[M1, "N2R molécule un"], [M2, "N2R molécule deux"], [M3, "N2R molécule trois"]] as const) await cloner(conn, "molecules", { id, name }, ID);
    for (const [id, nature, e] of [
      [LOT_APP, "lotus-application", "fini"],
      [LOT_APP2, "lotus-application", "interrompu"],
      [LOT_LECT, "lotus-lecture", "fini"],
      [LOT_B, "file", "fini"],
    ] as const) {
      await inserer(conn, "litterature_lots", { id, nature, methode: nature === "file" ? "B" : "A", etat: e });
    }
    for (const [id, cle] of [[F_SEULE, "l3-n2r-seule"], [F_REUNIE, "l3-n2r-reunie"], [F_B, "l3-n2r-b"], [F_OLD, "n2r-ancienne"]] as const) {
      await cloner(conn, "bibliography_entries", { id, entry_key: cle, title: `N2R ${cle}`, doi: null, wikidata_qid: null }, ID);
    }
    for (const [fiche, lot] of [[F_SEULE, LOT_APP], [F_REUNIE, LOT_APP2], [F_B, LOT_APP]] as const) {
      await inserer(conn, "litterature_fiches", { bibliography_entry_id: fiche, methode: "A", lot_id: lot, doi: null });
    }
    await inserer(conn, "entrees_notion", { bibliography_entry_id: F_REUNIE, methode: "doi-titre", creee_par_import: 0 });
    await inserer(conn, "plant_molecules", { plant_id: P1, molecule_id: M1, source: SOURCE });
    await inserer(conn, "plant_molecules", { plant_id: P1, molecule_id: M2, source: "N2R biblio d'avant" });
    await inserer(conn, "plant_molecules", { plant_id: P2, molecule_id: M1, source: SOURCE });
    await inserer(conn, "plant_molecules", { plant_id: P2, molecule_id: M2, source: SOURCE });
    for (const l of [
      lien(L1, LOT_APP, "A", ["couple", P1, M1], F_SEULE, "automatique", [P1, M1], 1),
      lien(L2, LOT_APP, "A", ["couple", P1, M2], F_OLD, "automatique", [P1, M2], 0),
      lien(L3, LOT_APP2, "A", ["couple", P2, M1], F_REUNIE, "automatique", [P2, M1], 1),
      lien(L4, LOT_APP, "A", ["couple", P2, M2], F_OLD, "validé", [P2, M2], 1),
      lien(L5, LOT_APP, "A", ["couple", P2, M3], F_B, "automatique", [P2, M3], 0),
      lien(L6, LOT_B, "B", ["plante", P1, 0], F_B, "automatique", null, 0),
    ]) {
      await inserer(conn, "litterature_liens", l);
    }
    await inserer(conn, "litterature_jugements", { id: J5, lien_id: L5, methode: "A", juste: 1 });
    await inserer(conn, "litterature_lotus_lectures", { lot_id: LOT_LECT, plant_id: P1, plante_qid: "Q1", etat: "lue", enonces: 3 });
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2 : retrait de l'application LOTUS déjà faite (deuxième complément)", () => {
  it("une application en cours arrête le script, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      await inserer(conn, "litterature_lots", { id: LOT_COURS, nature: "lotus-application", methode: "A", etat: "en cours" });
      try {
        const avant = await etat(conn);
        const r = await retrait.executer(conn, { appliquer: true });
        expect(r.arrete).toMatch(/en cours/);
        expect(r.ecrit).toBe(false);
        expect(await etat(conn)).toEqual(avant);
      } finally {
        await conn.query("DELETE FROM litterature_lots WHERE id = ?", [LOT_COURS]);
      }
    });
  });

  it("--liste n'écrit rien et compte les liens, les couples et les fiches", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await retrait.executer(conn, { appliquer: false, lots: [LOT_APP, LOT_APP2] });
      expect(await etat(conn)).toEqual(avant);
      expect(r.liens.aRetirer).toBe(4);
      expect(r.liens.gardes).toBe(1);
      expect(r.couples.aRetirer).toBe(2);
      expect(r.fiches.aRetirer).toBe(1);
      expect(r.fiches.gardees).toBe(2);
      // Chiffres de production (16.12) : le total de plant_molecules, maintenant et attendu après le retrait.
      const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM plant_molecules")) as unknown as [[{ n: number }]];
      expect(r.plantMolecules).toEqual({ avant: Number(n), lotus: expect.any(Number), apres: Number(n) - 2 });
      expect(retrait.decrire(r)).toMatch(/plant_molecules : .* après le retrait/);
      expect(retrait.decrire(r)).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer archive puis retire ce que l'application a posé ; le reste ne bouge pas", async () => {
    await withMysqlConnection(async conn => {
      const r = await retrait.executer(conn, { appliquer: true, lots: [LOT_APP, LOT_APP2] });
      expect(r.ecrit).toBe(true);
      const ids = (await lignes(conn, "SELECT id FROM litterature_liens WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999])).map(l => Number(l.id));
      expect(ids).toEqual([L4, L6]);
      expect(await existe(conn, "SELECT 1 FROM litterature_jugements WHERE id = ?", [J5])).toBe(false);
      const couples = (await lignes(conn, "SELECT plant_id, molecule_id FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY 1, 2", [ID, ID + 999])).map(c => `${c.plant_id}:${c.molecule_id}`);
      expect(couples).toEqual([`${P1}:${M2}`, `${P2}:${M2}`]);
      const fiches = (await lignes(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999])).map(f => Number(f.id));
      expect(fiches).toEqual([F_REUNIE, F_B, F_OLD]);
      expect(await existe(conn, "SELECT 1 FROM litterature_fiches WHERE bibliography_entry_id = ?", [F_SEULE])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM litterature_lotus_lectures WHERE lot_id = ?", [LOT_LECT])).toBe(true);

      const archive = async (table: string, cle: string) =>
        existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND (CAST(ligne_id AS CHAR) = ? OR ligne_cle LIKE ?)", [ORIGINE_N2, table, cle, `%${cle}%`]);
      for (const id of [L1, L2, L3, L5]) expect(await archive("litterature_liens", String(id)), `lien ${id}`).toBe(true);
      expect(await archive("litterature_jugements", String(J5))).toBe(true);
      expect(await archive("bibliography_entries", String(F_SEULE))).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules' AND JSON_EXTRACT(valeurs, '$.plant_id') = ? AND JSON_EXTRACT(valeurs, '$.molecule_id') = ?", [ORIGINE_N2, P1, M1])).toBe(true);
    });
  });

  it("un second --appliquer ne fait rien de plus", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await retrait.executer(conn, { appliquer: true, lots: [LOT_APP, LOT_APP2] });
      expect(r.liens.retires).toBe(0);
      expect(r.couples.retires).toBe(0);
      expect(r.fiches.retirees).toBe(0);
      expect(await etat(conn)).toEqual(avant);
    });
  });
});
