/**
 * Lot S1 : les énoncés visibles, sur la base de test (noms inventés, aucune note de Ted).
 *
 * Six énoncés : E1 canonique, E2 candidat, E3 à vérifier, E4 rejeté, E5 masqué à la main, E6 sans
 * échelle. Des ponts acceptés et candidats vers une plante, une molécule, un axe, un thème, un
 * lieu-période ; une notice publique (F1), une notice masquée (F2), une plante masquée (P2).
 * Chaque lecture est jouée en visiteur puis en administrateur ; puis les écritures de
 * l'administration (publier, règle, relier, délier, propositions) et les deux scripts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createOpenAlexClient, resetOpenAlexClient } from "./_core/openalex";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { proposerAxesParEtiquettes } from "./sources/etiquettesAxes";
// @ts-expect-error module JavaScript sans types
import { executer as publierParLeScript } from "../deploy/sources/s1-publier-enonces.mjs";
// @ts-expect-error module JavaScript sans types
import { executer as retablirJustifications } from "../deploy/sources/s1-justifications-archivees.mjs";

const ID = 9_814_000;
const J = "lots1";
const P = (n: number) => ID + n;
const M = (n: number) => ID + 100 + n;
const F = (n: number) => ID + 200 + n;
const E = (n: number) => ID + 300 + n;
const R = (n: number) => ID + 400 + n;
const AXE = ID + 500;
const AUTRE_AXE = ID + 501;
const THEME = ID + 510;
const LIEU = ID + 520;
const DOC = ID + 530;
const SECRET = `source-secrete-${J}`;
const LIEN_NOTES = "https://www.notion.so/invente-0123456789";
const DEUX_MO = 2 * 1024 * 1024;

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const sql = async (requete: string, params: unknown[] = []): Promise<any[]> =>
  withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as any[];
  });
const enBase = async (n: number) => (await sql("SELECT * FROM enonces WHERE id = ?", [E(n)]))[0];
const archives = async (table: string, id: number) => Number((await sql("SELECT COUNT(*) AS n FROM archive_valeurs WHERE table_nom = ? AND ligne_id = ?", [table, id]))[0].n);

async function nettoyer() {
  const entre = [ID, ID + 999];
  await sql("DELETE FROM archive_valeurs WHERE ligne_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM enonce_entree_liens WHERE enonce_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM enonce_document_liens WHERE enonce_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM enonces WHERE id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM documents_travail WHERE id = ?", [DOC]);
  await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM litterature_fiches WHERE doi LIKE ?", [`10.9999/${J}%`]);
  await sql("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ? OR doi LIKE ?", [...entre, `10.9999/${J}%`]);
  await sql("DELETE FROM theme_axe WHERE thematic_axis_id = ?", [THEME]);
  await sql("DELETE FROM thematic_axes WHERE id = ?", [THEME]);
  await sql("DELETE FROM research_axes WHERE id IN (?, ?)", [AXE, AUTRE_AXE]);
  await sql("DELETE FROM lieux_periodes WHERE id = ?", [LIEU]);
  await sql("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM molecules WHERE id BETWEEN ? AND ?", entre);
  await sql("DELETE FROM plants WHERE id BETWEEN ? AND ?", entre);
}

const pont = (n: number, enonce: number, champ: string, type: string, table: string, cible: number, statut: string, libelle: string) =>
  sql(
    `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut)
     VALUES (?, 'enonces', ?, ?, ?, ?, ?, ?, 'essai', ?)`,
    [R(n), enonce, champ, type, cible, `${table}:${cible}`, libelle, statut]
  );

beforeAll(async () => {
  await nettoyer();
  for (const n of [1, 2]) await sql("INSERT INTO plants (id, name, latin_name, category) VALUES (?, ?, ?, 'autre')", [P(n), `Plante ${n} ${J}`, `Planta ${J} ${n}`]);
  await sql("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai', 'test')", [P(2)]);
  await sql("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(1), `Molécule 1 ${J}`]);
  for (const n of [1, 2, 3])
    await sql("INSERT INTO bibliography_entries (id, entry_key, title, year, doi) VALUES (?, ?, ?, ?, ?)", [F(n), `${J}-${n}`, `Notice ${n} ${J}`, 2000 + n, `10.9999/${J}.${n}`]);
  await sql("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [F(2)]);
  for (const [id, code] of [[AXE, "AX91"], [AUTRE_AXE, "AX92"]] as const)
    await sql("INSERT INTO research_axes (id, axis_code, code, name, short_name, emoji, description, color) VALUES (?, ?, ?, ?, 'axe', '•', 'essai', '#000')", [id, code, code, `Axe ${code} ${J}`]);
  await sql("INSERT INTO thematic_axes (id, axis_code, name, meta_axis) VALUES (?, 'TS1', ?, 'other')", [THEME, `Thème ${J}`]);
  await sql("INSERT INTO theme_axe (thematic_axis_id, research_axis_id) VALUES (?, ?)", [THEME, AXE]);
  await sql("INSERT INTO lieux_periodes (id, cle, nom) VALUES (?, ?, ?)", [LIEU, `${J}-lieu`, `Lieu ${J}`]);
  await sql("INSERT INTO documents_travail (id, notion_id, titre) VALUES (?, ?, ?)", [DOC, `${J}-doc`, `Document ${J}`]);

  const enonce = (n: number, statut: string, echelle: string | null, publique: number, publiePar: number | null, sujet: string, date: string) =>
    sql(
      `INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, type_relation, statut, echelle, niveau_preuve, confiance, date_verification,
         justification, sources_texte, sujet_sur_le_site, methode, import_id, publique, publie_par, etiquettes, extrait)
       VALUES (?, ?, ?, ?, 'contient', ?, 'Taxon ↔ Molécule', ?, ?, 'Primaire', 'Haute', ?, ?, ?, ?, 'saisie', 7, ?, ?, ?, ?)`,
      [
        E(n), `corpus-${J}#E${n}`, `Affirmation ${n} ${J} ${"mot ".repeat(n === 1 ? 100 : 1)}`, sujet, `Objet ${n} ${J}`, statut, echelle, date,
        n === 1 ? `Relu dans ${LIEN_NOTES}` : "s", `${SECRET} ${LIEN_NOTES} 10.9999/${J}.${n === 2 ? 3 : 1}`, `${SECRET} sur le site`,
        publique, publiePar, JSON.stringify(n <= 2 ? ["Chimie"] : []), `Extrait ${J}. ${"phrase ".repeat(100)}`,
      ]
    );
  await enonce(1, "Canonique", "Matière", 1, 0, `Sujet commun ${J}`, "2026-12-04");
  await enonce(2, "Candidate", "Corps", 1, 0, `sujet  commun ${J.toUpperCase()}`, "2026-12-03");
  await enonce(3, "À vérifier", "Matière", 1, 0, `Sujet 3 ${J}`, "2026-12-02");
  await enonce(4, "Rejetée", "Matière", 0, null, `Sujet commun ${J}`, "2026-12-06");
  await enonce(5, "Canonique", "Matière", 0, 7, `Sujet commun ${J}`, "2026-12-05");
  await enonce(6, "Canonique", null, 1, 0, `Sujet 6 ${J}`, "2026-12-01");
  for (const n of [1, 3, 5]) await sql("UPDATE enonces SET objet_type = 'Molécule', objet_ref_id = ? WHERE id = ?", [M(1), E(n)]);
  await sql("UPDATE enonces SET sujet_type = 'Taxon', sujet_ref_id = ? WHERE id IN (?)", [P(1), [E(1), E(4), E(5)]]);
  await sql("UPDATE enonces SET sujet_type = 'Taxon', sujet_ref_id = ? WHERE id = ?", [P(2), E(6)]);

  await pont(1, E(1), "sujet", "Taxon", "plants", P(1), "Acceptée", `Plante 1 ${J}`);
  await pont(2, E(1), "objet", "Molécule", "molecules", M(1), "Acceptée", `Molécule 1 ${J}`);
  await pont(3, E(1), "contexte", "Thème", "thematic_axes", THEME, "Acceptée", `Thème ${J}`);
  await pont(4, E(1), "contexte", "Lieu-période", "lieux_periodes", LIEU, "Acceptée", `Lieu ${J}`);
  await pont(5, E(2), "sujet", "Taxon", "plants", P(1), "Candidate", `Plante candidate ${J}`);
  await pont(6, E(2), "contexte", "Axe", "research_axes", AXE, "Acceptée", `AX91 ${J}`);
  await pont(7, E(3), "objet", "Molécule", "molecules", M(1), "Acceptée", `Molécule 1 ${J}`);
  await pont(8, E(3), "contexte", "Axe", "research_axes", AXE, "Candidate", `AX91 ${J}`);
  await pont(9, E(4), "sujet", "Taxon", "plants", P(1), "Acceptée", `Plante 1 ${J}`);
  await pont(10, E(5), "sujet", "Taxon", "plants", P(1), "Acceptée", `Plante 1 ${J}`);
  await pont(11, E(5), "contexte", "Axe", "research_axes", AXE, "Acceptée", `AX91 ${J}`);
  await pont(12, E(6), "sujet", "Taxon", "plants", P(2), "Acceptée", `Plante 2 ${J}`);
  await pont(13, E(5), "objet", "Molécule", "molecules", M(1), "Acceptée", `Molécule 1 ${J}`);
  for (const [e, f] of [[1, 1], [1, 2], [4, 1], [5, 1], [6, 2]]) await sql("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?)", [E(e), F(f)]);
  await sql("INSERT INTO enonce_document_liens (enonce_id, document_id) VALUES (?, ?)", [E(1), DOC]);
}, 60_000);

afterAll(async () => {
  resetOpenAlexClient();
  await nettoyer();
});

const ids = (r: { lignes: Array<{ id: number }> }) => r.lignes.map(l => l.id);
/** Rien de réservé dans une réponse de visiteur. */
function sansRienDeReserve(v: unknown) {
  const t = JSON.stringify(v);
  for (const interdit of [SECRET, "notion.so", `Document ${J}`, `corpus-${J}`, `Plante 2 ${J}`, `Notice 2 ${J}`, `Plante candidate ${J}`, "sourcesTexte", "importId", "SurLeSite", "publiePar", `Affirmation 4 ${J}`, `Affirmation 5 ${J}`])
    expect(t, interdit).not.toContain(interdit);
  expect(Buffer.byteLength(t)).toBeLessThan(DEUX_MO);
}

describe.each([["visiteur", false], ["administrateur", true]] as const)("les lectures publiques, en %s", (_qui, admin) => {
  it("enonces.liste : les publics seulement, du plus récemment vérifié au plus ancien", async () => {
    const r = await appel(admin).enonces.liste({ q: J });
    expect(ids(r)).toEqual([E(1), E(2), E(3), E(6)]);
    expect(r.total).toBe(4);
    sansRienDeReserve(r);
    const [un, deux, , six] = r.lignes;
    expect(un).toMatchObject({ cleCourte: "E1", statut: "Canonique", echelle: "Matière", niveauPreuve: "Primaire", confiance: "Haute", notices: 1 });
    expect(un.assertion).toHaveLength(300);
    expect(un.cibles).toEqual([
      { champ: "sujet", type: "plante", id: P(1), nom: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}` },
      { champ: "objet", type: "molécule", id: M(1), nom: `Molécule 1 ${J}`, adresse: `/molecules/${M(1)}` },
      { champ: "contexte", type: "lieu-période", id: null, nom: `Lieu ${J}`, adresse: null },
    ]);
    expect(un.themes).toEqual([{ id: THEME, code: "TS1", nom: `Thème ${J}`, axeId: AXE }]);
    expect(un.axes).toEqual([{ id: AXE, code: "AX91", nom: `Axe AX91 ${J}`, adresse: "/axes-recherche/AX91", direct: false }]);
    expect(deux).toMatchObject({ cibles: [], themes: [], notices: 0 });
    expect(deux.axes.map((a: any) => [a.id, a.direct])).toEqual([[AXE, true]]);
    expect(six).toMatchObject({ cibles: [], notices: 0 });
  });

  it("ses filtres, ses comptes et ses pages", async () => {
    const liste = (f: object) => appel(admin).enonces.liste({ q: J, ...f });
    expect(ids(await liste({ echelle: "Matière" }))).toEqual([E(1), E(3)]);
    expect(ids(await liste({ echelle: "aucune" }))).toEqual([E(6)]);
    expect(ids(await liste({ statut: "Candidate" }))).toEqual([E(2)]);
    expect(ids(await liste({ statut: "Rejetée" }))).toEqual([]);
    expect(ids(await liste({ typeRelation: "Taxon ↔ Molécule" }))).toHaveLength(4);
    expect(ids(await liste({ axeId: AXE }))).toEqual([E(1), E(2)]);
    expect(ids(await liste({ themeId: THEME }))).toEqual([E(1)]);
    expect(ids(await appel(admin).enonces.liste({ q: SECRET }))).toEqual([]);
    const p = await liste({ limite: 2, decalage: 2 });
    expect([ids(p), p.total, p.suivant]).toEqual([[E(3), E(6)], 4, null]);
    expect((await liste({ limite: 2 })).suivant).toBe(2);
    await expect(liste({ limite: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const { filtres } = await liste({});
    expect(filtres.statuts).toEqual(expect.arrayContaining([{ valeur: "Canonique", n: 2 }, { valeur: "Candidate", n: 1 }, { valeur: "À vérifier", n: 1 }]));
    expect(filtres.statuts.map((s: any) => s.valeur)).not.toContain("Rejetée");
    expect(filtres.echelles).toEqual(expect.arrayContaining([{ valeur: "Matière", n: 2 }, { valeur: null, n: 1 }]));
    expect(filtres.axes.find((a: any) => a.id === AXE)).toMatchObject({ code: "AX91", themes: [{ id: THEME, nom: `Thème ${J}` }] });
  });

  it("enonces.carte : tous les champs publics ; NOT_FOUND pour un énoncé non public ou absent", async () => {
    const c = await appel(admin).enonces.carte({ id: E(1) });
    sansRienDeReserve(c);
    expect(c.enonce).toMatchObject({ id: E(1), cle: "E1", statut: "Canonique", justification: "Relu dans [lien retiré]", etiquettes: ["Chimie"], dateVerification: "2026-12-04" });
    expect(c.enonce.extrait.length).toBeLessThanOrEqual(320);
    expect(c.sujetLie).toMatchObject({ id: P(1), adresse: `/plantes/${P(1)}` });
    expect(c.objetLie).toMatchObject({ id: M(1) });
    expect(c.articles).toEqual([{ id: F(1), titre: `Notice 1 ${J}`, annee: 2001, doi: `10.9999/${J}.1`, adresse: `/articles/${F(1)}`, masquee: false }]);
    expect(c.documents).toEqual([]);
    expect(c.ponts.every((p: any) => p.sigle === "V")).toBe(true);
    expect(c.voisins.provenance).toBe("D");
    expect(c.voisins.memeSujet.enonces.map((v: any) => [v.id, v.cle])).toEqual([[E(2), "E2"]]);
    expect(c.voisins.memeObjet).toMatchObject({ total: 1 });
    expect(c.voisins.memeObjet.enonces.map((v: any) => v.id)).toEqual([E(3)]);
    expect((await appel(admin).enonces.carte({ id: E(2) })).ponts.map((p: any) => p.cibleType)).toEqual(["Axe"]);
    const six = await appel(admin).enonces.carte({ id: E(6) });
    expect(six).toMatchObject({ sujetLie: null, articles: [], ponts: [] });
    expect(six.enonce).toMatchObject({ sujetType: null, sujetRefId: null });
    for (const n of [4, 5, 40]) await expect(appel(admin).enonces.carte({ id: E(n) })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("enonces.parObjet, pour chaque type ; un thème compte pour son axe", async () => {
    const par = (type: string, id: number, o: object = {}) => appel(admin).enonces.parObjet({ type, id, ...o });
    expect(ids(await par("plante", P(1)))).toEqual([E(1)]);
    expect(ids(await par("molecule", M(1)))).toEqual([E(1), E(3)]);
    expect(ids(await par("article", F(1)))).toEqual([E(1)]);
    expect(ids(await par("theme", THEME))).toEqual([E(1)]);
    const axe = await par("axe", AXE);
    expect(axe.lignes.map((l: any) => [l.id, l.via?.nom ?? null])).toEqual([[E(1), `Thème ${J}`], [E(2), null]]);
    expect(ids(await par("axe", AUTRE_AXE))).toEqual([]);
    sansRienDeReserve(axe);
    const page = await par("molecule", M(1), { limite: 1 });
    expect([ids(page), page.total, page.suivant]).toEqual([[E(1)], 2, 1]);
    await expect(par("plante", P(2))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(par("article", F(2))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("relations.voisins et relations.pourquoi", () => {
  const groupe = async (admin: boolean, type: string, id: number, cle: string) =>
    (await appel(admin).relations.voisins({ type, id })).groupes.find((g: any) => g.cle === cle);

  it("un visiteur voit les énoncés publics, par leur pont accepté ; jamais un candidat ni un énoncé masqué", async () => {
    const g = await groupe(false, "plante", P(1), "porte_sur:entrant:énoncé");
    expect(g).toMatchObject({ libelle: "Énoncés du projet", total: 1 });
    expect(g.liens).toEqual([expect.objectContaining({ id: E(1), sigle: "V", adresse: `/enonces/${E(1)}` })]);
    const a = await groupe(false, "article", F(1), "s_appuie_sur:entrant:énoncé");
    expect(a.liens.map((l: any) => [l.id, l.sigle])).toEqual([[E(1), "N"]]);
    for (const [type, id] of [["plante", P(1)], ["article", F(1)], ["molécule", M(1)]] as const) {
      const v = await appel(false).relations.voisins({ type, id });
      sansRienDeReserve(v);
      for (const x of v.groupes) expect(["document", "lieu-période"]).not.toContain(x.type);
    }
  });

  it("l'administration voit tout", async () => {
    const g = await groupe(true, "plante", P(1), "porte_sur:entrant:énoncé");
    expect(g).toMatchObject({ libelle: "Énoncés des notes de Ted", total: 4, parSigle: { V: 3, P: 1 } });
  });

  it("pourquoi : l'énoncé public et ses champs « pour tous » ; NOT_FOUND pour les autres types réservés", async () => {
    const pourquoi = (admin: boolean, a: [string, number], b: [string, number]) => appel(admin).relations.pourquoi({ a: { type: a[0], id: a[1] }, b: { type: b[0], id: b[1] } });
    const v = await pourquoi(false, ["plante", P(1)], ["énoncé", E(1)]);
    expect(v.lignes.map((l: any) => [l.relation, l.sigle, l.details])).toEqual([["porte_sur", "V", []]]);
    expect(v.enonce.details.map((d: any) => d.champ)).toEqual(["assertion", "statut", "echelle", "niveau_preuve", "confiance", "date_verification"]);
    sansRienDeReserve(v);
    expect((await pourquoi(false, ["énoncé", E(2)], ["plante", P(1)])).total).toBe(0);
    for (const b of [["énoncé", E(4)], ["énoncé", E(5)], ["document", DOC], ["lieu-période", LIEU]] as Array<[string, number]>)
      await expect(pourquoi(false, ["plante", P(1)], b)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await pourquoi(true, ["plante", P(1)], ["énoncé", E(2)])).lignes.map((l: any) => l.sigle)).toEqual(["P"]);
    expect((await pourquoi(true, ["énoncé", E(1)], ["thème", THEME])).total).toBe(1);
    expect((await pourquoi(true, ["énoncé", E(2)], ["axe", AXE])).b.nom).toBe(`Axe AX91 ${J}`);
  });
});

describe("l'administration", () => {
  const enonces = () => appel(true).sourcesTed.enonces;

  it("un visiteur n'écrit rien", async () => {
    for (const f of [
      () => appel(false).sourcesTed.enonces.publier({ id: E(1), publique: false }),
      () => appel(false).sourcesTed.enonces.appliquerRegle({ importId: 7, attendu: 0 }),
      () => appel(false).sourcesTed.enonces.relier({ enonceId: E(1), type: "Axe", cibleId: AXE, champ: "contexte" }),
      () => appel(false).sourcesTed.enonces.delier({ enonceId: E(1), articleId: F(1) }),
      () => appel(false).sourcesTed.enonces.bilan(),
      () => appel(false).sourcesTed.rapprochements.proposerArticles(),
      () => appel(false).sourcesTed.rapprochements.proposerAxes(),
    ])
      await expect(f()).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("publier et masquer : archive d'abord ; un énoncé rejeté ne se publie pas", async () => {
    await enonces().publier({ id: E(3), publique: false });
    expect(await enBase(3)).toMatchObject({ publique: 0 });
    expect((await enBase(3)).publie_par).not.toBeNull();
    expect(await archives("enonces", E(3))).toBe(1);
    await enonces().publier({ id: E(3), publique: true });
    expect((await enBase(3)).publique).toBe(1);
    await expect(enonces().publier({ id: E(4), publique: true })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await enonces().liste({ q: J, publication: "masques" })).lignes.map((l: any) => l.id)).toEqual([E(4), E(5)]);
  });

  it("un énoncé rejeté est masqué du même geste ; un énoncé masqué à la main le reste", async () => {
    const statut = (n: number, s: string) => enonces().changerStatut({ id: E(n), statut: s, date: "2026-12-24", justification: "essai" });
    await statut(6, "Rejetée");
    expect(await enBase(6)).toMatchObject({ publique: 0, publie_par: null });
    await statut(6, "Canonique");
    expect((await enBase(6)).publique).toBe(0);
    await statut(5, "À vérifier");
    expect(await enBase(5)).toMatchObject({ publique: 0, publie_par: 7 });
  });

  it("appliquer la règle : le compte d'abord, refusé s'il a changé ; rejetés et masqués à la main laissés", async () => {
    // Lot I1 : la règle ne vise plus qu'un import (ici le n° 7, celui de tous les énoncés d'essai).
    const apercu = (await enonces().apercuRegle({ importId: 7 })).choisi;
    expect(apercu.enonces.map((e: any) => e.id)).toContain(E(6));
    await expect(enonces().appliquerRegle({ importId: 7, attendu: apercu.total + 1 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await enonces().appliquerRegle({ importId: 7, attendu: apercu.total })).publies).toBe(apercu.total);
    expect((await enBase(6)).publique).toBe(1);
    expect((await enBase(5)).publique).toBe(0);
    expect((await enBase(4)).publique).toBe(0);
    expect((await enonces().apercuRegle({ importId: 7 })).choisi.total).toBe(0);
  });

  it("chercher une cible, par type", async () => {
    const chercher = async (type: string, q: string) => (await enonces().chercherCibles({ type, q })).cibles.map((c: any) => c.id);
    expect(await chercher("Taxon", `planta ${J} 1`)).toEqual([P(1)]);
    expect(await chercher("Taxon", String(P(1)))).toEqual([P(1)]);
    expect(await chercher("Molécule", `molécule 1 ${J}`)).toEqual([M(1)]);
    expect(await chercher("Article", `https://doi.org/10.9999/${J.toUpperCase()}.3`)).toEqual([F(3)]);
    expect(await chercher("Axe", "")).toEqual(expect.arrayContaining([AXE, AUTRE_AXE]));
    expect((await enonces().chercherCibles({ type: "Thème", q: J })).cibles).toEqual([expect.objectContaining({ id: THEME, detail: expect.stringContaining("AX91") })]);
    expect(await chercher("Lieu-période", J)).toEqual([LIEU]);
  });

  it("relier à une plante, puis délier : l'énoncé suit, chaque ligne est archivée, la trace reste", async () => {
    // Le sujet de E2 a un pont candidat vers P1 : le relier l'accepte.
    await enonces().relier({ enonceId: E(2), type: "Taxon", cibleId: P(1), champ: "sujet", justification: "relu" });
    expect(await enBase(2)).toMatchObject({ sujet_type: "Taxon", sujet_ref_id: P(1) });
    const [r] = await sql("SELECT * FROM rapprochements_proposes WHERE id = ?", [R(5)]);
    expect(r).toMatchObject({ statut: "Acceptée", justification: "relu" });
    expect(ids(await appel(false).enonces.parObjet({ type: "plante", id: P(1) }))).toEqual([E(1), E(2)]);
    await expect(enonces().relier({ enonceId: E(2), type: "Molécule", cibleId: M(1), champ: "sujet" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(enonces().relier({ enonceId: E(2), type: "Taxon", cibleId: P(1), champ: "contexte" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await enonces().delier({ enonceId: E(2), rapprochementId: R(5) });
    expect(await enBase(2)).toMatchObject({ sujet_type: null, sujet_ref_id: null });
    expect((await sql("SELECT statut FROM rapprochements_proposes WHERE id = ?", [R(5)]))[0].statut).toBe("Rejetée");
    expect(await archives("rapprochements_proposes", R(5))).toBe(2);
    expect(await archives("enonces", E(2))).toBe(2);
  });

  it("relier à un second axe, au contexte : rien n'est écrit sur l'énoncé", async () => {
    const avant = await enBase(2);
    await enonces().relier({ enonceId: E(2), type: "Axe", cibleId: AUTRE_AXE, champ: "contexte" });
    expect(await enBase(2)).toEqual(avant);
    const [r] = await sql("SELECT * FROM rapprochements_proposes WHERE objet_id = ? AND cible_type = 'Axe' AND cible_id = ?", [E(2), AUTRE_AXE]);
    expect(r).toMatchObject({ methode: "manuel", statut: "Acceptée", champ: "contexte" });
    expect(r.decide_le).not.toBeNull();
    expect(ids(await appel(false).enonces.parObjet({ type: "axe", id: AUTRE_AXE }))).toEqual([E(2)]);
    await expect(enonces().relier({ enonceId: E(2), type: "Axe", cibleId: ID + 999, champ: "contexte" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("relier à un article, puis délier : la ligne est archivée, puis retirée", async () => {
    await enonces().relier({ enonceId: E(3), type: "Article", cibleId: F(3) });
    const [l] = await sql("SELECT * FROM enonce_entree_liens WHERE enonce_id = ? AND bibliography_entry_id = ?", [E(3), F(3)]);
    expect(l.import_id).toBeNull();
    expect(ids(await appel(false).enonces.parObjet({ type: "article", id: F(3) }))).toEqual([E(3)]);
    await enonces().delier({ enonceId: E(3), articleId: F(3) });
    expect(await sql("SELECT id FROM enonce_entree_liens WHERE enonce_id = ? AND bibliography_entry_id = ?", [E(3), F(3)])).toEqual([]);
    expect(Number((await sql("SELECT COUNT(*) AS n FROM archive_valeurs WHERE table_nom = 'enonce_entree_liens' AND ligne_id = ?", [l.id]))[0].n)).toBe(1);
    await sql("DELETE FROM archive_valeurs WHERE table_nom = 'enonce_entree_liens' AND ligne_id = ?", [l.id]);
  });

  /** OpenAlex, joué par des réponses inventées. */
  function fauxOpenAlex() {
    const appels: string[] = [];
    const works: Record<string, object> = {
      [`10.9999/${J}.nouveau`]: { id: "https://openalex.org/W9814001", doi: `https://doi.org/10.9999/${J}.nouveau`, title: `Notice créée ${J}`, publication_year: 2020, ids: { pmid: "https://pubmed.ncbi.nlm.nih.gov/98140001" } },
      [`10.9999/${J}.pmid`]: { id: "https://openalex.org/W9814002", doi: `https://doi.org/10.9999/${J}.pmid`, title: `Notice du PMID ${J}`, publication_year: 2021 },
    };
    resetOpenAlexClient(
      createOpenAlexClient({
        apiKey: null,
        sleep: async () => undefined,
        fetch: (async (url: string | URL | Request) => {
          const u = decodeURIComponent(String(url));
          appels.push(u);
          const w = u.includes("pmid:98140002") ? works[`10.9999/${J}.pmid`] : Object.entries(works).find(([doi]) => u.includes(`doi.org/${doi}`))?.[1];
          return new Response(JSON.stringify(w ?? {}), { status: w ? 200 : 404, headers: { "content-type": "application/json" } });
        }) as typeof fetch,
      })
    );
    return appels;
  }

  it("créer une notice depuis OpenAlex : publique, avec sa provenance ; un DOI déjà là n'en crée pas", async () => {
    fauxOpenAlex();
    const n = await enonces().creerNotice({ doi: `10.9999/${J}.nouveau` });
    expect(n).toMatchObject({ creee: true, titre: `Notice créée ${J}` });
    expect((await sql("SELECT doi FROM litterature_fiches WHERE bibliography_entry_id = ?", [n.id]))[0].doi).toBe(`10.9999/${J}.nouveau`);
    expect(await enonces().creerNotice({ doi: `10.9999/${J}.nouveau` })).toMatchObject({ id: n.id, creee: false });
    await expect(enonces().creerNotice({ doi: `10.9999/${J}.absent` })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("articles par le texte des sources : la notice du DOI, ou le DOI gardé ; accepter crée la notice, puis le lien", async () => {
    const appels = fauxOpenAlex();
    await sql("UPDATE enonces SET sources_texte = ? WHERE id = ?", [`${SECRET} https://pubmed.ncbi.nlm.nih.gov/98140002/`, E(3)]);
    const r = await appel(true).sourcesTed.rapprochements.proposerArticles();
    expect(r.nouvelles).toBeGreaterThanOrEqual(2);
    expect(appels.filter(u => u.includes("pmid:98140002"))).toHaveLength(1);
    const lire = () => sql("SELECT * FROM rapprochements_proposes WHERE cible_type = 'Article' AND objet_id BETWEEN ? AND ? ORDER BY objet_id", [E(0), E(99)]);
    const propositions = await lire();
    // E1 s'appuie déjà sur F1 : rien ; E4 est rejeté : rien.
    expect(propositions.map(p => [p.objet_id, p.cible_id, p.cible_cle, p.statut])).toEqual([
      [E(2), F(3), `10.9999/${J}.3`, "Candidate"],
      [E(3), null, `10.9999/${J}.pmid`, "Candidate"],
      [E(6), F(1), `10.9999/${J}.1`, "Candidate"],
    ]);
    expect(JSON.stringify(propositions)).not.toContain(SECRET);
    // Une seconde passe ne refait rien.
    expect((await appel(true).sourcesTed.rapprochements.proposerArticles()).nouvelles).toBe(0);
    await appel(true).sourcesTed.rapprochements.decider({ id: propositions[1].id, decision: "Acceptée", justification: "essai" });
    const [apres] = await sql("SELECT * FROM rapprochements_proposes WHERE id = ?", [propositions[1].id]);
    expect(apres).toMatchObject({ statut: "Acceptée" });
    const carte = await appel(false).enonces.carte({ id: E(3) });
    expect(carte.articles.map((a: any) => [a.id, a.titre])).toEqual([[apres.cible_id, `Notice du PMID ${J}`]]);
    // Rejeter après acceptation retire le lien que l'acceptation avait posé.
    await appel(true).sourcesTed.rapprochements.decider({ id: propositions[1].id, decision: "Rejetée", justification: "essai" });
    expect((await appel(false).enonces.carte({ id: E(3) })).articles).toEqual([]);
    const liste = await appel(true).sourcesTed.rapprochements.liste({ cibleType: "Article", q: J });
    expect(liste.total).toBe(3);
  });

  it("axes par les étiquettes : un pont « contexte » candidat par axe ; une étiquette sans axe ne propose rien", async () => {
    const ENTETE = "etiquette\taxe_code\tremarque\n";
    const proposer = (texte: string) => withMysqlConnection(conn => proposerAxesParEtiquettes(conn, texte));
    expect((await proposer(`${ENTETE}Chimie\t\t\n`)).nouvelles).toBe(0);
    await expect(proposer(`${ENTETE}Chimie\tAX77\t\n`)).rejects.toThrow(/AX77/);
    const r = await proposer(`${ENTETE}Chimie\tAX92\t\n`);
    // E2 est déjà relié à AX92 à la main ; E1 reçoit la proposition.
    expect(r).toMatchObject({ nouvelles: 1, dejaProposees: 1 });
    const [p] = await sql("SELECT * FROM rapprochements_proposes WHERE objet_id = ? AND methode = 'étiquette'", [E(1)]);
    expect(p).toMatchObject({ champ: "contexte", cible_type: "Axe", cible_id: AUTRE_AXE, statut: "Candidate" });
    expect(ids(await appel(false).enonces.parObjet({ type: "axe", id: AUTRE_AXE }))).toEqual([E(2)]);
    expect((await proposer(`${ENTETE}Chimie\tAX92\t\n`)).nouvelles).toBe(0);
  });

  it("le bilan recompte les énoncés", async () => {
    const b = await enonces().bilan();
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM enonces");
    expect(b.total).toBe(Number(n));
    expect(b.parStatut.reduce((s: number, x: any) => s + x.publics + x.masques, 0)).toBe(b.total);
    expect(b.relies.plantesOuMolecules).toBeGreaterThanOrEqual(5);
    expect(b.relies.axesOuThemes).toBeGreaterThanOrEqual(3);
    expect(b.relies.notices).toBeGreaterThanOrEqual(3);
    expect(b.sansLien).toBeGreaterThanOrEqual(0);
    expect(b.justificationsCourtes).toBeGreaterThanOrEqual(1);
  });
});

describe("les scripts", () => {
  const conn = <T>(f: (c: any) => Promise<T>) => withMysqlConnection(f as any) as Promise<T>;

  it("s1-justifications-archivees : --liste n'écrit rien ; --appliquer rétablit le texte archivé", async () => {
    const texte = `Une vraie justification, ancienne ${J}`;
    await sql("UPDATE enonces SET justification = 's' WHERE id IN (?)", [[E(2), E(3)]]);
    await sql("INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES ('enonces', ?, ?, 'essai', 'test')", [E(2), JSON.stringify({ justification: texte })]);
    const liste = await conn(c => retablirJustifications(c, { appliquer: false }));
    expect(liste.lignes.filter((l: any) => l.id >= E(0) && l.id <= E(99)).map((l: any) => l.id)).toEqual([E(2)]);
    expect((await enBase(2)).justification).toBe("s");
    const avant = await archives("enonces", E(2));
    await conn(c => retablirJustifications(c, { appliquer: true }));
    expect((await enBase(2)).justification).toBe(texte);
    expect((await enBase(3)).justification).toBe("s");
    expect(await archives("enonces", E(2))).toBe(avant + 1);
    expect((await conn(c => retablirJustifications(c, { appliquer: true }))).ecrits).toBe(0);
  });

  it("s1-publier-enonces : la même règle, publie_par = 0 ; la relancer est sans effet", async () => {
    await sql("UPDATE enonces SET publique = 0, publie_par = NULL, publie_le = NULL WHERE id IN (?)", [[E(1), E(2)]]);
    const liste = await conn(c => publierParLeScript(c, { importId: 7 }));
    expect(liste.total).toBe(2);
    expect((await enBase(1)).publique).toBe(0);
    expect((await conn(c => publierParLeScript(c, { appliquer: true, importId: 7 }))).ecrits).toBe(2);
    expect(await enBase(1)).toMatchObject({ publique: 1, publie_par: 0 });
    expect((await enBase(1)).publie_le).not.toBeNull();
    expect((await enBase(5)).publique).toBe(0);
    expect((await conn(c => publierParLeScript(c, { appliquer: true, importId: 7 }))).ecrits).toBe(0);
  });
});

describe("l'index sert les requêtes nouvelles", () => {
  it("les trois index de la migration existent", async () => {
    const index = async (table: string) => new Set((await sql(`SHOW INDEX FROM ${table}`)).map(r => r.Key_name));
    const e = await index("enonces");
    expect([e.has("enonces_publique_idx"), e.has("enonces_objet_ref_idx")]).toEqual([true, true]);
    expect((await index("rapprochements_proposes")).has("rapprochements_proposes_cible_idx")).toBe(true);
  });
});
