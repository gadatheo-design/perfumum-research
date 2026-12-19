import { z } from "zod";
import { masqueDeLaPlante, masquerPour, plantesMasqueesPour, sansPlantesMasquees } from "../db/plantesMasquees";
import { publicProcedure, protectedProcedure, router, adminProcedure } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { ifraRestrictions, molecules } from "../../drizzle/schema";
import { PLANT_SAMPLE_STOCK_FIELDS, publicView } from "../_core/publicView";
import { getPlantStatistics, getPlantWithFullDetails, searchPlantsByTerroir } from "../db/plants";
import { getPlantsPage, PLANT_PAGE_LIMIT_DEFAULT, PLANT_PAGE_LIMIT_MAX } from "../db/plants-page";
import { toPage } from "../_core/pagination";
import { couplesPageInput, moleculesDeLaPlante, resumeIfraDeLaPlante } from "../db/couplesParPages";

export const plantStatisticsRouter = router({
  getOverview: adminProcedure.query(async () => {
    return getPlantStatistics();
  }),
  getPlantWithDetails: publicProcedure
    .input(z.object({ plantId: z.number() }))
    .query(async ({ input, ctx }) => {
      // Lot N3d, C10 : une fiche masquée n'existe pas pour un visiteur (la page répond « Plante
      // non trouvée », l'adresse 404) ; l'administrateur la reçoit, avec la mention `masquee`.
      const masquee = await masqueDeLaPlante(input.plantId);
      if (masquee && masquerPour(ctx.user)) return null;
      const details = await getPlantWithFullDetails(input.plantId);
      // Même règle que plantSamples.getByPlant : les échantillons de la fiche
      // perdent leurs champs de stock hors administration.
      return publicView(ctx.user, details && { ...details, masquee }, PLANT_SAMPLE_STOCK_FIELDS);
    }),
  // Lot P : une page (100 plantes par défaut, 500 au plus) et le total ; la
  // procédure, sans appelant, rendait toutes les plantes d'un nom vide.
  searchByMolecule: publicProcedure
    .input(z.object({
      moleculeName: z.string().max(200),
      limit: z.number().int().min(1).max(PLANT_PAGE_LIMIT_MAX).default(PLANT_PAGE_LIMIT_DEFAULT),
      offset: z.number().int().min(0).default(0),
    }))
    .query(async ({ ctx, input }) => {
      const { items, total } = await getPlantsPage({
        limit: input.limit,
        offset: input.offset,
        dominantMolecule: input.moleculeName || undefined,
        masquer: masquerPour(ctx.user),
      });
      return toPage(items, total, input.limit, input.offset);
    }),
  searchByTerroir: publicProcedure
    .input(z.object({ terroirId: z.number() }))
    .query(async ({ ctx, input }) => {
      return sansPlantesMasquees(await searchPlantsByTerroir(input.terroirId), await plantesMasqueesPour(ctx.user));
    }),
  search: adminProcedure
    .input(z.object({ query: z.string().min(1) }))
    .query(async ({ input }) => {
      const allPlants = await db.getAllPlants();
      const q = input.query.toLowerCase();
      return allPlants
        .filter((p: Record<string,unknown>) =>
          String(p.name ?? '').toLowerCase().includes(q) ||
          String(p.latinName ?? '').toLowerCase().includes(q) ||
          String(p.latin_name ?? '').toLowerCase().includes(q)
        )
        .slice(0, 20);
    }),
  // Par pages, avec le total et les comptes IFRA de toute la plante (lot L3, 14.12 : avec
  // LOTUS, une plante peut porter des milliers de couples).
  getPlantMoleculesWithIfra: publicProcedure
    .input(z.object({ plantId: z.number(), ...couplesPageInput }))
    .query(async ({ input }) => {
      // Récupérer une page des molécules de la plante
      const page = await moleculesDeLaPlante(input.plantId, input);
      
      // Pour chaque molécule de la page, récupérer ses restrictions IFRA
      const moleculesWithIfra = await Promise.all(
        page.items.map(async (mol) => {
          const ifraRestrictions = await db.getMoleculeIfraRestrictions(mol.molecule.id);
          return {
            moleculeId: mol.molecule.id,
            molecule: mol.molecule,
            percentageTypical: mol.percentageTypical,
            percentageMin: mol.percentageMin,
            percentageMax: mol.percentageMax,
            role: mol.role,
            isSignature: mol.isSignature,
            ifraRestrictions,
          };
        })
      );
      
      return { ...page, items: moleculesWithIfra, resume: await resumeIfraDeLaPlante(input.plantId) };
    }),

})

