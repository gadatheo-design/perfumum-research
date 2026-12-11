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
