/**
 * La vue publique d'une procédure mixte (lot D0) : sans base.
 */
import { describe, expect, it } from "vitest";
import { PLANT_SAMPLE_STOCK_FIELDS, isAdminAccount, publicView, withoutFields } from "./_core/publicView";
import { sensitiveFieldsIn } from "./test-support/champs-sensibles";

const sample = {
  id: 7,
  plantPart: "feuille",
  harvestYear: 2024,
  batchNumber: "L-12",
  current_quantity: "40.5",
  storageLocation: "armoire B",
  purchasePrice: "12.00",
  receivedAt: new Date("2026-01-02T12:00:00Z"),
};

describe("publicView", () => {
  it("retire les champs réservés pour un visiteur et pour un compte ordinaire", () => {
    for (const user of [null, undefined, { role: "user" }]) {
      const view = publicView(user, { plant: { id: 1 }, samples: [sample] }, PLANT_SAMPLE_STOCK_FIELDS);
      expect(view.samples[0]).toEqual({
        id: 7,
        plantPart: "feuille",
        harvestYear: 2024,
        receivedAt: sample.receivedAt,
      });
      expect(sensitiveFieldsIn(view)).toEqual([]);
    }
  });

  it("rend la réponse entière à un administrateur", () => {
    const value = [sample];
    expect(publicView({ role: "admin" }, value, PLANT_SAMPLE_STOCK_FIELDS)).toBe(value);
    expect(isAdminAccount({ role: "admin" })).toBe(true);
    expect(isAdminAccount({ role: "user" })).toBe(false);
    expect(isAdminAccount(null)).toBe(false);
  });

  it("compare les noms sans casse ni « _ », à toute profondeur, sans toucher l'original", () => {
    const value = { a: [{ b: { Batch_Number: "x", kept: 1 } }], date: sample.receivedAt, none: null };
    expect(withoutFields(value, ["batchNumber"])).toEqual({ a: [{ b: { kept: 1 } }], date: sample.receivedAt, none: null });
    expect(value.a[0].b.Batch_Number).toBe("x");
  });
});
