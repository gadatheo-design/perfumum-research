/**
 * Lot N4a, 1.2 : deploy/nettoyage/n4-doublons.mjs, sur la base de test, fiches synthétiques bornées
 * par --entre (les lignes du test seulement).
 *
 * - olfactive_emissions archivée puis vidée ;
 * - molecule_plant_sources absorbée : couple absent repris sans pourcentage (« Plante entière » et
 *   mention d'enrichissement ignorées, sous ses deux formes : « Enrichissement scientifique
 *   2026-01-30 » du 30.01 et « | Enrichissement 2026-01-30 » du 09.01 ; une note vide reste NULL),
 *   notes d'un couple présent complétées (résine), fiche absente listée ;
 * - raw_material_plants : doublon, contradiction, lien du report vers les matières ;
 * - reference_citations retirée, non reprise ;
 * - terpene_synergies : paire déjà dans molecule_synergies (dans l'autre sens), paire reprise avec
 *   un type vide, la note de compatibilité seulement dans l'archive ;
 * - nettoyage_cles : clé d'une fiche absorbée retirée, clé dont la fiche est encore cible LOTUS
 *   signalée ;
 * - lieux_periodes : parent écrit, déjà rattaché ailleurs, nom changé, boucle ;
 * - le contrôle d'intégrité compte une clé sans fiche (il ne le faisait pas : E151) ;
 * - relancé : rien à faire.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as doublons from "../deploy/nettoyage/n4-doublons.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N4 } from "../deploy/nettoyage/n4-commun.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { clesSansFiche } from "../deploy/nettoyage/controle-integrite.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { lireStructure } from "../deploy/nettoyage/commun.mjs";

const ID = 9_742_000;
const ENTRE = [ID, ID + 999];
const P = (n: number) => ID + 10 + n;
const M = (n: number) => ID + 20 + n;
const RM = (n: number) => ID + 30 + n;
const B = (n: number) => ID + 40 + n;
const L = (n: number) => ID + 50 + n;
const ABSENTE = ID + 500;
const ABSENTE_CIBLE = ID + 501;
const CLES = ["T9742-ORPH", "T9742-OK", "T9742-LOTUS"];

const TABLES = ["olfactive_emissions", "molecule_plant_sources", "raw_material_plants", "reference_citations", "terpene_synergies"];

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    for (const t of TABLES) await conn.query(`DELETE FROM ${t} WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM molecule_synergies WHERE molecule1_id BETWEEN ? AND ? OR molecule2_id BETWEEN ? AND ?", [...ENTRE, ...ENTRE]);
    await conn.query("DELETE FROM nettoyage_cles WHERE cle LIKE 'T9742-%'");
    await conn.query("DELETE FROM fusions WHERE table_nom = 'plants' AND absorbe_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM lieux_periodes WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM raw_materials WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query(
      `DELETE FROM archive_valeurs WHERE origine = ? AND (
         ligne_id BETWEEN ? AND ?
         OR JSON_EXTRACT(ligne_cle, '$.plant_id') BETWEEN ? AND ?
         OR JSON_UNQUOTE(JSON_EXTRACT(ligne_cle, '$.cle')) LIKE 'T9742-%')`,
      [ORIGINE_N4, ...ENTRE, ...ENTRE]
    );
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const LIEUX = [
  { lieu: L(1), nom: "Essai N4 enfant", parent: L(2), nomParent: "Essai N4 parent", raison: "essai" }, // écrit
  { lieu: L(3), nom: "Essai N4 autre enfant", parent: L(2), nomParent: "Essai N4 parent", raison: "essai" }, // déjà rattaché à L(4)
  { lieu: L(5), nom: "Nom de l'annexe", parent: L(2), nomParent: "Essai N4 parent", raison: "essai" }, // nom changé
  { lieu: L(4), nom: "Essai N4 autre parent", parent: L(3), nomParent: "Essai N4 autre enfant", raison: "essai" }, // boucle
];

const options = (appliquer: boolean) => ({ appliquer, entre: ENTRE, lieux: LIEUX, ciblesLotus: new Set([String(ABSENTE_CIBLE)]) });

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (let n = 1; n <= 4; n++) await cloner(conn, "plants", { id: P(n), name: `Essai N4 plante ${n}` });
    for (let n = 1; n <= 8; n++) await cloner(conn, "molecules", { id: M(n), name: `Essai N4 molécule ${n}` });
    for (let n = 1; n <= 2; n++) await cloner(conn, "bibliography_entries", { id: B(n), title: `Essai N4 article ${n}`, year: n === 1 ? 1969 : 2006 });
    await cloner(conn, "raw_materials", { id: RM(1), material_id: "T9742-RM1", name: "Essai N4 matière 1", plant_id: P(1) });
    await cloner(conn, "raw_materials", { id: RM(2), material_id: "T9742-RM2", name: "Essai N4 matière 2", plant_id: P(2) });
    await cloner(conn, "raw_materials", { id: RM(3), material_id: "N3-MOL-9742003", name: "Essai N4 extrait", plant_id: null });

    // a) olfactive_emissions
    await conn.query("INSERT INTO olfactive_emissions (id, plant_id, molecule_id, source_table, source_id) VALUES (?, ?, ?, 'plant_molecules', 1), (?, ?, ?, 'gcms_peaks', 2)", [
      ID + 1, P(1), M(1), ID + 2, P(2), M(2),
    ]);

    // b) molecule_plant_sources
    const pm = "INSERT INTO plant_molecules (plant_id, molecule_id, source, notes) VALUES (?, ?, 'essai', ?)";
    await conn.query(pm, [P(1), M(1), "note existante"]);
    await conn.query(pm, [P(2), M(2), "partie : Résine"]);
    await conn.query(pm, [P(4), M(6), null]);
    const mps = "INSERT INTO molecule_plant_sources (id, molecule_id, plant_id, plant_part, percentage_in_plant, notes, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)";
    await conn.query(mps, [ID + 1, M(1), P(1), "Résine", null, "Résine de breu branco", "2026-01-08 10:00:00"]); // présent : notes complétées
    await conn.query(mps, [ID + 2, M(1), P(1), "Plante entière", 1.5, null, "2026-01-09 10:00:00"]); // ignorée
    await conn.query(mps, [ID + 3, M(3), P(3), "Plante entière", 2.5, "Enrichissement scientifique 2026-01-30", "2026-01-30 10:00:00"]); // repris, sans notes
    await conn.query(mps, [ID + 4, M(4), P(3), "Feuilles", 0.8, "Huile des feuilles", "2026-01-09 11:00:00"]); // repris avec notes
    await conn.query(mps, [ID + 5, M(6), P(4), "Plante entière", 3, "Enrichissement scientifique 2026-01-30", "2026-01-30 10:00:00"]); // rien à reprendre
    await conn.query(mps, [ID + 6, M(2), P(2), "Résine", null, null, "2026-01-08 10:00:00"]); // déjà dans les notes
    await conn.query(mps, [ID + 8, M(7), P(4), "Plante entière", 1.2, "| Enrichissement 2026-01-30", "2026-01-09 12:00:00"]); // repris, sans notes (forme du 09.01, Palmarosa – Linalol)
    await conn.query(mps, [ID + 9, M(8), P(4), "Plante entière", null, " | ", "2026-01-09 12:00:00"]); // repris, note vide : NULL
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    await conn.query(mps, [ID + 7, M(5), ABSENTE, "Racine", null, null, "2026-01-09 10:00:00"]); // plante absente
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");

    // c) raw_material_plants
    const rmp = "INSERT INTO raw_material_plants (id, raw_material_id, plant_id) VALUES (?, ?, ?)";
    await conn.query(rmp, [ID + 1, RM(1), P(1)]); // doublon
    await conn.query(rmp, [ID + 2, RM(2), P(3)]); // contradiction
    await conn.query(rmp, [ID + 3, RM(3), P(4)]); // report N3e

    // d) reference_citations
    await conn.query("INSERT INTO reference_citations (id, citing_id, cited_id) VALUES (?, ?, ?)", [ID + 1, B(1), B(2)]);

    // e) terpene_synergies
    await conn.query("INSERT INTO molecule_synergies (molecule1_id, molecule2_id, type, description) VALUES (?, ?, 'potentialisation', 'déjà là')", [M(2), M(1)]);
    const ts = "INSERT INTO terpene_synergies (id, terpene1_id, terpene2_id, compatibility_score, synergy_notes, created_at) VALUES (?, ?, ?, ?, ?, '2026-01-10 10:00:00')";
    await conn.query(ts, [ID + 1, M(1), M(2), 90, "déjà dans molecule_synergies"]);
    await conn.query(ts, [ID + 2, M(3), M(4), 77, "synergie d'essai"]);

    // f) nettoyage_cles
    await conn.query("INSERT INTO fusions (table_nom, garde_id, absorbe_id, raison, origine) VALUES ('plants', ?, ?, 'essai', 'essai')", [P(1), ABSENTE]);
    await conn.query("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES ('T9742-ORPH', 'plants', ?), ('T9742-OK', 'plants', ?), ('T9742-LOTUS', 'plants', ?)", [
      ABSENTE, P(1), ABSENTE_CIBLE,
    ]);

    // g) lieux_periodes
    const lp = "INSERT INTO lieux_periodes (id, cle, nom, parent_id) VALUES (?, ?, ?, ?)";
    await conn.query(lp, [L(2), "t9742-parent", "Essai N4 parent", null]);
    await conn.query(lp, [L(4), "t9742-autre-parent", "Essai N4 autre parent", null]);
    await conn.query(lp, [L(1), "t9742-enfant", "Essai N4 enfant", null]);
    await conn.query(lp, [L(3), "t9742-autre-enfant", "Essai N4 autre enfant", L(4)]);
    await conn.query(lp, [L(5), "t9742-renomme", "Essai N4 renommé", null]);
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const compter = async (conn: PoolConnection) =>
  Object.fromEntries(
    await Promise.all(
      TABLES.map(async t => {
        const [[{ n }]] = (await conn.query(`SELECT COUNT(*) AS n FROM ${t} WHERE id BETWEEN ? AND ?`, ENTRE)) as unknown as [[{ n: number }]];
        return [t, Number(n)];
      })
    )
  );

const couples = (conn: PoolConnection) =>
  lignes(conn, "SELECT plant_id, molecule_id, source, notes, percentage, provenance FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id, molecule_id", ENTRE).then(r =>
    r.map(l => ({ p: Number(l.plant_id) - ID - 10, m: Number(l.molecule_id) - ID - 20, source: l.source, notes: l.notes, pct: l.percentage, provenance: l.provenance }))
  );

describe("lot N4a : n4-doublons.mjs", () => {
  it("lit ce que les lignes de molecule_plant_sources apportent", () => {
    expect(doublons.partieUtile("Plante entière")).toBe(false);
    expect(doublons.partieUtile(" plante  ENTIÈRE ")).toBe(false);
    expect(doublons.partieUtile("Résine")).toBe(true);
    expect(doublons.estEnrichissement("Enrichissement scientifique 2026-01-30")).toBe(true);
    // La forme du 09.01 (32 lignes, dont Palmarosa – Linalol) : « scientifique » absent, « | » devant.
    expect(doublons.estEnrichissement("| Enrichissement 2026-01-30")).toBe(true);
    expect(doublons.estEnrichissement(" |  ENRICHISSEMENT 2026-01-30 ")).toBe(true);
    expect(doublons.estEnrichissement("Enrichissement|scientifique|2026-01-30")).toBe(true);
    expect(doublons.estEnrichissement("Enrichissement 2026-01-31")).toBe(false);
    expect(doublons.estEnrichissement("Réenrichissement 2026-01-30")).toBe(false);
    expect(doublons.estEnrichissement(null)).toBe(false);
    expect(doublons.morceauxDeNotes({ plant_part: "Plante entière", notes: "Enrichissement scientifique 2026-01-30" })).toEqual([]);
    expect(doublons.morceauxDeNotes({ plant_part: "Plante entière", notes: "| Enrichissement 2026-01-30" })).toEqual([]);
    // Une note vide reste NULL : ni chaîne vide, ni « | » seul.
    for (const vide of [null, "", "   ", " | ", "||"]) expect(doublons.noteUtile(vide)).toBeNull();
    expect(doublons.noteUtile("| Huile des feuilles")).toBe("Huile des feuilles");
    // La mention avec un autre texte : non reprise (archive seulement), mais comptée par le --liste.
    expect(doublons.noteUtile("Huile | Enrichissement 2026-01-30")).toBeNull();
    expect(doublons.enrichissementAvecAutreTexte("Huile | Enrichissement 2026-01-30")).toBe(true);
    expect(doublons.enrichissementAvecAutreTexte("| Enrichissement 2026-01-30")).toBe(false);
    expect(doublons.enrichissementAvecAutreTexte("Enrichissement scientifique 2026-01-30")).toBe(false);
    expect(doublons.morceauxDeNotes({ plant_part: "Résine", notes: "breu" })).toEqual(["partie : Résine", "breu"]);
    expect(doublons.classerLienMatiere({ rm_id: 1, rm_plant_id: 2, plant_id: 2 })).toMatch(/^doublon/);
    expect(doublons.classerLienMatiere({ rm_id: 1, rm_plant_id: 2, plant_id: 3 })).toMatch(/^contradiction/);
    expect(doublons.classerLienMatiere({ rm_id: 1, rm_plant_id: null, plant_id: 3, material_id: "N3-MOL-1" })).toMatch(/lot N3e/);
  });

  it("l'annexe des lieux : Vuelta Abajo rattaché à Cuba, deux fois", () => {
    expect(doublons.lireLieux().map((l: { lieu: number; parent: number }) => [l.lieu, l.parent])).toEqual([
      [24, 23],
      [38, 39],
    ]);
  });

  it("le fichier des cibles LOTUS ne nomme plus la fiche de E151", () => {
    const cibles = doublons.fichesDesCiblesLotus();
    expect(cibles.has("E151")).toBe(false);
    expect(cibles.has("3030134")).toBe(false);
    expect(cibles.has("E20")).toBe(true);
  });

  it("le contrôle d'intégrité compte les clés sans fiche, dans les totaux", async () => {
    await withMysqlConnection(async conn => {
      const k = (await clesSansFiche(conn, await lireStructure(conn))).filter((x: { cle: string }) => x.cle.startsWith("T9742-"));
      expect(k).toEqual([
        { cle: "T9742-LOTUS", table: "plants", ligneId: ABSENTE_CIBLE, absorbeeDans: null, motif: "fiche absente" },
        { cle: "T9742-ORPH", table: "plants", ligneId: ABSENTE, absorbeeDans: P(1), motif: "fiche absorbée" },
      ]);
    });
  });

  it("--liste classe chaque ligne et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await couples(conn);
      const r = await doublons.executer({ ...options(false), conn });
      expect(r.a).toMatchObject({ lignes: 2, parSource: { plant_molecules: 1, gcms_peaks: 1 }, retirees: 0 });
      expect(r.b).toMatchObject({ lignes: 9, couples: 8, enrichissement: 3, enrichissementAvecAutreTexte: [], dejaDansLesNotes: 1, rienAReprendre: 1 });
      expect(r.b.repris.map((x: { plant: number; molecule: number; notes: string | null }) => [x.plant - ID - 10, x.molecule - ID - 20, x.notes])).toEqual([
        [3, 3, null],
        [3, 4, "partie : Feuilles ; Huile des feuilles"],
        [4, 7, null],
        [4, 8, null],
      ]);
      expect(r.b.sansFiche).toEqual([{ plant: ABSENTE, molecule: M(5), manque: "plante" }]);
      expect(r.b.completes).toEqual([{ plant: P(1), molecule: M(1), avant: "note existante", apres: "note existante ; partie : Résine ; Résine de breu branco" }]);
      expect(Object.keys(r.c.parCas).sort()).toEqual([
        "contradiction : raw_materials.plant_id gardé",
        "doublon de raw_materials.plant_id",
        "posé par le report vers les matières (lot N3e) : couple d'une ancienne molécule, pas l'origine",
      ]);
      expect(r.d.detail).toHaveLength(1);
      expect(r.d.detail[0].impossible).toBe(true); // 1969 « cite » 2006
      expect(r.e.dejaLa).toHaveLength(1);
      expect(r.e.reprises).toMatchObject([{ description: "synergie d'essai", note: 77 }]);
      expect(r.e.migration).toBe(true);
      expect(r.f.orphelines.map((o: { cle: string; etat: string; absorbeeDans: number | null }) => [o.cle, o.etat, o.absorbeeDans])).toEqual([
        ["T9742-LOTUS", "signalée : le fichier des cibles LOTUS la nomme encore", null],
        ["T9742-ORPH", "à retirer", P(1)],
      ]);
      expect(r.g.detail.map((d: { lieu: number; etat: string }) => [d.lieu - ID - 50, d.etat])).toEqual([
        [1, "à écrire"],
        [3, "signalé"],
        [5, "signalé"],
        [4, "signalé"],
      ]);
      expect(doublons.decrire(r)).toMatch(/Rien n'a été écrit/);
      expect(await compter(conn)).toEqual({ olfactive_emissions: 2, molecule_plant_sources: 9, raw_material_plants: 3, reference_citations: 1, terpene_synergies: 2 });
      expect(await couples(conn)).toEqual(avant);
    });
  }, 60_000);

  it("--appliquer archive, reprend ce que disent les règles, vide les tables en double", async () => {
    await withMysqlConnection(async conn => {
      const r = await doublons.executer({ ...options(true), conn });
      expect([r.a.retirees, r.b.retirees, r.c.retirees, r.d.retirees, r.e.retirees, r.f.retirees, r.g.ecrits]).toEqual([2, 9, 3, 1, 2, 1, 1]);
      expect(await compter(conn)).toEqual({ olfactive_emissions: 0, molecule_plant_sources: 0, raw_material_plants: 0, reference_citations: 0, terpene_synergies: 0 });

      const c = await couples(conn);
      expect(c.find(x => x.p === 1 && x.m === 1)?.notes).toBe("note existante ; partie : Résine ; Résine de breu branco");
      expect(c.find(x => x.p === 2 && x.m === 2)?.notes).toBe("partie : Résine");
      expect(c.filter(x => x.source === "molecule_plant_sources")).toEqual([
        { p: 3, m: 3, source: "molecule_plant_sources", notes: null, pct: null, provenance: "B" },
        { p: 3, m: 4, source: "molecule_plant_sources", notes: "partie : Feuilles ; Huile des feuilles", pct: null, provenance: "B" },
        { p: 4, m: 7, source: "molecule_plant_sources", notes: null, pct: null, provenance: "B" },
        { p: 4, m: 8, source: "molecule_plant_sources", notes: null, pct: null, provenance: "B" },
      ]);

      const [s] = await lignes(conn, "SELECT type, description, provenance FROM molecule_synergies WHERE molecule1_id = ? AND molecule2_id = ?", [M(3), M(4)]);
      expect(s).toEqual({ type: null, description: "synergie d'essai", provenance: "B" });
      const [[{ n: reprisesCitations }]] = (await conn.query("SELECT COUNT(*) AS n FROM bibliography_cross_citations WHERE source_id BETWEEN ? AND ?", ENTRE)) as unknown as [[{ n: number }]];
      expect(Number(reprisesCitations)).toBe(0);

      const cles = await lignes(conn, "SELECT cle FROM nettoyage_cles WHERE cle LIKE 'T9742-%' ORDER BY cle");
      expect(cles.map(k => k.cle)).toEqual(["T9742-LOTUS", "T9742-OK"]);
      const lieux = await lignes(conn, "SELECT id, parent_id FROM lieux_periodes WHERE id BETWEEN ? AND ? ORDER BY id", ENTRE);
      expect(Object.fromEntries(lieux.map(l => [Number(l.id) - ID - 50, l.parent_id === null ? null : Number(l.parent_id) - ID - 50]))).toEqual({ 1: 2, 2: null, 3: 4, 4: null, 5: null });

      // Archive : une ligne par ligne retirée ou écrite, la note de compatibilité gardée.
      const arch = await lignes(
        conn,
        `SELECT table_nom, COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND (
           ligne_id BETWEEN ? AND ? OR JSON_EXTRACT(ligne_cle, '$.plant_id') BETWEEN ? AND ? OR JSON_UNQUOTE(JSON_EXTRACT(ligne_cle, '$.cle')) LIKE 'T9742-%')
         GROUP BY table_nom ORDER BY table_nom`,
        [ORIGINE_N4, ...ENTRE, ...ENTRE]
      );
      expect(Object.fromEntries(arch.map(a => [a.table_nom, Number(a.n)]))).toEqual({
        lieux_periodes: 1,
        molecule_plant_sources: 9,
        nettoyage_cles: 1,
        olfactive_emissions: 2,
        plant_molecules: 1,
        raw_material_plants: 3,
        reference_citations: 1,
        terpene_synergies: 2,
      });
      const [t] = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'terpene_synergies' AND ligne_id = ?", [ORIGINE_N4, ID + 2]);
      const v = typeof t.valeurs === "string" ? JSON.parse(t.valeurs) : t.valeurs;
      expect(Number(v.compatibility_score)).toBe(77);
      const [p] = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'molecule_plant_sources' AND ligne_id = ?", [ORIGINE_N4, ID + 3]);
      const vp = typeof p.valeurs === "string" ? JSON.parse(p.valeurs) : p.valeurs;
      expect(Number(vp.percentage_in_plant)).toBe(2.5);
    });
  }, 60_000);

  it("relancé : rien à faire", async () => {
    await withMysqlConnection(async conn => {
      const avant = await couples(conn);
      const r = await doublons.executer({ ...options(true), conn });
      expect([r.a.lignes, r.b.lignes, r.c.lignes, r.d.lignes, r.e.lignes, r.f.retirees, r.g.ecrits]).toEqual([0, 0, 0, 0, 0, 0, 0]);
      expect(r.g.detail[0].etat).toBe("déjà rattaché");
      expect(await couples(conn)).toEqual(avant);
    });
  }, 60_000);
});
