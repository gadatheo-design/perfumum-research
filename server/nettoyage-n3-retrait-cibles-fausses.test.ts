/**
 * Lot N3a, complément du 17.12 : des QID qui ne sont pas la plante.
 *
 * L'application LOTUS du 17.12 (lot 90001) a lu Q165137 — Prunus avium, le merisier — sur la fiche
 * de la rose de Damas, qui le portait à tort, et a posé la composition du merisier sur E02.
 * deploy/nettoyage/n3-retrait-cibles-fausses.mjs défait, pour chaque ligne (QID, fiche, lot) de
 * deploy/nettoyage/n3/n3-cibles-fausses.tsv, ce que ce lot a écrit sous ce QID sur cette fiche :
 *   - les liens de méthode A du lot dont le détail dit « trouvé dans <QID> ; » et dont la plante
 *     est la fiche, avec leurs jugements ; un lien validé ou rejeté par un administrateur reste ;
 *   - les couples de plant_molecules que ces liens ont créés (couple_cree = 1, source « LOTUS
 *     (Wikidata) », notes « trouvé dans <QID>, » du même lot), sauf si un autre lien les soutient ;
 *   - les fiches l3- créées par LOTUS que plus rien ne désigne ensuite.
 * Tout est archivé d'abord (origine « nettoyage-N3 ») ; les lectures (litterature_lotus_*)
 * restent ; une application en cours arrête le script ; relancé, il ne fait rien de plus.
 * Données synthétiques.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as retrait from "../deploy/nettoyage/n3-retrait-cibles-fausses.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_880_000;
const SOURCE = "LOTUS (Wikidata)";
const QID = "Q165137";

const E = ID + 1; // la fiche qui a reçu la composition d'un autre taxon
const P_AUTRE = ID + 2; // une autre fiche : ce qui y est écrit sous le même QID reste
const M = [0, ID + 11, ID + 12, ID + 13, ID + 14, ID + 15, ID + 16];
const LOT = ID + 21; // l'application à défaire
const LOT_AUTRE = ID + 22; // une autre application : reste
const LOT_LECT = ID + 23; // une lecture : reste
const LOT_COURS = ID + 24; // une application en cours : arrête le script
const F_SEULE = ID + 31; // fiche l3- que seuls des liens retirés désignent : retirée
const F_TENUE = ID + 32; // fiche l3- désignée aussi par un lien d'un autre QID : gardée
const F_OLD = ID + 33; // fiche d'avant : gardée
const F_NUL = ID + 34; // fiche l3- désignée aussi par un lien du lot sans détail : gardée
const L1 = ID + 41; // QID, E, couple (E, M1) créé, F_SEULE, jugé : retiré, couple retiré
const L2 = ID + 42; // QID, E, couple (E, M2) créé, F_TENUE : retiré, couple gardé (soutenu par L3)
const L3 = ID + 43; // autre QID, E, couple (E, M2), F_OLD : reste, et soutient le couple
const L4 = ID + 44; // QID, E, couple (E, M3) d'avant, F_SEULE : retiré, couple gardé
const L5 = ID + 45; // QID, P_AUTRE, couple (P_AUTRE, M1) créé : reste
const L6 = ID + 46; // QID, E, validé, couple (E, M4) créé : reste
const L7 = ID + 47; // QID, E, autre lot, couple (E, M5) créé : reste
const L8 = ID + 48; // Q1651370 (le QID suivi d'un chiffre), E, couple (E, M6) créé : reste
const L9 = ID + 49; // autre QID, E, couple (E, M3), F_TENUE : reste, et tient F_TENUE
const L10 = ID + 50; // QID, E, couple (E, M1), F_NUL : retiré
const L11 = ID + 52; // même lot, E, couple (E, M2), F_NUL, détail vide : reste, et tient F_NUL
const J1 = ID + 51;

const LIGNE = { QID, fiche: String(E), lot: String(LOT), raison: "Q165137 est Prunus avium, porté à tort par la fiche d'essai" };
const LIGNE_CLE_ABSENTE = { QID: "Q165145", fiche: "E08", lot: String(LOT), raison: "clé absente de la base de test" };

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM litterature_jugements WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_liens WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lotus_lectures WHERE lot_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    for (const t of ["litterature_lots", "bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]);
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
    archives: (await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]))[0].n,
  };
}

/** Un lien de méthode A comme l'application LOTUS l'écrit (server/litterature/lotusEnMasse.ts). */
function lien(id: number, lot: number, plante: number, molecule: number, fiche: number, qid: string, statut: string, coupleCree: number) {
  return {
    id,
    entite_type: "couple",
    entite_id: plante,
    entite_id2: molecule,
    bibliography_entry_id: fiche,
    methode: "A",
    source: "LOTUS",
    relation: "rapporte la présence",
    plant_id: plante,
    molecule_id: molecule,
    couple_cree: coupleCree,
    reference_wikidata: "Q4115189",
    statut,
    detail: `Wikidata P703 : Q${molecule} trouvé dans ${qid} ; rapproché par InChIKey ; référence Q4115189`,
    lot_id: lot,
  };
}

/** Un couple comme l'application LOTUS l'écrit. */
const couple = (plante: number, molecule: number, lot: number, qid: string) => ({
  plant_id: plante,
  molecule_id: molecule,
  source: SOURCE,
  notes: `Créé automatiquement par le lot L3 (lot ${lot}, 2026-12-17) : LOTUS par Wikidata, Q${molecule} trouvé dans ${qid}, référence Q4115189.`,
});

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const [id, name] of [[E, "N3R rose d'essai"], [P_AUTRE, "N3R merisier d'essai"]] as const) await cloner(conn, "plants", { id, name }, ID);
    for (const id of M.slice(1)) await cloner(conn, "molecules", { id, name: `N3R molécule ${id - ID}` }, ID);
    for (const [id, nature, e] of [
      [LOT, "lotus-application", "fini"],
      [LOT_AUTRE, "lotus-application", "fini"],
      [LOT_LECT, "lotus-lecture", "fini"],
    ] as const) {
      await inserer(conn, "litterature_lots", { id, nature, methode: "A", etat: e });
    }
    for (const [id, cle] of [[F_SEULE, "l3-n3r-seule"], [F_TENUE, "l3-n3r-tenue"], [F_OLD, "n3r-ancienne"], [F_NUL, "l3-n3r-nul"]] as const) {
      await cloner(conn, "bibliography_entries", { id, entry_key: cle, title: `N3R ${cle}`, doi: null, wikidata_qid: null }, ID);
    }
    for (const fiche of [F_SEULE, F_TENUE, F_NUL]) await inserer(conn, "litterature_fiches", { bibliography_entry_id: fiche, methode: "A", lot_id: LOT, doi: null });
    await inserer(conn, "plant_molecules", couple(E, M[1], LOT, QID));
    await inserer(conn, "plant_molecules", couple(E, M[2], LOT, QID));
    await inserer(conn, "plant_molecules", { plant_id: E, molecule_id: M[3], source: "N3R biblio d'avant" });
    await inserer(conn, "plant_molecules", couple(P_AUTRE, M[1], LOT, QID));
    await inserer(conn, "plant_molecules", couple(E, M[4], LOT, QID));
    await inserer(conn, "plant_molecules", couple(E, M[5], LOT_AUTRE, QID));
    await inserer(conn, "plant_molecules", couple(E, M[6], LOT, "Q1651370"));
    for (const l of [
      lien(L1, LOT, E, M[1], F_SEULE, QID, "automatique", 1),
      lien(L2, LOT, E, M[2], F_TENUE, QID, "automatique", 1),
      lien(L3, LOT, E, M[2], F_OLD, "Q12345", "automatique", 0),
      lien(L4, LOT, E, M[3], F_SEULE, QID, "automatique", 0),
      lien(L5, LOT, P_AUTRE, M[1], F_OLD, QID, "automatique", 1),
      lien(L6, LOT, E, M[4], F_OLD, QID, "validé", 1),
      lien(L7, LOT_AUTRE, E, M[5], F_OLD, QID, "automatique", 1),
      lien(L8, LOT, E, M[6], F_OLD, "Q1651370", "automatique", 1),
      lien(L9, LOT, E, M[3], F_TENUE, "Q12345", "automatique", 0),
      lien(L10, LOT, E, M[1], F_NUL, QID, "automatique", 0),
      // Un lien sans détail : la condition SQL des liens visés y vaut NULL, pas FAUX ; il tient sa fiche.
      { ...lien(L11, LOT, E, M[2], F_NUL, QID, "automatique", 0), detail: null },
    ]) {
      await inserer(conn, "litterature_liens", l);
    }
    await inserer(conn, "litterature_jugements", { id: J1, lien_id: L1, methode: "A", juste: 0 });
    await inserer(conn, "litterature_lotus_lectures", { lot_id: LOT_LECT, plant_id: P_AUTRE, plante_qid: QID, etat: "lue", enonces: 3 });
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N3a, complément : retrait des écritures de LOTUS sous un QID qui n'est pas la plante", () => {
  it("le fichier versionné : en-tête, première ligne Q165137 sur 3000003 (E02), lot 90001", () => {
    const decisions = retrait.lireDecisions();
    expect(Object.keys(decisions[0])).toEqual(retrait.COLONNES);
    expect(decisions[0]).toMatchObject({ QID: "Q165137", fiche: "3000003", lot: "90001" });
    expect(decisions[0].raison).toMatch(/Prunus avium/);
    for (const d of decisions) {
      expect(d.QID).toMatch(/^Q[1-9]\d*$/);
      expect(d.fiche).toMatch(/^(\d+|E\d{2,3})$/);
      expect(d.lot).toMatch(/^\d+$/);
      expect(d.raison).not.toBe("");
    }
  });

  it("une application en cours arrête le script, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      await inserer(conn, "litterature_lots", { id: LOT_COURS, nature: "lotus-application", methode: "A", etat: "en cours" });
      try {
        const avant = await etat(conn);
        const r = await retrait.executer(conn, { appliquer: true, decisions: [LIGNE] });
        expect(r.arrete).toMatch(/en cours/);
        expect(r.ecrit).toBe(false);
        expect(await etat(conn)).toEqual(avant);
      } finally {
        await conn.query("DELETE FROM litterature_lots WHERE id = ?", [LOT_COURS]);
      }
    });
  });

  it("--liste n'écrit rien et compte, ligne par ligne, les liens, les couples et les fiches", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await retrait.executer(conn, { appliquer: false, decisions: [LIGNE, LIGNE_CLE_ABSENTE] });
      expect(await etat(conn)).toEqual(avant);
      expect(r.ecrit).toBe(false);
      const [l, absente] = r.lignes;
      expect(l).toMatchObject({ qid: QID, fiche: E, lot: LOT, motif: null });
      expect(l.liens).toMatchObject({ aRetirer: 4, gardes: 1 });
      expect(l.couples).toMatchObject({ candidats: 2, aRetirer: 1, soutenus: 1 });
      expect(absente.motif).toMatch(/E08 absente de nettoyage_cles/);
      expect(absente.liens.aRetirer).toBe(0);
      expect(r.fiches).toMatchObject({ candidates: 3, aRetirer: 1, gardees: 2 });
      const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM plant_molecules")) as unknown as [[{ n: number }]];
      expect(r.plantMolecules).toEqual({ avant: Number(n), apres: Number(n) - 1 });
      const texte = retrait.decrire(r);
      expect(texte).toContain(`${QID} sur ${E}`);
      expect(texte).toMatch(/SIGNALÉE/);
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer archive puis retire ce que le lot a écrit sous ce QID sur cette fiche ; le reste ne bouge pas", async () => {
    await withMysqlConnection(async conn => {
      const r = await retrait.executer(conn, { appliquer: true, decisions: [LIGNE] });
      expect(r.ecrit).toBe(true);
      expect(r.lignes[0].liens.retires).toBe(4);
      expect(r.lignes[0].couples.retires).toBe(1);
      expect(r.fiches.retirees).toBe(1);

      // Un lien retiré, avec son jugement ; les autres restent.
      const ids = (await lignes(conn, "SELECT id FROM litterature_liens WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999])).map(x => Number(x.id));
      expect(ids).toEqual([L3, L5, L6, L7, L8, L9, L11]);
      expect(await existe(conn, "SELECT 1 FROM litterature_jugements WHERE id = ?", [J1])).toBe(false);
      // Un couple retiré ; celui que soutient un autre lien, celui d'avant, ceux d'une autre fiche, d'un lien validé, d'un autre lot ou d'un autre QID restent.
      const couples = (await lignes(conn, "SELECT plant_id, molecule_id FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY 1, 2", [ID, ID + 999])).map(c => `${c.plant_id}:${c.molecule_id}`);
      expect(couples).toEqual([`${E}:${M[2]}`, `${E}:${M[3]}`, `${E}:${M[4]}`, `${E}:${M[5]}`, `${E}:${M[6]}`, `${P_AUTRE}:${M[1]}`]);
      // La fiche l3- orpheline est retirée, avec sa provenance ; la fiche encore désignée et la fiche d'avant restent.
      const fiches = (await lignes(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id", [ID, ID + 999])).map(f => Number(f.id));
      expect(fiches).toEqual([F_TENUE, F_OLD, F_NUL]);
      expect(await existe(conn, "SELECT 1 FROM litterature_fiches WHERE bibliography_entry_id = ?", [F_SEULE])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM litterature_fiches WHERE bibliography_entry_id = ?", [F_TENUE])).toBe(true);
      // Les lectures restent.
      expect(await existe(conn, "SELECT 1 FROM litterature_lotus_lectures WHERE lot_id = ?", [LOT_LECT])).toBe(true);

      // Tout ce qui est retiré est archivé d'abord, origine nettoyage-N3.
      const archive = async (table: string, id: number) =>
        existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND CAST(ligne_id AS CHAR) = ?", [ORIGINE_N3, table, String(id)]);
      for (const id of [L1, L2, L4, L10]) expect(await archive("litterature_liens", id), `lien ${id}`).toBe(true);
      expect(await archive("litterature_jugements", J1)).toBe(true);
      expect(await archive("bibliography_entries", F_SEULE)).toBe(true);
      expect(
        await existe(
          conn,
          "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules' AND JSON_EXTRACT(valeurs, '$.plant_id') = ? AND JSON_EXTRACT(valeurs, '$.molecule_id') = ?",
          [ORIGINE_N3, E, M[1]]
        )
      ).toBe(true);
      const [[{ raisons }]] = (await conn.query("SELECT COUNT(*) AS raisons FROM archive_valeurs WHERE origine = ? AND raison NOT LIKE ?", [ORIGINE_N3, `%${QID}%`])) as unknown as [[{ raisons: number }]];
      expect(Number(raisons)).toBe(0);
    });
  });

  it("relancé, il ne fait rien de plus", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await retrait.executer(conn, { appliquer: true, decisions: [LIGNE] });
      expect(r.lignes[0].liens.retires).toBe(0);
      expect(r.lignes[0].couples.retires).toBe(0);
      expect(r.fiches.retirees).toBe(0);
      expect(await etat(conn)).toEqual(avant);
    });
  });
});
