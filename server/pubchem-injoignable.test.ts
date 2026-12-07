/**
 * Lot E0, suite du 06.12 — bibliographySources.getPubChemLiterature quand
 * PubChem ne répond pas.
 *
 * La procédure appelle PubChem puis PubMed à chaque affichage d'une fiche
 * molécule. Un appel qui n'aboutit pas (réseau coupé, délai dépassé, service
 * en panne) remontait tel quel : erreur 500, trois fois de suite avec les
 * nouvelles tentatives du navigateur. Elle doit répondre par une erreur
 * typée, comme le géocodage quand Nominatim est injoignable
 * (SERVICE_UNAVAILABLE, 503) : la page peut alors le dire.
 *
 * Aucune requête ne part : fetch est remplacé le temps du test.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { bibliographySourcesRouter } from "./routers/bibliography-sources";

const caller = bibliographySourcesRouter.createCaller({
  req: { headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
  user: null,
});

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const pmidList = { InformationList: { Information: [{ CID: 1, PubMedID: [111, 222] }] } };

afterEach(() => vi.unstubAllGlobals());

describe("getPubChemLiterature : PubChem injoignable", () => {
  it.each([
    { cas: "réseau coupé", failure: () => Promise.reject(new TypeError("fetch failed")) },
    { cas: "délai dépassé", failure: () => Promise.reject(new DOMException("The operation was aborted due to timeout", "TimeoutError")) },
    { cas: "PubChem en panne (503)", failure: () => Promise.resolve(json({ Fault: { Code: "PUGREST.ServerBusy" } }, 503)) },
  ])("$cas : erreur typée SERVICE_UNAVAILABLE, pas une erreur 500", async ({ failure }) => {
    vi.stubGlobal("fetch", vi.fn(failure));
    await expect(caller.getPubChemLiterature({ pubchemCid: 1 })).rejects.toMatchObject({
      code: "SERVICE_UNAVAILABLE",
      message: expect.stringContaining("PubChem est injoignable"),
    });
  });

  it("PubMed injoignable après la liste de PubChem : même erreur typée", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json(pmidList)).mockRejectedValueOnce(new TypeError("fetch failed"));
    vi.stubGlobal("fetch", fetchMock);
    await expect(caller.getPubChemLiterature({ pubchemCid: 1 })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("molécule sans publication chez PubChem (404) : liste vide, pas une erreur", async () => {
    vi.stubGlobal("fetch", vi.fn(() => Promise.resolve(json({ Fault: { Code: "PUGREST.NotFound" } }, 404))));
    await expect(caller.getPubChemLiterature({ pubchemCid: 1 })).resolves.toEqual({ pmids: [], articles: [] });
  });

  it("PubChem et PubMed répondent : les articles sont rendus", async () => {
    const summary = {
      result: {
        "111": { title: "Titre A", sortfirstauthor: "Auteur A", pubdate: "2020 Jan", fulljournalname: "Revue A", articleids: [{ idtype: "doi", value: "10.1000/a" }] },
        "222": { title: "Titre B", sortfirstauthor: "Auteur B", pubdate: "2019", fulljournalname: "Revue B", articleids: [] },
      },
    };
    vi.stubGlobal("fetch", vi.fn().mockResolvedValueOnce(json(pmidList)).mockResolvedValueOnce(json(summary)));
    const result = await caller.getPubChemLiterature({ pubchemCid: 1 });
    expect(result.pmids).toEqual([111, 222]);
    expect(result.articles.map(article => [article.pmid, article.year, article.url])).toEqual([
      [111, 2020, "https://doi.org/10.1000/a"],
      [222, 2019, "https://pubmed.ncbi.nlm.nih.gov/222/"],
    ]);
  });
});
