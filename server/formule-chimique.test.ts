/** Lot D2a : lire une formule brute, et ce que valent une masse et sa correction. */
import { describe, expect, it } from "vitest";
// @ts-expect-error — script .mjs sans déclarations de types
import { massesDeLaFormule } from "../deploy/nettoyage/formule-chimique.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { desaccord, jugerMasse } from "../deploy/nettoyage/d2-valeurs-calculees.mjs";

describe("lot D2a : les masses d'une formule", () => {
  it("masse moyenne et monoisotopique", () => {
    for (const [f, moyenne, mono] of [
      ["C7H14O", 114.19, 114.1045], ["C10H18O", 154.25, 154.1358], ["C6H6O3", 126.11, 126.0317],
      ["C12H22O11", 342.3, 342.1162], ["C8H7N", 117.15, 117.0578], ["C4H4Cl2S", 155.04, 153.9411], ["(CH3)2S", 62.13, 62.019], ["CuSO4·5H2O", 249.68, 248.9342],
    ] as const) {
      const m = massesDeLaFormule(f);
      expect(m.moyenne, f).toBeCloseTo(moyenne, 1);
      expect(m.monoisotopique, f).toBeCloseTo(mono, 2);
    }
  });

  it("les chiffres en indice se lisent", () => {
    expect(massesDeLaFormule("C₁₀H₁₈O")).toEqual(massesDeLaFormule("C10H18O"));
  });

  it("de la charge finale, seul le signe part : le 6 de « C15H11O6+ » compte les oxygènes", () => {
    expect(massesDeLaFormule("C15H11O6+")).toEqual(massesDeLaFormule("C15H11O6"));
    expect(massesDeLaFormule("C15H11O6+").moyenne).toBeCloseTo(287.25, 1);
    for (const f of ["C15H11O6⁺", "C15H11O6(+)", "[C15H11O6]+"]) expect(massesDeLaFormule(f), f).toEqual(massesDeLaFormule("C15H11O6"));
    expect(massesDeLaFormule("C2H3O2-")).toEqual(massesDeLaFormule("C2H3O2"));
  });

  it("ce qui n'est pas une formule : null", () => {
    for (const f of [null, undefined, "", "  ", "Mixture", "mélange", "C10H16 (mélange)", "(C5H8)n", "Xx2", "C(H", "10"]) expect(massesDeLaFormule(f), String(f)).toBeNull();
  });
});

describe("lot D2a : juger une masse sur deux témoins", () => {
  const juger = (masse: number, formule: string | null, exacte: number | string | null) => {
    const { verdict, apres } = jugerMasse({ masse, chemicalFormula: formule, formula: null, exact_mass: exacte });
    return [verdict, apres];
  };
  it("une ligne du tableau du brief à la fois", () => {
    expect(juger(154, "C10H18O", "154.135765")).toEqual(["juste", 154]);
    expect(juger(142, "C7H14O", "114.104465")).toEqual(["confirmee", 114]);
    expect(juger(154, null, "126.031694")).toEqual(["pubchem", 126]);
    expect(juger(154, "Mixture", "126.031694")).toEqual(["pubchem", 126]);
    expect(juger(142, "C7H14O", "200.177630")).toEqual(["contredite", null]);
    expect(juger(142, "C7H14O", null)).toEqual(["sans-pubchem", null]);
    expect(juger(150, null, null)).toEqual(["sans-temoin", null]);
  });
  it("corriger rend une masse juste : relancé, plus rien", () => {
    for (const [f, x] of [["C7H14O", 114.104465], ["CBr4", 327.6733], [null, 126.031694], ["C12H4Cl6", 357.844]] as const) {
      const apres = juger(1, f, x)[1] as number;
      if (apres !== null) expect(juger(apres, f, x), String(f)).toEqual(["juste", apres]);
    }
  });
  it("`formula` sert quand `chemicalFormula` manque ou ne se lit pas", () => {
    expect(jugerMasse({ masse: 142, chemicalFormula: "Mixture", formula: "C7H14O", exact_mass: 114.104465 })).toMatchObject({ verdict: "confirmee", apres: 114 });
  });
  it("formule et PubChem en désaccord, la masse suivant l'un des deux : signalé", () => {
    const f = { chemicalFormula: "C20H34O", formula: null, exact_mass: "306.255880" };
    expect(desaccord({ masse: 290, ...f })).toBe(true);
    expect(desaccord({ masse: 306, ...f })).toBe(true);
    expect(desaccord({ masse: 150, ...f })).toBe(false);
    expect(desaccord({ masse: 154, chemicalFormula: "C10H18O", formula: null, exact_mass: 154.135765 })).toBe(false);
  });
});
