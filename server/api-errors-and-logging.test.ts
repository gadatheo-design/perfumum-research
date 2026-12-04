/**
 * Lot B, étape 6 : format d'erreur unique, et identifiant de requête dans
 * chaque ligne du journal.
 */
import { afterEach, describe, expect, it, vi } from "vitest";
import { TRPCError } from "@trpc/server";
import { apiErrorBody, INTERNAL_ERROR_MESSAGE, isDatabaseError, publicErrorMessage } from "./_core/apiError";
import { bridgeConsoleToLogger, logger, shouldBridgeConsole } from "./_core/logger";
import { currentRequestId, runWithRequestContext } from "./_core/requestContext";

describe("format d'erreur", () => {
  it("porte message, code et identifiant de requête", () => {
    expect(apiErrorBody({ requestId: "abc" }, "NOT_FOUND", "Fichier introuvable.")).toEqual({
      error: "Fichier introuvable.",
      code: "NOT_FOUND",
      requestId: "abc",
    });
  });

  it("ne montre jamais le texte d'une requête SQL refusée", () => {
    const driver = Object.assign(new Error("Unknown column 'pm.id' in 'field list'"), {
      code: "ER_BAD_FIELD_ERROR",
      sqlMessage: "Unknown column 'pm.id' in 'field list'",
    });
    const drizzle = new Error("Failed query: SELECT pm.id FROM plant_molecules pm\nparams: ", { cause: driver });
    expect(isDatabaseError(driver)).toBe(true);
    expect(isDatabaseError(drizzle)).toBe(true);
    const trpc = new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: drizzle.message, cause: drizzle });
    expect(publicErrorMessage(trpc.code, trpc.message, trpc.cause)).toBe(INTERNAL_ERROR_MESSAGE);
  });

  it("garde les messages destinés à la personne", () => {
    expect(publicErrorMessage("INTERNAL_SERVER_ERROR", "Molécule introuvable", new Error("Molécule introuvable"))).toBe(
      "Molécule introuvable"
    );
    expect(publicErrorMessage("NOT_FOUND", "Modèle non trouvé : x", undefined)).toBe("Modèle non trouvé : x");
    expect(isDatabaseError(new Error("QID introuvable"))).toBe(false);
  });
});

describe("journal", () => {
  const lines: string[] = [];
  const capture = () =>
    vi.spyOn(process.stdout, "write").mockImplementation((chunk: unknown) => {
      lines.push(String(chunk));
      return true;
    });

  afterEach(() => {
    vi.restoreAllMocks();
    lines.length = 0;
  });

  it("ajoute l'identifiant de la requête en cours à chaque ligne, même après un await", async () => {
    capture();
    await runWithRequestContext({ requestId: "req-42" }, async () => {
      await new Promise(resolve => setTimeout(resolve, 5));
      expect(currentRequestId()).toBe("req-42");
      logger.warn("ligne pendant la requête", { table: "molecules" });
    });
    logger.warn("ligne hors requête");
    expect(lines[0]).toContain("req-42");
    expect(lines[0]).toContain("ligne pendant la requête");
    expect(lines[1]).not.toContain("requestId");
  });

  it("deux requêtes simultanées gardent chacune leur identifiant", async () => {
    capture();
    await Promise.all(
      ["a", "b"].map(id =>
        runWithRequestContext({ requestId: `req-${id}` }, async () => {
          await new Promise(resolve => setTimeout(resolve, id === "a" ? 10 : 1));
          logger.warn(`fin de ${id}`);
        })
      )
    );
    expect(lines.find(l => l.includes("fin de a"))).toContain("req-a");
    expect(lines.find(l => l.includes("fin de b"))).toContain("req-b");
  });

  it("un console.error d'un routeur devient une ligne du journal, avec l'identifiant", () => {
    capture();
    const fakeConsole = { log() {}, info() {}, warn() {}, error() {}, debug() {} } as unknown as Console;
    bridgeConsoleToLogger(fakeConsole);
    runWithRequestContext({ requestId: "req-7" }, () => {
      fakeConsole.error("Error fetching MS spectra:", new Error("table absente"));
    });
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain("req-7");
    expect(lines[0]).toContain("Error fetching MS spectra:");
    expect(lines[0]).toContain("table absente");
    expect(lines[0].toLowerCase()).toContain("error");
  });

  it("le pont de console suit LOG_CONSOLE", () => {
    expect(shouldBridgeConsole("json")).toBe(true);
    expect(shouldBridgeConsole("brut")).toBe(false);
  });
});
