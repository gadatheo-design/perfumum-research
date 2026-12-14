/**
 * Appel d'une procédure sur la base de test, avec le plus petit argument
 * qu'accepte sa validation (lot B, étape 1 ; mis en commun au lot D0).
 *
 * Utilisé par server/api-smoke.test.ts, server/champs-sensibles.test.ts et
 * tools/inventaire-procedures.ts.
 */
import { TRPCError } from "@trpc/server";
import type { TrpcContext } from "../_core/context";
import type { ProcedureMeta } from "../_core/trpc";
import { appRouter } from "../routers";

export const NETWORK_CUT = "réseau coupé pour le test de fumée";
const CALL_TIMEOUT_MS = 20_000;

export type Outcome =
  | { kind: "ok" }
  | { kind: "absent" }
  | { kind: "argument" }
  | { kind: "externe"; detail: string }
  | { kind: "echec"; detail: string };

export type ProcedureDef = { type: string; meta?: ProcedureMeta };

export type ProcedureInfo = {
  name: string;
  type: "query" | "mutation" | "subscription";
  /** Absent : publique. */
  access?: ProcedureMeta["access"];
};

/** Toutes les procédures du serveur, triées par nom. */
export function allProcedures(): ProcedureInfo[] {
  const procedures = (appRouter as unknown as {
    _def: { procedures: Record<string, { _def: ProcedureDef }> };
  })._def.procedures;
  return Object.entries(procedures)
    .map(([name, p]) => ({ name, type: p._def.type as ProcedureInfo["type"], access: p._def.meta?.access }))
    .sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export function publicQueries(): string[] {
  const procedures = (appRouter as unknown as {
    _def: { procedures: Record<string, { _def: ProcedureDef }> };
  })._def.procedures;
  return Object.entries(procedures)
    .filter(([, p]) => p._def.type === "query" && !p._def.meta?.access)
    .map(([name]) => name)
    .sort();
}

type ZodLike = {
  def?: Record<string, unknown> & { type?: string };
  safeParse(value: unknown): { success: boolean };
};

const STRING_CANDIDATES = ["a", "name-1", "Q1001", "2026-01-01", "https://exemple.test/a", "a@exemple.test", "aaaaaaaaaa"];

/**
 * Plus petit argument valide pour un schéma zod : champs obligatoires
 * seulement, identifiant 1 (la base de test a une ligne 1 dans chaque table),
 * première valeur d'un enum, chaîne courte.
 */
function minimalValue(schema: ZodLike | undefined, text: string): unknown {
  const def = schema?.def;
  switch (def?.type) {
    case "number":
    case "int":
    case "bigint":
      return 1;
    case "string":
      return text;
    case "boolean":
      return false;
    case "date":
      return new Date("2026-01-01T12:00:00Z");
    case "enum":
      return Object.values(def.entries as Record<string, unknown>)[0];
    case "literal":
      return (def.values as unknown[])[0];
    case "array":
      return [minimalValue(def.element as ZodLike, text)];
    case "object":
      return Object.fromEntries(
        Object.entries(def.shape as Record<string, ZodLike>)
          .map(([key, child]) => [key, minimalValue(child, text)] as const)
          .filter(([, value]) => value !== undefined)
      );
    case "nullable":
    case "readonly":
    case "nonoptional":
      return minimalValue(def.innerType as ZodLike, text);
    case "pipe":
      return minimalValue(def.in as ZodLike, text);
    case "union":
      return minimalValue((def.options as ZodLike[])[0], text);
    case "record":
      return {};
    default:
      // optional, default, any, unknown… : rien à fournir.
      return undefined;
  }
}

/** Argument minimal accepté par la validation de la procédure, s'il en existe un. */
export function synthesizeInput(name: string): { found: boolean; input?: unknown } {
  const procedures = (appRouter as unknown as {
    _def: { procedures: Record<string, { _def: { inputs?: ZodLike[] } }> };
  })._def.procedures;
  const schema = procedures[name]._def.inputs?.[0];
  // Quelques procédures valident par une fonction, pas par un schéma zod.
  if (!schema || typeof schema.safeParse !== "function") return { found: false };
  for (const text of STRING_CANDIDATES) {
    const input = minimalValue(schema, text);
    if (schema.safeParse(input).success) return { found: true, input };
  }
  return { found: false };
}

/**
 * Argument « au plus large » d'une procédure paginée : son argument minimal,
 * avec la plus grande limite que sa validation accepte. Absent quand la
 * procédure n'a pas de champ `limit`. Sert à peser la plus grosse page qu'un
 * visiteur peut demander (lot P).
 */
export function widestInput(name: string): { limit: number; input: unknown } | undefined {
  const procedures = (appRouter as unknown as {
    _def: { procedures: Record<string, { _def: { inputs?: ZodLike[] } }> };
  })._def.procedures;
  const schema = procedures[name]._def.inputs?.[0];
  if (!schema || typeof schema.safeParse !== "function") return undefined;
  const minimal = synthesizeInput(name);
  const base = minimal.found && minimal.input && typeof minimal.input === "object" ? minimal.input : {};
  // La procédure a-t-elle un champ `limit` ? Une limite absurde est refusée, ou ignorée.
  if (schema.safeParse({ ...base, limit: "x" }).success) return undefined;
  for (const limit of [100_000, 10_000, 5_000, 2_000, 1_000, 500, 250, 200, 100, 50, 20, 10]) {
    const input = { ...base, limit };
    if (schema.safeParse(input).success) return { limit, input };
  }
  return undefined;
}

function unwrap(schema: ZodLike | undefined): ZodLike | undefined {
  let current = schema;
  for (let depth = 0; current && depth < 6; depth++) {
    const type = current.def?.type;
    if (type !== "optional" && type !== "default" && type !== "nullable" && type !== "prefault") break;
    current = current.def?.innerType as ZodLike | undefined;
  }
  return current;
}

/**
 * Le même appel, toutes les options booléennes du schéma à `true`
 * (`includeRelations`, `withDetails`…), ou `undefined` si le schéma n'en a
 * pas. Une option peut multiplier le poids d'une réponse sans toucher à
 * `limit` : `advancedSearch.crossSearch` passait de 1,6 à 5,7 Mo (lot P).
 */
export function optionsInput(name: string): { keys: string[]; input: unknown } | undefined {
  const procedures = (appRouter as unknown as {
    _def: { procedures: Record<string, { _def: { inputs?: ZodLike[] } }> };
  })._def.procedures;
  const schema = procedures[name]._def.inputs?.[0];
  if (!schema || typeof schema.safeParse !== "function") return undefined;
  const object = unwrap(schema);
  if (object?.def?.type !== "object") return undefined;
  const shape = (object.def.shape ?? {}) as Record<string, ZodLike>;
  const keys = Object.keys(shape).filter(key => unwrap(shape[key])?.def?.type === "boolean");
  if (keys.length === 0) return undefined;
  const widest = widestInput(name);
  const minimal = synthesizeInput(name);
  const base = widest?.input ?? (minimal.found && minimal.input && typeof minimal.input === "object" ? minimal.input : {});
  const input = { ...(base as Record<string, unknown>), ...Object.fromEntries(keys.map(key => [key, true])) };
  if (!schema.safeParse(input).success) return undefined;
  return { keys, input };
}

function errorChain(error: unknown): string {
  const parts: string[] = [];
  let current: unknown = error;
  for (let depth = 0; current && depth < 5; depth++) {
    const e = current as { message?: string; code?: string; cause?: unknown };
    parts.push([e.code, e.message].filter(Boolean).join(" "));
    current = e.cause;
  }
  // Drizzle répète la requête à chaque niveau : une ligne, bornée, suffit.
  const text = [...new Set(parts)].join(" ← ").replace(/\s+/g, " ");
  return text.length > 500 ? `${text.slice(0, 200)} … ${text.slice(-300)}` : text;
}

export function createPublicContext(): TrpcContext {
  return {
    req: {
      protocol: "https",
      headers: {},
      cookies: {},
      query: {},
      ip: "127.0.0.1",
      get: () => undefined,
      socket: { remoteAddress: "127.0.0.1" },
    } as unknown as TrpcContext["req"],
    res: {
      cookie: () => undefined,
      clearCookie: () => undefined,
      setHeader: () => undefined,
    } as unknown as TrpcContext["res"],
    user: null,
  };
}

/** Contexte d'un administrateur : pour lire, dans un test, une procédure réservée qui sert de référence. */
export function createAdminContext(): TrpcContext {
  const now = new Date("2026-01-01T12:00:00Z");
  return {
    ...createPublicContext(),
    user: {
      id: 999_001,
      openId: "test-admin",
      name: "Administrateur de test",
      email: "admin@exemple.test",
      loginMethod: "test",
      role: "admin",
      createdAt: now,
      updatedAt: now,
      lastSignedIn: now,
    } as TrpcContext["user"],
  };
}

export async function callProcedure(
  name: string,
  context: TrpcContext = createPublicContext(),
  /** Argument imposé : la procédure est appelée une fois, avec lui. */
  forced?: { input: unknown }
): Promise<Outcome & { withArgument: boolean; output?: unknown }> {
  const caller = appRouter.createCaller(context);
  const fn = name
    .split(".")
    .reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], caller) as (
    input?: unknown
  ) => Promise<unknown>;

  let output: unknown;
  const attempt = async (input: unknown): Promise<Outcome> => {
    let timer: NodeJS.Timeout | undefined;
    try {
      output = await Promise.race([
        fn(input),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error(`délai de ${CALL_TIMEOUT_MS / 1000} s dépassé`)),
            CALL_TIMEOUT_MS
          );
        }),
      ]);
      return { kind: "ok" };
    } catch (error) {
      const chain = errorChain(error);
      if (error instanceof TRPCError) {
        if (error.code === "BAD_REQUEST") return { kind: "argument" };
        // Ligne demandée absente : une réponse normale à un argument inventé.
        if (error.code === "NOT_FOUND") return { kind: "absent" };
        if (error.code === "UNAUTHORIZED" || error.code === "FORBIDDEN") {
          return {
            kind: "echec",
            detail: `déclarée publique, mais exige une connexion (${error.code})`,
          };
        }
      }
      if (chain.includes(NETWORK_CUT)) return { kind: "externe", detail: chain };
      return { kind: "echec", detail: chain };
    } finally {
      clearTimeout(timer);
    }
  };

  if (forced) return { ...(await attempt(forced.input)), withArgument: true, output };
  const bare = await attempt(undefined);
  if (bare.kind !== "argument") return { ...bare, withArgument: false, output };
  const empty = await attempt({});
  if (empty.kind !== "argument") return { ...empty, withArgument: false, output };
  const synthesized = synthesizeInput(name);
  if (synthesized.found) return { ...(await attempt(synthesized.input)), withArgument: true, output };
  // Validation par une fonction : on ne peut pas lire ce qu'elle attend.
  // Essai des formes les plus courantes (identifiant, chaîne, objet à id).
  for (const guess of [1, "a", { id: 1 }]) {
    const outcome = await attempt(guess);
    if (outcome.kind !== "argument") return { ...outcome, withArgument: true, output };
  }
  return { kind: "argument", withArgument: false };
}
