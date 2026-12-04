/**
 * Modèle de langage désactivé (lot A, étapes 3 et 4).
 *
 * Avec LLM_PROVIDER=disabled, chaque procédure qui appelle le modèle de
 * langage répond par une erreur tRPC typée — PRECONDITION_FAILED,
 * « Fonction d'IA désactivée sur cette installation » — et jamais par une
 * erreur 500. Aucune requête ne part, aucune ligne n'est lue en base.
 *
 * Même garde pour l'envoi de fichiers (images de variétés) quand le
 * stockage est désactivé, et un état lisible de chaque service.
 */
import fs from "node:fs";
import path from "node:path";
import { TRPCError } from "@trpc/server";
import { getHTTPStatusCodeFromError } from "@trpc/server/http";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { AI_DISABLED_MESSAGE, AI_UNCONFIGURED_MESSAGE, getLlmAvailability } from "./_core/aiAvailability";
import { getLlmProvider } from "./_core/llm";
import { STORAGE_DISABLED_MESSAGE, getServicesStatus } from "./_core/services";
import { appRouter } from "./routers";
import { AI_PROCEDURES } from "./test-support/ai-procedures";

const ENV_KEYS = [
  "LLM_PROVIDER",
  "OPENAI_API_KEY",
  "STORAGE_PROVIDER",
  "NOTIFICATION_PROVIDER",
  "GEOCODING_PROVIDER",
  "NOMINATIM_URL",
  "S3_BUCKET",
] as const;
const saved: Record<string, string | undefined> = {};

beforeEach(() => {
  for (const key of ENV_KEYS) {
    saved[key] = process.env[key];
    delete process.env[key];
  }
});

afterEach(() => {
  for (const key of ENV_KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
  vi.unstubAllGlobals();
});

function adminContext(): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "local-admin",
      email: "admin@exemple.test",
      name: "Administrateur",
      loginMethod: "local",
      role: "admin",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as NonNullable<TrpcContext["user"]>,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

async function call(procedurePath: string, input: unknown, ctx: TrpcContext = adminContext()): Promise<unknown> {
  const caller = appRouter.createCaller(ctx) as unknown as Record<string, Record<string, (input: unknown) => Promise<unknown>>>;
  const [routerName, procedureName] = procedurePath.split(".");
  return caller[routerName][procedureName](input);
}

async function errorOf(promise: Promise<unknown>): Promise<TRPCError> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(TRPCError);
    return error as TRPCError;
  }
  throw new Error("la procédure n'a pas échoué");
}

function serverFiles(dir: string, out: string[] = []): string[] {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) serverFiles(full, out);
    else if (/\.ts$/.test(entry.name) && !/\.test\.ts$/.test(entry.name)) out.push(full);
  }
  return out;
}

describe("modèle de langage désactivé", () => {
  it.each(AI_PROCEDURES)("$path répond PRECONDITION_FAILED, sans appel réseau", async ({ path: procedurePath, input }) => {
    process.env.LLM_PROVIDER = "disabled";
    const fetchSpy = vi.fn(() => Promise.reject(new Error("aucun appel réseau attendu")));
    vi.stubGlobal("fetch", fetchSpy);

    const error = await errorOf(call(procedurePath, input));

    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(error.message).toBe("Fonction d'IA désactivée sur cette installation");
    expect(error.message).toBe(AI_DISABLED_MESSAGE);
    // 412, pas 500.
    expect(getHTTPStatusCodeFromError(error)).toBe(412);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it("un fournisseur choisi sans clé répond aussi PRECONDITION_FAILED", async () => {
    process.env.LLM_PROVIDER = "openai";
    const error = await errorOf(call("ai.classifyMolecule", { name: "linalol" }));
    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(error.message).toBe(AI_UNCONFIGURED_MESSAGE);
    expect(getLlmAvailability()).toMatchObject({ available: false, reason: "unconfigured" });
  });

  it("la connexion reste exigée avant tout : UNAUTHORIZED sans utilisateur", async () => {
    process.env.LLM_PROVIDER = "disabled";
    const error = await errorOf(call("ai.classifyMolecule", { name: "linalol" }, { ...adminContext(), user: null }));
    expect(["UNAUTHORIZED", "FORBIDDEN"]).toContain(error.code);
  });

  it("chaque appel à invokeLLM est précédé de la garde, et figure dans la liste testée", () => {
    const root = path.resolve(import.meta.dirname);
    let guarded = 0;
    const offenders: string[] = [];
    for (const file of serverFiles(root)) {
      if (file.endsWith(path.join("_core", "llm.ts"))) continue;
      const lines = fs.readFileSync(file, "utf8").split("\n");
      const usesLlm = lines.some(line => /(?<![\w.])invokeLLM\(/.test(line));
      if (!usesLlm) continue;
      const relative = path.relative(root, file);
      // Chaque procédure charge invokeLLM par un import dynamique : la ligne
      // qui précède doit être la garde.
      lines.forEach((line, index) => {
        if (!/const \{ invokeLLM \} = await import\(/.test(line)) return;
        if (/^\s*assertLlmAvailable\(\);\s*$/.test(lines[index - 1] ?? "")) guarded++;
        else offenders.push(`${relative}:${index + 1}`);
      });
      if (!lines.some(line => /assertLlmAvailable\(\)/.test(line))) offenders.push(`${relative} (aucune garde)`);
    }
    expect(offenders).toEqual([]);
    expect(guarded).toBe(AI_PROCEDURES.length);
  });

  it("LLM_PROVIDER absent : « manus » par défaut, comme avant", () => {
    // PERFUMUM_PLATFORM n'est pas défini dans les tests : mode Manus.
    expect(getLlmProvider().name).toBe("manus");
  });
});

describe("envoi de fichiers désactivé", () => {
  const upload = {
    genus: "Rosa",
    species: "damascena",
    imageType: "flower",
    fileData: "AAAA",
    fileName: "rose.jpg",
    mimeType: "image/jpeg",
  };

  it("varietyImages.upload répond PRECONDITION_FAILED quand STORAGE_PROVIDER=disabled", async () => {
    process.env.STORAGE_PROVIDER = "disabled";
    const error = await errorOf(call("varietyImages.upload", upload));
    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(error.message).toBe(STORAGE_DISABLED_MESSAGE);
  });

  it("varietyImages.batchUpload aussi", async () => {
    process.env.STORAGE_PROVIDER = "disabled";
    const error = await errorOf(
      call("varietyImages.batchUpload", {
        genus: "Rosa",
        species: "damascena",
        files: [{ fileData: "AAAA", fileName: "rose.jpg", mimeType: "image/jpeg" }],
      })
    );
    expect(error.code).toBe("PRECONDITION_FAILED");
  });

  it("le droit d'administration passe avant : FORBIDDEN pour un compte ordinaire", async () => {
    process.env.STORAGE_PROVIDER = "disabled";
    const ctx = adminContext();
    const error = await errorOf(call("varietyImages.upload", upload, { ...ctx, user: { ...ctx.user!, role: "user" } }));
    expect(error.code).toBe("FORBIDDEN");
  });
});

describe("état des services", () => {
  const byKey = () => Object.fromEntries(getServicesStatus().services.map(service => [service.key, service]));

  it("liste les six services, dans l'ordre de la page d'administration", () => {
    expect(getServicesStatus().services.map(service => service.key)).toEqual([
      "llm",
      "imageGeneration",
      "notifications",
      "storage",
      "maps",
      "geocoding",
    ]);
  });

  it("reflète la configuration du site autonome", () => {
    process.env.LLM_PROVIDER = "disabled";
    process.env.NOTIFICATION_PROVIDER = "disabled";
    process.env.STORAGE_PROVIDER = "local";
    const services = byKey();
    expect(services.llm).toMatchObject({ state: "disabled", provider: "disabled" });
    expect(services.notifications).toMatchObject({ state: "disabled", provider: "disabled" });
    expect(services.storage).toMatchObject({ state: "active", provider: "local" });
    expect(services.maps).toMatchObject({ state: "active", provider: "leaflet" });
    expect(services.geocoding).toMatchObject({ state: "active", provider: "nominatim" });
    // Aucune génération d'images dans le code : toujours « désactivé ».
    expect(services.imageGeneration).toMatchObject({ state: "disabled", provider: "aucun" });
  });

  it("distingue « désactivé » de « non configuré »", () => {
    process.env.LLM_PROVIDER = "openai";
    process.env.STORAGE_PROVIDER = "s3";
    process.env.GEOCODING_PROVIDER = "disabled";
    const services = byKey();
    expect(services.llm.state).toBe("unconfigured");
    expect(services.storage.state).toBe("unconfigured");
    expect(services.geocoding.state).toBe("disabled");
  });

  it("ne laisse passer aucune valeur secrète", () => {
    process.env.LLM_PROVIDER = "openai";
    process.env.OPENAI_API_KEY = "sk-valeur-fictive-a-ne-pas-montrer";
    const text = JSON.stringify(getServicesStatus());
    expect(text).not.toContain("sk-valeur-fictive");
    expect(text).not.toMatch(/mysql:\/\//);
  });

  it("system.services est lisible sans connexion", async () => {
    const result = (await call("system.services", undefined, { ...adminContext(), user: null })) as {
      platform: string;
      services: unknown[];
    };
    expect(result.services).toHaveLength(6);
    expect(["manus", "standalone"]).toContain(result.platform);
  });
});
