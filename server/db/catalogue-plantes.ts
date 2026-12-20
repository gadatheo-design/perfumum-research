/**
 * Catalogue des plantes, servi page par page (lot P).
 *
 * Les pages Plantes et Conservation ne téléchargent plus la table (80
 * colonnes par plante) : elles demandent une page de cartes, filtrée et
 * triée ici avec les conditions qu'elles appliquaient dans le navigateur
 * (shared/cataloguePlantes.ts).
 *
 * Même principe que le catalogue des molécules : le serveur garde en mémoire,
 * une minute au plus, les colonnes que lisent les filtres, y choisit les
 * identifiants de la page demandée, puis lit dans la base les colonnes
 * affichées de ces seules lignes. Une modification de plante vide ce relevé
 * (invalidatePlantCache).
 */
import { asc, count, inArray } from "drizzle-orm";
import { plantMolecules, plants } from "../../drizzle/schema";
import {
  NATURE_NON_PRECISEE,
  compareThreatened,
  isThreatened,
  matchesPlant,
  matchesThreatenedPlant,
  type PlantCatalogueFilters,
  type PlantCatalogueRow,
  type ThreatenedPlantFilters,
} from "../../shared/cataloguePlantes";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { CACHE_TTL, withCache } from "../cache";
import { getDb } from "../db";

export const PLANT_CATALOGUE_LIMIT_DEFAULT = 48;
export const PLANT_CATALOGUE_LIMIT_MAX = 200;

/** Clé du relevé en mémoire ; `invalidatePlantCache` efface tout ce qui commence par « catalogue:plants ». */
export const PLANT_CATALOGUE_CACHE_KEY = "catalogue:plants";

/**
 * Les colonnes que lisent les filtres, pour toutes les plantes, rangées par
 * nom dans l'ordre alphabétique naturel (shared/ordreNaturel.ts), puis par
 * identifiant.
 */
async function filterRows(): Promise<PlantCatalogueRow[]> {
  return withCache(
    PLANT_CATALOGUE_CACHE_KEY,
    async () => {
      const db = await getDb();
      if (!db) return [];
      const rows = await db
        .select({
          id: plants.id,
          name: plants.name,
          latinName: plants.latinName,
          family: plants.family,
          origin: plants.origin,
          category: plants.category,
          climaticAxis: plants.climaticAxis,
          conservationStatus: plants.conservationStatus,
          citesAppendix: plants.citesAppendix,
          nature: plants.nature,
        })
        .from(plants)
        .orderBy(asc(plants.id));
      return rows.sort((a, b) => comparerNaturel(a.name, b.name) || a.id - b.id);
    },
    CACHE_TTL.SHORT
  );
}

/**
 * Le relevé sans les plantes masquées (lot N3d, C10). Le filtre vient après le relevé gardé en
 * mémoire : une fiche masquée ou démasquée l'est à l'appel suivant, sans attendre une minute.
 */
function sansMasquees(rows: PlantCatalogueRow[], masquees?: Set<number>): PlantCatalogueRow[] {
  return masquees?.size ? rows.filter(row => !masquees.has(row.id)) : rows;
}

export interface CataloguePage<T> {
  items: T[];
  /** Lignes qui passent les filtres, toutes pages confondues. */
  total: number;
  /** Lignes du catalogue, sans filtre. */
  totalAll: number;
  limit: number;
  offset: number;
  /** Décalage de la page suivante, ou null s'il n'y en a pas. */
  nextOffset: number | null;
}

function pageOf<T>(items: T[], total: number, totalAll: number, limit: number, offset: number, taken: number): CataloguePage<T> {
  const next = offset + taken;
  return { items, total, totalAll, limit, offset, nextOffset: next < total ? next : null };
}

/** Les lignes demandées, dans l'ordre des identifiants donnés. */
async function inOrder<T extends { id: number }>(ids: number[], load: (ids: number[]) => Promise<T[]>): Promise<T[]> {
  if (!ids.length) return [];
  const byId = new Map((await load(ids)).map(row => [row.id, row]));
  return ids.flatMap(id => byId.get(id) ?? []);
}

/** Page Plantes : cartes de la grille et de la liste. */
export async function getPlantCataloguePage(options: {
  filters: PlantCatalogueFilters;
  limit: number;
  offset: number;
  /** Plantes masquées à retirer (lot N3d, C10), après le relevé en mémoire. */
  masquees?: Set<number>;
}) {
  const { filters, limit, offset } = options;
  const all = sansMasquees(await filterRows(), options.masquees);
  const kept = all.filter(row => matchesPlant(row, filters));
  const slice = kept.slice(offset, offset + limit);
  const db = await getDb();
  const items = db
    ? await inOrder(
        slice.map(row => row.id),
        ids =>
          db
            .select({
              id: plants.id,
              name: plants.name,
              latinName: plants.latinName,
              family: plants.family,
              category: plants.category,
              origin: plants.origin,
              olfactiveSignature: plants.olfactiveSignature,
              chemotypes: plants.chemotypes,
              climaticAxis: plants.climaticAxis,
              botanicalStates: plants.botanicalStates,
              imageUrl: plants.imageUrl,
              nature: plants.nature,
            })
            .from(plants)
            .where(inArray(plants.id, ids))
      )
    : [];
  return pageOf(items, kept.length, all.length, limit, offset, slice.length);
}

/**
 * Page Conservation : espèces menacées, du statut le plus grave au moins
 * grave. Les clés sont celles que lit la carte de la page
 * (`conservation_status`, `latin_name`, `molecule_count`…).
 */
export async function getThreatenedPlantsPage(options: {
  filters: ThreatenedPlantFilters;
  limit: number;
  offset: number;
  masquees?: Set<number>;
}) {
  const { filters, limit, offset } = options;
  const threatened = sansMasquees(await filterRows(), options.masquees).filter(isThreatened);
  const kept = threatened.filter(row => matchesThreatenedPlant(row, filters)).sort(compareThreatened);
  const slice = kept.slice(offset, offset + limit);
  const ids = slice.map(row => row.id);
  const db = await getDb();
  let items: {
    id: number;
    name: string;
    latin_name: string | null;
    category: string | null;
    conservation_status: string | null;
    cites_appendix: string | null;
    olfactive_signature: string | null;
    molecule_count: number;
  }[] = [];
  if (db && ids.length) {
    const [rows, links] = await Promise.all([
      db
        .select({
          id: plants.id,
          name: plants.name,
          latin_name: plants.latinName,
          category: plants.category,
          conservation_status: plants.conservationStatus,
          cites_appendix: plants.citesAppendix,
          olfactive_signature: plants.olfactiveSignature,
        })
        .from(plants)
        .where(inArray(plants.id, ids)),
      db
        .select({ plantId: plantMolecules.plantId, molecules: count() })
        .from(plantMolecules)
        .where(inArray(plantMolecules.plantId, ids))
        .groupBy(plantMolecules.plantId),
    ]);
    const moleculeCount = new Map(links.map(link => [link.plantId, Number(link.molecules)]));
    const byId = new Map(rows.map(row => [row.id, row]));
    items = ids.flatMap(id => {
      const row = byId.get(id);
      return row ? [{ ...row, molecule_count: moleculeCount.get(id) ?? 0 }] : [];
    });
  }
  return pageOf(items, kept.length, threatened.length, limit, offset, slice.length);
}

export interface PlantCatalogueFacets {
  total: number;
  /** Plantes par catégorie (« autre » si absente), dans l'ordre de première apparition de la liste par nom. */
  categories: { category: string; count: number }[];
  /** Espèces menacées par statut UICN. */
  conservation: Record<string, number>;
  /** Espèces menacées : statut UICN autre que NE et LC. */
  threatened: number;
  /** Lot N4b (2.2) : plantes par nature, NATURE_NON_PRECISEE pour une plante sans nature. */
  natures: Record<string, number>;
}

/** Les décomptes que les deux pages tiraient de la table entière. */
export async function getPlantCatalogueFacets(masquees?: Set<number>): Promise<PlantCatalogueFacets> {
  const all = sansMasquees(await filterRows(), masquees);
  const categories = new Map<string, number>();
  const conservation: Record<string, number> = {};
  let threatened = 0;
  const natures: Record<string, number> = {};
  for (const row of all) {
    const nature = row.nature ?? NATURE_NON_PRECISEE;
    natures[nature] = (natures[nature] ?? 0) + 1;
    const category = row.category || "autre";
    categories.set(category, (categories.get(category) ?? 0) + 1);
    if (isThreatened(row)) {
      threatened += 1;
      const status = row.conservationStatus || "DD";
      conservation[status] = (conservation[status] ?? 0) + 1;
    }
  }
  return {
    total: all.length,
    categories: [...categories].map(([category, n]) => ({ category, count: n })),
    conservation,
    threatened,
    natures,
  };
}
