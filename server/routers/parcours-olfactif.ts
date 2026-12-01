import { z } from "zod";
import { pageInput, toPage, sliceToPage } from "../_core/pagination";
import { getMoleculesPage } from "../db/molecules";
import { getPlantMoleculeLinksPage } from "../db/molecules-plant-sources";
import { publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { molecules, plants, terroirs } from "../../drizzle/schema";

export const parcoursOlfactifRouter = router({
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
  getFilterOptions: publicProcedure.query(async () => {
    const terroirs = await db.getAllTerroirs();
    const plants = await db.getAllPlants();
    const molecules = await db.getAllMolecules();

    // Extraire les valeurs uniques pour les filtres
    const climates = Array.from(new Set(terroirs.map((t) => t.climateType).filter(Boolean))) as string[];
    const countries = Array.from(new Set(terroirs.map((t) => t.country).filter(Boolean))) as string[];
    const plantCategories = Array.from(new Set(plants.map((p) => p.category).filter(Boolean))) as string[];
    const olfactiveFamilies = Array.from(new Set(plants.map((p) => p.family).filter(Boolean))) as string[];
    const moleculeFamilies = Array.from(new Set(molecules.map(m => m.family).filter(Boolean))) as string[];
    const gammes = Array.from(new Set(molecules.map(m => m.chemicalClass).filter(Boolean))) as string[];

    return {
      climates: climates.sort(),
      countries: countries.sort(),
      plantCategories: plantCategories.sort(),
      olfactiveFamilies: olfactiveFamilies.sort(),
      moleculeFamilies: moleculeFamilies.sort(),
      gammes: gammes.sort(),
    };
  }),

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

