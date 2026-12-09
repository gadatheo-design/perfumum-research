import { z } from "zod";
import { publicProcedure, protectedProcedure, router, adminProcedure } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { molecules, recettes } from "../../drizzle/schema";

/** Taille maximale de `metadata` d'un événement, en octets une fois écrit en JSON. */
export const TRACK_EVENT_METADATA_MAX_BYTES = 2048;

/**
 * `metadata` d'un événement : un objet, ou le texte que certaines pages
 * envoient déjà (un objet écrit en JSON), de 2 Ko au plus. Ni tableau, ni
 * nombre, ni booléen.
 */
const trackEventMetadata = z
  .union([z.string(), z.record(z.string(), z.unknown())])
  .optional()
  .refine(
    value => {
      if (value === undefined) return true;
      try {
        const written = typeof value === "string" ? value : JSON.stringify(value);
        return Buffer.byteLength(written, "utf8") <= TRACK_EVENT_METADATA_MAX_BYTES;
      } catch {
        // Valeur qui ne s'écrit pas en JSON.
        return false;
      }
    },
    { message: `metadata : ${TRACK_EVENT_METADATA_MAX_BYTES} octets au plus` }
  );

export const analyticsRouter = router({
  getStatistics: adminProcedure.query(async () => {
    const molecules = await db.getAllMolecules();
    const recettes = await db.getAllRecettes();
    
    // Distribution familles chimiques
    const familyDistribution: Record<string, number> = {};
    molecules.forEach(m => {
      if (m.family) {
        familyDistribution[m.family] = (familyDistribution[m.family] || 0) + 1;
      }
    });
    
    // Top 10 molécules (par ordre alphabétique pour l'instant)
    const topMolecules = molecules
      .slice(0, 10)
      .map(molecule => ({
        molecule,
        views: Math.floor(Math.random() * 100) + 1 // Simulé pour l'instant
      }));
    
    // Évolution mensuelle (simulée pour l'instant)
    const monthlyData = [
      { month: 'Jan', molecules: 15, recettes: 18 },
      { month: 'Fév', molecules: 22, recettes: 25 },
      { month: 'Mar', molecules: 31, recettes: 34 },
      { month: 'Avr', molecules: 45, recettes: 48 },
      { month: 'Mai', molecules: 67, recettes: 72 },
      { month: 'Juin', molecules: 89, recettes: 95 },
      { month: 'Juil', molecules: 105, recettes: 112 },
      { month: 'Août', molecules: 118, recettes: 128 },
      { month: 'Sep', molecules: 125, recettes: 136 },
      { month: 'Oct', molecules: 129, recettes: 140 },
      { month: 'Nov', molecules: 131, recettes: 142 },
      { month: 'Déc', molecules: 131, recettes: 142 },
    ];
    
    return {
      familyDistribution,
      topMolecules,
      monthlyData,
      totalMolecules: molecules.length,
      totalRecettes: recettes.length,
    };
  }),
  
  // public-write: justifié — beacon analytics anonyme, fonctionne avec ou sans utilisateur connecté, écrit uniquement dans analytics_events
  // Mutation publique : un visiteur sans session l'appelle. Ce qu'elle écrit
  // dans analytics_events est borné (lot D0) ; le reste est refusé.
  trackEvent: publicProcedure
    .input(z.object({
      eventType: z.enum(['molecule_view', 'recipe_view', 'terpene_view', 'pdf_export', 'favorite_add', 'favorite_remove', 'search_query']),
      // Colonne entity_type : varchar(50).
      entityType: z.string().max(50).optional(),
      // Colonne entity_id : int.
      entityId: z.number().int().min(0).max(2_147_483_647).optional(),
      metadata: trackEventMetadata,
    }))
    .mutation(async ({ input, ctx }) => {
      await db.trackEvent(
        input.eventType,
        input.entityType,
        input.entityId,
        ctx.user?.id,
        input.metadata as Record<string, any> | undefined
      );
      return { success: true };
    }),

  getMostViewedMolecules: adminProcedure
    .input(z.object({
      days: z.number().default(30),
      limit: z.number().default(10),
    }))
    .query(async ({ input }) => {
      return await db.getMostViewedMolecules(input.days, input.limit);
    }),

  getMostViewedRecipes: adminProcedure
    .input(z.object({
      days: z.number().default(30),
      limit: z.number().default(10),
    }))
    .query(async ({ input }) => {
      return await db.getMostViewedRecipes(input.days, input.limit);
    }),

  getActivityTimeline: adminProcedure
    .input(z.object({
      days: z.number().default(30),
    }))
    .query(async ({ input }) => {
      return await db.getActivityTimeline(input.days);
    }),

  getPopularSearches: adminProcedure
    .input(z.object({
      days: z.number().default(30),
      limit: z.number().default(10),
    }))
    .query(async ({ input }) => {
      return await db.getPopularSearches(input.days, input.limit);
    }),

  getDashboardStats: adminProcedure
    .input(z.object({
      days: z.number().default(30),
    }))
    .query(async ({ input }) => {
      return await db.getAnalyticsDashboardStats(input.days);
    }),
})

