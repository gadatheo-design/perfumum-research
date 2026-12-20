/**
 * Router tRPC — Olfactive Emissions (NOSE Phase 1)
 * od:L12 Smell Emission — Conditions d'émission d'une odeur
 * Ontologie NOSE / Odeuropa — https://odeuropa.eu
 */

import { z } from "zod";
import { router, publicProcedure, protectedProcedure, adminProcedure } from "../_core/trpc";
import { TRPCError } from "@trpc/server";
import mysql from "mysql2/promise";
import { getMysqlConnection } from "../db/mysqlPool";
import { sqlInt } from "../db/sqlInt";
import { estPlanteMasquee, etHorsPlantesMasqueesTextePour, masquerPour } from "../db/plantesMasquees";

async function getDb() {
  return getMysqlConnection();
}

/**
 * Colonnes communes aux deux requêtes d'émissions. Les noms sont ceux du SQL :
 * ces requêtes sont écrites à la main et ne passent pas par le mappage
 * camelCase de Drizzle.
 */
export interface OlfactiveEmissionRow {
  id: number;
  plant_id: number | null;
  molecule_id: number | null;
  plant_part: string | null;
  extraction_method: string | null;
  percentage: string | number | null;
  percentage_min: string | number | null;
  percentage_max: string | number | null;
  concentration_ppm: string | number | null;
  concentration_unit: string | null;
  analysis_method: string | null;
  analysis_source: string | null;
  geographic_origin: string | null;
  role: string | null;
  is_signature: number | boolean | null;
  notes: string | null;
  source_table: string | null;
}

/** Émissions vues depuis une plante : la molécule est jointe. */
export interface OlfactiveEmissionByPlantRow extends OlfactiveEmissionRow {
  molecule_name: string | null;
  cas_number: string | null;
  formula: string | null;
  chemical_family: string | null;
}

/** Émissions vues depuis une molécule : la plante et le tabac sont joints. */
export interface OlfactiveEmissionByMoleculeRow extends OlfactiveEmissionRow {
  tabac_id: number | null;
  plant_name: string | null;
  latin_name: string | null;
  plant_family: string | null;
  tabac_name: string | null;
}

/**
 * Lot N4a (décision 1 de Ted, 20.12) : olfactive_emissions était une copie, faite le 18.03, de
 * plant_molecules (1 461 lignes), tabac_molecule_links (174), gcms_peaks (65) et
 * landrace_terpene_profiles (45). Elle est archivée puis vidée (n4-doublons.mjs, partie a) ; les
 * onglets « GC-MS » des fiches plante et molécule lisent les tables gardées qui portent les
 * identifiants : plant_molecules et tabac_molecule_links. Les pics de gcms_peaks et les profils
 * des landraces n'y portent qu'un nom de composé : ils restent sur leurs pages, ils ne sont plus
 * recopiés ici. Les champs que ces tables ne portent pas (partie, méthode d'extraction et
 * d'analyse, origine, concentration) sont vides : aucun n'est déduit. Un filtre par méthode
 * d'analyse ne trouve donc rien. Les écritures (create, delete, importFromCsv) refusent.
 */
export const EMISSIONS_TABLE_VIDEE =
  "olfactive_emissions est vidée (lot N4a) : un couple plante–molécule s'écrit dans plant_molecules, un lien tabac–molécule dans tabac_molecule_links";

const refuserEcriture = (): never => {
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: EMISSIONS_TABLE_VIDEE });
};

/** Le pourcentage d'un couple : le typique, sinon la valeur historique (deux colonnes de la base). */
const POURCENTAGE_DU_COUPLE = "COALESCE(pm.percentage_typical, pm.percentage)";

/** Colonnes d'une émission lue dans plant_molecules (alias pm), dans l'ordre de OlfactiveEmissionRow. */
const COLONNES_DU_COUPLE = `
  pm.plant_id, pm.molecule_id,
  NULL AS plant_part, NULL AS extraction_method,
  ${POURCENTAGE_DU_COUPLE} AS percentage, pm.percentage_min, pm.percentage_max,
  NULL AS concentration_ppm, NULL AS concentration_unit,
  NULL AS analysis_method, pm.source AS analysis_source, NULL AS geographic_origin,
  CAST(pm.role AS CHAR) AS role, pm.is_signature, pm.notes, 'plant_molecules' AS source_table`;

export const olfactiveEmissionsRouter = router({

  /**
   * Les molécules d'une plante (onglet GC-MS de la fiche plante) : plant_molecules, par pages.
   */
  getByPlant: publicProcedure
    .input(z.object({
      plantId: z.number(),
      limit: z.number().min(1).max(200).default(50),
      offset: z.number().min(0).default(0),
      role: z.enum(["majeur", "secondaire", "trace", "variable", "signature"]).optional(),
      analysisMethod: z.enum(["gc_ms", "gc_fid", "hplc", "rnm", "headspace_gcms", "spme_gcms", "autre"]).optional(),
    }))
    .query(async ({ input, ctx }) => {
      const vide = { emissions: [] as OlfactiveEmissionByPlantRow[], total: 0 };
      // Aucune méthode d'analyse n'est enregistrée dans plant_molecules.
      if (input.analysisMethod) return vide;
      if (masquerPour(ctx.user) && (await estPlanteMasquee(input.plantId))) return vide;
      const limit = sqlInt(input.limit, { min: 1, max: 200 });
      const offset = sqlInt(input.offset, { min: 0, max: 1_000_000 });
      const conn = await getDb();
      try {
        let where = "pm.plant_id = ?";
        const params: unknown[] = [input.plantId];
        if (input.role === "signature") where += " AND pm.is_signature = 1";
        else if (input.role) {
          where += " AND pm.role = ?";
          params.push(input.role);
        }

        const [rows] = await conn.execute<mysql.RowDataPacket[]>(`
          SELECT
            pm.molecule_id AS id, ${COLONNES_DU_COUPLE},
            m.name AS molecule_name,
            m.cas_number,
            m.formula,
            m.chemicalFamily AS chemical_family
          FROM plant_molecules pm
          JOIN molecules m ON m.id = pm.molecule_id
          WHERE ${where}
          ORDER BY
            COALESCE(pm.role = 'fumée', 0),
            pm.is_signature DESC,
            ${POURCENTAGE_DU_COUPLE} IS NULL,
            ${POURCENTAGE_DU_COUPLE} DESC,
            pm.molecule_id
          LIMIT ${limit} OFFSET ${offset}
        `, params);

        const [countRow] = await conn.execute<mysql.RowDataPacket[]>(
          `SELECT COUNT(*) AS total FROM plant_molecules pm JOIN molecules m ON m.id = pm.molecule_id WHERE ${where}`,
          params
        );

        return {
          emissions: rows as unknown as OlfactiveEmissionByPlantRow[],
          total: Number((countRow[0] as { total: number }).total),
        };
      } finally {
        await conn.end();
      }
    }),

  /**
   * Les plantes et les tabacs d'une molécule (onglet GC-MS de la fiche molécule) :
   * plant_molecules (sans les plantes masquées pour un visiteur) et tabac_molecule_links. Une
   * ligne de tabac a pour identifiant l'opposé de celui du tabac (clé d'affichage unique).
   */
  getByMolecule: publicProcedure
    .input(z.object({
      moleculeId: z.number(),
      limit: z.number().min(1).max(200).default(50),
      offset: z.number().min(0).default(0),
    }))
    .query(async ({ input, ctx }) => {
      const limit = sqlInt(input.limit, { min: 1, max: 200 });
      const offset = sqlInt(input.offset, { min: 0, max: 1_000_000 });
      const horsMasquees = await etHorsPlantesMasqueesTextePour(ctx.user, "pm.plant_id");
      const conn = await getDb();
      try {
        const [rows] = await conn.execute<mysql.RowDataPacket[]>(`
          SELECT * FROM (
            SELECT
              pm.plant_id AS id, ${COLONNES_DU_COUPLE},
              NULL AS tabac_id,
              p.name AS plant_name, p.latin_name, p.family AS plant_family, NULL AS tabac_name
            FROM plant_molecules pm
            JOIN plants p ON p.id = pm.plant_id
            WHERE pm.molecule_id = ?${horsMasquees}
            UNION ALL
            SELECT
              -tml.tabac_id AS id, NULL AS plant_id, tml.molecule_id,
              NULL AS plant_part, NULL AS extraction_method,
              NULL AS percentage, NULL AS percentage_min, NULL AS percentage_max,
              NULL AS concentration_ppm, NULL AS concentration_unit,
              NULL AS analysis_method, NULL AS analysis_source, NULL AS geographic_origin,
              NULL AS role, 0 AS is_signature, tml.notes, 'tabac_molecule_links' AS source_table,
              tml.tabac_id,
              NULL AS plant_name, NULL AS latin_name, NULL AS plant_family, t.name AS tabac_name
            FROM tabac_molecule_links tml
            JOIN tabacs t ON t.id = tml.tabac_id
            WHERE tml.molecule_id = ?
          ) e
          ORDER BY e.is_signature DESC, e.percentage IS NULL, e.percentage DESC, e.source_table, e.id
          LIMIT ${limit} OFFSET ${offset}
        `, [input.moleculeId, input.moleculeId]);

        const [countRow] = await conn.execute<mysql.RowDataPacket[]>(
          `SELECT
             (SELECT COUNT(*) FROM plant_molecules pm JOIN plants p ON p.id = pm.plant_id WHERE pm.molecule_id = ?${horsMasquees})
           + (SELECT COUNT(*) FROM tabac_molecule_links tml JOIN tabacs t ON t.id = tml.tabac_id WHERE tml.molecule_id = ?) AS total`,
          [input.moleculeId, input.moleculeId]
        );

        return {
          emissions: rows as unknown as OlfactiveEmissionByMoleculeRow[],
          total: Number((countRow[0] as { total: number }).total),
        };
      } finally {
        await conn.end();
      }
    }),

  /**
   * Statistiques globales des émissions (pour la page NOSE/admin)
   */
  getStats: adminProcedure.query(async () => {
    // Lot N4a : les tables gardées (plant_molecules, tabac_molecule_links), plus la copie vidée.
    const conn = await getDb();
    try {
      const nombre = async (requete: string) => {
        const [r] = await conn.execute<mysql.RowDataPacket[]>(requete);
        return Number((r[0] as { n: number }).n);
      };
      const couples = await nombre("SELECT COUNT(*) AS n FROM plant_molecules");
      const tabacs = await nombre("SELECT COUNT(*) AS n FROM tabac_molecule_links");
      const avecPourcentage = await nombre(`SELECT COUNT(*) AS n FROM plant_molecules pm WHERE ${POURCENTAGE_DU_COUPLE} IS NOT NULL`);
      const [byRole] = await conn.execute<mysql.RowDataPacket[]>(`
        SELECT CAST(role AS CHAR) AS role, COUNT(*) AS n
        FROM plant_molecules
        GROUP BY CAST(role AS CHAR)
        ORDER BY n DESC
      `);
      const [topMolecules] = await conn.execute<mysql.RowDataPacket[]>(`
        SELECT m.name, m.id, COUNT(*) AS occurrences, AVG(${POURCENTAGE_DU_COUPLE}) AS avg_pct
        FROM plant_molecules pm
        JOIN molecules m ON pm.molecule_id = m.id
        GROUP BY m.id, m.name
        ORDER BY occurrences DESC
        LIMIT 10
      `);

      return {
        total: couples + tabacs,
        withPercentage: avecPourcentage,
        withMolecule: couples + tabacs,
        // Aucune méthode d'analyse n'est enregistrée dans les tables gardées.
        byMethod: [] as mysql.RowDataPacket[],
        byRole,
        bySource: [
          { source_table: "plant_molecules", n: couples },
          { source_table: "tabac_molecule_links", n: tabacs },
        ],
        topMolecules,
      };
    } finally {
      await conn.end();
    }
  }),

  /**
   * Créer une émission manuellement (admin)
   */
  create: adminProcedure
    .input(z.object({
      plantId: z.number().optional(),
      moleculeId: z.number().optional(),
      tabacId: z.number().optional(),
      plantPart: z.enum(["fleur","feuille","fruit","zeste","graine","ecorce","bois","racine","rhizome","resine","plante_entiere","autre"]).optional(),
      extractionMethod: z.enum(["hydrodistillation","entrainement_vapeur","expression_a_froid","extraction_co2","enfleurage","maceration","teinture","solvant_organique","pyrolyse","headspace","spme","autre"]).optional(),
      percentage: z.number().min(0).max(100).optional(),
      percentageMin: z.number().min(0).max(100).optional(),
      percentageMax: z.number().min(0).max(100).optional(),
      concentrationPpm: z.number().min(0).optional(),
      analysisMethod: z.enum(["gc_ms","gc_fid","hplc","rnm","headspace_gcms","spme_gcms","autre"]).optional(),
      analysisSource: z.string().max(500).optional(),
      geographicOrigin: z.string().max(255).optional(),
      role: z.enum(["majeur","secondaire","trace","variable","signature"]).optional(),
      isSignature: z.boolean().default(false),
      notes: z.string().optional(),
    }))
    .mutation(async () => {
      // Lot N4a : olfactive_emissions est vidée ; plus aucune écriture.
      return refuserEcriture();
    }),

  /**
   * Supprimer une émission (admin)
   */
  delete: protectedProcedure
    .input(z.object({ id: z.number() }))
    .mutation(async ({ ctx }) => {
      if (ctx.user.role !== "admin") throw new TRPCError({ code: "FORBIDDEN" });
      return refuserEcriture();
    }),

  importFromCsv: adminProcedure
    .input(z.object({
      rows: z.array(z.object({
        plant_id: z.string().optional(),
        molecule_id: z.string().optional(),
        plant_part: z.string().optional(),
        extraction_method: z.string().optional(),
        percentage: z.string().optional(),
        role: z.string().optional(),
        analysis_method: z.string().optional(),
        analysis_source: z.string().optional(),
        geographic_origin: z.string().optional(),
        notes: z.string().optional(),
        is_signature: z.string().optional(),
      })),
      overwrite: z.boolean().default(false),
    }))
    .mutation(async (): Promise<{ created: number; skipped: number; errors: number }> => {
      // Lot N4a : olfactive_emissions est vidée ; plus aucune écriture.
      return refuserEcriture();
    }),
});
