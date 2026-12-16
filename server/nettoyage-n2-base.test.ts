/**
 * Lot N2, étape 1 : le moteur de fusion et de suppression
 * (deploy/nettoyage/fusionner.mjs), sur la base de test.
 *
 * Données inventées, écrites par le test (identifiants à partir de 9 800 001,
 * noms « N2 … ») : aucune donnée réelle. Les cas se jouent en séquence.
 *
 * - chaque genre de référence est redirigé : clé simple (plant_molecules,
 *   raw_materials), lien à type (bibliography_entity_links, enonces,
 *   litterature_liens), identifiants en texte (research_entries) ;
 * - les conflits de clé unique sont réglés : la ligne existante reste,
 *   complétée, la ligne redirigée est archivée puis retirée ; une paire
 *   (a,b)/(b,a) et une paire qui deviendrait (g,g) aussi ;
 * - les champs vides de la fiche gardée sont complétés, sans rien écraser ;
 *   un identifiant externe différent est noté ;
 * - les journaux ne bougent pas ; le cas de qualité réglé est fermé ;
 * - --liste n'écrit rien ; un second passage ne fait rien ; une fiche
 *   absente est refusée et signalée ;
 * - l'archive restitue tout ;
 * - la suppression retire les liens et reporte (ou vide) les références
 *   des fiches à part entière.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
import { suivreFusions } from "./_core/fichesAbsorbees";
// @ts-expect-error — module .mjs sans déclarations de types
import { fusionner, supprimer, ORIGINE_N2 } from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { restituer } from "../deploy/nettoyage/commun.mjs";

const ID = 9_800_000;
const ABSENT = 9_899_000;

const MG = ID + 1; // molécule gardée
const MA = ID + 2; // molécule absorbée
const MX = ID + 3; // molécule témoin
const P1 = ID + 11;
const P2 = ID + 12;
const PG = ID + 13; // plante gardée
const PA = ID + 14; // plante absorbée
const PDEL = ID + 15; // plante supprimée, avec report
const PREP = ID + 16; // fiche de report
const PDEL2 = ID + 17; // plante supprimée, sans report
const BIB = ID + 21;
const BIBG = ID + 22; // article gardé
const BIBA = ID + 23; // article absorbé, dont l'identifiant existe aussi dans bibliography_sources

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;
const une = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params))[0];

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ? OR molecule_id BETWEEN ? AND ?", [ID, ABSENT + 999, ID, ABSENT + 999]);
    for (const t of [
      "bibliography_entity_links",
      "molecule_synergies",
      "research_entries",
      "enonces",
      "litterature_liens",
      "litterature_lots",
      "analytics_events",
      "modification_history",
      "descriptor_link_audit_log",
      "data_quality_remediation_cases",
      "bibliography_sources",
      "raw_materials",
      "bibliography_entries",
      "molecules",
      "plants",
    ]) {
      await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ABSENT + 999]);
    }
    await conn.query("DELETE FROM fusions WHERE absorbe_id BETWEEN ? AND ?", [ID, ABSENT + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

/** Les lignes que le test a écrites, table par table : ce que --liste ne doit pas changer. */
async function etat(conn: PoolConnection): Promise<Record<string, Ligne[]>> {
  const sortie: Record<string, Ligne[]> = {};
  sortie.plant_molecules = await lignes(conn, "SELECT * FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id, molecule_id", [ID, ABSENT]);
  for (const t of ["molecules", "plants", "bibliography_entity_links", "molecule_synergies", "research_entries", "enonces", "litterature_liens", "analytics_events", "data_quality_remediation_cases", "raw_materials"]) {
    sortie[t] = await lignes(conn, `SELECT * FROM \`${t}\` WHERE id BETWEEN ? AND ? ORDER BY id`, [ID, ABSENT]);
  }
  sortie.archive = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
  sortie.fusions = await lignes(conn, "SELECT COUNT(*) AS n FROM fusions");
  return sortie;
}

const avantFusion: Record<string, Ligne> = {};

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const radar50 = { radar_earthiness: 50, radar_freshness: 50, radar_intensity: 50, radar_spiciness: 50, radar_sweetness: 50, radar_warmth: 50 };
    await cloner(conn, "molecules", { id: MG, name: "N2 molécule gardée", formula: null, notes: null, pubchem_cid: "111", cas_number: "N2-CAS-1", ...radar50 });
    await cloner(conn, "molecules", {
      id: MA, name: "N2 molécule absorbée", formula: "C10H16", notes: "N2 note de l'absorbée", pubchem_cid: "222", cas_number: "N2-CAS-1",
      ...radar50, radar_warmth: 80,
    });
    await cloner(conn, "molecules", { id: MX, name: "N2 molécule témoin" });
    for (const [id, name] of [[P1, "N2 plante un"], [P2, "N2 plante deux"], [PG, "N2 plante gardée"], [PA, "N2 plante absorbée"], [PDEL, "N2 plante supprimée"], [PREP, "N2 plante de report"], [PDEL2, "N2 plante supprimée sans report"]] as const) {
      await cloner(conn, "plants", { id, name, family: id === PA ? "N2 famille" : null, wikidata_qid: id === PG ? "Q1" : id === PA ? "Q2" : null });
    }
    await cloner(conn, "bibliography_entries", { id: BIB, title: "N2 article" });

    // Clés simples.
    await cloner(conn, "plant_molecules", { plant_id: P1, molecule_id: MA, percentage: 2.5, source: "N2 a", notes: "N2 note a" });
    await cloner(conn, "plant_molecules", { plant_id: P1, molecule_id: MG, percentage: null, source: "N2 g", notes: null });
    await cloner(conn, "plant_molecules", { plant_id: P2, molecule_id: MA, percentage: 1, source: "N2 a2" });
    await cloner(conn, "plant_molecules", { plant_id: PA, molecule_id: MX, percentage: 3, source: "N2 pa" });
    await cloner(conn, "plant_molecules", { plant_id: PG, molecule_id: MX, percentage: null, source: "N2 pg" });
    await cloner(conn, "plant_molecules", { plant_id: PDEL, molecule_id: MX, percentage: 4, source: "N2 del" });
    await cloner(conn, "raw_materials", { id: ID + 101, name: "N2 matière de PA", plant_id: PA, terroir_id: null });
    await cloner(conn, "raw_materials", { id: ID + 102, name: "N2 matière de PDEL", plant_id: PDEL, terroir_id: null });
    await cloner(conn, "raw_materials", { id: ID + 103, name: "N2 matière de PDEL2", plant_id: PDEL2, terroir_id: null });

    // Liens à type.
    await cloner(conn, "bibliography_entity_links", { id: ID + 31, bibliography_id: BIB, entity_type: "molecule", entity_id: MA, notes: "N2 lien a" });
    await cloner(conn, "bibliography_entity_links", { id: ID + 32, bibliography_id: BIB, entity_type: "molecule", entity_id: MG, notes: null });
    await cloner(conn, "molecule_synergies", { id: ID + 41, molecule1_id: MA, molecule2_id: MX, description: "N2 a-x" });
    await cloner(conn, "molecule_synergies", { id: ID + 42, molecule1_id: MX, molecule2_id: MG, description: "N2 x-g" });
    await cloner(conn, "molecule_synergies", { id: ID + 43, molecule1_id: MA, molecule2_id: MG, description: "N2 a-g" });
    await conn.query(
      `INSERT INTO enonces (id, cle, assertion, methode, sujet_type, sujet_ref_id, objet_type, objet_ref_id)
       VALUES (?, 'n2-e1', 'N2 énoncé sur la molécule', 'test', 'Molécule', ?, 'Taxon', ?),
              (?, 'n2-e2', 'N2 énoncé sur la plante supprimée', 'test', 'Taxon', ?, NULL, NULL)`,
      [ID + 61, MA, P1, ID + 62, PDEL]
    );
    await conn.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-n2', 'fini')", [ID + 70]);
    await conn.query(
      `INSERT INTO litterature_liens (id, entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, lot_id, plant_id, molecule_id)
       VALUES (?, 'couple', ?, ?, ?, 'A', 'test', 'mentionne', 'automatique', ?, ?, ?),
              (?, 'molecule', ?, 0, ?, 'A', 'test', 'mentionne', 'automatique', ?, NULL, NULL)`,
      [ID + 71, P1, MA, BIB, ID + 70, P1, MA, ID + 72, MA, BIB, ID + 70]
    );
    await cloner(conn, "analytics_events", { id: ID + 81, entity_type: "molecule", entity_id: MA });
    // Compléments N2 (16.12) : les trois journaux gardent l'identifiant d'origine.
    await conn.query(
      "INSERT INTO modification_history (id, user_id, entity_type, entity_id, operation, description) VALUES (?, 1, 'molecule', ?, 'update', 'N2 journal')",
      [ID + 82, MA]
    );
    await conn.query(
      `INSERT INTO descriptor_link_audit_log (id, link_type, link_id, descriptor_id, archived_target_id, target_entity_id, target_entity_name, actor_user_id)
       VALUES (?, 'molecule', 1, 'n2-desc', ?, ?, 'N2 journal', 1)`,
      [ID + 83, MA, MA]
    );
    await cloner(conn, "data_quality_remediation_cases", {
      id: ID + 91, case_type: "cas_conflict", entity_type: "molecule", entity_id: MA, group_key: "cas:N2-CAS-1", status: "open",
    });

    // Identifiants en texte.
    await cloner(conn, "research_entries", { id: ID + 51, linked_molecule_ids: JSON.stringify([MA, MG, 5]) });

    avantFusion.MG = await une(conn, "SELECT * FROM molecules WHERE id = ?", [MG]);
    avantFusion.MA = await une(conn, "SELECT * FROM molecules WHERE id = ?", [MA]);
    avantFusion.lienA = await une(conn, "SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [P1, MA]);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2 : le moteur de fusion sur la base de test", () => {
  it("--liste n'écrit rien et dit, table par table, ce qui serait redirigé", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await fusionner(conn, { table: "molecules", garde: MG, absorbe: MA, raison: "N2 test", appliquer: false });
      expect(await etat(conn)).toEqual(avant);
      expect(r.etat).toBe("a-faire");
      const ref = (t: string) => r.references.filter((x: Ligne) => x.table === t);
      expect(ref("plant_molecules").reduce((s: number, x: Ligne) => s + Number(x.lignes), 0)).toBe(2);
      expect(ref("plant_molecules").reduce((s: number, x: Ligne) => s + Number(x.conflits), 0)).toBe(1);
      expect(ref("bibliography_entity_links")).toHaveLength(1);
      expect(ref("enonces").length).toBeGreaterThanOrEqual(1);
      expect(ref("research_entries")).toHaveLength(1);
      expect(ref("analytics_events")).toHaveLength(0);
      expect(r.champs).toEqual(expect.arrayContaining(["formula", "notes", "radar_warmth"]));
      expect(r.identifiantsDifferents.map((d: Ligne) => d.colonne)).toContain("pubchem_cid");
    });
  });

  it("une fiche absente est refusée et signalée, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await fusionner(conn, { table: "molecules", garde: MG, absorbe: ABSENT + 1, raison: "N2 test", appliquer: true });
      expect(r.etat).toBe("refusee");
      expect(r.motif).toMatch(/absente/);
      expect(await etat(conn)).toEqual(avant);
      const s = await supprimer(conn, { table: "plants", id: ABSENT + 2, report: null, raison: "N2 test", appliquer: true });
      expect(s.etat).toBe("refusee");
    });
  });

  it("--appliquer redirige chaque genre de référence, règle les conflits, complète sans écraser", async () => {
    await withMysqlConnection(async conn => {
      const r = await fusionner(conn, { table: "molecules", garde: MG, absorbe: MA, raison: "N2 test", appliquer: true });
      expect(r.etat).toBe("faite");
      expect(await existe(conn, "SELECT 1 FROM molecules WHERE id = ?", [MA])).toBe(false);

      // Fiche gardée : complétée, rien d'écrasé.
      const g = await une(conn, "SELECT * FROM molecules WHERE id = ?", [MG]);
      expect(g.name).toBe("N2 molécule gardée");
      expect(g.formula).toBe("C10H16");
      expect(g.notes).toBe("N2 note de l'absorbée");
      expect(String(g.pubchem_cid)).toBe("111");
      expect(Number(g.radar_warmth)).toBe(80);
      expect(Number(g.radar_freshness)).toBe(50);

      // Clé simple : un conflit (P1), une redirection (P2).
      const p1 = await lignes(conn, "SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id IN (?, ?)", [P1, MA, MG]);
      expect(p1).toHaveLength(1);
      expect(p1[0].molecule_id).toBe(MG);
      expect(p1[0].source).toBe("N2 g");
      expect(Number(p1[0].percentage)).toBe(2.5);
      expect(p1[0].notes).toBe("N2 note a");
      expect(await existe(conn, "SELECT 1 FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [P2, MG])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM plant_molecules WHERE molecule_id = ?", [MA])).toBe(false);

      // Lien à type : conflit réglé, ligne existante complétée.
      expect(await existe(conn, "SELECT 1 FROM bibliography_entity_links WHERE id = ?", [ID + 31])).toBe(false);
      expect((await une(conn, "SELECT notes FROM bibliography_entity_links WHERE id = ?", [ID + 32])).notes).toBe("N2 lien a");

      // Paires : (a,x) devient (g,x), doublon de (x,g) ; (a,g) deviendrait (g,g).
      expect(await existe(conn, "SELECT 1 FROM molecule_synergies WHERE id = ?", [ID + 42])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM molecule_synergies WHERE id IN (?, ?)", [ID + 41, ID + 43])).toBe(false);

      // Tables des lots L2 et L3.
      expect((await une(conn, "SELECT sujet_ref_id FROM enonces WHERE id = ?", [ID + 61])).sujet_ref_id).toBe(MG);
      const couple = await une(conn, "SELECT entite_id2, molecule_id FROM litterature_liens WHERE id = ?", [ID + 71]);
      expect(couple.entite_id2).toBe(MG);
      expect(couple.molecule_id).toBe(MG);
      expect((await une(conn, "SELECT entite_id FROM litterature_liens WHERE id = ?", [ID + 72])).entite_id).toBe(MG);

      // Texte : identifiant remplacé, doublon retiré, le reste gardé.
      const re = await une(conn, "SELECT linked_molecule_ids AS v FROM research_entries WHERE id = ?", [ID + 51]);
      expect(typeof re.v === "string" ? JSON.parse(re.v) : re.v).toEqual([MG, 5]);

      // Journal intact ; cas de qualité fermé.
      expect((await une(conn, "SELECT entity_id FROM analytics_events WHERE id = ?", [ID + 81])).entity_id).toBe(MA);
      expect((await une(conn, "SELECT entity_id FROM modification_history WHERE id = ?", [ID + 82])).entity_id).toBe(MA);
      const audit = await une(conn, "SELECT archived_target_id, target_entity_id FROM descriptor_link_audit_log WHERE id = ?", [ID + 83]);
      expect([audit.archived_target_id, audit.target_entity_id]).toEqual([MA, MA]);
      const cas = await une(conn, "SELECT status, entity_id FROM data_quality_remediation_cases WHERE id = ?", [ID + 91]);
      expect(cas.status).toBe("accepted");
      expect(cas.entity_id).toBe(MG);

      // La fusion est écrite, avec l'identifiant externe différent.
      const f = await une(conn, "SELECT * FROM fusions WHERE table_nom = 'molecules' AND absorbe_id = ?", [MA]);
      expect(f.garde_id).toBe(MG);
      expect(f.origine).toBe(ORIGINE_N2);
      expect(String(f.raison)).toMatch(/pubchem_cid/);
    });
  });

  it("la page de la fiche absorbée sait où aller : la lecture de fusions", async () => {
    expect(await suivreFusions("molecules", MA)).toBe(MG);
    expect(await suivreFusions("molecules", MG)).toBeNull();
    expect(await suivreFusions("plants", MA)).toBeNull();
  });

  it("un second passage ne fait rien de plus", async () => {
    await withMysqlConnection(async conn => {
      const avant = await etat(conn);
      const r = await fusionner(conn, { table: "molecules", garde: MG, absorbe: MA, raison: "N2 test", appliquer: true });
      expect(r.etat).toBe("deja-faite");
      expect(await etat(conn)).toEqual(avant);
    });
  });

  it("l'archive restitue tout : les deux fiches, et la ligne retirée", async () => {
    await withMysqlConnection(async conn => {
      const archives = await lignes(conn, "SELECT id, table_nom, ligne_id, ligne_cle, valeurs FROM archive_valeurs WHERE origine = ? ORDER BY id", [ORIGINE_N2]);
      const valeurs = (a: Ligne) => (typeof a.valeurs === "string" ? JSON.parse(a.valeurs) : a.valeurs) as Ligne;
      const de = (t: string, id: number) => archives.find(a => a.table_nom === t && a.ligne_id === id)!;
      expect(de("molecules", MA)).toBeDefined();
      expect(de("molecules", MG)).toBeDefined();
      const cle = archives.filter(a => a.table_nom === "plant_molecules").map(a => JSON.parse(String(a.ligne_cle)));
      expect(cle).toEqual(expect.arrayContaining([{ plant_id: P1, molecule_id: MA }]));
      expect(valeurs(de("molecule_synergies", ID + 43)).description).toBe("N2 a-g");

      // La fiche gardée revient à son état d'avant la fusion ; l'absorbée revient.
      await restituer(conn, de("molecules", MG).id, { remplacer: true });
      await restituer(conn, de("molecules", MA).id);
      expect(await une(conn, "SELECT * FROM molecules WHERE id = ?", [MG])).toEqual(avantFusion.MG);
      expect(await une(conn, "SELECT * FROM molecules WHERE id = ?", [MA])).toEqual(avantFusion.MA);
      const archiveLien = archives.find(a => a.table_nom === "plant_molecules" && JSON.parse(String(a.ligne_cle)).molecule_id === MA && JSON.parse(String(a.ligne_cle)).plant_id === P1)!;
      await restituer(conn, archiveLien.id);
      expect(await une(conn, "SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [P1, MA])).toEqual(avantFusion.lienA);
    });
  });

  it("fusion de plantes : couple en conflit réglé, matière redirigée, QID différent noté", async () => {
    await withMysqlConnection(async conn => {
      const r = await fusionner(conn, { table: "plants", garde: PG, absorbe: PA, raison: "N2 test plantes", appliquer: true });
      expect(r.etat).toBe("faite");
      const pg = await lignes(conn, "SELECT * FROM plant_molecules WHERE molecule_id = ? AND plant_id IN (?, ?)", [MX, PG, PA]);
      expect(pg).toHaveLength(1);
      expect(Number(pg[0].percentage)).toBe(3);
      expect(pg[0].source).toBe("N2 pg");
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [ID + 101])).plant_id).toBe(PG);
      const plante = await une(conn, "SELECT family, wikidata_qid FROM plants WHERE id = ?", [PG]);
      expect(plante.family).toBe("N2 famille");
      expect(plante.wikidata_qid).toBe("Q1");
      expect(r.identifiantsDifferents).toEqual([{ colonne: "wikidata_qid", garde: "Q1", absorbe: "Q2" }]);
    });
  });

  it("suppression : les liens sont archivés puis retirés, les fiches à part entière reportées ou vidées", async () => {
    await withMysqlConnection(async conn => {
      const liste = await supprimer(conn, { table: "plants", id: PDEL, report: PREP, raison: "N2 test suppression", appliquer: false });
      expect(liste.etat).toBe("a-faire");
      expect(await existe(conn, "SELECT 1 FROM plants WHERE id = ?", [PDEL])).toBe(true);

      const r = await supprimer(conn, { table: "plants", id: PDEL, report: PREP, raison: "N2 test suppression", appliquer: true });
      expect(r.etat).toBe("faite");
      expect(await existe(conn, "SELECT 1 FROM plants WHERE id = ?", [PDEL])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM plant_molecules WHERE plant_id = ?", [PDEL])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM plant_molecules WHERE plant_id = ?", [PREP])).toBe(false); // un lien n'est pas reporté
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [ID + 102])).plant_id).toBe(PREP);
      expect((await une(conn, "SELECT sujet_ref_id FROM enonces WHERE id = ?", [ID + 62])).sujet_ref_id).toBe(PREP);
      expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'plants' AND ligne_id = ?", [ORIGINE_N2, PDEL])).toBe(true);
      expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'raw_materials' AND ligne_id = ?", [ORIGINE_N2, ID + 102])).toBe(true);

      const sans = await supprimer(conn, { table: "plants", id: PDEL2, report: null, raison: "N2 test suppression", appliquer: true });
      expect(sans.etat).toBe("faite");
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [ID + 103])).plant_id).toBeNull();

      const encore = await supprimer(conn, { table: "plants", id: PDEL, report: PREP, raison: "N2 test suppression", appliquer: true });
      expect(encore.etat).toBe("deja-faite");
    });
  });

  it("fusion d'articles : un lien dont l'identifiant existe dans bibliography_sources n'est jamais redirigé (compléments N2)", async () => {
    await withMysqlConnection(async conn => {
      await cloner(conn, "bibliography_entries", { id: BIBG, title: "N2 article gardé" });
      await cloner(conn, "bibliography_entries", { id: BIBA, title: "N2 article absorbé" });
      await conn.query("INSERT INTO bibliography_sources (id, source_type, title) VALUES (?, 'other', 'N2 source')", [BIBA]);
      await cloner(conn, "bibliography_entity_links", { id: ID + 33, bibliography_id: BIBA, entity_type: "molecule", entity_id: MX, notes: "N2 lien de source" });

      const liste = await fusionner(conn, { table: "bibliography_entries", garde: BIBG, absorbe: BIBA, raison: "N2 test articles", appliquer: false });
      expect(liste.etat).toBe("a-faire");
      expect(liste.liensSources).toEqual({ table: "bibliography_entity_links", colonne: "bibliography_id", lignes: 1 });
      expect(liste.references.some((b: { table: string }) => b.table === "bibliography_entity_links")).toBe(false);

      const r = await fusionner(conn, { table: "bibliography_entries", garde: BIBG, absorbe: BIBA, raison: "N2 test articles", appliquer: true });
      expect(r.etat).toBe("faite");
      expect((await une(conn, "SELECT bibliography_id FROM bibliography_entity_links WHERE id = ?", [ID + 33])).bibliography_id).toBe(BIBA);
      expect(await existe(conn, "SELECT 1 FROM bibliography_entries WHERE id = ?", [BIBA])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM bibliography_sources WHERE id = ?", [BIBA])).toBe(true);
    });
  });
});
