/**
 * Lot E0, suite du 06.12 — deux lectures de ce que rend la base, communes à
 * plusieurs pages qui plantaient.
 *
 *  - Une colonne DECIMAL (et un SUM() ou un AVG() dessus) arrive en texte :
 *    `.toFixed()` n'existe pas sur un texte (/inventory-dashboard,
 *    /recette/:id, radar des terpènes de /landraces/:slug). La conversion ne
 *    change pas une valeur absente en 0.
 *  - `ms_spectra.spectrum_data` est une colonne JSON : la page attend
 *    `{ peaks: [...] }`, la base de test rend `[]` (/ms-spectra : « Cannot
 *    read properties of undefined (reading 'sort') »).
 */
import { describe, expect, it } from "vitest";
import { decimalToNumber, formatDecimal } from "../client/src/lib/decimal";
import { spectrumPeaks } from "../client/src/lib/msSpectrum";

describe("colonnes DECIMAL : du texte au nombre", () => {
  it.each([
    ["12.50", 12.5],
    ["0.00", 0],
    [7, 7],
    [" 3.2 ", 3.2],
  ])("%j → %j", (value, expected) => {
    expect(decimalToNumber(value)).toBe(expected);
  });

  it.each([null, undefined, "", "   ", "abc", Number.NaN, Number.POSITIVE_INFINITY, {}, []])("valeur absente ou illisible (%j) : null, jamais 0", value => {
    expect(decimalToNumber(value)).toBeNull();
  });

  it("formatDecimal : le nombre de décimales demandé, et un tiret pour une valeur absente", () => {
    expect(formatDecimal("12.5", 2)).toBe("12.50");
    expect(formatDecimal(3, 1)).toBe("3.0");
    expect(formatDecimal(null, 2)).toBe("—");
    expect(formatDecimal("", 2, "non renseigné")).toBe("non renseigné");
  });
});

describe("spectre de masse : les pics de spectrum_data", () => {
  const peaks = [
    { mz: 43, intensity: 40 },
    { mz: 93, intensity: 100 },
    { mz: 136, intensity: 12 },
  ];

  it("{ peaks: [...] } : les pics, du plus intense au moins intense, sans modifier la liste reçue", () => {
    const data = { peaks };
    expect(spectrumPeaks(data).map(peak => peak.mz)).toEqual([93, 43, 136]);
    expect(data.peaks.map(peak => peak.mz)).toEqual([43, 93, 136]);
  });

  it("valeurs en texte : converties ; un pic sans m/z ou sans intensité lisible est écarté", () => {
    const read = spectrumPeaks({ peaks: [{ mz: "43", intensity: "40.5" }, { mz: null, intensity: 3 }, { mz: 50 }, "x"] });
    expect(read).toEqual([{ mz: 43, intensity: 40.5 }]);
  });

  it.each([[[]], [null], [undefined], ["texte"], [{}], [{ peaks: null }], [{ peaks: "x" }]])("forme sans pics (%j) : liste vide, pas d'erreur", data => {
    expect(spectrumPeaks(data)).toEqual([]);
  });
});
