/**
 * Extracted from server/db/misc.ts
 * Module: Sustainable Alternatives
 */
import { getDb } from "./core";
import { eq, and, or, desc, asc, sql, like, inArray, isNull, isNotNull, count, SQL, between, ne, gt, lt, gte, lte, notInArray, exists } from "drizzle-orm";
import * as schema from "../../drizzle/schema";
import { type SustainableAlternative } from "../../drizzle/schema";
import { ordreNaturel } from "./ordreNaturel";

const { plants, sustainableAlternatives } = schema;



// ====================================================================
// SUSTAINABLE ALTERNATIVES HELPERS
// ====================================================================
// ============================================================================
// SUSTAINABLE ALTERNATIVES HELPERS
// ============================================================================

export async function getAllSustainableAlternatives() {
  const db = await getDb();
  if (!db) return [];
  return await db.select().from(sustainableAlternatives).orderBy(sustainableAlternatives.threatenedPlantName);
}

export async function getSustainableAlternativeById(id: number) {
  const db = await getDb();
  if (!db) return null;
  const [result] = await db.select().from(sustainableAlternatives).where(eq(sustainableAlternatives.id, id));
  return result || null;
}

export async function getAlternativesByThreatenedPlant(threatenedPlantId: number) {
  const db = await getDb();
  if (!db) return [];
  return await db
    .select()
    .from(sustainableAlternatives)
    .where(eq(sustainableAlternatives.threatenedPlantId, threatenedPlantId))
    .orderBy(sustainableAlternatives.olfactiveSimilarity);
}

export async function getAlternativesByType(alternativeType: string) {
  const db = await getDb();
  if (!db) return [];
  return await db
    .select()
    .from(sustainableAlternatives)
    .where(eq(sustainableAlternatives.alternativeType, alternativeType as SustainableAlternative['alternativeType']))
    .orderBy(sustainableAlternatives.threatenedPlantName);
}

export async function searchSustainableAlternatives(filters: {
  threatenedPlantId?: number;
  alternativeType?: string;
  availability?: string;
  olfactiveSimilarity?: string;
  searchQuery?: string;
}) {
  const db = await getDb();
  if (!db) return [];
  
  const conditions = [];
  
  if (filters.threatenedPlantId) {
    conditions.push(eq(sustainableAlternatives.threatenedPlantId, filters.threatenedPlantId));
  }
  if (filters.alternativeType) {
    conditions.push(eq(sustainableAlternatives.alternativeType, filters.alternativeType as SustainableAlternative['alternativeType']));
  }
  if (filters.availability) {
    conditions.push(sql`${sustainableAlternatives.availability} = ${filters.availability}`);
  }
  if (filters.olfactiveSimilarity) {
    conditions.push(sql`${sustainableAlternatives.olfactiveSimilarity} = ${filters.olfactiveSimilarity}`);
  }
  if (filters.searchQuery) {
    conditions.push(
      or(
        like(sustainableAlternatives.threatenedPlantName, `%${filters.searchQuery}%`),
        like(sustainableAlternatives.alternativeName, `%${filters.searchQuery}%`),
        like(sustainableAlternatives.notes, `%${filters.searchQuery}%`)
      )
    );
  }
  
  let query = db.select().from(sustainableAlternatives);
  if (conditions.length > 0) {
    // @ts-expect-error -- Drizzle query builder chain; runtime usage is correct

    query = query.where(and(...conditions));
  }
  
  return await query.orderBy(sustainableAlternatives.threatenedPlantName);
}

export async function getThreatenedPlantsWithAlternatives() {
  const db = await getDb();
  if (!db) return [];
  
  // Récupérer toutes les plantes menacées (CR, EN, VU, NT)
  // Lot P : les colonnes que la page Alternatives durables lit, et non plus
  // la plante entière (4,7 Mo sur la base à l'échelle).
  const threatenedPlants = await db
    .select({
      id: plants.id,
      name: plants.name,
      latinName: plants.latinName,
      conservationStatus: plants.conservationStatus,
      citesAppendix: plants.citesAppendix,
      conservationNotes: plants.conservationNotes,
      sustainableAlternatives: plants.sustainableAlternatives,
      notes: plants.notes,
    })
    .from(plants)
    .where(
      or(
        eq(plants.conservationStatus, 'CR'),
        eq(plants.conservationStatus, 'EN'),
        eq(plants.conservationStatus, 'VU'),
        eq(plants.conservationStatus, 'NT'),
        eq(plants.citesAppendix, 'I'),
        eq(plants.citesAppendix, 'II')
      )
    )
    .orderBy(ordreNaturel(plants.name), asc(plants.id));
  if (threatenedPlants.length === 0) return [];

  // Une seule requête pour toutes les alternatives (il y en avait une par plante menacée).
  const allAlternatives = await db
    .select()
    .from(sustainableAlternatives)
    .where(isNotNull(sustainableAlternatives.threatenedPlantId))
    .orderBy(asc(sustainableAlternatives.id));
  const byPlant = new Map<number, SustainableAlternative[]>();
  for (const alternative of allAlternatives) {
    const plantId = alternative.threatenedPlantId;
    if (plantId === null) continue;
    const list = byPlant.get(plantId) ?? [];
    list.push(alternative);
    byPlant.set(plantId, list);
  }

  return threatenedPlants.map(plant => {
    const alternatives = byPlant.get(plant.id) ?? [];
    return { ...plant, alternatives, alternativeCount: alternatives.length };
  });
}

export async function getAlternativesGroupedBySpecies() {
  const db = await getDb();
  if (!db) return [];
  
  // Récupérer toutes les alternatives
  const allAlternatives = await db
    .select()
    .from(sustainableAlternatives)
    .orderBy(sustainableAlternatives.threatenedPlantName);
  
  // Grouper par espèce menacée
  const grouped: Record<string, {
    threatenedPlantId: number;
    threatenedPlantName: string;
    alternatives: typeof allAlternatives;
  }> = {};
  
  for (const alt of allAlternatives) {
    const key = `${alt.threatenedPlantId}`;
    if (!grouped[key]) {
      grouped[key] = {
        threatenedPlantId: alt.threatenedPlantId,
        threatenedPlantName: alt.threatenedPlantName,
        alternatives: [],
      };
    }
    grouped[key].alternatives.push(alt);
  }
  
  return Object.values(grouped);
}

export async function createSustainableAlternative(data: {
  threatenedPlantId: number;
  threatenedPlantName: string;
  alternativePlantId?: number;
  alternativeName: string;
  alternativeType: string;
  olfactiveSimilarity?: string;
  olfactiveNotes?: string;
  availability?: string;
  sustainabilityScore?: number;
  certifications?: string[];
  priceComparison?: string;
  suppliers?: string[];
  usageRecommendations?: string;
  keyMolecules?: { name: string; percentage?: number; note?: string }[];
  references?: { title: string; author?: string; year?: number; url?: string; type: 'academic' | 'supplier' | 'industry' | 'other' }[];
  notes?: string;
}) {
  const db = await getDb();
  if (!db) return null;
  
  const [result] = await db.insert(sustainableAlternatives).values({
    ...data,
    alternativeType: data.alternativeType as SustainableAlternative['alternativeType'],
    olfactiveSimilarity: data.olfactiveSimilarity as SustainableAlternative['olfactiveSimilarity'] | undefined,
    availability: data.availability as SustainableAlternative['availability'] | undefined,
    priceComparison: data.priceComparison as SustainableAlternative['priceComparison'] | undefined,
  });
  return getSustainableAlternativeById(result.insertId);
}

export async function updateSustainableAlternative(id: number, data: {
  threatenedPlantId?: number;
  threatenedPlantName?: string;
  alternativePlantId?: number;
  alternativeName?: string;
  alternativeType?: string;
  olfactiveSimilarity?: string;
  olfactiveNotes?: string;
  availability?: string;
  sustainabilityScore?: number;
  certifications?: string[];
  priceComparison?: string;
  suppliers?: string[];
  usageRecommendations?: string;
  keyMolecules?: { name: string; percentage?: number; note?: string }[];
  references?: { title: string; author?: string; year?: number; url?: string; type: 'academic' | 'supplier' | 'industry' | 'other' }[];
  notes?: string;
  verified?: boolean;
  verifiedBy?: string;
}) {
  const db = await getDb();
  if (!db) return null;
  
  await db
    .update(sustainableAlternatives)
    .set({
      ...data,
      alternativeType: data.alternativeType as SustainableAlternative['alternativeType'] | undefined,
      olfactiveSimilarity: data.olfactiveSimilarity as SustainableAlternative['olfactiveSimilarity'] | undefined,
      availability: data.availability as SustainableAlternative['availability'] | undefined,
      priceComparison: data.priceComparison as SustainableAlternative['priceComparison'] | undefined,
    })
    .where(eq(sustainableAlternatives.id, id));
  
  return getSustainableAlternativeById(id);
}

export async function deleteSustainableAlternative(id: number) {
  const db = await getDb();
  if (!db) return false;
  
  await db.delete(sustainableAlternatives).where(eq(sustainableAlternatives.id, id));
  return true;
}

export async function getAlternativesStats() {
  const db = await getDb();
  if (!db) return null;
  
  const [totalCount] = await db.select({ count: count() }).from(sustainableAlternatives);
  
  // Compter par type
  const byType = await db
    .select({
      type: sustainableAlternatives.alternativeType,
      count: count(),
    })
    .from(sustainableAlternatives)
    .groupBy(sustainableAlternatives.alternativeType);
  
  // Compter par disponibilité
  const byAvailability = await db
    .select({
      availability: sustainableAlternatives.availability,
      count: count(),
    })
    .from(sustainableAlternatives)
    .groupBy(sustainableAlternatives.availability);
  
  // Compter par similarité olfactive
  const bySimilarity = await db
    .select({
      similarity: sustainableAlternatives.olfactiveSimilarity,
      count: count(),
    })
    .from(sustainableAlternatives)
    .groupBy(sustainableAlternatives.olfactiveSimilarity);
  
  // Nombre d'espèces menacées avec alternatives
  const speciesWithAlternatives = await db
    .selectDistinct({ id: sustainableAlternatives.threatenedPlantId })
    .from(sustainableAlternatives);
  
  return {
    totalAlternatives: totalCount.count,
    speciesWithAlternatives: speciesWithAlternatives.length,
    byType,
    byAvailability,
    bySimilarity,
  };
}



