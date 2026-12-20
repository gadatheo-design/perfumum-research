/**
 * Lot N4 (20.12) : une proportion vide est une dose non documentée.
 * Jamais 0 %, jamais une part calculée présentée comme une dose ; un calcul
 * pondéré le dit (shared/dosesRecette.ts).
 */
import { describe, expect, it } from "vitest";
import {
  afficherDose,
  DOSE_NON_DOCUMENTEE,
  dosesIncompletes,
  lireDose,
  MESSAGE_PONDERATION_EGALE,
  ponderer,
  verifierFormule,
} from "../shared/dosesRecette";

describe("lecture et affichage d'une dose", () => {
  it("DECIMAL en texte → nombre ; vide → null, jamais 0", () => {
    expect(lireDose("12.50")).toBe(12.5);
    expect(lireDose(7)).toBe(7);
    expect(lireDose(null)).toBeNull();
    expect(lireDose(undefined)).toBeNull();
    expect(lireDose("")).toBeNull();
    expect(lireDose("  ")).toBeNull();
    expect(lireDose("abc")).toBeNull();
  });

  it("une dose vide s'affiche « dose non documentée », jamais 0 %", () => {
    expect(afficherDose(null)).toBe(DOSE_NON_DOCUMENTEE);
    expect(afficherDose("")).toBe(DOSE_NON_DOCUMENTEE);
    expect(afficherDose(null)).not.toMatch(/0\s*%/);
    expect(afficherDose("12.50")).toBe("12,5 %");
    expect(afficherDose(30)).toBe("30 %");
  });
});

describe("calcul pondéré", () => {
  it("toutes les doses connues : poids proportionnels, sans message", () => {
    const { poids, egale } = ponderer(["30.00", "10.00"]);
    expect(egale).toBe(false);
    expect(poids).toEqual([0.75, 0.25]);
  });

  it("une dose manque : pondération égale, et le calcul le dit", () => {
    const { poids, egale } = ponderer(["30.00", null, "10.00"]);
    expect(egale).toBe(true);
    expect(poids).toEqual([1 / 3, 1 / 3, 1 / 3]);
    expect(MESSAGE_PONDERATION_EGALE).toBe("doses non documentées : pondération égale");
    expect(dosesIncompletes(["30.00", null])).toBe(true);
    expect(dosesIncompletes(["30.00", "2"])).toBe(false);
  });

  it("aucune dose : pondération égale ; aucune molécule : rien", () => {
    expect(ponderer([null, null])).toEqual({ poids: [0.5, 0.5], egale: true });
    expect(ponderer([])).toEqual({ poids: [], egale: false });
  });
});

describe("formule saisie dans l'administration", () => {
  it("toutes vides : permis ; toutes renseignées : 100 % ; en partie : 100 % au plus", () => {
    expect(verifierFormule([null, null])).toBeNull();
    expect(verifierFormule([60, 40])).toBeNull();
    expect(verifierFormule([60, 30])).toMatch(/100/);
    expect(verifierFormule([60, null])).toBeNull();
    expect(verifierFormule([80, 30, null])).toMatch(/dépasse/);
    expect(verifierFormule([120])).toMatch(/hors/);
  });
});
