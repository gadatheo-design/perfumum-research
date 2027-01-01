/**
 * Lot S2 : les deux recherches générales, une seule règle, sur la base de test. Fiches inventées,
 * retirées à la fin.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { oublierLesColonnes } from "./db/colonnesFouillees";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { cache } from "./cache";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { cloner } from "./test-support/nettoyageLignes";

/** Combien de fois une connexion à la base a été demandée. */
let connexions = 0;
vi.mock("./db/mysqlPool", async original => {
  const vrai = await original<typeof import("./db/mysqlPool")>();
  return { ...vrai, withMysqlConnection: (f: Parameters<typeof vrai.withMysqlConnection>[0]) => (connexions++, vrai.withMysqlConnection(f)) };
});
let sansCorpus = false;
vi.mock("./lexique/corpus", async original => {
  const vrai = await original<typeof import("./lexique/corpus")>();
  return { ...vrai, corpusDesMots: () => (sansCorpus ? { corpus: null, message: "absent" } : vrai.corpusDesMots()) };
});

const BASE = 9_740_000;
const FIN = BASE + 99;
const TABLES = ["molecules", "plants", "recettes"] as const;
const contexte = (user?: TrpcContext["user"]) => ({ ...createPublicContext(), ...(user ? { user } : {}) });
const visiteur = appRouter.createCaller(contexte()).search;
const admin = appRouter.createCaller(contexte({ id: 1, openId: "s2-admin", name: "Admin", role: "admin" } as TrpcContext["user"])).search;
/** Vingt par type dans les deux recherches : la globale rend limite/9 par type. */
const globale = (query: string, qui = visiteur) => qui.global({ query, limit: 180 });
const noms = (l: Array<{ name: string }>) => l.map(x => x.name);

const nettoyer = () =>
  withMysqlConnection(async conn => {
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", [BASE, FIN]);
    for (const table of TABLES) await conn.query(`DELETE FROM \`${table}\` WHERE id BETWEEN ? AND ?`, [BASE, FIN]);
  });

beforeAll(async () => {
  const nom = decodeURIComponent(new URL(process.env.DATABASE_URL ?? "mysql://x/x").pathname.replace(/^\//, ""));
  if (!/_test$/.test(nom)) throw new Error(`Refus : « ${nom} » n'est pas une base de test.`);
  await nettoyer();
  const vide = {
    molecules: { name_en: null, iupac_name: null, cas_number: null, pubchem_synonyms: null, family: null, olfactiveProfile: null },
    plants: { latin_name: null, synonyms: null, family: null },
    recettes: { description: null, formula: null },
  };
  const fiches: Record<(typeof TABLES)[number], Array<Record<string, unknown>>> = {
    molecules: [
      { name: "Goudron de bouleau", olfactiveProfile: "poudré" },
      { name: "Oudinol", pubchem_synonyms: '["Poudrane"]' },
      { name: "Zorbinol", pubchem_synonyms: '["Poudrane fictif", "Huile d’oud inventée", "Glorbane"]' },
      { name: "Glorbanal", name_en: "Rose zorbal", family: "Bois inventé" },
      { name: "Thébaïde inventée", iupac_name: "glorb-2-ène" },
      { name: "The zorbal", olfactiveProfile: "the smell of rose and lavande" },
      { name: "Rosinol", cas_number: "99999-99-9" },
      ...Array.from({ length: 23 }, (_, n) => ({ name: `Santal glorbique ${23 - n}` })),
    ],
    plants: [
      { name: "Poudre de riz" },
      { name: "Oud de Glorbie", latin_name: "Zorbaria fictiva" },
      { name: "Lavande glorbique" },
      { name: "Rue d'essai", latin_name: "Pegazorbum fictum", family: "Zorbacées" },
      { name: "Plante muette", synonyms: '["Santalum zorbale", "Rosa glorbica"]' },
    ],
    recettes: [
      { name: "Recette au linge", description: "un linge lavé, sans oud" },
      { name: "Goudron et poudre", formula: "bois de santal 3 %" },
      { name: "Eau de rose d'essai", description: "lavande" },
    ],
  };
  await withMysqlConnection(async conn => {
    for (const table of TABLES) for (const [i, fiche] of fiches[table].entries()) await cloner(conn, table, { id: BASE + 1 + i, ...vide[table], ...fiche });
  });
}, 60_000);

const frais = () => {
  oublierLesColonnes();
  cache.clear();
};
beforeEach(frais);

afterAll(async () => {
  await nettoyer();
  await closeAllPools().catch(() => undefined);
});

describe("l'en-tête compare des mots", () => {
  it("« oud » : ni goudron ni poudre, l'oud en tête, et le total compte les résultats", async () => {
    const r = await visiteur.rapide({ query: "oud" });
    expect(noms(r.molecules.items)).toEqual(["Oudinol", "Zorbinol"]);
    expect(noms(r.plants.items)).toEqual(["Oud de Glorbie"]);
    expect(noms(r.recettes.items)).toEqual(["Recette au linge"]);
    expect([r.molecules.total, r.plants.total, r.recettes.total]).toEqual([2, 1, 1]);
  });
  it("« thé » : le début de « Thébaïde », pas l'article « the »", async () => {
    expect(noms((await visiteur.rapide({ query: "thé" })).molecules.items)).toEqual(["Thébaïde inventée"]);
  });
  it("« lav » : le début du nom, pas un mot de la description", async () => {
    for (const r of [await visiteur.rapide({ query: "lav" }), await globale("lav")]) {
      const liste = (x: any) => noms(Array.isArray(x) ? x : x.items);
      expect(liste(r.plants)).toEqual(["Lavande glorbique"]);
      expect(liste(r.recettes)).toEqual([]);
      expect(liste(r.molecules)).toEqual([]);
    }
  });
  it("« peg » : le nom latin d'une plante", async () => {
    const [p] = (await visiteur.rapide({ query: "peg" })).plants.items;
    expect(p).toMatchObject({ name: "Rue d'essai", raison: { champ: "nom latin" } });
  });
  it("vingt par type, le total au-delà, dans l'ordre naturel", async () => {
    const r = (await visiteur.rapide({ query: "santal" })).molecules;
    expect(noms(r.items)).toEqual(Array.from({ length: 20 }, (_, n) => `Santal glorbique ${n + 1}`));
    expect(r.total).toBe(23);
  });
});

describe("une seule règle pour les deux recherches", () => {
  it.each(["oud", "rose", "thé", "lav", "lavande", "bois", "santal", "bois de santal", "glorb", "zorbal", "peg", "99999-99-9", "or"])(
    "« %s » : mêmes lignes aux rangs 1 à 5, même ordre",
    async query => {
      const [rapide, g] = [await visiteur.rapide({ query }), await globale(query)];
      for (const type of TABLES) {
        const scores = g[type].map(x => x.relevanceScore!);
        expect(scores, `${type} : les termes du dictionnaire viennent après`).toEqual([...scores].sort((a, b) => b - a));
        expect(g[type].filter(x => x.relevanceScore! >= 85).map(x => [x.id, x.raison ?? null]), type).toEqual(rapide[type].items.map(x => [x.id, x.raison]));
      }
    }
  );
  it("la globale ajoute ce qu'un terme du dictionnaire apporte, et nomme ce terme", async () => {
    const g = await globale("rose");
    const plante = g.plants.find(p => p.name === "Plante muette")!;
    expect(plante.relevanceScore).toBeLessThanOrEqual(80);
    expect(plante.raison).toEqual({ champ: "synonyme", synonyme: "Rosa glorbica", terme: "rosa" });
    expect(noms((await visiteur.rapide({ query: "rose" })).plants.items)).not.toContain("Plante muette");
  });
});

describe("un résultat dit pourquoi il est là", () => {
  it("le synonyme PubChem qui porte le mot, tel qu'il est écrit, dans les deux recherches", async () => {
    const raison = { champ: "synonyme", synonyme: "Huile d’oud inventée" };
    expect((await visiteur.rapide({ query: "oud" })).molecules.items[1]).toMatchObject({ name: "Zorbinol", raison });
    expect((await globale("oud")).molecules.find(m => m.name === "Zorbinol")).toMatchObject({ raison });
  });
  it.each([
    ["Rose zorbal", "molecules", "Glorbanal", "nom anglais"],
    ["99999-99-9", "molecules", "Rosinol", "numéro CAS"],
    ["glorb-2-ène", "molecules", "Thébaïde inventée", "nom IUPAC"],
    ["smell", "molecules", "The zorbal", "profil olfactif"],
    ["bois inventé", "molecules", "Glorbanal", "famille"],
    ["linge", "recettes", "Recette au linge", null],
    ["lavé", "recettes", "Recette au linge", "description"],
    ["bois de santal", "recettes", "Goudron et poudre", "formule"],
    ["zorbacées", "plants", "Rue d'essai", "famille"],
  ] as const)("« %s » (%s) : %s, %s", async (query, type, nom, champ) => {
    const attendu = champ ? { champ } : null;
    expect((await visiteur.rapide({ query }))[type].items.find(x => x.name === nom)?.raison).toEqual(attendu);
    expect((await globale(query))[type].find(x => x.name === nom)?.raison ?? null).toEqual(attendu);
  });
});

describe("la mémoire des colonnes", () => {
  it("deux saisies de suite ne lisent la base qu'une fois ; elle est relue après une minute", async () => {
    await visiteur.rapide({ query: "oud" });
    await withMysqlConnection(conn => conn.query("UPDATE plants SET name = 'Oud renommé' WHERE id = ?", [BASE + 2]));
    vi.useFakeTimers({ toFake: ["Date"], now: Date.now() });
    try {
      expect(noms((await visiteur.rapide({ query: "oud" })).plants.items)).toEqual(["Oud de Glorbie"]);
      expect(noms((await visiteur.rapide({ query: "glorbie" })).plants.items)).toEqual(["Oud de Glorbie"]);
      vi.setSystemTime(Date.now() + 61_000);
      expect(noms((await visiteur.rapide({ query: "oud" })).plants.items)).toEqual(["Oud renommé"]);
    } finally {
      vi.useRealTimers();
      await withMysqlConnection(conn => conn.query("UPDATE plants SET name = 'Oud de Glorbie' WHERE id = ?", [BASE + 2]));
    }
  });
  it("fraîche, elle répond sans une seule requête", async () => {
    await visiteur.rapide({ query: "oud" });
    const avant = connexions;
    for (const query of ["glorbie", "isiriq", "santal"]) await visiteur.rapide({ query });
    expect(connexions).toBe(avant);
    oublierLesColonnes();
    await visiteur.rapide({ query: "glorbie" });
    expect(connexions).toBeGreaterThan(avant);
  });
  it("une plante masquée n'est pas rendue ni comptée pour un visiteur, et l'est pour un administrateur", async () => {
    await withMysqlConnection(conn => conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai S2', 'essai')", [BASE + 2]));
    try {
      expect((await visiteur.rapide({ query: "glorbie" })).plants).toEqual({ items: [], total: 0 });
      expect((await admin.rapide({ query: "glorbie" })).plants).toMatchObject({ total: 1 });
      expect((await globale("glorbie")).plants).toEqual([]);
      expect(noms((await globale("glorbie", admin)).plants)).toEqual(["Oud de Glorbie"]);
    } finally {
      await withMysqlConnection(conn => conn.query("DELETE FROM plantes_masquees WHERE plant_id = ?", [BASE + 2]));
    }
  });
});

describe("le groupe « Mots »", () => {
  it("isiriq : dans les deux recherches, avec la langue et le lien", async () => {
    const attendu = { cle: "isiriq", raison: "forme exacte", adresse: "/mots/isiriq", langue: expect.objectContaining({ nom: expect.any(String) }) };
    const rapide = await visiteur.rapide({ query: "isiriq" });
    expect(rapide.mots.items[0]).toMatchObject(attendu);
    expect(rapide.mots.items.length).toBeLessThanOrEqual(5);
    const g = await globale("isiriq");
    expect(g.mots[0]).toMatchObject(attendu);
    expect(g.total).toBe(Object.values(g).reduce<number>((n, v) => n + (Array.isArray(v) ? v.length : 0), 0));
  });
  it("sans corpus, les autres groupes sont rendus", async () => {
    sansCorpus = true;
    try {
      const rapide = await visiteur.rapide({ query: "oud" });
      expect(rapide.mots).toEqual({ items: [], total: 0 });
      expect(rapide.plants.total).toBe(1);
      const g = await globale("oud");
      expect(g.mots).toEqual([]);
      expect(g.plants).toHaveLength(1);
    } finally {
      sansCorpus = false;
    }
  });
});
