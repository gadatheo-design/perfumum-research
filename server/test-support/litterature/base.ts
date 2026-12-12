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
import { ENREGISTREMENT_LOT_DOI } from "./donnees";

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
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}

/** Wikidata (et Europe PMC) par les réponses enregistrées du pilote : `fetch` global remplacé. */
export function rejouerLeReseau(): { appels: string[]; inconnues: string[] } {
  const r = rejouer();
  vi.stubGlobal("fetch", r.fetch);
  return { appels: r.appels, inconnues: r.inconnues };
}

/**
 * Le client OpenAlex de « Appliquer » : il ne répond que par l'enregistrement du lot de DOI. Une
 * demande qui porte une partie de ses DOI (mêmes champs) reçoit la partie correspondante de la
 * réponse enregistrée ; toute autre demande échoue. `sauf` retire des articles de la réponse
 * (pour qu'un DOI soit « introuvable »).
 */
export function openalexLotDoi(sauf: string[] = []): { client: OpenAlexClient; appels: string[] } {
  const enregistrement = JSON.parse(fs.readFileSync(ENREGISTREMENT_LOT_DOI, "utf8")) as {
    demande: string;
    statut: number;
    entetes: Record<string, string>;
    corps: { results: Array<{ doi: string }> };
  };
  const appels: string[] = [];
  const faux = (async (input: RequestInfo | URL) => {
    const url = String(input);
    appels.push(url);
    const demandes = dois(url);
    const enregistres = dois(enregistrement.demande);
    if (!demandes || !enregistres || demandes.some(doi => !enregistres.includes(doi)) || sansFiltre(url) !== sansFiltre(enregistrement.demande)) {
      throw new Error(`Demande non enregistrée : ${decodeURIComponent(url)}`);
    }
    const results = enregistrement.corps.results.filter(w => demandes.some(doi => w.doi.endsWith(doi)) && !sauf.some(doi => w.doi.endsWith(doi)));
    const corps = { ...enregistrement.corps, results };
    return new Response(JSON.stringify(corps), { status: enregistrement.statut, headers: enregistrement.entetes });
  }) as typeof fetch;
  return { client: createOpenAlexClient({ apiKey: null, fetch: faux, sleep: async () => undefined }), appels };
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
