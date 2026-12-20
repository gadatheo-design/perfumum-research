import { z } from "zod";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";

// Lot N4 : terpene_synergies est archivée et vidée, ses synergies reportées dans
// molecule_synergies. Ces deux procédures gardent leur nom et lisent molecule_synergies
// (server/db/accords.ts) : type (ou `null`, type non précisé) et description, sans note de
// compatibilité. Plus aucune écriture dans terpene_synergies.
export const terpeneSynergiesRouter = router({
  listAll: publicProcedure.query(async () => {
    return await db.getAllTerpeneSynergies();
  }),
  getByPair: publicProcedure
    .input(z.object({
      terpene1Id: z.number(),
      terpene2Id: z.number(),
    }))
    .query(async ({ input }) => {
      return await db.getTerpeneSynergyByPair(input.terpene1Id, input.terpene2Id);
    }),
})

