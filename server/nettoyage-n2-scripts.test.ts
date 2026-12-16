/**
 * Lot N2, étapes 3, 4 et 6 : les scripts qui lisent les décisions de Ted
 * (deploy/nettoyage/n2-*.mjs), sur la base de test.
 *
 * Les décisions sont passées au script par le test (identifiants à partir de
 * 9 810 001, clés E91 et E92) : ni les fichiers de l'annexe ni aucune donnée
 * réelle ne sont lus ici. Les cas se jouent en séquence.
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
import * as fusions from "../deploy/nettoyage/n2-fusions.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as suppressions from "../deploy/nettoyage/n2-suppressions.mjs";
// @ts-expect-error — scripts .mjs sans déclarations de types
import * as orphelines from "../deploy/nettoyage/n2-recettes-orphelines.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { ORIGINE_N2 } from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { lireTsv } from "../deploy/nettoyage/n2-commun.mjs";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const ID = 9_810_000;
const ABSENT = 9_899_500;
const CLES = ["E91", "E92"];

const MAT = ID + 1; // matière, catégorie « resine »
const VAR = ID + 2; // variété
const MAT_DE_VAR = ID + 3; // matière tirée de la variété
const P_ABS = ID + 4; // plante absorbée par une fusion
const P_GARDE = ID + 5;
const P_SUPPR = ID + 6; // plante supprimée, report sur E91
const MG = ID + 11;
const MA = ID + 12;
const M_CIBLE = ID + 13;
const DISPARUE = ABSENT + 1; // molécule disparue, ses lignes sont redirigées
const DISPARUE2 = ABSENT + 2; // molécule disparue, ses lignes sont retirées
const R1 = ID + 21;
const R2 = ID + 22;

const existe = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params)).length > 0;
const une = async (conn: PoolConnection, sql: string, params: unknown[]) => (await lignes(conn, sql, params))[0];

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    const [cles] = (await conn.query("SELECT ligne_id FROM nettoyage_cles WHERE cle IN (?)", [CLES])) as unknown as [Ligne[]];
    const crees = cles.map(c => Number(c.ligne_id));
    if (crees.length) await conn.query("DELETE FROM plants WHERE id IN (?)", [crees]);
    await conn.query("DELETE FROM nettoyage_cles WHERE cle IN (?)", [CLES]);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", [ID, ABSENT + 999]);
    await conn.query("DELETE FROM molecules_recettes WHERE id BETWEEN ? AND ?", [ID, ABSENT + 999]);
    for (const t of ["recettes", "molecules", "plants", "bibliography_entries"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ABSENT + 999]);
    await conn.query("DELETE FROM fusions WHERE absorbe_id BETWEEN ? AND ?", [ID, ABSENT + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const decisions = {
  creations: [
    { "clé": "E91", "nom et nom latin": "N2us testus", famille: "N2aceae", "QID candidats (à vérifier, N3)": "Q0", raison: "test" },
    { "clé": "E92", "nom et nom latin": "N2us alter", famille: "N2aceae", "QID candidats (à vérifier, N3)": "", raison: "test" },
  ],
  rattachements: [
    { plante: String(MAT), nom: "N2 matière", "fiche d'espèce": "E91", "nom de l'espèce": "N2us testus", type: "matiere_de", raison: "test" },
    { plante: String(VAR), nom: "N2 variété", "fiche d'espèce": "E91", "nom de l'espèce": "N2us testus", type: "variete_de", raison: "test" },
    { plante: String(MAT_DE_VAR), nom: "N2 matière de la variété", "fiche d'espèce": String(VAR), "nom de l'espèce": "N2 variété", type: "matiere_de", raison: "test" },
    { plante: String(ABSENT + 9), nom: "N2 absente", "fiche d'espèce": "E92", "nom de l'espèce": "N2us alter", type: "variete_de", raison: "test" },
  ],
};

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", { id: MAT, name: "N2 matière", category: "resine" }, ID);
    await cloner(conn, "plants", { id: VAR, name: "N2 variété", category: "fleur" }, ID);
    await cloner(conn, "plants", { id: MAT_DE_VAR, name: "N2 matière de la variété", category: "fleur" }, ID);
    await cloner(conn, "plants", { id: P_ABS, name: "N2 absorbée" }, ID);
    await cloner(conn, "plants", { id: P_GARDE, name: "N2 gardée" }, ID);
    await cloner(conn, "plants", { id: P_SUPPR, name: "N2 profil à supprimer" }, ID);
    for (const [id, name] of [[MG, "N2 gardée"], [MA, "N2 absorbée"], [M_CIBLE, "N2 cible"]] as const) await cloner(conn, "molecules", { id, name }, ID);
    await cloner(conn, "recettes", { id: R1, name: "N2 recette un", parent_recette_id: null }, ID);
    await cloner(conn, "recettes", { id: R2, name: "N2 recette deux", parent_recette_id: null }, ID);
    await cloner(conn, "molecules_recettes", { id: ID + 31, molecule_id: DISPARUE, recette_id: R1, notes: "N2 nomme la cible", proportion: 1.5 }, ID);
    await cloner(conn, "molecules_recettes", { id: ID + 32, molecule_id: DISPARUE, recette_id: R2, notes: "N2 conflit", proportion: 2 }, ID);
    await cloner(conn, "molecules_recettes", { id: ID + 33, molecule_id: M_CIBLE, recette_id: R2, notes: null, proportion: null }, ID);
    await cloner(conn, "molecules_recettes", { id: ID + 34, molecule_id: DISPARUE2, recette_id: R1, notes: "N2 auto", proportion: null }, ID);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2 : les scripts de l'annexe sur la base de test", () => {
  it("les fichiers de l'annexe se lisent, avec le nombre de décisions attendu", () => {
    expect(lireTsv("n2-molecules.tsv")).toHaveLength(34);
    expect(lireTsv("n2-recettes.tsv")).toHaveLength(48);
    expect(lireTsv("n2-matieres.tsv")).toHaveLength(60);
    expect(lireTsv("n2-articles.tsv")).toHaveLength(40);
    expect(lireTsv("n2-plantes-fusions.tsv")).toHaveLength(45);
    expect(lireTsv("n2-creations.tsv")).toHaveLength(18);
    expect(lireTsv("n2-plantes-rattachements.tsv")).toHaveLength(174);
    expect(lireTsv("n2-suppressions.tsv")).toHaveLength(6);
    expect(lireTsv("n2-recettes-orphelines.tsv")).toHaveLength(11);
    expect(lireTsv("n2-lotus-cibles.tsv")).toHaveLength(78);
  });

  it("créations : --liste n'écrit rien ; --appliquer crée la fiche d'espèce et sa clé ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const liste = await creations.executer(conn, { appliquer: false, decisions });
      expect(liste.aCreer).toBe(2);
      expect(await existe(conn, "SELECT 1 FROM nettoyage_cles WHERE cle IN (?)", [CLES])).toBe(false);
      expect(creations.decrire(liste)).toContain("Rien n'a été écrit");

      const r = await creations.executer(conn, { appliquer: true, decisions });
      expect(r.creees).toBe(2);
      const { ligne_id } = await une(conn, "SELECT ligne_id FROM nettoyage_cles WHERE cle = 'E91' AND table_nom = 'plants'", []);
      const p = await une(conn, "SELECT * FROM plants WHERE id = ?", [ligne_id]);
      expect(p.name).toBe("N2us testus");
      expect(p.latin_name).toBe("N2us testus");
      expect(p.family).toBe("N2aceae");
      expect(p.kingdom).toBe("Plantae");
      expect(p.category).toBe("resine"); // celle de la première matière rattachée
      expect(p.material_type).toBeNull();
      expect(p.wikidata_qid).toBeNull();
      expect(p.validation_status).toBe("brouillon");
      expect(p.notes).toBe("Fiche d'espèce créée par le nettoyage (lot N2, 15.12.2026) pour rattacher ses matières premières et ses variétés.");

      const encore = await creations.executer(conn, { appliquer: true, decisions });
      expect(encore.creees).toBe(0);
      expect(encore.dejaCreees).toBe(2);
    });
  });

  it("rattachements : une fiche absente est signalée ; une matière se rattache à une variété ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await rattachements.executer(conn, { appliquer: true, decisions });
      expect(r.arrete).toBe(false);
      expect(r.poses).toBe(3);
      expect(r.signales.map((s: Ligne) => s.plante)).toEqual([String(ABSENT + 9)]);
      const { ligne_id: e91 } = await une(conn, "SELECT ligne_id FROM nettoyage_cles WHERE cle = 'E91'", []);
      const lus = await lignes(conn, "SELECT plant_id, espece_id, type, origine FROM plante_rattachements WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id", [ID, ABSENT]);
      expect(lus).toEqual([
        { plant_id: MAT, espece_id: e91, type: "matiere_de", origine: ORIGINE_N2 },
        { plant_id: VAR, espece_id: e91, type: "variete_de", origine: ORIGINE_N2 },
        { plant_id: MAT_DE_VAR, espece_id: VAR, type: "matiere_de", origine: ORIGINE_N2 },
      ]);
      const encore = await rattachements.executer(conn, { appliquer: true, decisions });
      expect(encore.poses).toBe(0);
      expect(encore.deja).toBe(3);
    });
  });

  it("la fiche plante dit ses rattachements : espèce, variétés, matières, et la composition LOTUS de l'espèce", async () => {
    const visiteur = appRouter.createCaller(createPublicContext());
    const { e91, lotus } = await withMysqlConnection(async conn => {
      const { ligne_id } = await une(conn, "SELECT ligne_id FROM nettoyage_cles WHERE cle = 'E91'", []);
      await cloner(conn, "plant_molecules", { plant_id: ligne_id, molecule_id: MG, source: "LOTUS (Wikidata)" }, ID);
      await cloner(conn, "plant_molecules", { plant_id: ligne_id, molecule_id: M_CIBLE, source: "saisie" }, ID);
      return { e91: Number(ligne_id), lotus: 1 };
    });
    const matiere = await visiteur.plants.rattachements({ plantId: MAT_DE_VAR });
    expect(matiere.parent).toMatchObject({ id: VAR, name: "N2 variété", type: "matiere_de" });
    expect(matiere.espece).toMatchObject({ id: e91, name: "N2us testus", couplesLotus: lotus });
    const espece = await visiteur.plants.rattachements({ plantId: e91 });
    expect(espece.parent).toBeNull();
    expect(espece.espece).toBeNull();
    expect(espece.varietes.lignes.map(l => l.id)).toEqual([VAR]);
    expect(espece.matieres.lignes.map(l => l.id)).toEqual([MAT]);
    expect(espece.matieres.total).toBe(1);
    const variete = await visiteur.plants.rattachements({ plantId: VAR });
    expect(variete.parent).toMatchObject({ id: e91, type: "variete_de" });
    expect(variete.matieres.lignes.map(l => l.id)).toEqual([MAT_DE_VAR]);
    const seule = await visiteur.plants.rattachements({ plantId: P_GARDE });
    expect(seule).toEqual({ parent: null, espece: null, varietes: { lignes: [], total: 0 }, matieres: { lignes: [], total: 0 } });
    await withMysqlConnection(conn => conn.query("DELETE FROM plant_molecules WHERE plant_id = ?", [e91]));
  });

  it("fusions : une fiche absente est refusée et signalée, les autres faites ; le total par famille ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const d = {
        molecules: [
          { groupe: "T1", garder: String(MG), absorber: String(MA), "nom absorbé": "N2 absorbée", raison: "test" },
          { groupe: "T2", garder: String(MG), absorber: String(ABSENT + 3), "nom absorbé": "N2 absente", raison: "test" },
        ],
        plantes: [{ absorber: String(P_ABS), "nom absorbé": "N2 absorbée", garder: String(P_GARDE), "nom gardé": "N2 gardée", raison: "test" }],
      };
      const liste = await fusions.executer(conn, { appliquer: false, decisions: d, familles: ["molecules", "plantes"] });
      expect(await existe(conn, "SELECT 1 FROM molecules WHERE id = ?", [MA])).toBe(true);
      expect(fusions.decrire(liste)).toContain("Rien n'a été écrit");

      const r = await fusions.executer(conn, { appliquer: true, decisions: d, familles: ["molecules", "plantes"] });
      const mol = r.familles.find((f: Ligne) => f.famille === "molecules");
      expect(mol.couples).toBe(2);
      expect(mol.faites).toBe(1);
      expect(mol.refusees).toBe(1);
      expect(fusions.decrire(r)).toMatch(/REFUSÉE/);
      expect(await existe(conn, "SELECT 1 FROM molecules WHERE id = ?", [MA])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM plants WHERE id = ?", [P_ABS])).toBe(false);

      const encore = await fusions.executer(conn, { appliquer: true, decisions: d, familles: ["molecules", "plantes"] });
      expect(encore.familles.reduce((s: number, f: Ligne) => s + Number(f.faites), 0)).toBe(0);
    });
  });

  it("fusions d'articles : le script vérifie bibliography_sources et le dit (compléments N2)", async () => {
    await withMysqlConnection(async conn => {
      await cloner(conn, "bibliography_entries", { id: ID + 41, title: "N2 article gardé" }, ID);
      await cloner(conn, "bibliography_entries", { id: ID + 42, title: "N2 article absorbé" }, ID);
      const d = { articles: [{ garder: String(ID + 41), absorber: String(ID + 42), DOI: "", raison: "test" }] };
      const r = await fusions.executer(conn, { appliquer: false, decisions: d, familles: ["articles"] });
      expect(r.familles[0].sources).toEqual({ verifies: 1, dedans: [] });
      expect(fusions.decrire(r)).toContain("bibliography_sources : vérifié pour 1 articles absorbés, aucun n'y figure.");
    });
  });

  it("rattachements : une fiche absorbée par une fusion arrête le script, sans rien écrire", async () => {
    await withMysqlConnection(async conn => {
      const d = { rattachements: [{ plante: String(P_ABS), nom: "N2 absorbée", "fiche d'espèce": "E92", "nom de l'espèce": "N2us alter", type: "variete_de", raison: "test" }] };
      const avant = await lignes(conn, "SELECT COUNT(*) AS n FROM plante_rattachements");
      const r = await rattachements.executer(conn, { appliquer: true, decisions: d });
      expect(r.arrete).toBe(true);
      expect(rattachements.decrire(r)).toMatch(/absorbée/);
      expect(await lignes(conn, "SELECT COUNT(*) AS n FROM plante_rattachements")).toEqual(avant);
    });
  });

  it("suppressions : le report se lit dans nettoyage_cles", async () => {
    await withMysqlConnection(async conn => {
      await cloner(conn, "plant_molecules", { plant_id: P_SUPPR, molecule_id: MG }, ID);
      await cloner(conn, "raw_materials", { id: ID + 41, name: "N2 matière du profil", plant_id: P_SUPPR, terroir_id: null }, ID);
      const d = { suppressions: [{ table: "plants", id: String(P_SUPPR), nom: "N2 profil", "report des références": "E91", raison: "test" }] };
      const r = await suppressions.executer(conn, { appliquer: true, decisions: d });
      expect(r.operations[0].etat).toBe("faite");
      const { ligne_id: e91 } = await une(conn, "SELECT ligne_id FROM nettoyage_cles WHERE cle = 'E91'", []);
      expect((await une(conn, "SELECT plant_id FROM raw_materials WHERE id = ?", [ID + 41])).plant_id).toBe(e91);
      expect(await existe(conn, "SELECT 1 FROM plant_molecules WHERE plant_id = ?", [P_SUPPR])).toBe(false);
      await conn.query("DELETE FROM raw_materials WHERE id = ?", [ID + 41]);
    });
  });

  it("recettes orphelines : redirige vers la molécule nommée, règle le conflit, retire les autres ; rejoué, rien", async () => {
    await withMysqlConnection(async conn => {
      const d = {
        orphelines: [
          { "molecule_id disparue": String(DISPARUE), lignes: "2", action: "rediriger", "molécule cible": String(M_CIBLE), raison: "test" },
          { "molecule_id disparue": String(DISPARUE2), lignes: "1", action: "archiver puis retirer", "molécule cible": "", raison: "test" },
        ],
      };
      const liste = await orphelines.executer(conn, { appliquer: false, decisions: d });
      expect(liste.aRediriger).toBe(2);
      expect(liste.aRetirer).toBe(1);
      expect(await existe(conn, "SELECT 1 FROM molecules_recettes WHERE id = ?", [ID + 34])).toBe(true);

      const r = await orphelines.executer(conn, { appliquer: true, decisions: d });
      expect(r.ecrit).toBe(true);
      expect((await une(conn, "SELECT molecule_id FROM molecules_recettes WHERE id = ?", [ID + 31])).molecule_id).toBe(M_CIBLE);
      expect(await existe(conn, "SELECT 1 FROM molecules_recettes WHERE id = ?", [ID + 32])).toBe(false);
      const complete = await une(conn, "SELECT notes, proportion FROM molecules_recettes WHERE id = ?", [ID + 33]);
      expect(complete.notes).toBe("N2 conflit");
      expect(Number(complete.proportion)).toBe(2);
      expect(await existe(conn, "SELECT 1 FROM molecules_recettes WHERE id = ?", [ID + 34])).toBe(false);
      expect(await existe(conn, "SELECT 1 FROM archive_valeurs WHERE origine = ? AND table_nom = 'molecules_recettes' AND ligne_id = ?", [ORIGINE_N2, ID + 34])).toBe(true);

      const encore = await orphelines.executer(conn, { appliquer: true, decisions: d });
      expect(encore.aRediriger + encore.aRetirer).toBe(0);
    });
  });
});
