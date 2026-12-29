/**
 * Lot X1, parcours 3, sur la base de test (server/test-support/x1-mots.ts) : les mots que la recherche trouve et
 * les fiches où ils mènent, les trois voies du groupe « noms », et le rangement avant la coupe.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { LONGUES, P3, SECRET_P3, demasquer, installerLesMots, masquer, nomP3, retirerLesMots } from "./test-support/x1-mots";
import type { SpecRelations } from "../shared/dessin/spec";
import type { Recherche } from "../shared/formes";
import { direLaVoieDesMots } from "../shared/lexique";

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const lire = (admin: boolean, id: number, plus: object = {}): Promise<SpecRelations> => appel(admin).relations.sousGraphe({ centre: { type: "plante", id }, limite: 400, ...plus });
const chercher = (admin: boolean, q: string): Promise<Recherche> => appel(admin).exploration.chercher({ q });
const noms = (s: SpecRelations) => s.groupes.find(g => g.cle === "noms")!;
const voies = (s: SpecRelations) => (noms(s).mots ?? []).map(v => [v.voie, direLaVoieDesMots(v)]);

beforeAll(installerLesMots, 60_000);
afterAll(retirerLesMots);

describe.each([["visiteur", false], ["administrateur", true]] as const)("%s", (_nom, admin) => {
  it("حرمل : un mot, une espèce qui a sa fiche, une autre qui n'en a pas", async () => {
    const r = await chercher(admin, "حرمل");
    expect(r.mots!.mots).toHaveLength(1);
    expect(r.mots!.autres).toBe(9);
    expect(r.mots!.mots[0]).toMatchObject({ cle: "harmal", raison: "autre graphie ou autre nom", translitteration: "ḥarmal" });
    expect(r.mots!.mots[0].designe).toEqual([
      expect.objectContaining({ nom: "Peganum harmala", fiche: { type: "plante", id: P3.PEGANUM, nom: nomP3.peganum, nature: "espèce", adresse: `/plantes/${P3.PEGANUM}` }, issueDe: null }),
      expect.objectContaining({ nom: "Rhazya stricta", fiche: null, issueDe: null }),
    ]);
    expect(r.total).toBe(0);
  });

  it("oud : la préparation, et la fiche plante dont elle est issue ; rien n'est additionné", async () => {
    const r = await chercher(admin, " oud\u00a0");
    expect(r.q).toBe("oud");
    expect(r.mots!.mots.map(m => m.cle)).toEqual(["ud"]);
    expect(r.mots!.mots[0].designe).toMatchObject([{ fiche: { type: "matière", id: P3.OUD, nom: nomP3.oud, nature: "préparation" }, issueDe: { id: P3.AGAR, nom: nomP3.agar, nature: "matière" } }]);
    const ids = (g: Recherche["groupes"]) => Object.fromEntries(g.map(x => [x.cle, x.resultats.map(y => y.id)]));
    expect(ids(r.groupes)).toMatchObject({ matières: [P3.PAPOUASIE], préparations: [P3.OUD], molécules: [P3.ZESTE] });
    expect(ids(r.dansUnMotPlusLong.groupes)).toMatchObject({ taxons: [P3.LOUDON] });
    expect(r.total).toBe(r.groupes.reduce((t, g) => t + g.total, 0));
  });

  it("rangé avant d'être coupé : le mot entier vient d'abord, derrière soixante-dix « goudron » ; ses formes aussi", async () => {
    const r = await chercher(admin, "oud");
    const entiers = r.groupes.find(g => g.cle === "molécules")!;
    expect(entiers.resultats[0].trouvees.map(t => t.graphie)).toEqual(["note oud", "goudronal"]);
    const longs = r.dansUnMotPlusLong.groupes.find(g => g.cle === "molécules")!;
    expect([longs.total, longs.resultats.length]).toEqual([LONGUES.length, 20]);
    expect(longs.resultats.slice(0, 3).map(x => x.nom)).toEqual(["Goudronol 1", "Goudronol 2", "Goudronol 3"]);
    expect(longs.resultats.some(x => x.id === P3.ZESTE)).toBe(false);
  });

  it("sans lettre latine, rien n'est rangé à part ; l'énoncé non public n'est jamais rendu", async () => {
    expect((await chercher(admin, "沉香")).dansUnMotPlusLong).toEqual({ total: 0, groupes: [] });
    for (const q of ["oud", "parcours3"]) expect(JSON.stringify(await chercher(admin, q))).not.toContain(SECRET_P3);
  });

  it("une graphie décomposée se cherche composée, et se rend telle que reçue", async () => {
    const q = "va\u0304sa";
    const r = await chercher(admin, q);
    expect(r.q).toBe(q);
    expect(r.mots!.mots.map(m => m.cle)).toEqual(["vasa1", "vasa2", "vasa3"]);
  });

  it("les trois voies des noms, chacune avec son compte ; une voie vide ne s'écrit pas", async () => {
    expect(voies(await lire(admin, P3.PEGANUM))).toEqual([["fiche", "Les mots qui peuvent désigner cette fiche : 10 mots"]]);
    expect(voies(await lire(admin, P3.BOSWELLIA))).toEqual([["rattachement", "sur la matière Oliban (Encens) : 10 mots"]]);
    expect(voies(await lire(admin, P3.OLIBAN))).toEqual([["fiche", "Les mots qui peuvent désigner cette fiche : 10 mots"]]);
    expect(voies(await lire(admin, P3.AGAR))).toEqual([
      ["préparation", "par sa préparation Oud (Agarwood) : 10 mots"],
      ["rattachement", "sur l'espèce Aquilaria malaccensis : 4 mots"],
    ]);
    // Un seul pas : la préparation de sa matière n'est pas dite ici.
    expect(voies(await lire(admin, P3.AQUILARIA))).toEqual([["fiche", "Les mots qui peuvent désigner cette fiche : 4 mots"]]);
    expect(noms(await lire(admin, P3.LOUDON)).mots).toBeUndefined();
    const harmal = noms(await lire(admin, P3.PEGANUM)).mots![0].parts[0].mots.find(m => m.cle === "harmal")!;
    expect(harmal).toMatchObject({ designeAussi: ["Rhazya stricta"], relecture: "non relu" });
    expect(harmal.sources.length).toBeGreaterThan(0);
  });

  it("les mots ne changent pas le compte des formes, n'obéissent ni aux sigles ni à la date, et entrent dans l'empreinte", async () => {
    const s = await lire(admin, P3.PEGANUM);
    expect(noms(s).liste!.total).toBe(noms(s).formes!.length);
    expect(voies(await lire(admin, P3.PEGANUM, { sigles: ["V"], depuis: "2099-01-01" }))).toEqual(voies(s));
    expect(noms(await lire(admin, P3.PEGANUM, { categories: ["terroirs"] })).mots).toBeUndefined();
    const avant = (await lire(admin, P3.BOSWELLIA)).empreinte;
    await masquer(P3.OLIBAN);
    try {
      expect((await lire(admin, P3.BOSWELLIA)).empreinte).not.toBe(avant);
    } finally {
      await demasquer(P3.OLIBAN);
    }
    expect((await lire(admin, P3.BOSWELLIA)).empreinte).toBe(avant);
  });

  it("une plante masquée à l'instant n'est plus atteinte par aucun mot, ni par la recherche", async () => {
    for (const id of [P3.PEGANUM, P3.AGAR, P3.OLIBAN]) await masquer(id);
    try {
      expect((await chercher(admin, "حرمل")).mots!.mots[0].designe.map(d => d.fiche)).toEqual([null, null]);
      expect((await chercher(admin, "oud")).mots!.mots[0].designe[0]).toMatchObject({ fiche: { id: P3.OUD }, issueDe: null });
      expect(voies(await lire(admin, P3.BOSWELLIA))).toEqual([]);
      expect((await chercher(admin, "peganum")).total).toBe(0);
    } finally {
      for (const id of [P3.PEGANUM, P3.AGAR, P3.OLIBAN]) await demasquer(id);
    }
  });
});
