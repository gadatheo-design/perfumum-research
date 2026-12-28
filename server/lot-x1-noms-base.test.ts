/**
 * Lot X1, suite : les noms, les fiches peut-être équivalentes, les préparations, la trace du taxon, les
 * axes par voie nommée, exploration.chercher et la comparaison de tous les types, sur la base de test.
 * Noms inventés, aucune note de Ted.
 * Le jeu : server/test-support/x1-noms.ts.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { requeteDeLaTable, type GraphieCherchee } from "./db/chercherUneGraphie";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { ARABE, ART, ART2, AUT, AX1, AX2, CACHEE, ESP, INGREDIENT, M, NON_PUBLIC, PUBLIC, RES, TER, sql, installerLesNoms, retirerLesNoms } from "./test-support/x1-noms";
import type { SpecRelations, TypeDeCentre } from "../shared/dessin/spec";

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const lire = (type: TypeDeCentre, id: number, admin = false, plus: object = {}): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type, id }, limite: 400, ...plus });
const chercher = (q: string, admin = false): Promise<GraphieCherchee> => appel(admin).exploration.chercher({ q });
const g = (s: SpecRelations, cle: string) => s.groupes.find(x => x.cle === cle)!;
const detail = (m: { details: Array<{ cle: string; valeur: string }> }, cle: string) => m.details.find(d => d.cle === cle)?.valeur;
beforeAll(installerLesNoms, 60_000);
afterAll(retirerLesNoms);

describe("une matière", () => {
  it("la trace du taxon et la source de chaque ligne, sans rien additionner", async () => {
    const s = await lire("plante", RES);
    const molecules = g(s, "contient:sortant:molécule");
    expect(molecules.total).toBe(4);
    expect(molecules.marques.map(m => [m.id, m.aussiSurLeTaxon]).sort()).toEqual([[M(1), true], [M(2), true], [M(3), true], [M(4), false]]);
    expect(molecules.parSource!.map(x => [x.source, x.total, x.marques.length])).toEqual([["LOTUS (Wikidata)", 3, 3], ["une ligne de composition sans source écrite", 1, 1]]);
    const espece = g(await lire("plante", ESP), "contient:sortant:molécule");
    expect(espece.total).toBe(3);
    expect(espece.marques.every(m => m.aussiSurLeTaxon === undefined)).toBe(true);
  });

  it("le taxon avec la raison du rattachement, la préparation avec ce qu'elle est, la fiche telle qu'écrite", async () => {
    const s = await lire("plante", RES);
    const [taxon] = g(s, "matiere_de:sortant:plante").marques;
    expect(taxon).toMatchObject({ id: ESP, nature: "espèce" });
    expect(detail(taxon, "raison")).toBe("même binôme");
    const [prep] = g(s, "issue_de:entrant:matière").marques;
    expect([detail(prep, "categorie"), detail(prep, "pays"), detail(prep, "methode"), detail(prep, "recettes")]).toEqual(["huile_essentielle", "Pays inventé", "Distillation inventée", "1 : Recette au zorbal"]);
    expect(s.centre.details!.map(d => d.valeur)).toEqual(["resine_brute", "resine", "Pays inventé"]);
    expect(s.groupes.every(x => x.plafonne === false)).toBe(true);
  });

  it("les noms : chacun sa source, l'écriture détectée, la langue jamais devinée ; un énoncé non public n'y est pas", async () => {
    for (const admin of [false, true]) {
      const s = await lire("plante", RES, admin);
      const { formes, liste, marques } = g(s, "noms");
      expect(marques).toEqual([]);
      expect(liste!.total).toBe(5);
      expect(formes!.lues.map(f => [f.graphie, f.ecriture, f.langue, f.source])).toEqual([
        [`Résine de zorbal ${ARABE}`, "latine", "non renseignée", "nom de la fiche"],
        ["Zorbalia fictiva", "latine", "latin scientifique", "nom latin de la fiche"],
        ["Zorbalia tertia Bot.", "latine", "latin scientifique", "synonyme, import botanique"],
        ["Huile de zorbal", "latine", "non renseignée", "nom d'une préparation de la fiche"],
        ["encens de zorbal public", "latine", "non renseignée", expect.stringContaining("sujet écrit")],
      ]);
      expect(formes!.lues[4].passage).toMatchObject({ type: "énoncé", id: PUBLIC, adresse: `/enonces/${PUBLIC}` });
    }
  });
});

describe("les fiches peut-être équivalentes", () => {
  it("quatre critères et ce qui manque ; éteintes, calculées ; ni la matière rattachée, ni la fiche masquée", async () => {
    const s = await lire("plante", ESP);
    const e = g(s, "fiches_equivalentes");
    expect(e).toMatchObject({ calculee: true, allumee: false, total: 2 });
    const autre = e.marques.find(m => m.id === AUT)!;
    expect(autre).toMatchObject({ sigle: "D", etabli: false, dansLaVue: false });
    expect(detail(autre, "synonymie")).toBe(`« Zorbalia fictiva (L.) Autre » est déclaré synonyme par la fiche Zorbal des sables (${AUT})`);
    expect(detail(autre, "qid")).toBe("différents (Q990001 ici, Q990003 là)");
    expect(detail(autre, "molecules")).toContain("2 — LOTUS (Wikidata) : 2 ici, 1 là");
    expect(detail(autre, "temoins")).toBe("1");
    const tierce = e.marques.find(m => m.id === TER)!;
    expect(detail(tierce, "synonymie")).toContain(`(${RES})`);
    expect(detail(tierce, "manque")).toBe("QID absent de l'autre fiche, source taxonomique non citée, décision non prise");
    expect(JSON.stringify(s)).not.toContain("Zorbal caché");
    expect(g(await lire("plante", ESP, true), "fiches_equivalentes").marques.map(m => m.id)).toContain(CACHEE);
  });
});

it("une molécule : ses plantes par nature, la préparation qui la nomme (calculée), ses noms ; le second saut réunit les natures", async () => {
  const s = await lire("molécule", M(1), false, { profondeur: 2, developper: { categorie: "contient:entrant:plante", relation: "contient:sortant:molécule" } });
  expect(g(s, "contient:entrant:plante:espèce").marques.map(m => m.id).sort()).toEqual([ESP, AUT]);
  expect(g(s, "contient:entrant:plante:matière").marques.map(m => m.id)).toEqual([RES]);
  expect(g(s, "ingredient")).toMatchObject({ calculee: true, total: 1 });
  expect(g(s, "ingredient").marques[0]).toMatchObject({ id: INGREDIENT, sigle: "D" });
  expect(g(s, "noms").formes!.lues.map(f => f.graphie)).toEqual(["Zorbalone 1", "Zorbalone one", 'Zorb "alpha" 7', "ZB-1", "zorbalone"]);
  expect(s.second!.developpees.total).toBe(3);
  expect(s.second!.objets.find(o => o.id === M(2))!.n).toBe(3);
});

describe("les axes, par voie nommée", () => {
  it("un article : un axe une fois, avec tous ses chemins ; le DOI est comparé en entier", async () => {
    const s = await lire("article", ART);
    const axes = g(s, "axes_de_l_article");
    expect(axes.total).toBe(2);
    expect(axes.marques.find(m => m.id === AX1)).toMatchObject({ type: "axe", voie: "direct", chemins: ["lien direct", "par le thème Z1 « Thème Z1 »", "par le thème Z2 « Thème Z2 »"], adresse: "/axes-recherche/AX91" });
    expect(axes.marques.find(m => m.id === AX2)).toMatchObject({ voie: "thème", chemins: ["par le thème Z3 « Thème Z3 »"] });
    expect(g(s, "themes_par_doi").total).toBe(3);
    expect(g(await lire("article", ART2), "axes_de_l_article").total).toBe(0);
  });

  it("un énoncé : l'axe visé et l'axe de son thème sont le même, compté une fois ; ses noms sont son sujet et son objet", async () => {
    const s = await lire("énoncé", PUBLIC);
    expect(g(s, "porte_sur:sortant:axe")).toMatchObject({ total: 1 });
    expect(g(s, "porte_sur:sortant:axe").marques[0]).toMatchObject({ voie: "direct", chemins: ["pont vers l'axe", "par le thème Z1 « Thème Z1 »"] });
    expect(g(s, "noms").formes!.lues.map(f => f.graphie)).toEqual(["encens de zorbal public", "zorbalone"]);
  });
});

describe("exploration.chercher", () => {
  const groupe = (r: GraphieCherchee, type: string) => r.groupes.find(x => x.type === type)!;

  it("sans casse ni accents en latin ; la colonne et la graphie telle que stockée", async () => {
    const r = await chercher("RESINE DE ZORBAL");
    expect(groupe(r, "plante").resultats).toMatchObject([{ id: RES, nature: "matière", trouvees: [{ colonne: "nom", graphie: `Résine de zorbal ${ARABE}` }] }]);
    expect(groupe(await chercher("fictiva (l.) autre"), "plante").resultats[0].trouvees).toEqual([{ colonne: "synonyme (import botanique)", graphie: "Zorbalia fictiva (L.) Autre" }]);
    expect(groupe(await chercher('zorb "alpha"'), "molécule").resultats[0].trouvees).toEqual([{ colonne: "synonyme (PubChem)", graphie: 'Zorb "alpha" 7' }]);
    expect(groupe(await chercher("huile de zorbal"), "matière").total).toBe(1);
  });

  it("une graphie arabe reste intacte, et ne se devine pas : ni voyelle ajoutée, ni traduction", async () => {
    const r = await chercher(ARABE);
    expect(r).toMatchObject({ graphie: ARABE, ecriture: "arabe", total: 1 });
    expect(groupe(r, "plante").resultats[0].id).toBe(RES);
    expect((await chercher("زُوربال")).total).toBe(0);
    expect((await chercher("沉香沉香")).total).toBe(0);
  });

  it("un visiteur n'a ni fiche masquée, ni énoncé non public ; un joker n'en est pas un", async () => {
    const r = await chercher("zorbal");
    expect(groupe(r, "plante").resultats.map(x => x.id)).not.toContain(CACHEE);
    expect(groupe(r, "énoncé").resultats.map(x => x.id)).toEqual([PUBLIC]);
    expect(JSON.stringify(r)).not.toContain("secret");
    expect(r.essaiPrive).toBeUndefined();
    expect(groupe(await chercher("zorbal", true), "plante").resultats.map(x => x.id)).toContain(CACHEE);
    expect((await chercher("zor%al")).total).toBe(0);
    await expect(chercher("   ")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(chercher("z".repeat(81))).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("vingt résultats par groupe au plus, le total entier", async () => {
    const r = await chercher("e");
    for (const x of r.groupes) expect(x.resultats.length).toBe(Math.min(20, x.total));
  });

  it("le plan des lectures (EXPLAIN_X1=1 pour le lire)", async () => {
    for (const type of ["plante", "matière", "molécule"]) {
      const { page } = requeteDeLaTable(type, "zorbal", []);
      const plan = await sql(`EXPLAIN ${page.sql}`, page.params);
      expect(plan.length).toBeGreaterThan(0);
      if (process.env.EXPLAIN_X1) console.table(plan);
    }
  });
});

describe("exploration.comparer, tous types", () => {
  const comparer = (a: [string, number], b: [string, number], relation: string, admin = false) => appel(admin).exploration.comparer({ a: { type: a[0], id: a[1] }, b: { type: b[0], id: b[1] }, relation });

  it("deux plantes par les articles, voie par voie ; deux molécules par les plantes", async () => {
    const r = await comparer(["plante", ESP], ["plante", AUT], "article");
    expect(r).toMatchObject({ union: 1, incomplet: false });
    expect(r.parVoie[0]).toMatchObject({ communs: 1, union: 1 });
    expect(r.parVoie[1]).toMatchObject({ communs: 0, union: 0 });
    const m = await comparer(["molécule", M(1)], ["molécule", M(3)], "plante");
    expect(m.communs.map((c: any) => c.id)).toEqual([RES, ESP]);
    expect(m).toMatchObject({ unite: "fiches plante", union: 3, rapport: "2 sur 3 distincts (3 + 2 − 2)" });
    expect(m.perimetre).toContain("sources LOTUS comprises");
  });

  it("un article et un énoncé par l'axe ; une plante et une molécule par l'énoncé", async () => {
    const r = await comparer(["article", ART], ["énoncé", PUBLIC], "axe");
    expect(r.communs).toMatchObject([{ type: "axe", id: AX1, adresse: "/axes-recherche/AX91" }]);
    expect((await comparer(["plante", RES], ["molécule", M(1)], "énoncé")).communs.map((c: any) => c.id)).toEqual([PUBLIC]);
    expect((await comparer(["article", ART], ["article", ART2], "énoncé")).a.total).toBe(1);
  });

  it("une relation que les deux n'ont pas est refusée ; un énoncé non public aussi", async () => {
    await expect(comparer(["plante", RES], ["molécule", M(1)], "molécule")).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(comparer(["énoncé", PUBLIC], ["énoncé", NON_PUBLIC], "plante")).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await comparer(["énoncé", PUBLIC], ["énoncé", NON_PUBLIC], "plante", true)).communs.map((c: any) => c.id)).toEqual([RES]);
  });
});
