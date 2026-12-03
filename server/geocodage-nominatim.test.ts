/**
 * Géocodage par Nominatim (lot A, étape 2), selon sa politique d'usage :
 * une requête par seconde au plus, un User-Agent qui identifie
 * l'application, pas de géocodage en masse dans une requête web (20 lieux
 * au plus par appel), et plus aucun passage par le relais de Manus.
 *
 * Aucune requête réelle : fetch et l'horloge sont remplacés.
 */
import fs from "node:fs";
import path from "node:path";
import { TRPCError } from "@trpc/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const dbMock = vi.hoisted(() => ({
  origins: [] as Array<Record<string, unknown>>,
  updates: [] as Array<{ id: number; data: Record<string, unknown> }>,
}));

vi.mock("./db", () => ({
  getDb: vi.fn(),
  getAllGeographicOrigins: vi.fn(async () => dbMock.origins),
  getGeographicOriginById: vi.fn(async (id: number) => dbMock.origins.find(origin => origin.id === id) ?? null),
  updateGeographicOrigin: vi.fn(async (id: number, data: Record<string, unknown>) => {
    dbMock.updates.push({ id, data });
    const origin = dbMock.origins.find(item => item.id === id);
    if (origin) Object.assign(origin, data);
  }),
}));

import type { TrpcContext } from "./_core/context";
import { OUTBOUND_USER_AGENT } from "./_core/env";
import {
  GEOCODE_BATCH_LIMIT,
  GEOCODING_DISABLED_MESSAGE,
  GeocodingUnavailableError,
  NOMINATIM_MIN_INTERVAL_MS,
  geocodePlace,
  geocodingClock,
  getNominatimBaseUrl,
  resetGeocodingForTests,
} from "./_core/geocoding";
import { geographicOriginsRouter } from "./routers/geographic-origins";

type FetchCall = { url: URL; headers: Record<string, string>; at: number };

let now = 0;
let calls: FetchCall[] = [];
let respond: (url: URL) => Response | Promise<Response>;
const realClock = { ...geocodingClock };

function json(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });
}

beforeEach(() => {
  now = 1_000_000;
  calls = [];
  respond = () => json([{ lat: "43.6591", lon: "6.9243", display_name: "Grasse, Alpes-Maritimes, France" }]);
  resetGeocodingForTests();
  // Horloge simulée : attendre fait avancer le temps, sans attendre vraiment.
  geocodingClock.now = () => now;
  geocodingClock.sleep = async (ms: number) => {
    now += ms;
  };
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: URL | string, init?: RequestInit) => {
      const url = new URL(String(input));
      calls.push({ url, headers: (init?.headers ?? {}) as Record<string, string>, at: now });
      now += 40; // durée d'une réponse
      return respond(url);
    })
  );
  dbMock.origins = [];
  dbMock.updates = [];
  delete process.env.GEOCODING_PROVIDER;
  delete process.env.NOMINATIM_URL;
});

afterEach(() => {
  vi.unstubAllGlobals();
  Object.assign(geocodingClock, realClock);
});

function context(role: "admin" | "user" = "admin"): TrpcContext {
  return {
    user: {
      id: 1,
      openId: "local-admin",
      email: "admin@exemple.test",
      name: "Administrateur",
      loginMethod: "local",
      role,
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    } as NonNullable<TrpcContext["user"]>,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: {} as TrpcContext["res"],
  };
}

const caller = () => geographicOriginsRouter.createCaller(context());

function seed(count: number, withCoords = 0): void {
  dbMock.origins = Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    name: `Terroir ${index + 1}`,
    region: `Région ${index + 1}`,
    country: "France",
    latitude: index < withCoords ? "1.0" : null,
    longitude: index < withCoords ? "1.0" : null,
  }));
}

describe("requête à Nominatim", () => {
  it("interroge nominatim.openstreetmap.org, avec le User-Agent de l'application", async () => {
    const result = await geocodePlace("Grasse, France");

    expect(result).toEqual({ latitude: 43.6591, longitude: 6.9243, displayName: "Grasse, Alpes-Maritimes, France" });
    expect(calls).toHaveLength(1);
    const { url, headers } = calls[0];
    expect(url.origin).toBe("https://nominatim.openstreetmap.org");
    expect(url.pathname).toBe("/search");
    expect(url.searchParams.get("q")).toBe("Grasse, France");
    expect(url.searchParams.get("format")).toBe("jsonv2");
    expect(url.searchParams.get("limit")).toBe("1");
    // Politique d'usage : un User-Agent propre à l'application, pas celui
    // d'une bibliothèque.
    expect(headers["User-Agent"]).toBe(OUTBOUND_USER_AGENT);
    expect(headers["User-Agent"]).toMatch(/^PERFUMUM-Research\//);
  });

  it("le délai d'attente des appels sortants s'applique", async () => {
    await geocodePlace("Grasse, France");
    const init = (fetch as unknown as { mock: { calls: Array<[unknown, RequestInit]> } }).mock.calls[0][1];
    expect(init.signal).toBeInstanceOf(AbortSignal);
  });

  it("une requête par seconde au plus, même pour des demandes simultanées", async () => {
    await Promise.all(["Grasse", "Kannauj", "Kazanlak", "Ispahan", "Taïf"].map(place => geocodePlace(place)));

    expect(calls).toHaveLength(5);
    for (let i = 1; i < calls.length; i++) {
      expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(1000);
      expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(NOMINATIM_MIN_INTERVAL_MS);
    }
  });

  it("ne redemande pas un lieu déjà cherché", async () => {
    await geocodePlace("Grasse, France");
    await geocodePlace("  grasse,   FRANCE ");
    expect(calls).toHaveLength(1);
  });

  it("lieu inconnu : null, sans erreur", async () => {
    respond = () => json([]);
    expect(await geocodePlace("Lieu qui n'existe pas")).toBeNull();
  });

  it("quota dépassé ou service en panne : GeocodingUnavailableError", async () => {
    respond = () => json({ error: "Too Many Requests" }, 429);
    await expect(geocodePlace("Grasse")).rejects.toBeInstanceOf(GeocodingUnavailableError);
    // Un échec n'est pas gardé en mémoire : on pourra réessayer.
    respond = () => json([{ lat: "1", lon: "2", display_name: "x" }]);
    expect(await geocodePlace("Grasse")).toMatchObject({ latitude: 1, longitude: 2 });
  });

  it("NOMINATIM_URL désigne un autre serveur ; une valeur illisible est ignorée", () => {
    process.env.NOMINATIM_URL = "https://nominatim.exemple.test/";
    expect(getNominatimBaseUrl()).toBe("https://nominatim.exemple.test");
    process.env.NOMINATIM_URL = "pas une adresse";
    expect(getNominatimBaseUrl()).toBe("https://nominatim.openstreetmap.org");
  });
});

describe("geographicOrigins.geocode", () => {
  it("écrit les coordonnées trouvées et cite la source", async () => {
    seed(1);
    const result = await caller().geocode({ id: 1 });

    expect(result).toMatchObject({ success: true, latitude: 43.6591, longitude: 6.9243 });
    expect(result.formattedAddress).toContain("Grasse");
    expect(result.attribution).toContain("OpenStreetMap");
    expect(calls[0].url.searchParams.get("q")).toBe("Région 1, France");
    expect(dbMock.updates).toEqual([{ id: 1, data: { latitude: "43.6591", longitude: "6.9243" } }]);
  });

  it("l'adresse saisie remplace celle de la fiche", async () => {
    seed(1);
    await caller().geocode({ id: 1, address: "Grasse, France" });
    expect(calls[0].url.searchParams.get("q")).toBe("Grasse, France");
  });

  it("erreurs typées, jamais une erreur 500", async () => {
    seed(1);
    await expect(caller().geocode({ id: 99 })).rejects.toMatchObject({ code: "NOT_FOUND" });

    respond = () => json([]);
    await expect(caller().geocode({ id: 1 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect(dbMock.updates).toEqual([]);

    resetGeocodingForTests();
    respond = () => json({}, 503);
    await expect(caller().geocode({ id: 1 })).rejects.toMatchObject({ code: "SERVICE_UNAVAILABLE" });
  });

  it("désactivé : PRECONDITION_FAILED, aucune requête", async () => {
    process.env.GEOCODING_PROVIDER = "disabled";
    seed(1);
    const error = await caller().geocode({ id: 1 }).catch(e => e);
    expect(error).toBeInstanceOf(TRPCError);
    expect(error.code).toBe("PRECONDITION_FAILED");
    expect(error.message).toBe(GEOCODING_DISABLED_MESSAGE);
    await expect(caller().geocodeBatch()).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    expect(calls).toHaveLength(0);
  });
});

describe("geographicOrigins.geocodeBatch", () => {
  it("traite 20 lieux au plus par appel et dit ce qui reste", async () => {
    expect(GEOCODE_BATCH_LIMIT).toBe(20);
    seed(50, 5); // 45 sans coordonnées

    const first = await caller().geocodeBatch();

    expect(calls).toHaveLength(20);
    expect(first).toMatchObject({ total: 45, processed: 20, success: 20, failed: 0, remaining: 25, batchLimit: 20 });
    expect(first.results.map(r => r.id)).toEqual(Array.from({ length: 20 }, (_, i) => i + 6));
    expect(first.nextAfterId).toBe(25);
    expect(dbMock.updates).toHaveLength(20);
    // Une requête par seconde dans le lot aussi.
    for (let i = 1; i < calls.length; i++) expect(calls[i].at - calls[i - 1].at).toBeGreaterThanOrEqual(1000);
  });

  it("le curseur enchaîne les lots jusqu'au dernier", async () => {
    seed(50, 5);
    const first = await caller().geocodeBatch();
    const second = await caller().geocodeBatch({ afterId: first.nextAfterId! });
    const third = await caller().geocodeBatch({ afterId: second.nextAfterId! });

    expect(second).toMatchObject({ processed: 20, remaining: 5, nextAfterId: 45 });
    expect(third).toMatchObject({ processed: 5, remaining: 0, nextAfterId: null });
    expect(calls).toHaveLength(45);
    expect(dbMock.origins.every(origin => origin.latitude && origin.longitude)).toBe(true);
  });

  it("le curseur dépasse les lieux introuvables au lieu de les retenter", async () => {
    seed(30);
    respond = () => json([]); // rien n'est trouvé
    const first = await caller().geocodeBatch();
    expect(first).toMatchObject({ processed: 20, success: 0, failed: 20, remaining: 10, nextAfterId: 20 });

    const second = await caller().geocodeBatch({ afterId: first.nextAfterId! });
    expect(second.results.map(r => r.id)).toEqual([21, 22, 23, 24, 25, 26, 27, 28, 29, 30]);
    expect(second).toMatchObject({ remaining: 0, nextAfterId: null });
    expect(dbMock.updates).toEqual([]);
  });

  it("service en panne : le lot s'arrête et le dit, sans insister", async () => {
    seed(30);
    let served = 0;
    respond = () => (++served > 3 ? json({}, 429) : json([{ lat: "1", lon: "2", display_name: "x" }]));

    const result = await caller().geocodeBatch();

    expect(calls).toHaveLength(4);
    expect(result).toMatchObject({ processed: 3, success: 3, remaining: 27, nextAfterId: 3 });
    expect(result.interrupted).toMatch(/quota|refuse/);
  });

  it("rien à faire : aucune requête", async () => {
    seed(3, 3);
    const result = await caller().geocodeBatch();
    expect(result).toMatchObject({ total: 0, processed: 0, remaining: 0, nextAfterId: null });
    expect(calls).toHaveLength(0);
  });
});

describe("plus de relais Manus dans le géocodage", () => {
  it("le routeur ne cite plus ni Forge ni l'API Google", () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, "routers", "geographic-origins.ts"), "utf8");
    expect(source).not.toMatch(/FORGE|forge|butterfly-effect|maps\/proxy|maps\/api\/geocode/);
    expect(source).not.toMatch(/(?<![\w.])fetch\(/);
  });
});
