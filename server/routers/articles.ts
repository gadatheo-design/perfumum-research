/**
 * Lot R1, partie 3 : la page d'un article (/articles/:id), une fiche de bibliography_entries.
 *
 * `page({ id, offset, limit })` est publique et ne fait que lire (server/db/pageArticle.ts).
 * NOT_FOUND si la fiche n'existe pas, ou si elle est masquée (créée par l'import des sources de
 * Ted, pas encore publiée) et que l'appel vient d'un visiteur. La composition rapportée se lit par
 * pages de 500 couples au plus (`offset`, `limit`).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasqueesPour } from "../db/plantesMasquees";
import { pageDeLArticle } from "../db/pageArticle";
import { SQL_OFFSET_MAX } from "../db/sqlInt";
import { COUPLES_PAR_PAGE } from "../../shared/articles";

const INTROUVABLE = () => new TRPCError({ code: "NOT_FOUND", message: "Article introuvable." });

export const articlesRouter = router({
  page: publicProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
        limit: z.number().int().min(1).max(COUPLES_PAR_PAGE).default(COUPLES_PAR_PAGE),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const fiches = await fichesMasquees();
      if (!admin && fiches.has(input.id)) throw INTROUVABLE();
      const page = await pageDeLArticle({
        ...input,
        admin,
        plantesMasquees: await plantesMasqueesPour(ctx.user),
        fichesMasquees: fiches,
      });
      if (!page) throw INTROUVABLE();
      return page;
    }),
});
