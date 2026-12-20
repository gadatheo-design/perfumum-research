/**
 * Lot N4a, 1.1 : deploy/nettoyage/n4-recettes.mjs, sur la base de test, fiches synthétiques bornées
 * par --entre (les recettes du test seulement).
 *
 * - les proportions par défaut : (30, cœur) vidée, (30, tête) gardée, (1, sans rôle) vidée,
 *   (1, fond) gardée ; dans recette_molecules, 100 / n ingrédients à moins de 1 près ;
 * - les quatre cas de désaccord, l'annexe d'arbitrage (vider, recette_molecules, absent, valeurs
 *   changées) ;
 * - le report des couples absents et de leurs rôles ;
 * - recette_molecules archivée puis vidée ; relancé, rien à faire.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as recettes from "../deploy/nettoyage/n4-recettes.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N4 } from "../deploy/nettoyage/n4-commun.mjs";

const ID = 9_740_000;
const ENTRE = [ID, ID + 999];
const R1 = ID + 1;
const M = (n: number) => ID + 100 + n;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM molecules_recettes WHERE recette_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM recette_molecules WHERE recette_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM recettes WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query(
      "DELETE FROM archive_valeurs WHERE origine = ? AND table_nom IN ('molecules_recettes', 'recette_molecules') AND JSON_EXTRACT(valeurs, '$.recette_id') BETWEEN ? AND ?",
      [ORIGINE_N4, ...ENTRE]
    );
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

/** molecules_recettes : [molécule, proportion, rôle]. */
const MR: Array<[number, number | null, string | null]> = [
  [1, 30, "cœur"], // par défaut, seul → vidée
  [2, 30, "tête"], // pas un défaut → gardée
  [3, 1, null], // par défaut → vidée
  [4, 1, "fond"], // pas un défaut → gardée
  [5, 15, "tête"], // par défaut ; recette_molecules 12 → 12
  [6, 17.5, "cœur"], // deux valeurs particulières ; annexe « vider »
  [7, 40, "fond"], // particulière ; recette_molecules 25 (par défaut) → gardée
  [8, 20, "fond"], // par défaut ; recette_molecules 25 (par défaut) → vidée
  [9, 12.3, "cœur"], // annexe « recette_molecules » → 9
  [10, 5, "tête"], // désaccord absent de l'annexe → laissé
  [11, 7, "tête"], // annexe dont les valeurs ont changé → signalé, laissé
  [14, 30, "cœur"], // par défaut, mais recette_molecules dit 30 aussi (pas 100/4) → gardée
];
/** recette_molecules : [molécule, proportion, rôle]. La recette a 4 ingrédients : 25 est par défaut. */
const RM: Array<[number, number | null, string | null]> = [
  [5, 12, "tête"],
  [6, 8, "cœur"],
  [7, 25, "fond"],
  [8, 25, "fond"],
  [9, 9, "cœur"],
  [10, 6, "tête"],
  [11, 8, "tête"],
  [14, 30, "cœur"],
  [12, 25, "tete"], // reporté : par défaut → vide ; tete → tête
  [13, 10, "base"], // reporté : 10 ; base → fond
  [15, null, "ingredient"], // reporté : vide ; rôle vide, notes
  [16, 33, ""], // reporté : 33 ; rôle vide
  [17, 7, "Coeur"], // reporté : 7 ; cœur
];

const arbitrages = () =>
  recettes.lireArbitrages([
    { recette: String(R1), "molécule": String(M(6)), molecules_recettes: "17.5", recette_molecules: "8", "décision": "vider" },
    { recette: String(R1), "molécule": String(M(9)), molecules_recettes: "12.3", recette_molecules: "9", "décision": "recette_molecules" },
    { recette: String(R1), "molécule": String(M(11)), molecules_recettes: "7.5", recette_molecules: "8", "décision": "vider" },
  ]);

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "recettes", { id: R1, name: "Essai N4 recette", ingredients: "Bergamote, Vétiver; Oliban\nAmbrette" });
    for (let n = 1; n <= 17; n++) await cloner(conn, "molecules", { id: M(n), name: `Essai N4 molécule ${n}` });
    for (const [n, p, role] of MR) {
      await conn.query("INSERT INTO molecules_recettes (molecule_id, recette_id, proportion, role) VALUES (?, ?, ?, ?)", [M(n), R1, p, role]);
    }
    for (const [n, p, role] of RM) {
      await conn.query("INSERT INTO recette_molecules (recette_id, molecule_id, proportion, role, created_at) VALUES (?, ?, ?, ?, '2025-12-26 10:00:00')", [R1, M(n), p, role]);
    }
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const etat = (conn: PoolConnection) =>
  lignes(conn, "SELECT molecule_id, proportion, role, notes, provenance, created_at FROM molecules_recettes WHERE recette_id = ? ORDER BY molecule_id", [R1]).then(r =>
    Object.fromEntries(r.map(l => [Number(l.molecule_id) - ID - 100, { proportion: l.proportion === null ? null : Number(l.proportion), role: l.role, notes: l.notes, provenance: l.provenance, created_at: l.created_at }]))
  );

describe("lot N4a : n4-recettes.mjs", () => {
  it("lit les règles des valeurs par défaut", () => {
    expect(recettes.estDefautMR("30.00", "cœur")).toBe(true);
    expect(recettes.estDefautMR(30, "tête")).toBe(false);
    expect(recettes.estDefautMR(1, null)).toBe(true);
    expect(recettes.estDefautMR(1, "fond")).toBe(false);
    expect(recettes.estDefautMR(null, "cœur")).toBe(false);
    expect(recettes.ingredientsDuTexte("a, b; c\nd,, ")).toEqual(["a", "b", "c", "d"]);
    expect(recettes.estDefautRM(33, "a, b, c")).toBe(true); // 33,33
    expect(recettes.estDefautRM(34, "a, b, c")).toBe(true); // à moins de 1
    expect(recettes.estDefautRM(35, "a, b, c")).toBe(false);
    expect(recettes.estDefautRM(25, "")).toBe(false);
    expect(recettes.roleReporte("Tete")).toEqual({ role: "tête", note: null });
    expect(recettes.roleReporte("base")).toEqual({ role: "fond", note: null });
    expect(recettes.roleReporte("note boisée-fumée")).toEqual({ role: null, note: "rôle d'origine : note boisée-fumée" });
    expect(recettes.roleReporte("  ")).toEqual({ role: null, note: null });
  });

  it("l'annexe de Ted : dix désaccords, tous « vider »", () => {
    const a = recettes.lireArbitrages();
    expect(a.size).toBe(10);
    expect([...a.values()].every((x: { decision: string }) => x.decision === "vider")).toBe(true);
    expect(a.get("360001|30004")).toMatchObject({ mr: 32.5, rm: 20, nomMolecule: "Géosmine" });
  });

  it("--liste classe chaque couple et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await recettes.executer({ appliquer: false, entre: ENTRE, arbitrages: arbitrages() });
      expect(r.molecules_recettes).toMatchObject({ lignes: 12, defautsTotal: 5, videes: 3, ecritesEtape1: 2, gardeesEtape1: 1 });
      expect(r.recette_molecules).toMatchObject({ lignes: 13, defauts: 3, vides: 1, retirees: 0 });
      expect(r.communs.parCas).toEqual({
        "molecules_recettes par défaut : valeur de recette_molecules écrite": 1,
        "désaccord entre deux valeurs particulières": 4,
        "recette_molecules par défaut : valeur de molecules_recettes gardée": 1,
        "deux valeurs par défaut": 1,
        "égales, valeur particulière gardée": 1,
      });
      expect(r.arbitrages.map((a: { molecule: number; etat: string }) => [a.molecule - ID - 100, a.etat])).toEqual([
        [6, "vidée"],
        [9, "valeur de recette_molecules écrite"],
        [10, "absent de l'annexe : laissé tel quel"],
        [11, "valeurs changées depuis l'annexe (7.5 / 8) : signalé, rien d'écrit"],
      ]);
      expect(r.reports).toMatchObject({ total: 5, proportion: { "par défaut": 1, valeur: 3, vide: 1 }, role: { "tête": 1, fond: 1, "autre texte": 1, vide: 1, "cœur": 1 } });
      expect(r.apres).toEqual({ couples: 17, avecProportion: 11 });
      expect(recettes.decrire(r)).toMatch(/Rien n'a été écrit/);
      const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM recette_molecules WHERE recette_id = ?", [R1])) as unknown as [[{ n: number }]];
      expect(Number(n)).toBe(13);
      expect((await etat(conn))[1].proportion).toBe(30);
    });
  }, 60_000);

  it("--appliquer écrit ce que disent les règles, archive d'abord, vide recette_molecules", async () => {
    await withMysqlConnection(async conn => {
      const r = await recettes.executer({ appliquer: true, entre: ENTRE, arbitrages: arbitrages() });
      expect(r.recette_molecules.retirees).toBe(13);
      const e = await etat(conn);
      const props = Object.fromEntries(Object.entries(e).map(([k, v]) => [k, v.proportion]));
      expect(props).toEqual({ 1: null, 2: 30, 3: null, 4: 1, 5: 12, 6: null, 7: 40, 8: null, 9: 9, 10: 5, 11: 7, 12: null, 13: 10, 14: 30, 15: null, 16: 33, 17: 7 });
      // Le rôle reste ; les rôles reportés suivent la table de correspondance.
      expect(e[1].role).toBe("cœur");
      expect(e[3].role).toBeNull();
      expect([e[12].role, e[13].role, e[15].role, e[16].role, e[17].role]).toEqual(["tête", "fond", null, null, "cœur"]);
      expect(e[15].notes).toBe("rôle d'origine : ingredient");
      expect(e[13].notes).toBeNull();
      expect(e[12].provenance).toBe("B");
      expect(new Date(e[13].created_at as string).toISOString()).toMatch(/^2025-12-26/);

      const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM recette_molecules WHERE recette_id = ?", [R1])) as unknown as [[{ n: number }]];
      expect(Number(n)).toBe(0);
      const arch = await lignes(
        conn,
        "SELECT table_nom, COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND JSON_EXTRACT(valeurs, '$.recette_id') = ? GROUP BY table_nom ORDER BY table_nom",
        [ORIGINE_N4, R1]
      );
      // molecules_recettes : 3 vidées (défaut) + 2 désaccords écrits (12 ; vider, 9) + 1 vidée (deux défauts) = 6.
      expect(arch.map(a => [a.table_nom, Number(a.n)])).toEqual([["molecules_recettes", 6], ["recette_molecules", 13]]);
      const [avant] = await lignes(
        conn,
        "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'molecules_recettes' AND JSON_EXTRACT(valeurs, '$.molecule_id') = ?",
        [ORIGINE_N4, M(5)]
      );
      const v = typeof avant.valeurs === "string" ? JSON.parse(avant.valeurs) : avant.valeurs;
      expect(Number(v.proportion)).toBe(15);
    });
  }, 60_000);

  it("relancé : rien à faire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await recettes.executer({ appliquer: true, entre: ENTRE, arbitrages: arbitrages() });
      expect(r.molecules_recettes.videes).toBe(0);
      expect(r.molecules_recettes.ecritesEtape1).toBe(0);
      expect(r.recette_molecules.lignes).toBe(0);
      expect(r.reports.total).toBe(0);
      expect(r.dejaTraites).toBeGreaterThanOrEqual(13);
      expect(await etat(conn)).toEqual(avant);
    });
  }, 60_000);
});
