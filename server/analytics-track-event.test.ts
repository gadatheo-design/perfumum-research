/**
 * `analytics.trackEvent` ne peut pas remplir `analytics_events` (lot D0,
 * correctif du 09.12).
 *
 * C'est une mutation publique : un visiteur sans session l'appelle. Ce
 * qu'elle écrit est donc borné : `metadata` est un objet ou un texte de
 * 2 Ko au plus, `entityType` tient dans sa colonne, `entityId` est un entier.
 * Le reste est refusé (BAD_REQUEST) avant toute écriture. Sans base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("./db", async importOriginal => ({
  ...(await importOriginal<typeof import("./db")>()),
  trackEvent: vi.fn(async () => undefined),
}));

import * as db from "./db";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const caller = appRouter.createCaller(createPublicContext());
type Input = Parameters<typeof caller.analytics.trackEvent>[0];

/** Code du refus, ou « aucun » si l'appel aboutit. */
async function refusal(input: unknown): Promise<string> {
  try {
    await caller.analytics.trackEvent(input as Input);
    return "aucun";
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
}

beforeEach(() => {
  vi.mocked(db.trackEvent).mockClear();
});

describe("analytics.trackEvent : ce que le site envoie passe", () => {
  // Les formes d'appel du client, relevées le 09.12.2026.
  const calls: Input[] = [
    { eventType: "pdf_export", metadata: { action: "molecules_export_csv", count: 1234, hasFilters: true } },
    {
      eventType: "molecule_view",
      entityId: 30001,
      entityType: "molecule",
      metadata: JSON.stringify({ moleculeName: "Linalol", family: "Terpènes", source: "molecules_list_view" }),
    },
    {
      eventType: "recipe_view",
      entityId: 12,
      entityType: "recipe",
      metadata: JSON.stringify({ recipeName: "Accord tabac blond", category: "Tabacs", source: "recipe_detail" }),
    },
    { eventType: "search_query", entityType: "dashboard", metadata: JSON.stringify({ page: "mon-dashboard", source: "navigation" }) },
    { eventType: "favorite_add", entityType: "molecule", entityId: 7 },
    { eventType: "search_query", metadata: { query: "rose de mai" } },
  ];

  it.each(calls.map(call => [call.eventType, call] as const))("%s", async (_type, call) => {
    expect(await caller.analytics.trackEvent(call)).toEqual({ success: true });
    expect(db.trackEvent).toHaveBeenCalledTimes(1);
    expect(vi.mocked(db.trackEvent).mock.calls[0][4]).toEqual(call.metadata);
  });

  it("2 Ko tout juste passent", async () => {
    // {"q":"…"} : 8 octets d'enveloppe, 2 040 de texte.
    const metadata = { q: "a".repeat(2040) };
    expect(Buffer.byteLength(JSON.stringify(metadata), "utf8")).toBe(2048);
    expect(await refusal({ eventType: "search_query", metadata })).toBe("aucun");
    expect(await refusal({ eventType: "search_query", metadata: "a".repeat(2048) })).toBe("aucun");
  });
});

describe("analytics.trackEvent : le reste est refusé avant toute écriture", () => {
  const refused: [string, unknown][] = [
    ["un objet de plus de 2 Ko", { eventType: "search_query", metadata: { q: "a".repeat(2041) } }],
    ["un texte de plus de 2 Ko", { eventType: "search_query", metadata: "a".repeat(2049) }],
    ["2 Ko comptés en octets, pas en caractères", { eventType: "search_query", metadata: "é".repeat(1025) }],
    ["un objet profond de plus de 2 Ko", { eventType: "search_query", metadata: { a: { b: { c: ["x".repeat(3000)] } } } }],
    ["beaucoup de petites clés", { eventType: "search_query", metadata: Object.fromEntries(Array.from({ length: 400 }, (_, i) => [`k${i}`, i])) }],
    ["un mégaoctet", { eventType: "pdf_export", metadata: { blob: "x".repeat(1_000_000) } }],
    ["un tableau", { eventType: "search_query", metadata: ["a", "b"] }],
    ["un nombre", { eventType: "search_query", metadata: 42 }],
    ["un booléen", { eventType: "search_query", metadata: true }],
    ["un type d'entité plus long que sa colonne (50)", { eventType: "molecule_view", entityType: "m".repeat(51) }],
    ["un identifiant qui n'est pas un entier", { eventType: "molecule_view", entityId: 1.5 }],
    ["un identifiant hors de la colonne", { eventType: "molecule_view", entityId: 2 ** 31 }],
    ["un identifiant négatif", { eventType: "molecule_view", entityId: -1 }],
    ["un type d'événement inconnu", { eventType: "autre", metadata: {} }],
  ];

  it.each(refused)("%s", async (_label, input) => {
    expect(await refusal(input)).toBe("BAD_REQUEST");
    expect(db.trackEvent).not.toHaveBeenCalled();
  });
});
