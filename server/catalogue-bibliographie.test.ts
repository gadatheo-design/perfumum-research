/**
 * Bibliographie publique paginée par le serveur (lot P, suite 2 : décision de
 * Ted du 13.12).
 *
 * `bibliography.list` rendait toutes les fiches : 1 687 fiches et 1,77 Mo sur
 * la base à l'échelle, plus de 2 Mo vers 1 900 fiches, et le lot L3 va en
 * créer une par article trouvé. Elle rend maintenant une page, comme les
 * catalogues du lot P : 48 fiches par défaut, 200 au plus, le total exact, et
 * la position de la page suivante. Filtres et tri se font par le serveur.
 *
 * La page /bibliographie montre aussi, hors de la liste, les cinq fiches les
 * plus récentes, les fiches par domaine et par année : `bibliography.apercu`
 * les calcule sur le serveur, avec les mêmes filtres.
 *
 * L'export BibTeX complet est un fichier daté, produit par le serveur et gardé
 * en cache (/exports/bibliographie.bib, finitions L3 du 15.12) : avec les
 * fiches de LOTUS, la réponse de `bibliography.exportBibTeX` aurait dépassé
 * 2 Mo. La procédure rend désormais un extrait borné, ou les fiches demandées.
 *
 * Sur la base de test, 60 fiches au titre unique sont écrites le temps du
 * test, puis retirées. Le masquage des fiches importées (lot L2) est vérifié
 * par server/fiches-masquees.test.ts, qui appelle aussi `apercu`.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { comparerNaturel } from "../shared/ordreNaturel";
import compression from "compression";
import express from "express";
import type { AddressInfo } from "node:net";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { ADRESSE_EXPORT_BIBTEX, EXTRAIT_BIBTEX, fichierBibliographie, registerExportsRoute } from "./exports/bibliographieBib";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const JETON = "pbiblio-5e2a7";
const TRI = "pbtri-91c4d";
const NOMBRE = 60;
const DOMAINES = ["botanique", "extraction", "formulation"] as const;
/** Titres à ranger : casse et accents ne comptent pas. */
const MOTS = ["Zêta", "alpha", "Beta", "éther"];

const p = () => appRouter.createCaller(createPublicContext()) as any;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

async function nettoyer() {
  await sql("DELETE FROM bibliography_entries WHERE entry_key LIKE ? OR entry_key LIKE ?", [`${JETON}-%`, `${TRI}-%`]);
}

beforeAll(async () => {
  await nettoyer();
  const lignes: unknown[][] = [];
  for (let i = 0; i < NOMBRE; i++) {
    lignes.push([
      `${JETON}-${String(i).padStart(2, "0")}`,
      "article",
      `Fiche ${JETON} numéro ${String(i).padStart(2, "0")}`,
      `Auteur ${i} and Second ${i}`,
      1900 + (i % 6),
      DOMAINES[i % DOMAINES.length],
    ]);
  }
  MOTS.forEach((mot, i) => lignes.push([`${TRI}-${i}`, "article", `${mot} ${TRI}`, null, 2001, "autre"]));
  await sql(
    "INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, research_domain) VALUES ?",
    [lignes]
  );
});

afterAll(async () => {
  await nettoyer().catch(() => undefined);
  await closeAllPools().catch(() => undefined);
});

describe("bibliography.list : une page, pas la table", () => {
  it("sans argument, rend 48 fiches au plus et le total de la bibliographie publique", async () => {
    const page = await p().bibliography.list();
    expect(page.entries.length).toBeLessThanOrEqual(48);
    expect(page.total).toBeGreaterThanOrEqual(NOMBRE);
    expect(page.limit).toBe(48);
    expect(page.offset).toBe(0);
    expect(page.nextOffset).toBe(page.entries.length < page.total ? page.entries.length : null);
  });

  it("refuse plus de 200 fiches par page", async () => {
    await expect(p().bibliography.list({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const page = await p().bibliography.list({ limit: 200 });
    expect(page.entries.length).toBeLessThanOrEqual(200);
  });

  it("feuillette sans trou ni doublon, filtre compris", async () => {
    const premiere = await p().bibliography.list({ search: JETON });
    expect(premiere.total).toBe(NOMBRE);
    expect(premiere.entries).toHaveLength(48);
    expect(premiere.nextOffset).toBe(48);
    const seconde = await p().bibliography.list({ search: JETON, cursor: premiere.nextOffset });
    expect(seconde.entries).toHaveLength(NOMBRE - 48);
    expect(seconde.nextOffset).toBeNull();
    const ids = [...premiere.entries, ...seconde.entries].map((e: { id: number }) => e.id);
    expect(new Set(ids).size).toBe(NOMBRE);
  });

  it("filtre par le serveur : domaine et année comptent dans le total", async () => {
    const domaine = await p().bibliography.list({ search: JETON, researchDomain: "extraction" });
    expect(domaine.total).toBe(NOMBRE / DOMAINES.length);
    expect(domaine.entries.every((e: { researchDomain: string }) => e.researchDomain === "extraction")).toBe(true);
    const annees = await p().bibliography.list({ search: JETON, yearMin: 1904 });
    expect(annees.total).toBe(NOMBRE / 3);
  });

  it("trie par le serveur : par défaut la plus récente d'abord, sinon par titre dans l'ordre naturel", async () => {
    const parDefaut = await p().bibliography.list({ search: JETON, limit: 200 });
    const annees = parDefaut.entries.map((e: { year: number }) => e.year);
    expect(annees).toEqual([...annees].sort((a, b) => b - a));
    const parTitre = await p().bibliography.list({ search: TRI, tri: "titre" });
    const titres = parTitre.entries.map((e: { title: string }) => e.title);
    expect(titres).toEqual([...titres].sort(comparerNaturel));
    expect(titres.map((t: string) => t.split(" ")[0])).toEqual(["alpha", "Beta", "éther", "Zêta"]);
  });
});

describe("bibliography.apercu : ce que la page montre hors de la liste", () => {
  it("compte par domaine et par année sur toutes les fiches filtrées, et en montre trois", async () => {
    const apercu = await p().bibliography.apercu({ search: JETON });
    expect(apercu.total).toBe(NOMBRE);
    expect(apercu.recentes.length).toBeLessThanOrEqual(5);
    const domaines = Object.fromEntries(apercu.parDomaine.map((d: { domaine: string; nombre: number }) => [d.domaine, d.nombre]));
    expect(domaines).toEqual({ botanique: 20, extraction: 20, formulation: 20 });
    for (const d of apercu.parDomaine) expect(d.premieres.length).toBe(3);
    const annee = apercu.parAnnee.find((a: { annee: number }) => a.annee === 1905);
    expect(annee?.nombre).toBe(NOMBRE / 6);
    expect(annee?.premieres.length).toBe(3);
  });
});

describe("export BibTeX public : un fichier daté, produit par le serveur et gardé en cache", () => {
  const notices = (bibtex: string) => (bibtex.match(/^@(?!comment\{)\w+\{/gm) ?? []).length;

  it("le fichier est complet : une notice par fiche publique", async () => {
    const { total } = await p().bibliography.list({ limit: 1 });
    const fichier = await fichierBibliographie();
    expect(fichier.fiches).toBe(total);
    expect(notices(fichier.contenu)).toBe(total);
    expect(fichier.contenu).toContain(`${JETON}-59`);
    expect(fichier.nom).toMatch(/^perfumum-bibliographie-\d{4}-\d{2}-\d{2}\.bib$/);
    expect(fichier.contenu.startsWith("@comment{")).toBe(true);
  });

  it("il est gardé en cache tant que la bibliographie ne change pas, et refait quand elle change", async () => {
    const a = await fichierBibliographie();
    const b = await fichierBibliographie();
    expect(b.genereLe).toBe(a.genereLe);
    expect(b.etag).toBe(a.etag);
    await sql("UPDATE bibliography_entries SET title = CONCAT(title, ' bis') WHERE entry_key = ?", [`${JETON}-00`]);
    const c = await fichierBibliographie();
    expect(c.etag).not.toBe(a.etag);
    expect(c.contenu).toContain(`Fiche ${JETON} numéro 00 bis`);
  });

  it("servi par /exports/bibliographie.bib : en pièce jointe datée, compressé, et 304 quand rien n'a changé", async () => {
    const app = express();
    app.use(compression());
    registerExportsRoute(app);
    const serveur = app.listen(0);
    try {
      const port = (serveur.address() as AddressInfo).port;
      const url = `http://127.0.0.1:${port}${ADRESSE_EXPORT_BIBTEX}`;
      const r = await fetch(url, { headers: { "accept-encoding": "gzip" } });
      expect(r.status).toBe(200);
      expect(r.headers.get("content-type")).toMatch(/^text\/x-bibtex/);
      expect(r.headers.get("content-disposition")).toMatch(/attachment; filename="perfumum-bibliographie-\d{4}-\d{2}-\d{2}\.bib"/);
      expect(r.headers.get("content-encoding")).toBe("gzip");
      const etag = r.headers.get("etag");
      expect(etag).toBeTruthy();
      const texte = await r.text();
      expect(texte).toContain(`${JETON}-59`);
      const r304 = await fetch(url, { headers: { "if-none-match": etag! } });
      expect(r304.status).toBe(304);
    } finally {
      serveur.close();
    }
  });

  it("la procédure rend un extrait borné, qui dit où est le fichier complet", async () => {
    const { total } = await p().bibliography.list({ limit: 1 });
    const extrait: string = await p().bibliography.exportBibTeX();
    expect(notices(extrait)).toBe(Math.min(total, EXTRAIT_BIBTEX));
    expect(extrait).toContain(ADRESSE_EXPORT_BIBTEX);
    expect(extrait).toContain(`${total} fiches`);
  });

  it("la procédure rend les fiches demandées, 200 au plus", async () => {
    const ids = (await sql("SELECT id FROM bibliography_entries WHERE entry_key LIKE ? ORDER BY id LIMIT 3", [`${JETON}-%`])).map(r => Number(r.id));
    const bibtex: string = await p().bibliography.exportBibTeX(ids);
    expect(notices(bibtex)).toBe(3);
    await expect(p().bibliography.exportBibTeX(Array.from({ length: 201 }, (_, i) => i + 1))).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });
});
