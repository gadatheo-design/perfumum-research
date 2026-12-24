/**
 * Lot R1, partie 4 : « Ce que les articles apportent » (onglet « Littérature » des fiches plante
 * et molécule). Les fonctions pures : bloc et rang d'un article, noms montrés (12 au plus, puis
 * « et N autres »), adresse de la suite, trois auteurs au plus. Les cas sur base sont dans
 * server/lot-r1-base.test.ts.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { adresseDeLaSuite, APPORTS_PAR_PAGE, blocDeLApport, NOMS_MONTRES, rangerApports, resumerRapport, troisAuteurs, type ApportBrut } from "../shared/apports";

const a = (id: number, annee: number | null, rapporte: ApportBrut["rapporte"], traite: ApportBrut["traite"]): ApportBrut => ({ id, annee, rapporte, traite });

describe("blocDeLApport", () => {
  it("un article qui rapporte des couples : « apporte », qu'il en traite ou non", () => {
    expect(blocDeLApport(a(1, 2000, { nombre: 2, sigle: "L" }, null))).toBe("apporte");
    expect(blocDeLApport(a(1, 2000, { nombre: 2, sigle: "V" }, "H"))).toBe("apporte");
  });
  it("un article qui en traite seulement : V ou B (établis) d'un côté, H (hérité, à vérifier) de l'autre", () => {
    expect(blocDeLApport(a(1, 2000, null, "V"))).toBe("traite");
    expect(blocDeLApport(a(1, 2000, null, "B"))).toBe("traite");
    expect(blocDeLApport(a(1, 2000, null, "H"))).toBe("herite");
  });
  it("un lien proposé ou calculé n'apporte rien ici : l'article n'est pas montré", () => {
    expect(blocDeLApport(a(1, 2000, null, "P"))).toBeNull();
    expect(blocDeLApport(a(1, 2000, null, "D"))).toBeNull();
    expect(blocDeLApport(a(1, 2000, null, null))).toBeNull();
  });
});

describe("rangerApports", () => {
  it("d'abord ceux qui rapportent (le plus de couples, puis le plus récent), puis ceux qui en traitent, enfin les hérités", () => {
    const r = rangerApports([
      a(1, 2001, null, "H"),
      a(2, 2010, { nombre: 1, sigle: "L" }, null),
      a(3, 1990, { nombre: 5, sigle: "V" }, "B"),
      a(4, 2020, null, "B"),
      a(5, 2015, null, "V"),
      a(6, 2019, { nombre: 1, sigle: "L" }, null),
      a(7, 2022, null, "P"),
      a(8, null, { nombre: 1, sigle: "L" }, null),
    ]);
    expect(r.map(x => [x.id, x.bloc])).toEqual([
      [3, "apporte"],
      [6, "apporte"],
      [2, "apporte"],
      [8, "apporte"],
      [5, "traite"],
      [4, "traite"],
      [1, "herite"],
    ]);
  });
  it("20 articles par page", () => {
    expect(APPORTS_PAR_PAGE).toBe(20);
  });
});

describe("resumerRapport", () => {
  const noms = Array.from({ length: 15 }, (_, i) => ({ id: i + 1, nom: `molécule ${15 - i}` }));
  it("12 noms au plus, par ordre naturel, puis le nombre des autres", () => {
    expect(NOMS_MONTRES).toBe(12);
    const r = resumerRapport(noms, "molécule");
    expect(r.entites).toHaveLength(12);
    expect(r.entites[0]).toEqual({ id: 15, nom: "molécule 1", adresse: "/molecules/15" });
    expect(r.entites[11].nom).toBe("molécule 12");
    expect(r.autres).toBe(3);
  });
  it("une plante a l'adresse de sa fiche", () => {
    expect(resumerRapport([{ id: 4, nom: "Sauge" }], "plante")).toEqual({ entites: [{ id: 4, nom: "Sauge", adresse: "/plantes/4" }], autres: 0 });
  });
});

describe("adresseDeLaSuite", () => {
  it("sur une fiche plante : l'article, à l'ancre de la plante ; sur une fiche molécule : l'article", () => {
    expect(adresseDeLaSuite(12, "plante", 7)).toBe("/articles/12#plante-7");
    expect(adresseDeLaSuite(12, "molecule", 7)).toBe("/articles/12");
  });
});

describe("troisAuteurs", () => {
  it("trois auteurs au plus, séparés par « ; » ou par des virgules", () => {
    expect(troisAuteurs("Durand, A. ; Martin, B. ; Petit, C. ; Leroy, D.")).toBe("Durand, A., Martin, B., Petit, C. et al.");
    expect(troisAuteurs("A. Durand, B. Martin")).toBe("A. Durand, B. Martin");
    expect(troisAuteurs("")).toBeNull();
    expect(troisAuteurs(null)).toBeNull();
  });
});

describe("l'onglet « Littérature »", () => {
  const section = readFileSync("client/src/components/LitteratureSection.tsx", "utf8");
  it("a une première partie « Ce que les articles apportent » pour les plantes et les molécules, pas pour les axes", () => {
    expect(section).toContain("ApportsDesArticles");
    expect(section).toMatch(/type !== "axe"[\s\S]{0,80}ApportsDesArticles/);
    const apports = readFileSync("client/src/components/ApportsDesArticles.tsx", "utf8");
    expect(apports).toContain("Ce que les articles apportent");
    expect(apports).toContain("Les articles, rangés par ce qu'ils apportent à cette fiche.");
    expect(apports).toContain("Hérités, à vérifier");
    expect(apports).toContain("Par les notes de Ted (administration)");
  });
});
