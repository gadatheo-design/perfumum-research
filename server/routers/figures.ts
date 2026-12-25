/**
 * Lot R4 : les figures du site, en lecture. `portrait({ type: 'plante', id, groupe?, offset? })` est
 * publique et rend la spécification du portrait aux cinq échelles (server/db/portrait.ts).
 * NOT_FOUND si la fiche n'existe pas, ou si elle est masquée et que l'appel vient d'un visiteur.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasquees } from "../db/plantesMasquees";
import { lirePortrait } from "../db/portrait";
import { SQL_OFFSET_MAX } from "../db/sqlInt";

const INTROUVABLE = () => new TRPCError({ code: "NOT_FOUND", message: "Fiche introuvable." });

export const figuresRouter = router({
  portrait: publicProcedure
    .input(
      z.object({
        type: z.literal("plante"),
        id: z.number().int().positive(),
        /** Une page d'un groupe (1 000 marques par page) ; les autres groupes commencent à 0. */
        groupe: z.string().max(80).optional(),
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).optional(),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const masquees = await plantesMasquees();
      if (!admin && masquees.has(input.id)) throw INTROUVABLE();
      const spec = await lirePortrait({
        id: input.id,
        admin,
        plantesMasquees: masquees,
        fichesMasquees: await fichesMasquees(),
        page: input.groupe ? { groupe: input.groupe, offset: input.offset ?? 0 } : undefined,
      });
      if (!spec) throw INTROUVABLE();
      return spec;
    }),
});
