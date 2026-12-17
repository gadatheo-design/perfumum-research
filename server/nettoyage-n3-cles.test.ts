/**
 * Lot N3a : les clés des fiches d'espèce vont jusqu'à E155. Celles de E100 à E155 ont trois
 * chiffres : les scripts de deploy/nettoyage/ (resoudre) et l'application de LOTUS par taxon
 * (ciblerParTaxon) doivent les lire comme des clés, lues dans nettoyage_cles.
 *
 * Sans base : la connexion est simulée, elle répond aux seules requêtes attendues.
 */
import { afterEach, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { ciblerParTaxon, remplacerCiblesLotus } from "./litterature/lotusParTaxon";
// @ts-expect-error — module .mjs sans déclarations de types
import { CLE_E, resoudre } from "../deploy/nettoyage/n2-commun.mjs";

/** Une connexion simulée : nettoyage_cles donne `cles` ; aucune fusion ; toute plante existe. */
function connexion(cles: Record<string, number>) {
  const lues: string[] = [];
  const conn = {
    async query(sql: string, params: unknown[] = []) {
      lues.push(sql);
      if (/FROM nettoyage_cles/.test(sql)) {
        const cle = String(params[0]);
        return [cles[cle] ? [{ table_nom: "plants", ligne_id: cles[cle] }] : []];
      }
      if (/FROM fusions/.test(sql)) return [[]];
      if (/FROM plants WHERE id/.test(sql)) return [[{ un: 1 }]];
      throw new Error(`requête inattendue : ${sql}`);
    },
  };
  return { conn: conn as unknown as PoolConnection, lues };
}

afterEach(() => remplacerCiblesLotus(null));

describe("lot N3a : les clés E à trois chiffres", () => {
  it("CLE_E reconnaît E01, E19, E99, E100 et E155 ; pas E1, ni un identifiant", () => {
    for (const cle of ["E01", "E19", "E99", "E100", "E155"]) expect(CLE_E.test(cle)).toBe(true);
    for (const valeur of ["E1", "690088", "E", "e102", "E10a"]) expect(CLE_E.test(valeur)).toBe(false);
  });

  it("resoudre lit E102 dans nettoyage_cles, comme E55", async () => {
    const { conn } = connexion({ E55: 3_000_055, E102: 3_000_102 });
    expect(await resoudre(conn, "E55")).toEqual({ id: 3_000_055, cle: "E55", motif: null });
    expect(await resoudre(conn, "E102")).toEqual({ id: 3_000_102, cle: "E102", motif: null });
    expect(await resoudre(conn, "E155")).toEqual({ id: null, cle: "E155", motif: expect.stringContaining("absente de nettoyage_cles") });
  });

  it("LOTUS par taxon envoie un QID dont la cible est E102 à la fiche de la clé", async () => {
    remplacerCiblesLotus(
      new Map([
        ["Q102165594", { cible: "E102", regle: "fiche d'espèce E102 (Mentha piperita) créée au lot N3" }],
        ["Q500", { cible: "E55", regle: "fiche d'espèce E55 (Citrus limon) créée au lot N3" }],
      ])
    );
    const { conn } = connexion({ E55: 3_000_055, E102: 3_000_102 });
    const enonce = (plantId: number, planteQid: string) => ({ plantId, planteQid, moleculeId: 1, referenceQid: "Q1", doi: "10.1/x" });
    const r = await ciblerParTaxon(conn, [enonce(30005, "Q102165594"), enonce(30002, "Q500")]);
    expect(r.qidSautes).toEqual([]);
    expect(r.rapports.map(e => e.plantId).sort()).toEqual([3_000_055, 3_000_102]);
    expect(r.clesDesCibles.get(3_000_102)).toBe("E102");
  });

  it("une clé du lot N3 absente de nettoyage_cles : LOTUS saute le QID et dit quelle commande lancer (--annexe=n3)", async () => {
    remplacerCiblesLotus(
      new Map([
        ["Q102165594", { cible: "E102", regle: "fiche d'espèce E102 (Mentha piperita) créée au lot N3" }],
        ["Q990000018", { cible: "E18", regle: "fiche d'espèce du lot N2" }],
      ])
    );
    const { conn } = connexion({});
    const enonce = (plantId: number, planteQid: string) => ({ plantId, planteQid, moleculeId: 1, referenceQid: "Q1", doi: "10.1/x" });
    const r = await ciblerParTaxon(conn, [enonce(30005, "Q102165594"), enonce(30006, "Q990000018")]);
    expect(r.rapports).toEqual([]);
    const sautes = Object.fromEntries(r.qidSautes.map(s => [s.qid, s.regle]));
    expect(sautes.Q102165594).toBe("clé E102 absente de nettoyage_cles : lancer d'abord deploy/nettoyage/n2-creations.mjs --annexe=n3");
    expect(sautes.Q990000018).toBe("clé E18 absente de nettoyage_cles : lancer d'abord deploy/nettoyage/n2-creations.mjs");
  });
});
