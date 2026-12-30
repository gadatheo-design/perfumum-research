/**
 * Lot D2a, point 4 : les douze pages que Ted a retirées le 30.12, une par une. Chaque adresse, l'ancienne
 * comme celle d'avant le lot E, mène en un seul saut à une page qui reste ; aucune procédure qui ne
 * servait qu'à elles n'est encore appelable.
 */
import { describe, expect, it } from "vitest";
import path from "node:path";
import { firstRouteFor, routesDuSite } from "./test-support/client-routes";

const root = path.resolve(import.meta.dirname, "..");
const CIBLES: Record<string, string> = {
  "/admin/sourcing/colombie": "/admin/sourcing",
  "/admin/sourcing/france": "/admin/sourcing",
  "/admin/sourcing/inde": "/admin/sourcing",
  "/admin/sourcing/madagascar": "/admin/sourcing",
  "/admin/sourcing/amerique-du-nord": "/admin/sourcing",
  "/admin/sourcing/reseau": "/admin/sourcing",
  "/sourcing": "/admin/sourcing",
  "/sourcing/colombie": "/admin/sourcing",
  "/sourcing/france": "/admin/sourcing",
  "/sourcing/inde": "/admin/sourcing",
  "/sourcing/madagascar": "/admin/sourcing",
  "/sourcing/north-america": "/admin/sourcing",
  "/admin/ai-classification": "/admin",
  "/admin/ai-classification-batch": "/admin",
  "/admin/ai-batch-enrich": "/admin",
  "/admin/ai-batch-enrich-molecules": "/admin",
  "/admin/classification-review": "/admin",
  "/admin/gestion": "/admin/services",
  "/gestion": "/admin/services",
};
const PROCEDURES = [
  "ai.getUnclassifiedMoleculesWithPlants", "ai.classifyMoleculesBatchEnhanced", "ai.classifyAllUnclassified", "ai.getUnclassifiedStats",
  "aiEnrichMolecule.preview", "aiEnrichMolecule.enrich",
  "classificationReviews.getStats", "classificationReviews.getPending", "classificationReviews.getById", "classificationReviews.approve",
  "classificationReviews.reject", "classificationReviews.modifyAndApply", "classificationReviews.skip", "classificationReviews.create",
  "plants.getBatchEnrichStats", "plants.getForBatchEnrich", "rawMaterials.getBatchEnrichStats", "rawMaterials.getForBatchEnrich",
  "molecules.getForBatchEnrich", "extendedSuppliers.getByCountry",
];

describe("lot D2a : les pages retirées", () => {
  const routes = routesDuSite(root);
  it.each(Object.entries(CIBLES))("%s mène à %s en un saut", (de, vers) => {
    expect(firstRouteFor(de, routes)).toMatchObject({ redirectTo: vers });
    expect(firstRouteFor(vers, routes)).toMatchObject({ redirectTo: undefined });
  });

  it("ce qui reste du sourcing est toujours servi", () => {
    for (const adresse of ["/admin/sourcing", "/admin/sourcing/tabac", "/admin/sourcing/cannabis", "/admin/fournisseurs"])
      expect(firstRouteFor(adresse, routes)?.redirectTo, adresse).toBeUndefined();
  });

  it("aucune de leurs procédures n'est appelable", { timeout: 60_000 }, async () => {
    const { appRouter } = await import("./routers");
    const noms = Object.keys((appRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures);
    expect(noms.length).toBeGreaterThan(500);
    expect(PROCEDURES.filter(p => noms.includes(p))).toEqual([]);
    expect(noms).toContain("molecules.getBatchEnrichStats"); // lue par /admin/completude
  });
});
