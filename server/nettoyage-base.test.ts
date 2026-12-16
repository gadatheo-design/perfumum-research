/**
 * Lot N1, étapes 1, 3, 4 et 5 : le contrôle d'intégrité et les trois scripts
 * de nettoyage (deploy/nettoyage/), sur la base de test.
 *
 * Données inventées, écrites par le test (identifiants à partir de 9 700 001,
 * noms « N1 … ») : aucune donnée réelle. Le test joue ses cas en séquence ;
 * les scripts visent toute la base de test : la recharger ensuite
 * (`pnpm test:db:load`).
 *
 * - --liste n'écrit rien : les comptes de toutes les tables visées sont
 *   identiques avant et après ;
 * - --appliquer archive chaque ligne avant de la retirer, et l'archive la
 *   restitue en entier ;
 * - un second --appliquer ne fait rien ;
 * - les exceptions sont tenues : analytics_events, les molécules gardées de
 *   molecules_recettes, les colonnes à code interne, un identifiant présent
 *   dans bibliography_sources, une référence facultative (signalée) ;
 * - une fiche de test reliée n'est pas retirée, et arrête le script.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as controle from "../deploy/nettoyage/controle-integrite.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as orphelins from "../deploy/nettoyage/n1-orphelins.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as doublons from "../deploy/nettoyage/n1-doublons.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as fichesTest from "../deploy/nettoyage/n1-fiches-test.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { chargerCarte, restituer, ORIGINE } from "../deploy/nettoyage/commun.mjs";

type Ligne = Record<string, unknown>;
const ID = 9_700_000;
const ABSENT = 9_799_000; // aucune fiche n'a ces identifiants

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [r] = await conn.query(sql, params);
  return r as Ligne[];
}

/** Copie une ligne existante de `table`, avec les valeurs données (colonnes uniques remplacées). */
async function cloner(conn: PoolConnection, table: string, valeurs: Ligne): Promise<void> {
  await conn.query("DROP TEMPORARY TABLE IF EXISTS n1_tmp");
  await conn.query(`CREATE TEMPORARY TABLE n1_tmp AS SELECT * FROM \`${table}\` LIMIT 1`);
  const [[{ n }]] = (await conn.query("SELECT COUNT(*) AS n FROM n1_tmp")) as unknown as [[{ n: number }]];
  if (!Number(n)) throw new Error(`table ${table} vide : rien à copier`);
  const uniques = await lignes(
    conn,
    `SELECT DISTINCT s.COLUMN_NAME AS c, c.DATA_TYPE AS d FROM information_schema.STATISTICS s
       JOIN information_schema.COLUMNS c ON c.TABLE_SCHEMA = s.TABLE_SCHEMA AND c.TABLE_NAME = s.TABLE_NAME AND c.COLUMN_NAME = s.COLUMN_NAME
      WHERE s.TABLE_SCHEMA = DATABASE() AND s.TABLE_NAME = ? AND s.NON_UNIQUE = 0`,
    [table]
  );
  const jeton = `n1-${Math.random().toString(36).slice(2, 10)}`;
  const tout: Ligne = {};
  for (const u of uniques) {
    if (String(u.c) in valeurs) continue;
    tout[String(u.c)] = /char|text/.test(String(u.d)) ? `${jeton}-${u.c}` : /int/.test(String(u.d)) ? ID + Math.floor(Math.random() * 90_000) : null;
  }
  Object.assign(tout, valeurs);
  for (const [c, v] of Object.entries(tout)) await conn.query(`UPDATE n1_tmp SET \`${c}\` = ?`, [v]);
  await conn.query(`INSERT INTO \`${table}\` SELECT * FROM n1_tmp`);
  await conn.query("DROP TEMPORARY TABLE n1_tmp");
}

/** Comptes de toutes les tables que la carte vise, plus l'archive. */
async function comptes(conn: PoolConnection): Promise<Record<string, number>> {
  const carte = chargerCarte();
  const tables = new Set<string>(["archive_valeurs", ...Object.keys(carte.cibles)]);
  for (const r of carte.references) tables.add(r.table);
  for (const d of carte.doublons) tables.add(d.table);
  const existantes = new Set(
    (await lignes(conn, "SELECT TABLE_NAME AS t FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE()")).map(l => String(l.t))
  );
  const sortie: Record<string, number> = {};
  for (const t of [...tables].sort()) {
    if (!existantes.has(t)) continue;
    sortie[t] = Number((await lignes(conn, `SELECT COUNT(*) AS n FROM \`${t}\``))[0].n);
  }
  return sortie;
}

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    for (const [t, c] of [
      ["molecules_recettes", "id"],
      ["data_quality_remediation_cases", "id"],
      ["bibliography_entries", "id"],
      ["citations", "id"],
      ["bibliography_entity_links", "id"],
      ["analytics_events", "id"],
      ["lost_molecules", "id"],
      ["chemotypes", "id"],
      ["molecule_synergies", "id"],
      ["raw_material_molecules", "id"],
      ["plant_molecules", "plant_id"],
      ["bibliography_sources", "id"],
      ["molecules", "id"],
      ["plants", "id"],
      ["raw_materials", "id"],
    ]) {
      await conn.query(`DELETE FROM \`${t}\` WHERE \`${c}\` BETWEEN ? AND ?`, [ID, ABSENT + 999]);
    }
    await conn.query("DELETE FROM molecule_recettes WHERE moleculeId BETWEEN ? AND ?", [ID, ABSENT + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const M1 = ID + 1; // molécules témoins (existent)
const M2 = ID + 2;
const P_TEST = ID + 11; // « Test Plant N1 », sans lien
const P_TEST_RELIEE = ID + 12; // « N1 var test », reliée par plant_molecules
const P_OK = ID + 13;
const MOL_TEST = ID + 21; // « test »
const MP_TEST = ID + 31; // « Test matière N1 »
const CAS_TEST = ID + 191; // cas de qualité sur P_TEST, seule ligne qui la désigne
const ARTICLE_TEST = ID + 192; // article « … Triangle test »

const originaux: Record<string, Ligne> = {};

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const recette = Number((await lignes(conn, "SELECT id FROM recettes ORDER BY id LIMIT 1"))[0].id);
    // Fiches témoins et fiches de test.
    await cloner(conn, "molecules", { id: M1, name: "N1 molécule témoin un" });
    await cloner(conn, "molecules", { id: M2, name: "N1 molécule témoin deux" });
    await cloner(conn, "molecules", { id: MOL_TEST, name: "test" });
    await cloner(conn, "plants", { id: P_TEST, name: "Test Plant N1" });
    await cloner(conn, "plants", { id: P_TEST_RELIEE, name: "N1 var test" });
    await cloner(conn, "plants", { id: P_OK, name: "N1 plante témoin" });
    await cloner(conn, "raw_materials", { id: MP_TEST, name: "Test matière N1", plant_id: null, terroir_id: null });
    await cloner(conn, "plant_molecules", { plant_id: P_TEST_RELIEE, molecule_id: M1 });
    // Compléments N2 (16.12) : un cas de qualité sur une fiche de test ne l'arrête pas ;
    // un article au titre scientifique qui contient « test » n'est pas une fiche de test.
    await cloner(conn, "data_quality_remediation_cases", {
      id: CAS_TEST, case_type: "n1_essai", entity_type: "plant", entity_id: P_TEST, group_key: "n1:essai", status: "open",
    });
    await cloner(conn, "bibliography_entries", { id: ARTICLE_TEST, title: "N1 sensory Triangle test" });

    // Orphelins à retirer.
    await cloner(conn, "molecules_recettes", { id: ID + 101, molecule_id: ABSENT + 1, recette_id: recette, notes: "N1 orphelin" });
    await cloner(conn, "citations", { id: ID + 111, entity_type: "molecule", entity_id: ABSENT + 2, citation_text: "N1 citation orpheline" });
    await cloner(conn, "bibliography_entity_links", { id: ID + 121, entity_type: "plant", entity_id: ABSENT + 3, bibliography_id: 1 });
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    await conn.query("INSERT INTO molecule_recettes (moleculeId, recetteId) VALUES (?, ?)", [ABSENT + 4, recette]);
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");

    // Orphelins à garder.
    await cloner(conn, "molecules_recettes", { id: ID + 102, molecule_id: 810043, recette_id: recette, notes: "N1 gardée : nomme une molécule" });
    await cloner(conn, "citations", { id: ID + 112, entity_type: "prototype", entity_id: ABSENT + 5, citation_text: "N1 type hors carte" });
    await cloner(conn, "bibliography_sources", { id: ABSENT + 500, title: "N1 source" });
    await cloner(conn, "bibliography_entity_links", { id: ID + 122, entity_type: "molecule", entity_id: M1, bibliography_id: ABSENT + 500 });
    await cloner(conn, "analytics_events", { id: ID + 131, entity_type: "molecule", entity_id: ABSENT + 6 });
    await cloner(conn, "lost_molecules", { id: ID + 141, molecule_id: "mol-n1-essai", linked_molecule_id: ABSENT + 7 });
    await cloner(conn, "chemotypes", { id: ID + 151, plant_id: ABSENT + 8, dominant_molecule_id: null });

    // Doublons exacts.
    await cloner(conn, "citations", { id: ID + 161, entity_type: "molecule", entity_id: M1, format: "apa", citation_text: "N1 citation en double" });
    await cloner(conn, "citations", { id: ID + 162, entity_type: "molecule", entity_id: M1, format: "apa", citation_text: "N1 citation en double" });
    await cloner(conn, "molecule_synergies", { id: ID + 171, molecule1_id: M1, molecule2_id: M2, description: "N1 a-b" });
    await cloner(conn, "molecule_synergies", { id: ID + 172, molecule1_id: M2, molecule2_id: M1, description: "N1 b-a" });
    await cloner(conn, "raw_material_molecules", { id: ID + 181, raw_material_id: 1, molecule_id: M2, percentage: 1.5 });
    await cloner(conn, "raw_material_molecules", { id: ID + 182, raw_material_id: 1, molecule_id: M2, percentage: 1.5 });

    for (const [t, id] of [["citations", ID + 111], ["molecules_recettes", ID + 101], ["citations", ID + 162]] as const) {
      originaux[`${t}.${id}`] = (await lignes(conn, `SELECT * FROM \`${t}\` WHERE id = ?`, [id]))[0];
    }
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N1 sur la base de test", () => {
  it("le contrôle d'intégrité voit les orphelins, les doublons et les fiches de test, et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const r = await controle.executer(conn);
      expect(await comptes(conn)).toEqual(avant);
      const ref = (t: string, c: string, type: string | null = null) =>
        r.references.find((x: Ligne) => x.table === t && x.colonne === c && (x.type ?? null) === type);
      expect(ref("molecules_recettes", "molecule_id").orphelines).toBeGreaterThanOrEqual(2);
      expect(ref("molecules_recettes", "molecule_id").gardees).toBeGreaterThanOrEqual(1);
      expect(ref("citations", "entity_id", "molecule").orphelines).toBeGreaterThanOrEqual(1);
      expect(ref("bibliography_entity_links", "entity_id", "plant").orphelines).toBeGreaterThanOrEqual(1);
      expect(ref("chemotypes", "plant_id").action).toBe("signaler");
      expect(r.aPart.some((x: Ligne) => x.table === "analytics_events" && Number(x.orphelines) >= 1)).toBe(true);
      expect(r.doublons.find((d: Ligne) => d.table === "molecule_synergies").enTrop).toBeGreaterThanOrEqual(1);
      const fiches = r.fichesDeTest.map((f: Ligne) => `${f.table}.${f.id}`);
      expect(fiches).toEqual(expect.arrayContaining([`plants.${P_TEST}`, `plants.${P_TEST_RELIEE}`, `molecules.${MOL_TEST}`, `raw_materials.${MP_TEST}`]));
      expect(fiches).not.toContain(`plants.${P_OK}`);
      expect(fiches).not.toContain(`bibliography_entries.${ARTICLE_TEST}`);
      expect(r.fichesDeTest.some((f: Ligne) => f.table === "bibliography_entries")).toBe(false);
      expect(controle.decrire(r)).toContain("Rien n'a été écrit.");
    });
  });

  it("--liste n'écrit rien, pour chacun des trois scripts", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const o = await orphelins.executer(conn, { appliquer: false });
      const d = await doublons.executer(conn, { appliquer: false });
      const f = await fichesTest.executer(conn, { appliquer: false });
      expect(await comptes(conn)).toEqual(avant);
      expect(o.ecrit).toBe(false);
      expect(o.aRetirer).toBeGreaterThanOrEqual(4);
      expect(d.aRetirer).toBeGreaterThanOrEqual(3);
      expect(f.fiches.length).toBeGreaterThanOrEqual(4);
      expect(f.bloquantes.map((b: Ligne) => b.id)).toContain(P_TEST_RELIEE);
      for (const s of [orphelins.decrire(o), doublons.decrire(d), fichesTest.decrire(f)]) expect(s).toContain("Rien n'a été écrit");
    });
  });

  it("orphelins --appliquer : archive chaque ligne, puis la retire ; les exceptions restent", async () => {
    await withMysqlConnection(async conn => {
      const r = await orphelins.executer(conn, { appliquer: true });
      expect(r.ecrit).toBe(true);
      expect(r.retirees).toBe(r.archivees);
      expect(r.retirees).toBeGreaterThanOrEqual(4);
      // Retirées.
      expect(await existe(conn, "SELECT 1 FROM molecules_recettes WHERE id = ?", [ID + 101])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM citations WHERE id = ?", [ID + 111])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM bibliography_entity_links WHERE id = ?", [ID + 121])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM molecule_recettes WHERE moleculeId = ?", [ABSENT + 4])).toBe(false);
      // Gardées.
      for (const [t, id] of [
        ["molecules_recettes", ID + 102],
        ["citations", ID + 112],
        ["bibliography_entity_links", ID + 122],
        ["analytics_events", ID + 131],
        ["lost_molecules", ID + 141],
        ["chemotypes", ID + 151],
      ] as const) {
        expect(await existe(conn, `SELECT 1 FROM \`${t}\` WHERE id = ?`, [id]), `${t} ${id}`).toBe(true);
      }
      // Archivées en entier.
      const archive = await lignes(conn, "SELECT * FROM archive_valeurs WHERE origine = ? AND table_nom = 'citations' AND ligne_id = ?", [ORIGINE, ID + 111]);
      expect(archive).toHaveLength(1);
      expect(String(archive[0].raison)).toMatch(/^orphelin : entity_type = 'molecule' : entity_id → molecules absente/);
      const sansId = await lignes(conn, "SELECT * FROM archive_valeurs WHERE origine = ? AND table_nom = 'molecule_recettes'", [ORIGINE]);
      expect(sansId).toHaveLength(1);
      expect(sansId[0].ligne_id).toBeNull();
      const valeurs = (typeof sansId[0].valeurs === "string" ? JSON.parse(sansId[0].valeurs) : sansId[0].valeurs) as Ligne;
      expect(JSON.parse(String(sansId[0].ligne_cle))).toEqual({ moleculeId: ABSENT + 4, recetteId: valeurs.recetteId });
    });
  });

  it("l'archive restitue une ligne retirée en entier", async () => {
    await withMysqlConnection(async conn => {
      for (const [t, id] of [["citations", ID + 111], ["molecules_recettes", ID + 101]] as const) {
        const [a] = await lignes(conn, "SELECT id FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND ligne_id = ?", [ORIGINE, t, id]);
        await restituer(conn, a.id);
        const [remise] = await lignes(conn, `SELECT * FROM \`${t}\` WHERE id = ?`, [id]);
        expect(originaux[`${t}.${id}`], `${t} ${id}`).toBeDefined();
        expect(remise, `${t} ${id}`).toEqual(originaux[`${t}.${id}`]);
      }
    });
  });

  it("un second --appliquer ne fait rien de plus (après restitution, il retire de nouveau, une fois)", async () => {
    await withMysqlConnection(async conn => {
      const premier = await orphelins.executer(conn, { appliquer: true });
      expect(premier.retirees).toBe(2); // les deux lignes restituées
      const second = await orphelins.executer(conn, { appliquer: true });
      expect(second.retirees).toBe(0);
      expect(second.archivees).toBe(0);
    });
  });

  it("doublons --appliquer : garde le plus petit id, signale ce qui diffère hors de la clé ; rejoué, ne fait rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await doublons.executer(conn, { appliquer: true });
      expect(r.retirees).toBe(r.archivees);
      expect(await existe(conn, "SELECT 1 FROM citations WHERE id = ?", [ID + 161])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM citations WHERE id = ?", [ID + 162])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM molecule_synergies WHERE id = ?", [ID + 171])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM molecule_synergies WHERE id = ?", [ID + 172])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM raw_material_molecules WHERE id = ?", [ID + 182])).toBe(false);
      const synergies = r.tables.find((t: Ligne) => t.table === "molecule_synergies");
      expect(synergies.differents.some((g: Ligne) => g.garde === ID + 171)).toBe(true);
      expect(doublons.decrire(r)).toMatch(/diffèrent hors de la clé/);
      const [a] = await lignes(conn, "SELECT raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'citations' AND ligne_id = ?", [ORIGINE, ID + 162]);
      expect(String(a.raison)).toContain(`doublon exact de la ligne ${ID + 161}`);
      const second = await doublons.executer(conn, { appliquer: true });
      expect(second.retirees).toBe(0);
    });
  });

  it("fiches de test : une fiche reliée arrête le script sans rien retirer", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const r = await fichesTest.executer(conn, { appliquer: true });
      expect(r.arrete).toBe(true);
      expect(r.ecrit).toBe(false);
      expect(r.bloquantes.map((b: Ligne) => b.id)).toEqual([P_TEST_RELIEE]);
      expect(r.cas.map((c: Ligne) => c.id)).toEqual([P_TEST]);
      expect(await comptes(conn)).toEqual(avant);
      expect(fichesTest.decrire(r)).toMatch(/arrêt/i);
    });
  });

  it("fiches de test : sans lien, elles sont archivées puis retirées ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      await conn.query("DELETE FROM plant_molecules WHERE plant_id = ?", [P_TEST_RELIEE]);
      const r = await fichesTest.executer(conn, { appliquer: true });
      expect(r.arrete).toBe(false);
      for (const [t, id] of [["plants", P_TEST], ["plants", P_TEST_RELIEE], ["molecules", MOL_TEST], ["raw_materials", MP_TEST]] as const) {
        expect(await existe(conn, `SELECT 1 FROM \`${t}\` WHERE id = ?`, [id]), `${t} ${id}`).toBe(false);
        expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND ligne_id = ?", [ORIGINE, t, id])).toBe(true);
      }
      expect(await existe(conn, "SELECT 1 FROM plants WHERE id = ?", [P_OK])).toBe(true);
      // Le cas de qualité qui désignait seul P_TEST est archivé, puis retiré avec elle.
      expect(await existe(conn, "SELECT 1 FROM data_quality_remediation_cases WHERE id = ?", [CAS_TEST])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'data_quality_remediation_cases' AND ligne_id = ?", [ORIGINE, CAS_TEST])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM bibliography_entries WHERE id = ?", [ARTICLE_TEST])).toBe(true);
      const second = await fichesTest.executer(conn, { appliquer: true });
      expect(second.retirees).toBe(0);
    });
  });
});
