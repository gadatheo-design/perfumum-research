/**
 * Lot X1, parcours 2, sur la base de test (server/test-support/x1-noms.ts, tout y est inventé) : le groupe
 * « noms », le dossier et exploration.chercher, en visiteur puis en administrateur, sans et avec le jeu local.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { oublierLeJeuLocal } from "./_core/jeuLocal";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { ARABE, GENRE, HAN, HAN_ABSENT, HAN_PRIVE, JETON_P2, P2, RAISON, SECRET, ecrireLeJeuLocal, installerLesNoms, nomP2, retirerLesNoms } from "./test-support/x1-noms";
import { etatInitial, lireRelations } from "../shared/dessin/etat";
import type { SpecRelations } from "../shared/dessin/spec";
import { SANS_SOURCE, rangerLeDossier } from "../shared/dossier";
import type { Recherche } from "../shared/formes";

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const lire = (admin: boolean, type: string, id: number, plus: object = {}): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type, id }, limite: 400, ...plus });
const chercher = (admin: boolean, q: string): Promise<Recherche> => appel(admin).exploration.chercher({ q });
const g = (s: SpecRelations, cle: string) => s.groupes.find(x => x.cle === cle)!;
const formes = (s: SpecRelations) => g(s, "noms").formes!.map(f => [f.graphie, f.source.colonne, f.langue, f.source.objet.type]);
const trouves = (r: Recherche) => Object.fromEntries(r.groupes.map(x => [x.cle, x.resultats.map(y => y.id)]));

beforeAll(installerLesNoms, 60_000);
afterAll(retirerLesNoms);

describe.each([["visiteur", false], ["administrateur", true]] as const)("%s", (_nom, admin) => {
  it("les noms d'une matière : la fiche, ses préparations, l'énoncé public ; jamais l'énoncé non public", async () => {
    const s = await lire(admin, "plante", P2.A);
    expect(formes(s)).toEqual([
      [nomP2.a, "plants.name", "non renseignée", "plante"],
      [`${GENRE} ficta`, "plants.latin_name", "latin scientifique", "plante"],
      [`${GENRE} dubia`, "plants.synonyms", "latin scientifique", "plante"],
      [nomP2.huile, "raw_materials.name", "non renseignée", "matière"],
      [`Teinture de ${GENRE} ${JETON_P2}`, "raw_materials.name", "non renseignée", "matière"],
      [HAN, "enonces.sujet", "non renseignée", "énoncé"],
    ]);
    expect(g(s, "noms").liste!.total).toBe(6);
    expect(g(s, "noms").formes!.at(-1)).toMatchObject({ ecritures: ["han"], statut: "relevée", cible: { type: "plante", id: P2.A }, source: { objet: { id: P2.PUBLIC } } });
    expect(JSON.stringify(g(s, "noms"))).not.toContain(SECRET);
    expect(s.jeuLocal).toBeUndefined();
  });

  it("une molécule, un énoncé public ; un énoncé non public n'a aucun nom à donner", async () => {
    expect(formes(await lire(admin, "molécule", P2.COMMUNE)).map(f => [f[0], f[2]])).toEqual([[nomP2.commune, "non renseignée"], [`Invented Fictol ${JETON_P2}`, "anglais"], [`α-fictol ${JETON_P2}`, "non renseignée"], ["FICTOLUM", "non renseignée"]]);
    expect(formes(await lire(admin, "énoncé", P2.PUBLIC)).map(f => f[0])).toEqual([HAN, ARABE]);
    if (admin) expect(g(await lire(true, "énoncé", P2.CACHE), "noms")).toMatchObject({ formes: [], liste: { total: 0 } });
    else await expect(lire(false, "énoncé", P2.CACHE)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("le dossier : la raison du rattachement, les préparations, les sources, la trace du taxon ; les comptes de la liste", async () => {
    const s = await lire(admin, "plante", P2.A);
    const lecture = lireRelations(s, etatInitial(s));
    const d = rangerLeDossier(lecture.groupes);
    const de = (cle: string) => d.niveaux.find(n => n.cle === cle)!.groupes.filter(x => x.total);
    expect(s.centre.nature).toBe("matière");
    const details = de("taxon")[0].sousListes[0].marques[0].marque.details;
    expect(details.find(x => x.cle === "raison")?.valeur).toBe(RAISON);
    expect(details.find(x => x.cle === "origine")?.valeur).toBe("essai-origine");
    expect(de("préparations")[0].sousListes.map(x => x.titre).sort()).toEqual(["huile essentielle", "teinture"]);
    expect(de("molécules")[0].sousListes.map(x => [x.titre, x.total, x.aussiSurLeTaxon])).toEqual([["LOTUS", 1, 1], [SANS_SOURCE, 1, 0]]);
    expect(de("articles")[0].sousListes[0].marques.map(m => m.marque.id)).toEqual([P2.ARTICLE]);
    expect(de("énoncés")[0].sousListes[0].marques.map(m => m.marque.id)).toEqual([P2.PUBLIC]);
    for (const n of ["taxon", "préparations", "molécules", "articles"]) for (const x of de(n)) expect(x.total).toBe(lecture.groupes.find(y => y.groupe.cle === x.cle)!.groupe.total);
    // Sur l'espèce, aucune trace : elle n'est rattachée à rien.
    expect(JSON.stringify(await lire(admin, "plante", P2.ESPECE))).not.toContain("aussiSurLeTaxon");
  });

  it("chercher un nom latin : matières, taxons, préparations, avec la colonne ; jamais une plante masquée", async () => {
    const r = await chercher(admin, "lígnaria");
    expect(trouves(r)).toEqual({ matières: [P2.A], taxons: [P2.SOLA, P2.ESPECE], préparations: [P2.TEINTURE] });
    expect(r.groupes[0].resultats[0].trouvees.map(t => [t.colonne, t.graphie])).toEqual([["plants.latin_name", `${GENRE} ficta`], ["plants.synonyms", `${GENRE} dubia`]]);
    expect(r.groupes.map(x => x.resultats[0].nature)).toEqual(["matière (fiche plante)", "espèce", "préparation"]);
    expect([r.total, r.auMoins, r.q]).toEqual([4, false, "lígnaria"]);
    expect(trouves(await chercher(admin, `INVENTA "mill`))).toEqual({ taxons: [P2.ESPECE] });
    expect(trouves(await chercher(admin, "lignum fictum"))).toEqual({ taxons: [P2.ESPECE] });
    expect(trouves(await chercher(admin, "α-FICTOL"))).toEqual({ molécules: [P2.COMMUNE] });
    expect(trouves(await chercher(admin, "Α-fictol"))).toEqual({});
  });

  it("chercher en han, en arabe : l'énoncé public seul ; rien d'autre n'est proposé", async () => {
    for (const [q, colonne] of [[HAN, "enonces.sujet"], [ARABE, "enonces.objet"]]) {
      const r = await chercher(admin, q);
      expect(trouves(r)).toEqual({ énoncés: [P2.PUBLIC] });
      expect(r.groupes[0].resultats[0].trouvees).toMatchObject([{ colonne, graphie: q }]);
      expect(JSON.stringify(r)).not.toContain(SECRET);
    }
    for (const q of [HAN_ABSENT, SECRET]) expect(await chercher(admin, q)).toMatchObject({ q, total: 0, auMoins: false, groupes: [] });
  });

  it("vingt par groupe, « au moins » au-delà ; une graphie vide ou trop longue est refusée", async () => {
    const r = await chercher(admin, "plafonnol");
    expect([r.groupes[0].total, r.groupes[0].plafonne, r.groupes[0].resultats.length, r.total, r.auMoins]).toEqual([20, true, 20, 20, true]);
    for (const q of ["", "  ", "a".repeat(81)]) await expect(chercher(admin, q)).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("avec le jeu local", () => {
  const f = ecrireLeJeuLocal();
  const poser = (enPlus: Record<string, string>) => {
    for (const nom of ["JEU_LOCAL_PRIVE", "SITE_LECTURE_SEULE", "SITE_ACCESS_PASSWORD"]) delete process.env[nom];
    Object.assign(process.env, enPlus);
    oublierLeJeuLocal();
  };
  const PORTE = { SITE_ACCESS_PASSWORD: "mot de passe inventé" };
  beforeAll(() => poser({ JEU_LOCAL_PRIVE: f.chemin, SITE_LECTURE_SEULE: "1", ...PORTE }));
  afterAll(() => {
    poser({});
    f.retirer();
  });
  it("ses formes sont à part, jamais comptées, et l'empreinte ne change pas", async () => {
    const avec = await lire(false, "plante", P2.A);
    expect(avec.jeuLocal!.map(x => x.langue)).toEqual(["chinois classique", "japonais"]);
    expect(g(avec, "noms").liste!.total).toBe(6);
    expect((await lire(false, "plante", P2.ESPECE)).jeuLocal).toBeUndefined();
    const r = await chercher(false, HAN_PRIVE);
    expect(r).toMatchObject({ total: 0, groupes: [] });
    expect(r.jeuLocal).toHaveLength(2);
    poser({});
    expect((await lire(false, "plante", P2.A)).empreinte).toBe(avec.empreinte);
  });
  it.each([["la lecture seule", PORTE], ["la porte d'accès", { SITE_LECTURE_SEULE: "1" }], ["les deux", {}]])("ignoré quand il manque %s : aucune réponse ne porte la clé, visiteur ou administrateur", async (_nom, marques) => {
    poser({ JEU_LOCAL_PRIVE: f.chemin, ...marques });
    for (const admin of [false, true]) {
      expect(await lire(admin, "plante", P2.A)).not.toHaveProperty("jeuLocal");
      expect(await chercher(admin, HAN_PRIVE)).not.toHaveProperty("jeuLocal");
    }
  });
});
