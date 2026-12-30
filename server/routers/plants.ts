import { z } from "zod";
import { queryRows } from "../db/rawQuery";
import { COUPLES_PAGE_DEFAUT, couplesPageInput, moleculesDeLaPlante } from "../db/couplesParPages";
import { endangeredPlantsCountSql, endangeredPlantsPageSql } from "../db/verifiableQueries";
import { readJsonColumn } from "../db/jsonColumn";
import { getMysqlConnection } from "../db/mysqlPool";
import { adminProcedure, publicProcedure, protectedProcedure, router } from "../_core/trpc";
import { rattachementsDeLaPlante } from "../db/rattachements";
import { TRPCError } from "@trpc/server";
import * as db from "../db";
import { sql } from "drizzle-orm";
import { withCache, CACHE_KEYS, CACHE_TTL, invalidatePlantCache } from "../cache";
import { supprimerFiche } from "../db/citationsFiche";
import { molecules, plants } from "../../drizzle/schema";
import {
  getPlantCatalogueFacets,
  getPlantCataloguePage,
  getThreatenedPlantsPage,
  PLANT_CATALOGUE_LIMIT_DEFAULT,
  PLANT_CATALOGUE_LIMIT_MAX,
} from "../db/catalogue-plantes";
import { getPlantsPage, PLANT_FIELDS, PLANT_PAGE_LIMIT_DEFAULT, PLANT_PAGE_LIMIT_MAX } from "../db/plants-page";
import { toPage } from "../_core/pagination";
import {
  etHorsPlantesMasqueesTextePour,
  masquerPour,
  plantesMasqueesPour,
  plantesMasqueesPresentes,
} from "../db/plantesMasquees";
import { FILTRES_DE_NATURE } from "../../shared/cataloguePlantes";

/** Découpage commun des catalogues de plantes (lot P). `cursor` vaut `offset` (useInfiniteQuery). */
const cataloguePaging = {
  limit: z.number().int().min(1).max(PLANT_CATALOGUE_LIMIT_MAX).default(PLANT_CATALOGUE_LIMIT_DEFAULT),
  offset: z.number().int().min(0).default(0),
  cursor: z.number().int().min(0).nullish(),
};
const CATALOGUE_DEFAULT = { limit: PLANT_CATALOGUE_LIMIT_DEFAULT, offset: 0 };

/** Découpage des listes de plantes entières (lot P, étape 5). */
const plantPaging = {
  limit: z.number().int().min(1).max(PLANT_PAGE_LIMIT_MAX).default(PLANT_PAGE_LIMIT_DEFAULT),
  offset: z.number().int().min(0).default(0),
};
const PLANT_PAGE_DEFAULT = { limit: PLANT_PAGE_LIMIT_DEFAULT, offset: 0 };

export const plantsRouter = router({
    /**
     * @deprecated Lot P : renvoie la table entière, 80 colonnes par plante
     * (6,2 Mo au 24.11). Plus aucune page publique ne l'appelle : les
     * pages Plantes et Conservation lisent `catalogue` et
     * `catalogueConservation`, les autres `listPage`. Elle reste pour
     * l'export de l'administration, et lui est réservée.
     */
    list: adminProcedure.query(async () => {
      return await withCache(
        CACHE_KEYS.PLANTS_LIST,
        () => db.getAllPlants(),
        CACHE_TTL.MEDIUM
      );
    }),

    // Remplace `list` pour les écrans qui ont besoin de toutes les plantes
    // (sélecteurs, tableaux de bord) : 100 lignes par défaut, 500 au plus,
    // le total, et `fields` pour ne recevoir que les colonnes lues. Même
    // ordre que `list`. Côté client : useAllPlants (hooks/useAllPages.ts).
    listPage: publicProcedure
      .input(z.object({
        ...plantPaging,
        search: z.string().trim().max(200).optional(),
        category: z.string().max(100).optional(),
        family: z.string().max(200).optional(),
        withGps: z.boolean().optional(),
        fields: z.array(z.enum(PLANT_FIELDS)).max(PLANT_FIELDS.length).optional(),
      }).default(PLANT_PAGE_DEFAULT))
      .query(async ({ ctx, input }) => {
        const { items, total } = await getPlantsPage({ ...input, masquer: masquerPour(ctx.user) });
        return toPage(items, total, input.limit, input.offset);
      }),

    // Page Plantes (lot P) : une page de cartes, filtrée par le serveur avec
    // les conditions de l'ancienne page (shared/cataloguePlantes.ts), et le total.
    catalogue: publicProcedure
      .input(z.object({
        search: z.string().max(200).optional(),
        category: z.string().max(50).optional(),
        climaticAxis: z.string().max(50).optional(),
        // Lot N4b (2.2) : espèce, variété, matière, ou « non-precisee ».
        nature: z.enum(FILTRES_DE_NATURE).optional(),
        ...cataloguePaging,
      }).default(CATALOGUE_DEFAULT))
      .query(async ({ ctx, input }) => {
        const { limit, offset, cursor, ...filters } = input;
        return getPlantCataloguePage({ filters, limit, offset: cursor ?? offset, masquees: await plantesMasqueesPour(ctx.user) });
      }),

    // Page Conservation (lot P) : espèces menacées, de la plus menacée à la
    // moins menacée, avec le nombre de molécules liées.
    catalogueConservation: publicProcedure
      .input(z.object({
        search: z.string().max(200).optional(),
        status: z.string().max(10).optional(),
        cites: z.enum(["yes", "no"]).optional(),
        ...cataloguePaging,
      }).default(CATALOGUE_DEFAULT))
      .query(async ({ ctx, input }) => {
        const { limit, offset, cursor, ...filters } = input;
        return getThreatenedPlantsPage({ filters, limit, offset: cursor ?? offset, masquees: await plantesMasqueesPour(ctx.user) });
      }),

    // Décomptes des deux pages : plantes par catégorie, espèces menacées par statut.
    catalogueFacets: publicProcedure.query(async ({ ctx }) => {
      return await getPlantCatalogueFacets(await plantesMasqueesPour(ctx.user));
    }),
    getById: adminProcedure
      .input(z.number())
      .query(async ({ input }) => {
        return await withCache(
          CACHE_KEYS.PLANT_DETAIL(input),
          () => db.getPlantById(input),
          CACHE_TTL.MEDIUM
        );
      }),
    getByCategory: publicProcedure
      .input(z.string())
      .query(async ({ ctx, input }) => {
        return await db.getPlantsByCategory(input, masquerPour(ctx.user));
      }),

    // Plantes menacées (CR, EN, VU, NT, EX) pour la page Patrimoine Menacé
    // Finitions L3 (15.12) : une page, avec le total (2,33 Mo au facteur 10 des couples).
    getEndangered: publicProcedure
      .input(z.object({
        status: z.array(z.enum(['EX', 'CR', 'EN', 'VU', 'NT'])).optional(),
        limit: z.number().int().min(1).max(200).default(48),
        offset: z.number().int().min(0).default(0),
        cursor: z.number().int().min(0).nullish(),
      }).optional())
      .query(async ({ ctx, input }) => {
        const limit = input?.limit ?? 48;
        const offset = input?.cursor ?? input?.offset ?? 0;
        const dbConn = await db.getDb();
        if (!dbConn) return toPage([], 0, limit, offset);
        const statuses = input?.status || ['EX', 'CR', 'EN', 'VU', 'NT'];
        if (statuses.length === 0) return toPage([], 0, limit, offset);
        // Texte partagé avec deploy/verifier-tidb.mjs (voir verifiableQueries.ts) ; le vérificateur
        // compte toute la base, la page publique ne montre pas les plantes masquées (lot N3d, C10).
        const opts = { horsPlantesMasquees: masquerPour(ctx.user) && (await plantesMasqueesPresentes()) };
        const [items, [{ n }]] = await Promise.all([
          queryRows(dbConn, endangeredPlantsPageSql(statuses.length, limit, offset, opts), [...statuses]),
          queryRows<{ n: number }>(dbConn, endangeredPlantsCountSql(statuses.length, opts), [...statuses]),
        ]);
        return toPage(items, Number(n), limit, offset);
      }),

    getCertificationStats: publicProcedure.query(async ({ ctx }) => {
      const dbConn = await db.getDb();
      if (!dbConn) return { totalPlants: 0, totalCertified: 0, totalCertifications: 0, byType: {}, byIucn: {} };
      const { sql } = await import('drizzle-orm');
      const horsMasquees = await etHorsPlantesMasqueesTextePour(ctx.user, "plants.id");

      // Statistiques globales
      const [globalStats] = await (dbConn as unknown as { execute: (q: unknown) => Promise<[Record<string, unknown>[], unknown]> }).execute(sql.raw(
        `SELECT
           COUNT(*) as total_plants,
           SUM(CASE WHEN certifications IS NOT NULL AND JSON_LENGTH(certifications) > 0 THEN 1 ELSE 0 END) as total_certified
         FROM plants WHERE 1 = 1${horsMasquees}`
      ));
      const global = (globalStats as Record<string, unknown>[])[0];

      // Plantes certifiées avec leurs certifications
      const [certRows] = await (dbConn as unknown as { execute: (q: unknown) => Promise<[Record<string, unknown>[], unknown]> }).execute(sql.raw(
        `SELECT certifications, conservation_status FROM plants
         WHERE certifications IS NOT NULL AND JSON_LENGTH(certifications) > 0${horsMasquees}`
      ));

      // Agréger par type et par statut IUCN
      const byType: Record<string, number> = {};
      const byIucn: Record<string, number> = {};
      let totalCertifications = 0;

      for (const row of (certRows as Record<string, unknown>[])) {
        const certs = readJsonColumn(row.certifications);
        if (Array.isArray(certs)) {
          totalCertifications += certs.length;
          for (const cert of certs) {
            if (cert.type) byType[cert.type] = (byType[cert.type] || 0) + 1;
          }
        }
        if (row.conservation_status && row.conservation_status !== 'NE' && row.conservation_status !== 'DD') {
          const iucnKey = row.conservation_status as string;
          byIucn[iucnKey] = (byIucn[iucnKey] || 0) + 1;
        }
      }

      return {
        totalPlants: Number(global.total_plants),
        totalCertified: Number(global.total_certified),
        totalCertifications,
        byType,
        byIucn,
      };
    }),

    create: adminProcedure
      .input(z.object({
        name: z.string().min(1),
        latinName: z.string().optional(),
        family: z.string().optional(),
        category: z.enum(["aromatique", "tabac", "cannabis", "resine", "bois", "fleur", "racine", "autre"]),
        origin: z.string().optional(),
        habitat: z.string().optional(),
        olfactiveSignature: z.string().optional(),
        dominantMolecules: z.string().optional(),
        chemotypes: z.string().optional(),
        climaticAxis: z.enum(["vent", "bois", "disparition", "vent_bois", "bois_disparition", "vent_disparition"]).optional(),
        traditionalUse: z.string().optional(),
        absorbeUse: z.string().optional(),
        botanicalStates: z.array(z.object({
          state: z.string(),
          name: z.string(),
          odor: z.string(),
          molecules: z.array(z.string()),
          usage: z.string(),
        })).optional(),
        notes: z.string().optional(),
        imageUrl: z.string().optional(),
        plantPart: z.enum(['fleur','feuille','fruit','zeste','graine','arille','ecorce','bois','racine','rhizome','bulbe','resine','feuille_tige','plante_entiere','thalle','champignon','autre']).optional(),
      }))
      .mutation(async ({ input }) => {
        return await db.createPlant(input);
      }),
    update: adminProcedure
      .input(z.object({
        id: z.number(),
        data: z.object({
          name: z.string().optional(),
          latinName: z.string().optional(),
          family: z.string().optional(),
          category: z.enum(["aromatique", "tabac", "cannabis", "resine", "bois", "fleur", "racine", "autre"]).optional(),
          origin: z.string().optional(),
          habitat: z.string().optional(),
          olfactiveSignature: z.string().optional(),
          dominantMolecules: z.string().optional(),
          chemotypes: z.string().optional(),
          climaticAxis: z.enum(["vent", "bois", "disparition", "vent_bois", "bois_disparition", "vent_disparition"]).optional(),
          traditionalUse: z.string().optional(),
          absorbeUse: z.string().optional(),
          botanicalStates: z.array(z.object({
            state: z.string(),
            name: z.string(),
            odor: z.string(),
            molecules: z.array(z.string()),
            usage: z.string(),
          })).optional(),
          notes: z.string().optional(),
          imageUrl: z.string().optional(),
          // Nomenclature étendue
          synonyms: z.array(z.string()).optional(),
          authorCitation: z.string().optional(),
          gbifId: z.string().optional(),
          itisId: z.string().optional(),
          powId: z.string().optional(),
          genus: z.string().optional(),
          species: z.string().optional(),
          kingdom: z.string().optional(),
          division: z.string().optional(),
          class: z.string().optional(),
          orderName: z.string().optional(),
          plantPart: z.enum(['fleur','feuille','fruit','zeste','graine','arille','ecorce','bois','racine','rhizome','bulbe','resine','feuille_tige','plante_entiere','thalle','champignon','autre']).optional().nullable(),
        }),
      }))
      .mutation(async ({ input }) => {
        return await db.updatePlant(input.id, input.data);
      }),
    delete: adminProcedure
      .input(z.number())
      .mutation(async ({ input, ctx }) => {
        // Lot D2a : la même règle que plantsAdmin.delete.
        await supprimerFiche("plants", input, ctx.user?.id ?? null);
        invalidatePlantCache(input);
        return { success: true };
      }),
    // Par pages, avec le total (lot L3, 14.12). L'ancienne forme, un identifiant seul,
    // reste acceptée : elle rend la première page.
    getMolecules: publicProcedure
      .input(z.union([z.number(), z.object({ plantId: z.number(), ...couplesPageInput })]))
      .query(async ({ input }) => {
        const demande = typeof input === "number" ? { plantId: input, limit: COUPLES_PAGE_DEFAUT, offset: 0 } : input;
        return moleculesDeLaPlante(demande.plantId, demande);
      }),
    // Lot N2 : variété de / matière tirée de, et ce qui est rattaché à une espèce.
    rattachements: publicProcedure
      .input(z.object({ plantId: z.number().int() }))
      .query(async ({ input }) => rattachementsDeLaPlante(input.plantId)),
    // Gestion des images botaniques
    uploadImage: protectedProcedure
      .input(z.object({
        plantId: z.number(),
        imageData: z.string(), // Base64 encoded image data
        fileName: z.string(),
        contentType: z.string(),
      }))
      .mutation(async ({ input }) => {
        // Extraire les données base64 (enlever le préfixe data:...)
        const base64Data = input.imageData.replace(/^data:[^;]+;base64,/, '');
        const buffer = Buffer.from(base64Data, 'base64');
        
        // Générer un nom de fichier unique
        const timestamp = Date.now();
        const randomSuffix = Math.random().toString(36).substring(2, 8);
        const extension = input.fileName.split('.').pop() || 'jpg';
        const fileKey = `plants/${input.plantId}/botanical-${timestamp}-${randomSuffix}.${extension}`;
        
        // Upload vers S3
        const { storagePut } = await import('../storage');
        const { url } = await storagePut(fileKey, buffer, input.contentType);
        
        // Mettre à jour l'URL dans la base de données
        await db.updatePlantImage(input.plantId, url);
        
        return { url, key: fileKey };
      }),
    updateImage: protectedProcedure
      .input(z.object({
        plantId: z.number(),
        imageUrl: z.string(),
      }))
      .mutation(async ({ input }) => {
        return await db.updatePlantImage(input.plantId, input.imageUrl);
      }),
    deleteImage: protectedProcedure
      .input(z.number())
      .mutation(async ({ input }) => {
        return await db.deletePlantImage(input);
      }),
    // Lot P : une page (100 plantes par défaut, 500 au plus) et le total ;
    // la procédure, sans appelant, rendait toutes les plantes qui ont une image.
    getWithImages: publicProcedure
      .input(z.object(plantPaging).default(PLANT_PAGE_DEFAULT))
      .query(async ({ ctx, input }) => {
        const { items, total } = await getPlantsPage({ ...input, withImage: true, masquer: masquerPour(ctx.user) });
        return toPage(items, total, input.limit, input.offset);
      }),
    getWithoutImages: publicProcedure.query(async ({ ctx }) => {
      return await db.getPlantsWithoutImages(masquerPour(ctx.user));
    }),
    // Plantes avec coordonnées GPS pour la carte
    getWithGPS: publicProcedure.query(async ({ ctx }) => {
      return await db.getPlantsWithGPS(masquerPour(ctx.user));
    }),
    getWithGPSByCategory: publicProcedure
      .input(z.string())
      .query(async ({ ctx, input }) => {
        return await db.getPlantsWithGPSByCategory(input, masquerPour(ctx.user));
      }),
    listFamilies: publicProcedure.query(async ({ ctx }) => {
      const fwc = await db.getPlantFamiliesWithCategories(masquerPour(ctx.user));
      return fwc.map(f => ({ name: f.family, count: f.count }));
    }),
    getByFamily: publicProcedure.input(z.string()).query(async ({ ctx, input }) => {
      const allPlants = await db.getAllPlants(masquerPour(ctx.user)); return allPlants.filter((p) => p.family === input);
    }),
    getByOrigin: publicProcedure
      .input(z.object({ origin: z.string() }))
      .query(async ({ ctx, input }) => {
        const allPlants = await db.getAllPlants(masquerPour(ctx.user));
        const originLower = input.origin.toLowerCase();
        return allPlants.filter((p) =>
          (p.origin && p.origin.toLowerCase().includes(originLower)) ||
          (p.notes && p.notes.toLowerCase().includes(originLower))
        );
      }),
    getFamilyStats: publicProcedure.query(async ({ ctx }) => {
      const fwc = await db.getPlantFamiliesWithCategories(masquerPour(ctx.user));
      return fwc.map(f => ({ family: f.family, count: f.count }));
    }),
    getFamiliesWithCategories: publicProcedure.query(async ({ ctx }) => await db.getPlantFamiliesWithCategories(masquerPour(ctx.user))),
    getSeasonalVariations: publicProcedure
      .input(z.number())
      .query(async ({ input: plantId }) => {
        const { getDb } = await import('../db');
        const { sql } = await import('drizzle-orm');
        const dbConn = await getDb();
        if (!dbConn) return [];
        const result = await dbConn.execute(sql`
          SELECT id, plant_id, season, harvest_period, temperature_range,
                 humidity_range, notes, key_molecules, yield_modifier,
                 quality_score, extraction_notes, created_at
          FROM seasonal_variations
          WHERE plant_id = ${plantId}
          ORDER BY FIELD(season, 'printemps', 'ete', 'automne', 'hiver')
        `);
        const rawResult = result as unknown as Record<string, unknown>[] | { rows: Record<string, unknown>[] };
        const rows = (Array.isArray(rawResult) ? rawResult[0] : (rawResult as { rows: Record<string, unknown>[] }).rows ?? rawResult) as Record<string, unknown>[];
        return rows.map((r: Record<string, unknown>) => ({
          id: r.id as number,
          plantId: r.plant_id as number,
          season: r.season as 'printemps' | 'ete' | 'automne' | 'hiver',
          harvestPeriod: r.harvest_period as string | null,
          temperatureRange: r.temperature_range as string | null,
          humidityRange: r.humidity_range as string | null,
          notes: r.notes as string | null,
          keyMolecules: readJsonColumn(r.key_molecules, []),
          yieldModifier: r.yield_modifier ? parseFloat(String(r.yield_modifier)) : null,
          qualityScore: r.quality_score as number | null,
          extractionNotes: r.extraction_notes as string | null,
          createdAt: r.created_at as Date | null,
        }));
      }),
    // Parfums emblématiques d'une plante
    getPerfumes: publicProcedure
      .input(z.number())
      .query(async ({ input }) => {
        return await db.getPlantPerfumes(input);
      }),
    // Plantes contenant une molécule dominante spécifique (pour les badges)
    getByDominantMolecule: publicProcedure
      .input(z.object({
        moleculeName: z.string().min(1),
        excludePlantId: z.number().optional(),
        limit: z.number().min(1).max(100).default(50),
      }))
      .query(async ({ ctx, input }) => {
        const { getDb } = await import('../db');
        const { sql } = await import('drizzle-orm');
        const dbConn = await getDb();
        if (!dbConn) return [];
        const searchTerm = `%${input.moleculeName}%`;
        const horsMasquees = sql.raw(await etHorsPlantesMasqueesTextePour(ctx.user, "plants.id"));
        const result = await dbConn.execute(
          input.excludePlantId
            ? sql`SELECT id, name, latin_name, category, image_url FROM plants WHERE dominant_molecules LIKE ${searchTerm} AND id != ${input.excludePlantId}${horsMasquees} ORDER BY name LIMIT ${input.limit}`
            : sql`SELECT id, name, latin_name, category, image_url FROM plants WHERE dominant_molecules LIKE ${searchTerm}${horsMasquees} ORDER BY name LIMIT ${input.limit}`
        );
        const rawResult = result as unknown as Record<string, unknown>[] | { rows: Record<string, unknown>[] };
        const rows = (Array.isArray(rawResult) ? rawResult[0] : (rawResult as { rows: Record<string, unknown>[] }).rows ?? rawResult) as Record<string, unknown>[];
        return rows.map((r: Record<string, unknown>) => ({
          id: r.id as number,
          name: r.name as string,
          latinName: r.latin_name as string | null,
          category: r.category as string,
          imageUrl: r.image_url as string | null,
        }));
      }),
    // ---- Enrichissement IA par lot ----
    getBatchEnrichStats: adminProcedure.query(async () => {
      const db2 = await db.getDb();
      const [rows] = await (db2 as unknown as { execute: (q: unknown) => Promise<[Record<string, unknown>[], unknown]> }).execute(
        `SELECT
          COUNT(*) as total,
          SUM(CASE WHEN (notes IS NULL OR notes = '') THEN 1 ELSE 0 END) as missingDescription,
          SUM(CASE WHEN (olfactive_signature IS NULL OR olfactive_signature = '') THEN 1 ELSE 0 END) as missingOlfactiveProfile,
          SUM(CASE WHEN (traditional_use IS NULL OR traditional_use = '') THEN 1 ELSE 0 END) as missingTherapeutic
        FROM plants`
      );
      const r = (rows as Record<string, unknown>[])[0];
      return {
        total: Number(r.total),
        missingDescription: Number(r.missingDescription),
        missingOlfactiveProfile: Number(r.missingOlfactiveProfile),
        missingTherapeutic: Number(r.missingTherapeutic),
      };
    }),

    getForBatchEnrich: adminProcedure
      .input(z.object({
        filter: z.enum(['all', 'missingDescription', 'missingOlfactiveProfile', 'missingTherapeutic']).default('missingDescription'),
        limit: z.number().default(50),
        offset: z.number().default(0),
      }))
      .query(async ({ input }) => {
        const db2 = await db.getDb();
        let where = '1=1';
        if (input.filter === 'missingDescription') where = "(notes IS NULL OR notes = '')";
        if (input.filter === 'missingOlfactiveProfile') where = "(olfactive_signature IS NULL OR olfactive_signature = '')";
        if (input.filter === 'missingTherapeutic') where = "(traditional_use IS NULL OR traditional_use = '')";
        const conn = await getMysqlConnection();
        try {
          const limit = Number(input.limit);
          const offset = Number(input.offset);
          const [rows] = await conn.query(`SELECT id, name, latin_name, family FROM plants WHERE ${where} ORDER BY name LIMIT ${limit} OFFSET ${offset}`);
          const [countRows] = await conn.query(`SELECT COUNT(*) as total FROM plants WHERE ${where}`);
          await conn.end();
          return {
            plants: (rows as Record<string, unknown>[]),
            total: Number((countRows as Record<string, unknown>[])[0]?.total ?? 0),
          };
        } finally {
          // Rend la connexion au pool même en cas d'erreur (sans effet si déjà rendue).
          await conn.end();
        }
      }),

    /**
     * Rapport 9 — Arbre taxonomique visuel
     * Combine les données PERFUMUM (famille, genre, espèce) avec Wikidata (P171 parent taxon)
     * pour construire un arbre hiérarchique navigable depuis la fiche plante.
     */
    getTaxonomyTree: publicProcedure
      .input(z.object({
        plantId: z.number(),
        useWikidata: z.boolean().default(true),
      }))
      .query(async ({ input }) => {
        const conn = await getMysqlConnection();

        try {
          // 1. Récupérer la plante cible avec ses métadonnées taxonomiques
          const [plantRows] = await conn.query(
            `SELECT id, name, latin_name, family, wikidata_qid, ncbi_tax_id, gbif_id, pow_id
             FROM plants WHERE id = ? LIMIT 1`,
            [input.plantId]
          );
          const plant = (plantRows as Record<string, unknown>[])[0];
          if (!plant) throw new TRPCError({ code: 'NOT_FOUND', message: 'Plante introuvable' });

          const latinName = (plant.latin_name as string) || '';
          // Extraire le genre depuis le nom latin (premier mot) — ex: "Rosa damascena" → "Rosa"
          // Ignorer si le premier mot n'est pas un genre valide (majuscule + lettres uniquement)
          const rawGenus = latinName.trim().split(/\s+/)[0] || '';
          const genus = /^[A-Z][a-z]+$/.test(rawGenus) ? rawGenus : '';
          const family = (plant.family as string) || '';

          // 2. Espèces sœurs (même genre)
          let siblingsRows: Record<string, unknown>[] = [];
          if (genus) {
            const [sib] = await conn.query(
              `SELECT id, name, latin_name, family, wikidata_qid
               FROM plants WHERE latin_name LIKE ? AND id != ? ORDER BY latin_name LIMIT 30`,
              [`${genus} %`, input.plantId]
            );
            siblingsRows = sib as Record<string, unknown>[];
          }

          // 3. Autres genres de la même famille
          let familyRows: Record<string, unknown>[] = [];
          if (family) {
            const [fam] = await conn.query(
              `SELECT id, name, latin_name, family, wikidata_qid
               FROM plants WHERE family = ? AND (latin_name IS NULL OR latin_name NOT LIKE ?)
               ORDER BY name LIMIT 20`,
              [family, `${genus} %`]
            );
            familyRows = fam as Record<string, unknown>[];
          }

          // 4. Ancêtres Wikidata via P171 (parent taxon)
          let wikidataAncestors: Array<{
            qid: string; label: string; rank: string; rankLabel: string; parentQid?: string;
          }> = [];

          if (input.useWikidata && plant.wikidata_qid) {
            try {
              const qid = plant.wikidata_qid as string;
              const sparqlQuery = `SELECT ?taxon ?taxonLabel ?rank ?rankLabel ?parent WHERE {
  VALUES ?startTaxon { wd:${qid} }
  ?startTaxon wdt:P171* ?taxon .
  ?taxon wdt:P105 ?rank .
  OPTIONAL { ?taxon wdt:P171 ?parent . }
  SERVICE wikibase:label { bd:serviceParam wikibase:language "fr,en" . }
}
ORDER BY ?rank
LIMIT 20`;
              const wikidataUrl = `https://query.wikidata.org/sparql?query=${encodeURIComponent(sparqlQuery)}&format=json`;
              const controller = new AbortController();
              const timeout = setTimeout(() => controller.abort(), 8000);
              const resp = await fetch(wikidataUrl, {
                headers: { 'Accept': 'application/sparql-results+json', 'User-Agent': 'PERFUMUM-Research/1.0' },
                signal: controller.signal,
              });
              clearTimeout(timeout);
              if (resp.ok) {
                const data = await resp.json() as { results?: { bindings?: Record<string, { value: string }>[] } };
                const bindings = data.results?.bindings || [];
                wikidataAncestors = bindings.map((b) => ({
                  qid: b.taxon?.value?.replace('http://www.wikidata.org/entity/', '') || '',
                  label: b.taxonLabel?.value || '',
                  rank: b.rank?.value?.replace('http://www.wikidata.org/entity/', '') || '',
                  rankLabel: b.rankLabel?.value || '',
                  parentQid: b.parent?.value?.replace('http://www.wikidata.org/entity/', '') || undefined,
                })).filter((a) => a.qid && a.label);
              }
            } catch {
              // Wikidata indisponible — on continue sans les ancêtres
            }
          }

          // 5. Construire l'arbre hiérarchique PERFUMUM
          const otherGenera: Record<string, Record<string, unknown>[]> = {};
          for (const fp of familyRows) {
            const fpGenus = ((fp.latin_name as string) || '').trim().split(/\s+/)[0] || (fp.name as string);
            if (!otherGenera[fpGenus]) otherGenera[fpGenus] = [];
            otherGenera[fpGenus].push(fp);
          }

          const tree = {
            id: `family-${family}`,
            name: family || 'Famille inconnue',
            type: 'family' as const,
            level: 0,
            perfumumId: null as number | null,
            wikidataQid: null as string | null,
            latinName: null as string | null,
            children: [
              {
                id: `genus-${genus}`,
                name: genus || 'Genre inconnu',
                type: 'genus' as const,
                level: 1,
                perfumumId: null as number | null,
                wikidataQid: null as string | null,
                latinName: null as string | null,
                children: [
                  {
                    id: `plant-${plant.id}`,
                    name: (plant.name as string) || '',
                    type: 'target' as const,
                    level: 2,
                    perfumumId: plant.id as number,
                    wikidataQid: (plant.wikidata_qid as string) || null,
                    latinName: latinName || null,
                    children: [],
                  },
                  ...siblingsRows.map((s) => ({
                    id: `plant-${s.id}`,
                    name: (s.name as string) || '',
                    type: 'sibling' as const,
                    level: 2,
                    perfumumId: s.id as number,
                    wikidataQid: (s.wikidata_qid as string) || null,
                    latinName: (s.latin_name as string) || null,
                    children: [],
                  })),
                ],
              },
              ...Object.entries(otherGenera).slice(0, 8).map(([g, plants_]) => ({
                id: `genus-other-${g}`,
                name: g,
                type: 'genus' as const,
                level: 1,
                perfumumId: null as number | null,
                wikidataQid: null as string | null,
                latinName: null as string | null,
                children: plants_.slice(0, 5).map((p_) => ({
                  id: `plant-${p_.id}`,
                  name: (p_.name as string) || '',
                  type: 'other' as const,
                  level: 2,
                  perfumumId: p_.id as number,
                  wikidataQid: (p_.wikidata_qid as string) || null,
                  latinName: (p_.latin_name as string) || null,
                  children: [],
                })),
              })),
            ],
          };

          return {
            tree,
            plant: {
              id: plant.id as number,
              name: plant.name as string,
              latinName,
              family,
              genus,
              wikidataQid: (plant.wikidata_qid as string) || null,
              gbifId: (plant.gbif_id as string) || null,
              ncbiTaxId: (plant.ncbi_tax_id as string) || null,
            },
            wikidataAncestors,
            stats: {
              siblingCount: siblingsRows.length,
              familyCount: familyRows.length,
              ancestorCount: wikidataAncestors.length,
            },
          };
        } finally {
          await conn.end();
        }
      }),
});
