import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";

export const recetteRouter = router({
  getById: publicProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return await db.getRecetteWithRelations(input.id);
    }),

  // /recipe-network — suite du 06.12 : les liens de la base (les deux tables
  // de composition, réunies comme sur la fiche), plus des liens tirés au hasard.
  getNetwork: publicProcedure.query(async () => {
    return await db.getRecipeCompositionNetwork();
  }),
})

