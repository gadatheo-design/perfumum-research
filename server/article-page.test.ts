/**
 * Lot R1, partie 3 : la page d'un article (/articles/:id). Les fonctions pures (composition
 * groupée par plante, page de 500 couples, rang des autres articles, titre du fil, adresse sûre)
 * et ce que le dépôt doit porter : la ligne du plan, le fil d'Ariane, la route, les liens vers la
 * page. Les cas sur base sont dans server/lot-r1-base.test.ts.
 */
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  adresseSure,
  AUTRES_ARTICLES_MAX,
  COUPLES_PAR_PAGE,
  couperTitre,
  grouperCouplesParPlante,
  pageDeComposition,
  rangerAutresArticles,
  type CoupleDeLArticle,
} from "../shared/articles";

const couple = (p: number, nomP: string, m: number, nomM: string, valide = false): CoupleDeLArticle => ({
  plante: { id: p, nom: nomP, nomLatin: `${nomP} latin` },
  molecule: { id: m, nom: nomM },
  valide,
});

describe("grouperCouplesParPlante", () => {
  const couples = [
    couple(2, "Thym", 21, "thymol"),
    couple(1, "Sauge", 11, "camphre"),
    couple(1, "Sauge", 12, "α-pinène", true),
    couple(3, "Romarin", 31, "cinéole"),
    couple(1, "Sauge", 13, "1,8-cinéole"),
    couple(2, "Thym", 22, "carvacrol"),
  ];

  it("par nombre de couples, puis par nom de plante ; les molécules par nom", () => {
    const g = grouperCouplesParPlante(couples);
    expect(g.map(x => [x.plante.nom, x.total])).toEqual([
      ["Sauge", 3],
      ["Thym", 2],
      ["Romarin", 1],
    ]);
    expect(g[1].molecules.map(m => m.nom)).toEqual(["carvacrol", "thymol"]);
  });

  it("chaque groupe a l'adresse et l'ancre de la plante, chaque molécule son adresse et son sigle", () => {
    const [sauge] = grouperCouplesParPlante(couples);
    expect(sauge.plante).toEqual({ id: 1, nom: "Sauge", nomLatin: "Sauge latin", adresse: "/plantes/1", ancre: "plante-1" });
    expect(sauge.molecules.find(m => m.id === 12)).toEqual({ id: 12, nom: "α-pinène", adresse: "/molecules/12", sigle: "V" });
    expect(sauge.molecules.find(m => m.id === 11)?.sigle).toBe("L");
  });

  it("à égalité de couples, l'ordre naturel des noms", () => {
    const g = grouperCouplesParPlante([couple(5, "plante 10", 1, "a"), couple(6, "Plante 9", 2, "b")]);
    expect(g.map(x => x.plante.nom)).toEqual(["Plante 9", "plante 10"]);
  });
});

describe("pageDeComposition", () => {
  const groupes = grouperCouplesParPlante([
    couple(1, "A", 11, "a1"),
    couple(1, "A", 12, "a2"),
    couple(1, "A", 13, "a3"),
    couple(2, "B", 21, "b1"),
    couple(3, "C", 31, "c1"),
  ]);

  it("500 couples par page par défaut", () => {
    expect(COUPLES_PAR_PAGE).toBe(500);
    const p = pageDeComposition(groupes, 0);
    expect(p.nextOffset).toBeNull();
    expect(p.groupes.flatMap(g => g.molecules.map(m => m.id))).toEqual([11, 12, 13, 21, 31]);
  });

  it("une page coupe un groupe sans perdre son total ; la suite reprend où elle s'arrête", () => {
    const p1 = pageDeComposition(groupes, 0, 2);
    expect(p1.groupes.map(g => [g.plante.id, g.total, g.molecules.map(m => m.id)])).toEqual([[1, 3, [11, 12]]]);
    expect(p1.nextOffset).toBe(2);
    const p2 = pageDeComposition(groupes, 2, 2);
    expect(p2.groupes.map(g => [g.plante.id, g.molecules.map(m => m.id)])).toEqual([
      [1, [13]],
      [2, [21]],
    ]);
    expect(p2.nextOffset).toBe(4);
    expect(pageDeComposition(groupes, 4, 2)).toMatchObject({ nextOffset: null, groupes: [{ plante: { id: 3 } }] });
  });
});

describe("rangerAutresArticles", () => {
  it("par couples communs, puis par année (la plus récente d'abord, sans année à la fin), puis par identifiant", () => {
    const l = rangerAutresArticles([
      { id: 5, communs: 1, annee: 2001 },
      { id: 4, communs: 3, annee: 1990 },
      { id: 3, communs: 1, annee: null },
      { id: 2, communs: 1, annee: 2020 },
      { id: 1, communs: 1, annee: 2020 },
    ]);
    expect(l.map(x => x.id)).toEqual([4, 1, 2, 5, 3]);
  });
  it("10 au plus", () => {
    expect(AUTRES_ARTICLES_MAX).toBe(10);
  });
});

describe("le titre du fil d'Ariane et l'adresse de la fiche", () => {
  it("le titre est coupé à 60 caractères", () => {
    expect(couperTitre("Court")).toBe("Court");
    const t = couperTitre("x".repeat(100));
    expect(t.length).toBe(60);
    expect(t.endsWith("…")).toBe(true);
    expect(couperTitre(null)).toBe("Article");
  });
  it("l'adresse d'une fiche : http ou https seulement", () => {
    expect(adresseSure("https://exemple.test/a")).toBe("https://exemple.test/a");
    expect(adresseSure("http://exemple.test/a")).toBe("http://exemple.test/a");
    expect(adresseSure("javascript:alert(1)")).toBeNull();
    expect(adresseSure("  ")).toBeNull();
    expect(adresseSure(null)).toBeNull();
    expect(adresseSure("ftp://exemple.test")).toBeNull();
  });
});

describe("ce que le dépôt porte pour la page d'un article", () => {
  const plan = readFileSync("docs/plan-du-site.tsv", "utf8").split("\n").map(l => l.split("\t"));
  const app = readFileSync("client/src/App.tsx", "utf8");

  it("une ligne au plan du site : Projet et sources, hors-menu, Fiche article, approfondissement", () => {
    const ligne = plan.find(l => l[0] === "/articles/:id");
    expect(ligne?.slice(1)).toEqual(["Projet et sources", "/articles/:id", "hors-menu", "", "Fiche article", "approfondissement", "non", "lot R1 (21.12)"]);
  });

  it("le fil d'Ariane de l'en-tête la connaît (tiré du plan)", () => {
    const fil = JSON.parse(readFileSync("client/src/config/filAriane.json", "utf8")) as { pages: Array<{ adresse: string; titre: string; parent?: string }> };
    expect(fil.pages.find(p => p.adresse === "/articles/:id")).toEqual({ adresse: "/articles/:id", titre: "Fiche article", parent: "/rubriques/projet-et-sources" });
  });

  it("la route est déclarée dans App.tsx", () => {
    expect(app).toContain('path="/articles/:id"');
  });

  it("la page donne son propre fil : Projet et sources › Bibliographie › le titre", () => {
    const page = readFileSync("client/src/pages/ArticlePage.tsx", "utf8");
    expect(page).toMatch(/useBreadcrumbSegments/);
    expect(page).toContain('path: "/bibliographie"');
    expect(page).toContain('path: "/rubriques/projet-et-sources"');
  });

  it("les titres de l'onglet « Littérature », de /bibliographie et la fiche d'administration mènent à la page", () => {
    expect(readFileSync("client/src/components/LitteratureSection.tsx", "utf8")).toContain("/articles/${");
    expect(readFileSync("client/src/pages/BibliographiePage.tsx", "utf8")).toContain("/articles/${");
    const entree = readFileSync("client/src/pages/admin/SourcesEntree.tsx", "utf8");
    expect(entree).toContain("Voir la page publique");
    expect(entree).toContain("/articles/${");
  });
});
