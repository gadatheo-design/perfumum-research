/**
 * Stockage : valeur par défaut selon le mode (suite du 03.12 du lot A).
 *
 * Même règle que pour le modèle de langage : en mode autonome
 * (PERFUMUM_PLATFORM=standalone), STORAGE_PROVIDER absent vaut « disabled »,
 * puisqu'il n'y a pas de stockage Manus à joindre. Le mode Manus garde son
 * défaut, « manus ». Une valeur écrite est toujours respectée.
 *
 * Le mode est lu une fois, au chargement de server/_core/platform.ts : chaque
 * cas recharge donc les modules avec son propre environnement.
 */
import { afterEach, describe, expect, it, vi } from "vitest";

const VARIABLES = ["PERFUMUM_PLATFORM", "STORAGE_PROVIDER", "LLM_PROVIDER"] as const;
const saved = Object.fromEntries(VARIABLES.map(name => [name, process.env[name]]));

function setEnv(values: Partial<Record<(typeof VARIABLES)[number], string>>) {
  for (const name of VARIABLES) {
    if (values[name] === undefined) delete process.env[name];
    else process.env[name] = values[name];
  }
}

async function load(values: Partial<Record<(typeof VARIABLES)[number], string>>) {
  setEnv(values);
  vi.resetModules();
  const storage = await import("./storage");
  const services = await import("./_core/services");
  return { storage, services };
}

afterEach(() => {
  for (const name of VARIABLES) {
    if (saved[name] === undefined) delete process.env[name];
    else process.env[name] = saved[name];
  }
  vi.resetModules();
});

function storageLine(services: typeof import("./_core/services")) {
  return services.getServicesStatus().services.find(service => service.key === "storage")!;
}

describe("STORAGE_PROVIDER absent", () => {
  it("mode autonome : « disabled »", async () => {
    const { storage } = await load({ PERFUMUM_PLATFORM: "standalone" });
    expect(storage.getStorageProvider()).toBe("disabled");
  });

  it("mode autonome, variable vide : « disabled » aussi", async () => {
    const { storage } = await load({ PERFUMUM_PLATFORM: "standalone", STORAGE_PROVIDER: "  " });
    expect(storage.getStorageProvider()).toBe("disabled");
  });

  it("mode Manus : « manus », comme avant", async () => {
    const { storage } = await load({});
    expect(storage.getStorageProvider()).toBe("manus");
    const explicit = await load({ PERFUMUM_PLATFORM: "manus" });
    expect(explicit.storage.getStorageProvider()).toBe("manus");
  });
});

describe("STORAGE_PROVIDER écrit : toujours respecté", () => {
  it.each(["local", "s3", "disabled", "manus"] as const)("mode autonome, « %s »", async provider => {
    const { storage } = await load({ PERFUMUM_PLATFORM: "standalone", STORAGE_PROVIDER: provider });
    expect(storage.getStorageProvider()).toBe(provider);
  });

  it("valeur inconnue : « manus » dans les deux modes, comme pour le modèle de langage", async () => {
    const standalone = await load({ PERFUMUM_PLATFORM: "standalone", STORAGE_PROVIDER: "ailleurs" });
    expect(standalone.storage.getStorageProvider()).toBe("manus");
    // /admin/services le signale : « non configuré ».
    expect(storageLine(standalone.services).state).toBe("unconfigured");
    const manus = await load({ STORAGE_PROVIDER: "ailleurs" });
    expect(manus.storage.getStorageProvider()).toBe("manus");
  });
});

describe("mode autonome sans STORAGE_PROVIDER : ce que voit le site", () => {
  it("/admin/services affiche le stockage désactivé, pas « non configuré »", async () => {
    const { services } = await load({ PERFUMUM_PLATFORM: "standalone" });
    const line = storageLine(services);
    expect(line.provider).toBe("disabled");
    expect(line.state).toBe("disabled");
    expect(line.variable).toBe("STORAGE_PROVIDER");
  });

  it("l'envoi d'un fichier répond PRECONDITION_FAILED, sans appel réseau", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const { storage, services } = await load({ PERFUMUM_PLATFORM: "standalone" });
    expect(() => services.assertStorageAvailable()).toThrowError(expect.objectContaining({ code: "PRECONDITION_FAILED" }));
    await expect(storage.storagePut("essai/fichier.txt", "contenu", "text/plain")).rejects.toThrow(/désactivé/);
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("le modèle de langage suit la même règle", async () => {
    const { services } = await load({ PERFUMUM_PLATFORM: "standalone" });
    const llm = services.getServicesStatus().services.find(service => service.key === "llm")!;
    expect(llm.state).toBe("disabled");
  });

  it("STORAGE_PROVIDER=local : le stockage est actif", async () => {
    const { services } = await load({ PERFUMUM_PLATFORM: "standalone", STORAGE_PROVIDER: "local" });
    expect(storageLine(services).state).toBe("active");
  });
});
