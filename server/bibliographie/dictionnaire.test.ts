/**
 * Le dictionnaire du pilote (lot L, étape 2, méthode B).
 *
 * Une phrase « nomme » une entité quand elle porte un de ses noms, mot pour mot : frontières de
 * mots, casse et accents ramenés, termes trop courts et mots génériques exclus.
 */
import { describe, expect, it } from "vitest";
import {
  LONGUEUR_MINIMALE,
  MOTS_GENERIQUES,
  construireDictionnaire,
  decouperEnPhrases,
  normaliser,
  termeAdmis,
} from "./dictionnaire";

const ENTREES = [
  { type: "plante" as const, id: 150008, nom: "Boswellia sacra", termes: ["Boswellia sacra", "Encens", "Boswellia carteri", "Oliban"] },
  { type: "plante" as const, id: 270006, nom: "Iris pallida", termes: ["Iris pallida", "Iris", "Iris de Florence"] },
  { type: "plante" as const, id: 11, nom: "Rosa damascena", termes: ["Rosa damascena", "Rose", "Rose de Damas"] },
  { type: "plante" as const, id: 12, nom: "Pinus sylvestris", termes: ["Pinus sylvestris", "Pin"] },
  { type: "plante" as const, id: 13, nom: "Pelargonium graveolens", termes: ["Pélargonium graveolens", "Géranium rosat"] },
  { type: "molecule" as const, id: 30002, nom: "Linalol", termes: ["Linalol", "Linalool", "78-70-6", "(±)-Linalool", "3,7-dimethylocta-1,6-dien-3-ol"] },
  { type: "molecule" as const, id: 21, nom: "α-Pinène", termes: ["α-Pinène", "alpha-Pinene", "80-56-8"] },
  { type: "molecule" as const, id: 22, nom: "Oxyde de linalol", termes: ["Linalool oxide"] },
  { type: "molecule" as const, id: 23, nom: "Eau", termes: ["Eau", "Water", "H2O"] },
  { type: "molecule" as const, id: 24, nom: "1,8-Cinéole", termes: ["1,8-Cinéole", "Eucalyptol"] },
  { type: "molecule" as const, id: 25, nom: "Linalol", termes: ["Linalol"] },
];

const dictionnaire = construireDictionnaire(ENTREES);
const noms = (phrase: string) => dictionnaire.entitesNommees(phrase).map(trouve => `${trouve.entite.type}:${trouve.entite.id}`).sort();

describe("normaliser", () => {
  it("ramène la casse et les accents, et écrit les lettres grecques", () => {
    expect(normaliser("α-Pinène")).toBe("alpha pinene");
    expect(normaliser("Pélargonium GRAVEOLENS")).toBe("pelargonium graveolens");
    expect(normaliser("  1,8-Cinéole ")).toBe("1 8 cineole");
    expect(normaliser("(±)-Linalool")).toBe("linalool");
    expect(normaliser("β-caryophyllène")).toBe("beta caryophyllene");
  });
});

describe("termeAdmis", () => {
  it(`refuse un terme de moins de ${LONGUEUR_MINIMALE} caractères`, () => {
    expect(termeAdmis("Pin")).toEqual({ admis: false, raison: "court" });
    expect(termeAdmis("H2O")).toEqual({ admis: false, raison: "court" });
    expect(termeAdmis("Iris")).toEqual({ admis: true });
  });

  it("refuse un mot générique, quelle que soit sa casse ou ses accents", () => {
    expect(termeAdmis("Eau")).toMatchObject({ admis: false });
    expect(termeAdmis("Water")).toEqual({ admis: false, raison: "generique" });
    expect(termeAdmis("ROSE")).toEqual({ admis: false, raison: "generique" });
    expect(termeAdmis("Huile essentielle")).toEqual({ admis: false, raison: "generique" });
    expect(termeAdmis("Résine")).toEqual({ admis: false, raison: "generique" });
  });

  it("refuse un terme sans lettre, sauf un numéro CAS", () => {
    expect(termeAdmis("12345")).toEqual({ admis: false, raison: "numerique" });
    expect(termeAdmis("78-70-6")).toEqual({ admis: true });
  });

  it("la liste des mots génériques est écrite normalisée, sans doublon", () => {
    expect(new Set(MOTS_GENERIQUES).size).toBe(MOTS_GENERIQUES.length);
    for (const mot of MOTS_GENERIQUES) expect(normaliser(mot)).toBe(mot);
  });
});

describe("decouperEnPhrases", () => {
  it("coupe à la fin d'une phrase, pas sur un nombre ni sur une abréviation", () => {
    const texte =
      "Boswellia sacra Flueck. resin was distilled. The oil (yield 3.5 %) contained α-pinene, as shown by Smith et al. in 2019. Is linalool present? Yes! Mentha sp. was used as a control.";
    expect(decouperEnPhrases(texte)).toEqual([
      "Boswellia sacra Flueck. resin was distilled.",
      "The oil (yield 3.5 %) contained α-pinene, as shown by Smith et al. in 2019.",
      "Is linalool present?",
      "Yes!",
      "Mentha sp. was used as a control.",
    ]);
  });

  it("rend une liste vide pour un texte vide, et le texte entier s'il n'a pas de point", () => {
    expect(decouperEnPhrases("")).toEqual([]);
    expect(decouperEnPhrases("   ")).toEqual([]);
    expect(decouperEnPhrases("Essential oil of Boswellia sacra")).toEqual(["Essential oil of Boswellia sacra"]);
  });
});

describe("entitesNommees", () => {
  it("trouve une entité par un de ses noms, casse et accents ramenés", () => {
    expect(noms("The resin of BOSWELLIA SACRA is known as frankincense.")).toEqual(["plante:150008"]);
    expect(noms("L'huile de pelargonium graveolens est riche en géraniol.")).toEqual(["plante:13"]);
    expect(noms("alpha-Pinene and α-pinène are the same compound.")).toEqual(["molecule:21"]);
    expect(noms("1,8-cineole (eucalyptol) was the major compound.")).toEqual(["molecule:24"]);
  });

  it("respecte les frontières de mots", () => {
    // « linalool » est un mot de la phrase ; « linalyl », « dihydrolinalool » et « iristectorin » n'en sont pas.
    expect(noms("Linalyl acetate and dihydrolinalool were detected.")).toEqual([]);
    expect(noms("Iristectorin was isolated from the rhizome.")).toEqual([]);
    expect(noms("Pinene-rich fractions of pinewood.")).toEqual([]);
    expect(noms("Rhizomes of Iris pallida contain irones.")).toEqual(["plante:270006"]);
  });

  it("ne cherche ni un terme trop court ni un mot générique", () => {
    // « Pin », « Eau », « Water », « Rose » ne sont pas dans le dictionnaire.
    expect(noms("A pin of rose water in the eau de toilette rose sharply.")).toEqual([]);
    expect(dictionnaire.exclus.map(exclu => exclu.terme).sort()).toEqual(["Eau", "H2O", "Pin", "Rose", "Water"]);
    expect(dictionnaire.exclus.find(exclu => exclu.terme === "Pin")).toMatchObject({ raison: "court", type: "plante", id: 12 });
  });

  it("donne toutes les entités d'une phrase, chacune une fois, avec le terme lu", () => {
    const trouvees = dictionnaire.entitesNommees(
      "Boswellia sacra (syn. Boswellia carteri) oil contains linalool, α-pinene and linalool oxide; linalool dominates."
    );
    const cles = trouvees.map(trouve => `${trouve.entite.type}:${trouve.entite.id}`).sort();
    // Deux molécules portent le nom « Linalol » (30002 et 25) : seule la première a le synonyme anglais.
    expect(cles).toEqual(["molecule:21", "molecule:22", "molecule:30002", "plante:150008"]);
    expect(trouvees.find(trouve => trouve.entite.id === 150008)?.terme).toBe("Boswellia sacra");
    expect(trouvees.find(trouve => trouve.entite.id === 22)?.terme).toBe("Linalool oxide");
  });

  it("un nom porté par deux entités les donne toutes les deux", () => {
    expect(noms("Le linalol est un alcool terpénique.")).toEqual(["molecule:25", "molecule:30002"]);
  });

  it("lit un numéro CAS écrit avec ses tirets", () => {
    expect(noms("Linalool (CAS 78-70-6) was purchased from a supplier.")).toEqual(["molecule:30002"]);
    expect(noms("In 1978, 70 samples and 6 controls were analysed.")).toEqual([]);
  });

  it("dit si une phrase nomme une entité donnée", () => {
    expect(dictionnaire.nomme("Frankincense from Boswellia sacra.", { type: "plante", id: 150008 })).toBe(true);
    expect(dictionnaire.nomme("Frankincense from Boswellia serrata.", { type: "plante", id: 150008 })).toBe(false);
  });
});
