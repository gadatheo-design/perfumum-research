/**
 * Lot S2, sans base : trois lettres pendant la frappe, le champ qui porte le mot, la mémoire d'une minute,
 * un mot d'un nom composé, l'apostrophe d'une définition, la page autonome, les pages de l'en-tête.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { classeur, compte } from "../shared/comparerLesMots";
import { RAISONS, RAISONS_DE_LA_RECHERCHE, RAISONS_PAR_L_ECRITURE } from "../shared/lexique";
import { direLaRaison } from "../shared/raisonDuResultat";
import { pagesTrouvees } from "../client/src/lib/pagesDeLaRecherche";
import { garderEnMemoire } from "./db/colonnesFouillees";
import { chercherDesMots } from "./lexique/chercher";
import { corpusDesMots, type Corpus } from "./lexique/corpus";
import { motsDeLaRecherche } from "./lexique/motsDeLaRecherche";

const c = corpusDesMots().corpus!;
const parRaison = (q: string, corpus = c) => Object.fromEntries(chercherDesMots(corpus, q).map(g => [g.raison, g.resultats.map(r => r.mot.cle)]));
const raisonDe = (q: string, cle: string) => chercherDesMots(c, q).find(g => g.resultats.some(r => r.mot.cle === cle))?.raison;
/** Les mots qui comptent des noms composés : deux mots au moins, séparés par une espace ou un trait d'union. */
const motsDesNomsComposes = (translitterations: boolean) =>
  c.termes.flatMap(t =>
    [t.forme, ...t.formes.map(f => f.graphie), ...(translitterations ? (t.translitteration?.split("/") ?? []) : [])].flatMap(nom => {
      const mots = nom.split(/[\s-]+/).filter(compte);
      return mots.length > 1 || (translitterations && /\s/.test(nom.trim())) ? mots.map(mot => ({ mot, cle: t.cle })) : [];
    })
  );

describe("trois lettres : le début d'un mot du nom, et du nom seulement", () => {
  const rang = (q: string, champs: string[], noms?: number) => classeur(q, [])(champs, noms).rang;
  it.each([
    ["lav", ["Lavande aspic"], 3],
    ["LAV", ["Huile de lavande"], 3],
    ["lav", ["Fiche", "linge lavé"], 99],
    ["lav", ["Esclave"], 99],
    ["pin", ["Pin sylvestre"], 2],
    ["pin", ["α-Pinène"], 3],
    ["thé", ["Théobromine"], 3],
    ["thé", ["The smell of rain"], 99],
    ["thé", ["Therapie"], 99],
    ["or", ["Origan"], 99],
    ["a b", ["A bois"], 99],
  ] as const)("« %s » dans %j : rang %i", (q, champs, attendu) => expect(rang(q, [...champs])).toBe(attendu));
  it("le nom latin d'une plante compte aussi, au rang 5 ; sa famille, non", () => {
    expect(rang("peg", ["Rue sauvage", "Peganum harmala", "Nitrariaceae"], 2)).toBe(5);
    expect(rang("peg", ["Rue sauvage", "Peganum harmala"])).toBe(99);
    expect(rang("nit", ["Rue sauvage", "Peganum harmala", "Nitrariaceae"], 2)).toBe(99);
  });
  it("un terme du dictionnaire de trois lettres n'y a pas droit", () => {
    expect(classeur("zorbe", ["zorbe", "lav"])(["Lavande"]).rang).toBe(99);
  });
  it("le classement dit quel champ porte le mot", () => {
    expect(classeur("oud", ["oud", "agarwood"])(["Zorbal", "goudron", "note d'oud", "oud"])).toMatchObject({ rang: 4, champ: 2 });
    expect(classeur("oud", ["oud", "agarwood"])(["Zorbal", null, "agarwood oil"])).toEqual({ rang: 7, champ: 2, terme: "agarwood" });
    expect(classeur("oud", [])(["L'oud"])).toMatchObject({ rang: 2, champ: 0 });
  });
});

describe("la raison d'un résultat", () => {
  it("nomme le champ, le synonyme, et le terme du dictionnaire", () => {
    expect(direLaRaison({ champ: "nom anglais" })).toBe("nom anglais");
    expect(direLaRaison({ champ: "synonyme", synonyme: "Licaréol" })).toBe("synonyme : Licaréol");
    expect(direLaRaison({ champ: "nom", terme: "agarwood" })).toBe("par le terme « agarwood »");
    expect(direLaRaison({ champ: "profil olfactif", terme: "agarwood" })).toBe("par le terme « agarwood » (profil olfactif)");
  });
});

describe("la mémoire des colonnes", () => {
  it("lit une fois par minute au plus, et une fois pour deux demandes simultanées", async () => {
    let heure = 0;
    const lire = vi.fn(async () => lire.mock.calls.length);
    const m = garderEnMemoire(lire, 60_000, () => heure);
    expect(await Promise.all([m.lire(), m.lire()])).toEqual([1, 1]);
    heure = 59_999;
    expect(await m.lire()).toBe(1);
    heure = 60_000;
    expect(await m.lire()).toBe(2);
    m.oublier();
    expect(await m.lire()).toBe(3);
  });
  it("une lecture en échec n'est pas gardée", async () => {
    let panne = true;
    const m = garderEnMemoire(async () => {
      if (panne) throw new Error("base injoignable");
      return "lu";
    }, 60_000);
    await expect(m.lire()).rejects.toThrow("injoignable");
    panne = false;
    expect(await m.lire()).toBe("lu");
  });
});

describe("/mots : un mot d'un nom composé retrouve son terme", () => {
  it("dix raisons ; la nouvelle entre « translittération » et « composé avec ce caractère »", () => {
    expect(RAISONS).toHaveLength(10);
    expect(RAISONS.slice(4, 7)).toEqual(["translittération", "mot d'un nom composé", "composé avec ce caractère"]);
    expect(RAISONS_PAR_L_ECRITURE).toEqual(RAISONS.slice(0, 7));
    expect(RAISONS_DE_LA_RECHERCHE).toEqual(RAISONS.slice(0, 6));
  });
  it("les 25 mots des noms composés, et les 32 avec les translittérations, retrouvent tous leur terme", () => {
    expect(motsDesNomsComposes(false)).toHaveLength(25);
    const tous = motsDesNomsComposes(true);
    expect(tous).toHaveLength(32);
    for (const { mot, cle } of tous) expect(RAISONS_DE_LA_RECHERCHE, `${mot} → ${cle}`).toContain(raisonDe(mot, cle));
  });
  it("« rue », « syrie », « tutatish » ; la précision nomme le nom et son type", () => {
    for (const q of ["rue", "syrie", "Syrie", "rue Syrie", "syrie rue"]) expect(parRaison(q)["mot d'un nom composé"], q).toEqual(["ruesyrie"]);
    expect(raisonDe("tutatish", "tutatish")).toBe("mot d'un nom composé");
    const precision = (q: string) => chercherDesMots(c, q).find(g => g.raison === "mot d'un nom composé")!.resultats[0].precision;
    expect(precision("syrie")).toBe("rue de Syrie : forme du mot");
    expect(precision("sauvage")).toBe("rue sauvage : autre nom");
    expect(precision("xiang")).toBe("xūnlù xiāng : translittération");
  });
  it("deux mots de deux noms différents, un mot-outil seul : rien", () => {
    expect(parRaison("sauvage syrie")["mot d'un nom composé"]).toBeUndefined();
    expect(parRaison("de")["mot d'un nom composé"]).toBeUndefined();
  });
  it("un nom entier garde sa raison, un nom simple n'est pas un nom composé", () => {
    expect(raisonDe("rue de Syrie", "ruesyrie")).toBe("forme exacte");
    expect(raisonDe("vāsa", "vasa1")).toBe("translittération");
    for (const q of ["香", "沈香", "harmals", "vāsas"]) expect(parRaison(q)["mot d'un nom composé"], q).toBeUndefined();
  });
});

describe("/mots : l'apostrophe sépare les mots d'une définition", () => {
  it("« agar » trouve douze termes, « encens » onze (huit avant le lot)", () => {
    expect(parRaison("agar")["mot de la définition"]).toHaveLength(12);
    expect(parRaison("encens")["mot de la définition"]).toHaveLength(11);
  });
  it("chaque terme ne paraît qu'une fois", () => {
    for (const q of ["agar", "encens", "rue", "syrie", "oud", "bois d'agar", "bois d’agar", ...motsDesNomsComposes(true).map(m => m.mot)]) {
      const cles = Object.values(parRaison(q)).flat();
      expect(new Set(cles).size, q).toBe(cles.length);
    }
  });
});

describe("la page autonome porte les mêmes règles", () => {
  const html = fs.readFileSync(path.resolve(import.meta.dirname, "..", "research/mots/index.html"), "utf8");
  const corpus = JSON.parse(html.match(/^const C=(\{.*\});?$/m)![1]) as Corpus;
  const code = html.slice(html.indexOf("const VAR="), html.indexOf("function vueChercher"));
  const chercher = new Function("C", "T", "E", `${code};return chercher`)(
    corpus,
    Object.fromEntries(corpus.termes.map(t => [t.cle, t])),
    Object.fromEntries(corpus.entites.map(e => [e.id, e]))
  ) as (q: string) => Record<string, Array<[{ cle: string }, string]>>;
  const mots = new Set([
    ...corpus.termes.flatMap(t => [t.forme, t.translitteration ?? "", ...t.formes.map(f => f.graphie), ...t.sens.flatMap(s => s.definition.split(/[\s,;:()«»]+/))]),
    ...motsDesNomsComposes(true).map(m => m.mot),
    ...["bois d'agar", "bois d’agar", "roses", "thé", "the", "de", "rue Syrie", "沉", "(((", ".*", "", "  ", "ʿūd", "boisée"],
  ]);
  it("mêmes raisons, mêmes mots, mêmes précisions, dans le même ordre, pour tous les mots du corpus", () => {
    expect(mots.size).toBeGreaterThan(300);
    for (const q of mots) {
      const ici = Object.entries(chercher(q.trim())).map(([raison, l]) => [raison.toLowerCase(), l.map(([t, p]) => [t.cle, p || null])]);
      expect(ici, q).toEqual(chercherDesMots(corpus, q).map(g => [g.raison, g.resultats.map(r => [r.mot.cle, r.precision])]));
    }
  });
});

describe("les mots du corpus dans la recherche générale", () => {
  it("isiriq : la forme, la langue, ce qu'il désigne, la raison, le lien", () => {
    const { items, total } = motsDeLaRecherche("isiriq", 5, new Set());
    expect(items[0]).toMatchObject({ cle: "isiriq", forme: "isiriq", ecriture: "Latn", raison: "forme exacte", adresse: "/mots/isiriq" });
    expect(items[0].langue.nom).toBeTruthy();
    expect(items[0].designe.length).toBeGreaterThan(0);
    expect(items.map(m => m.cle)).toContain("tutatish");
    expect(total).toBe(items.length);
  });
  it.each(["حرمل", "沉香", "عود", "rue", "syrie", "oud"])("%s : trouvé par son écriture", q => expect(motsDeLaRecherche(q, 5, new Set()).total).toBeGreaterThan(0));
  it("ni raison dérivée, ni définition", () => {
    for (const q of ["oud", "香", "agar", "encens"]) for (const m of motsDeLaRecherche(q, 50, new Set()).items) expect(RAISONS_DE_LA_RECHERCHE, `${q} → ${m.cle}`).toContain(m.raison);
    expect(motsDeLaRecherche("香", 50, new Set()).items.map(m => m.cle)).toEqual(["xiang"]);
  });
  it("la limite coupe, le total reste", () => {
    const r = motsDeLaRecherche("vāsa", 2, new Set());
    expect([r.items.length, r.total]).toEqual([2, 3]);
  });
  it("une plante masquée n'est pas nommée", () => {
    const noms = (masquees: number[]) => motsDeLaRecherche("isiriq", 1, new Set(masquees)).items[0].designe;
    expect(noms([])).toContain("Peganum harmala");
    expect(noms([2280002])).not.toContain("Peganum harmala");
  });
  it("sans corpus : rien, sans erreur", () => expect(motsDeLaRecherche("isiriq", 5, new Set(), null)).toEqual({ items: [], total: 0 }));
});

describe("les pages du site, dans l'en-tête", () => {
  const titres = (q: string) => pagesTrouvees(q).map(p => p.path);
  it("par un mot du titre ou un mot-clé, jamais par le milieu d'un mot", () => {
    expect(titres("terpene")).toEqual(["/comparateur-terpenes", "/profils-terpeniques"]);
    expect(titres("graphe")).toEqual(["/graphe-molecules-recettes"]);
    expect(titres("rap")).toEqual([]);
    expect(titres("paraison")).toEqual([]);
    expect(titres("")).toEqual([]);
  });
});
