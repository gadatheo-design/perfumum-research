/**
 * Lot N3d : les catégories (annexe C-categories.tsv, accord de Ted du 15.12), sur la base de test,
 * données synthétiques.
 *
 * deploy/nettoyage/n3-categories.mjs :
 *   - C1 : une matière animale rangée parmi les plantes devient une matière première (catégorie
 *     « matiere_animale »), avec sa composition et ses liens d'articles (reporterVersMatiere) ; la
 *     fiche de plante est ensuite retirée comme une suppression ;
 *   - C4 : le nom latin écrit d'après la réponse de Wikidata (rejouée : partie « categories » de
 *     n3b-verifier), une ligne sans réponse nette signalée ;
 *   - C5 : le règne remis à « Plantae », une valeur changée depuis le relevé signalée ;
 *   - C6 : le libellé écrit comme nom, ou la fiche masquée (plantes_masquees) sans libellé ;
 *   - C8 : les couples venus d'une source sur la pyrolyse prennent le rôle « fumée », notes
 *     complétées.
 * --liste n'écrit rien ; --appliquer archive d'abord (origine « nettoyage-N3 ») ; relancé, rien.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
import { reseauEnregistre } from "./test-support/n3b/reseau";
// @ts-expect-error — script .mjs sans déclarations de types
import * as categories from "../deploy/nettoyage/n3-categories.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as v from "../deploy/nettoyage/n3b-verifier.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { materialIdDe } from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_740_000;
const ANIMAL = ID + 1;
const ANIMAL_RM = ID + 2; // une matière première qui désigne la fiche animale par plant_id
const ARTICLE = ID + 3;
const LAMBERT = ID + 10; // C4 : réponse rejouée de « Cyprès de Lambert »
const PROFIL = ID + 11; // C4 : sans réponse nette
const REGNE = ID + 20;
const REGNE_CHANGE = ID + 21;
const QID_SANS_LIBELLE = ID + 30;
const QID_LIBELLE = ID + 31;
const TABAC = ID + 40;
const M = [ID + 101, ID + 102, ID + 103, ID + 104];

const SOURCE_ARTICLE = "N3D essai : Smith et al. 2022, pyrolysis of tobacco leaves";
const SOURCE_CAPORAL = "N3D essai : Pyrolyse tabac caporal";
const SOURCE_GC = "N3D essai : GC-MS de la feuille (2019)";

const ANNEXE = [
  { type: "plante", id: String(ANIMAL), nom: "Castoréum d'essai", "nom latin": "Castor probatus", problème: "matière animale rangée parmi les plantes", valeur: "secretion_animale", proposition: "déplacer vers les matières" },
  { type: "plante", id: String(REGNE), nom: "Hinoki d'essai", "nom latin": "Chamaecyparis probata", problème: "règne mal rempli", valeur: "Bornéol", proposition: "remettre « Plantae »" },
  { type: "plante", id: String(REGNE_CHANGE), nom: "Maté d'essai", "nom latin": "Ilex probata", problème: "règne mal rempli", valeur: "Caféine", proposition: "remettre « Plantae »" },
  { type: "plante", id: "9739999", nom: "Rang d'essai", "nom latin": "Shorea sect. Probata", problème: "rang taxonomique (section, série, sous-genre), pas une espèce", valeur: "", proposition: "masquer" },
];

let VERIFIEES: Ligne[] = [];

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    const rm = (await lignes(conn, "SELECT id FROM raw_materials WHERE material_id = ? OR id = ?", [materialIdDe("plants", ANIMAL), ANIMAL_RM])).map(r => Number(r.id));
    if (rm.length) {
      for (const t of ["raw_material_molecules", "raw_material_plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE raw_material_id IN (?)`, [rm]);
      await conn.query("DELETE FROM bibliography_entity_links WHERE entity_type = 'raw_material' AND entity_id IN (?)", [rm]);
      await conn.query("DELETE FROM raw_materials WHERE id IN (?)", [rm]);
    }
    await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id = ?", [ARTICLE]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    for (const t of ["bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND (raison LIKE 'N3d%' OR raison LIKE '%N3-PLA-%')", [ORIGINE_N3]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const plante = async (conn: PoolConnection, id: number) =>
  (await lignes(conn, "SELECT id, name, latin_name, kingdom FROM plants WHERE id = ?", [id]))[0];
const archives = async (conn: PoolConnection) =>
  Number((await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N3]))[0].n);
const lancer = (conn: PoolConnection, appliquer: boolean) => categories.executer(conn, { appliquer, annexe: ANNEXE, verifiees: VERIFIEES });

beforeAll(async () => {
  // C4 et C6 : les lignes que la vérification rejouée écrit, posées sur des fiches d'essai.
  const { reseau } = reseauEnregistre("categories");
  // Le vérificateur rend des lignes en tableaux, dans l'ordre des colonnes du fichier versionné.
  const colonnes = v.PARTIES.categories.colonnes as string[];
  const rejouees = ((await v.verifier("categories", { reseau, annexes: v.lireAnnexes() })) as unknown[][]).map(r =>
    Object.fromEntries(colonnes.map((c, i) => [c, String(r[i] ?? "")]))
  ) as Ligne[];
  const ligne = (fiche: string) => rejouees.find(l => l.fiche === fiche)!;
  VERIFIEES = [
    { ...ligne("2070216"), fiche: String(LAMBERT) },
    { ...ligne("10"), fiche: String(PROFIL) },
    { ...ligne("2040069"), fiche: String(QID_SANS_LIBELLE) },
    { catégorie: "C6", fiche: String(QID_LIBELLE), nom: "Q9740031", champ: "name", "valeur actuelle": "Q9740031", "valeur retenue": "Pin d'essai", verdict: "écrire", preuve: "Q9740031 « Pin d'essai » (fr)" },
  ];

  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const plantes: Array<[number, Ligne]> = [
      [ANIMAL, { name: "Castoréum d'essai", latin_name: "Castor probatus", kingdom: "Plantae", material_type: "secretion_animale", olfactive_signature: "cuir, animal", notes: "Référence historique." }],
      [LAMBERT, { name: "Cyprès de Lambert", latin_name: "Cyprès de Lambert", kingdom: "Plantae" }],
      [PROFIL, { name: "Profil VENT / clair", latin_name: "Cannabis sativa (profil terpénique)", kingdom: "Plantae" }],
      [REGNE, { name: "Hinoki d'essai", latin_name: "Chamaecyparis probata", kingdom: "Bornéol" }],
      [REGNE_CHANGE, { name: "Maté d'essai", latin_name: "Ilex probata", kingdom: "Fungi" }],
      [QID_SANS_LIBELLE, { name: "Q93205201", latin_name: "Q93205201", kingdom: "Plantae" }],
      [QID_LIBELLE, { name: "Q9740031", latin_name: "Q9740031", kingdom: "Plantae" }],
      [TABAC, { name: "Tabac d'essai N3D", latin_name: "Nicotiana probata", kingdom: "Plantae" }],
    ];
    for (const [id, val] of plantes) await cloner(conn, "plants", { id, wikidata_qid: null, notes: null, ...val }, ID);
    for (const [i, id] of M.entries()) await cloner(conn, "molecules", { id, name: `N3D molécule ${i}` }, ID);
    // C1 : deux couples, un article, une matière première qui la désigne.
    await inserer(conn, "plant_molecules", { plant_id: ANIMAL, molecule_id: M[0], percentage: 12, source: "essai castoréum", is_signature: 1 });
    await inserer(conn, "plant_molecules", { plant_id: ANIMAL, molecule_id: M[1], percentage_typical: 3, source: "essai castoréum" });
    await cloner(conn, "bibliography_entries", { id: ARTICLE, title: "Article d'essai N3D", doi: null }, ID);
    await inserer(conn, "bibliography_entity_links", { bibliography_id: ARTICLE, entity_type: "plant", entity_id: ANIMAL, link_type: "historical" });
    await cloner(conn, "raw_materials", { id: ANIMAL_RM, material_id: "N3D-ESSAI-RM", name: "Teinture de castoréum d'essai", plant_id: ANIMAL }, ID);
    // C8 : trois couples du tabac, deux d'une source sur la pyrolyse.
    await inserer(conn, "plant_molecules", { plant_id: TABAC, molecule_id: M[0], source: SOURCE_ARTICLE, role: "majeur", notes: null });
    await inserer(conn, "plant_molecules", { plant_id: TABAC, molecule_id: M[1], source: SOURCE_CAPORAL, notes: "phénols" });
    await inserer(conn, "plant_molecules", { plant_id: TABAC, molecule_id: M[2], source: SOURCE_GC, role: "trace" });
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N3d : n3-categories", () => {
  it("--liste dit ce qui sera fait, catégorie par catégorie, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await lancer(conn, false);
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toBe(avant);
      const l = (cat: string, id: number) => r.lignes.find((x: Ligne) => x.categorie === cat && Number(x.fiche) === id);
      expect(l("C1", ANIMAL)).toMatchObject({ etat: "à écrire" });
      expect(l("C4", LAMBERT)).toMatchObject({ etat: "à écrire", apres: "Cupressus macrocarpa" });
      expect(l("C4", PROFIL)).toMatchObject({ etat: "signalée" });
      expect(l("C5", REGNE)).toMatchObject({ etat: "à écrire" });
      expect(l("C5", REGNE_CHANGE)).toMatchObject({ etat: "signalée" });
      expect(l("C6", QID_SANS_LIBELLE)).toMatchObject({ etat: "à écrire", action: "masquer" });
      expect(l("C6", QID_SANS_LIBELLE).motif ?? "").toBe("");
      expect(l("C6", QID_LIBELLE)).toMatchObject({ etat: "à écrire", action: "nommer", apres: "Pin d'essai" });
      // C2 n'est pas ce script : le masquage (n3-masquer) s'en charge.
      expect(r.lignes.some((x: Ligne) => x.categorie === "C2")).toBe(false);
      const parSource = Object.fromEntries(r.fumee.parSource.map((s: Ligne) => [s.source, s.couples]));
      expect(parSource[SOURCE_ARTICLE]).toBe(1);
      expect(parSource[SOURCE_CAPORAL]).toBe(1);
      expect(parSource[SOURCE_GC]).toBeUndefined();
      expect(categories.decrire(r)).toMatch(/Rien n'a été écrit/);
    });
  });

  it("--appliquer : C1 vers les matières, C4, C5, C6, C8 ; tout archivé d'abord", async () => {
    await withMysqlConnection(async conn => {
      const r = await lancer(conn, true);
      expect(r.ecrit).toBe(true);

      // C1 : la matière, sa composition, son article ; la plante retirée ; la matière qui la désignait vidée.
      const rm = (await lignes(conn, "SELECT * FROM raw_materials WHERE material_id = ?", [materialIdDe("plants", ANIMAL)]))[0];
      expect(rm).toMatchObject({ name: "Castoréum d'essai", latin_name: "Castor probatus", category: "matiere_animale", olfactive_family: "animal", olfactive_profile: "cuir, animal" });
      expect(String(rm.notes)).toContain("Référence historique.");
      const compo = await lignes(conn, "SELECT molecule_id, percentage, is_signature FROM raw_material_molecules WHERE raw_material_id = ? ORDER BY molecule_id", [rm.id]);
      expect(compo.map(c => [Number(c.molecule_id), Number(c.percentage), Number(c.is_signature)])).toEqual([
        [M[0], 12, 1],
        [M[1], 3, 0],
      ]);
      expect(await lignes(conn, "SELECT entity_type, entity_id FROM bibliography_entity_links WHERE bibliography_id = ?", [ARTICLE])).toEqual([{ entity_type: "raw_material", entity_id: Number(rm.id) }]);
      expect(await plante(conn, ANIMAL)).toBeUndefined();
      expect((await lignes(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [ANIMAL_RM]))[0].plant_id).toBeNull();
      expect(await lignes(conn, "SELECT * FROM plant_molecules WHERE plant_id = ?", [ANIMAL])).toEqual([]);

      // C4, C5, C6.
      expect((await plante(conn, LAMBERT)).latin_name).toBe("Cupressus macrocarpa");
      expect((await plante(conn, PROFIL)).latin_name).toBe("Cannabis sativa (profil terpénique)");
      expect((await plante(conn, REGNE)).kingdom).toBe("Plantae");
      expect((await plante(conn, REGNE_CHANGE)).kingdom).toBe("Fungi");
      expect((await plante(conn, QID_LIBELLE)).name).toBe("Pin d'essai");
      const masque = await lignes(conn, "SELECT plant_id, raison, origine FROM plantes_masquees WHERE plant_id = ?", [QID_SANS_LIBELLE]);
      expect(masque).toEqual([{ plant_id: QID_SANS_LIBELLE, raison: expect.stringMatching(/^C6 : .*Q93205201.*Pinus × transamericana/), origine: ORIGINE_N3 }]);
      const [a] = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'plants' AND ligne_id = ?", [ORIGINE_N3, REGNE]);
      expect((a.valeurs as Ligne).kingdom).toBe("Bornéol");

      // C8 : deux couples « fumée », notes complétées ; le troisième ne bouge pas.
      const tabac = await lignes(conn, "SELECT molecule_id, role, notes FROM plant_molecules WHERE plant_id = ? ORDER BY molecule_id", [TABAC]);
      expect(tabac).toEqual([
        { molecule_id: M[0], role: "fumée", notes: "dans sa fumée, selon la source" },
        { molecule_id: M[1], role: "fumée", notes: "phénols ; dans sa fumée, selon la source" },
        { molecule_id: M[2], role: "trace", notes: null },
      ]);
      const fumee = await lignes(conn, "SELECT ligne_cle, valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules' AND raison LIKE 'N3d (C8)%'", [ORIGINE_N3]);
      expect(fumee).toHaveLength(2);
      expect(fumee.map(f => (f.valeurs as Ligne).role)).toEqual(expect.arrayContaining(["majeur", null]));
    });
  });

  it("relancé, il n'écrit plus rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await archives(conn);
      const r = await lancer(conn, true);
      expect(r.ecrit).toBe(false);
      expect(r.lignes.filter((l: Ligne) => l.etat === "à écrire" || l.etat === "écrite")).toEqual([]);
      expect(r.fumee).toMatchObject({ aEcrire: 0, ecrits: 0 });
      expect(await archives(conn)).toBe(avant);
    });
  });
});
