import { z } from "zod";
import { masquerPour, plantesMasqueesPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { plantMolecules } from "../../drizzle/schema";
import { couplesPageInput, moleculesDeLaPlante, plantesDeLaMolecule } from "../db/couplesParPages";

export const networkRouter = router({
  getRelationships: publicProcedure.query(async () => {
    return await db.getNetworkRelationships();
  }),
  
  // Nouveau: Réseau molécule-plante-terroir (procédure complète - peut être volumineuse)
  getMoleculePlantTerroirNetwork: publicProcedure.query(async ({ ctx }) => {
    return await db.getMoleculePlantTerroirNetwork(await plantesMasqueesPour(ctx.user));
  }),
  
  // Procédures séparées pour réduire la taille des payloads
  getNetworkEntities: publicProcedure.query(async ({ ctx }) => {
    const data = await db.getMoleculePlantTerroirNetwork(await plantesMasqueesPour(ctx.user));
    return data.entities;
  }),
  
  getNetworkPlantMoleculeRelations: publicProcedure.query(async ({ ctx }) => {
    const data = await db.getMoleculePlantTerroirNetwork(await plantesMasqueesPour(ctx.user));
    return data.relationships.plantMolecules;
  }),
  
  getNetworkTerroirPlantRelations: publicProcedure.query(async ({ ctx }) => {
    const data = await db.getMoleculePlantTerroirNetwork(await plantesMasqueesPour(ctx.user));
    return data.relationships.terroirPlants;
  }),
  
  // Molécules d'une plante avec pourcentages, par pages (lot L3, 14.12 : avec LOTUS, une
  // plante peut porter des milliers de couples).
  getPlantMoleculesWithPercentages: publicProcedure
    .input(z.object({ plantId: z.number(), ...couplesPageInput }))
    .query(async ({ input }) => {
      return moleculesDeLaPlante(input.plantId, input);
    }),
  
  // Plantes contenant une molécule avec pourcentages, par pages (lot L3, 14.12).
  getMoleculePlantsWithPercentages: publicProcedure
    .input(z.object({ moleculeId: z.number(), ...couplesPageInput }))
    .query(async ({ ctx, input }) => {
      return plantesDeLaMolecule(input.moleculeId, input, { masquer: masquerPour(ctx.user) });
    }),
})

