import { z } from "zod";
import { TRPCError } from "@trpc/server";
import {
  GEOCODE_BATCH_LIMIT,
  GEOCODING_ATTRIBUTION,
  GeocodingUnavailableError,
  assertGeocodingAvailable,
  geocodePlace,
  searchAddressFor,
} from "../_core/geocoding";
import { adminProcedure, publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";

type GeocodableOrigin = {
  id: number;
  name: string;
  region?: string | null;
  country?: string | null;
  latitude?: string | null;
  longitude?: string | null;
};

export const geographicOriginsRouter = router({
  list: publicProcedure.query(async () => {
    return await db.getAllGeographicOrigins();
  }),
  listWithMoleculeCount: publicProcedure.query(async () => {
    return await db.getAllGeographicOriginsWithMoleculeCount();
  }),
  getMoleculesWithDetails: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return await db.getOriginMoleculesWithDetails(input);
    }),
  searchByMolecule: publicProcedure
    .input(z.string())
    .query(async ({ input }) => {
      return await db.searchOriginsByMoleculeName(input);
    }),
  getById: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return await db.getGeographicOriginById(input);
    }),
  getByCountry: publicProcedure
    .input(z.string())
    .query(async ({ input }) => {
      return await db.getGeographicOriginsByCountry(input);
    }),
  getMolecules: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return await db.getOriginMolecules(input);
    }),
  create: adminProcedure
    .input(z.object({
      name: z.string().min(1),
      country: z.string().min(1),
      region: z.string().optional(),
      terroir: z.string().optional(),
      latitude: z.string().optional(),
      longitude: z.string().optional(),
      altitude: z.number().optional(),
      climate: z.string().optional(),
      soilType: z.string().optional(),
      harvestPeriod: z.string().optional(),
      productionMethod: z.string().optional(),
      qualityIndicators: z.string().optional(),
      historicalContext: z.string().optional(),
      economicImportance: z.string().optional(),
      sustainabilityNotes: z.string().optional(),
      imageUrl: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      return await db.createGeographicOrigin(input);
    }),
  update: adminProcedure
    .input(z.object({
      id: z.number(),
      data: z.object({
        name: z.string().optional(),
        country: z.string().optional(),
        region: z.string().optional(),
        terroir: z.string().optional(),
        latitude: z.string().optional(),
        longitude: z.string().optional(),
        altitude: z.number().optional(),
        climate: z.string().optional(),
        soilType: z.string().optional(),
        harvestPeriod: z.string().optional(),
        productionMethod: z.string().optional(),
        qualityIndicators: z.string().optional(),
        historicalContext: z.string().optional(),
        economicImportance: z.string().optional(),
        sustainabilityNotes: z.string().optional(),
        imageUrl: z.string().optional(),
      }),
    }))
    .mutation(async ({ input }) => {
      return await db.updateGeographicOrigin(input.id, input.data);
    }),
  delete: adminProcedure
    .input(z.number())
    .mutation(async ({ input }) => {
      await db.deleteGeographicOrigin(input);
      return { success: true };
    }),
  // Géocodage d'un terroir (Nominatim, voir server/_core/geocoding.ts)
  geocode: adminProcedure
    .input(z.object({
      id: z.number(),
      address: z.string().optional(), // Si non fourni, utilise region + country, sinon name
    }))
    .mutation(async ({ input }) => {
      assertGeocodingAvailable();
      const origin = await db.getGeographicOriginById(input.id);
      if (!origin) {
        throw new TRPCError({ code: "NOT_FOUND", message: "Origine non trouvée" });
      }

      const searchAddress = input.address?.trim() || searchAddressFor(origin);
      if (!searchAddress) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "Aucune adresse à chercher pour cette origine" });
      }

      let result;
      try {
        result = await geocodePlace(searchAddress);
      } catch (error) {
        if (error instanceof GeocodingUnavailableError) {
          throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: error.message });
        }
        throw error;
      }
      if (!result) {
        throw new TRPCError({ code: "NOT_FOUND", message: `Géocodage : aucun lieu trouvé pour « ${searchAddress} »` });
      }

      // Mettre à jour les coordonnées dans la base de données
      await db.updateGeographicOrigin(input.id, {
        latitude: result.latitude.toString(),
        longitude: result.longitude.toString(),
      });

      return {
        success: true,
        latitude: result.latitude,
        longitude: result.longitude,
        formattedAddress: result.displayName,
        attribution: GEOCODING_ATTRIBUTION,
      };
    }),
  // Géocodage par lot des terroirs sans coordonnées.
  //
  // Pas de géocodage en masse dans une requête web (politique d'usage de
  // Nominatim) : GEOCODE_BATCH_LIMIT lieux au plus par appel, à une requête
  // par seconde. La réponse dit ce qui reste ; l'écran relance avec
  // `afterId` = `nextAfterId`. Ce curseur évite de retenter indéfiniment les
  // mêmes lieux introuvables.
  geocodeBatch: protectedProcedure
    .input(z.object({ afterId: z.number().int().min(0).optional() }).optional())
    .mutation(async ({ input }) => {
      assertGeocodingAvailable();
      const afterId = input?.afterId ?? 0;
      const origins = (await db.getAllGeographicOrigins()) as GeocodableOrigin[];
      const pending = origins
        .filter(o => (!o.latitude || !o.longitude) && o.id > afterId)
        .sort((a, b) => a.id - b.id);
      const batch = pending.slice(0, GEOCODE_BATCH_LIMIT);

      const results: { id: number; name: string; success: boolean; error?: string; latitude?: number; longitude?: number }[] = [];
      let interrupted: string | null = null;

      for (const origin of batch) {
        try {
          const found = await geocodePlace(searchAddressFor(origin));
          if (found) {
            await db.updateGeographicOrigin(origin.id, {
              latitude: found.latitude.toString(),
              longitude: found.longitude.toString(),
            });
            results.push({ id: origin.id, name: origin.name, success: true, latitude: found.latitude, longitude: found.longitude });
          } else {
            results.push({ id: origin.id, name: origin.name, success: false, error: "Aucun résultat" });
          }
        } catch (error: unknown) {
          if (error instanceof GeocodingUnavailableError) {
            // Service en panne ou quota atteint : inutile d'insister, on
            // rend la main avec ce qui a été fait.
            interrupted = error.message;
            break;
          }
          results.push({ id: origin.id, name: origin.name, success: false, error: (error as Error).message });
        }
      }

      const lastProcessedId = results.length > 0 ? results[results.length - 1].id : afterId;
      const remaining = pending.length - results.length;

      return {
        // Lieux sans coordonnées au moment de l'appel, après le curseur.
        total: pending.length,
        processed: results.length,
        success: results.filter(r => r.success).length,
        failed: results.filter(r => !r.success).length,
        // Lieux qui restent à traiter par un prochain appel.
        remaining,
        nextAfterId: remaining > 0 ? lastProcessedId : null,
        batchLimit: GEOCODE_BATCH_LIMIT,
        interrupted,
        attribution: GEOCODING_ATTRIBUTION,
        results,
      };
    }),
});
