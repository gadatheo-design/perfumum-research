/**
 * Lot X1, parcours 1 : comparer, les notices d'un couple, le lieu-période et la carte d'un énoncé, sur la
 * base de test (server/test-support/x1-parcours.ts, tout y est inventé), en visiteur puis en administrateur.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { JETON_P1, LIEU_CACHE, P1, installerLeParcours, nomDe, retirerLeParcours } from "./test-support/x1-parcours";
import type { ComparaisonRendue } from "../shared/comparer";
import { etatInitial, lireRelations } from "../shared/dessin/etat";
import { dessinerGraphe } from "../shared/dessin/graphe";
import type { SpecRelations } from "../shared/dessin/spec";
import type { CarteDEnonce } from "../shared/enonces";
import { ABSENCE_D_UN_COUPLE, PHRASE_DE_LA_COMPARAISON } from "../shared/phrases";

const TOUS = ["V", "N", "L", "B", "H", "P"];
const ENONCES = "porte_sur:entrant:énoncé";
const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const plante = (id: number) => ({ type: "plante", id });
const comparer = (admin: boolean, a: number, b: number, plus: object = {}): Promise<ComparaisonRendue> => appel(admin).exploration.comparer({ a: plante(a), b: plante(b), relation: "molécule", ...plus });
const lire = (admin: boolean, type: string, id: number, plus: object = {}): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type, id }, limite: 400, sigles: TOUS, ...plus });
const g = (s: SpecRelations, cle: string) => s.groupes.find(x => x.cle === cle)!;

beforeAll(installerLeParcours, 60_000);
afterAll(retirerLeParcours);

describe("comparer deux fiches", () => {
  it("chaque côté, l'intersection avec ses sources, l'union, le rapport, l'unité, le périmètre", async () => {
    const c = await comparer(false, P1.A, P1.B1);
    expect(c.phrase).toBe(PHRASE_DE_LA_COMPARAISON);
    expect([c.a.total, c.b.total, c.union, c.rapport]).toEqual([4, 3, 5, "2 sur 5 distincts (4 + 3 − 2)"]);
    expect(c.a).toMatchObject({ fiche: { id: P1.A, nature: "matière" }, parSigle: { L: 4 }, parSource: [{ source: "LOTUS", n: 4 }] });
    expect(c.unite).toBe("identifiants de molécules");
    expect(c.perimetre).toBe("lignes V, L, B, H, sources LOTUS comprises, sans les couches calculées");
    expect(c.communs.map(o => o.id)).toEqual([P1.COMMUNE, P1.SUIVIE]);
    expect(c.communs[1]).toMatchObject({ a: { present: true, sigle: "L", sources: [{ texte: "LOTUS" }] }, b: { present: true, sigle: "B", sources: [{ texte: "Analyse inventée, 3,2 %" }] } });
    expect(c.difference).toBeNull();
  });

  it("b remplacée : la molécule suivie reste, avec son état de chaque côté ; ce qui entre, ce qui sort, et pourquoi", async () => {
    const c = await comparer(false, P1.A, P1.B2, { suivi: { type: "molécule", id: P1.SUIVIE }, avant: { a: plante(P1.A), b: plante(P1.B1), relation: "molécule" } });
    expect(c.communs.map(o => o.id)).toEqual([P1.COMMUNE, P1.ENTRANTE]);
    expect(c.suivi).toMatchObject({ id: P1.SUIVIE, nom: nomDe.suivie, a: { present: true }, b: { present: false, phrase: ABSENCE_D_UN_COUPLE } });
    expect(c.difference).toMatchObject({ pourquoi: [`b a changé : ${P1.B1} → ${P1.B2}`], communs: { avant: 2, apres: 2 }, union: { avant: 5, apres: 4 } });
    expect(c.difference!.sortis).toEqual([{ id: P1.SUIVIE, nom: nomDe.suivie, raison: `${nomDe.b2} : ${ABSENCE_D_UN_COUPLE}` }]);
    expect(c.difference!.entres.map(x => x.id)).toEqual([P1.ENTRANTE]);
  });

  it("notices et énoncés se comparent aussi ; la molécule suivie garde sa propre relation", async () => {
    const n = await comparer(false, P1.ESPECE, P1.A, { relation: "article", suivi: { type: "molécule", id: P1.SUIVIE } });
    expect([n.unite, n.a.identifiants.map(x => x.id), n.b.total, n.union]).toEqual(["notices", [P1.NOTICE], 0, 1]);
    expect(n.suivi).toMatchObject({ type: "molécule", a: { present: true }, b: { present: true } });
    const e = await comparer(false, P1.A, P1.B2, { relation: "énoncé" });
    expect([e.unite, e.a.identifiants.map(x => x.id), e.b.identifiants.map(x => x.id)]).toEqual(["énoncés", [P1.A_VERIFIER], [P1.CANDIDAT]]);
  });

  it("un visiteur n'obtient ni P, ni énoncé non public, ni fiche masquée, même en les demandant", async () => {
    const v = await comparer(false, P1.A, P1.B1, { sigles: TOUS });
    expect(v.perimetre).toBe("lignes V, L, B, H, sources LOTUS comprises, sans les couches calculées");
    expect(v.a.total).toBe(4);
    const a = await comparer(true, P1.A, P1.B1, { sigles: TOUS });
    expect([a.a.total, a.communs.length]).toEqual([5, 3]);
    const publics = await comparer(false, P1.A, P1.B2, { relation: "énoncé", sigles: TOUS, suivi: { type: "énoncé", id: P1.CACHE } });
    expect(publics.suivi).toMatchObject({ nom: null, a: { present: false }, b: { present: false } });
    expect(JSON.stringify(publics)).not.toContain(`#E3`);
    const tous = await comparer(true, P1.A, P1.B2, { relation: "énoncé" });
    expect(tous.a.total).toBe(2);
    await expect(comparer(false, P1.A, P1.MASQUEE)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await comparer(true, P1.A, P1.MASQUEE)).b.total).toBe(0);
    // Une fiche masquée dans la comparaison d'avant ne fait pas parler d'elle.
    const avant = await comparer(false, P1.A, P1.B1, { avant: { a: plante(P1.A), b: plante(P1.MASQUEE), relation: "molécule" } });
    expect(avant.difference).toBeNull();
  });

  it("la recherche de b : par le nom, vingt au plus, jamais une fiche masquée", async () => {
    for (const admin of [false, true]) {
      const r = await appel(admin).exploration.fichesAComparer({ q: JETON_P1 });
      expect(r.fiches.map((f: { id: number }) => f.id).sort()).toEqual([P1.ESPECE, P1.A, P1.B1, P1.B2]);
    }
    expect((await appel(false).exploration.fichesAComparer({ q: "a" .repeat(2) })).fiches.length).toBeLessThanOrEqual(20);
  });
});

it("un couple relevé dans la fumée le dit, dans la phrase et dans la comparaison", async () => {
  const phrase = g(await lire(false, "plante", P1.B1), "contient:sortant:molécule").marques.find(m => m.id === P1.PROPOSEE)!.phrase;
  expect(phrase).toContain("relevé dans sa fumée, pas dans la plante");
  const c = await comparer(true, P1.A, P1.B1, { sigles: TOUS });
  expect(JSON.stringify(c.communs.find(o => o.id === P1.PROPOSEE)!.b)).toContain("relevé dans sa fumée");
});

describe("les notices d'un couple", () => {
  it("depuis la matière : aucune pour ce couple ; celle de l'espèce est dite, avec le changement de niveau", async () => {
    const s = await lire(false, "molécule", P1.SUIVIE, { fiche: P1.A });
    expect(g(s, "notices_du_couple")).toMatchObject({ total: 0, absence: ABSENCE_D_UN_COUPLE, libelle: `Notices reliées au couple matière ${nomDe.a} (${P1.A}) – ${nomDe.suivie}` });
    const [m] = g(s, "notices_d_un_autre_couple").marques;
    expect(m).toMatchObject({ id: P1.NOTICE, sigle: "L" });
    const dit = m.details.map(d => `${d.libelle} : ${d.valeur}`).join(" | ");
    expect(dit).toContain(`reliée au couple : espèce ${nomDe.espece} (${P1.ESPECE}) – ${nomDe.suivie}`);
    expect(dit).toContain("changement de niveau");
    expect(m.phrase).toMatch(/— rapporte le couple — espèce .*, d'après LOTUS, lien automatique/);
  });
  it("depuis l'espèce : la notice est celle du couple", async () => {
    const s = await lire(false, "molécule", P1.SUIVIE, { fiche: P1.ESPECE });
    expect(g(s, "notices_du_couple").marques.map(m => m.id)).toEqual([P1.NOTICE]);
    expect(g(s, "notices_d_un_autre_couple").total).toBe(0);
  });
  it("sans fiche de départ, ou masquée pour un visiteur, le groupe du couple n'est pas rendu", async () => {
    for (const plus of [{}, { fiche: P1.MASQUEE }]) expect((await lire(false, "molécule", P1.SUIVIE, plus)).groupes.some(x => x.cle === "notices_du_couple")).toBe(false);
  });
});

describe("le lieu-période, centre sans page", () => {
  it("un visiteur : son nom et les deux énoncés publics ; l'administration voit aussi le troisième, marqué", async () => {
    const v = await lire(false, "lieu-période", P1.LIEU);
    expect(v.centre).toMatchObject({ type: "lieu-période", nom: nomDe.lieu });
    expect(v.groupes.map(x => x.cle)).toEqual([ENONCES]);
    expect(g(v, ENONCES).marques.map(m => m.id).sort()).toEqual([P1.A_VERIFIER, P1.CANDIDAT]);
    const a = await lire(true, "lieu-période", P1.LIEU);
    expect(g(a, ENONCES).marques.map(m => [m.id, m.prive ?? false]).sort()).toEqual([[P1.A_VERIFIER, false], [P1.CANDIDAT, false], [P1.CACHE, true]]);
  });
  it("un lieu-période qu'aucun énoncé public ne vise est introuvable pour un visiteur", async () => {
    await expect(lire(false, "lieu-période", LIEU_CACHE)).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await lire(true, "lieu-période", LIEU_CACHE)).centre.prive).toBe(true);
  });
  it("rien, dans cette réponse ni dans celle d'un énoncé, ne nomme la molécule suivie", async () => {
    for (const admin of [false, true])
      for (const [type, id] of [["lieu-période", P1.LIEU], ["énoncé", P1.A_VERIFIER], ["énoncé", P1.CANDIDAT]] as const) expect(JSON.stringify(await lire(admin, type, id))).not.toContain(nomDe.suivie);
  });
});

describe("la carte d'un énoncé", () => {
  it("quatre informations séparées ; le pont proposé seulement pour l'administration", async () => {
    const v: CarteDEnonce = await appel(false).enonces.carte({ id: P1.CANDIDAT });
    expect(v.enonce).toMatchObject({ statut: "Candidate", sujet: `une oléorésine ${JETON_P1}`, predicat: "vient de" });
    expect(v.ponts.map(p => [p.champ, p.cibleId, p.statut, p.fiche])).toEqual([
      ["sujet", P1.B2, "Acceptée", { type: "plante", nature: "matière", typeDeMatiere: "oleoresine" }],
      ["objet", P1.LIEU, "Acceptée", { type: "lieu-période", nature: null, typeDeMatiere: null }],
    ]);
    const a: CarteDEnonce = await appel(true).sourcesTed.enonces.carte({ id: P1.CANDIDAT });
    expect(a.ponts.find(p => p.cibleId === P1.B1)).toMatchObject({ statut: "Candidate", sigle: "P" });
  });
});

it("chaque marque a une phrase, avec sa source ou sa règle ; la liste compte comme le graphe ; l'empreinte ne bouge pas", async () => {
  for (const admin of [false, true])
    for (const [type, id] of [["plante", P1.A], ["molécule", P1.SUIVIE], ["article", P1.NOTICE], ["énoncé", P1.CANDIDAT], ["lieu-période", P1.LIEU]] as const) {
      const s = await lire(admin, type, id, { fiche: P1.A });
      const marques = s.groupes.flatMap(x => x.marques);
      expect(marques.length, type).toBeGreaterThan(0);
      for (const m of marques) expect(m.phrase, m.cle).toMatch(/ — .+ — .+, (d'après|calculé par la règle) /);
      expect(marques.some(m => m.sigle === "P" && m.etabli)).toBe(false);
      const lecture = lireRelations(s, etatInitial(s));
      const attendues = lecture.groupes.filter(x => x.dessine && x.groupe.genre === "marques").flatMap(x => x.marques);
      const dessin = dessinerGraphe(s, "figure", etatInitial(s));
      expect(new Set([...dessin.matchAll(/data-marque="([^"]+)"/g)].map(x => x[1])).size, type).toBe(attendues.length);
      expect((await lire(admin, type, id, { fiche: P1.A })).empreinte).toBe(s.empreinte);
    }
});
