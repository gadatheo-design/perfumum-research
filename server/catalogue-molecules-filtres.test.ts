/**
 * Filtres de la page Molécules (lot P, étape 3) : le serveur applique les
 * conditions de l'ancienne page, ligne pour ligne.
 */
import { describe, expect, it } from "vitest";
import {
  bornesDuCurseur,
  CURSEURS_PAR_DEFAUT,
  matchesMolecule,
  olfactiveTags,
  parseConcentration,
  type MoleculeCatalogueRow,
} from "../shared/catalogueMolecules";

const molecule = (over: Partial<MoleculeCatalogueRow> = {}): MoleculeCatalogueRow => ({
  id: 1,
  name: "Linalol",
  family: "Terpène",
  chemicalClass: "monoterpene",
  olfactiveProfile: "floral, frais; lavande",
  emotionalResonance: "Apaisement",
  concentration: "0.05%",
  flavornetPercepts: ["flower", "lavender"],
  ifraStatus: "restricted",
  validationStatus: null,
  radarIntensity: null,
  radarFreshness: 80,
  radarWarmth: 20,
  radarSweetness: 40,
  radarSpiciness: 10,
  radarEarthiness: 10,
  boilingPoint: 198,
  molecularWeight: 154,
  ...over,
});

/** Des bornes explicites : celles que la page envoyait par défaut avant le 13.12. */
const DEFAULTS = {
  concentration: [0.0001, 0.1] as [number, number],
  boilingPoint: [0, 500] as [number, number],
  molecularWeight: [0, 500] as [number, number],
};

describe("matchesMolecule", () => {
  it("sans filtre, toute molécule passe", () => {
    expect(matchesMolecule(molecule(), {})).toBe(true);
  });

  it("la recherche lit le nom, le profil olfactif et la résonance, sans casse", () => {
    expect(matchesMolecule(molecule(), { search: "LINA" })).toBe(true);
    expect(matchesMolecule(molecule(), { search: "lavande" })).toBe(true);
    expect(matchesMolecule(molecule(), { search: "apais" })).toBe(true);
    expect(matchesMolecule(molecule(), { search: "boisé" })).toBe(false);
    expect(matchesMolecule(molecule({ olfactiveProfile: ["boisé", "sec"] }), { search: "boisé" })).toBe(true);
  });

  it("une note olfactive demandée est cherchée dans chaque note, sans casse", () => {
    expect(olfactiveTags("floral, frais; lavande\nmiel")).toEqual(["floral", "frais", "lavande", "miel"]);
    expect(matchesMolecule(molecule(), { profiles: ["Lavande"] })).toBe(true);
    expect(matchesMolecule(molecule(), { profiles: ["cuir", "frais"] })).toBe(true);
    expect(matchesMolecule(molecule(), { profiles: ["cuir"] })).toBe(false);
  });

  it("la gamme vient des mots du profil olfactif", () => {
    expect(matchesMolecule(molecule(), { gamme: "glaciaire" })).toBe(true); // « frais »
    expect(matchesMolecule(molecule(), { gamme: "petrichor" })).toBe(false);
    expect(matchesMolecule(molecule({ olfactiveProfile: null }), { gamme: "glaciaire" })).toBe(false);
  });

  it("des bornes envoyées écartent une concentration, une masse ou un point d'ébullition hors bornes", () => {
    expect(parseConcentration("0.05%")).toBe(0.05);
    expect(matchesMolecule(molecule(), DEFAULTS)).toBe(true);
    expect(matchesMolecule(molecule({ concentration: "5%" }), DEFAULTS)).toBe(false);
    expect(matchesMolecule(molecule({ molecularWeight: 620 }), DEFAULTS)).toBe(false);
    expect(matchesMolecule(molecule({ boilingPoint: 510 }), DEFAULTS)).toBe(false);
  });

  it("un curseur à sa position de départ n'envoie aucune borne (décision de Ted, 13.12)", () => {
    for (const defaut of Object.values(CURSEURS_PAR_DEFAUT)) {
      expect(bornesDuCurseur(defaut, defaut)).toBeUndefined();
    }
    expect(bornesDuCurseur([0.001, 0.1], CURSEURS_PAR_DEFAUT.concentration)).toEqual([0.001, 0.1]);
    expect(bornesDuCurseur([0, 400], CURSEURS_PAR_DEFAUT.boilingPoint)).toEqual([0, 400]);
  });

  it("au premier affichage, aucune molécule n'est écartée par un curseur", () => {
    const filtres = {
      concentration: bornesDuCurseur(CURSEURS_PAR_DEFAUT.concentration, CURSEURS_PAR_DEFAUT.concentration),
      boilingPoint: bornesDuCurseur(CURSEURS_PAR_DEFAUT.boilingPoint, CURSEURS_PAR_DEFAUT.boilingPoint),
      molecularWeight: bornesDuCurseur(CURSEURS_PAR_DEFAUT.molecularWeight, CURSEURS_PAR_DEFAUT.molecularWeight),
      radarIntensity: bornesDuCurseur(CURSEURS_PAR_DEFAUT.radar, CURSEURS_PAR_DEFAUT.radar),
    };
    for (const over of [
      { concentration: "5%" },
      { concentration: "0.00001%" },
      { concentration: null },
      { molecularWeight: 812 },
      { boilingPoint: 640 },
    ]) {
      expect(matchesMolecule(molecule(over), filtres)).toBe(true);
    }
  });

  it("comme avant : une mesure absente passe toujours", () => {
    const empty = molecule({ concentration: null, molecularWeight: null, boilingPoint: null });
    expect(matchesMolecule(empty, { concentration: [1, 2], molecularWeight: [1, 2], boilingPoint: [1, 2] })).toBe(true);
  });

  it("comme avant : un axe de radar non renseigné vaut 50", () => {
    expect(matchesMolecule(molecule(), { radarIntensity: [40, 60] })).toBe(true);
    expect(matchesMolecule(molecule(), { radarIntensity: [60, 100] })).toBe(false);
    expect(matchesMolecule(molecule(), { radarFreshness: [70, 100] })).toBe(true);
    expect(matchesMolecule(molecule(), { radarFreshness: [0, 70] })).toBe(false);
  });

  it("comme avant : « valide » garde les molécules sans statut", () => {
    expect(matchesMolecule(molecule(), { validation: "valide" })).toBe(true);
    expect(matchesMolecule(molecule({ validationStatus: "valide" }), { validation: "valide" })).toBe(true);
    expect(matchesMolecule(molecule({ validationStatus: "brouillon" }), { validation: "valide" })).toBe(false);
    expect(matchesMolecule(molecule(), { validation: "brouillon" })).toBe(false);
    expect(matchesMolecule(molecule({ validationStatus: "brouillon" }), { validation: "brouillon" })).toBe(true);
  });

  it("statut IFRA, famille, classe chimique : égalité stricte", () => {
    expect(matchesMolecule(molecule(), { ifraStatus: "restricted", family: "Terpène", chemicalClass: "monoterpene" })).toBe(true);
    expect(matchesMolecule(molecule(), { ifraStatus: "banned" })).toBe(false);
    expect(matchesMolecule(molecule(), { family: "terpène" })).toBe(false);
  });

  it("le percept Flavornet est cherché dans la liste des percepts", () => {
    expect(matchesMolecule(molecule(), { percept: "Lavender" })).toBe(true);
    expect(matchesMolecule(molecule(), { percept: "smoke" })).toBe(false);
    expect(matchesMolecule(molecule({ flavornetPercepts: null }), { percept: "flower" })).toBe(false);
  });

  it("la famille chimique se lit dans la liste d'identifiants fournie", () => {
    expect(matchesMolecule(molecule(), { chemicalFamilyId: 3 }, new Set([1, 7]))).toBe(true);
    expect(matchesMolecule(molecule(), { chemicalFamilyId: 3 }, new Set([7]))).toBe(false);
    expect(matchesMolecule(molecule(), { chemicalFamilyId: 3 })).toBe(false);
  });
});
