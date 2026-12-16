/**
 * Le seul client d'OpenAlex (lot L, étape 1).
 *
 * Tout appel à api.openalex.org passe par ici ; server/openalex-appels.test.ts refuse une adresse
 * d'OpenAlex écrite ailleurs. Ce que le client garantit, d'après la documentation lue le
 * 11.12.2026 (help.openalex.org : api/authentication, access/pricing, api/deprecations) :
 *
 *   - la clé, facultative, est lue dans OPENALEX_API_KEY et part dans l'en-tête
 *     `Authorization: Bearer`, jamais dans l'adresse ; aucun `mailto` (ignoré depuis février 2026) ;
 *   - un délai maximal par appel (OPENALEX_TIMEOUT_MS, 12 s par défaut) ;
 *   - sur un refus 429, attendre `Retry-After` puis réessayer, deux fois au plus ; un 429
 *     « daily_budget » n'est pas réessayé, et plus aucun appel ne part avant la remise à zéro ;
 *   - un débit borné : 8 requêtes par seconde sans clé, 25 avec (les limites d'OpenAlex sont 10 et
 *     30), 1 par seconde pour la recherche sémantique ;
 *   - un cache en mémoire, dont la clé est l'adresse sans la clé d'API : 24 h pour une recherche,
 *     30 jours pour une lecture par DOI ;
 *   - le budget du jour, suivi par les en-têtes `X-RateLimit-*` de chaque réponse. Sous
 *     OPENALEX_PUBLIC_MIN_BUDGET_USD (0,02 $ par défaut), un appel « public » répond depuis le
 *     cache ou par SERVICE_UNAVAILABLE ; un appel « reserved » (administration) passe encore ;
 *   - `select=`, `per_page` (100 au plus), la lecture par lots de 100 DOI (`filter=doi:a|b|…`) ;
 *   - le résumé rebâti à partir d'`abstract_inverted_index` ;
 *   - les Topics (`/topics`) à la place des Concepts, dépréciés.
 *
 * OpenAlex injoignable, lent, en erreur ou à court de budget : SERVICE_UNAVAILABLE, jamais une
 * erreur 500 (CLAUDE.md, « Source externe injoignable »).
 *
 * Le cache et le budget vivent dans la mémoire du processus : ils repartent de zéro à chaque
 * démarrage, et ne sont pas partagés entre deux instances du site.
 */
import { TRPCError } from "@trpc/server";
import { OUTBOUND_USER_AGENT } from "./env";
import { outboundSignal } from "./outbound";

export const OPENALEX_BASE_URL = "https://api.openalex.org";

export const OPENALEX_UNAVAILABLE_MESSAGE =
  "OpenAlex est injoignable : les publications ne peuvent pas être lues pour le moment.";
export const OPENALEX_BUDGET_MESSAGE =
  "Le budget OpenAlex du jour est presque épuisé : cette recherche reprendra après minuit (UTC).";
export const OPENALEX_KEY_REFUSED_MESSAGE =
  "OpenAlex refuse la clé de cette installation (OPENALEX_API_KEY) : les publications ne peuvent pas être lues.";

/** Durée de garde d'une recherche ou d'une liste. */
export const OPENALEX_SEARCH_TTL_MS = 24 * 3_600_000;
/** Durée de garde d'une lecture par DOI, trouvé ou non. */
export const OPENALEX_DOI_TTL_MS = 30 * 24 * 3_600_000;

const RATE_WITHOUT_KEY = 8;
const RATE_WITH_KEY = 25;
/** Recherche sémantique : 1 requête par seconde chez OpenAlex, sans rafale possible. */
const SEMANTIC_INTERVAL_MS = 1_050;
const MAX_RETRIES_AFTER_429 = 2;
/** Au-delà, attendre ne sert à rien pour une requête web : on renonce tout de suite. */
const MAX_RETRY_WAIT_MS = 30_000;
const DOI_BATCH_SIZE = 100;
const DOI_FILTER_MAX_LENGTH = 4_000;
/** Un crédit d'OpenAlex vaut 0,0001 $ (access/example-costs). */
const CREDIT_USD = 0.0001;
const DEFAULT_TIMEOUT_MS = 12_000;
const DEFAULT_PUBLIC_MIN_BUDGET_USD = 0.02;
const DEFAULT_MAX_CACHE_ENTRIES = 5_000;

/** « public » : appel fait pour une procédure publique. « reserved » : pour l'administration. */
export type OpenAlexAccess = "public" | "reserved";

/** Compteur d'un passage (le pilote) : appels au réseau, coût, et limite d'appels. */
export type OpenAlexMeter = { calls: number; costUsd: number; maxCalls?: number };

export type OpenAlexCallOptions = {
  access?: OpenAlexAccess;
  meter?: OpenAlexMeter;
};

export type OpenAlexResult<T> = {
  data: T;
  /** Coût de l'appel, lu dans `meta.cost_usd` ou dans les en-têtes ; 0 depuis le cache. */
  costUsd: number;
  fromCache: boolean;
  url: string;
};

export type OpenAlexList<T> = {
  meta?: { count?: number; page?: number; per_page?: number; cost_usd?: number; [key: string]: unknown };
  results: T[];
  group_by?: Array<{ key: string; key_display_name?: string; count: number }>;
};

export type OpenAlexWork = {
  id?: string;
  doi?: string | null;
  title?: string | null;
  display_name?: string | null;
  publication_year?: number | null;
  publication_date?: string | null;
  type?: string | null;
  ids?: { openalex?: string; doi?: string; pmid?: string; pmcid?: string; mag?: string };
  primary_location?: {
    license?: string | null;
    source?: { display_name?: string | null } | null;
    [key: string]: unknown;
  } | null;
  open_access?: { is_oa?: boolean; oa_status?: string; oa_url?: string | null } | null;
  is_oa?: boolean;
  authorships?: Array<{ author?: { display_name?: string | null } | null }>;
  cited_by_count?: number;
  abstract_inverted_index?: Record<string, number[]> | null;
  relevance_score?: number | null;
  [key: string]: unknown;
};

export type OpenAlexTopic = {
  id?: string;
  display_name?: string;
  description?: string;
  keywords?: Array<{ id?: string; display_name?: string }>;
  subfield?: { id?: string; display_name?: string };
  field?: { id?: string; display_name?: string };
  domain?: { id?: string; display_name?: string };
  works_count?: number;
  cited_by_count?: number;
  [key: string]: unknown;
};

export type OpenAlexBudget = {
  limitUsd: number | null;
  remainingUsd: number;
  usedUsd: number | null;
  /** Heure de la remise à zéro (minuit UTC), en millisecondes. */
  resetsAt: number;
  /** D'où vient l'information : les en-têtes d'une réponse, ou `/rate-limit`. */
  source: "en-têtes" | "/rate-limit";
};

export type OpenAlexRateLimit = {
  dailyBudgetUsd: number;
  usedUsd: number;
  remainingUsd: number;
  prepaidUsd: number;
  resetsAt: string | null;
  requestsPerSecond: number | null;
};

export type OpenAlexStatus = {
  keyPresent: boolean;
  requestsPerSecond: number;
  publicMinBudgetUsd: number;
  budget: OpenAlexBudget | null;
  cacheEntries: number;
};

export type OpenAlexWorksParams = {
  search?: string;
  filter?: string;
  sort?: string;
  select?: readonly string[] | string;
  perPage?: number;
  groupBy?: string;
};

export type OpenAlexClientOptions = {
  /** `null` : pas de clé. Absent : OPENALEX_API_KEY. */
  apiKey?: string | null;
  fetch?: typeof fetch;
  now?: () => number;
  sleep?: (ms: number) => Promise<void>;
  timeoutMs?: number;
  publicMinBudgetUsd?: number;
  maxCacheEntries?: number;
};

type Params = Record<string, string | number | undefined | null>;
type GetOptions = OpenAlexCallOptions & {
  /** « doi » : lecture par identifiant, gardée 30 jours. Sinon 24 h. */
  ttl?: "search" | "doi";
  semantic?: boolean;
  /** Un 404 rend `null` (et se garde) au lieu de lever NOT_FOUND. */
  notFoundAsNull?: boolean;
  /** Ne pas garder la réponse sous son adresse (les lots de DOI se gardent DOI par DOI). */
  skipCache?: boolean;
};

/** Levée quand un passage a épuisé le nombre d'appels qu'il s'était donné. */
export class OpenAlexCallLimitError extends Error {
  constructor(maxCalls: number) {
    super(`La limite de ${maxCalls} appels à OpenAlex est atteinte pour ce passage.`);
    this.name = "OpenAlexCallLimitError";
  }
}

function unavailable(message: string, cause?: unknown): TRPCError {
  return new TRPCError({ code: "SERVICE_UNAVAILABLE", message, cause });
}

function round6(value: number): number {
  return Math.round(value * 1e6) / 1e6;
}

function positiveNumber(raw: string | undefined, fallback: number): number {
  const value = Number(raw);
  return raw !== undefined && raw !== "" && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** L'adresse sans la clé d'API : c'est la clé du cache. */
export function cacheKeyOf(url: string): string {
  const parsed = new URL(url);
  parsed.searchParams.delete("api_key");
  return parsed.toString();
}

/** Un DOI ramené à sa forme nue, en minuscules ; `null` si ce n'en est pas un. */
export function normalizeDoi(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const doi = raw
    .trim()
    .replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")
    .replace(/^doi:\s*/i, "")
    .toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : null;
}

/** Le résumé d'un article, rebâti à partir de son index inversé (mot → positions). */
export function rebuildAbstract(index: Record<string, number[]> | null | undefined): string | null {
  if (!index) return null;
  const words: Array<[number, string]> = [];
  for (const [word, positions] of Object.entries(index)) {
    if (!Array.isArray(positions)) continue;
    for (const position of positions) words.push([position, word]);
  }
  if (words.length === 0) return null;
  words.sort((a, b) => a[0] - b[0]);
  return words.map(([, word]) => word).join(" ");
}

function buildUrl(path: string, params: Params): string {
  const url = new URL(OPENALEX_BASE_URL + path);
  for (const [name, value] of Object.entries(params)) {
    if (value === undefined || value === null || value === "") continue;
    url.searchParams.set(name, String(value));
  }
  return url.toString();
}

function selectOf(select: readonly string[] | string | undefined): string | undefined {
  if (!select) return undefined;
  return typeof select === "string" ? select : select.join(",");
}

function perPageOf(perPage: number | undefined, max = 100): number | undefined {
  if (perPage === undefined) return undefined;
  return Math.max(1, Math.min(max, Math.floor(perPage)));
}

export type OpenAlexClient = ReturnType<typeof createOpenAlexClient>;

export function createOpenAlexClient(options: OpenAlexClientOptions = {}) {
  const apiKey = options.apiKey === undefined ? process.env.OPENALEX_API_KEY?.trim() || null : options.apiKey;
  // Lu à chaque appel, pas à la création : un test peut remplacer le `fetch` global après coup.
  // Le délai est posé plus bas, sur le seul appel au réseau du client (`request`).
  const fetchImpl = options.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => globalThis.fetch(input, init));
  const now = options.now ?? Date.now;
  const sleep = options.sleep ?? ((ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms)));
  const timeoutMs = options.timeoutMs ?? Math.max(1_000, positiveNumber(process.env.OPENALEX_TIMEOUT_MS, DEFAULT_TIMEOUT_MS));
  const publicMinBudgetUsd =
    options.publicMinBudgetUsd ?? positiveNumber(process.env.OPENALEX_PUBLIC_MIN_BUDGET_USD, DEFAULT_PUBLIC_MIN_BUDGET_USD);
  const maxCacheEntries = options.maxCacheEntries ?? DEFAULT_MAX_CACHE_ENTRIES;
  const requestsPerSecond = apiKey ? RATE_WITH_KEY : RATE_WITHOUT_KEY;
  const interval = 1_000 / requestsPerSecond;

  const cache = new Map<string, { expires: number; data: unknown }>();
  let nextSlot = 0;
  let nextSemanticSlot = 0;
  let budgetState: OpenAlexBudget | null = null;
  /** Budget du jour épuisé (429 « daily_budget ») : aucun appel avant cette heure. */
  let exhaustedUntil = 0;

  function readCache(key: string): { data: unknown } | null {
    const hit = cache.get(key);
    if (!hit) return null;
    if (hit.expires > now()) return hit;
    cache.delete(key);
    return null;
  }

  function writeCache(key: string, data: unknown, ttl: "search" | "doi"): void {
    cache.delete(key);
    cache.set(key, { expires: now() + (ttl === "doi" ? OPENALEX_DOI_TTL_MS : OPENALEX_SEARCH_TTL_MS), data });
    while (cache.size > maxCacheEntries) {
      const oldest = cache.keys().next().value;
      if (oldest === undefined) break;
      cache.delete(oldest);
    }
  }

  /** Réserve le prochain créneau : les appels partent espacés, même lancés ensemble. */
  async function takeSlot(semantic: boolean): Promise<void> {
    const instant = now();
    let start = Math.max(instant, nextSlot);
    if (semantic) {
      start = Math.max(start, nextSemanticSlot);
      nextSemanticSlot = start + SEMANTIC_INTERVAL_MS;
    }
    nextSlot = start + interval;
    if (start > instant) await sleep(start - instant);
  }

  function noteBudget(headers: Headers): void {
    const number = (name: string): number | null => {
      const raw = headers.get(name);
      const value = raw === null || raw === "" ? NaN : Number(raw);
      return Number.isFinite(value) ? value : null;
    };
    const remainingCredits = number("x-ratelimit-remaining");
    const limitCredits = number("x-ratelimit-limit");
    const remainingUsd = number("x-ratelimit-remaining-usd") ?? (remainingCredits === null ? null : remainingCredits * CREDIT_USD);
    if (remainingUsd === null) return;
    const limitUsd = number("x-ratelimit-limit-usd") ?? (limitCredits === null ? null : limitCredits * CREDIT_USD);
    const resetSeconds = number("x-ratelimit-reset");
    budgetState = {
      limitUsd,
      remainingUsd: round6(remainingUsd),
      usedUsd: limitUsd === null ? null : round6(Math.max(0, limitUsd - remainingUsd)),
      resetsAt: now() + (resetSeconds === null ? msUntilUtcMidnight() : resetSeconds * 1_000),
      source: "en-têtes",
    };
  }

  function msUntilUtcMidnight(): number {
    const instant = new Date(now());
    return Date.UTC(instant.getUTCFullYear(), instant.getUTCMonth(), instant.getUTCDate() + 1) - instant.getTime();
  }

  function budget(): OpenAlexBudget | null {
    return budgetState && now() < budgetState.resetsAt ? budgetState : null;
  }

  /** Refuse l'appel avant qu'il parte : budget épuisé, ou trop bas pour une procédure publique. */
  function guard(access: OpenAlexAccess, meter: OpenAlexMeter | undefined): void {
    if (now() < exhaustedUntil) throw unavailable(OPENALEX_BUDGET_MESSAGE);
    const known = budget();
    if (access === "public" && known && known.remainingUsd < publicMinBudgetUsd) throw unavailable(OPENALEX_BUDGET_MESSAGE);
    if (meter?.maxCalls !== undefined && meter.calls >= meter.maxCalls) throw new OpenAlexCallLimitError(meter.maxCalls);
  }

  function costOf(headers: Headers, body: unknown): number {
    const meta = (body as { meta?: { cost_usd?: unknown } } | null)?.meta?.cost_usd;
    if (typeof meta === "number" && Number.isFinite(meta)) return meta;
    const usd = Number(headers.get("x-ratelimit-cost-usd"));
    if (headers.get("x-ratelimit-cost-usd") !== null && Number.isFinite(usd)) return usd;
    const credits = Number(headers.get("x-ratelimit-credits-used"));
    return headers.get("x-ratelimit-credits-used") !== null && Number.isFinite(credits) ? round6(credits * CREDIT_USD) : 0;
  }

  /** Un appel au réseau, avec le débit, le délai et les reprises après un 429. */
  async function request(url: string, semantic: boolean): Promise<{ status: number; data: unknown; costUsd: number }> {
    const headers: Record<string, string> = { Accept: "application/json", "User-Agent": OUTBOUND_USER_AGENT };
    if (apiKey) headers.Authorization = `Bearer ${apiKey}`;
    for (let attempt = 0; ; attempt++) {
      await takeSlot(semantic);
      let response: Response;
      try {
        response = await fetchImpl(url, { headers, signal: outboundSignal(timeoutMs) });
      } catch (cause) {
        throw unavailable(OPENALEX_UNAVAILABLE_MESSAGE, cause);
      }
      noteBudget(response.headers);

      if (response.status === 429) {
        const body = (await response.json().catch(() => null)) as { reason?: string } | null;
        const retryAfter = Number(response.headers.get("retry-after"));
        const waitMs = (Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : 1) * 1_000;
        if (body?.reason === "daily_budget") {
          exhaustedUntil = budgetState ? budgetState.resetsAt : now() + waitMs;
          throw unavailable(OPENALEX_BUDGET_MESSAGE);
        }
        if (attempt >= MAX_RETRIES_AFTER_429 || waitMs > MAX_RETRY_WAIT_MS) throw unavailable(OPENALEX_UNAVAILABLE_MESSAGE);
        await sleep(waitMs);
        continue;
      }
      if (response.status === 404) return { status: 404, data: null, costUsd: costOf(response.headers, null) };
      if (response.status === 401 || response.status === 403) throw unavailable(OPENALEX_KEY_REFUSED_MESSAGE);
      if (response.status >= 500) throw unavailable(OPENALEX_UNAVAILABLE_MESSAGE);

      let body: unknown;
      try {
        body = await response.json();
      } catch (cause) {
        throw unavailable(OPENALEX_UNAVAILABLE_MESSAGE, cause);
      }
      if (!response.ok) {
        const detail = (body as { message?: unknown } | null)?.message;
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: `OpenAlex refuse cette demande (${response.status})${typeof detail === "string" ? ` : ${detail.slice(0, 300)}` : ""}.`,
        });
      }
      return { status: response.status, data: body, costUsd: costOf(response.headers, body) };
    }
  }

  /** Lit une adresse d'OpenAlex : depuis le cache si elle y est, sinon sur le réseau. */
  async function get<T = unknown>(path: string, params: Params = {}, opts: GetOptions = {}): Promise<OpenAlexResult<T>> {
    const url = buildUrl(path, params);
    const key = cacheKeyOf(url);
    if (!opts.skipCache) {
      const hit = readCache(key);
      if (hit) {
        if (hit.data === null && !opts.notFoundAsNull) throw new TRPCError({ code: "NOT_FOUND", message: "Introuvable dans OpenAlex." });
        return { data: hit.data as T, costUsd: 0, fromCache: true, url };
      }
    }
    guard(opts.access ?? "public", opts.meter);
    const answer = await request(url, opts.semantic ?? false);
    if (opts.meter) {
      opts.meter.calls += 1;
      opts.meter.costUsd = round6(opts.meter.costUsd + answer.costUsd);
    }
    if (!opts.skipCache) writeCache(key, answer.data, opts.ttl ?? "search");
    if (answer.status === 404 && !opts.notFoundAsNull) throw new TRPCError({ code: "NOT_FOUND", message: "Introuvable dans OpenAlex." });
    return { data: answer.data as T, costUsd: answer.costUsd, fromCache: false, url };
  }

  function worksParams(params: OpenAlexWorksParams): Params {
    return {
      search: params.search,
      filter: params.filter,
      sort: params.sort,
      group_by: params.groupBy,
      per_page: perPageOf(params.perPage),
      select: selectOf(params.select),
    };
  }

  /** Recherche ou liste d'articles (`/works`). */
  function searchWorks(params: OpenAlexWorksParams, opts: OpenAlexCallOptions = {}) {
    return get<OpenAlexList<OpenAlexWork>>("/works", worksParams(params), opts);
  }

  /** Recherche d'auteurs (`/authors`). */
  function searchAuthors(params: { search: string; perPage?: number; select?: readonly string[] | string }, opts: OpenAlexCallOptions = {}) {
    return get<OpenAlexList<Record<string, unknown>>>(
      "/authors",
      { search: params.search, per_page: perPageOf(params.perPage), select: selectOf(params.select) },
      opts
    );
  }

  /** Recherche de Topics (`/topics`) : ils remplacent les Concepts, dépréciés. */
  function searchTopics(search: string, params: { perPage?: number; select?: readonly string[] | string } = {}, opts: OpenAlexCallOptions = {}) {
    return get<OpenAlexList<OpenAlexTopic>>(
      "/topics",
      { search, per_page: perPageOf(params.perPage), select: selectOf(params.select) },
      opts
    );
  }

  /** Recherche sémantique : 2 000 caractères et 50 résultats au plus, 1 requête par seconde. */
  function semanticSearch(
    text: string,
    params: { perPage?: number; select?: readonly string[] | string; filter?: string } = {},
    opts: OpenAlexCallOptions = {}
  ) {
    return get<OpenAlexList<OpenAlexWork>>(
      "/works",
      {
        "search.semantic": text.trim().slice(0, 2_000),
        filter: params.filter,
        per_page: perPageOf(params.perPage, 50),
        select: selectOf(params.select),
      },
      { ...opts, semantic: true }
    );
  }

  /** Un article lu par son DOI ; `null` s'il n'est pas dans OpenAlex. Lecture gratuite, gardée 30 jours. */
  async function getWorkByDoi(
    rawDoi: string,
    opts: OpenAlexCallOptions & { select?: readonly string[] | string } = {}
  ): Promise<OpenAlexResult<OpenAlexWork | null>> {
    const doi = normalizeDoi(rawDoi);
    if (!doi) return { data: null, costUsd: 0, fromCache: true, url: "" };
    // encodeURI garde « / » ; « ? » et « # » couperaient l'adresse.
    const path = `/works/https://doi.org/${encodeURI(doi).replace(/\?/g, "%3F").replace(/#/g, "%23")}`;
    return get<OpenAlexWork | null>(path, { select: selectOf(opts.select) }, { ...opts, ttl: "doi", notFoundAsNull: true });
  }

  /**
   * Des articles lus par leurs DOI, 100 par appel. Rend une entrée par DOI demandé (forme nue) :
   * l'article, ou `null` s'il n'est pas dans OpenAlex. Chaque DOI est gardé 30 jours.
   */
  async function getWorksByDoi(
    rawDois: Iterable<string>,
    opts: OpenAlexCallOptions & { select?: readonly string[] | string } = {}
  ): Promise<{ works: Map<string, OpenAlexWork | null>; costUsd: number; calls: number }> {
    let select = selectOf(opts.select);
    // Sans le champ « doi », une réponse ne se rattache plus au DOI demandé.
    if (select && !select.split(",").includes("doi")) select = `${select},doi`;
    const works = new Map<string, OpenAlexWork | null>();
    const dois = [...new Set([...rawDois].map(normalizeDoi).filter((doi): doi is string => doi !== null))];
    const keyOf = (doi: string) => `lot-doi:${doi}?select=${select ?? ""}`;
    const missing: string[] = [];
    for (const doi of dois) {
      const hit = readCache(keyOf(doi));
      if (hit) works.set(doi, hit.data as OpenAlexWork | null);
      else missing.push(doi);
    }

    let costUsd = 0;
    let calls = 0;
    // Dans un filtre, « , » veut dire ET et « | » veut dire OU : un tel DOI se lit seul.
    const alone = missing.filter(doi => /[,|]/.test(doi));
    const batches: string[][] = [];
    let current: string[] = [];
    let length = 0;
    for (const doi of missing.filter(doi => !/[,|]/.test(doi))) {
      if (current.length >= DOI_BATCH_SIZE || (current.length > 0 && length + doi.length + 1 > DOI_FILTER_MAX_LENGTH)) {
        batches.push(current);
        current = [];
        length = 0;
      }
      current.push(doi);
      length += doi.length + 1;
    }
    if (current.length > 0) batches.push(current);

    for (const batch of batches) {
      const answer = await get<OpenAlexList<OpenAlexWork>>(
        "/works",
        { filter: `doi:${batch.join("|")}`, per_page: DOI_BATCH_SIZE, select },
        { access: opts.access, meter: opts.meter, ttl: "doi", skipCache: true }
      );
      calls += 1;
      costUsd += answer.costUsd;
      const found = new Map<string, OpenAlexWork>();
      for (const work of answer.data?.results ?? []) {
        const doi = normalizeDoi(work.doi ?? work.ids?.doi);
        if (doi && !found.has(doi)) found.set(doi, work);
      }
      // Une réponse qui dépasse sa page (un DOI porté par plusieurs œuvres) ne dit rien des DOI
      // absents de la page : ceux-là se relisent seuls, au lieu d'être dits introuvables (lot N2).
      const count = Number(answer.data?.meta?.count ?? 0);
      const tronquee = count > (answer.data?.results?.length ?? 0);
      for (const doi of batch) {
        const work = found.get(doi) ?? null;
        if (!work && tronquee) {
          alone.push(doi);
          continue;
        }
        works.set(doi, work);
        writeCache(keyOf(doi), work, "doi");
      }
    }
    for (const doi of alone) {
      const answer = await getWorkByDoi(doi, { access: opts.access, meter: opts.meter, select });
      if (!answer.fromCache) calls += 1;
      costUsd += answer.costUsd;
      works.set(doi, answer.data);
      writeCache(keyOf(doi), answer.data, "doi");
    }
    return { works, costUsd: round6(costUsd), calls };
  }

  /** Le budget du jour, lu par `/rate-limit` (gratuit). `null` sans clé : OpenAlex ne le donne qu'à une clé. */
  async function readRateLimit(): Promise<OpenAlexRateLimit | null> {
    if (!apiKey) return null;
    const answer = await request(buildUrl("/rate-limit", {}), false);
    const limits = (answer.data as { rate_limit?: Record<string, unknown> } | null)?.rate_limit;
    if (!limits) throw unavailable(OPENALEX_UNAVAILABLE_MESSAGE);
    const number = (value: unknown) => (typeof value === "number" && Number.isFinite(value) ? value : 0);
    const result: OpenAlexRateLimit = {
      dailyBudgetUsd: number(limits.daily_budget_usd),
      usedUsd: number(limits.daily_used_usd),
      remainingUsd: number(limits.daily_remaining_usd),
      prepaidUsd: number(limits.prepaid_balance_usd),
      resetsAt: typeof limits.resets_at === "string" ? limits.resets_at : null,
      requestsPerSecond:
        typeof (limits.per_second_limits as { all_requests?: unknown } | undefined)?.all_requests === "number"
          ? ((limits.per_second_limits as { all_requests: number }).all_requests)
          : null,
    };
    const resetSeconds = typeof limits.resets_in_seconds === "number" ? limits.resets_in_seconds : null;
    budgetState = {
      limitUsd: result.dailyBudgetUsd,
      remainingUsd: round6(result.remainingUsd),
      usedUsd: round6(result.usedUsd),
      resetsAt: now() + (resetSeconds === null ? msUntilUtcMidnight() : resetSeconds * 1_000),
      source: "/rate-limit",
    };
    return result;
  }

  function status(): OpenAlexStatus {
    return { keyPresent: Boolean(apiKey), requestsPerSecond, publicMinBudgetUsd, budget: budget(), cacheEntries: cache.size };
  }

  return {
    get,
    searchWorks,
    searchAuthors,
    searchTopics,
    semanticSearch,
    getWorkByDoi,
    getWorksByDoi,
    readRateLimit,
    budget,
    status,
    clearCache: () => cache.clear(),
  };
}

let shared: OpenAlexClient | null = null;

/** Le client du serveur : un seul, pour que le débit, le cache et le budget soient communs. */
export function getOpenAlexClient(): OpenAlexClient {
  shared ??= createOpenAlexClient();
  return shared;
}

/** Pour les tests : repart d'un client neuf (clé relue, cache vide). */
export function resetOpenAlexClient(client: OpenAlexClient | null = null): void {
  shared = client;
}
