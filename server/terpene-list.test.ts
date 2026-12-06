/**
 * Affichage de `cannabis_landraces.dominant_terpenes` (lot E0) : quelle que
 * soit la forme enregistrée dans la colonne JSON, les pages reçoivent un
 * texte — jamais un objet, que React refuse d'afficher.
 */
import { describe, expect, it } from "vitest";
import { formatTerpeneList } from "../client/src/lib/terpeneList";

describe("formatTerpeneList", () => {
  it.each([
    ["rien", null, ""],
    ["rien", undefined, ""],
    ["liste vide (base de test)", [], ""],
    ["texte", "Myrcene (45.0%), Limonene (12.0%)", "Myrcene (45.0%), Limonene (12.0%)"],
    ["liste de noms", ["Myrcène", "Limonène"], "Myrcène, Limonène"],
    ["liste d'objets", [{ name: "Myrcène", percentage: 0.45 }, { name: "Limonène" }], "Myrcène (0.45), Limonène"],
    ["objet nom → valeur", { "β-Caryophyllène": 0.18, Linalol: "15 %" }, "β-Caryophyllène (0.18), Linalol (15 %)"],
    ["objet nom → détail", { Myrcène: { min: 0.2, max: 0.5 } }, "Myrcène"],
    ["JSON resté en texte", '["Myrcène","Limonène"]', "Myrcène, Limonène"],
    ["texte qui n'est pas du JSON", "[à compléter", "[à compléter"],
    ["objet sans nom reconnu", [{ cas: "123-35-3" }], '{"cas":"123-35-3"}'],
  ])("%s", (_label, value, expected) => {
    expect(formatTerpeneList(value)).toBe(expected);
  });

  it("rend toujours un texte", () => {
    for (const value of [0, 12, true, [[1, 2], null], { a: null }, [{ name: { fr: "x" } }]]) {
      expect(typeof formatTerpeneList(value)).toBe("string");
    }
  });
});
