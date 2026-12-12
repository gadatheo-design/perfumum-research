/**
 * Injection SQL dans `bibliography.importFromPubMed` (relevée pendant
 * l'inventaire du lot L, section 6, point 1).
 *
 * La procédure demande une simple session. Son entrée `pmid` était un texte
 * libre, collé tel quel dans une requête passée à `sql.raw` quand aucun DOI
 * n'est fourni :
 *
 *   SELECT id FROM bibliography_entries WHERE notes LIKE '%PMID:${pmid}%' LIMIT 1
 *
 * Une apostrophe dans `pmid` sortait de la chaîne : tout compte connecté
 * pouvait écrire du SQL. Ce test appelle la procédure sur une connexion
 * remplacée, qui garde chaque requête envoyée, et vérifie :
 *   - qu'un PMID qui n'est pas fait de chiffres est refusé avant toute requête ;
 *   - qu'aucune valeur venue de l'entrée (PMID, DOI, identifiants) n'est
 *     écrite dans le texte d'une requête : elle part en paramètre lié.
 *
 * Sans base.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { MySqlDialect } from "drizzle-orm/mysql-core";
import type { SQL } from "drizzle-orm";

const sent: { sql: string; params: unknown[] }[] = [];
const dialect = new MySqlDialect();

/** Connexion remplacée : rend la requête en texte + paramètres, et la garde. */
const fakeConnection = {
  execute: vi.fn(async (query: SQL) => {
    const rendered = dialect.sqlToQuery(query);
    sent.push({ sql: rendered.sql, params: rendered.params });
    // Aucune ligne existante : la procédure crée la référence puis le lien.
    return [[], []];
  }),
};

vi.mock("./db", async importOriginal => ({
  ...(await importOriginal<typeof import("./db")>()),
  getDb: vi.fn(async () => fakeConnection),
  createBibliographyEntry: vi.fn(async () => ({ id: 4242 })),
}));

// Lot L2 : les lectures publiques écartent les fiches masquées. Leur liste se lit
// d'ordinaire en base ; ici elle est vide, sauf dans le test qui la remplit.
const masquees = vi.hoisted(() => ({ ids: [] as number[] }));
vi.mock("./db/fichesMasquees", async importOriginal => {
  const original = await importOriginal<typeof import("./db/fichesMasquees")>();
  return {
    ...original,
    idsDesFichesMasquees: vi.fn(async () => [...masquees.ids]),
    fichesMasquees: vi.fn(async () => new Set(masquees.ids)),
    estMasquee: vi.fn(async (id: unknown) => masquees.ids.includes(Number(id))),
  };
});

import * as db from "./db";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { createPublicContext } from "./test-support/appel-procedures";

/** Un compte ordinaire : une session, sans rôle d'administrateur. */
function createUserContext(): TrpcContext {
  return {
    ...createPublicContext(),
    user: {
      id: 7,
      openId: "compte-ordinaire",
      email: "compte@example.test",
      name: "Compte ordinaire",
      loginMethod: "local",
      role: "user",
      createdAt: new Date(),
      updatedAt: new Date(),
      lastSignedIn: new Date(),
    },
  } as TrpcContext;
}

const caller = appRouter.createCaller(createUserContext());
type Input = Parameters<typeof caller.bibliography.importFromPubMed>[0];

const base: Input = {
  pmid: "12345678",
  title: "Linalool and the scent of lavender",
  url: "https://pubmed.ncbi.nlm.nih.gov/12345678/",
};

/** Code du refus, ou « aucun » si l'appel aboutit. */
async function refusal(input: Input): Promise<string> {
  try {
    await caller.bibliography.importFromPubMed(input);
    return "aucun";
  } catch (error) {
    return (error as { code?: string }).code ?? String(error);
  }
}

beforeEach(() => {
  sent.length = 0;
  fakeConnection.execute.mockClear();
  vi.mocked(db.createBibliographyEntry).mockClear();
});

describe("bibliography.importFromPubMed : un PMID n'est fait que de chiffres", () => {
  const injections = [
    "1' OR '1'='1",
    "1%' UNION SELECT password FROM users -- ",
    "1'; DROP TABLE bibliography_entries; -- ",
    "12345678\\",
    "abc",
    "",
    " 123",
    "123 ",
  ];

  it.each(injections)("%j : refusé, et rien n'est envoyé à la base", async pmid => {
    expect(await refusal({ ...base, pmid })).toBe("BAD_REQUEST");
    expect(fakeConnection.execute).not.toHaveBeenCalled();
    expect(db.createBibliographyEntry).not.toHaveBeenCalled();
  });

  it("le PMID que le site envoie (String d'un nombre) passe", async () => {
    expect(await refusal({ ...base, pmid: "38012345" })).toBe("aucun");
  });
});

describe("bibliography.importFromPubMed : les valeurs de l'entrée partent en paramètres liés", () => {
  it("sans DOI : le PMID n'est pas écrit dans le texte de la requête", async () => {
    await caller.bibliography.importFromPubMed({ ...base });
    const lookup = sent[0];
    expect(lookup.sql).toMatch(/FROM bibliography_entries WHERE notes LIKE \?/);
    expect(lookup.sql).not.toContain("12345678");
    expect(lookup.params).toEqual(["%PMID:12345678%"]);
  });

  it("avec un DOI portant guillemets et SQL : le DOI n'est pas écrit dans le texte de la requête", async () => {
    const doi = `10.1000/x"; DROP TABLE bibliography_entries; -- ' OR 1=1`;
    await caller.bibliography.importFromPubMed({ ...base, doi });
    const lookup = sent[0];
    expect(lookup.sql).toMatch(/FROM bibliography_entries WHERE doi = \?/);
    expect(lookup.sql).not.toContain("DROP TABLE");
    expect(lookup.params).toEqual([doi]);
  });

  it("le lien à une molécule : identifiants liés, pas écrits", async () => {
    await caller.bibliography.importFromPubMed({ ...base, moleculeId: 9876 });
    // Recherche de la référence, recherche du lien, insertion du lien.
    expect(sent).toHaveLength(3);
    for (const query of sent.slice(1)) {
      expect(query.sql).not.toContain("9876");
      expect(query.sql).not.toContain("4242");
      expect(query.params).toEqual(expect.arrayContaining([4242, 9876]));
    }
  });

  it("un identifiant de molécule qui n'est pas un entier positif est refusé", async () => {
    expect(await refusal({ ...base, moleculeId: 1.5 })).toBe("BAD_REQUEST");
    expect(await refusal({ ...base, moleculeId: -3 })).toBe("BAD_REQUEST");
    expect(fakeConnection.execute).not.toHaveBeenCalled();
  });
});

/** Un administrateur : les procédures `linkTo*` et `getByRecette` le demandent. */
function createAdminContext(): TrpcContext {
  const context = createUserContext();
  return { ...context, user: { ...context.user!, role: "admin" } };
}

describe("les autres requêtes du routeur : valeurs de l'entrée en paramètres liés", () => {
  const admin = appRouter.createCaller(createAdminContext());
  const visitor = appRouter.createCaller(createPublicContext());

  // JSON.stringify ne protège pas : sous NO_BACKSLASH_ESCAPES, `\"` ferme la chaîne.
  const notes = `x\\"), (1, 'molecule', 1, 'x', 1, 'x', NOW()) -- '`;
  const linkType = `chemical"; DROP TABLE bibliography_entity_links; -- `;

  it.each([
    ["linkToMolecule", { bibliographyId: 4242, moleculeId: 9876, linkType, notes }],
    ["linkToPlant", { bibliographyId: 4242, plantId: 9876, linkType, notes }],
    ["linkToRecette", { bibliographyId: 4242, recetteId: 9876, linkType, notes }],
    ["linkToTerroir", { bibliographyId: 4242, terroirId: 9876, linkType, notes }],
  ] as const)("%s : ni texte ni identifiant écrits dans la requête", async (name, input) => {
    await (admin.bibliography[name] as (i: unknown) => Promise<unknown>)(input);
    expect(sent).toHaveLength(1);
    const [query] = sent;
    expect(query.sql).toMatch(/^INSERT IGNORE INTO bibliography_entity_links/);
    for (const value of ["DROP TABLE", "NOW()) --", "4242", "9876"]) {
      expect(query.sql).not.toContain(value);
    }
    expect(query.params).toEqual(expect.arrayContaining([4242, 9876, linkType, notes]));
  });

  it.each([
    ["getByMolecule", { moleculeId: 9876 }, visitor],
    ["getByPlant", { plantId: 9876 }, visitor],
    ["getByTerroir", { terroirId: 9876 }, visitor],
    ["getByResearchAxis", { axisId: 9876 }, visitor],
    ["searchOpenAlexForMolecule", { moleculeId: 9876 }, visitor],
    ["getByRecette", { recetteId: 9876 }, admin],
  ] as const)("%s : l'identifiant part en paramètre lié", async (name, input, who) => {
    await (who.bibliography[name] as (i: unknown) => Promise<unknown>)(input);
    expect(sent).toHaveLength(1);
    expect(sent[0].sql).not.toContain("9876");
    expect(sent[0].params).toEqual([9876]);
  });

  it.each([
    ["getByMolecule", { moleculeId: 9876 }],
    ["getByPlant", { plantId: 9876 }],
    ["getByTerroir", { terroirId: 9876 }],
    ["getByResearchAxis", { axisId: 9876 }],
  ] as const)("%s : les fiches masquées sont écartées par des paramètres liés", async (name, input) => {
    masquees.ids = [5551, 5552];
    try {
      await (visitor.bibliography[name] as (i: unknown) => Promise<unknown>)(input);
    } finally {
      masquees.ids = [];
    }
    expect(sent).toHaveLength(1);
    expect(sent[0].sql).toMatch(/NOT IN \(\?, \?\)/);
    for (const value of ["9876", "5551", "5552"]) expect(sent[0].sql).not.toContain(value);
    expect(sent[0].params).toEqual([9876, 5551, 5552]);
  });
});

describe("server/routers/bibliography.ts : aucun sql.raw ne reçoit une valeur", () => {
  /** Arguments de chaque appel `sql.raw(…)` qui contiennent une interpolation `${`. */
  function interpolatedRawCalls(source: string): string[] {
    const found: string[] = [];
    for (const hit of source.matchAll(/sql\.raw\s*\(/g)) {
      let depth = 1;
      let i = (hit.index ?? 0) + hit[0].length;
      const start = i;
      while (i < source.length && depth > 0) {
        if (source[i] === "(") depth++;
        else if (source[i] === ")") depth--;
        i++;
      }
      const argument = source.slice(start, i - 1);
      if (argument.includes("${")) {
        found.push(`ligne ${source.slice(0, hit.index).split("\n").length}`);
      }
    }
    return found;
  }

  it("le détecteur reconnaît la forme fautive et laisse le texte constant", () => {
    expect(interpolatedRawCalls("x.execute(sql.raw(`SELECT ${id}`))")).toEqual(["ligne 1"]);
    expect(interpolatedRawCalls("x.execute(sql.raw('SELECT COUNT(*) FROM t'))")).toEqual([]);
    expect(interpolatedRawCalls("x.execute(sql`SELECT ${id}`)")).toEqual([]);
  });

  it("le routeur n'en contient aucun", async () => {
    const fs = await import("fs");
    const path = await import("path");
    const file = path.resolve(process.cwd(), "server/routers/bibliography.ts");
    expect(interpolatedRawCalls(fs.readFileSync(file, "utf8")), "utiliser le gabarit sql`…` de Drizzle").toEqual([]);
  });
});
