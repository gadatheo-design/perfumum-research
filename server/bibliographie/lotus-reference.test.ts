/**
 * Pilote LOTUS : la référence libre (19.12.2026).
 *
 * Le lot L4 a trouvé pourquoi LOTUS dépassait ses délais : un énoncé sans référence laisse ?ref non
 * lié quand il entre dans le SERVICE fédéré vers le graphe des articles (query-scholarly), qui lit
 * alors tous les articles qui ont un DOI. La lecture par pages (lotusQueryForTaxonPage) a reçu une
 * référence fictive, SANS_REFERENCE. Les deux requêtes du pilote (lotusQueryForTaxon,
 * lotusQueryForCompound), qui servent la page du pilote, « Enregistrer les candidats » et la file
 * de la méthode A, reçoivent ici la même — la même constante, pas une seconde.
 *
 * Aucun réseau : la réponse de Wikidata est fabriquée, les autres sources sont rejouées.
 */
import fs from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createOpenAlexClient, resetOpenAlexClient } from "../_core/openalex";
import { SPARQL_ENDPOINT } from "../utils/sparql";
import { doisDesCandidats } from "../litterature/candidats";
import { baseSynthetique } from "../test-support/pilote/base-synthetique";
import { REGLAGES_ENREGISTRES, rejouer, reponsesEnregistrees } from "../test-support/pilote/rejouer";
import { enoncesLotus, lotusQueryForCompound, lotusQueryForTaxon, lotusQueryForTaxonPage, SANS_REFERENCE, type Binding } from "./lotus";
import { lancerPilote, viderLaMemoireDuPilote } from "./pilote";

const BIND_REFERENCE = `BIND(COALESCE(?refLue, <${SANS_REFERENCE}>) AS ?ref)`;

const REQUETES = {
  "lotusQueryForTaxon": lotusQueryForTaxon("Q26325", 3000),
  "lotusQueryForCompound": lotusQueryForCompound("Q410932", 3000),
  "lotusQueryForTaxonPage": lotusQueryForTaxonPage("Q26325", { offset: 0, limit: 500 }),
};

/** La sous-requête : ce qui est lu avant le SERVICE fédéré. */
const sousRequete = (q: string) => q.slice(q.indexOf("{\n    SELECT"), q.indexOf("SERVICE <"));

describe("les requêtes LOTUS ne passent jamais une référence libre au graphe des articles", () => {
  for (const [nom, requete] of Object.entries(REQUETES)) {
    it(`${nom} : la référence lue devient ?ref, ou la référence fictive`, () => {
      const avant = sousRequete(requete);
      expect(avant).toContain("pr:P248 ?refLue }");
      expect(avant).toContain(BIND_REFERENCE);
      // ?ref n'est lié dans la sous-requête que par le BIND : jamais par un OPTIONAL qui peut rester vide.
      expect(avant).not.toMatch(/pr:P248 \?ref\b/);
      // Le service des articles lit toujours ?ref.
      expect(requete.slice(requete.indexOf("SERVICE <"))).toContain("?ref wdt:P356 ?doi");
    });
  }

  it("une seule référence fictive dans le code : SANS_REFERENCE, de server/bibliographie/lotus.ts", () => {
    const racine = path.resolve(import.meta.dirname, "../..");
    const sources: string[] = [];
    const parcourir = (dossier: string) => {
      for (const entree of fs.readdirSync(dossier, { withFileTypes: true })) {
        const chemin = path.join(dossier, entree.name);
        if (entree.isDirectory()) {
          if (entree.name !== "node_modules" && entree.name !== "test-support") parcourir(chemin);
        } else if (/\.(ts|tsx|mjs)$/.test(entree.name) && !/\.(test|cas)\.ts$/.test(entree.name)) {
          sources.push(chemin);
        }
      }
    };
    for (const dossier of ["server", "shared", "tools", "client/src"]) parcourir(path.join(racine, dossier));
    const porteurs = sources.filter(f => fs.readFileSync(f, "utf8").includes("urn:perfumum:sans-reference"));
    expect(porteurs.map(f => path.relative(racine, f))).toEqual(["server/bibliographie/lotus.ts"]);
    expect(fs.readFileSync(path.join(racine, "server/bibliographie/lotus.ts"), "utf8").split("urn:perfumum:sans-reference")).toHaveLength(2);
  });

  it("les réponses enregistrées du pilote portent les requêtes d'aujourd'hui, avec la référence fictive", () => {
    const wikidata = [...reponsesEnregistrees().values()].filter(e => e.demande.startsWith(SPARQL_ENDPOINT));
    const requetes = wikidata.map(e => new URL(e.demande).searchParams.get("query") ?? "");
    expect(requetes.length).toBe(2);
    expect(requetes.every(q => q.includes(BIND_REFERENCE))).toBe(true);
    expect(requetes.sort()).toEqual([lotusQueryForCompound("Q410932", REGLAGES_ENREGISTRES.limiteLotus).trim(), lotusQueryForTaxon("Q133964", REGLAGES_ENREGISTRES.limiteLotus).trim()].sort());
  });
});

describe("un énoncé sans référence reste « sans référence »", () => {
  it("enoncesLotus ne lit aucun QID dans la référence fictive, des deux côtés", () => {
    const fictive = { type: "uri", value: SANS_REFERENCE };
    expect(enoncesLotus([{ compound: { value: "http://www.wikidata.org/entity/Q42" }, ref: fictive }], "compound")).toEqual([
      { qid: "Q42", nom: "", inchikey: "", referenceQid: "", doi: "", titre: "", annee: null },
    ]);
    expect(enoncesLotus([{ taxon: { value: "http://www.wikidata.org/entity/Q133964" }, taxonName: { value: "Boswellia sacra" }, ref: fictive }], "taxon")).toEqual([
      { qid: "Q133964", nom: "Boswellia sacra", inchikey: "", referenceQid: "", doi: "", titre: "", annee: null },
    ]);
  });

  describe("le pilote, sur une réponse de Wikidata qui porte la référence fictive", () => {
    const entite = (qid: string) => ({ type: "uri", value: `http://www.wikidata.org/entity/${qid}` });
    const ARTICLE = { ref: entite("Q99999901"), doi: { value: "10.9999/ESSAI.LOTUS.1" }, title: { value: "Article d'essai" }, date: { value: "2001-05-01T00:00:00Z" } };
    const FICTIVE = { ref: { type: "uri", value: SANS_REFERENCE } };
    /** Ce que Wikidata répondrait avec la requête corrigée : la référence fictive, jamais de DOI pour elle. */
    const REPONSES: Record<string, Binding[]> = {
      Q133964: [
        { compound: entite("Q278809"), compoundLabel: { value: "limonene" }, ...FICTIVE },
        { compound: entite("Q410932"), compoundLabel: { value: "linalool" }, ...ARTICLE },
      ],
      Q410932: [
        { taxon: entite("Q133964"), taxonName: { value: "Boswellia sacra" }, ...FICTIVE },
        { taxon: entite("Q210858"), taxonName: { value: "Santalum album" }, ...ARTICLE },
      ],
    };
    let demandes: string[];

    beforeEach(() => {
      const rejeu = rejouer();
      demandes = [];
      vi.stubGlobal("fetch", (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (!url.startsWith(SPARQL_ENDPOINT)) return rejeu.fetch(input, init);
        const requete = new URL(url).searchParams.get("query") ?? "";
        demandes.push(requete);
        const qid = /wd:(Q\d+)/.exec(requete)?.[1] ?? "";
        const bindings = requete.includes(BIND_REFERENCE) ? (REPONSES[qid] ?? []) : [];
        return new Response(JSON.stringify({ head: { vars: [] }, results: { bindings } }), { status: 200, headers: { "content-type": "application/sparql-results+json" } });
      }) as typeof fetch);
      viderLaMemoireDuPilote();
    });

    afterEach(() => {
      vi.unstubAllGlobals();
      resetOpenAlexClient();
      viderLaMemoireDuPilote();
    });

    for (const [type, id, qid, sansReference, avecReference] of [
      ["plante", 150008, "Q133964", "Q278809 trouvé dans Q133964", "Q410932 trouvé dans Q133964"],
      ["molecule", 30002, "Q410932", "Q410932 trouvé dans Q133964", "Q410932 trouvé dans Q210858"],
    ] as const) {
      it(`${type} ${id} : l'énoncé sans référence est rendu tel, sans DOI ; rien ne vient de l'adresse fictive`, async () => {
        const openalex = createOpenAlexClient({ apiKey: null, fetch: rejouer().fetch, sleep: async () => undefined });
        const resultat = await lancerPilote({ type, id }, { lire: baseSynthetique().lire, openalex, ...REGLAGES_ENREGISTRES });
        expect(demandes).toHaveLength(1);
        expect(demandes[0]).toContain(BIND_REFERENCE);
        expect(demandes[0]).toContain(`wd:${qid}`);

        const a = resultat.candidats.filter(c => c.methode === "A");
        const sans = a.filter(c => c.detail_source.includes(sansReference));
        const avec = a.filter(c => c.detail_source.includes(avecReference));
        expect(sans.length).toBeGreaterThan(0);
        expect(avec.length).toBeGreaterThan(0);
        for (const c of sans) {
          expect(c.detail_source).toMatch(/énoncé sans référence$/);
          expect(c.doi).toBe("");
          expect(c.titre).toBe("");
        }
        for (const c of avec) {
          expect(c.detail_source).toMatch(/référence Q99999901$/);
          expect(c.doi).toBe("10.9999/essai.lotus.1");
        }
        expect(JSON.stringify(resultat)).not.toContain("urn:perfumum");
        // « Enregistrer les candidats » ne lirait dans OpenAlex que le DOI de la vraie référence.
        expect(doisDesCandidats(a)).toEqual(["10.9999/essai.lotus.1"]);
      });
    }
  });
});
