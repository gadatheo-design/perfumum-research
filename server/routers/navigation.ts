import { z } from "zod";
import { cleDesMasquesPour, masquerPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { CACHE_TTL, withCache } from "../cache";

export const navigationRouter = router({
  getFeaturedItems: publicProcedure.query(async ({ ctx }) => {
    // Lot N3d, C10 : la clé porte l'état des plantes masquées (un administrateur les voit).
    return await withCache(
      `navigation:featured_items:${await cleDesMasquesPour(ctx.user)}`,
      () => db.getMegaMenuFeaturedItems(masquerPour(ctx.user)),
      CACHE_TTL.MEDIUM
    );
  }),
})

