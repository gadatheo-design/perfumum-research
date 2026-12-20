/**
 * Lot N4a (1.2 d) : reference_citations est vidée par n4-doublons.mjs (deux citations
 * impossibles). Une relation, une table : les citations entre deux fiches de la base se lisent
 * dans bibliography_cross_citations (target_id renseigné ; « is_cited_by » lue dans l'autre
 * sens), et la copie ne reçoit plus rien.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const ID = 9_744_000;
const A = ID + 1;
const B = ID + 2;
const C = ID + 3;
const MASQUEE = ID + 4;
const JETON = "n4citations3k";

const publique = () => appRouter.createCaller(createPublicContext()) as any;
const admin = () =>
  appRouter.createCaller({
    ...createPublicContext(),
    user: { id: 1, openId: "n4-citations-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
  }) as any;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

const FICHES = [A, B, C, MASQUEE];

async function nettoyer() {
  await sql("DELETE FROM bibliography_cross_citations WHERE source_id IN (?)", [FICHES]);
  await sql("DELETE FROM reference_citations WHERE citing_id IN (?) OR cited_id IN (?)", [FICHES, FICHES]);
  await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [FICHES]);
  await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [FICHES]);
}

describe("lot N4a : les citations entre fiches se lisent dans bibliography_cross_citations", () => {
  beforeAll(async () => {
    await nettoyer();
    for (const [id, annee] of [[A, 2010], [B, 2001], [C, 2015], [MASQUEE, 1999]] as const) {
      await sql("INSERT INTO bibliography_entries (id, entry_key, title, authors, year) VALUES (?, ?, ?, ?, ?)", [
        id, `${JETON}-${id}`, `Fiche ${id} ${JETON}`, `Auteur ${id}`, annee,
      ]);
    }
    await sql(
      "INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, titre) VALUES (?, 'E9744', 'Notion (Ted)', 1, 'creation', ?)",
      [MASQUEE, `Fiche masquée ${JETON}`]
    );
    // A cite B ; C est citée par A (relation lue dans l'autre sens) ; A cite la fiche masquée ;
    // une citation sans fiche cible et une co-citation ne sont pas des citations entre fiches.
    await sql(
      `INSERT INTO bibliography_cross_citations (source_id, target_doi, target_id, relation_type, data_source) VALUES
         (?, '10.9744/b', ?, 'cites', 'crossref'),
         (?, '10.9744/a', ?, 'is_cited_by', 'openalex'),
         (?, '10.9744/m', ?, 'cites', 'crossref'),
         (?, '10.9744/hors-base', NULL, 'cites', 'crossref'),
         (?, '10.9744/co', ?, 'co_cited', 'crossref')`,
      [A, B, C, A, A, MASQUEE, A, B, C]
    );
  });

  afterAll(nettoyer);

  it("la liste de l'administration lit les citations entre deux fiches, dans le bon sens", async () => {
    const parA = await admin().referenceCitations.list({ citingId: A });
    expect(parA.total).toBe(3);
    const cites = parA.citations.map((c: any) => Number(c.citedId)).sort();
    expect(cites).toEqual([B, C, MASQUEE].sort());
    const versC = parA.citations.find((c: any) => Number(c.citedId) === C);
    expect(versC.dataSource).toBe("openalex");
    expect(versC.cited.title).toBe(`Fiche ${C} ${JETON}`);
    expect(versC.citing.title).toBe(`Fiche ${A} ${JETON}`);

    const versB = await admin().referenceCitations.list({ citedId: B });
    expect(versB.citations.map((c: any) => Number(c.citingId))).toEqual([A]);
  });

  it("rien n'invente un type, un poids ni une vérification", async () => {
    const { citations } = await admin().referenceCitations.list({ citingId: A });
    for (const c of citations) {
      expect(c.citationType).toBeNull();
      expect(c.weight).toBeNull();
      expect(c.verified).toBe(false);
    }
    expect((await admin().referenceCitations.list({ citingId: A, verified: true })).total).toBe(0);
    expect((await admin().referenceCitations.list({ citingId: A, citationType: "direct" })).total).toBe(0);
  });

  it("le graphe et les statistiques comptent les mêmes citations", async () => {
    const graphe = await admin().referenceCitations.getGraph();
    const liens = graphe.links.filter((l: any) => FICHES.includes(Number(l.source)));
    expect(liens).toHaveLength(3);
    expect(liens.every((l: any) => l.citationType === null && l.weight === null && l.verified === false)).toBe(true);
    const noeudA = graphe.nodes.find((n: any) => n.id === A);
    expect(noeudA.outDegree).toBe(3);

    const stats = await admin().referenceCitations.getStats();
    const [{ n }] = await sql(
      "SELECT COUNT(*) AS n FROM bibliography_cross_citations WHERE target_id IS NOT NULL AND relation_type IN ('cites', 'is_cited_by')"
    );
    expect(stats.totalCitations).toBe(Number(n));
    expect(stats.verifiedCount).toBe(0);
  });

  it("un visiteur ne voit pas la fiche masquée", async () => {
    const citees = await publique().referenceCitations.getCitedBy(A);
    expect(citees.map((c: any) => Number(c.citedId)).sort()).toEqual([B, C].sort());
    expect(citees.find((c: any) => Number(c.citedId) === B).citedReference.title).toBe(`Fiche ${B} ${JETON}`);
    expect(await publique().referenceCitations.getCitationsOf(MASQUEE)).toEqual([]);
    const citant = await publique().referenceCitations.getCitationsOf(C);
    expect(citant.map((c: any) => Number(c.citingId))).toEqual([A]);

    const [{ id: versMasquee }] = await sql("SELECT id FROM bibliography_cross_citations WHERE source_id = ? AND target_id = ?", [A, MASQUEE]);
    expect(await publique().referenceCitations.getById(Number(versMasquee))).toBeNull();
    const [{ id: versB }] = await sql("SELECT id FROM bibliography_cross_citations WHERE source_id = ? AND target_id = ?", [A, B]);
    expect(Number((await publique().referenceCitations.getById(Number(versB))).citedId)).toBe(B);
  });

  it("les écritures sont refusées et la copie reste vide", async () => {
    await expect(admin().referenceCitations.create({ citingId: A, citedId: B })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(admin().referenceCitations.update({ id: 1, notes: "x" })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(admin().referenceCitations.delete(1)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(admin().referenceCitations.verify(1)).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM reference_citations WHERE citing_id IN (?)", [FICHES]);
    expect(Number(n)).toBe(0);
  });
});
