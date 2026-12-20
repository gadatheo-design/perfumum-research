import { z } from "zod";
import { masquerPour, plantesMasqueesPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";

export const fullProfilesRouter = router({
  getMolecule: publicProcedure
    .input(z.number())
    .query(async ({ ctx, input }) => {
      return db.getFullMoleculeProfile(input, masquerPour(ctx.user));
    }),
  getPlant: publicProcedure
    .input(z.number())
    .query(async ({ ctx, input }) => {
      return db.getFullPlantProfile(input, masquerPour(ctx.user));
    }),
  getTerroir: publicProcedure
    .input(z.number())
    .query(async ({ ctx, input }) => {
      return db.getFullTerroirProfile(input, await plantesMasqueesPour(ctx.user));
    }),
})

