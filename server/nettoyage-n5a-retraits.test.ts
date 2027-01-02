/**
 * Lot N5a, partie B : deploy/nettoyage/n5-retraits.mjs, famille par famille, sur la base de test.
 * Lignes inventées, bornées par `entre` (les lignes du test seulement), puis retirées.
 *
 * Pour chaque famille : --liste n'écrit rien ; --appliquer archive puis écrit ; rejoué, rien à
 * faire ; l'archive restitue la ligne. B7 (couples-famille) ne part pas sans son nom. B8 : les
 * quatre valeurs témoins du brief.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as retraits from "../deploy/nettoyage/n5-retraits.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { restituer } from "../deploy/nettoyage/commun.mjs";

const ID = 9_781_000;
const ENTRE: [number, number] = [ID, ID + 999];
const ORIGINE = "nettoyage-N5a";

// B1
const [LE_RETIRE, LE_DESIGNE, LE_GARDE] = [ID + 1, ID + 2, ID + 3];
const [CJ_RETIRE, CJ_DESIGNE, CJ_GARDE] = [ID + 1, ID + 2, ID + 3];
// B2 à B4
const [MS_GARDE, MS_DEJA, MS_RETIRE, MS_REFUSE] = [ID + 11, ID + 12, ID + 13, ID + 14];
const [FR_ORPHELIN, FR_ORPHELIN_2, FR_GARDE, FR_DEJA, FR_PROBABLE, FR_SUR_RETIRE] = [ID + 21, ID + 22, ID + 23, ID + 24, ID + 25, ID + 26];
// B5, B6, B7
const [RC1, RC2] = [ID + 31, ID + 32];
const MO = (n: number) => ID + 40 + n;
const ML = (n: number) => ID + 50 + n;
const [RM1, RM2] = [ID + 61, ID + 62];
const [RR1, RR2] = [ID + 63, ID + 64];
const PL = ID + 71;
// B8
const MI = (n: number) => ID + 80 + n;

const IUPAC: Record<number, string | null> = {
  1: "(Z)-hex-3-en-1-ol",
  2: "3,7-dimethylocta-1,6-dien-3-ol",
  3: "CCC=CCCO",
  4: "CN[C@H]1CCCCC(=O)C1",
  5: "  CCO  ",
  6: "C",
  7: null,
};

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM litterature_liens WHERE entite_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM litterature_lots WHERE id BETWEEN ? AND ?", ENTRE);
    for (const t of [
      "leaf_economies",
      "curated_journeys",
      "sample_images",
      "journey_items",
      "perfumum_manuscripts",
      "text_fragments",
      "molecules_recettes",
      "recette_raw_materials",
      "raw_materials",
      "recettes",
      "molecules",
      "plants",
      "bibliography_entries",
    ])
      await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query(
      "DELETE FROM archive_valeurs WHERE origine = ? AND (ligne_id BETWEEN ? AND ? OR JSON_EXTRACT(valeurs, '$.plant_id') BETWEEN ? AND ?)",
      [ORIGINE, ...ENTRE, ...ENTRE]
    );
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    // B1 : essais.
    await cloner(conn, "leaf_economies", { id: LE_RETIRE, sample_id: "TEST-IMG-N5A-1" });
    await cloner(conn, "leaf_economies", { id: LE_DESIGNE, sample_id: "TEST-IMG-N5A-2" });
    await cloner(conn, "leaf_economies", { id: LE_GARDE, sample_id: "N5A-ECHANTILLON" });
    await cloner(conn, "sample_images", { id: ID + 2, leaf_economy_id: LE_DESIGNE, plant_id: null });
    await cloner(conn, "curated_journeys", { id: CJ_RETIRE, code: "TEST-JOURNEY-N5A-1" });
    await cloner(conn, "curated_journeys", { id: CJ_DESIGNE, code: "TEST-JOURNEY-N5A-2" });
    await cloner(conn, "curated_journeys", { id: CJ_GARDE, code: "N5A-PARCOURS" });
    await cloner(conn, "journey_items", { id: ID + 2, journey_id: CJ_DESIGNE, plant_id: null, molecule_id: null, terroir_id: null });
    // B2 à B4 : manuscrits et fragments.
    await cloner(conn, "perfumum_manuscripts", { id: MS_GARDE, manuscript_id: "N5A-MS-GARDE", notes: "Note d'origine" });
    await cloner(conn, "perfumum_manuscripts", { id: MS_DEJA, manuscript_id: "N5A-MS-DEJA", notes: `${retraits.PHRASE_NON_VERIFIE}\nDéjà marqué.` });
    await cloner(conn, "perfumum_manuscripts", { id: MS_RETIRE, manuscript_id: "MS_0007" });
    await cloner(conn, "perfumum_manuscripts", { id: MS_REFUSE, manuscript_id: "MS_0008" });
    const fragment = (id: number, manuscrit: string, valeurs: Ligne = {}) =>
      cloner(conn, "text_fragments", { id, manuscript_id: manuscrit, evidence_level: "confirmed", notes: null, ...valeurs });
    await fragment(FR_ORPHELIN, "N5A-MS-ABSENT");
    await fragment(FR_ORPHELIN_2, "N5A-MS-ABSENT-2");
    await fragment(FR_GARDE, "N5A-MS-GARDE");
    await fragment(FR_DEJA, "N5A-MS-GARDE", { evidence_level: "hypothetical", notes: `${retraits.PHRASE_NON_VERIFIE}\nDéjà marqué.` });
    await fragment(FR_PROBABLE, "N5A-MS-GARDE", { evidence_level: "probable" });
    await fragment(FR_SUR_RETIRE, "MS_0008");
    // B5 à B7.
    for (const id of [RC1, RC2]) await cloner(conn, "recettes", { id, name: `N5A recette ${id}` });
    for (let n = 1; n <= 6; n++) await cloner(conn, "molecules", { id: MO(n), name: `N5A molécule ${n}`, iupac_name: null });
    const notesMr: Array<[number, number, number, string | null]> = [
      [1, 1, RC1, "Auto-liaison par famille botanique"],
      [2, 2, RC1, "Recette AUTO-GÉNÉRÉE (v2)"],
      [3, 3, RC1, "lien posé automatiquement"],
      [4, 4, RC2, "Note manuelle de Ted"],
      [5, 5, RC2, null],
      [6, 5, RC1, "auto-generee, sans accent"], // retiré : le pli ôte les accents, comme le LIKE de la base
    ];
    for (const [n, m, r, notes] of notesMr) await cloner(conn, "molecules_recettes", { id: ML(n), molecule_id: MO(m), recette_id: r, notes });
    for (const id of [RM1, RM2]) await cloner(conn, "raw_materials", { id, name: `N5A matière ${id}`, plant_id: null });
    await cloner(conn, "recette_raw_materials", { id: RR1, recette_id: RC1, raw_material_id: RM1, notes: "Auto-liaison" });
    await cloner(conn, "recette_raw_materials", { id: RR2, recette_id: RC1, raw_material_id: RM2, notes: "fournisseur de Grasse" });
    await cloner(conn, "plants", { id: PL, name: "N5A plante" });
    const couples: Array<[number, string | null, string | null]> = [
      [1, "auto-liaison (famille Lamiaceae)", null], // retiré
      [2, "Auto-Liaison", ""], // retiré : source vide
      [3, "auto-liaison", "GC-MS, 2019"], // gardé : une source
      [4, "auto-liaison", null], // gardé : un article
      [5, "auto-liaison", null], // retiré : l'article est rejeté
      [6, "Relevé de Ted", null], // hors de la famille
    ];
    for (const [m, notes, source] of couples) await cloner(conn, "plant_molecules", { plant_id: PL, molecule_id: MO(m), notes, source });
    await cloner(conn, "bibliography_entries", { id: ID + 90, title: "N5A article" });
    await conn.query("INSERT INTO litterature_lots (id, nature, methode, etat) VALUES (?, 'file', 'A', 'fini')", [ID + 95]);
    for (const [m, statut, id] of [
      [4, "automatique", ID + 91],
      [5, "rejeté", ID + 92],
    ] as const) {
      await conn.query(
        `INSERT INTO litterature_liens (id, entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, lot_id)
         VALUES (?, 'couple', ?, ?, ?, 'A', 'lotus', 'mentionne', ?, ?)`,
        [id, PL, MO(m), ID + 90, statut, ID + 95]
      );
    }
    // B8.
    for (const [n, iupac] of Object.entries(IUPAC)) await cloner(conn, "molecules", { id: MI(Number(n)), name: `N5A iupac ${n}`, iupac_name: iupac, smiles: "CCO" });
  });
}, 120_000);
afterAll(() => withMysqlConnection(nettoyer));

const executer = (familles: string[], appliquer = false) => withMysqlConnection(conn => retraits.executer(conn, { familles, appliquer, entre: ENTRE }));
const famille = (r: { familles: Array<{ famille: string }> }, nom: string) => r.familles.find(f => f.famille === nom) as Record<string, unknown> & { aEcrire: number; ecrites: number; refusees: Array<{ id: unknown; motif: string }> };

/** Une photographie des lignes du test, table par table. */
async function photo(): Promise<string> {
  return withMysqlConnection(async conn => {
    const out: Record<string, Ligne[]> = {};
    for (const t of ["leaf_economies", "curated_journeys", "perfumum_manuscripts", "text_fragments", "molecules_recettes", "recette_raw_materials", "molecules"])
      out[t] = await lignes(conn, `SELECT * FROM \`${t}\` WHERE id BETWEEN ? AND ? ORDER BY id`, ENTRE);
    out.plant_molecules = await lignes(conn, "SELECT * FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY molecule_id", ENTRE);
    out.archive = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ?", [ORIGINE]);
    return JSON.stringify(out);
  });
}
const ids = (table: string) => withMysqlConnection(async conn => (await lignes(conn, `SELECT id FROM \`${table}\` WHERE id BETWEEN ? AND ? ORDER BY id`, ENTRE)).map(l => Number(l.id)));
const archive = (table: string, ligneId: number) =>
  withMysqlConnection(async conn => (await lignes(conn, "SELECT id, raison FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND ligne_id = ? ORDER BY id", [ORIGINE, table, ligneId]))[0]);

describe("lot N5a, B : reconnaître un SMILES (B8)", () => {
  it("les quatre valeurs témoins du brief", () => {
    expect(retraits.estUnSmiles("(Z)-hex-3-en-1-ol")).toBe(false);
    expect(retraits.estUnSmiles("3,7-dimethylocta-1,6-dien-3-ol")).toBe(false);
    expect(retraits.estUnSmiles("CCC=CCCO")).toBe(true);
    expect(retraits.estUnSmiles("CN[C@H]1CCCCC(=O)C1")).toBe(true);
  });
  it("espaces de bord ôtés ; deux atomes au moins ; Cl et Br comptent pour un", () => {
    expect(retraits.estUnSmiles("  CCO  ")).toBe(true);
    expect(retraits.estUnSmiles("C")).toBe(false);
    expect(retraits.estUnSmiles("[Na+]")).toBe(false);
    expect(retraits.estUnSmiles("ClCCBr")).toBe(true);
    expect(retraits.estUnSmiles("Cl")).toBe(false);
    expect(retraits.estUnSmiles("")).toBe(false);
    expect(retraits.estUnSmiles(null)).toBe(false);
    expect(retraits.estUnSmiles("linalool")).toBe(false);
  });
});

describe("lot N5a, B : la commande", () => {
  it("sans --famille : toutes, sauf couples-famille, qui demande son nom en toutes lettres", () => {
    expect(retraits.famillesDemandees(null)).toEqual(["essais", "fragments", "manuscrits", "non-verifie", "liens-recettes", "liens-matieres", "iupac-smiles"]);
    expect(retraits.famillesDemandees("couples-famille")).toEqual(["couples-famille"]);
    expect(retraits.famillesDemandees("fragments")).toEqual(["fragments"]);
    expect(() => retraits.famillesDemandees("couples")).toThrow(/inconnue/);
  });
});

describe("lot N5a, B : les familles sur la base", () => {
  it("--liste n'écrit rien, et compte", async () => {
    const avant = await photo();
    const r = await executer(retraits.FAMILLES);
    expect(await photo()).toBe(avant);
    const compte = Object.fromEntries(r.familles.map((f: { famille: string; aEcrire: number }) => [f.famille, f.aEcrire]));
    expect(compte).toEqual({
      essais: 2,
      fragments: 2,
      manuscrits: 1,
      "non-verifie": 2,
      "liens-recettes": 4,
      "liens-matieres": 1,
      "couples-famille": 3,
      "iupac-smiles": 3,
    });
    expect(r.aEcrire).toBe(18);
    expect(r.ecrites).toBe(0);
    expect(retraits.decrire(r).trim().split("\n").at(-1)).toBe("Lignes : 18 à écrire, 0 écrites.");
  });

  it("les refus sont nommés : une ligne d'essai désignée, un manuscrit qu'un fragment gardé désigne, un fragment qui n'est plus « confirmed »", async () => {
    const r = await executer(["essais", "manuscrits", "non-verifie"]);
    expect(famille(r, "essais").refusees.map(x => x.id).sort()).toEqual([LE_DESIGNE, CJ_DESIGNE].sort());
    expect(famille(r, "essais").refusees.map(x => x.motif).join(" ")).toMatch(/sample_images.*journey_items|journey_items.*sample_images/s);
    expect(famille(r, "manuscrits").refusees).toEqual([expect.objectContaining({ id: MS_REFUSE, motif: expect.stringMatching(/fragment/) })]);
    expect(famille(r, "non-verifie").refusees).toEqual([expect.objectContaining({ id: FR_PROBABLE, motif: expect.stringMatching(/probable/) })]);
  });

  it("B7 : les couples gardés sont listés (une source, un article)", async () => {
    const f = famille(await executer(["couples-famille"]), "couples-famille");
    expect(f.aEcrire).toBe(3);
    expect((f.gardesSource as unknown[]).length).toBe(1);
    expect((f.gardesArticle as unknown[]).length).toBe(1);
  });

  it("B8 : dix exemples au plus de chaque côté", async () => {
    const f = famille(await executer(["iupac-smiles"]), "iupac-smiles");
    expect((f.exemplesVides as Array<{ id: number }>).map(e => e.id).sort()).toEqual([MI(3), MI(4), MI(5)]);
    expect((f.exemplesGardes as Array<{ id: number }>).map(e => e.id).sort()).toEqual([MI(1), MI(2), MI(6)]);
  });

  it("--appliquer : chaque famille archive d'abord, puis écrit ; les refus ne bougent pas", async () => {
    const r = await executer(retraits.FAMILLES, true);
    expect(r.ecrites).toBe(18);
    expect(retraits.decrire(r).trim().split("\n").at(-1)).toBe("Lignes : 18 à écrire, 18 écrites.");

    expect(await ids("leaf_economies")).toEqual([LE_DESIGNE, LE_GARDE]);
    expect(await ids("curated_journeys")).toEqual([CJ_DESIGNE, CJ_GARDE]);
    expect(await ids("text_fragments")).toEqual([FR_GARDE, FR_DEJA, FR_PROBABLE, FR_SUR_RETIRE]);
    expect(await ids("perfumum_manuscripts")).toEqual([MS_GARDE, MS_DEJA, MS_REFUSE]);
    expect(await ids("molecules_recettes")).toEqual([ML(4), ML(5)]);
    expect(await ids("recette_raw_materials")).toEqual([RR2]);

    await withMysqlConnection(async conn => {
      const [fg] = await lignes(conn, "SELECT evidence_level, notes FROM text_fragments WHERE id = ?", [FR_GARDE]);
      expect(fg.evidence_level).toBe("hypothetical");
      expect(String(fg.notes)).toBe(retraits.PHRASE_NON_VERIFIE);
      const [mg] = await lignes(conn, "SELECT notes FROM perfumum_manuscripts WHERE id = ?", [MS_GARDE]);
      expect(String(mg.notes)).toBe(`${retraits.PHRASE_NON_VERIFIE}\nNote d'origine`);
      const [fp] = await lignes(conn, "SELECT evidence_level, notes FROM text_fragments WHERE id = ?", [FR_PROBABLE]);
      expect([fp.evidence_level, fp.notes]).toEqual(["probable", null]);
      const couples = await lignes(conn, "SELECT molecule_id FROM plant_molecules WHERE plant_id = ? ORDER BY molecule_id", [PL]);
      expect(couples.map(l => Number(l.molecule_id))).toEqual([MO(3), MO(4), MO(6)]);
      const iupac = await lignes(conn, "SELECT id, iupac_name, smiles FROM molecules WHERE id BETWEEN ? AND ? ORDER BY id", [MI(1), MI(7)]);
      expect(iupac.map(l => l.iupac_name)).toEqual([IUPAC[1], IUPAC[2], null, null, null, "C", null]);
      expect(iupac.every(l => l.smiles === "CCO")).toBe(true);
    });

    for (const [table, id] of [
      ["leaf_economies", LE_RETIRE],
      ["curated_journeys", CJ_RETIRE],
      ["text_fragments", FR_ORPHELIN],
      ["perfumum_manuscripts", MS_RETIRE],
      ["text_fragments", FR_GARDE],
      ["perfumum_manuscripts", MS_GARDE],
      ["molecules_recettes", ML(1)],
      ["recette_raw_materials", RR1],
      ["molecules", MI(3)],
    ] as const) {
      const a = await archive(table, id);
      expect(a, `${table} ${id}`).toBeTruthy();
      expect(String(a.raison), `${table} ${id}`).toMatch(/N5a/);
    }
  });

  it("rejoué : rien à écrire", async () => {
    const avant = await photo();
    const r = await executer(retraits.FAMILLES, true);
    expect(r.aEcrire).toBe(0);
    expect(r.ecrites).toBe(0);
    expect(await photo()).toBe(avant);
  });

  it("une recette qui a perdu toutes ses molécules se lit sans erreur", async () => {
    const visiteur = appRouter.createCaller(createPublicContext());
    const fiche = await visiteur.recette.getById({ id: RC1 });
    expect(fiche).toBeTruthy();
    await expect(visiteur.recetteRawMaterials.getByRecette(RC1)).resolves.toBeDefined();
    await expect(visiteur.research.getTransformationsAffectingRecipe(RC1)).resolves.toBeDefined();
  });

  it("l'archive restitue la ligne : retirée, ou écrite", async () => {
    await withMysqlConnection(async conn => {
      // Un lien recette–molécule retiré.
      await restituer(conn, (await archive("molecules_recettes", ML(1))).id);
      const [ml] = await lignes(conn, "SELECT molecule_id, recette_id, notes FROM molecules_recettes WHERE id = ?", [ML(1)]);
      expect(ml).toEqual({ molecule_id: MO(1), recette_id: RC1, notes: "Auto-liaison par famille botanique" });
      // Un couple sans identifiant : la clé est dans ligne_cle.
      const [a] = await lignes(
        conn,
        "SELECT id, ligne_cle FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules' AND JSON_EXTRACT(valeurs, '$.plant_id') = ? AND JSON_EXTRACT(valeurs, '$.molecule_id') = ?",
        [ORIGINE, PL, MO(1)]
      );
      expect(String(a.ligne_cle)).toMatch(new RegExp(`"plant_id": ?${PL}`));
      await restituer(conn, a.id);
      expect(await lignes(conn, "SELECT notes FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [PL, MO(1)])).toEqual([
        { notes: "auto-liaison (famille Lamiaceae)" },
      ]);
      // Une valeur écrite : le nom IUPAC, le fragment marqué.
      await restituer(conn, (await archive("molecules", MI(3))).id, { remplacer: true });
      expect((await lignes(conn, "SELECT iupac_name FROM molecules WHERE id = ?", [MI(3)]))[0].iupac_name).toBe("CCC=CCCO");
      await restituer(conn, (await archive("text_fragments", FR_GARDE)).id, { remplacer: true });
      expect(await lignes(conn, "SELECT evidence_level, notes FROM text_fragments WHERE id = ?", [FR_GARDE])).toEqual([{ evidence_level: "confirmed", notes: null }]);
      // Une ligne d'essai retirée.
      await restituer(conn, (await archive("leaf_economies", LE_RETIRE)).id);
      expect((await lignes(conn, "SELECT sample_id FROM leaf_economies WHERE id = ?", [LE_RETIRE]))[0].sample_id).toBe("TEST-IMG-N5A-1");
    });
  });
});
