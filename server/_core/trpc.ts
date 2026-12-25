import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from '@shared/const';
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";
import { publicErrorMessage } from "./apiError";
import { MESSAGE_LECTURE_SEULE, siteEnLectureSeule } from "./lectureSeule";

/**
 * Classe d'accès d'une procédure, lisible sans l'exécuter
 * (`procedure._def.meta`). Absente : procédure publique. Le test de fumée
 * (server/api-smoke.test.ts) s'en sert pour savoir ce qui est réellement
 * ouvert sans connexion.
 */
export type ProcedureMeta = { access?: "protected" | "admin" };

const t = initTRPC.context<TrpcContext>().meta<ProcedureMeta>().create({
  transformer: superjson,
  // Format d'erreur unique (voir apiError.ts) : code, message, identifiant de
  // requête. Le texte d'une requête SQL refusée ne part plus chez le client.
  errorFormatter({ shape, error, ctx }) {
    return {
      ...shape,
      message: publicErrorMessage(error.code, shape.message, error.cause ?? error),
      data: {
        ...shape.data,
        requestId: ctx?.req?.requestId,
      },
    };
  },
});

export const router = t.router;
/**
 * Fusionne plusieurs routeurs en un seul. Si un nom de procédure existe dans
 * deux d'entre eux, c'est celui du DERNIER argument qui l'emporte.
 */
export const mergeRouters = t.mergeRouters;

/** Lot X1 : sur un site d'essai en lecture seule, toute mutation est refusée d'abord, avant même les droits. */
const refuserLesMutations = t.middleware(({ type, next }) => {
  if (type === "mutation" && siteEnLectureSeule()) throw new TRPCError({ code: "FORBIDDEN", message: MESSAGE_LECTURE_SEULE });
  return next();
});

export const publicProcedure = t.procedure.use(refuserLesMutations);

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

export const protectedProcedure = t.procedure.meta({ access: "protected" }).use(refuserLesMutations).use(requireUser);

/**
 * Réservée à l'administration. Deux refus distincts (lot D0) :
 *   - sans session : UNAUTHORIZED (401), le même que `protectedProcedure` —
 *     le client renvoie alors à la connexion ;
 *   - avec une session sans rôle administrateur : FORBIDDEN (403).
 */
export const adminProcedure = t.procedure.meta({ access: "admin" }).use(refuserLesMutations).use(
  t.middleware(async opts => {
    const { ctx, next } = opts;

    if (!ctx.user) {
      throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
    }
    if (ctx.user.role !== 'admin') {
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
