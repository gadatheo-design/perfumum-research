/**
 * Lot N3a : les scripts du lot N3 sur la base de test.
 * - créations et rattachements de l'annexe n3 (n2-creations.mjs et n2-rattachements.mjs avec
 *   --annexe=n3) : le QID vérifié écrit à la création s'il est « ok », sinon NULL ; un
 *   rattachement vers une clé N3, un vers une fiche existante ;
 * - n3-qid.mjs : le QID posé sur une fiche d'espèce du lot N2, celui d'une matière vidé quand il
 *   égale celui de son espèce, une matière signalée quand il diffère ; relance sans effet.
 *
 * Les décisions sont passées au script par le test (identifiants à partir de 9 870 001, clés
 * E71, E72, E73, E171 pour l'annexe n3, E74, E75 et E77 pour des fiches d'espèce « du lot N2 »,
 * QID inventés Q99000xxxx) : ni les fichiers de l'annexe ni aucune donnée réelle ne sont lus ici.
 * Les cas se jouent en séquence.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as creations from "../deploy/nettoyage/n2-creations.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as rattachements from "../deploy/nettoyage/n2-rattachements.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as n3qid from "../deploy/nettoyage/n3-qid.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { ORIGINE_N3, annexe } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_870_000;
const CLES = ["E71", "E72", "E73", "E171", "E74", "E75", "E77"];

const MAT_OK = ID + 1; // matière de E71 : porte le binôme en latin_name et le QID de l'espèce
const MAT_ECART = ID + 2; // matière de E72 : QID en écart, l'espèce est créée sans QID
const MAT_CENT = ID + 3; // matière de E171 (clé à trois chiffres)
const MAT_EXISTANTE = ID + 4; // matière rattachée à une fiche d'espèce déjà en base
const ESPECE_EXISTANTE = ID + 5;
// n3-qid : des fiches d'espèce « du lot N2 », sans QID, et leurs matières (origine nettoyage-N2).
// À partir de ID + 500 : les fiches que créent les essais de n2-creations prennent l'identifiant
// suivant (ID + 6… sur une base fraîche) et ne doivent pas les rencontrer.
const ESPECE_N2 = ID + 506; // E74, QID vérifié « ok » : Q990000074
const ESPECE_N2_ECART = ID + 507; // E75, verdict « écart » : laissée sans QID
const ESPECE_N2_AUTRE = ID + 508; // E77, porte déjà un autre QID : signalée
const MAT_N2_EGAL = ID + 511; // matière de E74, porte Q990000074 : vidé
const MAT_N2_DIFF = ID + 512; // matière de E74, porte un autre QID (un produit ?) : signalée
const MAT_N2_SANS = ID + 513; // matière de E74 sans QID : rien
const VAR_N2 = ID + 514; // variété de E74, porte Q990000074 : pas une matière, pas touchée
const RAISON_VIDE = "QID de l'espèce, portée par la fiche d'espèce depuis le lot N3";

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;
const une = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params))[0];
const ficheDe = async (conn: PoolConnection, cle: string) => une(conn, "SELECT p.* FROM nettoyage_cles k JOIN plants p ON p.id = k.ligne_id WHERE k.cle = ?", [cle]);

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    const [cles] = (await conn.query("SELECT ligne_id FROM nettoyage_cles WHERE cle IN (?)", [CLES])) as unknown as [Ligne[]];
    const crees = cles.map(c => Number(c.ligne_id));
    if (crees.length) {
      await conn.query("DELETE FROM plante_rattachements WHERE espece_id IN (?) OR plant_id IN (?)", [crees, crees]);
      await conn.query("DELETE FROM plants WHERE id IN (?)", [crees]);
    }
    await conn.query("DELETE FROM nettoyage_cles WHERE cle IN (?)", [CLES]);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const creationN3 = (cle: string, binome: string, matiere: number) => ({
  "clé": cle,
  "nom et nom latin": binome,
  famille: "N3aceae",
  "QID candidat (celui de la matière ; à vérifier par P225 avant écriture)": "Q0",
  "matière rattachée": `${matiere} N3 matière`,
  raison: "test",
});
const rattachementN3 = (plante: number, espece: string) => ({ plante: String(plante), nom: "N3 matière", "fiche d'espèce": espece, "nom de l'espèce": "N3", type: "matiere_de", raison: "huile_essentielle : composition propre" });

const decisionsN3 = {
  creations: [creationN3("E71", "N3us verus", MAT_OK), creationN3("E72", "N3us falsus", MAT_ECART), creationN3("E171", "N3us centum", MAT_CENT)],
  rattachements: [rattachementN3(MAT_OK, "E71"), rattachementN3(MAT_ECART, "E72"), rattachementN3(MAT_CENT, "E171"), rattachementN3(MAT_EXISTANTE, String(ESPECE_EXISTANTE))],
  // n3-qid-verifies.tsv : E71 et E171 « ok », E72 en écart (aucun QID retenu).
  qidVerifies: new Map([
    ["E71", { qid: "Q990000071", verdict: "ok" }],
    ["E72", { qid: "", verdict: "écart" }],
    ["E171", { qid: "Q990000171", verdict: "ok" }],
  ]),
};

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", { id: MAT_OK, name: "N3 matière ok", latin_name: "N3us verus", category: "resine", wikidata_qid: "Q990000071" }, ID);
    await cloner(conn, "plants", { id: MAT_ECART, name: "N3 matière en écart", latin_name: null, category: "fleur", wikidata_qid: "Q990000072" }, ID);
    await cloner(conn, "plants", { id: MAT_CENT, name: "N3 matière cent", latin_name: null, category: "bois", wikidata_qid: "Q990000171" }, ID);
    await cloner(conn, "plants", { id: MAT_EXISTANTE, name: "N3 matière de l'existante", latin_name: null, category: "resine", wikidata_qid: "Q990000005" }, ID);
    await cloner(conn, "plants", { id: ESPECE_EXISTANTE, name: "N3 espèce existante", latin_name: "N3us antiquus", category: "autre", wikidata_qid: "Q990000005" }, ID);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const qidDe = async (conn: PoolConnection, id: number) => (await une(conn, "SELECT wikidata_qid FROM plants WHERE id = ?", [id])).wikidata_qid;

describe("lot N3a : créations et rattachements de l'annexe n3", () => {
  it("l'annexe n3 : son dossier, ses fichiers, son origine « nettoyage-N3 », sa note", () => {
    const a = annexe("n3");
    expect(a.creations).toBe("n3-creations.tsv");
    expect(a.rattachements).toBe("n3-rattachements.tsv");
    expect(a.qidVerifies).toBe("n3-qid-verifies.tsv");
    expect(a.origine).toBe("nettoyage-N3");
    expect(ORIGINE_N3).toBe("nettoyage-N3");
    expect(a.note).toBe("Fiche d'espèce créée par le nettoyage (lot N3, 17.12.2026)");
    expect(annexe("n2").creations).toBe("n2-creations.tsv");
    expect(() => annexe("n9")).toThrow(/annexe/);
  });

  it("les fichiers de l'annexe n3 se lisent : 137 créations, 138 rattachements, 155 clés vérifiées", () => {
    const a = annexe("n3");
    expect(a.lire(a.creations)).toHaveLength(137);
    expect(a.lire(a.rattachements)).toHaveLength(138);
    expect(a.lire(a.qidVerifies)).toHaveLength(155);
  });

  it("créations --liste : trois à créer, la matière homonyme attendue ; le QID retenu dit, rien d'écrit", async () => {
    await withMysqlConnection(async conn => {
      const r = await creations.executer(conn, { appliquer: false, annexe: "n3", decisions: decisionsN3 });
      expect(r.aCreer).toBe(3);
      expect(r.signalees).toBe(0);
      expect(await existe(conn, "SELECT 1 FROM nettoyage_cles WHERE cle IN (?)", [CLES])).toBe(false);
      const e71 = r.fiches.find((f: Ligne) => f.cle === "E71");
      expect(e71.homonymesAttendus).toEqual([expect.objectContaining({ id: MAT_OK, cas: "rattachée" })]);
      expect(e71.qid).toBe("Q990000071");
      const texte = creations.decrire(r);
      expect(texte).toContain("n3-creations.tsv");
      expect(texte).toMatch(/E71 N3us verus : à créer .*QID Q990000071/);
      expect(texte).toMatch(/E72 N3us falsus : à créer .*sans QID \(verdict « écart »\)/);
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("créations --appliquer : QID « ok » écrit, NULL en écart ; note, statut, règne, catégorie ; une clé à trois chiffres ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await creations.executer(conn, { appliquer: true, annexe: "n3", decisions: decisionsN3 });
      expect(r.creees).toBe(3);
      const e71 = await ficheDe(conn, "E71");
      expect(e71).toMatchObject({
        name: "N3us verus",
        latin_name: "N3us verus",
        family: "N3aceae",
        kingdom: "Plantae",
        category: "resine",
        material_type: null,
        validation_status: "brouillon",
        wikidata_qid: "Q990000071",
        notes: "Fiche d'espèce créée par le nettoyage (lot N3, 17.12.2026)",
      });
      expect((await ficheDe(conn, "E72")).wikidata_qid).toBeNull();
      expect(await ficheDe(conn, "E171")).toMatchObject({ name: "N3us centum", category: "bois", wikidata_qid: "Q990000171" });

      const encore = await creations.executer(conn, { appliquer: true, annexe: "n3", decisions: decisionsN3 });
      expect(encore.creees).toBe(0);
      expect(encore.dejaCreees).toBe(3);
    });
  });

  it("créations : une clé absente de n3-qid-verifies.tsv est créée sans QID, et le journal le dit", async () => {
    await withMysqlConnection(async conn => {
      const d = { ...decisionsN3, creations: [creationN3("E73", "N3us ignotus", MAT_OK)], rattachements: [], qidVerifies: new Map() };
      const r = await creations.executer(conn, { appliquer: false, annexe: "n3", decisions: d });
      expect(r.fiches[0]).toMatchObject({ cle: "E73", etat: "a-creer", qid: null });
      expect(creations.decrire(r)).toMatch(/E73 N3us ignotus : à créer .*sans QID \(clé absente de n3-qid-verifies\.tsv\)/);
    });
  });

  it("rattachements --annexe=n3 : vers une clé N3 (trois chiffres compris) et vers une fiche existante ; origine nettoyage-N3 ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const liste = await rattachements.executer(conn, { appliquer: false, annexe: "n3", decisions: decisionsN3 });
      expect(liste.arrete).toBe(false);
      expect(liste.aPoser).toBe(4);
      expect(rattachements.decrire(liste)).toContain("n3-rattachements.tsv");

      const r = await rattachements.executer(conn, { appliquer: true, annexe: "n3", decisions: decisionsN3 });
      expect(r.poses).toBe(4);
      const [e71, e171] = [await ficheDe(conn, "E71"), await ficheDe(conn, "E171")];
      const lus = await lignes(conn, "SELECT plant_id, espece_id, type, raison, origine FROM plante_rattachements WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id", [ID, ID + 999]);
      expect(lus.map(l => [l.plant_id, l.espece_id, l.type, l.origine])).toEqual([
        [MAT_OK, e71.id, "matiere_de", "nettoyage-N3"],
        [MAT_ECART, (await ficheDe(conn, "E72")).id, "matiere_de", "nettoyage-N3"],
        [MAT_CENT, e171.id, "matiere_de", "nettoyage-N3"],
        [MAT_EXISTANTE, ESPECE_EXISTANTE, "matiere_de", "nettoyage-N3"],
      ]);
      expect(lus[0].raison).toBe("huile_essentielle : composition propre (lot N3)");
      expect(rattachements.decrire(r)).toContain("origine nettoyage-N3");

      const encore = await rattachements.executer(conn, { appliquer: true, annexe: "n3", decisions: decisionsN3 });
      expect(encore.poses).toBe(0);
      expect(encore.deja).toBe(4);
    });
  });

  it("rattachements : une clé N3 absente de nettoyage_cles arrête le script, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const d = { rattachements: [rattachementN3(MAT_OK, "E73")] };
      const avant = await lignes(conn, "SELECT COUNT(*) AS n FROM plante_rattachements");
      const r = await rattachements.executer(conn, { appliquer: true, annexe: "n3", decisions: d });
      expect(r.arrete).toBe(true);
      expect(rattachements.decrire(r)).toMatch(/clé E73 absente de nettoyage_cles/);
      expect(await lignes(conn, "SELECT COUNT(*) AS n FROM plante_rattachements")).toEqual(avant);
    });
  });
});

describe("lot N3a : n3-qid — QID des fiches d'espèce du lot N2, QID retiré des matières", () => {
  const decisionsQid = {
    especes: ["E74", "E75", "E77"],
    qidVerifies: new Map([
      ["E74", { qid: "Q990000074", verdict: "ok" }],
      ["E75", { qid: "", verdict: "écart" }],
      ["E77", { qid: "Q990000077", verdict: "ok" }],
    ]),
  };
  const nos = (liste: Ligne[]) => liste.filter(m => Number(m.plante) >= ID && Number(m.plante) <= ID + 999);
  const etats = (r: { matieres: Ligne[] }) => Object.fromEntries(nos(r.matieres).map(m => [Number(m.plante), m.etat]));

  beforeAll(async () => {
    await withMysqlConnection(async conn => {
      await cloner(conn, "plants", { id: ESPECE_N2, name: "N3 espèce du lot N2", latin_name: "N3us secundus", category: "autre", wikidata_qid: null }, ID);
      await cloner(conn, "plants", { id: ESPECE_N2_ECART, name: "N3 espèce en écart", latin_name: "N3us dubius", category: "autre", wikidata_qid: null }, ID);
      await cloner(conn, "plants", { id: ESPECE_N2_AUTRE, name: "N3 espèce à QID", latin_name: "N3us alius", category: "autre", wikidata_qid: "Q990000770" }, ID);
      for (const [cle, id] of [["E74", ESPECE_N2], ["E75", ESPECE_N2_ECART], ["E77", ESPECE_N2_AUTRE]] as const) {
        await conn.query("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [cle, id]);
      }
      await cloner(conn, "plants", { id: MAT_N2_EGAL, name: "N3 matière égale", latin_name: null, category: "resine", wikidata_qid: "Q990000074" }, ID);
      await cloner(conn, "plants", { id: MAT_N2_DIFF, name: "N3 matière produit", latin_name: null, category: "resine", wikidata_qid: "Q990000999" }, ID);
      await cloner(conn, "plants", { id: MAT_N2_SANS, name: "N3 matière sans QID", latin_name: null, category: "resine", wikidata_qid: null }, ID);
      await cloner(conn, "plants", { id: VAR_N2, name: "N3 variété", latin_name: null, category: "fleur", wikidata_qid: "Q990000074" }, ID);
      for (const [plante, type] of [[MAT_N2_EGAL, "matiere_de"], [MAT_N2_DIFF, "matiere_de"], [MAT_N2_SANS, "matiere_de"], [VAR_N2, "variete_de"]] as const) {
        await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, ?, 'test', 'nettoyage-N2')", [plante, ESPECE_N2, type]);
      }
    });
  });

  it("--liste : le QID « ok » à poser sur E74 ; E75 (écart) et E77 (autre QID) signalées ; les matières à vider et à signaler ; rien d'écrit", async () => {
    await withMysqlConnection(async conn => {
      const r = await n3qid.executer(conn, { appliquer: false, decisions: decisionsQid });
      expect(r.ecrit).toBe(false);
      const parCle = Object.fromEntries(r.especes.map((e: Ligne) => [e.cle, e]));
      expect(parCle.E74).toMatchObject({ id: ESPECE_N2, etat: "a-poser", qid: "Q990000074" });
      expect(parCle.E75).toMatchObject({ etat: "signalee", motif: expect.stringContaining("écart") });
      expect(parCle.E77).toMatchObject({ etat: "signalee", motif: expect.stringContaining("Q990000770") });
      expect(etats(r)).toEqual({
        [MAT_OK]: "a-vider", // E71 porte Q990000071 depuis sa création
        [MAT_ECART]: "signalee", // E72 sans QID : la matière garde le sien
        [MAT_CENT]: "a-vider",
        [MAT_EXISTANTE]: "a-vider", // la fiche d'espèce existante porte le même QID
        [MAT_N2_EGAL]: "a-vider", // le QID que E74 recevra
        [MAT_N2_DIFF]: "signalee",
        [MAT_N2_SANS]: "sans-qid",
      });
      expect(nos(r.matieres).find(m => Number(m.plante) === MAT_N2_DIFF)?.motif).toMatch(/Q990000999.*diffère.*Q990000074/);
      expect(nos(r.matieres).find(m => Number(m.plante) === MAT_ECART)?.motif).toMatch(/l'espèce n'a pas de QID/);
      expect(await qidDe(conn, ESPECE_N2)).toBeNull();
      expect(await qidDe(conn, MAT_OK)).toBe("Q990000071");
      const texte = n3qid.decrire(r);
      expect(texte).toContain("E74 N3us secundus");
      expect(texte).toContain("Rien n'a été écrit");
    });
  });

  it("--appliquer : QID posé sur E74, QID des matières vidé, chaque ligne archivée d'abord (nettoyage-N3) ; signalées et variété intactes", async () => {
    await withMysqlConnection(async conn => {
      const r = await n3qid.executer(conn, { appliquer: true, decisions: decisionsQid });
      expect(r.ecrit).toBe(true);
      expect(await qidDe(conn, ESPECE_N2)).toBe("Q990000074");
      expect(await qidDe(conn, ESPECE_N2_ECART)).toBeNull();
      expect(await qidDe(conn, ESPECE_N2_AUTRE)).toBe("Q990000770");
      for (const id of [MAT_OK, MAT_CENT, MAT_EXISTANTE, MAT_N2_EGAL]) expect(await qidDe(conn, id)).toBeNull();
      expect(await qidDe(conn, MAT_ECART)).toBe("Q990000072");
      expect(await qidDe(conn, MAT_N2_DIFF)).toBe("Q990000999");
      expect(await qidDe(conn, VAR_N2)).toBe("Q990000074");

      const archives = await lignes(conn, "SELECT ligne_id, raison, JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.wikidata_qid')) AS ancien, JSON_EXTRACT(valeurs, '$.name') AS nom FROM archive_valeurs WHERE origine = 'nettoyage-N3' AND table_nom = 'plants' ORDER BY ligne_id");
      const parLigne = Object.fromEntries(archives.map(a => [Number(a.ligne_id), a]));
      expect(Object.keys(parLigne).map(Number).sort()).toEqual([MAT_OK, MAT_CENT, MAT_EXISTANTE, ESPECE_N2, MAT_N2_EGAL].sort());
      expect(parLigne[MAT_N2_EGAL]).toMatchObject({ raison: RAISON_VIDE, ancien: "Q990000074" });
      expect(parLigne[MAT_OK]).toMatchObject({ raison: RAISON_VIDE, ancien: "Q990000071" });
      expect(parLigne[ESPECE_N2].raison).toMatch(/QID vérifié sur Wikidata/);
      expect(parLigne[ESPECE_N2].ancien).toBe("null");
      expect(n3qid.decrire(r)).toContain("Écrit");
    });
  });

  it("relancé : rien de plus — le QID de E74 est déjà posé, les matières vidées n'ont plus de QID", async () => {
    await withMysqlConnection(async conn => {
      const avant = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = 'nettoyage-N3'");
      const r = await n3qid.executer(conn, { appliquer: true, decisions: decisionsQid });
      expect(r.especes.find((e: Ligne) => e.cle === "E74")).toMatchObject({ etat: "deja", qid: "Q990000074" });
      expect(etats(r)).toEqual({
        [MAT_OK]: "sans-qid",
        [MAT_ECART]: "signalee",
        [MAT_CENT]: "sans-qid",
        [MAT_EXISTANTE]: "sans-qid",
        [MAT_N2_EGAL]: "sans-qid",
        [MAT_N2_DIFF]: "signalee",
        [MAT_N2_SANS]: "sans-qid",
      });
      expect(r.ecrit).toBe(false);
      expect(await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = 'nettoyage-N3'")).toEqual(avant);
    });
  });
});
