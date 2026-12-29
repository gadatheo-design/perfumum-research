/**
 * Lot M1 : le corpus des mots (research/mots/mots.json), sa lecture, sa recherche, ses fiches.
 * Sans base ni réseau. Les nombres de contrôle et les recherches attendues viennent du brief : si le
 * corpus change dans research/mots/, ils se mettent à jour ici.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it, vi } from "vitest";
import { appRouter } from "./routers";
import { chercherDesMots } from "./lexique/chercher";
import { FICHIER_DES_MOTS, horsCorpus, lireLeCorpus, verifierLeCorpus, type Corpus } from "./lexique/corpus";
import { lireUnMot, listeDesMots, motsDeLObjet, plantesDuMot } from "./lexique/fiche";
import { GROUPES, RAISONS, direLaTraduction } from "../shared/lexique";

vi.mock("./db/plantesMasquees", async original => ({
  ...(await original<typeof import("./db/plantesMasquees")>()),
  plantesMasqueesPour: vi.fn(async () => masquees()),
}));
let masquees: () => Set<number> = () => new Set();

const racine = path.resolve(import.meta.dirname, "..");
const brut = () => JSON.parse(fs.readFileSync(path.join(racine, FICHIER_DES_MOTS), "utf8"));
const lu = lireLeCorpus(path.join(racine, FICHIER_DES_MOTS));
const c = lu.corpus as Corpus;
const appel = appRouter.createCaller({ req: { headers: {} }, res: {}, user: null } as any).lexique;
const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-mots-"));
afterAll(() => fs.rmSync(dossier, { recursive: true, force: true }));

describe("le fichier du corpus", () => {
  it("se lit, avec les nombres du brief", () => {
    expect(lu.message).toBe("corpus des mots lu : 69 mots, 30 sources");
    expect({
      mots: c.termes.length,
      sens: c.termes.flatMap(t => t.sens).length,
      liens: c.relations.length,
      passages: c.attestations.length,
      sources: c.sources.length,
      choses: c.entites.length,
      chosesDuSite: c.entites.filter(e => e.identifiants.site).length,
    }).toEqual({ mots: 69, sens: 120, liens: 43, passages: 14, sources: 30, choses: 13, chosesDuSite: 10 });
    expect(listeDesMots(c).nombres).toEqual({ mots: 69, langues: 24, ecritures: 9, sources: 30 });
  });

  it("la licence est lue, et rendue avec la liste et avec chaque mot", () => {
    const { licence } = brut();
    expect(licence).toMatchObject({ nom: "CC BY-SA 4.0", auteur: "PERFUMUM" });
    expect(listeDesMots(c).licence).toEqual({ nom: licence.nom, url: licence.url, auteur: licence.auteur, couvre: licence.couvre, neCouvrePas: licence.ne_couvre_pas, citer: licence.citer });
    expect(lireUnMot(c, "xun")!.licence).toEqual({ nom: licence.nom, url: licence.url, auteur: licence.auteur });
  });

  it("chaque groupe a un nom", () => {
    expect([...new Set(c.termes.map(t => t.cas))].filter(n => !GROUPES[n])).toEqual([]);
  });

  it("un renvoi faux, une forme hors NFC, un mot sans sens ou un autre format : tout le fichier est refusé", () => {
    const abime = (f: (x: any) => void) => () => {
      const x = brut();
      f(x);
      return verifierLeCorpus(x);
    };
    expect(abime(() => {})).not.toThrow();
    expect(abime(x => (x.format = "perfumum-mots/2"))).toThrow(/format/);
    expect(abime(x => delete x.licence)).toThrow(/licence/);
    for (const cle of ["nom", "url", "auteur", "depuis", "couvre", "ne_couvre_pas", "citer"]) expect(abime(x => delete x.licence[cle]), cle).toThrow(`licence.${cle}`);
    expect(abime(x => (x.licence.url = "javascript:alert(1)"))).toThrow(/licence\.url/);
    expect(abime(x => (x.termes[0].sens = []))).toThrow(/termes\.0\.sens/);
    expect(abime(x => (x.termes[3].forme = x.termes[3].forme.normalize("NFD")))).toThrow(/NFC/);
    expect(abime(x => (x.termes[0].sens[0].source = "absente"))).toThrow("mot « chenxiang » : source inconnue « absente »");
    expect(abime(x => (x.termes[0].sens[0].designe = "licorne"))).toThrow(/chose inconnue « licorne »/);
    expect(abime(x => delete x.termes[0].sens[0].original_extrait)).toThrow(/original_extrait/);
    expect(abime(x => (x.termes[1].cle = "chenxiang"))).toThrow(/« chenxiang » écrit deux fois/);
    expect(abime(x => (x.relations[0].de = "inconnu"))).toThrow(/lien 1 : part d'un mot inconnu/);
    expect(abime(x => (x.relations[0].vers = "inconnu"))).toThrow(/lien 1 : mène à un mot inconnu/);
    expect(abime(x => (x.relations[0].statut = "prouvé"))).toThrow(/relations\.0\.statut/);
    expect(abime(x => (x.sources[0].url = "javascript:alert(1)"))).toThrow(/sources\.0\.url/);
  });

  it("absent ou illisible : une raison au journal, jamais une exception", () => {
    expect(lireLeCorpus(path.join(dossier, "rien.json"))).toMatchObject({ corpus: null, message: expect.stringContaining("absent") });
    const fichier = path.join(dossier, "mots.json");
    for (const [texte, raison] of [["{", "pas du JSON"], ["[]", "fichier :"], ['{"format":"autre"}', "format :"]]) {
      fs.writeFileSync(fichier, texte);
      expect(lireLeCorpus(fichier)).toMatchObject({ corpus: null, message: expect.stringContaining(raison) });
    }
  });

  it("part dans l'image Docker, et lui seul du dossier research/", () => {
    const ignore = fs.readFileSync(path.join(racine, ".dockerignore"), "utf8").split("\n");
    expect(ignore.indexOf(`!${FICHIER_DES_MOTS}`)).toBeGreaterThan(ignore.indexOf("research/"));
    expect(fs.readFileSync(path.join(racine, "Dockerfile"), "utf8")).toContain(`COPY ${FICHIER_DES_MOTS} ./${FICHIER_DES_MOTS}`);
  });

  it("n'est importé par aucun fichier du client", () => {
    const fichiers = fs.readdirSync(path.join(racine, "client/src"), { recursive: true, encoding: "utf8" }).filter(f => /\.tsx?$/.test(f));
    expect(fichiers.filter(f => /from ["'][^"']*mots\.json/.test(fs.readFileSync(path.join(racine, "client/src", f), "utf8")))).toEqual([]);
  });
});

describe("chercher", () => {
  /** raison → clés */
  const cles = (q: string) => Object.fromEntries(chercherDesMots(c, q).map(g => [g.raison, g.resultats.map(r => r.mot.cle)]));

  it("oud : l'autre nom de عُود, puis neuf mots pour la même chose", () => {
    const r = cles("oud");
    expect(r["autre graphie ou autre nom"]).toEqual(["ud"]);
    expect(r["autre langue, même chose désignée"]).toHaveLength(9);
    expect(r["autre langue, même chose désignée"]).toEqual(expect.arrayContaining(["chenxiang", "gaharu"]));
  });
  it("沈香 : la forme japonaise, puis l'autre graphie du mot chinois", () => {
    expect(cles("沈香")).toMatchObject({ "forme exacte": ["jinko"], "autre graphie ou autre nom": ["chenxiang"] });
  });
  it("熏籠 : autre graphie de 薰籠 et de 훈롱", () => {
    expect(cles("熏籠")["autre graphie ou autre nom"]).toEqual(["xunlong", "hunrong"]);
  });
  it("حرمل : autre graphie de حَرْمَل, puis la même chose dans d'autres langues", () => {
    const r = cles("حرمل");
    expect(r["autre graphie ou autre nom"]).toEqual(["harmal"]);
    expect(r["autre langue, même chose désignée"]).toEqual(expect.arrayContaining(["isiriq", "adyraspan", "esfand"]));
  });
  it("esfand et chenxiang : par la translittération", () => {
    expect(cles("esfand")["translittération"]).toEqual(["esfand"]);
    expect(cles("chenxiang")["translittération"]).toEqual(["chenxiang"]);
  });
  it("vāsa : trois mots de même forme, séparés", () => {
    const [g] = chercherDesMots(c, "vāsa");
    expect(g.raison).toBe("translittération");
    expect(g.resultats.map(r => [r.mot.cle, r.mot.forme])).toEqual([["vasa1", "वास"], ["vasa2", "वास"], ["vasa3", "वास"]]);
  });
  it("香 : la forme exacte, puis cinq composés", () => {
    expect(cles("香")).toEqual({ "forme exacte": ["xiang"], "composé avec ce caractère": ["chenxiang", "jinko", "ruxiang", "xunluxiang", "muxiang"] });
  });

  it("un mot ne paraît qu'une fois, et les raisons gardent leur ordre", () => {
    for (const q of ["oud", "沈香", "香", "熏籠", "عود", "حرمل", "esfand", "vāsa", "fumer", "oliban", "encens", "harmal"]) {
      const g = chercherDesMots(c, q);
      const tous = g.flatMap(x => x.resultats.map(r => r.mot.cle));
      expect(tous.length, q).toBeGreaterThan(0);
      expect(new Set(tous).size, q).toBe(tous.length);
      const rangs = g.map(x => RAISONS.indexOf(x.raison));
      expect(rangs, q).toEqual([...rangs].sort((a, b) => a - b));
    }
  });
  it("une demande vide, des signes seuls, du HTML ou une expression régulière : rien, sans erreur", () => {
    for (const q of ["", "   ", "()", "-", "1", "\u0301", "<script>alert(1)</script>", "<b>oud</b>", ".*", "(((", "\\"]) expect(chercherDesMots(c, q), q).toEqual([]);
  });
  it("80 caractères passent, 81 sont refusés", async () => {
    await expect(appel.chercher({ q: "a".repeat(80) })).resolves.toEqual([]);
    await expect(appel.chercher({ q: "a".repeat(81) })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});

describe("la fiche d'un mot", () => {
  it("薰 : huit sens, la définition d'origine à côté de la glose, les liens dans les deux sens", () => {
    const f = lireUnMot(c, "xun")!;
    expect(f.sens).toHaveLength(8);
    expect(f.sens.filter(s => s.original)).toHaveLength(7);
    for (const s of f.sens) expect(s.original).toBe(brut().termes.find((t: any) => t.cle === "xun").sens.find((x: any) => x.definition === s.definition).original ?? null);
    expect(f.liens.map(l => [l.sens, l.statut, "mot" in l.autre ? l.autre.mot.cle : l.autre.forme])).toEqual([
      ["sortant", "rapprochement", "vasita"],
      ["sortant", "rapprochement", "parfumer"],
      ["entrant", "constaté", "xunxi"],
    ]);
  });
  it("huit définitions d'origine ne sont que des extraits, et le disent", () => {
    const extraits = c.termes.flatMap(t => lireUnMot(c, t.cle)!.sens.filter(s => s.originalExtrait).map(s => [t.cle, !!s.original]));
    expect(extraits).toEqual(["chenxiang", "chenxiang", "ruxiang", "ruxiang", "xun", "xunlong", "muxiang", "muxiang"].map(cle => [cle, true]));
  });
  it("chaque mot se lit, et chaque source citée est donnée une fois", () => {
    for (const t of c.termes) {
      const f = lireUnMot(c, t.cle)!;
      const citees = [...f.sens, ...f.formes, ...f.passages, ...f.liens, ...f.mesures].map(x => x.source);
      expect(new Set(f.sources.map(s => s.id)), t.cle).toEqual(new Set(citees));
      expect(f.sources.length, t.cle).toBe(new Set(citees).size);
      expect(f.relecture.etat, t.cle).toBe("non relu");
    }
  });
  it("un bout de lien hors du corpus garde sa précision", () => {
    expect(horsCorpus("(tamoul) akil")).toEqual({ precision: "tamoul", forme: "akil" });
    expect(horsCorpus("akil")).toBeNull();
  });
  it("une traduction proposée se dit toujours à relire ; un traducteur est nommé", () => {
    expect(["proposée", "proposée, à relire", "D. T. Suzuki, 1900"].map(direLaTraduction)).toEqual(["traduction proposée, à relire", "traduction proposée, à relire", "traduction de D. T. Suzuki, 1900"]);
  });
  it("mène à la fiche du site ; pas à une plante masquée, ni sans la base", async () => {
    expect(plantesDuMot(c, "harmal")).toEqual([2280002]);
    const adresses = async () => (await appel.lire({ cle: "harmal" })).sens.map(s => s.designe?.adresse);
    masquees = () => new Set();
    expect(await adresses()).toEqual(["/plantes/2280002", null, null]);
    masquees = () => new Set([2280002]);
    expect(await adresses()).toEqual([null, null, null]);
    masquees = () => {
      throw new Error("base injoignable");
    };
    expect(await adresses()).toEqual([null, null, null]);
    masquees = () => new Set();
    expect(lireUnMot(c, "ud")!.sens.find(s => s.designe)!.designe!.adresse).toBe("/matieres-premieres/120183");
  });
  it("un mot absent : NOT_FOUND", async () => {
    await expect(appel.lire({ cle: "licorne" })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("les noms d'une fiche plante", () => {
  it("Peganum harmala (2280002) : dix noms ; حَرْمَل désigne aussi Rhazya stricta", async () => {
    const noms = await appel.deLObjet({ type: "plante", id: 2280002 });
    expect(noms).toHaveLength(10);
    expect(noms.find(n => n.cle === "harmal")).toMatchObject({ forme: "حَرْمَل", designeAussi: ["Rhazya stricta"] });
    expect(noms.find(n => n.cle === "isiriq")!.designeAussi).toEqual([]);
  });
  it("une fiche sans mot : rien ; une plante masquée : NOT_FOUND ; le type compte", async () => {
    expect(motsDeLObjet(c, "plante", 1)).toEqual([]);
    expect(motsDeLObjet(c, "plante", 120183)).toEqual([]);
    expect(motsDeLObjet(c, "matière", 120183).length).toBeGreaterThan(0);
    masquees = () => new Set([2280002]);
    await expect(appel.deLObjet({ type: "plante", id: 2280002 })).rejects.toMatchObject({ code: "NOT_FOUND" });
    masquees = () => new Set();
  });
});
