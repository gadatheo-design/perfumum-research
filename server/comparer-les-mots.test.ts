/**
 * Lot L0 : la recherche générale compare des mots, pas des suites de lettres
 * (shared/comparerLesMots.ts), et le dictionnaire ne rapproche deux entrées que par un mot égal.
 */
import { describe, expect, it } from "vitest";
import { compte, forme, plier, rang, trouve } from "../shared/comparerLesMots";
import { allSynonyms, emotionalAssociationsSynonyms, expandSearchQuery, familyOlfactiveSynonyms, getSynonyms, noteStructureSynonyms, sensoryDescriptorsSynonyms, technicalTermsSynonyms } from "../shared/olfactiveSynonyms";
import { expandWithScientificNames, findPlantByLatinName } from "../shared/botanicalLatinNames";

describe("trouve : 3 pour un mot entier, 2 pour un début de mot, 0 sinon", () => {
  it.each([
    ["Oud de Papouasie", "oud", 3],
    ["Oud (Agarwood)", "oud", 3],
    ["l'oud", "oud", 3],
    ["goudron de bouleau", "oud", 0],
    ["poudré", "oud", 0],
    ["Origan", "or", 0],
    ["α-Pinène", "pin", 0],
    ["Pin sylvestre", "pin", 3],
    ["boisé", "bois", 2],
    ["framboise", "bois", 0],
    ["Menthe verte", "thé", 0],
    ["Rose de mai", "roses", 3],
    ["Roses anciennes", "rose", 3],
    ["note boisée", "boisé", 3],
    ["note boisé", "boisée", 3],
    ["Bois d’agar", "bois d'agar", 3],
    ["bois  de santal", "bois de santal", 3],
    ["théine", "thé", 0],
    ["海南沉香", "沉香", 3],
    ["الحرمل", "حرمل", 3],
    ["حَرْمَل", "حرمل", 3],
    ["78-70-6", "78-70-6", 3],
    ["178-70-6", "78-70-6", 0],
    ["note (+) boisée", "(+)", 3],
    ["", "oud", 0],
    ["oud", "", 0],
  ] as const)("« %s », « %s » → %i", (texte, terme, attendu) => {
    expect(trouve(texte, terme)).toBe(attendu);
  });

  it("« thé » n'est pas l'article anglais « the », avec ou sans majuscule", () => {
    expect(trouve("the smell of rain", "thé")).toBe(0);
    expect(trouve("Thé vert", "thé")).toBe(3);
    expect(trouve("THÉS NOIRS", "thé")).toBe(3);
  });

  it("une voyelle devanagari qui suit fait partie du mot", () => {
    expect(trouve("गुलाबी", "गुलाब")).toBe(2);
    expect(trouve("गुलाब जल", "गुलाब")).toBe(3);
  });
});

describe("plier, forme, compte", () => {
  it("plie la casse, les accents et les voyelles arabes", () => {
    expect(plier("  Cèdre ")).toBe("cedre");
    expect(plier("حَرْمَل")).toBe("حرمل");
  });
  it("même forme au pluriel près et au féminin en -ée près", () => {
    expect(forme("roses")).toBe(forme("rose"));
    expect(forme("boisée")).toBe(forme("boisé"));
    expect(forme("bois de santal")).not.toBe(forme("bois"));
  });
  it("un mot latin compte à partir de trois lettres, hors mots-outils ; ailleurs dès le premier signe", () => {
    expect(["oud", "thé", "香", "عود"].map(compte)).toEqual([true, true, true, true]);
    expect(["or", "de", "les", "the", "le,", "—", ""].map(compte)).toEqual([false, false, false, false, false, false, false]);
  });
});

describe("rang", () => {
  const r = (...champs: string[]) => rang(champs, "oud", ["oud", "agarwood"]);
  it("du nom identique à un synonyme commencé dans un champ secondaire", () => {
    expect(r("Oud")).toBe(1);
    expect(r("Oud de Papouasie")).toBe(2);
    expect(rang(["Boisé"], "bois", ["bois"])).toBe(3);
    expect(r("Accord", "note d'oud")).toBe(4);
    expect(rang(["Accord", "boisé"], "bois", ["bois"])).toBe(5);
    expect(r("Agarwood")).toBe(6);
    expect(r("Accord", "agarwood")).toBe(7);
    expect(r("Agarwoodine")).toBe(8);
    expect(r("Accord", "agarwoodine")).toBe(9);
    expect(r("Goudron", "poudré")).toBe(99);
  });
});

describe("dictionnaire", () => {
  it("« oud » n'amène ni bouleau, ni iris, ni sec, et garde agar et agarwood", () => {
    const s = getSynonyms("oud");
    for (const faux of ["bouleau", "poudré", "sec", "iris", "violette"]) expect(s).not.toContain(faux);
    for (const vrai of ["agar", "agarwood", "bois d'agar", "aquilaria"]) expect(s).toContain(vrai);
  });
  it("« fumée » et « salée » gardent leur entrée (cinq lettres : la règle du féminin ne les couvre pas)", () => {
    expect(getSynonyms("fumée")).toContain("smoky");
    expect(getSynonyms("salée")).toContain("salty");
  });
  it("« oliban » n'amène pas alcool, et garde encens", () => {
    expect(getSynonyms("oliban")).not.toContain("alcool");
    expect(getSynonyms("oliban")).toContain("encens");
  });
  it("la requête elle-même est toujours dans la liste, courte ou non latine", () => {
    for (const q of ["沉香", "香", "عود", "or", "d'or", "xyzabc"]) expect(expandSearchQuery(q), q).toContain(q);
    expect(expandSearchQuery("   ")).toEqual([]);
  });
  it("la plus longue expression connue d'abord : « bois de santal » n'ouvre pas « bois »", () => {
    const t = expandSearchQuery("bois de santal");
    expect(t).toContain("santal");
    for (const faux of ["cèdre", "woody", "boisé"]) expect(t).not.toContain(faux);
    expect(expandSearchQuery("rose et bois de santal")).toEqual(expect.arrayContaining(["rosa", "sandalwood"]));
  });
  it("une élision et une ponctuation ne cachent pas le mot", () => {
    expect(expandSearchQuery("l'oud")).toContain("agarwood");
    expect(expandSearchQuery("l’oud")).toContain("agarwood");
    expect(expandSearchQuery("rose, santal")).toEqual(expect.arrayContaining(["rosa", "sandalwood"]));
  });
  it("aucune clé présente dans deux dictionnaires ne perd ses valeurs", () => {
    const dictionnaires = [familyOlfactiveSynonyms, noteStructureSynonyms, technicalTermsSynonyms, sensoryDescriptorsSynonyms, emotionalAssociationsSynonyms];
    for (const d of dictionnaires) for (const [cle, valeurs] of Object.entries(d)) expect(allSynonyms[cle], cle).toEqual(expect.arrayContaining(valeurs));
  });
});

describe("noms savants", () => {
  it("par nom entier, ou par genre à partir de cinq lettres", () => {
    expect(findPlantByLatinName("Rosa damascena")).toBe("rose");
    expect(findPlantByLatinName("aquilaria")).toBe("oud");
    for (const bout of ["osa", "indes", "or", "damascena", "aquil"]) expect(findPlantByLatinName(bout), bout).toBeNull();
  });
  it("un genre est un nom latin : « safran des indes » n'est pas du safran", () => {
    expect(expandWithScientificNames("safran")).not.toContain("curcuma");
    expect(expandWithScientificNames("orange")).not.toContain("néroli");
  });
  it("un numéro CAS reste une égalité", () => {
    expect(expandWithScientificNames("78-70-6")).toContain("linalol");
    expect(expandWithScientificNames("78-70")).toEqual(["78-70"]);
  });
});
