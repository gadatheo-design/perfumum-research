/**
 * Parcours olfactif, servi niveau par niveau (lot P).
 *
 * La page téléchargeait les terroirs, les plantes, les molécules et les deux
 * tables de liaisons (38 Mo sur la base à l'échelle) pour les croiser dans le
 * navigateur. Elle demande maintenant le niveau affiché :
 *   - les terroirs, avec le nombre de plantes de chacun ;
 *   - les plantes d'un terroir, avec le nombre de molécules de chacune ;
 *   - les molécules d'une plante.
 *
 * Chaque liste est bornée par son parent (une table de terroirs, les plantes
 * d'un terroir, les molécules d'une plante) : le serveur en lit les colonnes
 * affichées, applique les conditions que la page appliquait, range par ordre
 * alphabétique naturel (shared/ordreNaturel.ts) et rend une page.
 */
import { and, count, eq, inArray, isNotNull } from "drizzle-orm";
import { horsPlantesMasquees } from "./plantesMasquees";
import { molecules, plantMolecules, plants, plantTerroirs, terroirs } from "../../drizzle/schema";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { getDb } from "../db";

export const PARCOURS_LIMIT_DEFAULT = 48;
export const PARCOURS_LIMIT_MAX = 200;

export interface ParcoursPage<T> {
  items: T[];
  /** Lignes qui passent les filtres. */
  total: number;
  /** Lignes du niveau, sans filtre. */
  totalAll: number;
  limit: number;
  offset: number;
  nextOffset: number | null;
}

interface Named {
  id: number;
  name: string;
}

function emptyPage<T>(limit: number, offset: number): ParcoursPage<T> {
  return { items: [], total: 0, totalAll: 0, limit, offset, nextOffset: null };
}

/** Filtre, range par nom puis identifiant, et découpe. */
function pageOf<T extends Named>(all: T[], keep: (row: T) => boolean, limit: number, offset: number): ParcoursPage<T> {
  const kept = all.filter(keep).sort((a, b) => comparerNaturel(a.name, b.name) || a.id - b.id);
  const items = kept.slice(offset, offset + limit);
  const next = offset + items.length;
  return { items, total: kept.length, totalAll: all.length, limit, offset, nextOffset: next < kept.length ? next : null };
}

/** « contient », sans tenir compte de la casse : la recherche de la page. */
function contains(text: string | null | undefined, query: string): boolean {
  return !!text && text.toLowerCase().includes(query);
}

export interface TerroirFilters {
  search?: string;
  climate?: string;
  country?: string;
}

export async function getParcoursTerroirsPage(options: { filters: TerroirFilters; limit: number; offset: number; masquer?: boolean }) {
  const { filters, limit, offset } = options;
  const db = await getDb();
  if (!db) return emptyPage<never>(limit, offset);

  const all = await db
    .select({
      id: terroirs.id,
      name: terroirs.name,
      country: terroirs.country,
      region: terroirs.region,
      climateType: terroirs.climateType,
    })
    .from(terroirs);

  const query = filters.search?.toLowerCase();
  const page = pageOf(
    all,
    terroir =>
      (!query || contains(terroir.name, query) || contains(terroir.country, query) || contains(terroir.region, query)) &&
      (!filters.climate || terroir.climateType === filters.climate) &&
      (!filters.country || terroir.country === filters.country),
    limit,
    offset
  );

  // Nombre de plantes de chaque terroir de la page (liaisons dont la plante existe).
  const ids = page.items.map(terroir => terroir.id);
  const counts = ids.length
    ? await db
        .select({ terroirId: plantTerroirs.terroirId, total: count() })
        .from(plantTerroirs)
        .innerJoin(plants, eq(plantTerroirs.plantId, plants.id))
        .where(and(inArray(plantTerroirs.terroirId, ids), options.masquer ? await horsPlantesMasquees(plants.id) : undefined))
        .groupBy(plantTerroirs.terroirId)
    : [];
  const countOf = new Map(counts.map(row => [row.terroirId, Number(row.total)]));
  return { ...page, items: page.items.map(terroir => ({ ...terroir, plantCount: countOf.get(terroir.id) ?? 0 })) };
}

export interface TerroirPlantFilters {
  category?: string;
  /** Famille botanique : le filtre « famille olfactive » de la page lit cette colonne. */
  family?: string;
  search?: string;
}

export async function getParcoursPlantsPage(options: {
  terroirId: number;
  filters: TerroirPlantFilters;
  limit: number;
  offset: number;
  /** Sans les plantes masquées (lot N3d, C10). */
  masquer?: boolean;
}) {
  const { terroirId, filters, limit, offset } = options;
  const db = await getDb();
  if (!db) return emptyPage<never>(limit, offset);

  const all = await db
    .select({
      id: plants.id,
      name: plants.name,
      latinName: plants.latinName,
      family: plants.family,
      origin: plants.origin,
      category: plants.category,
    })
    .from(plants)
    .where(
      and(
        inArray(
          plants.id,
          db.select({ id: plantTerroirs.plantId }).from(plantTerroirs).where(eq(plantTerroirs.terroirId, terroirId))
        ),
        options.masquer ? await horsPlantesMasquees(plants.id) : undefined
      )
    );

  const query = filters.search?.toLowerCase();
  const page = pageOf(
    all,
    plant =>
      (!filters.category || plant.category === filters.category) &&
      (!filters.family || plant.family === filters.family) &&
      (!query || contains(plant.name, query) || contains(plant.latinName, query)),
    limit,
    offset
  );

  // Nombre de liaisons plante–molécule de chaque plante de la page (molécule existante).
  const ids = page.items.map(plant => plant.id);
  const counts = ids.length
    ? await db
        .select({ plantId: plantMolecules.plantId, total: count() })
        .from(plantMolecules)
        .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
        .where(inArray(plantMolecules.plantId, ids))
        .groupBy(plantMolecules.plantId)
    : [];
  const countOf = new Map(counts.map(row => [row.plantId, Number(row.total)]));
  return { ...page, items: page.items.map(plant => ({ ...plant, moleculeCount: countOf.get(plant.id) ?? 0 })) };
}

export interface PlantMoleculeFilters {
  family?: string;
  /** Classe chimique : le filtre « gamme » de la page lit cette colonne. */
  gamme?: string;
  search?: string;
}

export async function getParcoursMoleculesPage(options: {
  plantId: number;
  filters: PlantMoleculeFilters;
  limit: number;
  offset: number;
}) {
  const { plantId, filters, limit, offset } = options;
  const db = await getDb();
  if (!db) return emptyPage<never>(limit, offset);

  const all = await db
    .select({
      id: molecules.id,
      name: molecules.name,
      casNumber: molecules.casNumber,
      family: molecules.family,
      chemicalClass: molecules.chemicalClass,
      olfactiveProfile: molecules.olfactiveProfile,
    })
    .from(molecules)
    .where(
      inArray(
        molecules.id,
        db.select({ id: plantMolecules.moleculeId }).from(plantMolecules).where(eq(plantMolecules.plantId, plantId))
      )
    );

  const query = filters.search?.toLowerCase();
  return pageOf(
    all,
    molecule =>
      (!filters.family || molecule.family === filters.family) &&
      (!filters.gamme || molecule.chemicalClass === filters.gamme) &&
      (!query || contains(molecule.name, query) || contains(molecule.olfactiveProfile, query)),
    limit,
    offset
  );
}

/** Les quatre nombres de la page, comptés par la base. */
export async function getParcoursTotals(masquer = false) {
  const db = await getDb();
  if (!db) return { terroirs: 0, plants: 0, molecules: 0, links: 0 };
  // Lot N3d, C10 : une lecture publique ne compte pas les plantes masquées.
  const hors = masquer ? await horsPlantesMasquees(plants.id) : undefined;
  const [terroirTotal, plantTotal, moleculeTotal, plantTerroirTotal, plantMoleculeTotal] = await Promise.all([
    db.select({ total: count() }).from(terroirs),
    db.select({ total: count() }).from(plants).where(hors),
    db.select({ total: count() }).from(molecules),
    db.select({ total: count() }).from(plantTerroirs).innerJoin(plants, eq(plantTerroirs.plantId, plants.id)).where(hors),
    db
      .select({ total: count() })
      .from(plantMolecules)
      .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
      .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
      .where(hors),
  ]);
  const n = (rows: { total: number }[]) => Number(rows[0]?.total ?? 0);
  return {
    terroirs: n(terroirTotal),
    plants: n(plantTotal),
    molecules: n(moleculeTotal),
    links: n(plantTerroirTotal) + n(plantMoleculeTotal),
  };
}

/** Valeurs des listes déroulantes de la page : une requête `DISTINCT` par liste, aucune table chargée. */
export async function getParcoursFilterOptions() {
  const db = await getDb();
  const sorted = (rows: { value: string | null }[]) =>
    Array.from(new Set(rows.map(row => row.value).filter(Boolean) as string[])).sort();
  if (!db) {
    return { climates: [], countries: [], plantCategories: [], olfactiveFamilies: [], moleculeFamilies: [], gammes: [] };
  }
  const [climates, countries, plantCategories, olfactiveFamilies, moleculeFamilies, gammes] = await Promise.all([
    db.selectDistinct({ value: terroirs.climateType }).from(terroirs).where(isNotNull(terroirs.climateType)),
    db.selectDistinct({ value: terroirs.country }).from(terroirs),
    db.selectDistinct({ value: plants.category }).from(plants).where(isNotNull(plants.category)),
    db.selectDistinct({ value: plants.family }).from(plants).where(isNotNull(plants.family)),
    db.selectDistinct({ value: molecules.family }).from(molecules).where(isNotNull(molecules.family)),
    db.selectDistinct({ value: molecules.chemicalClass }).from(molecules).where(isNotNull(molecules.chemicalClass)),
  ]);
  return {
    climates: sorted(climates),
    countries: sorted(countries),
    plantCategories: sorted(plantCategories),
    olfactiveFamilies: sorted(olfactiveFamilies),
    moleculeFamilies: sorted(moleculeFamilies),
    gammes: sorted(gammes),
  };
}
