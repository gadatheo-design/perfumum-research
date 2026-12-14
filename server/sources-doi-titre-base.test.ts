/**
 * Lot L2, suite 2 : retrouver le DOI d'une fiche par son titre, sur la base de test.
 *
 * - avant de lancer : le nombre de recherches et leur coût estimé (0,001 $ l'une) ;
 * - chercher n'écrit rien sur la fiche : chaque résultat devient une ligne « Candidate » de
 *   rapprochements_proposes (champ « doi », méthode « openalex-titre », confiance vide) ;
 *   chercher deux fois ne refait rien ;
 * - accepter archive la ligne d'entrees_notion et celle de bibliography_entries, donne le DOI
 *   à la fiche, garde le titre de Ted et met celui d'OpenAlex dans titre_openalex ; la fiche reste
 *   masquée. Un seul candidat accepté par fiche ; une fiche qui existait avant n'est jamais réécrite ;
 * - la recherche s'arrête si le budget du jour devient bas, ou si OpenAlex ne répond pas ;
 * - un DOI déjà porté par une autre fiche (souvent une fiche « l3-… » de LOTUS) : la liste le dit,
 *   accepter est refusé, « Relier à la fiche existante » fait passer à cette fiche la ligne de Ted
 *   et ses liens (archivés d'abord), sans jamais la réécrire ; la fiche de l'import reste masquée,
 *   avec une note ; un réimport du paquet suit la réunion (lot L2, suite du 14.12) ;
 * - tout est réservé à l'administration.
 *
 * Aucune demande ne part sur le réseau : OpenAlex répond par les réponses enregistrées
 * server/test-support/openalex/doi-titre-*.json (fiches synthétiques de
 * server/test-support/sources/doi-titre.ts).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { resetOpenAlexClient } from "./_core/openalex";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { idsDesFichesMasquees } from "./db/fichesMasquees";
import { chercherDoiParTitre, COUT_RECHERCHE_USD, deciderDoi, estimationDoiParTitre, METHODE_DOI_TITRE } from "./sources/doiParTitre";
import { lireEtatBase, planifierImport } from "./sources/import";
import { FORMAT_PAQUET, lirePaquet } from "./sources/paquet";
import { FICHES_DOI_TITRE, openalexDoiTitre } from "./test-support/sources/doi-titre";

const JETON = "l2doititre-5f3a1";
const cle = (suffixe: string) => `notion-ted-${JETON}-${suffixe}`;

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 7, openId: `doi-titre-${role}`, name: "Test DOI par le titre", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const admin = () => appRouter.createCaller(contexte("admin")).sourcesTed.rapprochements.doiParTitre;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, any>>;
  });
}

/** Une fiche synthétique ; `importee` : créée par l'import (sinon : seulement reliée). */
async function creerFiche(
  suffixe: string,
  f: { titre: string; annee: number | null; auteurs: string | null; doi?: string | null },
  importee = true,
  clePaquet = "E9200"
) {
  await sql("INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, doi) VALUES (?, 'article', ?, ?, ?, ?)", [
    cle(suffixe),
    f.titre,
    f.auteurs,
    f.annee,
    f.doi ?? null,
  ]);
  const id = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [cle(suffixe)]))[0].id);
  await sql(
    "INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, titre, auteurs, annee) VALUES (?, ?, 'Notion (Ted)', ?, ?, ?, ?, ?)",
    [id, clePaquet, importee ? 1 : 0, importee ? "creation" : "titre", f.titre, f.auteurs, f.annee]
  );
  return id;
}

async function nettoyer() {
  const docs = (await sql("SELECT id FROM documents_travail WHERE notion_id LIKE ?", [`doc-${JETON}%`])).map(r => Number(r.id));
  const enoncesTest = (await sql("SELECT id FROM enonces WHERE cle LIKE ?", [`enonce-${JETON}%`])).map(r => Number(r.id));
  if (docs.length) {
    await sql("DELETE FROM archive_valeurs WHERE table_nom = 'document_entree_liens' AND ligne_id IN (SELECT id FROM document_entree_liens WHERE document_id IN (?))", [docs]);
    await sql("DELETE FROM document_entree_liens WHERE document_id IN (?)", [docs]);
    await sql("DELETE FROM documents_travail WHERE id IN (?)", [docs]);
  }
  if (enoncesTest.length) {
    await sql("DELETE FROM archive_valeurs WHERE table_nom = 'enonce_entree_liens' AND ligne_id IN (SELECT id FROM enonce_entree_liens WHERE enonce_id IN (?))", [enoncesTest]);
    await sql("DELETE FROM enonce_entree_liens WHERE enonce_id IN (?)", [enoncesTest]);
    await sql("DELETE FROM enonces WHERE id IN (?)", [enoncesTest]);
  }
  const anciens = (
    await sql("SELECT id FROM bibliography_entries WHERE entry_key LIKE ? OR entry_key LIKE ?", [`notion-ted-${JETON}-%`, `l3-${JETON}-%`])
  ).map(r => Number(r.id));
  if (!anciens.length) return;
  const propositions = (await sql("SELECT id FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id IN (?)", [anciens])).map(r => Number(r.id));
  if (propositions.length) await sql("DELETE FROM archive_valeurs WHERE table_nom = 'rapprochements_proposes' AND ligne_id IN (?)", [propositions]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom IN ('entrees_notion', 'bibliography_entries') AND ligne_cle LIKE ?", [`notion-ted-${JETON}-%`]);
  const lignesNotion = (await sql("SELECT id FROM entrees_notion WHERE bibliography_entry_id IN (?)", [anciens])).map(r => Number(r.id));
  if (lignesNotion.length) await sql("DELETE FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_id IN (?)", [lignesNotion]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'bibliography_entries' AND ligne_id IN (?)", [anciens]);
  await sql("DELETE FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id IN (?)", [anciens]);
  await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [anciens]);
  await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [anciens]);
}

const ids: Record<string, number> = {};
const candidats = (id: number) =>
  sql("SELECT * FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id = ? ORDER BY id", [id]);
const instantane = (liste: number[]) =>
  Promise.all([
    sql("SELECT * FROM bibliography_entries WHERE id IN (?) ORDER BY id", [liste]),
    sql("SELECT * FROM entrees_notion WHERE bibliography_entry_id IN (?) ORDER BY id", [liste]),
  ]);

beforeAll(async () => {
  await nettoyer();
  for (const f of FICHES_DOI_TITRE) ids[f.suffixe] = await creerFiche(f.suffixe, f);
}, 60_000);

afterAll(async () => {
  resetOpenAlexClient();
  await nettoyer();
});

const nos = () => FICHES_DOI_TITRE.map(f => ids[f.suffixe]);

describe("chercher le DOI d'une fiche par son titre", () => {
  it("avant de lancer : le nombre de recherches et leur coût estimé, sans appel ni écriture", async () => {
    const { client, appels } = openalexDoiTitre();
    resetOpenAlexClient(client);
    const estimation = await admin().estimation();
    expect(estimation.aChercher).toBeGreaterThanOrEqual(3);
    expect(estimation.coutParRechercheUsd).toBe(COUT_RECHERCHE_USD);
    expect(estimation.coutEstimeUsd).toBeCloseTo(estimation.aChercher * 0.001, 6);
    expect(appels).toEqual([]);
  });

  it("chercher n'écrit rien sur la fiche : des propositions « Candidate », confiance vide, les plus probables d'abord", async () => {
    const { client, appels } = openalexDoiTitre();
    const avant = await instantane(nos());
    const archivesAvant = Number((await sql("SELECT COUNT(*) AS n FROM archive_valeurs"))[0].n);
    const estimationAvant = await withMysqlConnection(conn => estimationDoiParTitre(conn, client));

    const r = await withMysqlConnection(conn => chercherDoiParTitre(conn, { ids: nos(), openalex: client }));
    expect(r).toMatchObject({ cherchees: 3, avecResultats: 2, sansResultat: 1, restantes: 0, arret: "", appelsOpenAlex: 3 });
    expect(appels).toHaveLength(3);
    expect(r.coutOpenAlexUsd).toBeCloseTo(0.003, 6);

    expect(await instantane(nos())).toEqual(avant);
    expect(Number((await sql("SELECT COUNT(*) AS n FROM archive_valeurs"))[0].n)).toBe(archivesAvant);

    const a = await candidats(ids.a);
    expect(a.length).toBeGreaterThan(1);
    expect(a.length).toBeLessThanOrEqual(5);
    expect(a.every(l => l.statut === "Candidate" && l.confiance === null && l.methode === METHODE_DOI_TITRE && l.champ === "doi")).toBe(true);
    expect(a.every(l => l.cible_type === "DOI")).toBe(true);
    expect(a[0]).toMatchObject({ cible_cle: "10.5530/pc.2015.3.7" });
    expect(a[0].indice).toMatch(/^probable · titre concordant · année 2015 \(écart 0\) · premier auteur « Poyton » retrouvé/);
    expect(a[0].cible_libelle).toMatch(/^Effects of Lavender and Linalool .* · 2015 · Curtis Nicholas Poyton/);
    expect(a.slice(1).every(l => String(l.indice).startsWith("à relire"))).toBe(true);

    const b = await candidats(ids.b);
    expect(b).toHaveLength(1);
    expect(b[0]).toMatchObject({ cible_type: "Aucun", statut: "Candidate" });
    expect(b[0].indice).toMatch(/^aucun résultat avec un DOI pour « zqxv imaginary flowers of nowhere quorblath »/);

    const c = await candidats(ids.c);
    expect(c).toHaveLength(5);
    expect(c.every(l => String(l.indice).startsWith("à relire") && String(l.indice).includes("la fiche n'a pas d'année"))).toBe(true);
    expect(c[0].indice).toContain("titre concordant");

    const estimationApres = await withMysqlConnection(conn => estimationDoiParTitre(conn, client));
    expect(estimationApres.aChercher).toBe(estimationAvant.aChercher - 3);
  });

  it("chercher deux fois ne refait rien : aucun appel, aucune ligne", async () => {
    const { client, appels } = openalexDoiTitre();
    const lignesAvant = await sql("SELECT COUNT(*) AS n FROM rapprochements_proposes");
    const r = await withMysqlConnection(conn => chercherDoiParTitre(conn, { ids: nos(), openalex: client }));
    expect(r).toMatchObject({ cherchees: 0, nouvelles: 0, restantes: 0, appelsOpenAlex: 0 });
    expect(appels).toEqual([]);
    expect(await sql("SELECT COUNT(*) AS n FROM rapprochements_proposes")).toEqual(lignesAvant);
  });

  it("la liste donne, fiche par fiche, les candidats du plus probable au moins probable, avec leur DOI", async () => {
    const liste = await admin().liste({ q: `notion-ted-${JETON}` });
    expect(liste.total).toBe(3);
    const a = liste.fiches.find(f => f.id === ids.a)!;
    expect(a.masquee).toBe(true);
    expect(a.candidats[0]).toMatchObject({ doi: "10.5530/pc.2015.3.7", classe: "probable", statut: "Candidate", aucunResultat: false });
    expect(a.candidats.slice(1).every(k => k.classe === "à relire")).toBe(true);
    const b = liste.fiches.find(f => f.id === ids.b)!;
    expect(b.candidats).toEqual([expect.objectContaining({ aucunResultat: true, doi: null })]);
    expect((await admin().liste({ q: `notion-ted-${JETON}`, etat: "sans_resultat" })).fiches.map(f => f.id)).toEqual([ids.b]);
    expect((await admin().liste({ q: `notion-ted-${JETON}`, etat: "a_decider" })).total).toBe(2);
  });
});

describe("accepter ou rejeter", () => {
  it("accepter : les deux lignes archivées, le DOI donné, le titre de Ted gardé, la fiche toujours masquée", async () => {
    const [premier] = await candidats(ids.a);
    const [ficheAvant] = await sql("SELECT * FROM bibliography_entries WHERE id = ?", [ids.a]);
    await admin().decider({ id: Number(premier.id), decision: "Acceptée", justification: "même article, même année" });

    const [fiche] = await sql("SELECT title, doi FROM bibliography_entries WHERE id = ?", [ids.a]);
    expect(fiche).toEqual({ title: ficheAvant.title, doi: "10.5530/pc.2015.3.7" });
    const [n] = await sql("SELECT titre, titre_openalex, annee_openalex, publique FROM entrees_notion WHERE bibliography_entry_id = ?", [ids.a]);
    expect(n.titre).toBe(FICHES_DOI_TITRE[0].titre);
    expect(n.titre_openalex).toBe("Effects of Lavender and Linalool on Neurotransmission and Contraction of Smooth Muscle");
    expect(n.annee_openalex).toBe(2015);
    expect(Number(n.publique)).toBe(0);

    const archives = await sql("SELECT table_nom, valeurs, origine FROM archive_valeurs WHERE ligne_cle = ? ORDER BY id", [cle("a")]);
    expect(archives.map(x => x.table_nom).sort()).toEqual(["bibliography_entries", "entrees_notion"]);
    expect(archives.every(x => x.origine === "administration : DOI par le titre")).toBe(true);
    expect(archives.find(x => x.table_nom === "bibliography_entries")!.valeurs).toMatchObject({ doi: null });
    expect(archives.find(x => x.table_nom === "entrees_notion")!.valeurs).toMatchObject({ titre_openalex: null });

    const [decide] = await sql("SELECT statut, justification, decide_par, decide_le FROM rapprochements_proposes WHERE id = ?", [premier.id]);
    expect(decide).toMatchObject({ statut: "Acceptée", justification: "même article, même année", decide_par: 7 });

    // Toujours masquée : hors des lectures publiques ; « DOI vérifié » dans la liste des fiches importées.
    expect(await appRouter.createCaller(contexte(null)).bibliography.getById(ids.a)).toBeNull();
    const importees = await appRouter.createCaller(contexte("admin")).sourcesTed.entrees.listeImportees({ q: cle("a"), doi: "verifie" });
    expect(importees.lignes.map(l => l.id)).toEqual([ids.a]);
  });

  it("un seul candidat accepté par fiche", async () => {
    const [, second] = await candidats(ids.a);
    await expect(admin().decider({ id: Number(second.id), decision: "Acceptée", justification: "autre" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await sql("SELECT doi FROM bibliography_entries WHERE id = ?", [ids.a]))[0].doi).toBe("10.5530/pc.2015.3.7");
  });

  it("rejeter laisse la fiche telle qu'elle est", async () => {
    const [premier] = await candidats(ids.c);
    const avant = await instantane([ids.c]);
    await admin().decider({ id: Number(premier.id), decision: "Rejetée", justification: "pas le même article" });
    expect(await instantane([ids.c])).toEqual(avant);
    expect((await sql("SELECT statut FROM rapprochements_proposes WHERE id = ?", [premier.id]))[0].statut).toBe("Rejetée");
  });

  it("un DOI déjà porté par une autre fiche n'est pas donné une seconde fois", async () => {
    const [, second] = await candidats(ids.c);
    await creerFiche("porteur", { titre: `Une fiche qui porte déjà ce DOI ${JETON}`, annee: 2019, auteurs: null, doi: String(second.cible_cle) }, false);
    await expect(admin().decider({ id: Number(second.id), decision: "Acceptée", justification: "x" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringMatching(/déjà celui de la fiche n° \d+.*déjà reliée à l'Entrée E9200/),
    });
    expect((await sql("SELECT doi FROM bibliography_entries WHERE id = ?", [ids.c]))[0].doi).toBeNull();
  });

  it("une fiche qui existait avant l'import n'est jamais réécrite", async () => {
    const id = await creerFiche("existante", { titre: `Une fiche d'avant l'import ${JETON}`, annee: 2001, auteurs: null }, false);
    await sql(
      "INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_cle, cible_libelle, methode, indice) VALUES ('bibliography_entries', ?, 'doi', 'DOI', '10.9999/fictif', 'Fictif · 2001 · A. Fictif', ?, 'probable')",
      [id, METHODE_DOI_TITRE]
    );
    const [ligne] = await candidats(id);
    const avant = await instantane([id]);
    await expect(admin().decider({ id: Number(ligne.id), decision: "Acceptée", justification: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect(await instantane([id])).toEqual(avant);
    // Et elle n'est jamais cherchée.
    const { client, appels } = openalexDoiTitre();
    await withMysqlConnection(conn => chercherDoiParTitre(conn, { ids: [id], openalex: client }));
    expect(appels).toEqual([]);
  });

  it("une ligne « aucun résultat » ne se décide pas", async () => {
    const [aucun] = await candidats(ids.b);
    await expect(withMysqlConnection(conn => deciderDoi(conn, Number(aucun.id), { decision: "Acceptée", justification: "x" }, 7))).rejects.toThrow(
      /rien à décider/
    );
  });

  it("rejeter un DOI accepté remet la fiche comme avant, si elle est encore masquée", async () => {
    const [premier] = await candidats(ids.a);
    await admin().decider({ id: Number(premier.id), decision: "Rejetée", justification: "erreur de ma part" });
    expect((await sql("SELECT doi FROM bibliography_entries WHERE id = ?", [ids.a]))[0].doi).toBeNull();
    const [n] = await sql("SELECT titre_openalex, annee_openalex FROM entrees_notion WHERE bibliography_entry_id = ?", [ids.a]);
    expect(n).toEqual({ titre_openalex: null, annee_openalex: null });
    // Acceptée de nouveau, puis publiée : la rejeter est refusé tant qu'elle est publique.
    await admin().decider({ id: Number(premier.id), decision: "Acceptée", justification: "finalement oui" });
    await appRouter.createCaller(contexte("admin")).sourcesTed.entrees.publier({ id: ids.a, publique: true });
    await expect(admin().decider({ id: Number(premier.id), decision: "Rejetée", justification: "non" })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await sql("SELECT doi FROM bibliography_entries WHERE id = ?", [ids.a]))[0].doi).toBe("10.5530/pc.2015.3.7");
  });
});

describe("un DOI déjà en base : relier à la fiche existante (suite du 14.12)", () => {
  const DOI_LOTUS = "10.5555/l2-reunion.0001";
  const r: Record<string, number> = {};
  const lignesNotion = (id: number) => sql("SELECT * FROM entrees_notion WHERE bibliography_entry_id = ? ORDER BY id", [id]);
  const fiche = async (id: number) => (await sql("SELECT * FROM bibliography_entries WHERE id = ?", [id]))[0];

  beforeAll(async () => {
    // La fiche de Ted, créée par l'import, masquée, sans DOI, avec un document et un énoncé.
    r.ted = await creerFiche("reunion", { titre: `Volatils d'une fleur imaginaire (Fictif, 2018) ${JETON}`, annee: 2018, auteurs: "Fictif, A." }, true, "E9201");
    r.notion = Number((await lignesNotion(r.ted))[0].id);
    // La fiche que la méthode A du lot L3 a créée pour le même article : publique, avec le DOI.
    await sql("INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, doi, notes) VALUES (?, 'article', ?, 'A. Fictif', 2018, ?, 'Créée par la méthode A (LOTUS).')", [
      `l3-${JETON}-porteur`,
      `Volatiles of an imaginary flower ${JETON}`,
      DOI_LOTUS,
    ]);
    r.lotus = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [`l3-${JETON}-porteur`]))[0].id);
    await sql(
      "INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_cle, cible_libelle, methode, indice) VALUES ('bibliography_entries', ?, 'doi', 'DOI', ?, ?, ?, 'probable : titre concordant, année 0')",
      [r.ted, DOI_LOTUS, `Volatiles of an imaginary flower ${JETON} · 2018 · A. Fictif`, METHODE_DOI_TITRE]
    );
    r.candidat = Number((await candidats(r.ted))[0].id);
    await sql("INSERT INTO documents_travail (notion_id, titre) VALUES (?, 'Analyse fictive')", [`doc-${JETON}`]);
    r.doc = Number((await sql("SELECT id FROM documents_travail WHERE notion_id = ?", [`doc-${JETON}`]))[0].id);
    await sql("INSERT INTO enonces (cle, assertion, methode) VALUES (?, 'Une assertion fictive.', 'Notion')", [`enonce-${JETON}`]);
    r.enonce = Number((await sql("SELECT id FROM enonces WHERE cle = ?", [`enonce-${JETON}`]))[0].id);
    await sql("INSERT INTO document_entree_liens (document_id, bibliography_entry_id) VALUES (?, ?)", [r.doc, r.ted]);
    await sql("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?)", [r.enonce, r.ted]);
  }, 60_000);

  it("la liste dit le doublon : déjà en base, la fiche, son titre, qui l'a créée", async () => {
    const liste = await admin().liste({ q: cle("reunion") });
    const [c] = liste.fiches.find(f => f.id === r.ted)!.candidats;
    expect(c.doi).toBe(DOI_LOTUS);
    expect(c.porteur).toEqual({
      id: r.lotus,
      entryKey: `l3-${JETON}-porteur`,
      titre: `Volatiles of an imaginary flower ${JETON}`,
      origine: "méthode A du lot L3 (LOTUS)",
      relieeA: null,
    });
    // Un candidat dont le DOI n'est porté par aucune autre fiche n'a pas de porteur.
    const autre = (await admin().liste({ q: cle("a") })).fiches.find(f => f.id === ids.a)!;
    expect(autre.candidats.every(x => x.porteur === null)).toBe(true);
  });

  it("accepter est refusé, et le refus dit quoi faire", async () => {
    await expect(admin().decider({ id: r.candidat, decision: "Acceptée", justification: "x" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining(`Relier à la fiche existante n° ${r.lotus}`),
    });
  });

  it("relier : la ligne de Ted et ses liens passent à la fiche existante, archivés d'abord ; la fiche existante n'est pas réécrite", async () => {
    const lotusAvant = await fiche(r.lotus);
    await admin().relier({ id: r.candidat, justification: "même article que la fiche de LOTUS" });

    expect(await fiche(r.lotus)).toEqual(lotusAvant);
    const [deplacee] = await sql("SELECT * FROM entrees_notion WHERE id = ?", [r.notion]);
    expect(deplacee).toMatchObject({
      bibliography_entry_id: r.lotus,
      cle_paquet: "E9201",
      creee_par_import: 0,
      rapprochee_par: "réunion",
      titre: `Volatils d'une fleur imaginaire (Fictif, 2018) ${JETON}`,
      titre_openalex: `Volatiles of an imaginary flower ${JETON}`,
      annee_openalex: 2018,
    });
    expect((await sql("SELECT bibliography_entry_id AS f FROM document_entree_liens WHERE document_id = ?", [r.doc])).map(x => Number(x.f))).toEqual([r.lotus]);
    expect((await sql("SELECT bibliography_entry_id AS f FROM enonce_entree_liens WHERE enonce_id = ?", [r.enonce])).map(x => Number(x.f))).toEqual([r.lotus]);

    const archives = await sql("SELECT table_nom, ligne_id, valeurs, origine FROM archive_valeurs WHERE raison LIKE ? ORDER BY id", [`%réunion%${r.candidat}%`]);
    expect(archives.map(a => a.table_nom).sort()).toEqual([
      "bibliography_entries",
      "document_entree_liens",
      "enonce_entree_liens",
      "entrees_notion",
      "rapprochements_proposes",
    ]);
    expect(archives.every(a => a.origine === "administration : DOI par le titre")).toBe(true);
    expect(archives.find(a => a.table_nom === "entrees_notion")!.valeurs).toMatchObject({ bibliography_entry_id: r.ted, creee_par_import: 1 });
    expect(archives.find(a => a.table_nom === "bibliography_entries")!).toMatchObject({ ligne_id: r.ted });

    const [decide] = await sql("SELECT statut, justification FROM rapprochements_proposes WHERE id = ?", [r.candidat]);
    expect(decide.statut).toBe("Acceptée");
    expect(decide.justification).toMatch(new RegExp(`^Relié à la fiche existante n° ${r.lotus}`));
  });

  it("la fiche de l'import reste masquée, sans DOI, avec une note ; la fiche existante reste publique", async () => {
    const ted = await fiche(r.ted);
    expect(ted.doi).toBeNull();
    expect(ted.notes).toMatch(new RegExp(`Réunie avec la fiche n° ${r.lotus} \\(l3-${JETON}-porteur\\) le \\d{4}-\\d{2}-\\d{2}`));
    const [masque] = await lignesNotion(r.ted);
    expect(masque).toMatchObject({ creee_par_import: 1, publique: 0, rapprochee_par: "réunie", cle_paquet: null });
    expect(masque.a_regarder).toContain(`fiche n° ${r.lotus}`);

    const masquees = await idsDesFichesMasquees();
    expect(masquees).toContain(r.ted);
    expect(masquees).not.toContain(r.lotus);
    const visiteur = appRouter.createCaller(contexte(null)).bibliography;
    expect(await visiteur.getById(r.ted)).toBeNull();
    expect(await visiteur.getById(r.lotus)).toMatchObject({ id: r.lotus });
    // Plus de candidat à décider pour cette fiche : elle n'est plus dans « à décider ».
    const aDecider = await admin().liste({ etat: "a_decider", q: cle("reunion") });
    expect(aDecider.fiches).toEqual([]);
  });

  it("relier une seconde fois, ou rejeter après la réunion, est refusé et ne change rien", async () => {
    const avant = await instantane([r.ted, r.lotus]);
    await expect(admin().relier({ id: r.candidat, justification: "encore" })).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(admin().decider({ id: r.candidat, decision: "Rejetée", justification: "non" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("réunie"),
    });
    expect(await instantane([r.ted, r.lotus])).toEqual(avant);
  });

  it("la fiche réunie ne se publie pas : l'article serait de nouveau en double", async () => {
    await expect(appRouter.createCaller(contexte("admin")).sourcesTed.entrees.publier({ id: r.ted, publique: true })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining(`fiche n° ${r.lotus}`),
    });
    expect(await idsDesFichesMasquees()).toContain(r.ted);
  });

  it("un réimport du paquet relie l'Entrée à la fiche existante : ni fiche ni lien en double", async () => {
    const { paquet } = lirePaquet(
      JSON.stringify({
        format: FORMAT_PAQUET,
        cree_le: "2026-12-14T10:00:00Z",
        origine: "test",
        entrees: [{ cle: "E9201", doi: null, titre: `Volatils d'une fleur imaginaire (Fictif, 2018) ${JETON}`, auteurs: "Fictif, A.", annee: 2018 }],
      })
    );
    const plan = await withMysqlConnection(async conn => planifierImport(paquet!, await lireEtatBase(conn)));
    const e = plan.entrees.find(x => x.cle === "E9201")!;
    expect(e).toMatchObject({ ficheId: r.lotus, par: "réunion", creer: false });
    expect(e.notionAvant?.id).toBe(r.notion);
  });

  it("refusé si aucune autre fiche ne porte ce DOI, ou si la fiche existante est déjà reliée à une Entrée de Ted", async () => {
    // Un candidat dont le DOI n'est porté par aucune autre fiche.
    const sansPorteur = await creerFiche("sans-porteur", { titre: `Une fiche sans doublon ${JETON}`, annee: 2020, auteurs: null }, true, "E9202");
    await sql(
      "INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_cle, cible_libelle, methode, indice) VALUES ('bibliography_entries', ?, 'doi', 'DOI', '10.5555/l2-reunion.libre', 'Libre · 2020 · X', ?, 'probable')",
      [sansPorteur, METHODE_DOI_TITRE]
    );
    const [libre] = await candidats(sansPorteur);
    await expect(admin().relier({ id: Number(libre.id), justification: "x" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("Aucune autre fiche ne porte ce DOI"),
    });
    // Le second candidat de la fiche c : son DOI est porté par une fiche déjà reliée à une Entrée de Ted.
    const [, second] = await candidats(ids.c);
    const avant = await instantane([ids.c]);
    const liste = await admin().liste({ q: cle("c") });
    const porteur = liste.fiches.find(f => f.id === ids.c)!.candidats.find(x => x.id === Number(second.id))!.porteur!;
    expect(porteur.relieeA).toBe("E9200");
    await expect(admin().relier({ id: Number(second.id), justification: "x" })).rejects.toMatchObject({
      code: "CONFLICT",
      message: expect.stringContaining("déjà reliée à l'Entrée E9200"),
    });
    expect(await instantane([ids.c])).toEqual(avant);
  });
});

describe("limites", () => {
  it("la recherche s'arrête quand le budget du jour devient bas", async () => {
    const x = await creerFiche("budget-a", FICHES_DOI_TITRE[0]);
    const y = await creerFiche("budget-c", FICHES_DOI_TITRE[2]);
    // OpenAlex dit, dans les en-têtes de la première réponse, qu'il reste 0,01 $ : sous le seuil des pages publiques.
    const { client, appels } = openalexDoiTitre({ entetes: { "x-ratelimit-remaining-usd": "0.01", "x-ratelimit-limit-usd": "1" } });
    const r = await withMysqlConnection(conn => chercherDoiParTitre(conn, { ids: [x, y], openalex: client }));
    expect(appels).toHaveLength(1);
    expect(r).toMatchObject({ cherchees: 1, restantes: 1 });
    expect(r.arret).toMatch(/^Budget OpenAlex du jour bas/);
    expect(await candidats(y)).toEqual([]);
  });

  it("OpenAlex injoignable : la recherche s'arrête, le dit, et n'écrit rien pour la fiche", async () => {
    const z = await creerFiche("injoignable", { titre: `Un titre qu'aucune réponse n'attend ${JETON}`, annee: 2003, auteurs: null });
    const { client } = openalexDoiTitre();
    const r = await withMysqlConnection(conn => chercherDoiParTitre(conn, { ids: [z], openalex: client }));
    expect(r).toMatchObject({ cherchees: 0, restantes: 1 });
    expect(r.arret).toMatch(/^Recherche arrêtée : OpenAlex est injoignable/);
    expect(await candidats(z)).toEqual([]);
  });

  it("tout est réservé à l'administration", async () => {
    for (const [role, code] of [
      [null, "UNAUTHORIZED"],
      ["user", "FORBIDDEN"],
    ] as const) {
      const p = appRouter.createCaller(contexte(role)).sourcesTed.rapprochements.doiParTitre;
      await expect(p.estimation()).rejects.toMatchObject({ code });
      await expect(p.chercher({})).rejects.toMatchObject({ code });
      await expect(p.liste({})).rejects.toMatchObject({ code });
      await expect(p.decider({ id: 1, decision: "Rejetée", justification: "x" })).rejects.toMatchObject({ code });
      await expect(p.relier({ id: 1, justification: "x" })).rejects.toMatchObject({ code });
    }
  });
});
