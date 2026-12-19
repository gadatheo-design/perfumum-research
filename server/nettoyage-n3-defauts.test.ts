/**
 * Lot N3d, C9 : les valeurs par défaut, décision (a) de Ted : vider, avec archive. Base de test,
 * données synthétiques, bornées par --entre (les fiches du test seulement).
 *
 * deploy/nettoyage/n3-defauts.mjs :
 *   - molecules.boilingPoint vidé quand la valeur est celle que rend le calcul de « Enrichir »
 *     (dictionnaire par une partie du nom, ou base du profil + écart du nom) ; une valeur qui
 *     tiendrait d'un autre profil est « à examiner », gardée ; le dictionnaire au nom exact, gardé ;
 *   - les six axes du radar vidés quand ils valent tous 50 ;
 *   - « validé » sans validated_by (molecules.status, molecules.validation_status,
 *     plants.validation_status, plants.status) : brouillon ;
 *   - recettes : le triplet 15 / 45 / 120 vidé ;
 *   - plants.conservation_status « NE » vidé.
 * Une ligne d'archive par fiche ; --liste mesure et n'écrit rien ; relancé, rien.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as defauts from "../deploy/nettoyage/n3-defauts.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_730_000;
const ENTRE = [ID, ID + 999];
const MG = ID + 1; // point d'ébullition généré, radar 50 × 6, validé sans valideur
const MR = ID + 2; // valeur mesurée, radar renseigné, validé par un administrateur
const MX = ID + 3; // dictionnaire, nom exact
const MS = ID + 4; // dictionnaire, par une partie du nom
const MA = ID + 5; // valeur d'un autre profil que l'actuel : à examiner
const R1 = ID + 11; // 15 / 45 / 120
const R2 = ID + 12; // 15 / 45 / 90
const P1 = ID + 21; // NE, validée sans valideur
const P2 = ID + 22; // VU, validée par un administrateur

const NOM_MG = "Essai N3D molécule générée";
const NOM_MA = "Essai N3D profil changé";
const radar = (v: number | null) => ({ radar_intensity: v, radar_freshness: v, radar_warmth: v, radar_sweetness: v, radar_spiciness: v, radar_earthiness: v });

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    for (const t of ["molecules", "recettes", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND raison LIKE 'N3d, C9%'", [ORIGINE_N3]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const valide = { status: "validated", validation_status: "valide", validated_by: null };

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const bpMG = defauts.estimerPointEbullition(NOM_MG, "boisé sec").valeur;
    const bpMA = 260 + defauts.variationDuNom(NOM_MA); // base « bois », profil devenu « agrume »
    await cloner(conn, "molecules", { id: MG, name: NOM_MG, olfactiveProfile: "boisé sec", boilingPoint: bpMG, ...radar(50), ...valide });
    await cloner(conn, "molecules", { id: MR, name: "Essai N3D molécule mesurée", olfactiveProfile: "boisé sec", boilingPoint: 497, ...radar(50), radar_intensity: 70, status: "validated", validation_status: "valide", validated_by: 1 });
    await cloner(conn, "molecules", { id: MX, name: "géosmine", olfactiveProfile: null, boilingPoint: 270, ...radar(60), ...valide, validated_by: 1 });
    await cloner(conn, "molecules", { id: MS, name: "Essai N3D 2-pyrazine méthylée", olfactiveProfile: null, boilingPoint: 115, ...radar(60), ...valide });
    await cloner(conn, "molecules", { id: MA, name: NOM_MA, olfactiveProfile: "agrume", boilingPoint: bpMA, ...radar(null), status: "draft", validation_status: "brouillon", validated_by: null });
    await cloner(conn, "recettes", { id: R1, duree_tete_min: 15, duree_coeur_min: 45, duree_fond_min: 120 });
    await cloner(conn, "recettes", { id: R2, duree_tete_min: 15, duree_coeur_min: 45, duree_fond_min: 90 });
    await cloner(conn, "plants", { id: P1, name: "Essai N3D plante non évaluée", conservation_status: "NE", ...valide });
    await cloner(conn, "plants", { id: P2, name: "Essai N3D plante vulnérable", conservation_status: "VU", status: "validated", validation_status: "valide", validated_by: 1 });
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const molecule = (conn: PoolConnection, id: number) =>
  lignes(conn, "SELECT boilingPoint, radar_intensity, radar_freshness, radar_warmth, radar_sweetness, radar_spiciness, radar_earthiness, status, validation_status FROM molecules WHERE id = ?", [id]).then(r => r[0]);
const archives = (conn: PoolConnection, table: string, id: number) =>
  lignes(conn, "SELECT valeurs, raison FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND ligne_id = ?", [ORIGINE_N3, table, id]);

describe("lot N3d, C9 : n3-defauts.mjs", () => {
  it("--liste mesure (distribution, classes, triplets, statuts) et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await defauts.executer({ appliquer: false, entre: ENTRE });
      const pe = r.mesure.molecules.pointEbullition;
      expect(pe.renseignes).toBe(5);
      expect(pe.classes).toEqual({ "générée": 1, "générée (dictionnaire)": 1, "à examiner": 1, "dictionnaire, nom exact": 1, "gardée": 1 });
      expect(pe.frequentes.length).toBeGreaterThan(0);
      expect(pe.exemples["à examiner"].map((e: { id: number }) => e.id)).toEqual([MA]);
      expect(r.mesure.molecules.radar).toMatchObject({ tous50: 1, tousVides: 1 });
      expect(r.mesure.recettes.triplets[0]).toMatchObject({ n: 1 });
      expect(r.mesure.plantes.conservation).toMatchObject({ NE: 1, VU: 1 });
      expect(r.regles).toEqual({
        pointEbullition: 2, radar: 1, statutMolecule: 2, validationMolecule: 2,
        durees: 1, conservation: 1, validationPlante: 1, statutPlante: 1,
      });
      expect(r.fiches).toEqual({ molecules: { aEcrire: 2, ecrites: 0 }, recettes: { aEcrire: 1, ecrites: 0 }, plantes: { aEcrire: 1, ecrites: 0 } });
      expect(await molecule(conn, MG)).toMatchObject({ boilingPoint: expect.any(Number), radar_intensity: 50, status: "validated" });
      expect(await archives(conn, "molecules", MG)).toEqual([]);
    });
  }, 60_000);

  it("--appliquer vide ce que la règle dit, une ligne d'archive par fiche, et laisse le reste", async () => {
    await withMysqlConnection(async conn => {
      const avantMG = await molecule(conn, MG);
      const r = await defauts.executer({ appliquer: true, entre: ENTRE });
      expect(r.fiches).toEqual({ molecules: { aEcrire: 2, ecrites: 2 }, recettes: { aEcrire: 1, ecrites: 1 }, plantes: { aEcrire: 1, ecrites: 1 } });

      expect(await molecule(conn, MG)).toEqual({ boilingPoint: null, ...radar(null), status: "draft", validation_status: "brouillon" });
      const [a] = await archives(conn, "molecules", MG);
      const valeurs = typeof a.valeurs === "string" ? JSON.parse(a.valeurs) : a.valeurs;
      expect(valeurs).toMatchObject({ boilingPoint: avantMG.boilingPoint, radar_intensity: 50, status: "validated", validation_status: "valide" });
      expect(String(a.raison)).toMatch(/^N3d, C9/);
      expect(await archives(conn, "molecules", MG)).toHaveLength(1);

      expect(await molecule(conn, MS)).toMatchObject({ boilingPoint: null, radar_intensity: 60, status: "draft", validation_status: "brouillon" });
      expect(await molecule(conn, MR)).toMatchObject({ boilingPoint: 497, radar_intensity: 70, status: "validated", validation_status: "valide" });
      expect(await molecule(conn, MX)).toMatchObject({ boilingPoint: 270, status: "validated" });
      expect((await molecule(conn, MA)).boilingPoint).not.toBeNull();
      for (const id of [MR, MX, MA]) expect(await archives(conn, "molecules", id)).toEqual([]);

      const rec = await lignes(conn, "SELECT id, duree_tete_min AS t, duree_coeur_min AS c, duree_fond_min AS f FROM recettes WHERE id IN (?, ?) ORDER BY id", [R1, R2]);
      expect(rec).toEqual([{ id: R1, t: null, c: null, f: null }, { id: R2, t: 15, c: 45, f: 90 }]);
      expect(await archives(conn, "recettes", R1)).toHaveLength(1);

      const pl = await lignes(conn, "SELECT id, conservation_status AS c, validation_status AS v, status AS s FROM plants WHERE id IN (?, ?) ORDER BY id", [P1, P2]);
      expect(pl).toEqual([{ id: P1, c: null, v: "brouillon", s: "draft" }, { id: P2, c: "VU", v: "valide", s: "validated" }]);
      expect(await archives(conn, "plants", P1)).toHaveLength(1);
      expect(await archives(conn, "plants", P2)).toEqual([]);
    });
  }, 60_000);

  it("relancé : rien à écrire, aucune archive de plus", async () => {
    await withMysqlConnection(async conn => {
      const [[{ n: avant }]] = (await conn.query("SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND raison LIKE 'N3d, C9%'", [ORIGINE_N3])) as unknown as [[{ n: number }]];
      const r = await defauts.executer({ appliquer: true, entre: ENTRE });
      expect(r.fiches).toEqual({ molecules: { aEcrire: 0, ecrites: 0 }, recettes: { aEcrire: 0, ecrites: 0 }, plantes: { aEcrire: 0, ecrites: 0 } });
      const [[{ n: apres }]] = (await conn.query("SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND raison LIKE 'N3d, C9%'", [ORIGINE_N3])) as unknown as [[{ n: number }]];
      expect(Number(apres)).toBe(Number(avant));
    });
  }, 60_000);

});
