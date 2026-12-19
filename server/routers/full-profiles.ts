import { z } from "zod";
import { plantesMasqueesPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";

export const fullProfilesRouter = router({
  getMolecule: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return db.getFullMoleculeProfile(input);
    }),
  getPlant: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return db.getFullPlantProfile(input);
    }),
  getTerroir: publicProcedure
    .input(z.number())
    .query(async ({ ctx, input }) => {
      return db.getFullTerroirProfile(input, await plantesMasqueesPour(ctx.user));
    }),
})

