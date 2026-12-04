/**
 * Limiteur de débit, vérifié par classe de procédure (lot B, étape 6).
 */
import type { NextFunction, Request, Response } from "express";
import { describe, expect, it } from "vitest";
import { classifyTrpcPath, createLimiter, RATE_LIMITS } from "./_core/rateLimiter";
import type { ProcedureMeta } from "./_core/trpc";
import { appRouter } from "./routers";

const procedures = (appRouter as unknown as {
  _def: { procedures: Record<string, { _def: { type: string; meta?: ProcedureMeta } }> };
})._def.procedures;
const names = Object.keys(procedures);

function call(limiter: ReturnType<typeof createLimiter>, ip = "203.0.113.7") {
  const sent: { status?: number; body?: unknown; headers: Record<string, string> } = { headers: {} };
  let passed = false;
  const res = {
    setHeader: (k: string, v: string) => { sent.headers[k] = v; },
    status(code: number) { sent.status = code; return this; },
    json(body: unknown) { sent.body = body; return this; },
  } as unknown as Response;
  limiter({ ip, requestId: "req-test", socket: {} } as unknown as Request, res, (() => { passed = true; }) as NextFunction);
  return { passed, ...sent };
}

describe("classes de débit", () => {
  it("chaque procédure a une classe, et les deux classes sont peuplées", () => {
    const count = { lourde: 0, generale: 0 };
    for (const name of names) count[classifyTrpcPath(`/${name}`)]++;
    expect(count.lourde + count.generale).toBe(names.length);
    expect(count.lourde).toBeGreaterThan(100);
    expect(count.generale).toBeGreaterThan(800);
  });

  it("les opérations coûteuses sont classées lourdes", () => {
    for (const name of [
      "export.molecules",
      "importExport.exportMoleculesJSON",
      "importExport.importData",
      "moleculesQid.batchValidateQids",
      "lotusEnrichment.batchImportByGenus",
      "phyloBatch.getCoverageReport",
      "wikidataSync.syncVariety",
    ]) {
      if (name in procedures) expect(classifyTrpcPath(`/${name}`), name).toBe("lourde");
    }
    // Tout ce dont le nom annonce un import, un enrichissement, une
    // synchronisation, un lot ou un export est lourd, mutation ou lecture.
    const heavyByName = names.filter(n => /enrich|import|sync|batch|bulk|migrate|reclassify|export/i.test(n));
    expect(heavyByName.every(n => classifyTrpcPath(`/${n}`) === "lourde")).toBe(true);
  });

  it("les lectures et écritures courantes sont générales", () => {
    for (const name of ["molecules.listPage", "plants.list", "auth.me", "plantMoleculeLinks.listPage", "favorites.toggle"]) {
      if (name in procedures) expect(classifyTrpcPath(`/${name}`), name).toBe("generale");
    }
  });

  it("un appel groupé prend la classe la plus stricte", () => {
    expect(classifyTrpcPath("/molecules.listPage,plants.list")).toBe("generale");
    expect(classifyTrpcPath("/molecules.listPage,importExport.importData")).toBe("lourde");
  });

  it("les procédures lourdes ouvertes sans connexion sont connues", () => {
    // Mutations publiques au nom « lourd » : elles n'ont que ce limiteur pour
    // garde-fou. La liste est figée ici pour qu'un ajout soit vu en revue.
    const publicHeavyMutations = names.filter(
      n => procedures[n]._def.type === "mutation" && !procedures[n]._def.meta?.access && classifyTrpcPath(`/${n}`) === "lourde"
    );
    expect(publicHeavyMutations.sort()).toMatchSnapshot();
  });
});

describe("limiteur", () => {
  it.each(["generale", "lourde"] as const)("classe %s : passe jusqu'au plafond, puis 429 au format unique", rateClass => {
    const { max, windowMs } = RATE_LIMITS[rateClass];
    const limiter = createLimiter({ max, windowMs, message: "Trop de requêtes." });
    for (let i = 0; i < max; i++) expect(call(limiter).passed).toBe(true);
    const blocked = call(limiter);
    expect(blocked.passed).toBe(false);
    expect(blocked.status).toBe(429);
    expect(Number(blocked.headers["Retry-After"])).toBeGreaterThan(0);
    expect(blocked.body).toEqual({
      error: { json: { message: "Trop de requêtes.", code: -32029, data: { code: "TOO_MANY_REQUESTS", httpStatus: 429, requestId: "req-test" } } },
    });
    // Une autre adresse n'est pas touchée.
    expect(call(limiter, "203.0.113.8").passed).toBe(true);
  });

  it("les plafonds sont ceux annoncés", () => {
    expect(RATE_LIMITS).toEqual({
      generale: { windowMs: 900_000, max: 300 },
      lourde: { windowMs: 900_000, max: 20 },
    });
  });
});
