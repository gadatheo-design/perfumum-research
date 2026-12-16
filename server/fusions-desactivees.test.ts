/**
 * Lot N1, étape 2 : les anciens outils de fusion et de suppression de
 * doublons sont désactivés.
 *
 * Ils redirigeaient les liens dans une liste fixe de tables, ou supprimaient
 * une molécule et ses lignes au lieu de les rediriger : ce sont eux, selon
 * toute vraisemblance, qui ont laissé les liens orphelins que le lot N1
 * retire. Les fusions passent désormais par deploy/nettoyage (lot N2).
 *
 * Chaque procédure désactivée :
 *   - est réservée (adminProcedure : 401 sans session, 403 sans rôle) ;
 *   - refuse aussi un administrateur, avec la phrase de FUSIONS_DESACTIVEES ;
 *   - ne touche pas la base (getDb n'est jamais appelé).
 * Les procédures d'analyse en lecture seule restent, réservées. Sans base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";

vi.mock("./db", async importOriginal => ({
  ...(await importOriginal<typeof import("./db")>()),
  getDb: vi.fn(async () => {
    throw new Error("la base ne devait pas être touchée");
  }),
}));
vi.mock("./data-cleanup", async importOriginal => ({
  ...(await importOriginal<typeof import("./data-cleanup")>()),
  mergeDuplicates: vi.fn(async () => {
    throw new Error("mergeDuplicates ne devait pas être appelé");
  }),
}));

import * as db from "./db";
import * as nettoyage from "./data-cleanup";
import { appRouter } from "./routers";
import { allProcedures, createPublicContext } from "./test-support/appel-procedures";
import type { TrpcContext } from "./_core/context";
import { FUSIONS_DESACTIVEES } from "@shared/fusionsDesactivees";

function contexte(role: "user" | "admin" | null): TrpcContext {
  const c = createPublicContext();
  if (!role) return c;
  return {
    ...c,
    user: {
      id: 999_002,
      openId: `test-n1-${role}`,
      name: `Compte ${role}`,
      email: `${role}@exemple.test`,
      loginMethod: "test",
      role,
      createdAt: new Date("2026-01-01T12:00:00Z"),
      updatedAt: new Date("2026-01-01T12:00:00Z"),
      lastSignedIn: new Date("2026-01-01T12:00:00Z"),
    },
  };
}

/** Les procédures désactivées, avec une entrée valide pour chacune. */
const DESACTIVEES: Record<string, unknown> = {
  "dataCleanup.deleteDuplicate": { id: 1 },
  "dataCleanup.executeMergeDuplicates": undefined,
  "duplicates.mergeMolecules": { keepId: 1, mergeId: 2 },
  "duplicates.mergePlants": { keepId: 1, mergeId: 2 },
  "moleculeManager.mergeDuplicates": { keepId: 1, removeIds: [2], dryRun: false },
  "moleculeManager.mergeAllDuplicates": { dryRun: false },
  // Compléments du lot N2 (16.12) : elles suppriment une molécule après ses
  // lignes dans 27 tables, au lieu de les rediriger.
  "dataCleanup.deleteMisclassified": { id: 1 },
  "dataCleanup.reclassifyToRawMaterial": { moleculeId: 1, category: "autre", dryRun: false },
  "dataCleanup.reclassifyAllBatch": undefined,
};

/** Procédures d'analyse des anciens outils : elles restent, réservées. */
const ANALYSES = [
  "dataCleanup.analyzeDuplicates",
  "dataCleanup.getDuplicatesToMerge",
  "dataCleanup.previewMergeDuplicates",
  "duplicates.analyzeMolecules",
  "duplicates.analyzePlants",
  "duplicates.getMoleculeDuplicateDetails",
  "duplicates.getPlantDuplicateDetails",
];

async function appeler(nom: string, input: unknown, role: "user" | "admin" | null) {
  const caller = appRouter.createCaller(contexte(role));
  const fn = nom.split(".").reduce<unknown>((n, k) => (n as Record<string, unknown>)[k], caller) as (i?: unknown) => Promise<unknown>;
  try {
    await fn(input);
    return { code: "aucune", message: "" };
  } catch (e) {
    return e instanceof TRPCError ? { code: e.code, message: e.message } : { code: "hors tRPC", message: String(e) };
  }
}

beforeEach(() => {
  vi.mocked(db.getDb).mockClear();
  vi.mocked(nettoyage.mergeDuplicates).mockClear();
});

describe("anciens outils de fusion : désactivés", () => {
  const procedures = new Map(allProcedures().map(p => [p.name, p]));

  for (const [nom, input] of Object.entries(DESACTIVEES)) {
    it(`${nom} est réservée et refuse, même un administrateur, sans toucher la base`, async () => {
      expect(procedures.get(nom)?.access).toBe("admin");
      expect((await appeler(nom, input, null)).code).toBe("UNAUTHORIZED");
      expect((await appeler(nom, input, "user")).code).toBe("FORBIDDEN");
      const admin = await appeler(nom, input, "admin");
      expect(admin.code).toBe("PRECONDITION_FAILED");
      expect(admin.message).toBe(FUSIONS_DESACTIVEES);
      expect(db.getDb).not.toHaveBeenCalled();
      expect(nettoyage.mergeDuplicates).not.toHaveBeenCalled();
    });
  }

  it("les procédures d'analyse restent, réservées à l'administration", () => {
    for (const nom of ANALYSES) expect(procedures.get(nom)?.access, nom).toBe("admin");
  });

  it("dataCleanup.updateMolecule est réservée à l'administration (compléments N2)", async () => {
    const nom = "dataCleanup.updateMolecule";
    const input = { id: 1, formula: "C10H16" };
    expect(procedures.get(nom)?.access).toBe("admin");
    expect((await appeler(nom, input, null)).code).toBe("UNAUTHORIZED");
    expect((await appeler(nom, input, "user")).code).toBe("FORBIDDEN");
    expect(db.getDb).not.toHaveBeenCalled();
  });

  it("la phrase est celle du brief", () => {
    expect(FUSIONS_DESACTIVEES).toBe("désactivé : les fusions passent par deploy/nettoyage (lot N2)");
  });
});
