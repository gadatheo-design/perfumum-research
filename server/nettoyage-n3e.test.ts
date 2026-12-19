/**
 * Lot N3e : les restes du lot N3b (décisions de Ted du 19.12), sur la base de test, données
 * synthétiques.
 *
 * deploy/nettoyage/n3-restes-n3b.mjs lit n3e-decisions.tsv et n3e-verifies.tsv (ici remplacés par
 * des lignes d'essai) et réutilise le moteur (fusionner.mjs) :
 *   - un genre renommé, avec son QID vérifié ;
 *   - la cassie : une espèce fusionnée dans l'autre, renommée ; ses matières suivent ;
 *   - le bigaradier : ses couples déplacés vers le néroli (un conflit réglé), puis la fiche
 *     fusionnée dans l'espèce, son rattachement retiré ;
 *   - le Xylopia : couples douteux retirés, QID retiré avant la fusion dans la matière, matière
 *     renommée avec ses noms vernaculaires ; la maniguette renommée ;
 *   - le cannabis : le QID posé malgré l'auteur du nom latin (« L. ») ;
 *   - le pois d'Angole : la clé GBIF corrigée ;
 *   - deux fusions de molécules, et une structure écrite d'après PubChem, CAS vidé ;
 *   - le report d'une molécule vers les matières premières (reporterVersMatiere) : la matière
 *     créée, rattachée à sa plante, ses recettes et ses liens d'articles reportés, ce qui n'a pas
 *     d'équivalent archivé puis retiré, la molécule supprimée.
 * --liste n'écrit rien ; --appliquer archive d'abord (origine « nettoyage-N3 ») ; relancé, rien de
 * plus. Et la comparaison d'un nom latin avec un P225, sans l'auteur (n3b-commun), qui sert aussi
 * à n3-restes.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as n3e from "../deploy/nettoyage/n3-restes-n3b.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as restes from "../deploy/nettoyage/n3-restes.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { memeTaxon, nomSansAuteur } from "../deploy/nettoyage/n3b-commun.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { materialIdDe, reporterVersMatiere } from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_600_000;
// 1. genre
const GENRE = ID + 1;
// 2. cassie
const E151 = ID + 10;
const E20 = ID + 11;
const CASSIE_MAT = ID + 12; // matière rattachée à E151 : passe à E20
// 3. bigaradier
const BIGA = ID + 20;
const NEROLI = ID + 21;
const E08 = ID + 22;
// 4. Xylopia
const XYLO = ID + 30;
const FRUIT = ID + 31;
const E155 = ID + 32;
const MANIG = ID + 33;
// 5, 6
const CANNA = ID + 40;
const CANNA_VAR = ID + 41;
const POIS = ID + 45;
// 7. molécules
const HUMU = ID + 50;
const HUMU_G = ID + 51;
const BISA = ID + 52;
const BISA_G = ID + 53;
const SANTA = ID + 54;
// 8. report vers les matières
const CADE = ID + 60;
const RECETTE = ID + 61;
const ARTICLE = ID + 62;
const AUTRE_MAT = ID + 63;
const GENEVRIER = ID + 64;
const EXTRAIT = ID + 65;
// molécules des couples
const M = [0, ID + 71, ID + 72, ID + 73, ID + 74, ID + 75];
// n3-restes
const R_CANNA = ID + 80;

const D = (etape: string, action: string, table: string, fiche: number, champs: Partial<Record<string, string>> = {}) => ({
  etape,
  action,
  table,
  fiche: String(fiche),
  vers: "",
  champ: "",
  valeur: "",
  QID: "",
  "nom attendu": "",
  raison: `essai N3e ${action}`,
  ...champs,
});

const DECISIONS = [
  D("1", "renommer genre", "plants", GENRE, { champ: "name", valeur: "Bursera probata (genre)", QID: "Q9600001", "nom attendu": "Burseraprobata" }),
  D("2", "fusionner", "plants", E151, { vers: String(E20) }),
  D("2", "renommer espèce", "plants", E20, { champ: "name, latin_name", valeur: "Vachellia probata", QID: "Q9600011", "nom attendu": "Vachellia probata" }),
  D("3", "déplacer les couples", "plants", BIGA, { vers: String(NEROLI), champ: "plant_molecules" }),
  D("3", "fusionner", "plants", BIGA, { vers: String(E08) }),
  D("4", "retirer les couples", "plants", XYLO, { champ: "plant_molecules", valeur: "KNApSAcK ; sans source ; enrichment" }),
  D("4", "fusionner", "plants", XYLO, { vers: String(FRUIT) }),
  D("4", "renommer matière", "plants", FRUIT, { champ: "name", valeur: "Xylopia probata (fruit)" }),
  D("4", "noms vernaculaires", "plants", FRUIT, { champ: "notes", valeur: "Noms vernaculaires : poivre d'essai, kani." }),
  D("4", "renommer matière", "plants", MANIG, { champ: "name", valeur: "Aframomum probatum (graines, maniguette)" }),
  D("5", "poser le QID", "plants", CANNA, { champ: "wikidata_qid", valeur: "Q9600041", QID: "Q9600041", "nom attendu": "Cannabis probata" }),
  D("6", "corriger", "plants", POIS, { champ: "gbif_id", valeur: "9600046" }),
  D("7", "fusionner", "molecules", HUMU, { vers: String(HUMU_G) }),
  D("7", "fusionner", "molecules", BISA, { vers: String(BISA_G) }),
  D("7", "structure PubChem", "molecules", SANTA, { champ: "structure", valeur: "CID 9600054" }),
  D("8", "reporter vers les matières", "molecules", CADE, { vers: "Juniperus probata", champ: "huile_essentielle", valeur: "Huile de cade d'essai" }),
  D("8", "reporter vers les matières", "molecules", EXTRAIT, { champ: "autre", valeur: "Extrait d'essai" }),
];

const V = (etape: string, fiche: number, quoi: string, champ: string, valeur: string, verdict: string, preuve = "essai") => ({
  etape,
  fiche: String(fiche),
  "QID ou CID": quoi,
  champ,
  valeur,
  verdict,
  preuve,
});
const VERIFIES = [
  V("1", GENRE, "Q9600001", "wikidata_qid", "Q9600001", "ok", "Q9600001 « Burseraprobata », P225 « Burseraprobata », rang genre : juste"),
  V("2", E20, "Q9600011", "wikidata_qid", "Q9600011", "écart", "Q9600011, P225 « Acacia probata » : P225 ≠ « Vachellia probata »"),
  V("5", CANNA, "Q9600041", "wikidata_qid", "Q9600041", "ok", "Q9600041, P225 « Cannabis probata », rang espèce : juste"),
  V("7", SANTA, "CID 9600054", "pubchem_cid", "9600054", "écrire"),
  V("7", SANTA, "CID 9600054", "inchi_key", "SANTALENEN3E-QLFBSQMISA-N", "écrire"),
  V("7", SANTA, "CID 9600054", "formula", "C15H24", "écrire"),
  V("7", SANTA, "CID 9600054", "molecularWeight", "204", "écrire"),
  V("7", SANTA, "CID 9600054", "cas_number", "", "vider"),
];
const CIBLES = [
  { QID: "Q9600041", "fiche cible": String(CANNA), "fiches lues": `${CANNA_VAR}`, règle: "essai" },
  { QID: "Q9600001", "fiche cible": "E991", "fiches lues": String(GENRE), règle: "essai" },
];

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    const rm = (await lignes(conn, "SELECT id FROM raw_materials WHERE material_id IN (?, ?) OR id = ?", [materialIdDe("molecules", CADE), materialIdDe("molecules", EXTRAIT), AUTRE_MAT])).map(r => Number(r.id));
    if (rm.length) {
      for (const t of ["raw_material_molecules", "raw_material_plants", "recette_raw_materials"]) await conn.query(`DELETE FROM \`${t}\` WHERE raw_material_id IN (?)`, [rm]);
      await conn.query("DELETE FROM bibliography_entity_links WHERE entity_type = 'raw_material' AND entity_id IN (?)", [rm]);
      await conn.query("DELETE FROM raw_materials WHERE id IN (?)", [rm]);
    }
    await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id = ?", [ARTICLE]);
    for (const t of ["molecules_recettes", "recette_molecules"]) await conn.query(`DELETE FROM \`${t}\` WHERE recette_id = ?`, [RECETTE]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ? OR molecule_id BETWEEN ? AND ?", [ID, ID + 999, ID, ID + 999]);
    await conn.query("DELETE FROM molecule_plant_sources WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ? OR espece_id BETWEEN ? AND ?", [ID, ID + 999, ID, ID + 999]);
    await conn.query("DELETE FROM fusions WHERE garde_id BETWEEN ? AND ? OR absorbe_id BETWEEN ? AND ?", [ID, ID + 999, ID, ID + 999]);
    for (const t of ["recettes", "bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const plante = async (conn: PoolConnection, id: number) =>
  (await lignes(conn, "SELECT id, name, latin_name, wikidata_qid, gbif_id, notes FROM plants WHERE id = ?", [id]))[0];
const couples = async (conn: PoolConnection, id: number) =>
  (await lignes(conn, "SELECT molecule_id, percentage, source FROM plant_molecules WHERE plant_id = ? ORDER BY molecule_id", [id])).map(c => ({
    molecule: Number(c.molecule_id),
    percentage: c.percentage === null ? null : Number(c.percentage),
    source: c.source,
  }));
const archives = async (conn: PoolConnection) => Number((await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]))[0].n);
const lancer = (conn: PoolConnection, appliquer: boolean) => n3e.executer(conn, { appliquer, decisions: DECISIONS, verifies: VERIFIES, cibles: CIBLES });

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const plantes: Array<[number, Ligne]> = [
      [GENRE, { name: "Bursera spp d'essai", latin_name: "Burseraprobata", wikidata_qid: null }],
      [E151, { name: "Vachellia probata (E151 d'essai)", latin_name: "Vachellia probata", wikidata_qid: null }],
      [E20, { name: "Acacia probata (E20 d'essai)", latin_name: "Acacia probata", wikidata_qid: "Q9600011" }],
      [CASSIE_MAT, { name: "Absolue de cassie d'essai", latin_name: null, wikidata_qid: null }],
      [BIGA, { name: "Bigaradier d'essai", latin_name: "Citrus × probata", wikidata_qid: "Q9600020" }],
      [NEROLI, { name: "Néroli d'essai", latin_name: null, wikidata_qid: null }],
      [E08, { name: "Citrus × probata", latin_name: "Citrus × probata", wikidata_qid: "Q9600020" }],
      [XYLO, { name: "Xylopia d'essai (poivre de Selim)", latin_name: "Xylopia probata", wikidata_qid: "Q9600030" }],
      [FRUIT, { name: "Poivre de Guinée d'essai (fruit)", latin_name: "Xylopia probata", wikidata_qid: null, notes: "Fruit séché." }],
      [E155, { name: "Xylopia probata", latin_name: "Xylopia probata", wikidata_qid: "Q9600032" }],
      [MANIG, { name: "Poivre de Guinée d'essai (graines)", latin_name: "Aframomum probatum", wikidata_qid: null }],
      [CANNA, { name: "Cannabis d'essai", latin_name: "Cannabis probata L.", wikidata_qid: "Q9600040" }],
      [CANNA_VAR, { name: "Variété de cannabis d'essai", latin_name: "Cannabis probata", wikidata_qid: "Q9600041" }],
      [POIS, { name: "Pois d'essai", latin_name: "Cajanus probatus", gbif_id: "9600045" }],
      [GENEVRIER, { name: "Genévrier d'essai", latin_name: "Juniperus probata", wikidata_qid: null }],
      [R_CANNA, { name: "Cannabis d'essai (n3-restes)", latin_name: "Cannabis restans L.", wikidata_qid: null }],
    ];
    for (const [id, v] of plantes) await cloner(conn, "plants", { id, notes: null, gbif_id: null, ...v }, ID);
    await inserer(conn, "plante_rattachements", { plant_id: CASSIE_MAT, espece_id: E151, type: "matiere_de", raison: "essai N3e", origine: "nettoyage-N3" });
    await inserer(conn, "plante_rattachements", { plant_id: BIGA, espece_id: E08, type: "matiere_de", raison: "essai N3e", origine: "nettoyage-N2" });
    await inserer(conn, "plante_rattachements", { plant_id: FRUIT, espece_id: E155, type: "matiere_de", raison: "essai N3e", origine: "nettoyage-N3" });

    for (const [i, id] of M.entries()) if (i) await cloner(conn, "molecules", { id, name: `N3E molécule ${i}`, cas_number: null, pubchem_cid: null, inchi_key: null }, ID);
    const mol = (id: number, v: Ligne) => cloner(conn, "molecules", { id, cas_number: null, pubchem_cid: null, inchi_key: null, ...v }, ID);
    await mol(HUMU, { name: "Humulone d'essai", cas_number: "9600-50-1", pubchem_cid: 442911 });
    await mol(HUMU_G, { name: "(+)-humulone d'essai", cas_number: null });
    await mol(BISA, { name: "(E)-α-bisabolène d'essai", inchi_key: "BISAN3E-UHFFFAOYSA-N" });
    await mol(BISA_G, { name: "(E)-alpha-bisabolene d'essai", inchi_key: "BISAN3E-UHFFFAOYSA-N" });
    await mol(SANTA, { name: "Épi-β-santalène d'essai", cas_number: "9600-54-1", pubchem_cid: 24798703, inchi_key: "FAUSSEN3E-KEQVLUGWSA-N", formula: "C15H24", molecularWeight: 204 });
    await mol(CADE, { name: "Cade d'essai", inchi_key: "GAIACOLN3E-UHFFFAOYSA-N", olfactiveProfile: "fumé, goudronné", notes: "huile de cade" });
    await mol(EXTRAIT, { name: "Extrait d'essai", notes: null });

    // Cassie : un couple sur chaque espèce, dont un commun.
    await inserer(conn, "plant_molecules", { plant_id: E151, molecule_id: M[1], percentage: 4, source: "essai E151" });
    await inserer(conn, "plant_molecules", { plant_id: E151, molecule_id: M[2], source: "essai E151" });
    await inserer(conn, "plant_molecules", { plant_id: E20, molecule_id: M[1], percentage: null, source: "essai E20" });
    // Bigaradier : deux couples ; le néroli a déjà le premier, sans pourcentage.
    await inserer(conn, "plant_molecules", { plant_id: BIGA, molecule_id: M[1], percentage: 25, source: "essai bigaradier" });
    await inserer(conn, "plant_molecules", { plant_id: BIGA, molecule_id: M[2], percentage: 3, source: "essai bigaradier" });
    await inserer(conn, "plant_molecules", { plant_id: NEROLI, molecule_id: M[1], percentage: null, source: "essai néroli" });
    await inserer(conn, "molecule_plant_sources", { molecule_id: M[2], plant_id: BIGA, notes: "N3E source du couple bigaradier" });
    // Xylopia : trois couples douteux, un bon.
    await inserer(conn, "plant_molecules", { plant_id: XYLO, molecule_id: M[1], source: "KNApSAcK" });
    await inserer(conn, "plant_molecules", { plant_id: XYLO, molecule_id: M[2], source: null });
    await inserer(conn, "plant_molecules", { plant_id: XYLO, molecule_id: M[3], source: "enrichment (auto)" });
    await inserer(conn, "plant_molecules", { plant_id: XYLO, molecule_id: M[4], source: "Xylopia aethiopica (Tairu 1999)", percentage: 7 });

    // Le cade : une recette (deux tables de liaison), un article, une matière qui le « contient », une plante.
    await cloner(conn, "recettes", { id: RECETTE, name: "Recette d'essai N3E" }, ID);
    await cloner(conn, "bibliography_entries", { id: ARTICLE, entry_key: "n3e-essai", title: "Article d'essai N3E", doi: null }, ID);
    await cloner(conn, "raw_materials", { id: AUTRE_MAT, material_id: "N3E-ESSAI-AUTRE", name: "Matière d'essai N3E", plant_id: null }, ID);
    await inserer(conn, "molecules_recettes", { molecule_id: CADE, recette_id: RECETTE, proportion: 2.5, role: "fond", notes: "goudron" });
    await inserer(conn, "recette_molecules", { recette_id: RECETTE, molecule_id: CADE, proportion: 3, role: "base fumée" });
    await inserer(conn, "bibliography_entity_links", { bibliography_id: ARTICLE, entity_type: "molecule", entity_id: CADE, link_type: "chemical" });
    await inserer(conn, "raw_material_molecules", { raw_material_id: AUTRE_MAT, molecule_id: CADE, percentage: 1 });
    await inserer(conn, "plant_molecules", { plant_id: GENEVRIER, molecule_id: CADE, source: "essai cade" });
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N3e : comparer un nom latin et un P225 sans l'auteur du nom", () => {
  it("« Cannabis sativa L. » est « Cannabis sativa » ; un autre taxon reste un autre", () => {
    expect(nomSansAuteur("Cannabis sativa L.")).toBe("Cannabis sativa");
    expect(nomSansAuteur("Vachellia farnesiana (L.) Wight & Arn.")).toBe("Vachellia farnesiana");
    expect(nomSansAuteur("Cymbopogon caesius subsp. giganteus (Hochst. ex A.Rich.) Sood")).toBe("Cymbopogon caesius subsp. giganteus");
    expect(nomSansAuteur("Bursera Jacq. ex L.")).toBe("Bursera");
    expect(memeTaxon("Cannabis sativa L.", "Cannabis sativa")).toBe(true);
    expect(memeTaxon("Rosa × damascena Herrm.", "Rosa ×damascena")).toBe(true);
    expect(memeTaxon("Citrus ×aurantium L.", "Citrus × aurantium")).toBe(true);
    expect(memeTaxon("Cannabis indica Lam.", "Cannabis sativa")).toBe(false);
    expect(memeTaxon("", "")).toBe(false);
  });

  it("n3-restes pose le QID sur une fiche dont le nom latin porte l'auteur", async () => {
    await withMysqlConnection(async conn => {
      const decisions = [
        {
          "fiche ou ligne": `plants ${R_CANNA} (Cannabis)`,
          champ: "wikidata_qid",
          "valeur actuelle": "(vide)",
          "valeur retenue": "Q9600080",
          action: "poser après P225",
          preuve: "binôme « Cannabis restans » : Q9600080 « chanvre d'essai », P225 « Cannabis restans », rang espèce : juste",
        },
      ];
      const r = await restes.executer(conn, { appliquer: true, decisions, cibles: [] });
      expect(r.lignes[0].motif).toBeNull();
      expect(r.lignes[0].etat).toBe("écrite");
      expect((await plante(conn, R_CANNA)).wikidata_qid).toBe("Q9600080");
    });
  });
});

describe("lot N3e : n3-restes-n3b", () => {
  it("--liste n'écrit rien et dit ce qui sera fait, décision par décision", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await lancer(conn, false);
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toBe(avant);
      expect((await plante(conn, GENRE)).name).toBe("Bursera spp d'essai");
      const etat = (etape: string, action: string, fiche: number) => r.lignes.find((l: Ligne) => l.etape === etape && l.action === action && Number(l.fiche) === fiche);
      expect(etat("1", "renommer genre", GENRE)).toMatchObject({ etat: "à écrire" });
      expect(etat("2", "renommer espèce", E20)).toMatchObject({ etat: "à écrire" });
      expect(etat("2", "renommer espèce", E20)!.qid).toMatch(/gardé.*P225/);
      expect(etat("3", "déplacer les couples", BIGA)).toMatchObject({ etat: "à écrire" });
      expect(etat("3", "déplacer les couples", BIGA)!.couples).toHaveLength(2);
      expect(etat("4", "retirer les couples", XYLO)!.couples.map((c: Ligne) => c.molecule).sort()).toEqual([M[1], M[2], M[3]]);
      expect(etat("5", "poser le QID", CANNA)).toMatchObject({ etat: "à écrire" });
      expect(etat("8", "reporter vers les matières", CADE)).toMatchObject({ etat: "à écrire" });
      expect(etat("8", "reporter vers les matières", CADE)!.plante).toMatchObject({ id: GENEVRIER });
      expect(etat("8", "reporter vers les matières", EXTRAIT)!.plante).toBeNull();
      expect(n3e.decrire(r)).toMatch(/Rien n'a été écrit/);
    });
  });

  it("--appliquer : genre, cassie, bigaradier, Xylopia, cannabis, pois, molécules ; tout archivé d'abord", async () => {
    await withMysqlConnection(async conn => {
      const r = await lancer(conn, true);
      expect(r.lignes.filter((l: Ligne) => l.etat === "signalée")).toEqual([]);
      expect(r.ecrit).toBe(true);

      // 1. Le genre : nom et QID.
      expect(await plante(conn, GENRE)).toMatchObject({ name: "Bursera probata (genre)", wikidata_qid: "Q9600001" });

      // 2. La cassie : E151 absorbée par E20 ; le couple commun complété ; la matière suit ; E20 renommée, son QID gardé.
      expect(await plante(conn, E151)).toBeUndefined();
      expect(await plante(conn, E20)).toMatchObject({ name: "Vachellia probata", latin_name: "Vachellia probata", wikidata_qid: "Q9600011" });
      expect(await couples(conn, E20)).toEqual([
        { molecule: M[1], percentage: 4, source: "essai E20" },
        { molecule: M[2], percentage: null, source: "essai E151" },
      ]);
      const ratt = await lignes(conn, "SELECT espece_id FROM plante_rattachements WHERE plant_id = ?", [CASSIE_MAT]);
      expect(Number(ratt[0].espece_id)).toBe(E20);
      expect((await lignes(conn, "SELECT origine FROM fusions WHERE absorbe_id = ?", [E151]))[0].origine).toBe(ORIGINE_N3);

      // 3. Le bigaradier : ses couples au néroli (le commun complété), puis absorbé par E08 ; son rattachement retiré.
      expect(await couples(conn, NEROLI)).toEqual([
        { molecule: M[1], percentage: 25, source: "essai néroli" },
        { molecule: M[2], percentage: 3, source: "essai bigaradier" },
      ]);
      expect(Number((await lignes(conn, "SELECT plant_id FROM molecule_plant_sources WHERE notes = 'N3E source du couple bigaradier'"))[0].plant_id)).toBe(NEROLI);
      expect(await plante(conn, BIGA)).toBeUndefined();
      expect(await couples(conn, E08)).toEqual([]);
      expect(await lignes(conn, "SELECT * FROM plante_rattachements WHERE plant_id IN (?, ?)", [BIGA, E08])).toEqual([]);

      // 4. Le Xylopia : trois couples retirés, archivés ; son QID ne passe pas à la matière ; la matière renommée.
      expect(await plante(conn, XYLO)).toBeUndefined();
      expect(await plante(conn, FRUIT)).toMatchObject({ name: "Xylopia probata (fruit)", wikidata_qid: null });
      expect((await plante(conn, FRUIT)).notes).toBe("Fruit séché.\nNoms vernaculaires : poivre d'essai, kani.");
      expect(await couples(conn, FRUIT)).toEqual([{ molecule: M[4], percentage: 7, source: "Xylopia aethiopica (Tairu 1999)" }]);
      const retires = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules' AND raison LIKE '%douteux%'", [ORIGINE_N3]);
      expect(retires).toHaveLength(3);
      expect((await plante(conn, MANIG)).name).toBe("Aframomum probatum (graines, maniguette)");

      // 5, 6.
      expect((await plante(conn, CANNA)).wikidata_qid).toBe("Q9600041");
      expect((await plante(conn, POIS)).gbif_id).toBe("9600046");

      // 7. Deux fusions de molécules, une structure écrite, son CAS vidé.
      expect(await lignes(conn, "SELECT id FROM molecules WHERE id IN (?, ?)", [HUMU, BISA])).toEqual([]);
      expect(Number((await lignes(conn, "SELECT pubchem_cid FROM molecules WHERE id = ?", [HUMU_G]))[0].pubchem_cid)).toBe(442911);
      const s = (await lignes(conn, "SELECT name, cas_number, pubchem_cid, inchi_key, formula, molecularWeight FROM molecules WHERE id = ?", [SANTA]))[0];
      expect(s).toMatchObject({ name: "Épi-β-santalène d'essai", cas_number: null, inchi_key: "SANTALENEN3E-QLFBSQMISA-N", formula: "C15H24", molecularWeight: 204 });
      expect(Number(s.pubchem_cid)).toBe(9600054);
    });
  });

  it("le report vers les matières : la matière créée et rattachée, recettes et articles reportés, le reste archivé, la molécule supprimée", async () => {
    await withMysqlConnection(async conn => {
      const rm = (await lignes(conn, "SELECT * FROM raw_materials WHERE material_id = ?", [materialIdDe("molecules", CADE)]))[0];
      expect(rm).toMatchObject({ name: "Huile de cade d'essai", category: "huile_essentielle", olfactive_profile: "fumé, goudronné" });
      expect(Number(rm.plant_id)).toBe(GENEVRIER);
      const rmId = Number(rm.id);
      // Recette : deux lignes de la molécule, une seule de la matière (la seconde la complète).
      const rr = await lignes(conn, "SELECT recette_id, percentage, role, notes FROM recette_raw_materials WHERE raw_material_id = ?", [rmId]);
      expect(rr).toHaveLength(1);
      expect(rr[0]).toMatchObject({ role: "base", notes: "goudron" });
      expect(Number(rr[0].percentage)).toBe(2.5);
      expect(await lignes(conn, "SELECT * FROM molecules_recettes WHERE molecule_id = ?", [CADE])).toEqual([]);
      expect(await lignes(conn, "SELECT * FROM recette_molecules WHERE molecule_id = ?", [CADE])).toEqual([]);
      // L'article vise la matière.
      const liens = await lignes(conn, "SELECT entity_type, entity_id, link_type FROM bibliography_entity_links WHERE bibliography_id = ?", [ARTICLE]);
      expect(liens).toEqual([{ entity_type: "raw_material", entity_id: rmId, link_type: "chemical" }]);
      // La plante qui « contenait » le cade : une ligne matière–plante.
      expect((await lignes(conn, "SELECT plant_id FROM raw_material_plants WHERE raw_material_id = ?", [rmId])).map(l => Number(l.plant_id))).toEqual([GENEVRIER]);
      // Sans équivalent : la matière qui « contenait » le cade perd la ligne, archivée.
      expect(await lignes(conn, "SELECT * FROM raw_material_molecules WHERE molecule_id = ?", [CADE])).toEqual([]);
      const arch = await lignes(conn, "SELECT table_nom FROM archive_valeurs WHERE origine = ? AND raison LIKE ?", [ORIGINE_N3, `%molecules ${CADE}%`]);
      const tables = new Set(arch.map(a => a.table_nom));
      for (const t of ["molecules", "molecules_recettes", "recette_molecules", "bibliography_entity_links", "raw_material_molecules", "plant_molecules"]) expect(tables, t).toContain(t);
      expect(await lignes(conn, "SELECT id FROM molecules WHERE id IN (?, ?)", [CADE, EXTRAIT])).toEqual([]);
      // L'extrait : sans plante.
      const ex = (await lignes(conn, "SELECT category, plant_id FROM raw_materials WHERE material_id = ?", [materialIdDe("molecules", EXTRAIT)]))[0];
      expect(ex).toMatchObject({ category: "autre", plant_id: null });
    });
  });

  it("relancé, il n'écrit plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await lancer(conn, true);
      expect(r.ecrit).toBe(false);
      expect(r.lignes.filter((l: Ligne) => l.etat === "à écrire" || l.etat === "écrite")).toEqual([]);
      expect(await archives(conn)).toBe(avant);
      const rejoue = await reporterVersMatiere(conn, { table: "molecules", id: CADE, matiere: { name: "x", category: "autre" }, appliquer: true, origine: ORIGINE_N3 });
      expect(rejoue.etat).toBe("deja-faite");
    });
  });
});
