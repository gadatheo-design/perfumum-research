/**
 * Poids des réponses (lot P) : ce qu'une procédure publique de lecture
 * renvoie, pesé dans le format du fil (superjson, comme le serveur).
 *
 * Chaque procédure publique de lecture est appelée sans session :
 *   - sans argument quand elle l'accepte, sinon avec le plus petit argument
 *     valide (server/test-support/appel-procedures.ts) ;
 *   - une seconde fois « au plus large » quand elle a un champ `limit` : avec
 *     la plus grande limite que sa validation accepte. C'est la plus grosse
 *     page qu'un visiteur peut demander.
 *
 * Utilisé par tools/mesure-reponses.ts (qui écrit docs/perf/reponses-publiques.tsv)
 * et par server/poids-des-reponses.test.ts, sur la base de test à l'échelle
 * (TEST_DB_ECHELLE=reelle pnpm test:db:load).
 */
import superjson from "superjson";
import { withMysqlConnection } from "../db/mysqlPool";
import { allProcedures, callProcedure, createPublicContext, NETWORK_CUT, optionsInput, widestInput, type Outcome } from "./appel-procedures";

/** 2 Mo : au-delà, une réponse publique est un défaut. */
export const RESPONSE_LIMIT_BYTES = 2 * 1024 * 1024;

/** 500 Ko : cible des données chargées au premier affichage d'une page de liste. */
export const PAGE_DATA_TARGET_BYTES = 500 * 1024;

/** En dessous, la base n'est pas « à l'échelle » : la mesure ne dirait rien. */
export const SCALE_MIN_MOLECULES = 7000;

export type Weight = {
  name: string;
  /** « aucun », « minimal », ou « limit=1000 » pour l'appel au plus large. */
  argument: string;
  outcome: Outcome["kind"];
  detail?: string;
  /** Octets de la réponse ; absent si la procédure n'a pas répondu. */
  bytes?: number;
  /** Longueur de la liste renvoyée : la réponse, ou sa plus longue liste de premier niveau. */
  rows?: number;
  ms: number;
};

function rowCount(output: unknown): number | undefined {
  if (Array.isArray(output)) return output.length;
  if (!output || typeof output !== "object") return undefined;
  const lists = Object.values(output as Record<string, unknown>).filter(Array.isArray) as unknown[][];
  return lists.length ? Math.max(...lists.map(list => list.length)) : undefined;
}

export function weightOf(output: unknown): number {
  return Buffer.byteLength(JSON.stringify(superjson.serialize(output)) ?? "", "utf8");
}

/** Nombre de molécules de la base : dit si elle est à l'échelle. */
export async function moleculeCount(): Promise<number> {
  return withMysqlConnection(async connection => {
    const [rows] = (await connection.query("SELECT COUNT(*) AS n FROM molecules")) as unknown as [{ n: number }[]];
    return Number(rows[0]?.n ?? 0);
  });
}

/** Pèse toutes les procédures publiques de lecture. Le réseau sortant est coupé le temps de la mesure. */
export async function weighPublicQueries(onProgress?: (done: number, total: number) => void): Promise<Weight[]> {
  const queries = allProcedures().filter(p => p.type === "query" && !p.access);
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error(NETWORK_CUT);
  }) as typeof fetch;
  const weights: Weight[] = [];
  try {
    for (const [index, procedure] of queries.entries()) {
      const calls: { argument?: string; forced?: { input: unknown } }[] = [{}];
      const widest = widestInput(procedure.name);
      if (widest) calls.push({ argument: `limit=${widest.limit}`, forced: { input: widest.input } });
      const options = optionsInput(procedure.name);
      if (options) {
        calls.push({
          argument: [...(widest ? [`limit=${widest.limit}`] : []), ...options.keys.map(key => `${key}=oui`)].join(" "),
          forced: { input: options.input },
        });
      }
      for (const call of calls) {
        const started = performance.now();
        const result = await callProcedure(procedure.name, createPublicContext(), call.forced);
        weights.push({
          name: procedure.name,
          argument: call.argument ?? (result.withArgument ? "minimal" : "aucun"),
          outcome: result.kind,
          detail: "detail" in result ? result.detail : undefined,
          bytes: result.kind === "ok" ? weightOf(result.output) : undefined,
          rows: result.kind === "ok" ? rowCount(result.output) : undefined,
          ms: performance.now() - started,
        });
      }
      onProgress?.(index + 1, queries.length);
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  return weights;
}

export const megabytes = (bytes: number) => `${(bytes / 1_048_576).toFixed(2).replace(".", ",")} Mo`;
export const kilobytes = (bytes: number) => `${Math.round(bytes / 1024)} Ko`;
