import { z } from "zod";
import { pageInput, toPage, sliceToPage } from "../_core/pagination";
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
    .query(async ({ input }) => {
      const { limit, offset, cursor, ...filters } = input;
      return getParcoursTerroirsPage({ filters, limit, offset: cursor ?? offset });
    }),

  plantesDuTerroir: publicProcedure
    .input(z.object({
      terroirId: z.number().int().positive(),
      category: z.string().max(100).optional(),
      family: z.string().max(255).optional(),
      search: z.string().max(200).optional(),
      ...parcoursPaging,
    }))
    .query(async ({ input }) => {
      const { terroirId, limit, offset, cursor, ...filters } = input;
      return getParcoursPlantsPage({ terroirId, filters, limit, offset: cursor ?? offset });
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
  totaux: publicProcedure.query(async () => getParcoursTotals()),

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

  // Récupérer les plantes avec filtres
  getPlantsWithFilters: publicProcedure
    .input(z.object({
      category: z.string().optional(),
      family: z.string().optional(),
      search: z.string().optional(),
    }))
    .query(async ({ input }) => {
      const allPlants = await db.getAllPlants();
      let filtered = allPlants;
      
      if (input.category) {
        filtered = filtered.filter((p) => p.category === input.category);
      }
      if (input.family) {
        filtered = filtered.filter((p) => p.family === input.family);
      }
      if (input.search) {
        const search = input.search.toLowerCase();
        filtered = filtered.filter((p) => 
          p.name.toLowerCase().includes(search) ||
          (p.latinName && p.latinName.toLowerCase().includes(search)) ||
          (p.olfactiveSignature && p.olfactiveSignature.toLowerCase().includes(search))
        );
      }
      return filtered;
    }),

  // Récupérer les molécules avec filtres
  getMoleculesWithFilters: publicProcedure
    .input(z.object({
      ...pageInput,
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
    .query(async ({ input }) => {
      if (input.plantId) {
        return sliceToPage(await db.getPlantMoleculesWithPercentages(input.plantId), input.limit, input.offset);
      }
      if (input.moleculeId) {
        return sliceToPage(await db.getMoleculePlantsWithPercentages(input.moleculeId), input.limit, input.offset);
      }
      const { items, total } = await getPlantMoleculeLinksPage(input);
      return toPage(items, total, input.limit, input.offset);
    }),

  // Statistiques du parcours
  getStats: publicProcedure.query(async () => {
    const terroirs = await db.getAllTerroirs();
    const plants = await db.getAllPlants();
    const molecules = await db.getAllMolecules();
    const plantMoleculeLinks = await db.getAllPlantMoleculeLinks();
    const plantTerroirLinks = await db.getAllPlantTerroirRelationsWithNames();

    return {
      terroirCount: terroirs.length,
      plantCount: plants.length,
      moleculeCount: molecules.length,
      plantMoleculeLinkCount: plantMoleculeLinks.length,
      plantTerroirLinkCount: plantTerroirLinks.length,
    };
  }),
})

