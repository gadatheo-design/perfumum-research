/**
 * Lot L3 : ce que les tests sur base des liens de littérature partagent. Toutes les lignes créées
 * portent un nom ou une clé « essai L3 <jeton> » et sont retirées à la fin.
 */
import fs from "node:fs";
import { vi } from "vitest";
import type { TrpcContext } from "../../_core/context";
import { createOpenAlexClient, type OpenAlexClient } from "../../_core/openalex";
import { withMysqlConnection } from "../../db/mysqlPool";
import { rejouer, reponsesEnregistrees } from "../pilote/rejouer";
import { lotusQueryForTaxon, type Binding } from "../../bibliographie/lotus";
import { SPARQL_ENDPOINT } from "../../utils/sparql";
import { ENREGISTREMENT_LOT_DOI, enregistrementDuPassage, LIMITE_ENREGISTREE } from "./donnees";
import { PASSAGES_ENREGISTRES } from "../pilote/rejouer";

export async function sql(requete: string, params: unknown[] = []): Promise<Array<Record<string, any>>> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, any>>;
  });
}

export async function inserer(requete: string, params: unknown[] = []): Promise<number> {
  return withMysqlConnection(async conn => {
    const [res] = await conn.query(requete, params);
    return Number((res as { insertId: number }).insertId);
  });
}

export function contexte(role: "admin" | "user" | null, id = 7): TrpcContext {
  return {
    user: role ? ({ id, openId: `litterature-${role}`, name: "Test littérature", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as unknown as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as unknown as TrpcContext["res"],
  };
}

/** Wikidata (et Europe PMC) par les réponses enregistrées du pilote : `fetch` global remplacé. */
export function rejouerLeReseau(): { appels: string[]; inconnues: string[] } {
  const r = rejouer();
  vi.stubGlobal("fetch", fetchDesPagesLotus(r.fetch, r.appels));
  return { appels: r.appels, inconnues: r.inconnues };
}

function adresseSparql(requete: string): string {
  const url = new URL(SPARQL_ENDPOINT);
  url.searchParams.set("query", requete.trim());
  url.searchParams.set("format", "json");
  return url.toString();
}

/**
 * Lot L4 : la lecture de LOTUS demande des pages rangées (lotusQueryForTaxonPage). Le pilote a
 * enregistré la requête d'un seul tenant (lotusQueryForTaxon, LIMIT 150) : une page est découpée
 * dans cet enregistrement comme le ferait Wikidata — lignes de la sous-requête rangées par
 * composé, référence, InChIKey et nom, puis OFFSET et LIMIT. Vérifié sur des pages réelles par
 * server/lotus-pages.test.ts. Une page au-delà de ce qui a été enregistré n'est pas servie.
 */
function fetchDesPagesLotus(suite: typeof fetch, appels: string[]): typeof fetch {
  const enregistrees = reponsesEnregistrees();
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const requete = url.startsWith(SPARQL_ENDPOINT) ? (new URL(url).searchParams.get("query") ?? "") : "";
    const page = /LIMIT (\d+)\s+OFFSET (\d+)/.exec(requete);
    const qid = /\?st ps:P703 wd:(Q\d+) \./.exec(requete)?.[1];
    if (!page || !qid) return suite(input, init);
    const [limit, offset] = [Number(page[1]), Number(page[2])];
    const enregistrement = enregistrees.get(adresseSparql(lotusQueryForTaxon(qid, LIMITE_ENREGISTREE)));
    if (!enregistrement || offset + limit > LIMITE_ENREGISTREE) return suite(input, init);
    appels.push(url);
    const corps = enregistrement.corps as { head: unknown; results: { bindings: Binding[] } };
    const groupes = new Map<string, Binding[]>();
    for (const b of corps.results.bindings) {
      const k = ["compound", "ref", "inchikey", "compoundLabel"].map(v => b[v]?.value ?? "").join("\u0000");
      groupes.set(k, [...(groupes.get(k) ?? []), b]);
    }
    const rangees = [...groupes.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, g]) => g);
    const bindings = rangees.slice(offset, offset + limit).flat();
    return new Response(JSON.stringify({ head: corps.head, results: { bindings } }), { status: 200, headers: { "content-type": "application/sparql-results+json" } });
  }) as typeof fetch;
}

type EnregistrementLotDoi = { demande: string; statut: number; entetes: Record<string, string>; corps: { results: Array<{ doi: string }> } };

const lire = (fichier: string) => JSON.parse(fs.readFileSync(fichier, "utf8")) as EnregistrementLotDoi;

/**
 * Un `fetch` qui répond aux lots de DOI par des enregistrements : une demande qui porte une partie
 * de leurs DOI (mêmes champs) reçoit la partie correspondante des réponses enregistrées. Une autre
 * demande passe à `autre` (ou échoue). `sauf` retire des articles des réponses (DOI « introuvable »).
 */
function fetchDesLotsDeDoi(enregistrements: EnregistrementLotDoi[], sauf: string[], appels: string[], autre?: typeof fetch): typeof fetch {
  const enregistres = new Set(enregistrements.flatMap(e => dois(e.demande) ?? []));
  const champs = sansFiltre(enregistrements[0].demande);
  const articles = enregistrements.flatMap(e => e.corps.results);
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const demandes = dois(url);
    if (demandes && sansFiltre(url) === champs) {
      appels.push(url);
      if (demandes.some(doi => !enregistres.has(doi))) throw new Error(`Demande non enregistrée : ${decodeURIComponent(url)}`);
      const results = articles.filter(w => demandes.some(doi => w.doi.endsWith(doi)) && !sauf.some(doi => w.doi.endsWith(doi)));
      const corps = { ...enregistrements[0].corps, meta: { count: results.length }, results };
      return new Response(JSON.stringify(corps), { status: enregistrements[0].statut, headers: enregistrements[0].entetes });
    }
    if (autre) return autre(input, init);
    appels.push(url);
    throw new Error(`Demande non enregistrée : ${decodeURIComponent(url)}`);
  }) as typeof fetch;
}

/** Le client OpenAlex de « Appliquer » (méthode A en masse) : le lot de DOI enregistré, rien d'autre. */
export function openalexLotDoi(sauf: string[] = []): { client: OpenAlexClient; appels: string[] } {
  const appels: string[] = [];
  const faux = fetchDesLotsDeDoi([lire(ENREGISTREMENT_LOT_DOI)], sauf, appels);
  return { client: createOpenAlexClient({ apiKey: null, fetch: faux, sleep: async () => undefined }), appels };
}

/**
 * Le réseau de « Enregistrer les candidats » : les réponses enregistrées du pilote (Wikidata, Europe
 * PMC par le `fetch` global ; OpenAlex par le client) et les lots de DOI enregistrés des passages.
 */
export function reseauDesCandidats(): { client: OpenAlexClient; appelsLotDoi: string[]; inconnues: string[] } {
  const r = rejouer();
  vi.stubGlobal("fetch", r.fetch);
  const appelsLotDoi: string[] = [];
  const enregistrements = PASSAGES_ENREGISTRES.map(p => enregistrementDuPassage(p.type, p.id)).filter(f => fs.existsSync(f)).map(lire);
  const faux = fetchDesLotsDeDoi(enregistrements, [], appelsLotDoi, r.fetch);
  return { client: createOpenAlexClient({ apiKey: null, fetch: faux, sleep: async () => undefined }), appelsLotDoi, inconnues: r.inconnues };
}

/** Les DOI du filtre d'une demande « /works?filter=doi:a|b ». */
function dois(url: string): string[] | null {
  const filtre = new URL(url).searchParams.get("filter");
  return filtre?.startsWith("doi:") ? filtre.slice(4).split("|") : null;
}

function sansFiltre(url: string): string {
  const u = new URL(url);
  u.searchParams.delete("filter");
  return decodeURIComponent(u.toString());
}
