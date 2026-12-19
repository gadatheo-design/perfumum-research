import { z } from "zod";
import { estPlanteMasquee, masquerPour, plantesMasqueesPour, sansPlantesMasquees } from "../db/plantesMasquees";
import { moleculePageInput, pageInput, toPage, sliceToPage } from "../_core/pagination";
import { getMoleculesPage } from "../db/molecules";
import { getPlantMoleculeLinksPage } from "../db/molecules-plant-sources";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { molecules, plants, terroirs } from "../../drizzle/schema";
import {
  PARCOURS_LIMIT_DEFAULT,
  PARCOURS_LIMIT_MAX,
  getParcoursFilterOptions,
  getParcoursMoleculesPage,
  getParcoursPlantsPage,
  getParcoursTerroirsPage,
  getParcoursTotals,
} from "../db/parcours-olfactif";
import { getPlantsPage, PLANT_PAGE_LIMIT_DEFAULT, PLANT_PAGE_LIMIT_MAX } from "../db/plants-page";

// Pagination des trois niveaux de la page (lot P) : 48 lignes par défaut, 200
// au plus. `cursor` double `offset` pour useInfiniteQuery.
const parcoursPaging = {
  limit: z.number().int().min(1).max(PARCOURS_LIMIT_MAX).default(PARCOURS_LIMIT_DEFAULT),
  offset: z.number().int().min(0).default(0),
  cursor: z.number().int().min(0).nullish(),
};

export const parcoursOlfactifRouter = router({
  // Lot P : les trois niveaux de la page Parcours olfactif, servis page par
  // page, filtrés et rangés par le serveur (server/db/parcours-olfactif.ts).
  terroirs: publicProcedure
    .input(z.object({
      search: z.string().max(200).optional(),
      climate: z.string().max(100).optional(),
      country: z.string().max(100).optional(),
      ...parcoursPaging,
    }).default({ limit: PARCOURS_LIMIT_DEFAULT, offset: 0 }))
    .query(async ({ ctx, input }) => {
      const { limit, offset, cursor, ...filters } = input;
      return getParcoursTerroirsPage({ filters, limit, offset: cursor ?? offset, masquer: masquerPour(ctx.user) });
    }),

  plantesDuTerroir: publicProcedure
    .input(z.object({
      terroirId: z.number().int().positive(),
      category: z.string().max(100).optional(),
      family: z.string().max(255).optional(),
      search: z.string().max(200).optional(),
      ...parcoursPaging,
    }))
    .query(async ({ ctx, input }) => {
      const { terroirId, limit, offset, cursor, ...filters } = input;
      return getParcoursPlantsPage({ terroirId, filters, limit, offset: cursor ?? offset, masquer: masquerPour(ctx.user) });
    }),

  moleculesDeLaPlante: publicProcedure
    .input(z.object({
      plantId: z.number().int().positive(),
      family: z.string().max(255).optional(),
      gamme: z.string().max(255).optional(),
      search: z.string().max(200).optional(),
      ...parcoursPaging,
    }))
    .query(async ({ input }) => {
      const { plantId, limit, offset, cursor, ...filters } = input;
      return getParcoursMoleculesPage({ plantId, filters, limit, offset: cursor ?? offset });
    }),

  // Terroirs, plantes, molécules, liaisons : les nombres que la page comptait
  // après avoir tout téléchargé.
  totaux: publicProcedure.query(async ({ ctx }) => getParcoursTotals(masquerPour(ctx.user))),

  // Récupérer les terroirs avec filtres
  getTerroirsWithFilters: publicProcedure
    .input(z.object({
      climate: z.string().optional(),
      country: z.string().optional(),
      search: z.string().optional(),
    }))
    .query(async ({ input }) => {
      const allTerroirs = await db.getAllTerroirs();
      let filtered = allTerroirs;
      
      if (input.climate) {
        filtered = filtered.filter((t) => t.climateType === input.climate);
      }
      if (input.country) {
        filtered = filtered.filter((t) => t.country === input.country);
      }
      if (input.search) {
        const search = input.search.toLowerCase();
        filtered = filtered.filter((t) => 
          t.name.toLowerCase().includes(search) ||
          (t.productionHistory && t.productionHistory.toLowerCase().includes(search)) ||
          (t.region && t.region.toLowerCase().includes(search))
        );
      }
      return filtered;
    }),

  // Récupérer les plantes avec filtres.
  // Lot P : une page (100 plantes par défaut, 500 au plus) et le total ; la
  // procédure, sans appelant, rendait la table entière. Mêmes filtres,
  // appliqués par la base.
  getPlantsWithFilters: publicProcedure
    .input(z.object({
      category: z.string().max(100).optional(),
      family: z.string().max(200).optional(),
      search: z.string().max(200).optional(),
      limit: z.number().int().min(1).max(PLANT_PAGE_LIMIT_MAX).default(PLANT_PAGE_LIMIT_DEFAULT),
      offset: z.number().int().min(0).default(0),
    }))
    .query(async ({ ctx, input }) => {
      const { items, total } = await getPlantsPage({ ...input, masquer: masquerPour(ctx.user) });
      return toPage(items, total, input.limit, input.offset);
    }),

  // Récupérer les molécules avec filtres
  getMoleculesWithFilters: publicProcedure
    .input(z.object({
      ...moleculePageInput,
      family: z.string().optional(),
      gamme: z.string().optional(),
      search: z.string().optional(),
    }))
    .query(async ({ input }) => {
      // Filtres appliqués par la base, et non plus sur la table entière en mémoire.
      const { items, total } = await getMoleculesPage({
        limit: input.limit,
        offset: input.offset,
        family: input.family,
        chemicalClass: input.gamme,
        search: input.search,
      });
      return toPage(items, total, input.limit, input.offset);
    }),

  // Récupérer les options de filtres disponibles
  // Lot P : une requête DISTINCT par liste ; la procédure chargeait trois tables
  // entières pour en tirer six listes.
  getFilterOptions: publicProcedure.query(async () => getParcoursFilterOptions()),

  // Récupérer les liaisons plante-molécule enrichies
  getEnrichedPlantMoleculeLinks: publicProcedure
    .input(z.object({
      ...pageInput,
      plantId: z.number().optional(),
      moleculeId: z.number().optional(),
    }))
    .query(async ({ ctx, input }) => {
      const masquer = masquerPour(ctx.user);
      if (input.plantId) {
        // Une plante masquée n'a pas de couples publics (lot N3d, C10).
        const masquee = masquer && (await estPlanteMasquee(input.plantId));
        return sliceToPage(masquee ? [] : await db.getPlantMoleculesWithPercentages(input.plantId), input.limit, input.offset);
      }
      if (input.moleculeId) {
        return sliceToPage(await db.getMoleculePlantsWithPercentages(input.moleculeId, masquer), input.limit, input.offset);
      }
      const { items, total } = await getPlantMoleculeLinksPage({ ...input, masquer });
      return toPage(items, total, input.limit, input.offset);
    }),

  // Statistiques du parcours
  getStats: publicProcedure.query(async ({ ctx }) => {
    const masquees = await plantesMasqueesPour(ctx.user);
    const terroirs = await db.getAllTerroirs();
    const plants = sansPlantesMasquees(await db.getAllPlants(), masquees);
    const molecules = await db.getAllMolecules();
    const plantMoleculeLinks = sansPlantesMasquees(await db.getAllPlantMoleculeLinks(), masquees, l => l.plantId);
    const plantTerroirLinks = sansPlantesMasquees(await db.getAllPlantTerroirRelationsWithNames(), masquees, l => l.plantId);

    return {
      terroirCount: terroirs.length,
      plantCount: plants.length,
      moleculeCount: molecules.length,
      plantMoleculeLinkCount: plantMoleculeLinks.length,
      plantTerroirLinkCount: plantTerroirLinks.length,
    };
  }),
})

