/**
 * Lot L4, point 1 : la lecture de LOTUS par pages (server/litterature/lotusPages.ts).
 *
 * Réponses réelles de Wikidata (tools/enregistrer-reponses-lotus-pages.ts) :
 * - Boswellia sacra (Q133964) en une seule requête et en trois pages de 60 ;
 * - Juniperus communis (Q26325) en une seule requête, découpée ici comme le ferait Wikidata pour
 *   simuler les pannes (JSON coupé, délai dépassé, 502).
 * Aucun réseau.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { enoncesLotus, lotusQueryForTaxonPage, SANS_REFERENCE, type Binding } from "./bibliographie/lotus";
import { lireTaxonParPages, TAILLE_PAGE_LOTUS, TAILLE_PAGE_MIN_LOTUS } from "./litterature/lotusPages";
import { sorteDErreurLotus } from "../shared/lectureLotus";

const DOSSIER = path.resolve(__dirname, "test-support/litterature/lotus-pages");
type Enregistrement = { demande: string; statut: number; corps: { results: { bindings: Binding[] } } };
const lire = (nom: string) => JSON.parse(fs.readFileSync(path.join(DOSSIER, `${nom}.json`), "utf8")) as Enregistrement;
const requeteDe = (e: Enregistrement) => new URL(e.demande).searchParams.get("query") ?? "";

const BOSWELLIA = "Q133964";
const JUNIPERUS = "Q26325";
const boswellia = lire(`${BOSWELLIA}-unique`);
const juniperus = lire(`${JUNIPERUS}-unique`);
const sansAttente = { pauseMs: 0, sleep: async () => undefined };

/** Les lignes de la sous-requête (composé, référence, InChIKey, nom), dans l'ordre de ORDER BY. */
function lignesRangees(e: Enregistrement): Binding[][] {
  const groupes = new Map<string, Binding[]>();
  for (const b of e.corps.results.bindings) {
    const k = ["compound", "ref", "inchikey", "compoundLabel"].map(v => b[v]?.value ?? "").join("\u0000");
    groupes.set(k, [...(groupes.get(k) ?? []), b]);
  }
  const cmp = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
  return [...groupes.entries()].sort(([a], [b]) => cmp(a, b)).map(([, g]) => g);
}

/** La page que rendrait Wikidata : les lignes de la sous-requête (rangées), puis la fédération. */
function decouper(e: Enregistrement, requete: string): Binding[] {
  const m = /LIMIT (\d+)\s+OFFSET (\d+)/.exec(requete);
  if (!m) throw new Error("requête sans page");
  const [limit, offset] = [Number(m[1]), Number(m[2])];
  return lignesRangees(e).slice(offset, offset + limit).flat();
}

/** Wikidata ne garde pas l'ordre de la sous-requête après la fédération : on compare des ensembles. */
const ensemble = (bindings: Binding[]) => bindings.map(b => JSON.stringify(Object.keys(b).sort().map(k => [k, b[k]?.value]))).sort();

/** Un Wikidata simulé : la page découpée, ou la panne que `panne` rend pour cette page. */
function serveur(e: Enregistrement, panne?: (page: { offset: number; limit: number }, n: number) => Error | null) {
  const demandes: Array<{ offset: number; limit: number }> = [];
  const lireSparql = async (requete: string) => {
    const m = /LIMIT (\d+)\s+OFFSET (\d+)/.exec(requete)!;
    const page = { limit: Number(m[1]), offset: Number(m[2]) };
    demandes.push(page);
    const erreur = panne?.(page, demandes.length);
    if (erreur) throw erreur;
    return decouper(e, requete);
  };
  return { lireSparql, demandes };
}

/** Les énoncés, rangés : l'ordre des lignes ne compte pas pour la lecture. */
const enonces = (bindings: Binding[]) => enoncesLotus(bindings, "compound").sort((a, b) => `${a.qid}|${a.referenceQid}`.localeCompare(`${b.qid}|${b.referenceQid}`));

describe("lecture de LOTUS par pages", () => {
  it("la requête par pages est rangée et bornée ; un énoncé sans référence ne lit aucun QID", () => {
    const q = lotusQueryForTaxonPage(BOSWELLIA, { offset: 120, limit: 60 });
    expect(q).toMatch(/ORDER BY \?compound \?ref \?inchikey \?compoundLabel\s+LIMIT 60\s+OFFSET 120/);
    expect(q).toContain(`COALESCE(?refLue, <${SANS_REFERENCE}>)`);
    expect(() => lotusQueryForTaxonPage("Q1 ; DROP", { offset: 0, limit: 10 })).toThrow(/invalide/);
    const sans = enonces([{ compound: { value: "http://www.wikidata.org/entity/Q42" }, ref: { value: SANS_REFERENCE } }]);
    expect(sans).toEqual([expect.objectContaining({ qid: "Q42", referenceQid: "" })]);
  });

  it("les enregistrements portent bien la requête par pages (Juniperus : un énoncé sans référence)", () => {
    expect(requeteDe(boswellia)).toBe(lotusQueryForTaxonPage(BOSWELLIA, { offset: 0, limit: 3000 }).trim());
    expect(requeteDe(juniperus)).toBe(lotusQueryForTaxonPage(JUNIPERUS, { offset: 0, limit: 3000 }).trim());
    expect(juniperus.corps.results.bindings.some(b => b.ref?.value === SANS_REFERENCE)).toBe(true);
  });

  it("le découpage simulé rend exactement les pages réelles de Wikidata", () => {
    for (const nom of ["page-0", "page-60", "page-120"]) {
      const page = lire(`${BOSWELLIA}-${nom}`);
      expect(ensemble(decouper(boswellia, requeteDe(page)))).toEqual(ensemble(page.corps.results.bindings));
    }
  });

  it("une plante en une page : une requête, les énoncés de la requête unique", async () => {
    const s = serveur(boswellia);
    const lu = await lireTaxonParPages(BOSWELLIA, { lireSparql: s.lireSparql, ...sansAttente });
    expect(TAILLE_PAGE_LOTUS).toBe(500);
    expect(s.demandes).toEqual([{ offset: 0, limit: 500 }]);
    expect(enonces(lu.bindings)).toEqual(enonces(boswellia.corps.results.bindings));
    expect(lu).toMatchObject({ requetes: 1, redecoupages: 0 });
  });

  it("une plante en trois pages (réponses réelles) : mêmes énoncés qu'en une seule requête", async () => {
    const pages = new Map(["page-0", "page-60", "page-120"].map(nom => [requeteDe(lire(`${BOSWELLIA}-${nom}`)), lire(`${BOSWELLIA}-${nom}`)]));
    const demandes: string[] = [];
    const lu = await lireTaxonParPages(BOSWELLIA, {
      taille: 60,
      ...sansAttente,
      lireSparql: async q => {
        demandes.push(q.trim());
        const e = pages.get(q.trim());
        if (!e) throw new Error(`Demande non enregistrée : ${q}`);
        return e.corps.results.bindings;
      },
    });
    expect(demandes).toHaveLength(3);
    expect(lu.bindings).toHaveLength(boswellia.corps.results.bindings.length);
    expect(enonces(lu.bindings)).toEqual(enonces(boswellia.corps.results.bindings));
    expect(enonces(lu.bindings).length).toBeGreaterThan(100);
  });

  it("un JSON coupé : la page est réessayée, puis redécoupée jusqu'à ce qu'elle passe", async () => {
    // Comme le 14.12 : au-delà de 125 lignes, la réponse arrive coupée.
    const s = serveur(juniperus, page => (page.limit > 125 ? new SyntaxError("Expected property name or '}' in JSON at position 237547") : null));
    const lu = await lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, ...sansAttente });
    expect(TAILLE_PAGE_MIN_LOTUS).toBe(125);
    expect(s.demandes).toEqual([
      { offset: 0, limit: 500 },
      { offset: 0, limit: 500 },
      { offset: 0, limit: 250 },
      { offset: 0, limit: 250 },
      { offset: 0, limit: 125 },
      { offset: 125, limit: 125 },
      { offset: 250, limit: 250 },
      { offset: 250, limit: 250 },
      { offset: 250, limit: 125 },
    ]);
    expect(enonces(lu.bindings)).toEqual(enonces(juniperus.corps.results.bindings));
    expect(lu.redecoupages).toBe(3);
  });

  it("un délai dépassé : déjà réessayé par le client, la page est aussitôt redécoupée", async () => {
    const s = serveur(juniperus, page => (page.limit === 500 ? new Error("Wikidata SPARQL timed out after 55000ms (2 attempts)") : null));
    const lu = await lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, ...sansAttente });
    expect(s.demandes).toEqual([
      { offset: 0, limit: 500 },
      { offset: 0, limit: 250 },
      { offset: 250, limit: 250 },
    ]);
    expect(enonces(lu.bindings)).toEqual(enonces(juniperus.corps.results.bindings));
  });

  it("un 502 puis un succès : la même page, une seule fois de plus", async () => {
    const s = serveur(juniperus, (_page, n) => (n === 1 ? new Error("SPARQL HTTP 502: Bad Gateway") : null));
    const lu = await lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, ...sansAttente });
    expect(s.demandes).toEqual([
      { offset: 0, limit: 500 },
      { offset: 0, limit: 500 },
    ]);
    expect(enonces(lu.bindings)).toEqual(enonces(juniperus.corps.results.bindings));
  });

  it("une plante qui échoue jusqu'au bout : l'erreur garde son message (et sa sorte)", async () => {
    const s = serveur(juniperus, () => new Error("SPARQL HTTP 502: Bad Gateway"));
    const erreur = await lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, ...sansAttente }).catch(e => e as Error);
    expect(erreur).toBeInstanceOf(Error);
    expect(erreur.message).toMatch(/^SPARQL HTTP 502: Bad Gateway/);
    expect(erreur.message).toMatch(/redécoupée jusqu'à 125/);
    expect(sorteDErreurLotus(erreur.message)).toBe("serveur");
    // 500, puis 250, puis 125 : chacune essayée deux fois.
    expect(s.demandes.map(d => d.limit)).toEqual([500, 500, 250, 250, 125, 125]);
  });

  it("une erreur de la requête elle-même (HTTP 400) n'est ni réessayée ni redécoupée", async () => {
    const s = serveur(juniperus, () => new Error("SPARQL HTTP 400: Bad Request"));
    await expect(lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, ...sansAttente })).rejects.toThrow(/HTTP 400/);
    expect(s.demandes).toHaveLength(1);
  });

  it("une pause entre deux requêtes ; le plafond par plante est tenu", async () => {
    const pauses: number[] = [];
    const s = serveur(juniperus);
    const lu = await lireTaxonParPages(JUNIPERUS, { lireSparql: s.lireSparql, taille: 60, plafond: 100, pauseMs: 2000, sleep: async ms => void pauses.push(ms) });
    expect(s.demandes).toEqual([
      { offset: 0, limit: 60 },
      { offset: 60, limit: 40 },
    ]);
    expect(pauses).toEqual([2000]);
    expect(lu.bindings.length).toBeGreaterThanOrEqual(100);
  });
});
