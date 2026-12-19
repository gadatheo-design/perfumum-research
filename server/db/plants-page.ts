/**
 * Une page de plantes (lot P, étape 5).
 *
 * `plants.list` rendait la table entière, 59 colonnes par plante (6,2 Mo au
 * 24.11). Les écrans qui ont besoin de toutes les plantes demandent
 * maintenant des pages, et seulement les colonnes qu'ils lisent
 * (`fields`) ; `id` est toujours rendu. Sans `fields`, la plante entière,
 * comme avant : c'est la limite de 500 lignes qui borne la réponse.
 *
 * L'ordre est celui de `plants.list` : alphabétique naturel, puis
 * identifiant (stable d'une page à l'autre).
 */
import { and, asc, count, eq, getTableColumns, isNotNull, like, or, sql, type SQL } from "drizzle-orm";
import { plants, type Plant } from "../../drizzle/schema";
import { getDb } from "./core";
import { motifContient, ordreNaturel } from "./ordreNaturel";
import { horsPlantesMasquees } from "./plantesMasquees";

export const PLANT_PAGE_LIMIT_DEFAULT = 100;
export const PLANT_PAGE_LIMIT_MAX = 500;

const plantColumns = getTableColumns(plants);
export type PlantField = keyof typeof plantColumns;
export const PLANT_FIELDS = Object.keys(plantColumns) as [PlantField, ...PlantField[]];

export interface PlantsPageOptions {
  limit: number;
  offset: number;
  /** Colonnes à rendre ; `id` est toujours présent. Défaut : toutes. */
  fields?: PlantField[];
  /** Cherche, sans tenir compte de la casse, dans le nom, le nom latin et la signature olfactive. */
  search?: string;
  category?: string;
  family?: string;
  /** Seulement les plantes placées sur la carte (latitude et longitude). */
  withGps?: boolean;
  /** Seulement les plantes qui ont une image. */
  withImage?: boolean;
  /** Texte cherché tel quel dans `dominantMolecules` (colonne de texte libre). */
  dominantMolecule?: string;
  /** Sans les plantes masquées (lot N3d, C10) : une lecture publique. */
  masquer?: boolean;
}

export async function getPlantsPage(
  options: PlantsPageOptions
): Promise<{ items: Partial<Plant>[]; total: number }> {
  const db = await getDb();
  if (!db) return { items: [], total: 0 };

  const conditions: SQL[] = [];
  const search = options.search?.trim().toLowerCase();
  if (search) {
    const pattern = motifContient(search);
    conditions.push(
      or(
        sql`LOWER(${plants.name}) LIKE ${pattern}`,
        sql`LOWER(${plants.latinName}) LIKE ${pattern}`,
        sql`LOWER(${plants.olfactiveSignature}) LIKE ${pattern}`
      )!
    );
  }
  if (options.category) conditions.push(sql`${plants.category} = ${options.category}`);
  if (options.family) conditions.push(eq(plants.family, options.family));
  if (options.withGps) conditions.push(and(isNotNull(plants.latitude), isNotNull(plants.longitude))!);
  if (options.withImage) conditions.push(sql`${plants.imageUrl} IS NOT NULL AND ${plants.imageUrl} != ''`);
  if (options.dominantMolecule) conditions.push(like(plants.dominantMolecules, `%${options.dominantMolecule}%`));
  const horsMasquees = options.masquer ? await horsPlantesMasquees(plants.id) : undefined;
  if (horsMasquees) conditions.push(horsMasquees);
  const where = conditions.length ? and(...conditions) : undefined;

  const wanted = new Set<PlantField>(options.fields?.length ? options.fields : PLANT_FIELDS);
  wanted.add("id");
  const selection = Object.fromEntries(PLANT_FIELDS.filter(f => wanted.has(f)).map(f => [f, plantColumns[f]])) as Record<
    string,
    (typeof plantColumns)[PlantField]
  >;

  const [rows, totals] = await Promise.all([
    db
      .select(selection)
      .from(plants)
      .where(where)
      .orderBy(ordreNaturel(plants.name), asc(plants.id))
      .limit(options.limit)
      .offset(options.offset),
    db.select({ total: count() }).from(plants).where(where),
  ]);

  return { items: rows as Partial<Plant>[], total: Number(totals[0]?.total ?? 0) };
}
