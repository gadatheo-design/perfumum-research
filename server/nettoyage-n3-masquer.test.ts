/**
 * Lot N3d, C10 : les fiches de taxon sans contenu sont masquées (table plantes_masquees). Base de
 * test, données synthétiques, bornées par --entre.
 *
 * deploy/nettoyage/n3-masquer.mjs masque une fiche quand elle n'a aucune molécule, aucun lien
 * d'article, aucun énoncé (sujet ou objet), aucune recette, aucun rattachement (dans un sens ou dans
 * l'autre), aucune variété ni signature olfactive, ET qu'elle est importée de Wikidata (note
 * « Importé depuis Wikidata »), un rang de classification de l'annexe (C2) ou un cultivar importé
 * sans contenu. --liste compte et donne dix exemples ; relancé, il recalcule (une fiche masquée qui
 * a reçu un contenu est démasquée) ; --demasquer retire ses propres lignes, archivées d'abord, et
 * laisse celles d'un autre script (C6).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as masquer from "../deploy/nettoyage/n3-masquer.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_720_000;
const ENTRE = [ID, ID + 999];
const NOTE = "Importé depuis Wikidata (Q999) — essai N3D";
const W = { vide: ID + 1, molecule: ID + 2, article: ID + 3, enonce: ID + 4, espece: ID + 5, variete: ID + 6, signature: ID + 7, sansNote: ID + 8, recette: ID + 9 };
const RANG = ID + 10;
const RANG_PLEIN = ID + 11;
const CULTIVAR = ID + 20;
const C6 = ID + 30;
const MATIERE = ID + 40; // rattachée à W.espece
const ARTICLE = ID + 50;
const RM = ID + 60; // matière première tirée de W.recette, dans une recette

const ANNEXE = [
  { type: "plante", id: String(RANG), nom: "Shorea sect. Essai", "nom latin": "Shorea sect. Essai", problème: "rang taxonomique (section, série, sous-genre), pas une espèce", valeur: "", proposition: "masquer ou supprimer (avec archive)" },
  { type: "plante", id: String(RANG_PLEIN), nom: "Picea sect. Essai", "nom latin": "Picea sect. Essai", problème: "rang taxonomique (section, série, sous-genre), pas une espèce", valeur: "", proposition: "masquer ou supprimer (avec archive)" },
];
const options = (o: Record<string, unknown> = {}) => ({ entre: ENTRE, annexe: ANNEXE, cultivars: [CULTIVAR], ...o });

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id = ?", [ARTICLE]);
    await conn.query("DELETE FROM enonces WHERE cle LIKE 'n3d-masquer-%'");
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ? OR espece_id BETWEEN ? AND ?", [...ENTRE, ...ENTRE]);
    await conn.query("DELETE FROM plant_varieties WHERE plant_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM recette_raw_materials WHERE raw_material_id = ?", [RM]);
    await conn.query("DELETE FROM raw_materials WHERE id = ?", [RM]);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM bibliography_entries WHERE id = ?", [ARTICLE]);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom = 'plantes_masquees' AND ligne_id BETWEEN ? AND ?", [ORIGINE_N3, ...ENTRE]);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

const plante = (id: number, nom: string, extra: Record<string, unknown> = {}) => ({ id, name: nom, latin_name: nom, notes: NOTE, olfactive_signature: null, ...extra });

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", plante(W.vide, "Essai N3D vide"));
    await cloner(conn, "plants", plante(W.molecule, "Essai N3D molécule"));
    await cloner(conn, "plants", plante(W.article, "Essai N3D article"));
    await cloner(conn, "plants", plante(W.enonce, "Essai N3D énoncé"));
    await cloner(conn, "plants", plante(W.espece, "Essai N3D espèce"));
    await cloner(conn, "plants", plante(W.variete, "Essai N3D variété"));
    await cloner(conn, "plants", plante(W.signature, "Essai N3D signature", { olfactive_signature: "boisé, résineux" }));
    await cloner(conn, "plants", plante(W.sansNote, "Essai N3D sans note", { notes: "fiche écrite à la main" }));
    await cloner(conn, "plants", plante(W.recette, "Essai N3D recette"));
    await cloner(conn, "plants", plante(RANG, "Shorea sect. Essai", { notes: null }));
    await cloner(conn, "plants", plante(RANG_PLEIN, "Picea sect. Essai", { notes: null }));
    await cloner(conn, "plants", plante(CULTIVAR, "Essai N3D cultivar 'Probatum'", { notes: null }));
    await cloner(conn, "plants", plante(C6, "Q93205201", { notes: null }));
    await cloner(conn, "plants", plante(MATIERE, "Essai N3D matière", { notes: null }));

    await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source) VALUES (?, 1, 'essai N3D'), (?, 1, 'essai N3D')", [W.molecule, RANG_PLEIN]);
    await cloner(conn, "bibliography_entries", { id: ARTICLE, title: "Article d'essai N3D" });
    await conn.query("INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id) VALUES (?, 'plant', ?)", [ARTICLE, W.article]);
    await conn.query("INSERT INTO enonces (cle, assertion, methode, objet_type, objet_ref_id) VALUES ('n3d-masquer-1', 'essai', 'essai', 'Taxon', ?)", [W.enonce]);
    await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'matiere_de', 'essai N3D', 'essai N3D')", [MATIERE, W.espece]);
    await cloner(conn, "plant_varieties", { plant_id: W.variete, name: "Variété d'essai N3D" });
    await cloner(conn, "raw_materials", { id: RM, plant_id: W.recette, name: "Matière d'essai N3D" });
    await cloner(conn, "recette_raw_materials", { raw_material_id: RM });
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'C6 : fiche nommée par l''identifiant Wikidata Q93205201', ?)", [C6, ORIGINE_N3]);
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const masquees = (conn: PoolConnection) =>
  lignes(conn, "SELECT plant_id AS id, raison FROM plantes_masquees WHERE plant_id BETWEEN ? AND ? ORDER BY plant_id", ENTRE).then(r =>
    r.map(l => ({ id: Number(l.id), raison: String(l.raison) }))
  );

describe("lot N3d, C10 : n3-masquer.mjs", () => {
  it("--liste : les fiches sans contenu, importées, rangs ou cultivars ; dix exemples ; rien d'écrit", async () => {
    await withMysqlConnection(async conn => {
      const r = await masquer.executer(options());
      expect(r.aMasquer.map((l: { id: number }) => l.id).sort()).toEqual([W.vide, RANG, CULTIVAR].sort());
      expect(r.exemples.length).toBeLessThanOrEqual(10);
      expect(r.comptes).toMatchObject({ aMasquer: 3, masquees: 0, dejaMasquees: 0, demasquees: 0 });
      expect(r.comptes.parRaison).toEqual({ C10: 1, C2: 1, "C10 cultivar": 1 });
      expect(r.signales.map((s: { id: number }) => s.id)).toEqual([RANG_PLEIN]);
      expect(r.comptes.plantesPubliquesApres).toBe(r.comptes.plantes - r.comptes.dejaMasqueesToutes - 3);
      expect(await masquees(conn)).toEqual([{ id: C6, raison: expect.stringMatching(/^C6/) }]);
    });
  }, 60_000);

  it("--appliquer masque, avec la raison ; une fiche qui a un contenu reste publique", async () => {
    await withMysqlConnection(async conn => {
      const r = await masquer.executer(options({ appliquer: true }));
      expect(r.comptes).toMatchObject({ aMasquer: 3, masquees: 3 });
      const m = await masquees(conn);
      expect(m.map(l => l.id)).toEqual([W.vide, RANG, CULTIVAR, C6].sort((a, b) => a - b));
      expect(m.find(l => l.id === W.vide)!.raison).toMatch(/^C10 : importée de Wikidata, sans contenu/);
      expect(m.find(l => l.id === RANG)!.raison).toMatch(/^C2 : rang de classification/);
      expect(m.find(l => l.id === CULTIVAR)!.raison).toMatch(/^C10 : cultivar importé sans contenu/);
      const origines = await lignes(conn, "SELECT DISTINCT origine FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", ENTRE);
      expect(origines).toEqual([{ origine: ORIGINE_N3 }]);
    });
  }, 60_000);

  it("relancé, il recalcule : rien de plus ; une fiche qui a reçu un contenu est démasquée, archivée d'abord", async () => {
    await withMysqlConnection(async conn => {
      const r1 = await masquer.executer(options({ appliquer: true }));
      expect(r1.comptes).toMatchObject({ aMasquer: 0, masquees: 0, dejaMasquees: 3, demasquees: 0 });

      await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source) VALUES (?, 1, 'essai N3D')", [W.vide]);
      const r2 = await masquer.executer(options({ appliquer: true }));
      expect(r2.comptes).toMatchObject({ aMasquer: 0, dejaMasquees: 2, demasquees: 1 });
      expect(r2.aDemasquer.map((l: { id: number }) => l.id)).toEqual([W.vide]);
      expect((await masquees(conn)).map(l => l.id)).toEqual([RANG, CULTIVAR, C6]);
      const a = await lignes(conn, "SELECT valeurs FROM archive_valeurs WHERE origine = ? AND table_nom = 'plantes_masquees' AND ligne_id = ?", [ORIGINE_N3, W.vide]);
      expect(a).toHaveLength(1);
    });
  }, 60_000);

  it("--demasquer retire ses lignes (C10, C2), archivées d'abord, et laisse celles de C6", async () => {
    await withMysqlConnection(async conn => {
      const liste = await masquer.executer(options({ demasquer: true }));
      expect(liste.aDemasquer.map((l: { id: number }) => l.id)).toEqual([RANG, CULTIVAR]);
      expect((await masquees(conn)).map(l => l.id)).toEqual([RANG, CULTIVAR, C6]);

      const r = await masquer.executer(options({ demasquer: true, appliquer: true }));
      expect(r.comptes.demasquees).toBe(2);
      expect(await masquees(conn)).toEqual([{ id: C6, raison: expect.stringMatching(/^C6/) }]);
      const a = await lignes(conn, "SELECT ligne_id FROM archive_valeurs WHERE origine = ? AND table_nom = 'plantes_masquees' AND ligne_id IN (?, ?)", [ORIGINE_N3, RANG, CULTIVAR]);
      expect(a).toHaveLength(2);
    });
  }, 60_000);
});
