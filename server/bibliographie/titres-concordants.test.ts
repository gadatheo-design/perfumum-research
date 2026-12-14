/**
 * La règle qui dit si deux titres désignent le même article (`titresConcordants`, pilote du lot L),
 * reprise par la publication des fiches importées (lot L2) et par la recherche du DOI par le titre.
 *
 * Lot L2, suite 2 : une parenthèse finale du type « (Auteur, année) » est retirée des deux titres
 * avant la comparaison. Les titres ci-dessous sont inventés ; le premier reprend la forme d'un cas
 * réel (un titre de Notion suivi de « (Kaiser, 2004) »).
 */
import { describe, expect, it } from "vitest";
import { retirerParentheseAuteurAnnee, titresConcordants } from "./pilote";

describe("titresConcordants", () => {
  it("une parenthèse finale « (Auteur, année) » ne fait plus manquer le même article", () => {
    expect(
      titresConcordants(
        "Vanishing flora—lost chemistry: scents of endangered plants (Kaiser, 2004)",
        "Vanishing Flora – Lost Chemistry: The Scents of Endangered Plants around the World"
      )
    ).toBe(true);
  });

  it("la parenthèse est retirée des deux côtés, quel que soit l'ordre", () => {
    expect(
      titresConcordants(
        "Vanishing Flora – Lost Chemistry: The Scents of Endangered Plants around the World",
        "Vanishing flora—lost chemistry: scents of endangered plants (Kaiser, 2004)"
      )
    ).toBe(true);
    expect(titresConcordants("Headspace of night-blooming orchids (Dupont et al., 1998a)", "Headspace of night blooming orchids")).toBe(true);
  });

  it("deux articles différents ne concordent pas pour autant", () => {
    expect(titresConcordants("Essential oil of Rosa damascena (Kaiser, 2004)", "Essential oil of Rosa centifolia")).toBe(false);
    expect(titresConcordants("Linalool in lavender oil (Martin, 2011)", "Linalool in coriander seeds")).toBe(false);
    expect(
      titresConcordants(
        "Vanishing flora—lost chemistry: scents of endangered plants (Kaiser, 2004)",
        "Scents of the tropical rainforest canopy: a headspace survey"
      )
    ).toBe(false);
  });

  it("les règles d'avant restent : égalité normalisée, inclusion, recouvrement des mots", () => {
    expect(titresConcordants("Linalool: a review", "LINALOOL — A REVIEW")).toBe(true);
    expect(titresConcordants("The chemistry of rose oil", "The chemistry of rose oil, revisited and extended")).toBe(true);
    expect(titresConcordants("", "Anything")).toBe(false);
    expect(titresConcordants("Rose", "Iris")).toBe(false);
  });
});

describe("retirerParentheseAuteurAnnee", () => {
  it("retire une parenthèse finale qui porte un nom puis une année", () => {
    expect(retirerParentheseAuteurAnnee("Scents of endangered plants (Kaiser, 2004)")).toBe("Scents of endangered plants");
    expect(retirerParentheseAuteurAnnee("Night orchids (Dupont et al., 1998a) ")).toBe("Night orchids");
    expect(retirerParentheseAuteurAnnee("Night orchids (Dupont & Martin 1998)")).toBe("Night orchids");
  });

  it("garde une parenthèse qui n'a pas cette forme, ou qui n'est pas à la fin", () => {
    expect(retirerParentheseAuteurAnnee("Essential oil of rose (Rosa damascena)")).toBe("Essential oil of rose (Rosa damascena)");
    expect(retirerParentheseAuteurAnnee("Harvest records (2004)")).toBe("Harvest records (2004)");
    expect(retirerParentheseAuteurAnnee("Night orchids (Dupont, 1998): a survey")).toBe("Night orchids (Dupont, 1998): a survey");
  });

  it("ne vide jamais un titre qui n'est que la parenthèse", () => {
    expect(retirerParentheseAuteurAnnee("(Kaiser, 2004)")).toBe("(Kaiser, 2004)");
  });
});
