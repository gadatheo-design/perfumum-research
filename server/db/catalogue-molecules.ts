/**
 * Catalogue des molécules, servi page par page (lot P).
 *
 * La page Molécules ne télécharge plus la table : elle demande une page de
 * cartes, filtrée et triée ici. Les filtres sont ceux de l'ancienne page,
 * dans le même code (shared/catalogueMolecules.ts) ; plusieurs ne s'écrivent
 * pas en SQL (gamme déduite de mots-clés, concentration lue dans un texte,
 * notes olfactives découpées).
 *
 * Le serveur garde donc en mémoire, une minute au plus, les seules colonnes
 * que lisent les filtres — une ligne courte par molécule —, y choisit les
 * identifiants de la page demandée, puis lit dans la base les colonnes
 * affichées de ces seules lignes. Une modification de molécule vide ce
 * relevé (invalidateMoleculeCache).
 */
import { asc, eq, inArray, sql } from "drizzle-orm";
import { moleculeChemicalFamilies, molecules } from "../../drizzle/schema";
import {
  matchesMolecule,
  olfactiveTags,
  type MoleculeCatalogueFilters,
  type MoleculeCatalogueRow,
} from "../../shared/catalogueMolecules";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { CACHE_TTL, withCache } from "../cache";
import { getDb } from "../db";
import { parseMoleculeJsonFields } from "./molecules";

export const CATALOGUE_LIMIT_DEFAULT = 48;
export const CATALOGUE_LIMIT_MAX = 200;

/** Clé du relevé en mémoire ; `invalidateMoleculeCache` efface tout ce qui commence par « catalogue:molecules ». */
export const MOLECULE_CATALOGUE_CACHE_KEY = "catalogue:molecules";

/** Colonnes d'une carte de la page Molécules (grille et liste). */
const CARD_COLUMNS = {
  id: molecules.id,
  name: molecules.name,
  family: molecules.family,
  chemicalClass: molecules.chemicalClass,
  chemicalFormula: molecules.chemicalFormula,
  olfactiveProfile: molecules.olfactiveProfile,
  emotionalResonance: molecules.emotionalResonance,
  functionalEffect: molecules.functionalEffect,
  sourceOrigin: molecules.sourceOrigin,
  concentration: molecules.concentration,
  pubchemCid: molecules.pubchemCid,
  chebiId: molecules.chebiId,
  ifraStatus: molecules.ifraStatus,
  validationStatus: molecules.validationStatus,
  radarIntensity: molecules.radarIntensity,
  radarFreshness: molecules.radarFreshness,
  radarWarmth: molecules.radarWarmth,
  radarSweetness: molecules.radarSweetness,
  radarSpiciness: molecules.radarSpiciness,
  radarEarthiness: molecules.radarEarthiness,
  molecularWeight: molecules.molecularWeight,
  volatility: molecules.volatility,
  intensity: molecules.intensity,
  boilingPoint: molecules.boilingPoint,
};

/** Colonnes de l'export CSV de la page. */
const EXPORT_COLUMNS = {
  id: molecules.id,
  name: molecules.name,
  casNumber: molecules.casNumber,
  family: molecules.family,
  chemicalClass: molecules.chemicalClass,
  olfactiveProfile: molecules.olfactiveProfile,
  emotionalResonance: molecules.emotionalResonance,
  concentration: molecules.concentration,
  boilingPoint: molecules.boilingPoint,
  molecularWeight: molecules.molecularWeight,
  ifraStatus: molecules.ifraStatus,
  pubchemCid: molecules.pubchemCid,
  chebiId: molecules.chebiId,
  smiles: molecules.smiles,
};

export type MoleculeCatalogueView = "carte" | "export";

function percepts(value: unknown): string[] | null {
  let parsed = value;
  if (typeof parsed === "string") {
    try {
      parsed = JSON.parse(parsed);
    } catch {
      return null;
    }
  }
  return Array.isArray(parsed) ? parsed.map(String) : null;
}

/** Les colonnes que lisent les filtres, pour toutes les molécules, triées par nom puis identifiant. */
async function filterRows(): Promise<MoleculeCatalogueRow[]> {
  return withCache(
    MOLECULE_CATALOGUE_CACHE_KEY,
    async () => {
      const db = await getDb();
      if (!db) return [];
      const rows = await db
        .select({
          id: molecules.id,
          name: molecules.name,
          family: molecules.family,
          chemicalClass: molecules.chemicalClass,
          olfactiveProfile: molecules.olfactiveProfile,
          emotionalResonance: molecules.emotionalResonance,
          concentration: molecules.concentration,
          // Colonne de la base absente du schéma Drizzle (enrichissement Flavornet).
          flavornetPercepts: sql<unknown>`flavornet_percepts`,
          ifraStatus: molecules.ifraStatus,
          validationStatus: molecules.validationStatus,
          radarIntensity: molecules.radarIntensity,
          radarFreshness: molecules.radarFreshness,
          radarWarmth: molecules.radarWarmth,
          radarSweetness: molecules.radarSweetness,
          radarSpiciness: molecules.radarSpiciness,
          radarEarthiness: molecules.radarEarthiness,
          boilingPoint: molecules.boilingPoint,
          molecularWeight: molecules.molecularWeight,
        })
        .from(molecules)
        .orderBy(asc(molecules.id));
      // Ordre alphabétique naturel (shared/ordreNaturel.ts) : ni casse ni
      // accents, nombres lus comme des nombres, « α-pinène » à « alpha ».
      return rows
        .map(row => {
          const parsed = parseMoleculeJsonFields(row as Record<string, unknown>) as unknown as MoleculeCatalogueRow;
          parsed.flavornetPercepts = percepts(row.flavornetPercepts);
          return parsed;
        })
        .sort((a, b) => comparerNaturel(a.name, b.name) || a.id - b.id);
    },
    CACHE_TTL.SHORT
  );
}

async function moleculeIdsOfChemicalFamily(familyId: number): Promise<Set<number>> {
  const db = await getDb();
  if (!db) return new Set();
  const rows = await db
    .select({ moleculeId: moleculeChemicalFamilies.moleculeId })
    .from(moleculeChemicalFamilies)
    .where(eq(moleculeChemicalFamilies.chemicalFamilyId, familyId));
  return new Set(rows.map(row => row.moleculeId));
}

export interface MoleculeCataloguePage {
  items: Record<string, unknown>[];
  /** Molécules qui passent les filtres, toutes pages confondues. */
  total: number;
  /** Molécules du catalogue, sans filtre. */
  totalAll: number;
  limit: number;
  offset: number;
  /** Décalage de la page suivante, ou null s'il n'y en a pas. */
  nextOffset: number | null;
}

export async function getMoleculeCataloguePage(options: {
  filters: MoleculeCatalogueFilters;
  view: MoleculeCatalogueView;
  limit: number;
  offset: number;
}): Promise<MoleculeCataloguePage> {
  const { filters, view, limit, offset } = options;
  const all = await filterRows();
  const familyIds =
    filters.chemicalFamilyId !== undefined ? await moleculeIdsOfChemicalFamily(filters.chemicalFamilyId) : undefined;
  const kept = all.filter(row => matchesMolecule(row, filters, familyIds));
  const slice = kept.slice(offset, offset + limit);

  const db = await getDb();
  let items: Record<string, unknown>[] = [];
  if (db && slice.length) {
    const rows = await db
      .select(view === "export" ? EXPORT_COLUMNS : CARD_COLUMNS)
      .from(molecules)
      .where(
        inArray(
          molecules.id,
          slice.map(row => row.id)
        )
      );
    const byId = new Map(rows.map(row => [row.id, parseMoleculeJsonFields(row as Record<string, unknown>)]));
    items = slice.flatMap(row => {
      const item = byId.get(row.id);
      if (!item) return [];
      return [view === "export" ? { ...item, flavornetPercepts: row.flavornetPercepts } : item];
    });
  }
  const next = offset + slice.length;
  return { items, total: kept.length, totalAll: all.length, limit, offset, nextOffset: next < kept.length ? next : null };
}

export interface MoleculeCatalogueFacets {
  total: number;
  /** Valeurs distinctes, pour les listes déroulantes de la page. */
  families: string[];
  chemicalClasses: string[];
  olfactiveProfiles: string[];
}

/** Ce que les filtres de la page proposent : familles, classes chimiques, notes olfactives. */
export async function getMoleculeCatalogueFacets(): Promise<MoleculeCatalogueFacets> {
  const all = await filterRows();
  const families = new Set<string>();
  const chemicalClasses = new Set<string>();
  const profiles = new Set<string>();
  for (const row of all) {
    if (row.family) families.add(row.family);
    if (row.chemicalClass) chemicalClasses.add(row.chemicalClass);
    for (const tag of olfactiveTags(row.olfactiveProfile)) profiles.add(tag);
  }
  return {
    total: all.length,
    families: [...families].sort(),
    chemicalClasses: [...chemicalClasses].sort(),
    olfactiveProfiles: [...profiles].sort(),
  };
}
