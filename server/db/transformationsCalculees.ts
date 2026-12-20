/**
 * Lot N4a, 1.4 d : les transformations d'une recette, calculées.
 *
 * transformation_recipe_impacts (les mêmes 33 transformations données à 178 recettes, avec 96
 * phrases et aucune source, posées le 29.01) est vidée par deploy/nettoyage/n4-transformations.mjs.
 * À la place, un calcul : les transformations connues (molecular_transformations,
 * pyrolysis_transformations) dont la molécule source est une molécule de la recette
 * (molecules_recettes). C'est un lien « déduit » (D) : rien n'est enregistré, et chaque réponse le
 * dit (`calcule: true`, `provenance: "D"`). Aucune part, aucun degré d'impact n'est inventé.
 */
import { TRPCError } from "@trpc/server";
import { withMysqlConnection } from "./mysqlPool";
import { cleNaturelleSql } from "./ordreNaturel";
import { sqlInt } from "./sqlInt";
import { TITRE_TRANSFORMATIONS_CALCULEES } from "../../shared/transformationsCalculees";

export const PROVENANCE_CALCULEE = "D" as const;
export const TITRE_CALCULE = TITRE_TRANSFORMATIONS_CALCULEES;
export const IMPACTS_TABLE_VIDEE =
  "Les transformations d'une recette sont calculées depuis le lot N4 (molécules de la recette) : plus aucun impact ne s'enregistre.";

/** Les transformations reliées par leur molécule source, des deux tables. */
const TRANSFORMATIONS_SQL = `
  SELECT 'molecular_transformations' AS table_origine, mt.id AS transformation_id,
         mt.source_molecule_id, mt.product_molecule_id,
         mt.source_molecule_name AS source_ecrit, mt.product_molecule_name AS produit_ecrit,
         CAST(mt.transformation_type AS CHAR) AS transformation_type, NULL AS mecanisme,
         mt.temperature_min, mt.temperature_max, mt.temperature_optimal, NULL AS temperature_range,
         mt.olfactory_change_description AS description, NULL AS toxicity_level
    FROM molecular_transformations mt
   WHERE mt.source_molecule_id IS NOT NULL
  UNION ALL
  SELECT 'pyrolysis_transformations', pt.id,
         pt.source_molecule_id, pt.product_molecule_id,
         pt.source_molecule, pt.product_molecule,
         'pyrolysis', pt.mechanism,
         NULL, NULL, NULL, pt.temperature_range,
         pt.notes, CAST(pt.toxicity_level AS CHAR)
    FROM pyrolysis_transformations pt
   WHERE pt.source_molecule_id IS NOT NULL`;

/** Les couples recette–transformation calculés, avec les noms des fiches. */
const COUPLES_SQL = `
  SELECT mr.recette_id, r.name AS recette_name, CAST(r.category AS CHAR) AS recette_category,
         t.table_origine, t.transformation_id,
         t.source_molecule_id, COALESCE(ms.name, t.source_ecrit) AS source_molecule_name,
         t.product_molecule_id, COALESCE(mp.name, t.produit_ecrit) AS product_molecule_name,
         t.transformation_type, t.mecanisme, t.temperature_min, t.temperature_max, t.temperature_optimal,
         t.temperature_range, t.description AS olfactory_change_description, t.toxicity_level
    FROM (${TRANSFORMATIONS_SQL}) t
    JOIN molecules_recettes mr ON mr.molecule_id = t.source_molecule_id
    JOIN recettes r ON r.id = mr.recette_id
    LEFT JOIN molecules ms ON ms.id = t.source_molecule_id
    LEFT JOIN molecules mp ON mp.id = t.product_molecule_id`;

type Ligne = Record<string, unknown>;

async function lignes(requete: string, params: unknown[] = []): Promise<Ligne[]> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Ligne[];
  });
}

const ORDRE = `${cleNaturelleSql("c.source_molecule_name")}, c.table_origine, c.transformation_id`;

function couple(l: Ligne) {
  return {
    ...l,
    id: `${l.recette_id}:${l.table_origine}:${l.transformation_id}`,
    calcule: true as const,
    provenance: PROVENANCE_CALCULEE,
  };
}

/** Une recette : ses transformations calculées (200 au plus, avec le total). */
export async function transformationsDeLaRecette(recetteId: number, limite = 200) {
  const limit = sqlInt(limite, { min: 1, max: 200 });
  const [{ total }] = await lignes(`SELECT COUNT(*) AS total FROM (${COUPLES_SQL}) c WHERE c.recette_id = ?`, [recetteId]);
  const rows = await lignes(`SELECT c.* FROM (${COUPLES_SQL}) c WHERE c.recette_id = ? ORDER BY ${ORDRE} LIMIT ${limit}`, [recetteId]);
  return {
    success: true as const,
    calcule: true as const,
    provenance: PROVENANCE_CALCULEE,
    titre: TITRE_CALCULE,
    total: Number(total),
    transformations: rows.map(l => {
      const { id: _id, ...reste } = couple(l);
      return { ...reste, id: Number(l.transformation_id) };
    }),
  };
}

/** Tous les couples calculés, par page (onglet « Impacts recettes »). */
export async function couplesCalcules(filtres: {
  transformationId?: number;
  recetteId?: number;
  impactType?: string;
  limit: number;
  offset: number;
}) {
  const base = { success: true as const, calcule: true as const, provenance: PROVENANCE_CALCULEE, limit: filtres.limit, offset: filtres.offset };
  // Aucun degré d'impact n'est calculé : ce filtre ne trouve rien.
  if (filtres.impactType) return { ...base, impacts: [], total: 0 };
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filtres.transformationId) {
    // L'identifiant d'une transformation de molecular_transformations, comme avant le lot N4.
    conditions.push("c.table_origine = 'molecular_transformations' AND c.transformation_id = ?");
    params.push(filtres.transformationId);
  }
  if (filtres.recetteId) {
    conditions.push("c.recette_id = ?");
    params.push(filtres.recetteId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = sqlInt(filtres.limit, { min: 1, max: 200 });
  const offset = sqlInt(filtres.offset, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(`SELECT COUNT(*) AS total FROM (${COUPLES_SQL}) c ${where}`, params);
  const rows = await lignes(
    `SELECT c.* FROM (${COUPLES_SQL}) c ${where} ORDER BY ${cleNaturelleSql("c.recette_name")}, c.recette_id, ${ORDRE} LIMIT ${limit} OFFSET ${offset}`,
    params
  );
  return { ...base, impacts: rows.map(couple), total: Number(total) };
}

/** Les recettes dont une molécule est la source d'une transformation (molecular_transformations). */
export async function recettesDeLaTransformation(transformationId: number) {
  const rows = await lignes(
    `SELECT DISTINCT c.recette_id AS id, c.recette_name AS name, c.recette_category AS category
       FROM (${COUPLES_SQL}) c
      WHERE c.table_origine = 'molecular_transformations' AND c.transformation_id = ?
      ORDER BY ${cleNaturelleSql("c.recette_name")}, c.recette_id
      LIMIT 500`,
    [transformationId]
  );
  return { success: true as const, calcule: true as const, provenance: PROVENANCE_CALCULEE, recipes: rows };
}

/** Statistiques des couples calculés. */
export async function statistiquesCalculees() {
  const topTransformations = await lignes(
    `SELECT c.table_origine, c.transformation_id, MIN(c.source_molecule_name) AS source_molecule_name,
            MIN(c.product_molecule_name) AS product_molecule_name, COUNT(*) AS recipe_count
       FROM (${COUPLES_SQL}) c
      GROUP BY c.table_origine, c.transformation_id
      ORDER BY recipe_count DESC, c.table_origine, c.transformation_id
      LIMIT 10`
  );
  const topRecipes = await lignes(
    `SELECT c.recette_id AS id, MIN(c.recette_name) AS name, MIN(c.recette_category) AS category, COUNT(*) AS transformation_count
       FROM (${COUPLES_SQL}) c
      GROUP BY c.recette_id
      ORDER BY transformation_count DESC, c.recette_id
      LIMIT 10`
  );
  return {
    success: true as const,
    calcule: true as const,
    provenance: PROVENANCE_CALCULEE,
    stats: {
      // Aucun degré d'impact n'est calculé.
      impactCounts: [] as Ligne[],
      topTransformations,
      topRecipes,
    },
  };
}

export function refuserImpact(): never {
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: IMPACTS_TABLE_VIDEE });
}
