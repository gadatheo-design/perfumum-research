/**
 * Lot X1, suite : les fiches peut-être équivalentes, les axes par voie nommée et la comparaison de tous les
 * types, sur la base de test (server/test-support/x1-suite.ts, noms inventés).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { ART, ART2, AUT, AX1, AX2, CACHEE, ESP, M, NON_PUBLIC, PUBLIC, RES, TER, TH, installerLaSuite, retirerLaSuite } from "./test-support/x1-suite";
import { etatInitial, lireRelations } from "../shared/dessin/etat";
import type { SpecRelations, TypeDeCentre } from "../shared/dessin/spec";
import { rangerLeDossier } from "../shared/dossier";

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const lire = (type: TypeDeCentre, id: number, admin = false): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type, id }, limite: 400 });
const g = (s: SpecRelations, cle: string) => s.groupes.find(x => x.cle === cle)!;
const detail = (m: { details: Array<{ cle: string; valeur: string }> }, cle: string) => m.details.find(d => d.cle === cle)?.valeur;
beforeAll(installerLaSuite, 60_000);
afterAll(retirerLaSuite);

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

  it("une ligne proposée (P) ne compte pas pour un visiteur ; le dossier ne la montre que couche allumée", async () => {
    const molecules = async (admin: boolean) => detail(g(await lire("plante", ESP, admin), "fiches_equivalentes").marques.find(m => m.id === AUT)!, "molecules")!;
    expect(await molecules(false)).toMatch(/^2 —/);
    expect(await molecules(true)).toMatch(/^3 —/);
    const s = await lire("plante", ESP);
    const eteinte = etatInitial(s);
    expect(rangerLeDossier(lireRelations(s, eteinte).groupes).equivalentes).toBeNull();
    const allumee = { ...eteinte, exclus: { ...eteinte.exclus, couches: eteinte.exclus.couches.filter(c => c !== "fiches_equivalentes") } };
    expect(rangerLeDossier(lireRelations(s, allumee).groupes).equivalentes).toMatchObject({ total: 2 });
  });
});

describe("les axes, par voie nommée", () => {
  it("un article : un axe une fois, avec tous ses chemins ; le DOI est comparé en entier", async () => {
    const s = await lire("article", ART);
    const axes = g(s, "axes_de_l_article");
    expect(axes.total).toBe(2);
    expect(axes.marques.find(m => m.id === AX1)).toMatchObject({ type: "axe", voie: "direct", chemins: ["lien direct", "par le thème Z1 « Thème Z1 »", "par le thème Z2 « Thème Z2 »"], adresse: "/axes-recherche/AX91" });
    expect(axes.marques.find(m => m.id === AX2)).toMatchObject({ voie: "thème", chemins: ["par le thème Z3 « Thème Z3 »"] });
    expect(g(s, "themes_de_l_article").total).toBe(3);
  });

  it("un lien qui ne désigne qu'un thème reste un thème, et mène à son axe ; la page de l'article dit les mêmes noms", async () => {
    const s = await lire("article", ART2);
    expect(g(s, "themes_de_l_article").marques).toMatchObject([{ id: TH(3), voie: "direct", sigle: "B" }]);
    expect(g(s, "axes_de_l_article").marques).toMatchObject([{ id: AX2, voie: "thème", chemins: ["par le thème Z3 « Thème Z3 »"] }]);
    const page = async (id: number) => (await appel(false).articles.page({ id })).axes;
    expect(await page(ART)).toEqual([{ id: AX1, code: "AX91", nom: "Axe AX91", adresse: "/axes-recherche/AX91" }]);
    expect(await page(ART2)).toEqual([{ id: TH(3), code: "Z3", nom: "Thème Z3", adresse: "/axes-recherche/Z3" }]);
  });

  it("un énoncé : l'axe visé et l'axe de son thème sont le même, compté une fois", async () => {
    const s = await lire("énoncé", PUBLIC);
    expect(g(s, "porte_sur:sortant:axe")).toMatchObject({ total: 1 });
    expect(g(s, "porte_sur:sortant:axe").marques[0]).toMatchObject({ voie: "direct", chemins: ["pont vers l'axe", "par le thème Z1 « Thème Z1 »"] });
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
