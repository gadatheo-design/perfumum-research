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
import { chercherDoiParTitre, COUT_RECHERCHE_USD, deciderDoi, estimationDoiParTitre, METHODE_DOI_TITRE } from "./sources/doiParTitre";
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
async function creerFiche(suffixe: string, f: { titre: string; annee: number | null; auteurs: string | null; doi?: string | null }, importee = true) {
  await sql("INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, doi) VALUES (?, 'article', ?, ?, ?, ?)", [
    cle(suffixe),
    f.titre,
    f.auteurs,
    f.annee,
    f.doi ?? null,
  ]);
  const id = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [cle(suffixe)]))[0].id);
  await sql(
    "INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, titre, auteurs, annee) VALUES (?, 'E9200', 'Notion (Ted)', ?, ?, ?, ?, ?)",
    [id, importee ? 1 : 0, importee ? "creation" : "titre", f.titre, f.auteurs, f.annee]
  );
  return id;
}

async function nettoyer() {
  const anciens = (await sql("SELECT id FROM bibliography_entries WHERE entry_key LIKE ?", [`notion-ted-${JETON}-%`])).map(r => Number(r.id));
  if (!anciens.length) return;
  const propositions = (await sql("SELECT id FROM rapprochements_proposes WHERE objet_table = 'bibliography_entries' AND objet_id IN (?)", [anciens])).map(r => Number(r.id));
  if (propositions.length) await sql("DELETE FROM archive_valeurs WHERE table_nom = 'rapprochements_proposes' AND ligne_id IN (?)", [propositions]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom IN ('entrees_notion', 'bibliography_entries') AND ligne_cle LIKE ?", [`notion-ted-${JETON}-%`]);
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
      message: expect.stringContaining("déjà celui de la fiche"),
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
    }
  });
});
