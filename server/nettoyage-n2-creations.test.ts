/**
 * Lot N2, troisième complément (16.12) : les fiches d'espèce ne sont plus
 * bloquées par leurs propres matières (deploy/nettoyage/n2-creations.mjs).
 *
 * Les matières qu'on rattache à une espèce portent son binôme en latin_name :
 * ce sont des homonymes attendus, qui ne bloquent pas la création, dans trois
 * cas : l'annexe les rattache à la même clé, l'annexe les supprime, ou ils
 * figurent dans n2-homonymes-attendus.tsv pour cette clé. Tout autre homonyme
 * bloque, comme avant (SIGNALÉE, rien de créé).
 *
 * Les décisions sont passées au script par le test (identifiants à partir de
 * 9 860 001, clés E81 à E85) : aucune donnée réelle. Les cas se jouent en
 * séquence.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as creations from "../deploy/nettoyage/n2-creations.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { lireTsv } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_860_000;
const CLES = ["E81", "E82", "E83", "E84", "E85"];

const H_RATTACHEE = ID + 1; // binôme de E81 en latin_name, rattachée à E81
const H_SUPPRIMEE = ID + 2; // binôme de E82 en latin_name, supprimée par l'annexe
const H_LISTEE = ID + 3; // binôme de E83 en latin_name, listée dans les homonymes attendus de E83
const H_AUTRE_CLE = ID + 4; // binôme de E84 en latin_name, mais rattachée à E81 : bloque E84
const H_RATTACHEE_84 = ID + 5; // binôme de E84, rattachée à E84 : attendue, mais E84 reste bloquée par la précédente
const H_NOM = ID + 6; // binôme de E85 en name, sans lien : bloque E85

const BINOME: Record<string, string> = {
  E81: "N2h rattachea",
  E82: "N2h supprimea",
  E83: "N2h listea",
  E84: "N2h autrea",
  E85: "N2h nomea",
};

const decisions = {
  creations: CLES.map(cle => ({ "clé": cle, "nom et nom latin": BINOME[cle], famille: "N2haceae", "QID candidats (à vérifier, N3)": "", raison: "test" })),
  rattachements: [
    { plante: String(H_RATTACHEE), nom: "N2h matière rattachée", "fiche d'espèce": "E81", "nom de l'espèce": BINOME.E81, type: "matiere_de", raison: "test" },
    { plante: String(H_AUTRE_CLE), nom: "N2h matière d'une autre clé", "fiche d'espèce": "E81", "nom de l'espèce": BINOME.E81, type: "matiere_de", raison: "test" },
    { plante: String(H_RATTACHEE_84), nom: "N2h matière de E84", "fiche d'espèce": "E84", "nom de l'espèce": BINOME.E84, type: "matiere_de", raison: "test" },
  ],
  suppressions: [{ table: "plants", id: String(H_SUPPRIMEE), nom: "N2h fiche supprimée", "report des références": "E82", raison: "test" }],
  homonymes: [{ "clé": "E83", plante: String(H_LISTEE), raison: "porte à tort ce nom latin ; corrigé au lot N3" }],
};

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    const [cles] = (await conn.query("SELECT ligne_id FROM nettoyage_cles WHERE cle IN (?)", [CLES])) as unknown as [Ligne[]];
    const crees = cles.map(c => Number(c.ligne_id));
    if (crees.length) await conn.query("DELETE FROM plants WHERE id IN (?)", [crees]);
    await conn.query("DELETE FROM nettoyage_cles WHERE cle IN (?)", [CLES]);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const cles = async (conn: PoolConnection) => (await lignes(conn, "SELECT cle FROM nettoyage_cles WHERE cle IN (?) ORDER BY cle", [CLES])).map(l => String(l.cle));
const parCle = (r: { fiches: { cle: string }[] }, cle: string) => r.fiches.find(f => f.cle === cle) as Record<string, unknown> & { homonymesAttendus?: { id: number; cas: string }[] };

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", { id: H_RATTACHEE, name: "N2h matière rattachée", latin_name: BINOME.E81, category: "resine" }, ID);
    await cloner(conn, "plants", { id: H_SUPPRIMEE, name: "N2h fiche supprimée", latin_name: BINOME.E82, category: "fleur" }, ID);
    await cloner(conn, "plants", { id: H_LISTEE, name: "N2h fiche listée", latin_name: BINOME.E83, category: "fleur" }, ID);
    await cloner(conn, "plants", { id: H_AUTRE_CLE, name: "N2h matière d'une autre clé", latin_name: BINOME.E84, category: "fleur" }, ID);
    await cloner(conn, "plants", { id: H_RATTACHEE_84, name: "N2h matière de E84", latin_name: BINOME.E84, category: "fleur" }, ID);
    await cloner(conn, "plants", { id: H_NOM, name: BINOME.E85, latin_name: null, category: "fleur" }, ID);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2, troisième complément : les homonymes attendus ne bloquent pas une fiche d'espèce", () => {
  it("le fichier de l'annexe n2-homonymes-attendus.tsv : une ligne, E15 et 690128", () => {
    const h = lireTsv("n2-homonymes-attendus.tsv");
    expect(h).toEqual([{ "clé": "E15", plante: "690128", raison: expect.stringContaining("corrigé au lot N3") }]);
  });

  it("--liste : rattachée à la même clé, supprimée ou listée → à créer ; tout autre homonyme, en name ou en latin_name → SIGNALÉE ; rien d'écrit", async () => {
    await withMysqlConnection(async conn => {
      const r = await creations.executer(conn, { appliquer: false, decisions });
      expect(await cles(conn)).toEqual([]);
      expect(r.aCreer).toBe(3);
      expect(r.signalees).toBe(2);
      expect(parCle(r, "E81").etat).toBe("a-creer");
      expect(parCle(r, "E81").homonymesAttendus).toEqual([expect.objectContaining({ id: H_RATTACHEE, cas: "rattachée" })]);
      expect(parCle(r, "E82").etat).toBe("a-creer");
      expect(parCle(r, "E82").homonymesAttendus).toEqual([expect.objectContaining({ id: H_SUPPRIMEE, cas: "supprimée" })]);
      expect(parCle(r, "E83").etat).toBe("a-creer");
      expect(parCle(r, "E83").homonymesAttendus).toEqual([expect.objectContaining({ id: H_LISTEE, cas: "listée" })]);
      // Une fiche rattachée à une autre clé n'est pas attendue : elle bloque, même si une autre est attendue.
      expect(parCle(r, "E84").etat).toBe("signalee");
      expect(String(parCle(r, "E84").motif)).toContain(String(H_AUTRE_CLE));
      expect(String(parCle(r, "E84").motif)).not.toContain(String(H_RATTACHEE_84));
      expect(parCle(r, "E85").etat).toBe("signalee");
      expect(String(parCle(r, "E85").motif)).toContain(String(H_NOM));

      const texte = creations.decrire(r);
      expect(texte).toContain(`homonymes attendus : ${H_RATTACHEE} N2h matière rattachée (rattachée)`);
      expect(texte).toContain(`${H_SUPPRIMEE} N2h fiche supprimée (supprimée)`);
      expect(texte).toMatch(new RegExp(`${H_LISTEE} N2h fiche listée \\(listée`));
      expect(texte).toMatch(/E85 .* SIGNALÉE/);
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer crée les trois fiches attendues et leur clé, rien pour les deux signalées ; le journal dit les homonymes attendus ; relancé, « déjà créée »", async () => {
    await withMysqlConnection(async conn => {
      const r = await creations.executer(conn, { appliquer: true, decisions });
      expect(r.creees).toBe(3);
      expect(r.signalees).toBe(2);
      expect(await cles(conn)).toEqual(["E81", "E82", "E83"]);
      expect(creations.decrire(r)).toContain(`homonymes attendus : ${H_RATTACHEE} N2h matière rattachée (rattachée)`);
      const [e81] = await lignes(conn, "SELECT p.name, p.latin_name, p.kingdom, p.category, p.validation_status, p.wikidata_qid FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id WHERE k.cle = 'E81'");
      expect(e81).toEqual({ name: BINOME.E81, latin_name: BINOME.E81, kingdom: "Plantae", category: "resine", validation_status: "brouillon", wikidata_qid: null });
      const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM plants WHERE latin_name IN (?) OR name IN (?)", [[BINOME.E84, BINOME.E85], [BINOME.E84, BINOME.E85]]);
      expect(Number(n)).toBe(3); // les trois fiches d'avant, aucune fiche d'espèce créée

      const encore = await creations.executer(conn, { appliquer: true, decisions });
      expect(encore.creees).toBe(0);
      expect(encore.dejaCreees).toBe(3);
      expect(encore.signalees).toBe(2);
      expect(creations.decrire(encore)).toMatch(/E81 N2h rattachea : déjà créée/);
      expect(await cles(conn)).toEqual(["E81", "E82", "E83"]);
    });
  });
});
