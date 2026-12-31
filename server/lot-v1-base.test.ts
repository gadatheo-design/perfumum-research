/**
 * Lot V1 sur la base de test : la liste, l'écriture (idempotente, archivée), les lectures publiques, la
 * recherche générale, l'export. Termes inventés, joués en séquence ; tout est retiré à la fin.
 */
import express from "express";
import type { AddressInfo } from "node:net";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
// @ts-ignore : voir vocabulaire-ttl.test.ts
import { Parser } from "n3";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { ecrireTsv, COLONNES } from "../deploy/glossaire/commun.mjs";
import { executer as lister } from "../deploy/glossaire/v1-lister.mjs";
import { executer as ecrire } from "../deploy/glossaire/v1-ecrire.mjs";
import { executer as aligner } from "../deploy/glossaire/v1-odeuropa.mjs";
import { registerVocabulaireRoute } from "./exports/vocabulaireTtl";
import { ADRESSE_EXPORT_VOCABULAIRE } from "../shared/concepts";

type Ligne = Record<string, string>;
const TABLES = ["concept_liens", "concept_libelles", "concept_origines", "concepts"];
const G = { zorbalage: 991001, mirvane: 991002 };
const T = { tolque: 991001, zorbalure: 991002 };
const api = () => appRouter.createCaller(createPublicContext()) as any;
const q = (sql: string, p: unknown[] = []) => withMysqlConnection(async c => (await c.query(sql, p))[0] as any[]);
const jouer = (texte: string, appliquer = true) => withMysqlConnection(c => ecrire(c, { texte, appliquer })) as Promise<any>;
const vider = async () => {
  for (const t of TABLES) await q(`DELETE FROM ${t}`);
  await q("DELETE FROM archive_valeurs WHERE origine LIKE 'vocabulaire-V1%'");
  await q("DELETE FROM glossary WHERE id IN (?)", [Object.values(G)]);
  await q("DELETE FROM glossary_terms WHERE id IN (?)", [Object.values(T)]);
  await q("DELETE FROM plants WHERE id = 991001");
};

let lignes: Ligne[];
/** Le fichier de Ted : tout « écarter », sauf ce que `decisions` dit. */
const fichier = (decisions: Record<string, Ligne>) =>
  ecrireTsv(lignes.map(l => ({ ...l, ...(decisions[l.origine] ?? (l.origine.startsWith("glossary:") ? { decision: "écarter" } : {})) })), COLONNES);
const DECISIONS: Record<string, Ligne> = {
  [`glossary:${G.zorbalage}`]: { decision: "garder", cle: "zorbalage", plus_large: "mirvane", synonymes: "ambrillon", associes: "tolque" },
  [`glossary:${G.mirvane}`]: { decision: "garder", cle: "mirvane" },
  [`glossary_terms:${T.tolque}`]: { decision: "garder", cle: "tolque" },
  [`glossary_terms:${T.zorbalure}`]: { decision: "réunir", cle: "zorbalage", definition: "non" },
};

beforeAll(async () => {
  await vider();
  await q("INSERT INTO glossary (id, term, definition, category) VALUES ?", [[[G.zorbalage, "Zorbalage", "Action de zorbaler.", "technique"], [G.mirvane, "Mirvane", "Famille des mirvanes.", "concept"]]]);
  await q("INSERT INTO glossary_terms (id, term, definition, category) VALUES ?", [[[T.tolque, "Tolque", "Un tolque en attente.", "général"], [T.zorbalure, "Zorbalure", "Autre nom.", "général"]]]);
}, 60_000);
afterAll(vider);

describe("sans concept publié", () => {
  it("les lectures rendent « rien » et le glossaire d'avant reste lu", async () => {
    expect(await api().glossary.concepts()).toEqual([]);
    expect(await api().glossary.concept({ cle: "zorbalage" })).toBeNull();
    expect((await api().glossary.list()).map((t: any) => t.term)).toContain("Zorbalage");
    expect((await api().search.global({ query: "zorbalage", limit: 30 })).glossary[0]).toMatchObject({ name: "Zorbalage" });
  });
});

describe("la liste", () => {
  it("une ligne par terme des trois glossaires ; termes (notes de Ted) n'y est pas ; rien n'est écrit", async () => {
    lignes = (await withMysqlConnection(c => lister(c))) as Ligne[];
    const [n] = await q("SELECT (SELECT COUNT(*) FROM glossary) + (SELECT COUNT(*) FROM glossary_terms) + (SELECT COUNT(*) FROM perfumum_glossary) AS n");
    expect(lignes).toHaveLength(Number(n.n));
    expect(lignes.some(l => l.origine.startsWith("termes:"))).toBe(false);
    expect(lignes.find(l => l.origine === `glossary:${G.zorbalage}`)).toMatchObject({ terme: "Zorbalage", debut_definition: "Action de zorbaler.", decision: "" });
    expect(await q("SELECT * FROM concepts")).toEqual([]);
  });
});

describe("l'écriture", () => {
  it("une définition « non » ne suffit pas à choisir : le fichier est refusé en entier, rien n'est écrit", async () => {
    const r = await jouer(fichier(DECISIONS));
    expect(r.erreurs.join()).toMatch(/deux définitions/);
    expect(await q("SELECT * FROM concepts")).toEqual([]);
    DECISIONS[`glossary:${G.zorbalage}`].definition = "oui";
    DECISIONS[`glossary_terms:${T.zorbalure}`].definition = "";
  });
  it("la liste n'écrit rien ; l'application écrit ; une seconde application n'a rien à faire", async () => {
    const prevu = await jouer(fichier(DECISIONS), false);
    expect(prevu).toMatchObject({ erreurs: [], concepts: { crees: 3 } });
    expect(await q("SELECT * FROM concepts")).toEqual([]);
    expect(await jouer(fichier(DECISIONS))).toMatchObject({ concepts: { crees: 3, modifies: 0 }, changements: expect.any(Number) });
    expect((await jouer(fichier(DECISIONS))).changements).toBe(0);
    expect((await q("SELECT DISTINCT provenance FROM concept_liens")).map(l => l.provenance)).toEqual(["V"]);
    expect(await q("SELECT id FROM archive_valeurs WHERE origine LIKE 'vocabulaire-V1%'")).toEqual([]);
  });
  it("une correction archive ce qu'elle remplace ; les trois glossaires ne bougent pas", async () => {
    const avant = await q("SELECT * FROM glossary ORDER BY id");
    DECISIONS[`glossary:${G.zorbalage}`].synonymes = "ambrillon | tarvelle";
    DECISIONS[`glossary:${G.zorbalage}`].note = "Se dit des mirvanes seules.";
    const r = await jouer(fichier(DECISIONS));
    expect(r).toMatchObject({ concepts: { crees: 0, modifies: 1 } });
    const [a] = await q("SELECT valeurs FROM archive_valeurs WHERE origine = 'vocabulaire-V1' AND table_nom = 'concepts'");
    expect(a.valeurs).toMatchObject({ cle: "zorbalage", note: null });
    expect(await q("SELECT * FROM glossary ORDER BY id")).toEqual(avant);
  });
  it("lot D2a : la colonne facultative « categorie_voulue » range par thème ; rejoué, le fichier ne change que la catégorie, avec archive", async () => {
    await q("DELETE FROM archive_valeurs WHERE origine LIKE 'vocabulaire-V1%'");
    const avecTheme = (theme: string) => {
      const texte = fichier(DECISIONS).trimEnd().split("\n");
      return texte.map((l, i) => `${l}\t${i === 0 ? "categorie_voulue" : l.startsWith(`glossary:${G.mirvane}\t`) ? theme : ""}`).join("\n") + "\n";
    };
    const avant = await q("SELECT * FROM concepts ORDER BY id");
    expect(avant.map(c => c.categorie).sort()).toEqual(["concept", "général", "technique"]);
    const r = await jouer(avecTheme("Peau et corps"));
    expect(r).toMatchObject({ erreurs: [], concepts: { crees: 0, modifies: 1 }, libelles: { poses: 0, retires: 0 }, liens: { poses: 0, retires: 0 }, changements: 1 });
    const apres = await q("SELECT * FROM concepts ORDER BY id");
    expect(apres.map(({ categorie, updated_at, ...c }) => c)).toEqual(avant.map(({ categorie, updated_at, ...c }) => c));
    expect(apres.map(c => c.categorie).sort()).toEqual(["Peau et corps", "général", "technique"]);
    expect((await q("SELECT valeurs FROM archive_valeurs WHERE origine = 'vocabulaire-V1'")).map(a => a.valeurs.categorie)).toEqual(["concept"]);
    expect((await api().glossary.concepts()).find((c: any) => c.cle === "mirvane").categorie).toBe("Peau et corps");
    expect((await jouer(avecTheme("Peau et corps"))).changements).toBe(0);
    expect((await jouer(avecTheme("x".repeat(101)))).erreurs.join()).toMatch(/categorie_voulue/);
    // Sans la colonne, la catégorie de la ligne gardée revient.
    expect((await jouer(fichier(DECISIONS))).changements).toBe(1);
  });
  it("une ligne d'origine changée depuis la liste refuse le fichier", async () => {
    await q("UPDATE glossary SET definition = 'Changée.' WHERE id = ?", [G.mirvane]);
    expect((await jouer(fichier(DECISIONS))).erreurs.join()).toMatch(/a changé/);
    await q("UPDATE glossary SET definition = 'Famille des mirvanes.' WHERE id = ?", [G.mirvane]);
  });
});

describe("les alignements vers Odeuropa", () => {
  const uri = "http://data.odeuropa.eu/vocabulary/olfactory-objects/267";
  const texte = (d: string) => `cle\tterme\turi\tforme_commune\tregle\tpropose_type\tavertissement\tdecision\ttype\nzorbalage\tZorbalage\t${uri}\t\t\talignement_proche\t\t${d}\t`;
  const poser = (d: string, appliquer = true) => withMysqlConnection(c => aligner(c, { texte: texte(d), appliquer })) as Promise<any>;
  it("un « oui » entre une fois ; l'écriture des décisions ne l'efface pas ; un « non » le retire après archive", async () => {
    expect(await poser("oui", false)).toMatchObject({ poses: 1 });
    expect(await poser("oui")).toMatchObject({ poses: 1 });
    expect(await poser("oui")).toMatchObject({ poses: 0, retires: 0 });
    expect((await jouer(fichier(DECISIONS))).changements).toBe(0);
    expect((await api().glossary.concept({ cle: "zorbalage" })).alignements).toEqual([{ type: "alignement_proche", uri, provenance: "V" }]);
    expect(await poser("non")).toMatchObject({ retires: 1 });
    expect(await poser("oui")).toMatchObject({ poses: 1 });
  });
});

describe("les lectures publiques", () => {
  it("la liste : les concepts publiés, avec leurs synonymes ; aucun brouillon", async () => {
    const l = await api().glossary.concepts();
    expect(l.map((c: any) => c.cle)).toEqual(["mirvane", "zorbalage"]);
    expect(l[1]).toMatchObject({ terme: "Zorbalage", categorie: "technique", synonymes: ["ambrillon", "tarvelle", "Zorbalure"] });
  });
  it("la page d'un concept : plus large, plus précis ; un lien vers un brouillon n'est pas rendu", async () => {
    const z = await api().glossary.concept({ cle: "zorbalage" });
    expect(z).toMatchObject({ terme: "Zorbalage", definition: "Action de zorbaler.", note: "Se dit des mirvanes seules.", plusLarges: [{ cle: "mirvane", terme: "Mirvane" }], associes: [] });
    expect((await api().glossary.concept({ cle: "mirvane" })).plusPrecis).toEqual([{ cle: "zorbalage", terme: "Zorbalage" }]);
    expect(await api().glossary.concept({ cle: "tolque" })).toBeNull();
  });
  it("la recherche générale trouve un concept par son synonyme et donne sa clé ; jamais un brouillon", async () => {
    const r = await api().search.global({ query: "ambrillon", limit: 30 });
    expect(r.glossary[0]).toMatchObject({ name: "Zorbalage", metadata: { cle: "zorbalage" } });
    expect((await api().search.global({ query: "tolque", limit: 30 })).glossary).toEqual([]);
  });
  it("un concept retiré sort des pages, de la recherche et du glossaire d'avant", async () => {
    DECISIONS[`glossary:${G.mirvane}`].statut = "retiré";
    DECISIONS[`glossary:${G.mirvane}`].remplace_par = "zorbalage";
    expect((await jouer(fichier(DECISIONS))).erreurs).toEqual([]);
    expect(await api().glossary.concept({ cle: "mirvane" })).toBeNull();
    expect((await api().glossary.concept({ cle: "zorbalage" })).plusLarges).toEqual([]);
    expect((await api().glossary.list()).map((t: any) => t.term)).not.toContain("Mirvane");
    expect(await api().glossary.search("Mirvane")).toEqual([]);
  });
});

describe("Odeuropa sur une fiche plante", () => {
  it("le même identifiant Wikidata, calculé (D) ; rien pour une plante masquée", async () => {
    const { readFileSync } = await import("node:fs");
    const [qid, uri] = readFileSync("deploy/glossaire/odeuropa-wikidata.tsv", "utf8").split("\n").filter(l => /^Q\d/.test(l))[0].split("\t");
    await withMysqlConnection(async c => {
      await c.query("CREATE TEMPORARY TABLE v1_copie AS SELECT * FROM plants ORDER BY id LIMIT 1");
      await c.query("UPDATE v1_copie SET ?", [{ id: 991001, name: "Plante zorbale", latin_name: "Zorbalia ficta", wikidata_qid: qid }]);
      await c.query("INSERT INTO plants SELECT * FROM v1_copie");
      await c.query("DROP TEMPORARY TABLE v1_copie");
    });
    expect(await api().glossary.odeuropa({ type: "plante", id: 991001 })).toMatchObject({ qid, concepts: expect.arrayContaining([expect.objectContaining({ uri })]) });
    await q("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (991001, 'essai', 'essai')");
    expect(await api().glossary.odeuropa({ type: "plante", id: 991001 })).toEqual({ qid: null, concepts: [] });
    await q("DELETE FROM plantes_masquees WHERE plant_id = 991001");
  });
});

describe("l'export", () => {
  it("un fichier Turtle lisible, sans brouillon ; 304 tant que rien ne change ; 404 sans concept publié", async () => {
    const app = express();
    registerVocabulaireRoute(app);
    const s = app.listen(0);
    const adresse = `http://127.0.0.1:${(s.address() as AddressInfo).port}${ADRESSE_EXPORT_VOCABULAIRE}`;
    try {
      const r = await fetch(adresse);
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toMatch(/^text\/turtle/);
      const texte = await r.text();
      expect(new Parser().parse(texte).length).toBeGreaterThan(10);
      expect(texte).not.toMatch(/tolque/i);
      expect(texte).toContain("urn:perfumum:concept:mirvane");
      expect((await fetch(adresse, { headers: { "if-none-match": r.headers.get("etag")! } })).status).toBe(304);
      await q("UPDATE concepts SET statut = 'brouillon'");
      expect((await fetch(adresse)).status).toBe(404);
    } finally {
      s.close();
    }
  });
});
