import { plantesMasqueesPour } from "../db/plantesMasquees";
import { publicProcedure, router, adminProcedure } from "../_core/trpc";
import * as db from "../db";

export const linkingCoverageRouter = router({
  // Get overall coverage statistics
  getStats: adminProcedure.query(async () => {
    return db.getLinkingCoverageStats();
  }),

  // Get plant-molecule audit stats
  getPlantMoleculeAuditStats: publicProcedure.query(async ({ ctx }) => {
    return db.getPlantMoleculeAuditStats(await plantesMasqueesPour(ctx.user));
  }),
})

