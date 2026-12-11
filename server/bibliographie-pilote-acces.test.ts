/**
 * Le pilote de la littérature reliée (lot L, étape 2) est réservé à l'administration.
 *
 * Ses quatre procédures sont des adminProcedure : sans session, 401 ; avec un compte ordinaire,
 * 403. Elles sont refusées avant d'avoir rien lu, ni la base ni le réseau.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { allProcedures, createPublicContext } from "./test-support/appel-procedures";

function contexte(role: "user" | null): TrpcContext {
  const base = createPublicContext();
  if (!role) return base;
  return {
    ...base,
    user: {
      id: 1,
      openId: "local-user",
      email: "user@exemple.test",
      name: "user",
      loginMethod: "local",
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as TrpcContext["user"],
  };
}

type Pilote = {
  chercher: (input: unknown) => Promise<unknown>;
  lancer: (input: unknown) => Promise<unknown>;
  progression: (input: unknown) => Promise<unknown>;
  controlerLesDoi: (input?: unknown) => Promise<unknown>;
};
const pilote = (role: "user" | null) => (appRouter.createCaller(contexte(role)) as unknown as { bibliographyPilot: Pilote }).bibliographyPilot;

const APPELS: Array<[keyof Pilote, unknown]> = [
  ["chercher", { type: "plante", saisie: "Boswellia" }],
  ["lancer", { type: "plante", id: 150008 }],
  ["progression", { passageId: "passage-0001" }],
  ["controlerLesDoi", {}],
];

afterEach(() => vi.unstubAllGlobals());

describe("bibliographyPilot.*", () => {
  it("compte quatre procédures, toutes réservées à l'administration", () => {
    const procedures = allProcedures().filter(p => p.name.startsWith("bibliographyPilot."));
    expect(procedures.map(p => p.name)).toEqual([
      "bibliographyPilot.chercher",
      "bibliographyPilot.controlerLesDoi",
      "bibliographyPilot.lancer",
      "bibliographyPilot.progression",
    ]);
    for (const p of procedures) expect(p.access, p.name).toBe("admin");
  });

  it("refuse un visiteur sans session (401) et un compte ordinaire (403), sans rien appeler", async () => {
    const reseau = vi.fn(async () => {
      throw new Error("aucune demande ne doit partir");
    });
    vi.stubGlobal("fetch", reseau);
    for (const [nom, entree] of APPELS) {
      await expect(pilote(null)[nom](entree), `${nom} sans session`).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(pilote("user")[nom](entree), `${nom} avec un compte ordinaire`).rejects.toMatchObject({ code: "FORBIDDEN" });
    }
    expect(reseau).not.toHaveBeenCalled();
  });
});
