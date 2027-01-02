/**
 * Lot N5a, partie C : deploy/nettoyage/n5-fusions.mjs, sur la base de test, avec des notices et
 * des matières inventées puis retirées. Les décisions passent en paramètre (`decisions`), comme au
 * lot N2 : l'annexe (deploy/nettoyage/n5/) n'est lue que par la commande.
 *
 * Une fusion de notices redirige un lien et règle un lien en conflit ; elle est refusée quand les
 * titres pliés diffèrent, ou quand les deux notices ont chacune une entrée décrite (entrees_notion).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as fusions from "../deploy/nettoyage/n5-fusions.mjs";

const ID = 9_782_000;
const ENTRE: [number, number] = [ID, ID + 999];
const ORIGINE = "nettoyage-N5a";

const [GARDE, ABSORBE] = [ID + 1, ID + 2];
const [TITRE_A, TITRE_B] = [ID + 3, ID + 4];
const [DECRITE_A, DECRITE_B] = [ID + 5, ID + 6];
const [MOL, PLANTE] = [ID + 11, ID + 12];
const [MAT_GARDE, MAT_ABSORBEE] = [ID + 21, ID + 22];
const AXE = ID + 31;

const decisions = {
  articles: [
    { garder: GARDE, absorber: ABSORBE, groupe: "T01" },
    { garder: TITRE_A, absorber: TITRE_B, groupe: "T02" },
    { garder: DECRITE_A, absorber: DECRITE_B, groupe: "T03" },
  ],
  matieres: [{ garder: MAT_GARDE, absorber: MAT_ABSORBEE, raison: "même nom" }],
};

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM bibliography_axis_links WHERE bibliography_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM fusions WHERE origine = ? AND garde_id BETWEEN ? AND ?", [ORIGINE, ...ENTRE]);
    for (const t of ["bibliography_entries", "raw_materials", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND ligne_id BETWEEN ? AND ?", [ORIGINE, ...ENTRE]);
    await conn.query(
      "DELETE FROM archive_valeurs WHERE origine = ? AND table_nom IN ('bibliography_entity_links', 'bibliography_axis_links') AND JSON_EXTRACT(valeurs, '$.bibliography_id') BETWEEN ? AND ?",
      [ORIGINE, ...ENTRE]
    );
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const notice = (id: number, title: string, doi: string | null = null) => cloner(conn, "bibliography_entries", { id, title, doi, entry_key: `n5a-${id}` });
    await notice(GARDE, "Essential oils of Lavandula: a review (2nd ed.)", "10.9999/n5a.1");
    await notice(ABSORBE, "ESSENTIAL OILS OF LAVANDULA — A REVIEW, 2nd éd.");
    await notice(TITRE_A, "Essential oils of Lavandula angustifolia");
    await notice(TITRE_B, "Essential oils of Lavandula latifolia");
    await notice(DECRITE_A, "Rose oil composition");
    await notice(DECRITE_B, "Rose Oil Composition");
    await cloner(conn, "molecules", { id: MOL, name: "N5A molécule" });
    await cloner(conn, "plants", { id: PLANTE, name: "N5A plante" });
    // Le lien vers la plante est sur les deux notices (conflit) ; celui vers la molécule, sur l'absorbée seule.
    await cloner(conn, "bibliography_entity_links", { id: ID + 41, bibliography_id: GARDE, entity_type: "plant", entity_id: PLANTE });
    await cloner(conn, "bibliography_entity_links", { id: ID + 42, bibliography_id: ABSORBE, entity_type: "plant", entity_id: PLANTE });
    await cloner(conn, "bibliography_entity_links", { id: ID + 43, bibliography_id: ABSORBE, entity_type: "molecule", entity_id: MOL });
    await cloner(conn, "bibliography_axis_links", { id: ID + 44, bibliography_id: ABSORBE, axis_id: AXE });
    for (const [n, entree] of [
      [1, DECRITE_A],
      [2, DECRITE_B],
    ])
      await conn.query("INSERT INTO entrees_notion (id, bibliography_entry_id, methode) VALUES (?, ?, 'essai')", [ID + 50 + n, entree]);
    await cloner(conn, "raw_materials", { id: MAT_GARDE, name: "Absolue N5A", plant_id: null });
    await cloner(conn, "raw_materials", { id: MAT_ABSORBEE, name: "Absolue  n5a", plant_id: null });
  });
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

const executer = (appliquer: boolean, familles = ["articles", "matieres"]) => withMysqlConnection(conn => fusions.executer(conn, { appliquer, familles, decisions }));
const existe = (table: string, id: number) => withMysqlConnection(async conn => (await lignes(conn, `SELECT id FROM \`${table}\` WHERE id = ?`, [id])).length === 1);
const derniere = (r: unknown) => fusions.decrire(r).trim().split("\n").at(-1);

describe("lot N5a, C : l'annexe", () => {
  it("196 fusions de notices, 178 groupes ; aucune notice gardée et absorbée à la fois ; une matière", () => {
    const { articles, matieres } = fusions.lireDecisions();
    expect(articles).toHaveLength(196);
    expect(new Set(articles.map((l: { groupe: string }) => l.groupe)).size).toBe(178);
    const gardees = new Set(articles.map((l: { garder: string }) => l.garder));
    const absorbees = articles.map((l: { absorber: string }) => l.absorber);
    expect(new Set(absorbees).size).toBe(196);
    expect(absorbees.filter((a: string) => gardees.has(a))).toEqual([]);
    expect(matieres).toEqual([expect.objectContaining({ garder: "120163", absorber: "510007" })]);
  });

  it("le pli d'un titre : sans accents, en minuscules, tout autre signe changé en espace", () => {
    expect(fusions.plier("ESSENTIAL OILS OF LAVANDULA — A REVIEW, 2nd éd.")).toBe("essential oils of lavandula a review 2nd ed");
    expect(fusions.plier("Essential oils of Lavandula: a review (2nd ed.)")).toBe("essential oils of lavandula a review 2nd ed");
    expect(fusions.plier("α-Pinène")).toBe("α pinene");
  });
});

describe("lot N5a, C : les fusions sur la base", () => {
  it("--liste : n'écrit rien ; deux refus, nommés ; les liens à rediriger et en conflit comptés", async () => {
    const r = await executer(false);
    const [faite, titres, decrites] = r.operations.filter((o: { table: string }) => o.table === "bibliography_entries");
    expect(faite).toMatchObject({ garde: GARDE, absorbe: ABSORBE, etat: "a-faire" });
    const liens = faite.references.find((b: { table: string }) => b.table === "bibliography_entity_links");
    expect(liens).toMatchObject({ lignes: 2, redirigees: 1, conflits: 1 });
    expect(titres).toMatchObject({ etat: "refusee", motif: expect.stringMatching(/titres/) });
    expect(decrites).toMatchObject({ etat: "refusee", motif: expect.stringMatching(/entrees_notion/) });
    expect(r.parTable).toMatchObject({ bibliography_entity_links: 2, bibliography_axis_links: 1 });
    expect(r.refusees).toBe(2);
    expect(await existe("bibliography_entries", ABSORBE)).toBe(true);
    expect(derniere(r)).toMatch(/^Lignes : \d+ à écrire, 0 écrites\.$/);
  });

  it("--appliquer : la notice absorbée disparaît, son lien est redirigé, le lien en conflit retiré ; les refusées restent", async () => {
    const r = await executer(true);
    expect(r.faites).toBe(2);
    expect(await existe("bibliography_entries", ABSORBE)).toBe(false);
    expect(await existe("raw_materials", MAT_ABSORBEE)).toBe(false);
    for (const id of [TITRE_A, TITRE_B, DECRITE_A, DECRITE_B]) expect(await existe("bibliography_entries", id)).toBe(true);
    await withMysqlConnection(async conn => {
      const l = await lignes(conn, "SELECT bibliography_id, entity_type, entity_id FROM bibliography_entity_links WHERE bibliography_id IN (?, ?) ORDER BY entity_type", [GARDE, ABSORBE]);
      expect(l).toEqual([
        { bibliography_id: GARDE, entity_type: "molecule", entity_id: MOL },
        { bibliography_id: GARDE, entity_type: "plant", entity_id: PLANTE },
      ]);
      expect((await lignes(conn, "SELECT bibliography_id FROM bibliography_axis_links WHERE id = ?", [ID + 44]))[0].bibliography_id).toBe(GARDE);
      const f = await lignes(conn, "SELECT table_nom, garde_id, absorbe_id FROM fusions WHERE origine = ? AND garde_id BETWEEN ? AND ? ORDER BY table_nom", [ORIGINE, ...ENTRE]);
      expect(f).toEqual([
        { table_nom: "bibliography_entries", garde_id: GARDE, absorbe_id: ABSORBE },
        { table_nom: "raw_materials", garde_id: MAT_GARDE, absorbe_id: MAT_ABSORBEE },
      ]);
      const a = await lignes(conn, "SELECT ligne_id FROM archive_valeurs WHERE origine = ? AND table_nom = 'bibliography_entries' AND ligne_id IN (?, ?) ORDER BY ligne_id", [
        ORIGINE,
        GARDE,
        ABSORBE,
      ]);
      expect(a.map(x => x.ligne_id)).toEqual([GARDE, ABSORBE]);
    });
    const d = derniere(r);
    const [, aEcrire, ecrites] = /^Lignes : (\d+) à écrire, (\d+) écrites\.$/.exec(d) ?? [];
    expect(Number(aEcrire)).toBeGreaterThan(0);
    expect(ecrites).toBe(aEcrire);
  });

  it("rejoué : déjà faites, rien à écrire", async () => {
    const r = await executer(true);
    expect(r.faites).toBe(0);
    expect(r.dejaFaites).toBe(2);
    expect(derniere(r)).toBe("Lignes : 0 à écrire, 0 écrites.");
  });

  it("une matière au nom différent est refusée", async () => {
    await withMysqlConnection(async conn => {
      await cloner(conn, "raw_materials", { id: ID + 23, name: "Absolue N5A", plant_id: null });
      await cloner(conn, "raw_materials", { id: ID + 24, name: "Essence N5A", plant_id: null });
      const r = await fusions.executer(conn, { appliquer: true, familles: ["matieres"], decisions: { matieres: [{ garder: ID + 23, absorber: ID + 24 }] } });
      expect(r.operations[0]).toMatchObject({ etat: "refusee", motif: expect.stringMatching(/noms/) });
    });
    expect(await existe("raw_materials", ID + 24)).toBe(true);
  });
});
