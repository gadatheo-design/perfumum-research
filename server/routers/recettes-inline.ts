import { z } from "zod";
import { adminProcedure, publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { getDb } from "../db";
import * as db from "../db";
import { SQL } from "drizzle-orm";
import { filterRecettesByRadar, getAllRecettesWithRadar, invalidateRadarCache, invalidateRadarCacheForRecette} from "../db-recettes-radar";
import { CACHE_KEYS, CACHE_TTL, invalidateRecetteCache, withCache } from "../cache";
import { compareRecettes, matchesRecette, TRIS_RECETTES } from "../../shared/catalogueRecettes";
import { GAMMES } from "../../shared/gammes";
import { PROVENANCE_DE_L_ECRITURE } from "../../shared/provenance";

/** Bornes du radar d'une recette, communes à `listWithRadar` et à `catalogue`. */
const radarBounds = {
  intensityMin: z.number().optional(),
  intensityMax: z.number().optional(),
  freshnessMin: z.number().optional(),
  freshnessMax: z.number().optional(),
  warmthMin: z.number().optional(),
  warmthMax: z.number().optional(),
  sweetnessMin: z.number().optional(),
  sweetnessMax: z.number().optional(),
  spicinessMin: z.number().optional(),
  spicinessMax: z.number().optional(),
  earthinessMin: z.number().optional(),
  earthinessMax: z.number().optional(),
};
const RECETTE_CATALOGUE_LIMIT_DEFAULT = 48;
const RECETTE_CATALOGUE_LIMIT_MAX = 200;

export const recettesInlineRouter = router({
  list: publicProcedure
    .input(z.object({
      category: z.enum(["tabac", "resine", "resine_cbd", "cone", "parfum", "encens", "extrait"]).optional(),
    }).optional())
    .query(async ({ input }) => {
      if (input?.category) {
        // Cache par catégorie
        return await withCache(
          `recettes:category:${input.category}`,
          () => db.getRecettesByCategory(input.category!),
          CACHE_TTL.MEDIUM
        );
      }
      return await withCache(
        CACHE_KEYS.RECETTES_LIST,
        () => db.getAllRecettes(),
        CACHE_TTL.MEDIUM
      );
    }),
  getById: publicProcedure
    .input((val: unknown) => {
      if (typeof val !== "number") throw new Error("Expected number");
      return val;
    })
    .query(async ({ input }) => {
      return await withCache(
        CACHE_KEYS.RECETTE_DETAIL(input),
        () => db.getRecetteById(input),
        CACHE_TTL.MEDIUM
      );
    }),
  getMolecules: publicProcedure
    .input((val: unknown) => {
      if (typeof val !== "number") throw new Error("Expected number");
      return val;
    })
    .query(async ({ input }) => {
      return await db.getRecetteMolecules(input);
    }),
  getAllWithMolecules: publicProcedure
    .query(async () => {
      return await db.getAllRecettesWithMolecules();
    }),
  getWithMoleculesForCompare: publicProcedure
    .input(z.object({ recetteIds: z.array(z.number()) }))
    .query(async ({ input }) => {
      return await db.getAllRecettesWithMoleculesForCompare(input.recetteIds);
    }),
  getVariations: publicProcedure
    .input((val: unknown) => {
      if (typeof val !== "number") throw new Error("Expected number");
      return val;
    })
    .query(async ({ input }) => {
      return await db.getRecetteVariations(input);
    }),
  getParent: publicProcedure
    .input((val: unknown) => {
      if (typeof val !== "number") throw new Error("Expected number");
      return val;
    })
    .query(async ({ input }) => {
      return await db.getRecetteParent(input);
    }),
  
  getFormulesReference: publicProcedure
    .input((val: unknown) => {
      if (typeof val !== "number") throw new Error("Expected number");
      return val;
    })
    .query(async ({ input }) => {
      return await db.getRecetteFormulesReference(input);
    }),
  
  create: adminProcedure
    .input(z.object({
      name: z.string().min(1),
      category: z.enum(["tabac", "resine", "resine_cbd", "cone", "parfum", "encens", "extrait"]),
      familyId: z.number().optional(),
      accordId: z.number().optional(),
      tabacId: z.number().optional(),
      civilisationId: z.number().optional(),
      description: z.string().optional(),
      ingredients: z.string().optional(),
      formula: z.string().optional(),
      protocol: z.string().optional(),
      notes: z.string().optional(),
      texture: z.string().optional(),
      intensity: z.number().min(1).max(10).optional(),
      stability: z.enum(["low", "medium", "high"]).optional(),
      combustionTemperature: z.number().optional(),
      maturationTime: z.number().optional(),
      costEstimate: z.number().optional(),
      productionTime: z.number().optional(),
      status: z.enum(["experimental", "testing", "validated", "production"]).optional(),
      notesTete: z.string().optional(),
      notesCoeur: z.string().optional(),
      notesFond: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      const result = await db.createRecette(input);
      invalidateRecetteCache();
      invalidateRadarCache();
      return result;
    }),
  
  update: adminProcedure
    .input(z.object({
      id: z.number(),
      name: z.string().min(1).optional(),
      category: z.enum(["tabac", "resine", "resine_cbd", "cone", "parfum", "encens", "extrait"]).optional(),
      familyId: z.number().optional().nullable(),
      accordId: z.number().optional().nullable(),
      tabacId: z.number().optional().nullable(),
      civilisationId: z.number().optional().nullable(),
      description: z.string().optional().nullable(),
      ingredients: z.string().optional().nullable(),
      formula: z.string().optional().nullable(),
      protocol: z.string().optional().nullable(),
      notes: z.string().optional().nullable(),
      texture: z.string().optional().nullable(),
      intensity: z.number().min(1).max(10).optional().nullable(),
      stability: z.enum(["low", "medium", "high"]).optional().nullable(),
      combustionTemperature: z.number().optional().nullable(),
      maturationTime: z.number().optional().nullable(),
      costEstimate: z.number().optional().nullable(),
      productionTime: z.number().optional().nullable(),
      status: z.enum(["experimental", "testing", "validated", "production"]).optional(),
      notesTete: z.string().optional().nullable(),
      notesCoeur: z.string().optional().nullable(),
      notesFond: z.string().optional().nullable(),
    }))
    .mutation(async ({ input }) => {
      const { id, ...data } = input;
      const result = await db.updateRecette(id, data);
      invalidateRecetteCache(id);
      invalidateRadarCache();
      return result;
    }),
  
  delete: adminProcedure
    .input(z.number())
    .mutation(async ({ input }) => {
      const result = await db.deleteRecette(input);
      invalidateRecetteCache();
      invalidateRadarCache();
      return result;
    }),
  
  // Enrichir les associations molécules-recettes pour une gamme
  enrichGamme: adminProcedure
    .input(z.object({
      gamme: z.enum(['volcanique', 'glaciaire', 'biolab', 'petrichor']),
    }))
    .mutation(async ({ input }) => {
      return await db.enrichGammeAssociations(input.gamme);
    }),
  
  // Ajouter une association molécule-recette
  addMoleculeAssociation: adminProcedure
    .input(z.object({
      recetteId: z.number(),
      moleculeId: z.number(),
      // Lot N4 : une molécule ajoutée sans dose a une proportion vide.
      proportion: z.number().min(0).max(100).nullable().optional(),
      notes: z.string().optional(),
    }))
    .mutation(async ({ input }) => {
      const result = await db.insertMoleculeRecetteAssociation(
        input.recetteId,
        input.moleculeId,
        input.proportion ?? null,
        PROVENANCE_DE_L_ECRITURE.formulaireAdministration,
        input.notes
      );
      // Invalider uniquement le cache radar de cette recette (invalidation sélective)
      invalidateRadarCacheForRecette(input.recetteId);
      return result;
    }),
  
  // Récupérer les recettes sans associations pour une gamme
  getWithoutMolecules: publicProcedure
    .input(z.object({
      gamme: z.enum(['volcanique', 'glaciaire', 'biolab', 'petrichor']),
    }))
    .query(async ({ input }) => {
      return await db.getRecettesWithoutMoleculesByGamme(input.gamme);
    }),
  
  // Récupérer les TerpProfiles liés à une recette
  getTerpProfiles: publicProcedure
    .input(z.number())
    .query(async ({ input }) => {
      return await db.getTerpProfilesForRecette(input);
    }),
  
  // Récupérer les recettes TL avec leurs TerpProfiles
  getTLWithTerpProfiles: publicProcedure
    .query(async () => {
      return await db.getRecettesTLWithTerpProfiles();
    }),
  
  // Récupérer les recettes contenant une molécule donnée (par nom)
  getByMoleculeName: publicProcedure
    .input(z.object({
      moleculeName: z.string().min(1),
      limit: z.number().optional().default(8),
    }))
    .query(async ({ input }) => {
      return await db.getRecettesByMoleculeName(input.moleculeName, input.limit);
    }),

  // Liste des recettes avec profil radar moyen calculé
  /**
   * @deprecated Lot P : renvoie toutes les recettes d'un bloc. La page
   * Recettes ne l'appelle plus (`catalogue`). Gardée tant qu'une page
   * l'appelle ; ne pas l'ajouter à une nouvelle page.
   */
  listWithRadar: publicProcedure
    .input(z.object(radarBounds).optional())
    .query(async ({ input }) => {
      const recettes = await getAllRecettesWithRadar();
      if (input) {
        return filterRecettesByRadar(recettes, input);
      }
      return recettes;
    }),

  // Page Recettes (lot P) : une page de cartes, filtrée et triée par le
  // serveur avec les conditions de l'ancienne page
  // (shared/catalogueRecettes.ts), et le total. Les cartes sont celles de
  // `listWithRadar`. `cursor` vaut `offset` (useInfiniteQuery).
  catalogue: publicProcedure
    .input(z.object({
      ...radarBounds,
      search: z.string().max(200).optional(),
      gamme: z.enum(GAMMES).optional(),
      family: z.string().max(100).optional(),
      prototypeCode: z.string().max(20).optional(),
      sort: z.enum(TRIS_RECETTES).default("recent"),
      limit: z.number().int().min(1).max(RECETTE_CATALOGUE_LIMIT_MAX).default(RECETTE_CATALOGUE_LIMIT_DEFAULT),
      offset: z.number().int().min(0).default(0),
      cursor: z.number().int().min(0).nullish(),
    }).default({ sort: "recent", limit: RECETTE_CATALOGUE_LIMIT_DEFAULT, offset: 0 }))
    .query(async ({ input }) => {
      const { search, gamme, family, prototypeCode, sort, limit, cursor, offset: asked, ...radar } = input;
      const offset = cursor ?? asked;
      // Le relevé est gardé en mémoire par getAllRecettesWithRadar : ne pas le trier en place.
      const inRadar = filterRecettesByRadar(await getAllRecettesWithRadar(), radar);
      const kept = inRadar.filter(recette => matchesRecette(recette, { search, gamme, family, prototypeCode })).sort(compareRecettes(sort));
      const items = kept.slice(offset, offset + limit);
      const next = offset + items.length;
      return {
        items,
        /** Recettes qui passent tous les filtres, toutes pages confondues. */
        total: kept.length,
        /** Recettes dans les bornes du radar, avant les autres filtres. */
        totalAll: inRadar.length,
        limit,
        offset,
        nextOffset: next < kept.length ? next : null,
        /** Catégories présentes dans les bornes du radar : la liste déroulante « famille ». */
        families: [...new Set(inRadar.map(recette => recette.category).filter((category): category is NonNullable<typeof category> => Boolean(category)))],
      };
    }),
});
