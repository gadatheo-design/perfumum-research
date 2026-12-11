/**
 * Les procédures qui appellent OpenAlex passent par le client unique (lot L, étape 1).
 *
 * Deux choses sont vérifiées, procédure par procédure :
 *   - la réponse garde sa forme et ses valeurs : ce qui est attendu ici est recalculé à partir de
 *     la réponse enregistrée, par la règle que chaque procédure appliquait avant le client ;
 *   - l'appel passe par server/_core/openalex.ts : pas de mailto, `per_page`, la clé dans
 *     l'en-tête, une seconde demande identique servie par le cache, `/topics` et non `/concepts`.
 *
 * Aucune base, aucun réseau : la connexion MySQL et `fetch` sont remplacés.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "./_core/context";
import { resetOpenAlexClient } from "./_core/openalex";
import { createPublicContext } from "./test-support/appel-procedures";
import { recorded, responseOf } from "./test-support/openalex-fixtures";

const MOLECULE = { id: 30002, name: "Linalol", cas_number: "78-70-6", iupac_name: "3,7-dimethylocta-1,6-dien-3-ol", wikidata_qid: "Q410932" };
const PLANT = { id: 150008, name: "Encens", latin_name: "Boswellia sacra" };

/** Une fausse connexion : elle répond aux deux lectures d'entité, et à rien d'autre. */
function fakeRows(sql: string): unknown[] {
  if (/\bFROM\s+molecules\b/i.test(sql)) return [MOLECULE];
  if (/\bFROM\s+plants\b/i.test(sql)) return [PLANT];
  return [];
}
const statements: string[] = [];
const fakeConnection = {
  execute: async (sql: unknown) => {
    statements.push(String(sql));
    return [fakeRows(String(sql)), []];
  },
  query: async (sql: unknown) => {
    statements.push(String(sql));
    return [fakeRows(String(sql)), []];
  },
  end: async () => undefined,
  release: () => undefined,
};

vi.mock("./db/mysqlPool", async importOriginal => ({
  ...(await importOriginal<typeof import("./db/mysqlPool")>()),
  getMysqlConnection: async () => fakeConnection,
  withMysqlConnection: async (fn: (conn: unknown) => unknown) => fn(fakeConnection),
}));

vi.mock("./db/core", async importOriginal => ({
  ...(await importOriginal<typeof import("./db/core")>()),
  // `execute` de Drizzle rend [lignes, champs] ; la procédure lit la molécule par son identifiant.
  getDb: async () => ({ execute: async () => [[MOLECULE], []] }),
}));

const { appRouter } = await import("./routers");

function adminContext(): TrpcContext {
  return {
    ...createPublicContext(),
    user: { id: 1, openId: "admin-de-test", name: "Admin", email: "admin@exemple.test", role: "admin" } as unknown as TrpcContext["user"],
  };
}

type Call = { url: URL; headers: Record<string, string> };
let calls: Call[] = [];
let openAlexCalls: Call[] = [];

/** Remplace `fetch` : chaque adresse d'OpenAlex reçoit la réponse enregistrée qui lui correspond. */
function serve(route: (url: URL) => string | Response) {
  calls = [];
  openAlexCalls = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(typeof input === "string" || input instanceof URL ? String(input) : input.url);
    const headers: Record<string, string> = {};
    new Headers(init?.headers).forEach((value, key) => {
      headers[key.toLowerCase()] = value;
    });
    const call = { url, headers };
    calls.push(call);
    if (url.hostname === "query.wikidata.org") return new Response(JSON.stringify({ head: { vars: [] }, results: { bindings: [] } }), { status: 200 });
    if (url.hostname !== "api.openalex.org") throw new Error(`appel inattendu : ${url}`);
    openAlexCalls.push(call);
    const answer = route(url);
    return typeof answer === "string" ? responseOf(recorded(answer)) : answer;
  });
}

type Work = Record<string, any>;
const worksOf = (name: string) => (recorded(name).corps as { results: Work[] }).results;
const metaOf = (name: string) => (recorded(name).corps as { meta: { count: number } }).meta;
const bareDoi = (work: Work) => (work.doi ? String(work.doi).replace("https://doi.org/", "") : null);
const authorsOf = (work: Work, max: number, separator: string) =>
  ((work.authorships ?? []) as Work[]).map(a => a.author?.display_name ?? "").filter(Boolean).slice(0, max).join(separator);
function abstractOf(work: Work): string | null {
  if (!work.abstract_inverted_index) return null;
  const words: [string, number][] = [];
  for (const [word, positions] of Object.entries(work.abstract_inverted_index as Record<string, number[]>)) {
    for (const position of positions) words.push([word, position]);
  }
  words.sort((a, b) => a[1] - b[1]);
  return words.map(([word]) => word).join(" ").substring(0, 800);
}

/**
 * Seul écart voulu avec la règle d'avant : `isOA` se lit dans `open_access.is_oa`. Les deux
 * procédures demandaient le champ `is_oa` dans `select=`, qu'OpenAlex refuse aujourd'hui (400,
 * « is_oa is not a valid select field », vérifié le 11.12.2026) : searchOpenAlex répondait par
 * une erreur, searchOpenAlexForMolecule par une liste vide.
 */
const isOpenAccess = (work: Work): boolean => work.open_access?.is_oa ?? false;

/** Ce que tout appel à OpenAlex doit respecter depuis le client unique. */
function expectThroughClient(expected: { key?: boolean } = {}) {
  expect(openAlexCalls.length).toBeGreaterThan(0);
  for (const call of openAlexCalls) {
    expect(call.url.searchParams.has("mailto"), `mailto dans ${call.url}`).toBe(false);
    expect(call.url.searchParams.has("per-page"), `per-page dans ${call.url}`).toBe(false);
    expect(call.url.searchParams.has("api_key")).toBe(false);
    expect(call.url.pathname.startsWith("/concepts"), `Concepts dépréciés : ${call.url}`).toBe(false);
    if (expected.key) expect(call.headers.authorization).toBe("Bearer cle-fictive-de-test");
    else expect(call.headers.authorization).toBeUndefined();
  }
}

beforeEach(() => {
  vi.stubEnv("OPENALEX_API_KEY", "");
  resetOpenAlexClient();
  statements.length = 0;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  resetOpenAlexClient();
});

describe("bibliography : les trois procédures publiques", () => {
  it("enrichFromTitle, par titre : même réponse, par le client", async () => {
    serve(() => "recherche-linalool");
    const caller = appRouter.createCaller(createPublicContext());
    const answer = await caller.bibliography.enrichFromTitle({ title: " linalool " });
    expect(answer).toEqual(
      worksOf("recherche-linalool").slice(0, 5).map(work => ({
        title: String(work.display_name || work.title || ""),
        authors: authorsOf(work, Infinity, " and "),
        year: work.publication_year ? Number(work.publication_year) : null,
        journal: work.primary_location?.source?.display_name ?? null,
        doi: bareDoi(work),
        url: bareDoi(work) ? `https://doi.org/${bareDoi(work)}` : null,
        pdfUrl: work.open_access?.oa_url ?? null,
        citationsCount: work.cited_by_count ? Number(work.cited_by_count) : 0,
        source: "openalex",
      }))
    );
    expect(openAlexCalls).toHaveLength(1);
    expect(openAlexCalls[0].url.pathname).toBe("/works");
    expect(openAlexCalls[0].url.searchParams.get("search")).toBe("linalool");
    expect(openAlexCalls[0].url.searchParams.get("per_page")).toBe("5");
    expectThroughClient();

    // La même demande, une seconde fois : servie par le cache du client.
    await caller.bibliography.enrichFromTitle({ title: "linalool" });
    expect(openAlexCalls).toHaveLength(1);
  });

  it("enrichFromTitle, par DOI : la fiche de l'article ; un DOI introuvable rend une liste vide", async () => {
    serve(url => (url.pathname.includes("doi-qui-n-existe-pas") ? "lecture-doi-absent" : "lecture-doi"));
    const caller = appRouter.createCaller(createPublicContext());
    const work = recorded("lecture-doi").corps as Work;
    const answer = await caller.bibliography.enrichFromTitle({ title: "", doi: "https://doi.org/10.5530/pc.2015.3.7" });
    expect(answer).toEqual([
      {
        title: String(work.display_name),
        authors: authorsOf(work, Infinity, " and "),
        year: 2015,
        journal: work.primary_location?.source?.display_name ?? null,
        doi: "10.5530/pc.2015.3.7",
        url: "https://doi.org/10.5530/pc.2015.3.7",
        pdfUrl: work.open_access?.oa_url ?? null,
        citationsCount: Number(work.cited_by_count),
        source: "openalex",
      },
    ]);
    expect(decodeURIComponent(openAlexCalls[0].url.pathname)).toBe("/works/https://doi.org/10.5530/pc.2015.3.7");
    expectThroughClient();

    expect(await caller.bibliography.enrichFromTitle({ title: "", doi: "10.9999/doi-qui-n-existe-pas" })).toEqual([]);
  });

  it("searchOpenAlex : même réponse, filtres et tri gardés", async () => {
    serve(() => "recherche-linalool");
    const caller = appRouter.createCaller(createPublicContext());
    const answer = await caller.bibliography.searchOpenAlex({
      query: "linalool",
      yearFrom: 2000,
      yearTo: 2020,
      openAccessOnly: true,
      sortBy: "cited_by_count",
      limit: 3,
    });
    expect(answer).toEqual({
      total: metaOf("recherche-linalool").count,
      results: worksOf("recherche-linalool").map(work => ({
        openAlexId: work.id ?? null,
        doi: bareDoi(work),
        title: work.title ?? "Sans titre",
        authors: authorsOf(work, 5, ", "),
        year: work.publication_year ?? null,
        journal: work.primary_location?.source?.display_name ?? null,
        citedByCount: work.cited_by_count ?? 0,
        isOA: isOpenAccess(work),
        oaUrl: work.open_access?.oa_url ?? null,
        abstract: abstractOf(work),
        url: bareDoi(work) ? `https://doi.org/${bareDoi(work)}` : (work.id ?? null),
      })),
    });
    const params = openAlexCalls[0].url.searchParams;
    expect(params.get("search")).toBe("linalool");
    expect(params.get("per_page")).toBe("3");
    expect(params.get("sort")).toBe("cited_by_count:desc");
    expect(params.get("filter")).toBe("from_publication_date:2000-01-01,to_publication_date:2020-12-31,is_oa:true");
    expect(params.get("select")).toContain("abstract_inverted_index");
    expect((params.get("select") ?? "").split(",")).not.toContain("is_oa");
    expectThroughClient();
  });

  it("searchOpenAlexForMolecule : même réponse", async () => {
    serve(() => "recherche-linalool");
    const caller = appRouter.createCaller(createPublicContext());
    const answer = await caller.bibliography.searchOpenAlexForMolecule({ moleculeId: MOLECULE.id, limit: 3 });
    expect(answer).toEqual({
      moleculeName: MOLECULE.name,
      total: metaOf("recherche-linalool").count,
      results: worksOf("recherche-linalool").map(work => ({
        openAlexId: work.id ?? null,
        doi: bareDoi(work),
        title: work.title ?? "Sans titre",
        authors: authorsOf(work, 3, ", "),
        year: work.publication_year ?? null,
        journal: work.primary_location?.source?.display_name ?? null,
        citedByCount: work.cited_by_count ?? 0,
        isOA: isOpenAccess(work),
        oaUrl: work.open_access?.oa_url ?? null,
        url: bareDoi(work) ? `https://doi.org/${bareDoi(work)}` : (work.id ?? null),
      })),
    });
    const params = openAlexCalls[0].url.searchParams;
    expect(params.get("search")).toBe(`${MOLECULE.name} ${MOLECULE.iupac_name}`);
    expect(params.get("filter")).toBe("type:article");
    expect(params.get("sort")).toBe("cited_by_count:desc");
    expect(params.get("per_page")).toBe("3");
    expectThroughClient();
  });

  it("OpenAlex injoignable : SERVICE_UNAVAILABLE, pas une erreur 500", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("réseau coupé");
    });
    const caller = appRouter.createCaller(createPublicContext());
    for (const call of [
      () => caller.bibliography.enrichFromTitle({ title: "linalool" }),
      () => caller.bibliography.searchOpenAlex({ query: "linalool" }),
      () => caller.bibliography.searchOpenAlexForMolecule({ moleculeId: MOLECULE.id }),
    ]) {
      const error = await call().catch(e => e);
      expect(error).toBeInstanceOf(TRPCError);
      expect((error as TRPCError).code).toBe("SERVICE_UNAVAILABLE");
    }
  });

  it("avec OPENALEX_API_KEY, la clé part dans l'en-tête", async () => {
    vi.stubEnv("OPENALEX_API_KEY", "cle-fictive-de-test");
    resetOpenAlexClient();
    serve(() => "recherche-linalool");
    await appRouter.createCaller(createPublicContext()).bibliography.searchOpenAlex({ query: "linalool" });
    expectThroughClient({ key: true });
  });
});

describe("sparql : les deux procédures réservées", () => {
  it("federatedOpenAlex, publications, années et auteurs : la réponse d'OpenAlex telle quelle", async () => {
    serve(url => (url.pathname === "/authors" ? "auteurs" : url.searchParams.has("group_by") ? "annees-linalool" : "recherche-linalool"));
    const caller = appRouter.createCaller(adminContext());
    const base = { entityType: "plant" as const, entityId: PLANT.id, useCache: false };

    const publications = (await caller.sparql.federatedOpenAlex({ ...base, queryType: "publications", limit: 3 })) as Record<string, unknown>;
    expect(publications).toMatchObject({ found: true, entityName: PLANT.name, entityType: "plant", queryType: "publications", searchTerm: PLANT.latin_name });
    expect(publications.data).toEqual(recorded("recherche-linalool").corps);
    expect(openAlexCalls[0].url.searchParams.get("search")).toBe(PLANT.latin_name);
    expect(openAlexCalls[0].url.searchParams.get("sort")).toBe("cited_by_count:desc");
    expect(openAlexCalls[0].url.searchParams.get("per_page")).toBe("3");

    const timeline = (await caller.sparql.federatedOpenAlex({ ...base, queryType: "timeline" })) as Record<string, unknown>;
    expect(timeline.data).toEqual(recorded("annees-linalool").corps);
    expect(openAlexCalls[1].url.searchParams.get("group_by")).toBe("publication_year");

    const authors = (await caller.sparql.federatedOpenAlex({ ...base, queryType: "authors", limit: 2 })) as Record<string, unknown>;
    expect(authors.data).toEqual(recorded("auteurs").corps);
    expect(openAlexCalls[2].url.pathname).toBe("/authors");
    expectThroughClient();
  });

  it("federatedOpenAlex, « concepts » : lit /topics, les Concepts étant dépréciés", async () => {
    serve(() => "topics-linalool");
    const caller = appRouter.createCaller(adminContext());
    const answer = (await caller.sparql.federatedOpenAlex({ entityType: "molecule", entityId: MOLECULE.id, queryType: "concepts", limit: 2, useCache: false })) as Record<string, unknown>;
    expect(openAlexCalls[0].url.pathname).toBe("/topics");
    expect(openAlexCalls[0].url.searchParams.get("search")).toBe(MOLECULE.cas_number);
    expect(answer).toMatchObject({ found: true, queryType: "concepts", searchTerm: MOLECULE.cas_number });
    expect(answer.data).toEqual(recorded("topics-linalool").corps);
    expectThroughClient();
  });

  it("federatedOpenAlex : OpenAlex injoignable rend l'erreur dans la réponse, comme avant", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("réseau coupé");
    });
    const answer = (await appRouter.createCaller(adminContext()).sparql.federatedOpenAlex({ entityType: "plant", entityId: PLANT.id, useCache: false })) as Record<string, unknown>;
    expect(answer).toMatchObject({ found: true, entityName: PLANT.name, results: [] });
    expect(typeof answer.error).toBe("string");
  });

  it("papersForMoleculeWithFallback : Wikidata vide, puis OpenAlex, même réponse", async () => {
    serve(() => "recherche-linalool");
    const answer = await appRouter.createCaller(adminContext()).sparql.papersForMoleculeWithFallback({ moleculeId: MOLECULE.id, limit: 3 });
    expect(answer).toEqual({
      source: "openalex",
      moleculeName: MOLECULE.name,
      qid: MOLECULE.wikidata_qid,
      papers: worksOf("recherche-linalool").map(work => ({
        qid: "",
        title: work.title || "Sans titre",
        doi: bareDoi(work) ?? undefined,
        date: work.publication_date ? String(work.publication_date).substring(0, 10) : undefined,
        journal: work.primary_location?.source ? work.primary_location.source.display_name : undefined,
        authors: authorsOf(work, 3, ", "),
        wikidataUrl: bareDoi(work) ? `https://doi.org/${bareDoi(work)}` : "",
        moleculeName: MOLECULE.name,
        moleculeQid: MOLECULE.wikidata_qid,
        citedByCount: work.cited_by_count,
      })),
    });
    const params = openAlexCalls[0].url.searchParams;
    expect(params.get("search")).toBe(`${MOLECULE.name} ${MOLECULE.cas_number}`);
    expect(params.get("filter")).toBe("type:article");
    expect(params.get("per_page")).toBe("3");
    expectThroughClient();
  });
});

describe("timeline : la frise publique", () => {
  it("getTimelineData, source OpenAlex : mêmes événements", async () => {
    serve(() => "recherche-linalool");
    const answer = await appRouter.createCaller(createPublicContext()).timeline.getTimelineData({ query: "linalool", sources: ["openalex"], yearFrom: 1990, yearTo: 2020, limit: 10 });
    const expected = worksOf("recherche-linalool")
      .map(work => ({
        id: `openalex-${String(work.id || "").split("/").pop()}`,
        year: Number(work.publication_year || 0),
        title: String(work.title || "Sans titre"),
        source: "openalex",
        type: "publication",
        doi: bareDoi(work) ?? undefined,
        journal: work.primary_location?.source?.display_name ? String(work.primary_location.source.display_name) : undefined,
        authors: authorsOf(work, 3, ", ") || undefined,
        url: work.doi ? String(work.doi) : undefined,
        citedByCount: work.cited_by_count ? Number(work.cited_by_count) : undefined,
      }))
      .filter(event => event.year > 1600)
      .sort((a, b) => b.year - a.year);
    expect(answer.events).toEqual(expected);
    expect(answer.stats.totalEvents).toBe(expected.length);
    const params = openAlexCalls[0].url.searchParams;
    expect(params.get("search")).toBe("linalool");
    expect(params.get("per_page")).toBe("10");
    expect(params.get("sort")).toBe("publication_year:desc");
    expect(params.get("filter")).toBe("publication_year:1990-2020");
    expectThroughClient();
  });

  it("getTimelineData : OpenAlex injoignable, la frise répond sans ses événements, comme avant", async () => {
    vi.stubGlobal("fetch", async () => {
      throw new Error("réseau coupé");
    });
    const answer = await appRouter.createCaller(createPublicContext()).timeline.getTimelineData({ query: "linalool", sources: ["openalex"], limit: 10 });
    expect(answer.events).toEqual([]);
  });
});
