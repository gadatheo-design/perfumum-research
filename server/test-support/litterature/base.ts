/**
 * Lot L3 : ce que les tests sur base des liens de littérature partagent. Toutes les lignes créées
 * portent un nom ou une clé « essai L3 <jeton> » et sont retirées à la fin.
 */
import fs from "node:fs";
import { vi } from "vitest";
import type { TrpcContext } from "../../_core/context";
import { createOpenAlexClient, type OpenAlexClient } from "../../_core/openalex";
import { withMysqlConnection } from "../../db/mysqlPool";
import { rejouer } from "../pilote/rejouer";
import { ENREGISTREMENT_LOT_DOI, enregistrementDuPassage } from "./donnees";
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
  vi.stubGlobal("fetch", r.fetch);
  return { appels: r.appels, inconnues: r.inconnues };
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
