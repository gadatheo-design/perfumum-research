import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

/**
 * Classe d'accès d'une procédure, lisible sans l'exécuter
 * (`procedure._def.meta`). Absente : procédure publique. Le test de fumée
 * (server/api-smoke.test.ts) s'en sert pour savoir ce qui est réellement
 * ouvert sans connexion.
 */
export type ProcedureMeta = { access?: "protected" | "admin" };

const t = initTRPC.context<TrpcContext>().meta<ProcedureMeta>().create({
  transformer: superjson,
});

export const router = t.router;
/**
 * Fusionne plusieurs routeurs en un seul. Si un nom de procédure existe dans
 * deux d'entre eux, c'est celui du DERNIER argument qui l'emporte.
 */
export const mergeRouters = t.mergeRouters;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async opts => {
  const { ctx, next } = opts;

  if (!ctx.user) {
    throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  }

  return next({
    ctx: {
      ...ctx,
      user: ctx.user,
    },
  });
});

export const protectedProcedure = t.procedure.meta({ access: "protected" }).use(requireUser);

export const adminProcedure = t.procedure.meta({ access: "admin" }).use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user || ctx.user.role !== 'admin') {
      throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
    }

    return next({
      ctx: {
        ...ctx,
        user: ctx.user,
      },
    });
  }),
);
