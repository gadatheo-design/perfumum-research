/**
 * Le client OpenAlex unique (lot L, étape 1) : server/_core/openalex.ts.
 *
 * Aucun appel au réseau : `fetch`, l'horloge et l'attente sont injectés, et les réponses viennent
 * de server/test-support/openalex/ (enregistrées le 11.12.2026, sauf celles qui disent « source »).
 */
import { describe, expect, it } from "vitest";
import { TRPCError } from "@trpc/server";
import {
  OPENALEX_BASE_URL,
  cacheKeyOf,
  createOpenAlexClient,
  normalizeDoi,
  rebuildAbstract,
} from "./_core/openalex";
import { fakeClock, fakeFetch, recorded, responseOf } from "./test-support/openalex-fixtures";

const HEURE = 3_600_000;
const JOUR = 24 * HEURE;

function unavailable(error: unknown): boolean {
  return error instanceof TRPCError && error.code === "SERVICE_UNAVAILABLE";
}

describe("client OpenAlex : la demande", () => {
  it("n'envoie ni mailto ni clé dans l'adresse ; sans clé, aucun en-tête Authorization", async () => {
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")));
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...fakeClock() });
    await client.searchWorks({ search: "linalool", perPage: 3 });
    const url = new URL(net.calls[0].url);
    expect(url.origin).toBe(OPENALEX_BASE_URL);
    expect(url.pathname).toBe("/works");
    expect(url.searchParams.has("mailto")).toBe(false);
    expect(url.searchParams.has("api_key")).toBe(false);
    expect(net.calls[0].headers.authorization).toBeUndefined();
  });

  it("avec OPENALEX_API_KEY, envoie la clé dans l'en-tête Authorization, jamais dans l'adresse", async () => {
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")));
    const client = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, ...fakeClock() });
    await client.searchWorks({ search: "linalool" });
    expect(net.calls[0].headers.authorization).toBe("Bearer cle-fictive-de-test");
    expect(net.calls[0].url).not.toContain("cle-fictive-de-test");
  });

  it("écrit select=, per_page (100 au plus), filter, sort et group_by", async () => {
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")));
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...fakeClock() });
    await client.searchWorks({
      search: "linalool",
      select: ["id", "doi", "title"],
      perPage: 250,
      filter: "type:article",
      sort: "cited_by_count:desc",
    });
    const params = new URL(net.calls[0].url).searchParams;
    expect(params.get("select")).toBe("id,doi,title");
    expect(params.get("per_page")).toBe("100");
    expect(params.has("per-page")).toBe(false);
    expect(params.get("filter")).toBe("type:article");
    expect(params.get("sort")).toBe("cited_by_count:desc");

    await client.searchWorks({ search: "linalool lavandula", groupBy: "publication_year" });
    expect(new URL(net.calls[1].url).searchParams.get("group_by")).toBe("publication_year");
  });

  it("porte un délai maximal : chaque appel a un signal, et un appel qui expire répond SERVICE_UNAVAILABLE", async () => {
    const net = fakeFetch(() => {
      throw new DOMException("The operation was aborted due to timeout", "TimeoutError");
    });
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, timeoutMs: 5_000, ...fakeClock() });
    const error = await client.searchWorks({ search: "linalool" }).catch(e => e);
    expect(unavailable(error)).toBe(true);
    expect(net.calls[0].signal).toBeInstanceOf(AbortSignal);
  });

  it("rend le coût de l'appel, lu dans le bloc meta", async () => {
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")));
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...fakeClock() });
    const reponse = await client.searchWorks({ search: "linalool", perPage: 3 });
    expect(reponse.costUsd).toBe(0.001);
    expect(reponse.fromCache).toBe(false);
    expect(reponse.data.results).toHaveLength(3);
  });
});

describe("client OpenAlex : refus 429", () => {
  it("attend Retry-After puis réessaie", async () => {
    const horloge = fakeClock();
    const refus = recorded("refus-par-seconde");
    const net = fakeFetch((_url, index) => (index === 0 ? responseOf(refus, { "retry-after": "3" }) : responseOf(recorded("recherche-linalool"))), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const reponse = await client.searchWorks({ search: "linalool" });
    expect(reponse.data.results).toHaveLength(3);
    expect(net.calls).toHaveLength(2);
    expect(net.calls[1].at - net.calls[0].at).toBeGreaterThanOrEqual(3_000);
  });

  it("réessaie deux fois au plus, puis répond SERVICE_UNAVAILABLE", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("refus-par-seconde")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const error = await client.searchWorks({ search: "linalool" }).catch(e => e);
    expect(unavailable(error)).toBe(true);
    expect(net.calls).toHaveLength(3);
  });

  it("ne réessaie pas quand le budget du jour est épuisé, et ne rappelle plus avant la remise à zéro", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("refus-budget-du-jour")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    expect(unavailable(await client.searchWorks({ search: "linalool" }).catch(e => e))).toBe(true);
    expect(net.calls).toHaveLength(1);
    expect(unavailable(await client.searchWorks({ search: "santalol" }, { access: "reserved" }).catch(e => e))).toBe(true);
    expect(net.calls).toHaveLength(1);
    // Après la remise à zéro annoncée (10 612 s), le client rappelle.
    horloge.avancer(10_613_000);
    await client.searchWorks({ search: "santalol" }).catch(() => undefined);
    expect(net.calls).toHaveLength(2);
  });
});

describe("client OpenAlex : débit", () => {
  async function ecartMinimal(apiKey: string | null, appels: number): Promise<number> {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("lecture-doi")), horloge.now);
    const client = createOpenAlexClient({ apiKey, fetch: net.fetch, ...horloge });
    await Promise.all(Array.from({ length: appels }, (_, i) => client.get(`/works/W${i}`)));
    const instants = net.calls.map(call => call.at).sort((a, b) => a - b);
    expect(instants).toHaveLength(appels);
    return Math.min(...instants.slice(1).map((instant, i) => instant - instants[i]));
  }

  it("sans clé : 8 requêtes par seconde au plus", async () => {
    expect(await ecartMinimal(null, 20)).toBeGreaterThanOrEqual(125);
  });

  it("avec une clé : 25 requêtes par seconde au plus", async () => {
    const ecart = await ecartMinimal("cle-fictive-de-test", 30);
    expect(ecart).toBeGreaterThanOrEqual(40);
    expect(ecart).toBeLessThan(125);
  });

  it("recherche sémantique : une requête par seconde, avec le paramètre search.semantic", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("semantique-axe")), horloge.now);
    const client = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, ...horloge });
    await Promise.all([client.semanticSearch("résine d'encens", { perPage: 3 }), client.semanticSearch("bois de santal", { perPage: 3 })]);
    expect(net.calls).toHaveLength(2);
    expect(Math.abs(net.calls[1].at - net.calls[0].at)).toBeGreaterThanOrEqual(1_000);
    const params = new URL(net.calls[0].url).searchParams;
    expect(params.get("search.semantic")).toBe("résine d'encens");
    expect(params.has("search")).toBe(false);
  });
});

describe("client OpenAlex : cache", () => {
  it("la clé du cache est l'adresse sans la clé d'API", () => {
    expect(cacheKeyOf("https://api.openalex.org/works?search=linalool&api_key=secret&per_page=3")).toBe(
      "https://api.openalex.org/works?search=linalool&per_page=3"
    );
    expect(cacheKeyOf("https://api.openalex.org/works?search=linalool")).toBe("https://api.openalex.org/works?search=linalool");
  });

  it("une recherche est gardée 24 h", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    await client.searchWorks({ search: "linalool" });
    horloge.avancer(JOUR - 60_000);
    const seconde = await client.searchWorks({ search: "linalool" });
    expect(net.calls).toHaveLength(1);
    expect(seconde.fromCache).toBe(true);
    expect(seconde.costUsd).toBe(0);
    horloge.avancer(2 * 60_000);
    await client.searchWorks({ search: "linalool" });
    expect(net.calls).toHaveLength(2);
  });

  it("une lecture par DOI est gardée 30 jours, un DOI introuvable aussi", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(url => responseOf(recorded(url.pathname.includes("doi-qui-n-existe-pas") ? "lecture-doi-absent" : "lecture-doi")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const lu = await client.getWorkByDoi("https://doi.org/10.5530/PC.2015.3.7");
    expect(lu.data?.publication_year).toBe(2015);
    expect(new URL(net.calls[0].url).pathname).toBe("/works/https://doi.org/10.5530/pc.2015.3.7");
    const absent = await client.getWorkByDoi("10.9999/doi-qui-n-existe-pas");
    expect(absent.data).toBeNull();
    horloge.avancer(29 * JOUR);
    await client.getWorkByDoi("10.5530/pc.2015.3.7");
    await client.getWorkByDoi("10.9999/doi-qui-n-existe-pas");
    expect(net.calls).toHaveLength(2);
    horloge.avancer(2 * JOUR);
    await client.getWorkByDoi("10.5530/pc.2015.3.7");
    expect(net.calls).toHaveLength(3);
  });

  it("le cache est borné : les entrées les plus anciennes sortent", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("lecture-doi")), horloge.now);
    const client = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, maxCacheEntries: 3, ...horloge });
    for (const id of ["W1", "W2", "W3", "W4"]) await client.get(`/works/${id}`);
    expect(client.status().cacheEntries).toBe(3);
    await client.get("/works/W4");
    expect(net.calls).toHaveLength(4);
    await client.get("/works/W1");
    expect(net.calls).toHaveLength(5);
  });
});

describe("client OpenAlex : budget du jour", () => {
  const SELECT = ["id", "doi", "title"];

  it("suit le budget par les en-têtes de chaque réponse", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool"), { "x-ratelimit-limit-usd": "1", "x-ratelimit-remaining-usd": "0.716", "x-ratelimit-reset": "3600" }), horloge.now);
    const client = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, ...horloge });
    expect(client.budget()).toBeNull();
    await client.searchWorks({ search: "linalool" });
    expect(client.budget()).toMatchObject({ limitUsd: 1, remainingUsd: 0.716, usedUsd: 0.284, resetsAt: horloge.now() + HEURE });
  });

  it("sous le seuil, une procédure publique répond depuis le cache ou par SERVICE_UNAVAILABLE ; une procédure réservée passe", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool"), { "x-ratelimit-limit-usd": "1", "x-ratelimit-remaining-usd": "0.03", "x-ratelimit-reset": "3600" }), horloge.now);
    const client = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, publicMinBudgetUsd: 0.05, ...horloge });
    await client.searchWorks({ search: "linalool", select: SELECT }, { access: "public" });
    expect(net.calls).toHaveLength(1);

    // Déjà en cache : servie.
    const servie = await client.searchWorks({ search: "linalool", select: SELECT }, { access: "public" });
    expect(servie.fromCache).toBe(true);
    // Pas en cache : refusée sans appel.
    const error = await client.searchWorks({ search: "santalol", select: SELECT }, { access: "public" }).catch(e => e);
    expect(unavailable(error)).toBe(true);
    expect(net.calls).toHaveLength(1);
    // Une procédure réservée garde le reste du budget.
    await client.searchWorks({ search: "santalol", select: SELECT }, { access: "reserved" });
    expect(net.calls).toHaveLength(2);

    // Le lendemain, le budget est remis à zéro : la procédure publique rappelle.
    horloge.avancer(HEURE + 1_000);
    await client.searchWorks({ search: "vetiver", select: SELECT }, { access: "public" });
    expect(net.calls).toHaveLength(3);
  });

  it("lit /rate-limit quand une clé existe, et ne l'appelle pas sans clé", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("rate-limit-avec-cle")), horloge.now);
    const avecCle = createOpenAlexClient({ apiKey: "cle-fictive-de-test", fetch: net.fetch, ...horloge });
    const lu = await avecCle.readRateLimit();
    expect(new URL(net.calls[0].url).pathname).toBe("/rate-limit");
    expect(lu).toMatchObject({ dailyBudgetUsd: 1, usedUsd: 0.284, remainingUsd: 0.716, resetsAt: "2026-12-12T00:00:00.000Z" });
    expect(avecCle.budget()).toMatchObject({ limitUsd: 1, remainingUsd: 0.716 });

    const sansCle = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    expect(await sansCle.readRateLimit()).toBeNull();
    expect(net.calls).toHaveLength(1);
    expect(sansCle.status()).toMatchObject({ keyPresent: false, requestsPerSecond: 8 });
    expect(avecCle.status()).toMatchObject({ keyPresent: true, requestsPerSecond: 25 });
  });

  it("compte les appels d'un passage et s'arrête à sa limite", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(() => responseOf(recorded("recherche-linalool")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const meter = { calls: 0, costUsd: 0, maxCalls: 2 };
    await client.searchWorks({ search: "a" }, { meter });
    await client.searchWorks({ search: "b" }, { meter });
    await client.searchWorks({ search: "a" }, { meter }); // en cache : ne compte pas
    expect(meter).toMatchObject({ calls: 2, costUsd: 0.002 });
    const error = await client.searchWorks({ search: "c" }, { meter }).catch(e => e);
    expect(String(error?.message)).toMatch(/limite/i);
    expect(net.calls).toHaveLength(2);
  });
});

describe("client OpenAlex : lecture par lots de DOI", () => {
  it("lit 100 DOI par appel (filter=doi:…|…), rend chaque DOI demandé, et garde chaque lecture 30 jours", async () => {
    const horloge = fakeClock();
    const lot = recorded("lot-doi");
    const net = fakeFetch(() => responseOf(lot), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const dois = [
      "10.5530/pc.2015.3.7",
      "https://doi.org/10.1021/NP50080A001",
      "10.9999/doi-qui-n-existe-pas",
      ...Array.from({ length: 247 }, (_, i) => `10.1234/essai.${i}`),
    ];
    const lus = await client.getWorksByDoi(dois, { select: ["id", "doi", "title", "publication_year"] });
    expect(net.calls).toHaveLength(3);
    for (const call of net.calls) {
      const params = new URL(call.url).searchParams;
      const valeurs = (params.get("filter") ?? "").replace(/^doi:/, "").split("|");
      expect(params.get("filter")).toMatch(/^doi:/);
      expect(valeurs.length).toBeLessThanOrEqual(100);
      expect(params.get("per_page")).toBe("100");
      expect(params.get("select")).toBe("id,doi,title,publication_year");
    }
    expect(lus.calls).toBe(3);
    expect(lus.costUsd).toBeCloseTo(0.0003, 6);
    expect(lus.works.size).toBe(250);
    expect(lus.works.get("10.5530/pc.2015.3.7")?.publication_year).toBe(2015);
    expect(lus.works.get("10.1021/np50080a001")?.publication_year).toBe(1992);
    expect(lus.works.get("10.9999/doi-qui-n-existe-pas")).toBeNull();

    const relus = await client.getWorksByDoi(dois, { select: ["id", "doi", "title", "publication_year"] });
    expect(net.calls).toHaveLength(3);
    expect(relus.calls).toBe(0);
    expect(relus.costUsd).toBe(0);
    expect(relus.works.get("10.1021/np50080a001")?.publication_year).toBe(1992);
  });

  it("relit seuls les DOI d'un lot dont la réponse dépasse une page (un DOI porté par deux œuvres), au lieu de les dire introuvables", async () => {
    // Lot N2, chiffres de production (16.12) : 100 DOI demandés, 101 œuvres trouvées ; la page
    // n'en rend que 100, et le dernier DOI n'y figure pas. Il ne doit pas être compté « introuvable ».
    const horloge = fakeClock();
    const dois = Array.from({ length: 100 }, (_, i) => `10.1234/page.${i}`);
    const oeuvre = (doi: string, n: number) => ({ id: `https://openalex.org/W9${n}`, doi: `https://doi.org/${doi}`, title: `Œuvre ${n}`, publication_year: 2020 });
    const json = (corps: unknown) => new Response(JSON.stringify(corps), { status: 200, headers: { "content-type": "application/json" } });
    const net = fakeFetch(url => {
      if (url.pathname === "/works") {
        const results = [oeuvre(dois[0], 1000), ...dois.slice(0, 99).map((doi, i) => oeuvre(doi, i))];
        return json({ meta: { count: 101, per_page: 100, page: 1 }, results });
      }
      return json(oeuvre(dois[99], 99));
    }, horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const lus = await client.getWorksByDoi(dois, { select: ["id", "doi", "title", "publication_year"] });
    expect(lus.works.get(dois[99])?.title).toBe("Œuvre 99");
    expect([...lus.works.values()].filter(w => w === null)).toHaveLength(0);
    const seuls = net.calls.map(call => decodeURIComponent(new URL(call.url).pathname)).filter(chemin => chemin !== "/works");
    expect(seuls).toEqual([`/works/https://doi.org/${dois[99]}`]);
  });

  it("ne met pas dans un filtre un DOI qui porte une virgule ou une barre : il est lu seul", async () => {
    const horloge = fakeClock();
    const net = fakeFetch(url => responseOf(recorded(url.pathname === "/works" ? "lot-doi" : "lecture-doi-absent")), horloge.now);
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...horloge });
    const lus = await client.getWorksByDoi(["10.5530/pc.2015.3.7", "10.1000/a,b|c"]);
    const chemins = net.calls.map(call => decodeURIComponent(new URL(call.url).pathname)).sort();
    expect(chemins).toEqual(["/works", "/works/https://doi.org/10.1000/a,b|c"].sort());
    expect(new URL(net.calls.find(call => new URL(call.url).pathname === "/works")!.url).searchParams.get("filter")).toBe("doi:10.5530/pc.2015.3.7");
    expect(lus.works.get("10.1000/a,b|c")).toBeNull();
  });
});

describe("client OpenAlex : résumé, DOI, Topics", () => {
  it("rebâtit le résumé à partir d'abstract_inverted_index", () => {
    expect(rebuildAbstract({ Linalool: [0, 4], is: [1], a: [2], terpene: [3], "alcohol.": [5] })).toBe("Linalool is a terpene Linalool alcohol.");
    expect(rebuildAbstract(null)).toBeNull();
    expect(rebuildAbstract({})).toBeNull();

    const articles = (recorded("recherche-linalool").corps as { results: Array<{ abstract_inverted_index?: Record<string, number[]> | null }> }).results;
    const index = articles.find(article => article.abstract_inverted_index)?.abstract_inverted_index;
    expect(index).toBeTruthy();
    const resume = rebuildAbstract(index)!;
    const mots = Object.values(index!).reduce((total, positions) => total + positions.length, 0);
    expect(resume.split(" ")).toHaveLength(mots);
    for (const mot of Object.keys(index!).slice(0, 20)) expect(resume).toContain(mot);
  });

  it("ramène un DOI à sa forme nue, en minuscules", () => {
    expect(normalizeDoi("https://doi.org/10.1021/NP50080A001")).toBe("10.1021/np50080a001");
    expect(normalizeDoi("http://dx.doi.org/10.5530/pc.2015.3.7 ")).toBe("10.5530/pc.2015.3.7");
    expect(normalizeDoi("doi:10.5530/pc.2015.3.7")).toBe("10.5530/pc.2015.3.7");
    expect(normalizeDoi("pas un doi")).toBeNull();
    expect(normalizeDoi("")).toBeNull();
    expect(normalizeDoi(null)).toBeNull();
  });

  it("cherche les Topics, pas les Concepts", async () => {
    const net = fakeFetch(() => responseOf(recorded("topics-linalool")));
    const client = createOpenAlexClient({ apiKey: null, fetch: net.fetch, ...fakeClock() });
    const reponse = await client.searchTopics("linalool", { perPage: 2 });
    expect(new URL(net.calls[0].url).pathname).toBe("/topics");
    expect(reponse.data.results[0]).toMatchObject({ id: "https://openalex.org/T10225", display_name: "Essential Oils and Antimicrobial Activity" });
  });
});
