import { z } from "zod";
import { cleDesMasquesPour, masquerPour } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { CACHE_KEYS, CACHE_TTL, withCache } from "../cache";
import { QUICK_SEARCH_LIMIT, QUICK_SEARCH_QUERY_MAX, quickSearch } from "../db/recherche-rapide";

/** Le plus grand nombre de résultats que `search.global` rend, toutes catégories ensemble. */
export const GLOBAL_SEARCH_LIMIT_MAX = 200;

export const searchRouter = router({
  // Recherche de l'en-tête (lot P) : faite par la base, dans les noms, les
  // synonymes et le numéro CAS. Vingt résultats par type au plus, et le total.
  rapide: publicProcedure
    .input(z.object({
      query: z.string().trim().min(1).max(QUICK_SEARCH_QUERY_MAX),
      limit: z.number().int().min(1).max(QUICK_SEARCH_LIMIT).default(QUICK_SEARCH_LIMIT),
    }))
    .query(async ({ ctx, input }) => {
      // Lot N3d, C10 : la clé porte l'état des plantes masquées (un administrateur les voit).
      return await withCache(
        `search:rapide:${input.limit}:${input.query.toLowerCase()}:${await cleDesMasquesPour(ctx.user)}`,
        () => quickSearch(input.query, input.limit, masquerPour(ctx.user)),
        CACHE_TTL.SHORT
      );
    }),
  global: publicProcedure
    // Une limite a un plafond (lot P) : les pages demandent 10, 30, 50 ou 100. Sans lui, la clé du
    // cache, qui porte la limite depuis le lot N3d, laissait passer 3,8 Mo pour limit=100000.
    .input(z.object({ query: z.string(), limit: z.number().int().min(1).max(GLOBAL_SEARCH_LIMIT_MAX).optional() }))
    .query(async ({ ctx, input }) => {
      // Cache les résultats de recherche pendant 1 minute
      return await withCache(
        `${CACHE_KEYS.SEARCH_GLOBAL(input.query)}:${input.limit ?? ""}:${await cleDesMasquesPour(ctx.user)}`,
        () => db.globalSearch(input.query, input.limit, masquerPour(ctx.user)),
        CACHE_TTL.SHORT
      );
    }),
  // Synonymes olfactifs - récupère les synonymes d'un terme
  getSynonyms: publicProcedure
    .input(z.object({ term: z.string() }))
    .query(async ({ input }) => {
      return db.getOlfactiveSynonyms(input.term);
    }),
  // Expansion de requête - étend une requête avec ses synonymes
  expandQuery: publicProcedure
    .input(z.object({ query: z.string() }))
    .query(async ({ input }) => {
      return db.expandOlfactiveSearchQuery(input.query);
    }),
  // Catégorisation - identifie le domaine olfactif d'un terme
  categorizeTerm: publicProcedure
    .input(z.object({ term: z.string() }))
    .query(async ({ input }) => {
      return db.categorizeOlfactiveSearchTerm(input.term);
    }),
  // Statistiques du dictionnaire de synonymes
  getDictionaryStats: publicProcedure
    .query(async () => {
      return db.getOlfactiveDictionaryStats();
    }),
})

