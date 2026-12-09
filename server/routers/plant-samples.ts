import { z } from "zod";
import { publicProcedure, protectedProcedure, router, adminProcedure } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { PLANT_SAMPLE_STOCK_FIELDS, publicView } from "../_core/publicView";
import { getAllPlantSamples, getPlantSampleById, getPlantSamplesByPlant } from "../db/plants";

export const plantSamplesRouter = router({
  getAll: adminProcedure.query(async () => {
    return getAllPlantSamples();
  }),
  getByPlant: publicProcedure
    .input(z.object({ plantId: z.number() }))
    .query(async ({ input, ctx }) => {
      // La fiche plante publique liste les échantillons ; les champs de stock
      // (lot, quantités, emplacement, prix) restent à l'administration.
      return publicView(ctx.user, await getPlantSamplesByPlant(input.plantId), PLANT_SAMPLE_STOCK_FIELDS);
    }),
  getById: adminProcedure
    .input(z.object({ id: z.number() }))
    .query(async ({ input }) => {
      return getPlantSampleById(input.id);
    }),
})

