/**
 * Module: analytics
 * Généré automatiquement depuis server/db.ts
 * Sections: ADMIN FUNCTIONS, GLOBAL SEARCH, DASHBOARD STATISTICS (+3 autres)
 */

import { eq, and, or, isNull, isNotNull, not, desc, asc, sql, like, gte, lte, inArray, notInArray, count, type SQL } from "drizzle-orm";
import { classeur, plier, REQUETE_MAX, type Classement } from "../../shared/comparerLesMots";
import type { MotDeLaRecherche } from "../../shared/lexique";
import type { RaisonDuResultat } from "../../shared/raisonDuResultat";
import { motsDeLaRecherche } from "../lexique/motsDeLaRecherche";
import { TYPES_FOUILLES, type NomDeType } from "./champsDeRecherche";
import { lireLesColonnes, raisonDeLaLigne, type LigneFouillee } from "./colonnesFouillees";
import { classerLesLignes, lireEnEntier, meilleuresLignes } from "./meilleuresLignes";
import { chercherDesConcepts } from "../concepts/lecture";
import { horsPlantesMasquees, plantesMasquees, sansPlantesMasquees } from "./plantesMasquees";
import type { MySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { drizzle } from "drizzle-orm/mysql2";
import { 
  InsertUser, 
  users, 
  userFavorites,
  milestones,
  prototypes,
  families,
  tabacs,
  molecules,
  accords,
  recettes,
  civilisations,
  petrichor,
  volcanique,
  installations,
  laboratoire,
  glossary,
  absorbeProfiles,
  prototypeChemicalFamilies,
  chemicalFamilies,
  moleculeChemicalFamilies,
  accordCivilisations,
  researchTimeline,
  experimentalAccords,
  moleculesRecettes,
  recettesFormulesReference,
  Prototype,
  Family,
  Tabac,
  Molecule,
  Accord,
  Recette,
  InsertRecette,
  Civilisation,
  Petrichor,
  Volcanique,
  Installation,
  Laboratoire,
  GlossaryTerm,
  ResearchMilestone,
  ExperimentalAccord,
  synergies,
  Synergie,
  terpeneSynergies,
  userNotes,
  TerpeneSynergy,
  sharedCollections,
  moleculeNotes,
  citations,
  analyticsEvents,
  suppliers,
  supplierMaterials,
  Supplier,
  InsertSupplier,
  SupplierMaterial,
  InsertSupplierMaterial,
  rechercheRadicale,
  modificationHistory,
  moleculeSynergies,
  MoleculeSynergie,
  savedFormulas,
  SavedFormula,
  InsertSavedFormula,
  climateStudies,
  ClimateStudy,
  InsertClimateStudy,
  molecularProtocols,
  MolecularProtocol,
  InsertMolecularProtocol,
  fieldArchives,
  FieldArchive,
  InsertFieldArchive,
  extractionTests,
  ExtractionTest,
  InsertExtractionTest,
  situatedSmells,
  SituatedSmell,
  InsertSituatedSmell,
  leafEconomies,
  LeafEconomy,
  InsertLeafEconomy,
  leafEconomyMolecules,
  geographicOrigins,
  GeographicOrigin,
  InsertGeographicOrigin,
  moleculeOrigins,
  MoleculeOrigin,
  InsertMoleculeOrigin,
  ifraRestrictions,
  IfraRestriction,
  InsertIfraRestriction,
  plants,
  Plant,
  InsertPlant,
  geographicZones,
  plantGeographicZones,
  terpProfiles,
  TerpProfile,
  InsertTerpProfile,
  finalRecipes,
  FinalRecipe,
  InsertFinalRecipe,
  terpProfilePlants,
  terpProfileMolecules,
  plantMolecules,
  finalRecipeTerpProfiles,
  // Point 3 étendu
  plantVarieties,
  PlantVariety,
  InsertPlantVariety,
  terroirs,
  Terroir,
  InsertTerroir,
  extractionMethods,
  ExtractionMethod,
  InsertExtractionMethod,
  plantAnalyses,
  PlantAnalysis,
  InsertPlantAnalysis,
  plantSamples,
  PlantSample,
  InsertPlantSample,
  extendedSuppliers,
  ExtendedSupplier,
  InsertExtendedSupplier,
  plantTerroirs,
  PlantTerroir,
  InsertPlantTerroir,
  plantExtractions,
  PlantExtraction,
  InsertPlantExtraction,
  extendedSupplierMaterials,
  ExtendedSupplierMaterial,
  InsertExtendedSupplierMaterial,
  // Nouvelles tables pour les relations molécule-plante-terroir
  rawMaterials,
  RawMaterial,
  InsertRawMaterial,
  rawMaterialMolecules,
  RawMaterialMolecule,
  InsertRawMaterialMolecule,
  moleculePlantSources,
  MoleculePlantSource,
  InsertMoleculePlantSource,
  terroirSpecialties,
  TerroirSpecialty,
  InsertTerroirSpecialty,
  // Chémotypes
  chemotypes,
  Chemotype,
  // Conservation & Archives (Jour 1-2)
  olfactiveArchives,
  OlfactiveArchive,
  InsertOlfactiveArchive,
  civilizationalMarkers,
  CivilizationalMarker,
  InsertCivilizationalMarker,
  varietyGenealogy,
  VarietyGenealogy,
  InsertVarietyGenealogy,
  InsertChemotype,
  // Catégories IFRA
  ifraCategories,
  IfraCategory,
  InsertIfraCategory,
  // Sample Images (Galerie)
  sampleImages,
  SampleImage,
  InsertSampleImage,
  // Sustainable Alternatives
  sustainableAlternatives,
  SustainableAlternative,
  InsertSustainableAlternative,
  // Bibliography & Research Axes
  bibliographyEntries,
  BibliographyEntry,
  InsertBibliographyEntry,
  researchAxes,
  ResearchAxis,
  InsertResearchAxis,
  researchEntries,
  ResearchEntry,
  InsertResearchEntry,
  bibliographyAxisLinks,
  BibliographyAxisLink,
  InsertBibliographyAxisLink,
  // Reference Citations
  referenceCitations,
  ReferenceCitation,
  InsertReferenceCitation,
  // V3 References (Pack Niche Innovations)
  thematicAxes,
  ThematicAxis,
  InsertThematicAxis,
  v3References,
  V3Reference,
  InsertV3Reference,
  referenceTags,
  ReferenceTag,
  InsertReferenceTag,
  v3ReferenceTagLinks,
  V3ReferenceTagLink,
  InsertV3ReferenceTagLink,
  referenceNotes,
  ReferenceNote,
  InsertReferenceNote,
  axisConnections,
  AxisConnection,
  InsertAxisConnection,
  // Reference Entity Links & Olfactory Traditions
  referenceEntityLinks,
  ReferenceEntityLink,
  InsertReferenceEntityLink,
  olfactoryTraditions,
  OlfactoryTradition,
  InsertOlfactoryTradition,
  // Curated Journeys
  curatedJourneys,
  CuratedJourney,
  InsertCuratedJourney,
  journeyItems,
  JourneyItem,
  InsertJourneyItem,
  // Axis Reference Links
  axisReferenceLinks,
  AxisReferenceLink,
  InsertAxisReferenceLink,
  // Recette <-> Molecule (table recette_molecules)
  recetteMolecules,
  RecetteMolecule,
  InsertRecetteMolecule,
  // Recette <-> Raw Materials (liaison directe)
  recetteRawMaterials,
  RecetteRawMaterial,
  InsertRecetteRawMaterial,
} from "../../drizzle/schema";
import { getDb } from './core';
import { parseMoleculeJsonFields } from './molecules';
import { ENV } from '../_core/env';
import { expandSearchQuery, getSynonyms, normalizeSearchTerm, categorizeOlfactiveTerm, getDictionaryStats } from '../../shared/olfactiveSynonyms';
import { expandWithScientificNames, getScientificDictionaryStats } from '../../shared/botanicalLatinNames';


// ====================================================================
// ADMIN FUNCTIONS
// ====================================================================
// ============================================================================
// ADMIN FUNCTIONS
// ============================================================================

export async function getAdminStats() {
  const db = await getDb();
  if (!db) return null;
  
  const { sql } = await import("drizzle-orm");
  
  const [prototypesCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(prototypes);
  const [moleculesCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(molecules);
  const [accordsCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(accords);
  const [familiesCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(families);
  const [recettesCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(recettes);
  const [matieresCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(laboratoire);
  const [plantsCount] = await db.select({ count: sql<number>`cast(count(*) as unsigned)` }).from(plants);
  
  return {
    prototypes: Number(prototypesCount?.count || 0),
    molecules: Number(moleculesCount?.count || 0),
    accords: Number(accordsCount?.count || 0),
    families: Number(familiesCount?.count || 0),
    recettes: Number(recettesCount?.count || 0),
    matieres: Number(matieresCount?.count || 0),
    plants: Number(plantsCount?.count || 0),
  };
}


export async function createMolecule(data: Record<string, unknown>) {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  
  const result = await db.insert(molecules).values({
    name: String(data.name ?? ''),
    chemicalFormula: data.chemicalFormula ? String(data.chemicalFormula) : null,
    family: data.chemicalFamily ? String(data.chemicalFamily) : null,
    functionalEffect: data.functionalEffect ? String(data.functionalEffect) : null,
    olfactiveProfile: data.olfactiveProfile ? String(data.olfactiveProfile) : null,
    emotionalResonance: data.emotionalResonance ? String(data.emotionalResonance) : null,
    sourceOrigin: data.source ? String(data.source) : null,
    concentration: data.concentration ? String(data.concentration) : null,
    notes: data.notes ? String(data.notes) : null,
  });
  
  return result;
}



// ====================================================================
// GLOBAL SEARCH
// ====================================================================
// ============================================================================
// GLOBAL SEARCH
// ============================================================================

export interface GlobalSearchResult {
  type: 'molecule' | 'recette' | 'plant' | 'accord' | 'terpProfile' | 'finalRecipe' | 'civilisation' | 'prototype' | 'glossary' | 'timeline' | 'rawMaterial' | 'terroir';
  id: number;
  name: string;
  description?: string | null;
  metadata?: Record<string, any>;
  /** Score de pertinence, d'après le rang (`SCORES`) : 98 et plus, un mot du nom ; 85 à 90, la requête ailleurs ou en début de mot ; 80 et moins, un terme ajouté */
  relevanceScore?: number;
  /** Type de correspondance qui a déclenché le résultat */
  matchType?: 'exact' | 'synonym' | 'latin' | 'cas' | 'partial';
  /** Terme qui a matché (pour l'affichage) */
  matchedTerm?: string;
  /** Lot S2 : pourquoi la ligne est là ; null quand son nom porte la saisie. */
  raison?: RaisonDuResultat | null;
}

/** Rang (shared/comparerLesMots.ts) → score affiché : dans le même ordre, pour qu'un tri par score ne défasse rien. */
const SCORES: Record<number, number> = { 1: 100, 2: 98, 3: 90, 4: 88, 5: 85, 6: 80, 7: 75, 8: 65, 9: 60 };

export async function globalSearch(query: string, limit: number = 50, masquer = false): Promise<{
  molecules: GlobalSearchResult[];
  recettes: GlobalSearchResult[];
  plants: GlobalSearchResult[];
  accords: GlobalSearchResult[];
  terpProfiles: GlobalSearchResult[];
  finalRecipes: GlobalSearchResult[];
  civilisations: GlobalSearchResult[];
  prototypes: GlobalSearchResult[];
  glossary: GlobalSearchResult[];
  rawMaterials: GlobalSearchResult[];
  terroirs: GlobalSearchResult[];
  /** Lot S2 : les mots du corpus (server/lexique/) que la requête écrit. */
  mots: MotDeLaRecherche[];
  /** Les lignes rendues, tous types ensemble. */
  total: number;
  /** Toutes les lignes qui portent un mot cherché, avant la coupe (lot L0). */
  correspondances: number;
  searchEnrichment?: {
    originalQuery: string;
    expandedTerms: string[];
    synonymsUsed: number;
    queryCategory: { category: string; confidence: number };
    /** Synonymes olfactifs utilisés pour enrichir la recherche */
    olfactiveSynonyms: string[];
    /** Noms scientifiques (latins, CAS) utilisés */
    scientificNames: string[];
    /** Nombre total d'expansions de la requête */
    totalExpansions: number;
  };
}> {
  const db = await getDb();
  if (!db || !query.trim()) {
    return {
      molecules: [],
      recettes: [],
      plants: [],
      accords: [],
      terpProfiles: [],
      finalRecipes: [],
      civilisations: [],
      prototypes: [],
      glossary: [],
      rawMaterials: [],
      terroirs: [],
      mots: [],
      total: 0,
      correspondances: 0,
    };
  }

  query = query.trim().slice(0, REQUETE_MAX);

  // Enrichissement de la requête avec synonymes olfactifs ET scientifiques (noms latins, CAS)
  const olfactiveTerms = expandSearchQuery(query);
  const scientificTerms = expandWithScientificNames(query);
  
  // Combiner tous les termes enrichis (sans doublons)
  const allExpandedTerms = new Set([...olfactiveTerms, ...scientificTerms]);
  const expandedTerms = Array.from(allExpandedTerms);
  
  // Catégoriser les termes pour la pondération
  const originalTermLower = query.toLowerCase().trim();
  const synonymTerms = olfactiveTerms.filter(t => t.toLowerCase() !== originalTermLower);
  const latinTerms = scientificTerms.filter(t => 
    t.toLowerCase() !== originalTermLower && 
    !synonymTerms.map(s => s.toLowerCase()).includes(t.toLowerCase())
  );
  
  const perCategoryLimit = Math.ceil(limit / 9);

  // Ramasser, trier, couper (lot L0) : voir meilleuresLignes.ts. Molécules, plantes et recettes se cherchent
  // dans les mêmes champs, et dans la même mémoire, que la recherche de l'en-tête (lot S2).
  const classer = classeur(query, expandedTerms);
  const colonnes = await lireLesColonnes();
  // Lot N3d, C10 : sans les plantes masquées.
  const masquees = masquer ? await plantesMasquees() : new Set<number>();
  const enMemoire = async <T extends MySqlTable & { id: MySqlColumn }>(type: NomDeType, table: T, lignes: LigneFouillee[]) => {
    const { premieres, trouvees } = classerLesLignes(lignes, classer, perCategoryLimit, TYPES_FOUILLES[type].noms);
    return { lignes: await lireEnEntier(db, table, premieres.map(({ ligne, classement }) => ({ id: ligne.id, classement, raison: raisonDeLaLigne(type, ligne, classement) }))), trouvees };
  };
  const mots = motsDeLaRecherche(query, perCategoryLimit, masquees);
  const [prototypeResults, moleculeResults, recipeResults, plantResults, accordResults, terpProfileResults, finalRecipeResults, civilisationResults, glossaryResults, rawMaterialResults, terroirResults] = [
    await meilleuresLignes(db, prototypes, [["nom", prototypes.name], ["code", prototypes.code], ["axe conceptuel", prototypes.conceptualAxis]], classer, perCategoryLimit),
    await enMemoire("molecules", molecules, colonnes.molecules),
    await enMemoire("recettes", recettes, colonnes.recettes),
    await enMemoire("plants", plants, sansPlantesMasquees(colonnes.plants, masquees)),
    await meilleuresLignes(db, accords, [["nom", accords.name], ["profil olfactif", accords.olfactiveProfile], ["notes", accords.notes]], classer, perCategoryLimit),
    await meilleuresLignes(db, terpProfiles, [["nom", terpProfiles.name], ["code", terpProfiles.profileId], ["fonction", terpProfiles.function]], classer, perCategoryLimit),
    await meilleuresLignes(db, finalRecipes, [["nom", finalRecipes.name], ["code", finalRecipes.recipeId], ["fonction", finalRecipes.function]], classer, perCategoryLimit),
    await meilleuresLignes(db, civilisations, [["nom", civilisations.name], ["région", civilisations.region], ["description", civilisations.longDescription]], classer, perCategoryLimit),
    // Lot V1 : le vocabulaire, dès qu'un concept est publié ; sinon le glossaire d'avant.
    (await chercherDesConcepts(classer, perCategoryLimit)) ?? (await meilleuresLignes(db, glossary, [["nom", glossary.term], ["définition", glossary.definition]], classer, perCategoryLimit)),
    await meilleuresLignes(db, rawMaterials, [["nom", rawMaterials.name], ["famille olfactive", rawMaterials.olfactiveFamily], ["pays d'origine", rawMaterials.originCountry]], classer, perCategoryLimit),
    await meilleuresLignes(db, terroirs, [["nom", terroirs.name], ["pays", terroirs.country], ["région", terroirs.region]], classer, perCategoryLimit),
  ] as const;

  // Le score et le type de correspondance d'une ligne, d'après son rang et le terme qui l'a donné.
  // « exact » : le mot cherché est un mot du nom.
  const motsDeLaRequete = new Set(query.split(/\s+/).map(plier));
  const calculateRelevance = ({ rang, terme }: Classement): {
    score: number;
    matchType: 'exact' | 'synonym' | 'latin' | 'cas' | 'partial';
    matchedTerm: string;
  } => {
    const score = SCORES[rang];
    if (rang <= 2) return { score, matchType: 'exact', matchedTerm: query };
    if (/^\d+-\d+-\d+$/.test(terme)) return { score, matchType: 'cas', matchedTerm: terme };
    if (rang <= 5 || motsDeLaRequete.has(plier(terme))) return { score, matchType: 'partial', matchedTerm: terme };
    return { score, matchType: latinTerms.includes(terme) ? 'latin' : 'synonym', matchedTerm: terme };
  };

  // Transform results avec scores de pertinence
  const transformedPrototypes: GlobalSearchResult[] = prototypeResults.lignes.map(({ ligne: p, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'prototype' as const,
      id: p.id,
      name: p.name,
      description: p.conceptualAxis,
      metadata: { code: p.code, emoji: p.emoji },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedMolecules: GlobalSearchResult[] = moleculeResults.lignes.map(({ ligne: m, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'molecule' as const,
      id: m.id,
      name: m.name,
      description: m.olfactiveProfile,
      metadata: { family: m.family, chemicalFormula: m.chemicalFormula, casNumber: m.casNumber },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedRecettes: GlobalSearchResult[] = recipeResults.lignes.map(({ ligne: r, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'recette' as const,
      id: r.id,
      name: r.name,
      description: r.description,
      metadata: { category: r.category, status: r.status },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedPlants: GlobalSearchResult[] = plantResults.lignes.map(({ ligne: p, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'plant' as const,
      id: p.id,
      name: p.name,
      description: p.olfactiveSignature,
      metadata: { latinName: p.latinName, family: p.family, origin: p.origin },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedAccords: GlobalSearchResult[] = accordResults.lignes.map(({ ligne: a, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'accord' as const,
      id: a.id,
      name: a.name,
      description: a.olfactiveProfile,
      metadata: { texture: a.texture, emotionalResonance: a.emotionalResonance },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedTerpProfiles: GlobalSearchResult[] = terpProfileResults.lignes.map(({ ligne: t, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'terpProfile' as const,
      id: t.id,
      name: t.name,
      description: t.function,
      metadata: { profileId: t.profileId, climaticAxis: t.climaticAxis, usage: t.usage },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedFinalRecipes: GlobalSearchResult[] = finalRecipeResults.lignes.map(({ ligne: f, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'finalRecipe' as const,
      id: f.id,
      name: f.name,
      description: f.function,
      metadata: { recipeId: f.recipeId, recipeType: f.recipeType, climaticAxis: f.climaticAxis },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedCivilisations: GlobalSearchResult[] = civilisationResults.lignes.map(({ ligne: c, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'civilisation' as const,
      id: c.id,
      name: c.name,
      description: c.longDescription,
      metadata: { region: c.region, temporality: c.temporality },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedGlossary: GlobalSearchResult[] = glossaryResults.lignes.map(({ ligne: g, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'glossary' as const,
      id: g.id,
      name: g.term,
      description: g.definition,
      metadata: { category: g.category, ...('cle' in g ? { cle: g.cle } : {}) },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });

  const transformedRawMaterials: GlobalSearchResult[] = rawMaterialResults.lignes.map(({ ligne: r, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'rawMaterial' as const,
      id: r.id,
      name: r.name,
      description: r.olfactiveFamily || r.category || undefined,
      metadata: { category: r.category, origin: r.originCountry, materialId: r.materialId },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });
  const transformedTerroirs: GlobalSearchResult[] = terroirResults.lignes.map(({ ligne: t, classement, raison }) => {
    const relevance = calculateRelevance(classement);
    return {
      type: 'terroir' as const,
      id: t.id,
      name: t.name,
      description: [t.country, t.region].filter(Boolean).join(', ') || undefined,
      metadata: { country: t.country, region: t.region },
      relevanceScore: relevance.score,
      matchType: relevance.matchType,
      matchedTerm: relevance.matchedTerm,
      raison,
    };
  });
  const total = 
    transformedPrototypes.length +
    transformedMolecules.length +
    transformedRecettes.length +
    transformedPlants.length +
    transformedAccords.length +
    transformedTerpProfiles.length +
    transformedFinalRecipes.length +
    transformedCivilisations.length +
    transformedGlossary.length +
    transformedRawMaterials.length +
    transformedTerroirs.length +
    mots.items.length;

  const correspondances = [
    prototypeResults, moleculeResults, recipeResults, plantResults, accordResults, terpProfileResults,
    finalRecipeResults, civilisationResults, glossaryResults, rawMaterialResults, terroirResults,
  ].reduce((n, r) => n + r.trouvees, mots.total);

  return {
    prototypes: transformedPrototypes,
    molecules: transformedMolecules,
    recettes: transformedRecettes,
    plants: transformedPlants,
    accords: transformedAccords,
    terpProfiles: transformedTerpProfiles,
    finalRecipes: transformedFinalRecipes,
    civilisations: transformedCivilisations,
    glossary: transformedGlossary,
    rawMaterials: transformedRawMaterials,
    terroirs: transformedTerroirs,
    mots: mots.items,
    total,
    correspondances,
    // Métadonnées d'enrichissement de la recherche
    searchEnrichment: {
      originalQuery: query,
      expandedTerms: expandedTerms,
      synonymsUsed: expandedTerms.length - 1, // -1 pour exclure le terme original
      queryCategory: categorizeOlfactiveTerm(query),
      // Nouvelles métadonnées pour l'affichage des synonymes
      olfactiveSynonyms: synonymTerms,
      scientificNames: latinTerms,
      totalExpansions: expandedTerms.length,
    }
  };
}





// ====================================================================
// DASHBOARD STATISTICS
// ====================================================================
// ============================================
// DASHBOARD STATISTICS
// ============================================

/** `masquer` : le nombre de plantes ne compte pas les plantes masquées (lot N3d, C10). */
export async function getDashboardStats(masquer = false) {
  const db = await getDb();
  if (!db) return { molecules: 0, recettes: 0, accords: 0, prototypes: 0, civilisations: 0, plants: 0, terroirs: 0, rawMaterials: 0 };
  
  const [moleculesCount] = await db.select({ count: sql<number>`count(*)` }).from(molecules);
  const [recettesCount] = await db.select({ count: sql<number>`count(*)` }).from(recettes);
  const [accordsCount] = await db.select({ count: sql<number>`count(*)` }).from(accords);
  const [prototypesCount] = await db.select({ count: sql<number>`count(*)` }).from(prototypes);
  const [civilisationsCount] = await db.select({ count: sql<number>`count(*)` }).from(civilisations);
  const [plantsCount] = await db.select({ count: sql<number>`count(*)` }).from(plants).where(masquer ? await horsPlantesMasquees(plants.id) : undefined);
  const [terroirsCount] = await db.select({ count: sql<number>`count(*)` }).from(terroirs);
  const [rawMaterialsCount] = await db.select({ count: sql<number>`count(*)` }).from(rawMaterials);
  
  return {
    molecules: moleculesCount?.count || 0,
    recettes: recettesCount?.count || 0,
    accords: accordsCount?.count || 0,
    prototypes: prototypesCount?.count || 0,
    civilisations: civilisationsCount?.count || 0,
    plants: plantsCount?.count || 0,
    terroirs: terroirsCount?.count || 0,
    rawMaterials: rawMaterialsCount?.count || 0,
  };
}

export async function getRecipesByStatus() {
  const db = await getDb();
  if (!db) return [];
  
  const statusCounts = await db
    .select({
      status: recettes.status,
      count: sql<number>`count(*)`,
    })
    .from(recettes)
    .groupBy(recettes.status);
  
  return statusCounts;
}

export async function getRecipesByCategory() {
  const db = await getDb();
  if (!db) return [];
  
  const categoryCounts = await db
    .select({
      category: recettes.category,
      count: sql<number>`count(*)`,
    })
    .from(recettes)
    .where(sql`${recettes.category} IS NOT NULL`)
    .groupBy(recettes.category);
  
  return categoryCounts;
}

export async function getMoleculesFamilyStats() {
  const db = await getDb();
  if (!db) return [];
  
  const familyCounts = await db
    .select({
      family: molecules.family,
      count: sql<number>`count(*)`,
    })
    .from(molecules)
    .where(sql`${molecules.family} IS NOT NULL`)
    .groupBy(molecules.family);
  
  return familyCounts;
}

export async function getGlobalMoleculeStats() {
  const db = await getDb();
  if (!db) return {
    totalMolecules: 0,
    totalRecettes: 0,
    totalFamilies: 0,
    totalPrototypes: 0,
    familyDistribution: [],
    gammeDistribution: [],
  };
  
  // Get total counts
  const [moleculesCount] = await db.select({ count: sql<number>`count(*)` }).from(molecules);
  const [recettesCount] = await db.select({ count: sql<number>`count(*)` }).from(recettes);
  const [prototypesCount] = await db.select({ count: sql<number>`count(*)` }).from(prototypes);
  
  // Get unique families count
  const uniqueFamilies = await db
    .select({ family: molecules.family })
    .from(molecules)
    .where(sql`${molecules.family} IS NOT NULL`)
    .groupBy(molecules.family);
  
  // Get family distribution
  const familyDistribution = await db
    .select({
      family: molecules.family,
      count: sql<number>`count(*)`,
    })
    .from(molecules)
    .where(sql`${molecules.family} IS NOT NULL`)
    .groupBy(molecules.family);
  
  // Get gamme distribution (based on olfactive profile keywords)
  const allMolecules = await db.select().from(molecules);
  const gammeDistribution: { gamme: string; count: number }[] = [];
  const gammeCounts: Record<string, number> = {};
  
  allMolecules.forEach(m => {
    if (m.olfactiveProfile) {
      const profile = m.olfactiveProfile.toLowerCase();
      if (profile.includes('pétrichor') || profile.includes('terreux') || profile.includes('géosmine')) {
        gammeCounts['pétrichor'] = (gammeCounts['pétrichor'] || 0) + 1;
      } else if (profile.includes('volcanique') || profile.includes('soufré') || profile.includes('fumé')) {
        gammeCounts['volcanique'] = (gammeCounts['volcanique'] || 0) + 1;
      } else if (profile.includes('glaciaire') || profile.includes('glacé') || profile.includes('frais')) {
        gammeCounts['glaciaire'] = (gammeCounts['glaciaire'] || 0) + 1;
      } else if (profile.includes('bio') || profile.includes('laboratoire')) {
        gammeCounts['bio-lab'] = (gammeCounts['bio-lab'] || 0) + 1;
      } else if (profile.includes('mossi')) {
        gammeCounts['mossi'] = (gammeCounts['mossi'] || 0) + 1;
      }
    }
  });
  
  Object.entries(gammeCounts).forEach(([gamme, count]) => {
    gammeDistribution.push({ gamme, count });
  });
  
  return {
    totalMolecules: moleculesCount.count,
    totalRecettes: recettesCount.count,
    totalFamilies: uniqueFamilies.length,
    totalPrototypes: prototypesCount.count,
    familyDistribution,
    gammeDistribution,
  };
}

export async function getMoleculeTimelineData() {
  const db = await getDb();
  if (!db) return [];
  
  // Get all molecules with creation dates
  const allMolecules = await db
    .select({
      id: molecules.id,
      name: molecules.name,
      createdAt: molecules.createdAt,
      olfactiveProfile: molecules.olfactiveProfile,
      family: molecules.family,
    })
    .from(molecules)
    .orderBy(molecules.createdAt);
  
  // Group by month
  const monthlyData: Record<string, { count: number; cumulative: number; molecules: { id: number; name: string; family: string | null }[] }> = {};
  let cumulative = 0;
  
  allMolecules.forEach(molecule => {
    if (!molecule.createdAt) return;
    
    const date = new Date(molecule.createdAt);
    const monthKey = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
    
    if (!monthlyData[monthKey]) {
      monthlyData[monthKey] = { count: 0, cumulative: 0, molecules: [] };
    }
    
    monthlyData[monthKey].count++;
    cumulative++;
    monthlyData[monthKey].cumulative = cumulative;
    monthlyData[monthKey].molecules.push({
      id: molecule.id ?? 0,
      name: molecule.name ?? '',
      family: molecule.family,
    });
  });
  
  // Convert to array and sort by date
  const timelineData = Object.entries(monthlyData)
    .map(([month, data]) => ({
      month,
      count: data.count,
      cumulative: data.cumulative,
      molecules: data.molecules,
    }))
    .sort((a, b) => a.month.localeCompare(b.month));
  
  return timelineData;
}

export async function getRecentActivity(limit: number = 10) {
  const db = await getDb();
  if (!db) return [];
  
  const recentRecettes = await db
    .select()
    .from(recettes)
    .orderBy(sql`${recettes.createdAt} DESC`)
    .limit(limit);
  
  return recentRecettes;
}


// ====================================================================
// SIMILARITY & RECOMMENDATIONS
// ====================================================================
// ============================================================================
// SIMILARITY & RECOMMENDATIONS
// ============================================================================

/**
 * Calcule la distance euclidienne entre deux profils radar
 * Plus la distance est petite, plus les profils sont similaires
 */
type RadarProfile = Pick<
  Molecule,
  "radarIntensity" | "radarFreshness" | "radarWarmth" | "radarSweetness" | "radarSpiciness" | "radarEarthiness"
>;

function calculateRadarSimilarity(mol1: RadarProfile, mol2: RadarProfile): number {
  const axes = [
    'radarIntensity',
    'radarFreshness',
    'radarWarmth',
    'radarSweetness',
    'radarSpiciness',
    'radarEarthiness',
  ] as const;

  let sumSquares = 0;
  for (const axis of axes) {
    const val1 = (mol1[axis] as number) || 50;
    const val2 = (mol2[axis] as number) || 50;
    sumSquares += Math.pow(val1 - val2, 2);
  }

  const distance = Math.sqrt(sumSquares);
  // Normaliser sur 100 (distance max = sqrt(6 * 100^2) ≈ 245)
  // Score de similarité : 100 = identique, 0 = très différent
  return Math.max(0, 100 - (distance / 245) * 100);
}

export async function getSimilarMolecules(moleculeId: number, limit: number = 3) {
  const db = await getDb();
  if (!db) return [];

  // Récupérer la molécule de référence
  const reference = await db
    .select()
    .from(molecules)
    .where(eq(molecules.id, moleculeId))
    .limit(1);

  if (!reference[0]) return [];

  // Lot P : le classement ne lit que le profil radar. La table entière était
  // chargée à chaque appel, colonnes lourdes comprises ; seules les molécules
  // retenues sont maintenant lues en entier.
  const profiles = await db
    .select({
      id: molecules.id,
      radarIntensity: molecules.radarIntensity,
      radarFreshness: molecules.radarFreshness,
      radarWarmth: molecules.radarWarmth,
      radarSweetness: molecules.radarSweetness,
      radarSpiciness: molecules.radarSpiciness,
      radarEarthiness: molecules.radarEarthiness,
    })
    .from(molecules)
    .where(sql`${molecules.radarIntensity} IS NOT NULL`)
    .orderBy(asc(molecules.id));

  const ranked = profiles
    .filter(profile => profile.id !== moleculeId)
    .map(profile => ({ id: profile.id, similarityScore: calculateRadarSimilarity(reference[0], profile) }))
    .sort((a, b) => b.similarityScore - a.similarityScore)
    .slice(0, limit);
  if (ranked.length === 0) return [];

  const rows = await db.select().from(molecules).where(inArray(molecules.id, ranked.map(entry => entry.id)));
  const byId = new Map(rows.map(row => [row.id, row]));

  return ranked.flatMap(({ id, similarityScore }) => {
    const mol = byId.get(id);
    if (!mol) return [];
    // Sans remise en type, l'étalement d'un `Record<string, unknown>`
    // n'apporte aucune propriété connue : le résultat sortait comme
    // `{ similarityScore }` seul, et la fiche terpène lisait `.name`,
    // `.family`, `.olfactiveProfile` sur un type qui ne les déclarait pas.
    return [{ ...(parseMoleculeJsonFields(mol as Record<string, unknown>) as typeof mol), similarityScore }];
  });
}

export async function getMoleculeUsageStats(moleculeId: number) {
  const db = await getDb();
  if (!db) return { recettesCount: 0, accordsCount: 0 };

  // TODO: implémenter quand table de liaison molecules_recettes sera créée
  // Pour l'instant retourner 0
  return {
    recettesCount: 0,
    accordsCount: 0,
  };
}



// ====================================================================
// ANALYTICS & STATISTICS
// ====================================================================
// ============================================================================
// ANALYTICS & STATISTICS
// ============================================================================

/**
 * Track an analytics event
 */
export async function trackEvent(
  eventType: 'molecule_view' | 'recipe_view' | 'terpene_view' | 'pdf_export' | 'favorite_add' | 'favorite_remove' | 'search_query',
  entityType?: string,
  entityId?: number,
  userId?: number,
  metadata?: Record<string, any>
) {
  const db = await getDb();
  if (!db) return;

  await db.insert(analyticsEvents).values({
    eventType,
    entityType: entityType || null,
    entityId: entityId || null,
    userId: userId || null,
    metadata: metadata ? JSON.stringify(metadata) : null,
  });
}

/**
 * Get most viewed molecules in the last N days
 */
export async function getMostViewedMolecules(days: number = 30, limit: number = 10) {
  const db = await getDb();
  if (!db) return [];

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  const views = await db
    .select({
      entityId: analyticsEvents.entityId,
      viewCount: sql<number>`COUNT(*)`.as('view_count'),
    })
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.eventType, 'molecule_view'),
        gte(analyticsEvents.createdAt, cutoffDate)
      )
    )
    .groupBy(analyticsEvents.entityId)
    .orderBy(desc(sql`view_count`))
    .limit(limit);

  // Fetch molecule details
  const moleculeIds = views.map(v => v.entityId).filter((id): id is number => id !== null);
  if (moleculeIds.length === 0) return [];

  const moleculeDetails = await db
    .select()
    .from(molecules)
    .where(inArray(molecules.id, moleculeIds));

  return views.map(v => ({
    ...moleculeDetails.find(m => m.id === v.entityId),
    viewCount: v.viewCount,
  })).filter(m => m.id !== undefined);
}

/**
 * Get most viewed recipes in the last N days
 */
export async function getMostViewedRecipes(days: number = 30, limit: number = 10) {
  const db = await getDb();
  if (!db) return [];

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  const views = await db
    .select({
      entityId: analyticsEvents.entityId,
      viewCount: sql<number>`COUNT(*)`.as('view_count'),
    })
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.eventType, 'recipe_view'),
        gte(analyticsEvents.createdAt, cutoffDate)
      )
    )
    .groupBy(analyticsEvents.entityId)
    .orderBy(desc(sql`view_count`))
    .limit(limit);

  const recipeIds = views.map(v => v.entityId).filter((id): id is number => id !== null);
  if (recipeIds.length === 0) return [];

  const recipeDetails = await db
    .select()
    .from(recettes)
    .where(inArray(recettes.id, recipeIds));

  return views.map(v => ({
    ...recipeDetails.find(r => r.id === v.entityId),
    viewCount: v.viewCount,
  })).filter(r => r.id !== undefined);
}

/**
 * Get activity timeline (events per day for the last N days)
 */
export async function getActivityTimeline(days: number = 30) {
  const db = await getDb();
  if (!db) return [];

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  const timeline = await db
    .select({
      date: sql<string>`DATE(created_at)`.as('date'),
      eventCount: sql<number>`COUNT(*)`.as('event_count'),
    })
    .from(analyticsEvents)
    .where(gte(analyticsEvents.createdAt, cutoffDate))
    .groupBy(sql`DATE(created_at)`)
    .orderBy(sql`DATE(created_at)`);

  return timeline;
}

/**
 * Get popular search queries
 */
export async function getPopularSearches(days: number = 30, limit: number = 10) {
  const db = await getDb();
  if (!db) return [];

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  const searches = await db
    .select({
      query: analyticsEvents.metadata,
      searchCount: sql<number>`COUNT(*)`.as('search_count'),
    })
    .from(analyticsEvents)
    .where(
      and(
        eq(analyticsEvents.eventType, 'search_query'),
        gte(analyticsEvents.createdAt, cutoffDate)
      )
    )
    .groupBy(analyticsEvents.metadata)
    .orderBy(desc(sql`search_count`))
    .limit(limit);

  return searches.map(s => ({
    query: s.query ? JSON.parse(s.query).query : 'Unknown',
    count: s.searchCount,
  }));
}

/**
 * Get analytics dashboard statistics
 */
export async function getAnalyticsDashboardStats(days: number = 30) {
  const db = await getDb();
  if (!db) return {
    totalViews: 0,
    totalExports: 0,
    totalSearches: 0,
    totalFavorites: 0,
  };

  const cutoffDate = new Date();
  cutoffDate.setDate(cutoffDate.getDate() - days);

  const [views, exports, searches, favorites] = await Promise.all([
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(analyticsEvents)
      .where(
        and(
          inArray(analyticsEvents.eventType, ['molecule_view', 'recipe_view', 'terpene_view']),
          gte(analyticsEvents.createdAt, cutoffDate)
        )
      ),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(analyticsEvents)
      .where(
        and(
          eq(analyticsEvents.eventType, 'pdf_export'),
          gte(analyticsEvents.createdAt, cutoffDate)
        )
      ),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(analyticsEvents)
      .where(
        and(
          eq(analyticsEvents.eventType, 'search_query'),
          gte(analyticsEvents.createdAt, cutoffDate)
        )
      ),
    db
      .select({ count: sql<number>`COUNT(*)` })
      .from(analyticsEvents)
      .where(
        and(
          eq(analyticsEvents.eventType, 'favorite_add'),
          gte(analyticsEvents.createdAt, cutoffDate)
        )
      ),
  ]);

  return {
    totalViews: views[0]?.count || 0,
    totalExports: exports[0]?.count || 0,
    totalSearches: searches[0]?.count || 0,
    totalFavorites: favorites[0]?.count || 0,
  };
}


// ====================================================================
// NAVIGATION FEATURED ITEMS — Données dynamiques pour le MegaMenu
// ====================================================================
// ============================================================================
// NAVIGATION FEATURED ITEMS — Données dynamiques pour le MegaMenu
// ============================================================================

/**
 * Retourne les données dynamiques pour les featured items du MegaMenu :
 * - Dernière recette modifiée (section Données)
 * - Molécule la plus liée (section Données)
 * - Matière première la plus récente (section Données)
 * - Dernière plante ajoutée (section Données)
 * - Terroir le plus récent (section Données)
 * - Statistiques globales (pour les compteurs)
 */
/** `masquer` : ni la dernière plante ni le compte ne prennent une plante masquée (lot N3d, C10). */
export async function getMegaMenuFeaturedItems(masquer = false) {
  const db = await getDb();
  if (!db) {
    return {
      latestRecette: null,
      mostLinkedMolecule: null,
      latestRawMaterial: null,
      latestPlant: null,
      latestTerroir: null,
      stats: { molecules: 0, recettes: 0, plants: 0, rawMaterials: 0, terroirs: 0 },
    };
  }

  // Dernière recette modifiée
  const [latestRecette] = await db
    .select({ id: recettes.id, name: recettes.name, category: recettes.category, updatedAt: recettes.updatedAt })
    .from(recettes)
    .orderBy(desc(recettes.updatedAt))
    .limit(1);

  // Molécule la plus liée (dans molecules_recettes)
  const topMoleculeLinks = await db
    .select({
      moleculeId: moleculesRecettes.moleculeId,
      linkCount: sql<number>`COUNT(*) AS link_count`,
    })
    .from(moleculesRecettes)
    .groupBy(moleculesRecettes.moleculeId)
    .orderBy(desc(sql`link_count`))
    .limit(1);

  let mostLinkedMolecule: { id: number; name: string; family: string | null; linkCount: number } | null = null;
  if (topMoleculeLinks.length > 0) {
    const [mol] = await db
      .select({ id: molecules.id, name: molecules.name, family: molecules.family })
      .from(molecules)
      .where(eq(molecules.id, topMoleculeLinks[0].moleculeId))
      .limit(1);
    if (mol) {
      mostLinkedMolecule = { ...mol, linkCount: topMoleculeLinks[0].linkCount };
    }
  }

  // Matière première la plus récente
  const [latestRawMaterial] = await db
    .select({ id: rawMaterials.id, name: rawMaterials.name, category: rawMaterials.category, updatedAt: rawMaterials.updatedAt })
    .from(rawMaterials)
    .orderBy(desc(rawMaterials.updatedAt))
    .limit(1);

  // Dernière plante ajoutée (hors plantes masquées pour une lecture publique : lot N3d, C10)
  const horsMasquees = masquer ? await horsPlantesMasquees(plants.id) : undefined;
  const [latestPlant] = await db
    .select({ id: plants.id, name: plants.name, latinName: sql<string>`COALESCE(${plants.latinName}, '')`, createdAt: plants.createdAt })
    .from(plants)
    .where(horsMasquees)
    .orderBy(desc(plants.createdAt))
    .limit(1);

  // Terroir le plus récent
  const [latestTerroir] = await db
    .select({ id: terroirs.id, name: terroirs.name, country: terroirs.country, createdAt: terroirs.createdAt })
    .from(terroirs)
    .orderBy(desc(terroirs.createdAt))
    .limit(1);

  // Statistiques globales (compteurs)
  const [molCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(molecules);
  const [recCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(recettes);
  const [plantCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(plants).where(horsMasquees);
  const [rmCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(rawMaterials);
  const [terCount] = await db.select({ count: sql<number>`COUNT(*)` }).from(terroirs);

  return {
    latestRecette: latestRecette || null,
    mostLinkedMolecule,
    latestRawMaterial: latestRawMaterial || null,
    latestPlant: latestPlant || null,
    latestTerroir: latestTerroir || null,
    stats: {
      molecules: molCount?.count || 0,
      recettes: recCount?.count || 0,
      plants: plantCount?.count || 0,
      rawMaterials: rmCount?.count || 0,
      terroirs: terCount?.count || 0,
    },
  };
}


// ============================================================================
// KÖPPEN CLIMATE STATISTICS
// ============================================================================

export async function getKoppenZoneStats() {
  const db = await getDb();
  if (!db) return [];

  const rows = await db
    .select({
      zone: plants.koppenZone,
      count: sql<number>`COUNT(*)`,
    })
    .from(plants)
    .where(
      and(
        isNotNull(plants.koppenZone),
        sql`${plants.koppenZone} != ''`
      )
    )
    .groupBy(plants.koppenZone)
    .orderBy(desc(sql`COUNT(*)`));

  const zoneMap = new Map<string, number>();
  for (const row of rows) {
    if (!row.zone) continue;
    const zones = row.zone.split(/[,;]\s*/);
    for (const z of zones) {
      const trimmed = z.trim();
      if (trimmed) {
        zoneMap.set(trimmed, (zoneMap.get(trimmed) || 0) + Number(row.count));
      }
    }
  }

  return Array.from(zoneMap.entries())
    .map(([zone, count]) => ({ zone, count }))
    .sort((a, b) => b.count - a.count);
}
