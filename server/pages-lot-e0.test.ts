/**
 * Lot E0 — ce que renvoient les procédures dont dépendaient les pages qui
 * plantaient. Le garde-fou (standalone-garde-fou.test.ts) ouvre les pages
 * dans Chromium ; ce test-ci regarde la réponse du serveur sur la base de
 * test (deploy/test-db/load.mjs : 3 lignes par table).
 */
import { beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";

const caller = appRouter.createCaller({
  req: { headers: {} } as TrpcContext["req"],
  res: {} as TrpcContext["res"],
  user: null,
});

describe("lot E0 : procédures des pages réparées", () => {
  beforeAll(() => {
    const name = new URL(process.env.DATABASE_URL ?? "mysql://x/absente").pathname.slice(1);
    if (!/_test$/.test(name)) throw new Error("Ce test demande la base de test (nom en « _test »).");
  });

  // /protocoles : la page cherche le niveau « expert » dans byDifficulty.
  it("protocols.getStats : total, et deux listes de décomptes", async () => {
    const stats = await caller.protocols.getStats();
    expect(Number(stats.total)).toBe(3);

    expect(Array.isArray(stats.byDifficulty)).toBe(true);
    expect(Array.isArray(stats.byCategory)).toBe(true);
    const sum = (rows: Array<{ count: unknown }>) => rows.reduce((total, row) => total + Number(row.count), 0);
    expect(sum(stats.byDifficulty)).toBe(3);
    expect(sum(stats.byCategory)).toBe(3);
    expect(stats.byDifficulty[0]).toHaveProperty("difficulty_level");
    expect(stats.byCategory[0]).toHaveProperty("category");
  });
});
