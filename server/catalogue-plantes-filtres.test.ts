/**
 * Filtres des pages Plantes et Conservation (lot P, étape 3) : le serveur
 * applique les conditions des anciennes pages, ligne pour ligne.
 */
import { describe, expect, it } from "vitest";
import { compareThreatened, isThreatened, matchesPlant, matchesThreatenedPlant, type PlantCatalogueRow } from "../shared/cataloguePlantes";

const plant = (over: Partial<PlantCatalogueRow> = {}): PlantCatalogueRow => ({
  id: 1,
  name: "Santal blanc",
  latinName: "Santalum album",
  family: "Santalaceae",
  origin: "Inde",
  category: "bois",
  climaticAxis: "bois",
  conservationStatus: "VU",
  citesAppendix: "II",
  ...over,
});

describe("matchesPlant (page Plantes)", () => {
  it("cherche dans le nom, le nom latin, la famille et l'origine, sans casse", () => {
    for (const search of ["SANTAL", "album", "santalaceae", "inde"]) expect(matchesPlant(plant(), { search }), search).toBe(true);
    expect(matchesPlant(plant(), { search: "vétiver" })).toBe(false);
    expect(matchesPlant(plant({ latinName: null, family: null, origin: null }), { search: "album" })).toBe(false);
  });

  it("catégorie et axe climatique : égalité stricte", () => {
    expect(matchesPlant(plant(), { category: "bois", climaticAxis: "bois" })).toBe(true);
    expect(matchesPlant(plant(), { category: "fleur" })).toBe(false);
    expect(matchesPlant(plant(), { climaticAxis: "vent" })).toBe(false);
    expect(matchesPlant(plant(), {})).toBe(true);
  });
});

describe("page Conservation", () => {
  it("une espèce est menacée si elle a un statut autre que NE et LC", () => {
    expect(isThreatened(plant())).toBe(true);
    expect(isThreatened(plant({ conservationStatus: "DD" }))).toBe(true);
    for (const status of ["NE", "LC", null]) expect(isThreatened(plant({ conservationStatus: status })), String(status)).toBe(false);
  });

  it("cherche dans le nom et le nom latin seulement", () => {
    expect(matchesThreatenedPlant(plant(), { search: "ALBUM" })).toBe(true);
    expect(matchesThreatenedPlant(plant(), { search: "santalaceae" })).toBe(false);
  });

  it("« listée CITES » : une annexe autre que NONE et NULL", () => {
    expect(matchesThreatenedPlant(plant(), { cites: "yes" })).toBe(true);
    expect(matchesThreatenedPlant(plant(), { cites: "no" })).toBe(false);
    for (const appendix of [null, "NONE", "NULL"]) {
      expect(matchesThreatenedPlant(plant({ citesAppendix: appendix }), { cites: "no" }), String(appendix)).toBe(true);
      expect(matchesThreatenedPlant(plant({ citesAppendix: appendix }), { cites: "yes" }), String(appendix)).toBe(false);
    }
  });

  it("trie du statut le plus grave au moins grave, puis par nom", () => {
    const sorted = [
      plant({ id: 1, name: "Vétiver", conservationStatus: "VU" }),
      plant({ id: 2, name: "Agar", conservationStatus: "CR" }),
      plant({ id: 3, name: "Élémi", conservationStatus: "VU" }),
      plant({ id: 4, name: "Bois de rose", conservationStatus: "EN" }),
    ].sort(compareThreatened);
    expect(sorted.map(row => row.id)).toEqual([2, 4, 3, 1]);
  });
});
