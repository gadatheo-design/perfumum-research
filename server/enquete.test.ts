/** Lot X1 : le fil d'enquête en données (shared/enquete.ts) et la bascule des catégories. */
import { describe, expect, it } from "vitest";
import { FORMAT_DE_L_ENQUETE, couperApres, desepingler, empiler, enJson, enMarkdown, enquetePublique, enqueteVide, epingler, estEpingle, etapeChangee, lireEnquete, suivre, type Etape, questionDe } from "../shared/enquete";
import { basculerCategorie, selectionParDefaut } from "../shared/exploration";

const etape = (type: string, id: number, reste: Partial<Etape> = {}): Etape => ({ type, id, nom: `Objet ${id}`, adresse: `/plantes/${id}?rendu=graphe`, heure: "2026-12-25T10:00:00.000Z", sigles: ["B"], ...reste });

describe("Le fil d'enquête", () => {
  it("le premier passage laisse deux étapes, le suivant une seule de plus", () => {
    const un = empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2));
    expect(un.etapes.map(e => e.id)).toEqual([1, 2]);
    const deux = empiler(un, etape("molécule", 2, { adresse: "/molecules/2?rendu=frise" }), etape("article", 3));
    expect(deux.etapes.map(e => e.id)).toEqual([1, 2, 3]);
    expect(deux.etapes[1].adresse).toBe("/molecules/2?rendu=frise");
  });

  it("revenu par le navigateur, l'objet courant est repris avant l'arrivée", () => {
    const e = empiler(empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2)), etape("plante", 1), etape("article", 3));
    expect(e.etapes.map(x => x.id)).toEqual([1, 2, 1, 3]);
  });

  it("l'étape en cours suit sa vue ; un autre objet ne change rien", () => {
    const e = empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2, { sigles: [] }));
    const suivi = suivre(e, { type: "molécule", id: 2, nom: "Objet 2", adresse: "/molecules/2?prof=2" }, ["B", "L"]);
    expect(suivi.etapes[1]).toMatchObject({ adresse: "/molecules/2?prof=2", sigles: ["B", "L"] });
    expect(suivre(suivi, { type: "molécule", id: 2, nom: "Objet 2", adresse: "/molecules/2?prof=2" }, ["B", "L"])).toBe(suivi);
    expect(suivre(e, { type: "plante", id: 9, nom: "x", adresse: "/plantes/9" }, [])).toBe(e);
  });

  it("repartir coupe après l'étape ; épingler deux fois n'ajoute rien", () => {
    const e = empiler(empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2)), etape("molécule", 2), etape("article", 3));
    expect(couperApres(e, 0).etapes.map(x => x.id)).toEqual([1]);
    const o = { type: "plante", id: 1, nom: "Objet 1", adresse: "/plantes/1" };
    const epingle = epingler(epingler(e, o), o);
    expect(epingle.epingles).toHaveLength(1);
    expect(estEpingle(epingle, { type: "plante", id: "1" })).toBe(true);
    expect(desepingler(epingle, o).epingles).toEqual([]);
  });

  it("l'export JSON se relit ; une adresse d'un autre site est écartée", () => {
    const e = epingler(empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2)), { type: "article", id: 4, nom: "Un article", adresse: "/articles/4" });
    expect(lireEnquete(enJson(e))).toEqual(e);
    expect(lireEnquete("pas du json")).toBeNull();
    expect(lireEnquete('{"format":"autre","etapes":[]}')).toBeNull();
    for (const adresse of ["https://exemple.test/", "//exemple.test", "javascript:alert(1)"])
      expect(lireEnquete(JSON.stringify({ format: FORMAT_DE_L_ENQUETE, etapes: [etape("plante", 1, { adresse })], epingles: [] }))!.etapes).toEqual([]);
  });

  it("le Markdown a une ligne par étape : nom, type, adresse, sigles", () => {
    const md = enMarkdown(empiler(enqueteVide(), etape("plante", 1, { nom: "Ombrelle [essai]" }), etape("molécule", 2, { sigles: ["B", "L"] })));
    const lignes = md.split("\n").filter(l => /^\d+\. /.test(l));
    expect(lignes).toHaveLength(2);
    expect(lignes[0]).toContain("[Ombrelle \\[essai\\]](/plantes/1?rendu=graphe) — plante");
    expect(lignes[1]).toContain("sigles : B, L");
  });
});

it("la question d'une étape se lit dans son adresse, et suit dans l'export ; coupée, jamais ajoutée ailleurs", () => {
  const e = empiler(enqueteVide(), etape("plante", 1, { adresse: `/plantes/1?rendu=graphe&q=${encodeURIComponent("Qui *nomme* cela ?")}#haut` }), etape("axe", 2, { adresse: "/axes-recherche/AX91" }));
  expect(e.etapes.map(questionDe)).toEqual(["Qui *nomme* cela ?", null]);
  const lignes = enMarkdown(e).split("\n").filter(l => /^\d+\. /.test(l));
  expect(lignes[0]).toContain("question : Qui \\*nomme\\* cela ?");
  expect(lignes[1]).not.toContain("question");
  expect(lireEnquete(enJson(e))!.etapes.map(questionDe)).toEqual(["Qui *nomme* cela ?", null]);
  expect(questionDe({ ...e.etapes[0], adresse: `/plantes/1?q=${"x".repeat(900)}` })).toHaveLength(200);
});

describe("L'empreinte et les étapes privées", () => {
  const vue = { type: "molécule", id: 2, nom: "Objet 2", adresse: "/molecules/2" };
  const depart = empiler(enqueteVide(), etape("plante", 1, { empreinte: "p1" }), etape("molécule", 2, { adresse: vue.adresse }));

  it("la première empreinte lue à une adresse est gardée : la donnée changée se dit, la sélection reste", () => {
    const lue = suivre(depart, vue, ["B"], "m1");
    expect(lue.etapes[1].empreinte).toBe("m1");
    expect(etapeChangee(lue, vue.adresse, "m1")).toBeNull();
    const relue = suivre(lue, vue, ["B"], "m2");
    expect(relue).toBe(lue);
    expect(etapeChangee(relue, vue.adresse, "m2")).toMatchObject({ id: 2, empreinte: "m1" });
    expect(etapeChangee(relue, "/molecules/2?rendu=frise", "m2")).toBeNull();
    expect(suivre(lue, { ...vue, adresse: "/molecules/2?prof=2" }, ["B"], "m3").etapes[1].empreinte).toBe("m3");
    expect(lireEnquete(enJson(lue))).toEqual(lue);
  });

  it("un export public laisse les étapes privées de côté et réécrit les adresses ; l'export complet le dit", () => {
    const e = {
      etapes: [etape("plante", 1, { adresse: "/plantes/1?sig=V,P", adressePublique: "/plantes/1?sig=V", sigles: ["V", "P"] }), etape("énoncé", 7, { nom: "Secret", prive: true })],
      epingles: [{ type: "énoncé", id: 7, nom: "Secret", adresse: "/enonces/7", prive: true }],
    };
    const { enquete, laissees } = enquetePublique(e);
    expect(laissees).toBe(2);
    expect(enquete).toEqual({ etapes: [etape("plante", 1, { adresse: "/plantes/1?sig=V", sigles: ["V"] })], epingles: [] });
    for (const t of [enJson(enquete), enMarkdown(enquete)]) expect(t).not.toMatch(/Secret|enonces|prive|administration/);
    expect(enJson(e, true)).toContain("export complet (administration)");
    expect(enMarkdown(e, true)).toContain("Export complet (administration)");
  });

  it("une étape tenue pour privée ne l'est plus quand sa vue dit que l'objet est public", () => {
    const e = empiler(enqueteVide(), etape("plante", 1), etape("molécule", 2, { adresse: vue.adresse, prive: true }));
    expect(suivre(e, vue, []).etapes[1].prive).toBeUndefined();
  });
});

describe("Cocher et décocher une catégorie", () => {
  const cles = ["a", "b", "c"];
  const s = selectionParDefaut({ type: "plante", id: 1 });
  it("décocher part de toutes ; tout recocher revient à une adresse sans « cat »", () => {
    const sansB = basculerCategorie(s, cles, "b");
    expect(sansB.categories).toEqual(["a", "c"]);
    expect(basculerCategorie(sansB, cles, "b").categories).toEqual([]);
    expect(basculerCategorie({ ...s, categories: ["a"] }, cles, "a").categories).toEqual([]);
  });
});
