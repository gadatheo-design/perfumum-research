/**
 * /admin/services montre OpenAlex (lot L, étape 1, point 4).
 *
 * La page dit si la clé est là, et le budget du jour : utilisé et restant. Avec une clé, ces
 * nombres viennent de GET /rate-limit, qui ne coûte rien ; sans clé, de ce que disaient les
 * en-têtes de la dernière réponse (rien tant qu'aucun appel n'est parti).
 *
 * La procédure est réservée à l'administration, et ne rend jamais la clé.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { getOpenAlexClient, resetOpenAlexClient } from "./_core/openalex";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { recorded, responseOf } from "./test-support/openalex-fixtures";

const CLE_FICTIVE = "cle-fictive-de-test";

function contextFor(role: "user" | "admin" | null): TrpcContext {
  const base = createPublicContext();
  if (!role) return base;
  return {
    ...base,
    user: {
      id: 1,
      openId: `local-${role}`,
      email: `${role}@exemple.test`,
      name: role,
      loginMethod: "local",
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as TrpcContext["user"],
  };
}

type Etat = {
  keyPresent: boolean;
  requestsPerSecond: number;
  publicMinBudgetUsd: number;
  budget: { limitUsd: number | null; usedUsd: number | null; remainingUsd: number; resetsAt: string; source: string } | null;
  error: string | null;
};

const read = (role: "user" | "admin" | null) =>
  (appRouter.createCaller(contextFor(role)) as unknown as { system: { openAlex: () => Promise<Etat> } }).system.openAlex();

const calls: { url: string; authorization: string | null }[] = [];
function serve(answer: (url: URL) => Response | Promise<Response>) {
  vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input));
    calls.push({ url: url.toString(), authorization: new Headers(init?.headers).get("authorization") });
    return answer(url);
  });
}

beforeEach(() => {
  calls.length = 0;
  vi.stubEnv("OPENALEX_API_KEY", "");
  resetOpenAlexClient();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  resetOpenAlexClient();
});

describe("system.openAlex", () => {
  it("est réservée à l'administration", async () => {
    serve(() => {
      throw new Error("aucun appel ne doit partir");
    });
    await expect(read(null)).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(read("user")).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(calls).toHaveLength(0);
  });

  it("sans clé : le dit, et n'appelle pas /rate-limit, qui en demande une", async () => {
    serve(() => {
      throw new Error("aucun appel ne doit partir");
    });
    const etat = await read("admin");
    expect(etat).toMatchObject({ keyPresent: false, requestsPerSecond: 8, budget: null, error: null });
    expect(calls).toHaveLength(0);
  });

  it("sans clé, après un appel : le budget lu dans les en-têtes de la dernière réponse", async () => {
    const recherche = recorded("recherche-linalool");
    serve(() => responseOf(recherche));
    await getOpenAlexClient().searchWorks({ search: "linalool", perPage: 3 }, { access: "reserved" });
    const etat = await read("admin");
    const restant = Number(recherche.entetes["x-ratelimit-remaining-usd"]);
    expect(etat.keyPresent).toBe(false);
    expect(etat.budget).toMatchObject({ source: "en-têtes", remainingUsd: restant });
    expect(Number.isNaN(Date.parse(etat.budget!.resetsAt))).toBe(false);
    expect(calls).toHaveLength(1);
  });

  it("avec une clé : le budget du jour lu par /rate-limit, utilisé et restant", async () => {
    vi.stubEnv("OPENALEX_API_KEY", CLE_FICTIVE);
    resetOpenAlexClient();
    serve(url => {
      expect(url.pathname).toBe("/rate-limit");
      return responseOf(recorded("rate-limit-avec-cle"));
    });
    const etat = await read("admin");
    expect(etat).toMatchObject({
      keyPresent: true,
      requestsPerSecond: 25,
      error: null,
      budget: { source: "/rate-limit", limitUsd: 1, usedUsd: 0.284, remainingUsd: 0.716 },
    });
    expect(calls).toHaveLength(1);
    expect(calls[0].authorization).toBe(`Bearer ${CLE_FICTIVE}`);
    expect(calls[0].url).not.toContain(CLE_FICTIVE);
    // La clé ne sort jamais du serveur, ni en entier ni en partie.
    expect(JSON.stringify(etat)).not.toContain(CLE_FICTIVE);
    expect(JSON.stringify(etat)).not.toContain("abc...xyz");
  });

  it("avec une clé, /rate-limit injoignable : la page reçoit une phrase, pas une erreur", async () => {
    vi.stubEnv("OPENALEX_API_KEY", CLE_FICTIVE);
    resetOpenAlexClient();
    serve(() => {
      throw new TypeError("fetch failed");
    });
    const etat = await read("admin");
    expect(etat.keyPresent).toBe(true);
    expect(etat.budget).toBeNull();
    expect(etat.error).toEqual(expect.any(String));
    expect(etat.error).not.toContain(CLE_FICTIVE);
  });

  it("avec une clé refusée (401) : la page le dit", async () => {
    vi.stubEnv("OPENALEX_API_KEY", CLE_FICTIVE);
    resetOpenAlexClient();
    serve(() => responseOf(recorded("rate-limit-sans-cle")));
    const etat = await read("admin");
    expect(etat.keyPresent).toBe(true);
    expect(etat.error).toMatch(/clé/i);
  });
});

describe("la page /admin/services", () => {
  const page = fs.readFileSync(path.join(__dirname, "../client/src/pages/admin/ServicesStatus.tsx"), "utf8");

  it("lit system.openAlex et montre la clé, le budget utilisé et le budget restant", () => {
    expect(page).toMatch(/trpc\.system\.openAlex\.useQuery/);
    expect(page).toMatch(/data-service="openalex"/);
    expect(page).toMatch(/data-openalex="cle"/);
    expect(page).toMatch(/data-openalex="utilise"/);
    expect(page).toMatch(/data-openalex="restant"/);
    // Une source externe : la page ne relance pas l'appel.
    expect(page).toMatch(/retry: false/);
  });
});

