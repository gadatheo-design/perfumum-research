/**
 * Lot L2, étape 4 : les règles des rapprochements proposés, sans base.
 *
 * - le type de relation dit, côté par côté, ce qu'on cherche (plante,
 *   molécule, thème, terme, lieu-période) ;
 * - un ancien type (« Entrée ↔ Contexte », ou un côté hors des six types)
 *   est repéré pour être reclassé ;
 * - les identifiants Wikidata et PubChem se lisent dans le texte ;
 * - les noms à comparer sont normalisés (accents, casse, parenthèses).
 */
import { describe, expect, it } from "vitest";
import { estAncienType, identifiantsDuTexte, nomsATester, typeCanonique, typesDesCotes } from "./sources/rapprochements";

describe("rapprochements : lire le type de relation", () => {
  it("chaque côté prend l'un des six types, ou null", () => {
    expect(typesDesCotes("Taxon ↔ Molécule")).toEqual(["Taxon", "Molécule"]);
    expect(typesDesCotes("Entrée <-> Contexte")).toEqual(["Entrée", "Contexte"]);
    expect(typesDesCotes("Plante → Composé")).toEqual(["Taxon", "Molécule"]);
    expect(typesDesCotes("Lieu-période ↔ Terme")).toEqual(["Lieu-période", "Terme"]);
    expect(typesDesCotes("Entrée ↔ Usage")).toEqual(["Entrée", null]);
    expect(typesDesCotes(null)).toEqual([null, null]);
    expect(typesDesCotes("Molécule")).toEqual(["Molécule", null]);
    expect(typeCanonique("  thème ")).toBe("Contexte");
    expect(typeCanonique("lieu / période")).toBe("Lieu-période");
  });

  it("un ancien type : un côté « Contexte » ou hors des six types", () => {
    expect(estAncienType("Entrée ↔ Contexte")).toBe(true);
    expect(estAncienType("Entrée ↔ Usage")).toBe(true);
    expect(estAncienType("Taxon ↔ Molécule")).toBe(false);
    expect(estAncienType("Entrée ↔ Terme")).toBe(false);
    expect(estAncienType(null)).toBe(false);
  });
});

describe("rapprochements : identifiants et noms", () => {
  it("lit les identifiants Wikidata et PubChem", () => {
    expect(identifiantsDuTexte("Rosa (Q123456), voir https://www.wikidata.org/wiki/Q42")).toEqual({ wikidata: ["Q123456", "Q42"], pubchem: [] });
    expect(identifiantsDuTexte("CID 6549 ; pubchem.ncbi.nlm.nih.gov/compound/702 ; PubChem: 8")).toEqual({ wikidata: [], pubchem: [6549, 702, 8] });
    expect(identifiantsDuTexte("Quartier Q-4, 2019")).toEqual({ wikidata: [], pubchem: [] });
    expect(identifiantsDuTexte(null)).toEqual({ wikidata: [], pubchem: [] });
  });

  it("normalise les noms, avec et sans la parenthèse", () => {
    expect(nomsATester("Rose de Damas (Rosa × damascena)")).toEqual(["rose de damas rosa damascena", "rose de damas", "rosa damascena"]);
    expect(nomsATester("Linalol")).toEqual(["linalol"]);
    expect(nomsATester("  ")).toEqual([]);
    expect(nomsATester(null)).toEqual([]);
  });
});
