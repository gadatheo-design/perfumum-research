import { z } from "zod";
import { plantesMasqueesPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router, adminProcedure } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { molecules, plants, recettes } from "../../drizzle/schema";

export const linkingCoverageRouter = router({
  // Get overall coverage statistics
  getStats: adminProcedure.query(async () => {
    return db.getLinkingCoverageStats();
  }),

  // Auto-link molecules to recettes (dry run)
  previewAutoLink: adminProcedure
    .input(z.object({
      maxLinks: z.number().default(50),
    }))
    .query(async ({ input }) => {
      return db.autoLinkMoleculeRecettes({ maxLinks: input.maxLinks, dryRun: true });
    }),

  // Execute auto-link molecule-recette
  executeAutoLink: adminProcedure
    .input(z.object({
      maxLinks: z.number().default(50),
    }))
    .mutation(async ({ input }) => {
      return db.autoLinkMoleculeRecettes({ maxLinks: input.maxLinks, dryRun: false });
    }),

  // Auto-link plants to molecules (dry run)
  previewPlantMoleculeAutoLink: adminProcedure
    .input(z.object({
      maxLinks: z.number().default(50),
    }))
    .query(async ({ input }) => {
      return db.autoLinkPlantMolecules({ maxLinks: input.maxLinks, dryRun: true });
    }),

  // Execute plant-molecule auto-link
  executePlantMoleculeAutoLink: adminProcedure
    .input(z.object({
      maxLinks: z.number().default(50),
    }))
    .mutation(async ({ input }) => {
      return db.autoLinkPlantMolecules({ maxLinks: input.maxLinks, dryRun: false });
    }),

  // Get plant-molecule audit stats
  getPlantMoleculeAuditStats: publicProcedure.query(async ({ ctx }) => {
    return db.getPlantMoleculeAuditStats(await plantesMasqueesPour(ctx.user));
  }),
})

