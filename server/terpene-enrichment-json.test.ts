/**
 * Lot E0, suite du 06.12 — ce qu'écrit l'enrichissement des landraces dans
 * la colonne JSON `cannabis_landraces.dominant_terpenes`.
 *
 * Il y écrivait du texte (« Myrcene (45.0%), Linalool (15.0%) ») : MySQL 8 le
 * refuse dans une colonne JSON, et une base plus tolérante le rendrait à la
 * page comme une valeur illisible. L'écriture ne produit plus que du JSON,
 * dans la forme des lignes existantes : un objet « nom du terpène → nombre
 * entier ».
 *
 * Ce test-ci porte sur la valeur produite, sans base ;
 * server/pages-lot-e0.test.ts vérifie l'écriture sur la base de test.
 */
import { describe, expect, it } from "vitest";
import { dominantTerpenesJson } from "./terpene-enrichment";

describe("enrichissement des landraces : dominant_terpenes", () => {
  it("un objet JSON « nom → nombre entier », les cinq premiers terpènes", () => {
    const text = dominantTerpenesJson({ Myrcene: 0.45, Limonene: 0.12, "β-Caryophyllene": 0.18, "α-Pinene": 0.08, Linalool: 0.15, Humulene: 0.02 });
    expect(JSON.parse(text)).toEqual({ Myrcene: 45, "β-Caryophyllene": 18, Linalool: 15, Limonene: 12, "α-Pinene": 8 });
    // Du plus présent au moins présent, comme le texte d'avant.
    expect(Object.keys(JSON.parse(text))).toEqual(["Myrcene", "β-Caryophyllene", "Linalool", "Limonene", "α-Pinene"]);
  });

  it("profil vide : un objet vide, toujours du JSON", () => {
    expect(dominantTerpenesJson({})).toBe("{}");
  });
});
