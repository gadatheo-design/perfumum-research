/**
 * Extracted from server/db/plants.ts
 * Module: Profiles Search
 */

import { eq, and, or, isNull, isNotNull, not, desc, asc, sql, like, gte, lte, inArray, notInArray, count, type SQL } from "drizzle-orm";
import { horsPlantesMasquees } from "./plantesMasquees";
import { motifContient } from "./ordreNaturel";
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
  // Ghost Variety Plant Links
  ghostVarietyPlantLinks,
  GhostVarietyPlantLink,
  InsertGhostVarietyPlantLink,
  // Genomic Plant Links
  genomicPlantLinks,
  GenomicPlantLink,
  InsertGenomicPlantLink,
  // Genomic Molecule Links
  genomicMoleculeLinks,
  GenomicMoleculeLink,
  InsertGenomicMoleculeLink,
  // Ghost Varieties
  ghostVarieties,
  GhostVariety,
  InsertGhostVariety,
} from "../../drizzle/schema";
import { getDb } from './core';
import { getRawMaterialsByPlant, getRawMaterialsByTerroir } from './materials';
import { getTerroirSpecialties, getPlantTerroirSpecialties } from './terroirs';
import { getMoleculeById, getMoleculeRawMaterials, getMoleculeOrigins, getMoleculePlantSources, getPlantMoleculeSources } from './molecules';
import { getMoleculeIfraRestrictions } from './ifra';

import { ENV } from '../_core/env';
import { expandSearchQuery, getSynonyms, normalizeSearchTerm, categorizeOlfactiveTerm, getDictionaryStats } from '../../shared/olfactiveSynonyms';
import { getPlantById } from './plants';
import { getPlantVarietiesByPlant } from './plants-varieties';

export async function searchPlantsByMolecule(moleculeName: string) {
  const db = await getDb();
  if (!db) return [];
  return db.select().from(plants)
    // dominant_molecules est une colonne TEXT, souvent du texte libre : JSON_SEARCH
    // y échouait (« Invalid JSON text ») dès la première ligne qui n'est pas du JSON.
    .where(like(plants.dominantMolecules, `%${moleculeName}%`));
}

/**
 * Les molécules des plantes dont le nom contient le texte (page « Relations molécule–plante »).
 * Lot N4a : lit plant_molecules (molecule_plant_sources, absorbée, est vidée). Une plante peut
 * porter des milliers de couples (LOTUS) : la réponse est bornée (RECHERCHE_PAR_PLANTE_MAX
 * couples, colonnes légères), sans les plantes masquées pour un visiteur. Le pourcentage est le
 * pourcentage typique du couple, vide quand il n'est pas renseigné.
 */
export const RECHERCHE_PAR_PLANTE_MAX = 200;

export async function searchMoleculesByPlantSource(plantName: string, masquer = false) {
  const db = await getDb();
  if (!db) return [];
  const lignes = await db
    .select({
      plantId: plants.id,
      plantName: plants.name,
      latinName: plants.latinName,
      moleculeId: molecules.id,
      moleculeName: molecules.name,
      percentage: plantMolecules.percentageTypical,
      role: plantMolecules.role,
    })
    .from(plantMolecules)
    .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(and(like(plants.name, motifContient(plantName)), masquer ? await horsPlantesMasquees(plantMolecules.plantId) : undefined))
    .orderBy(
      desc(plantMolecules.isSignature),
      sql`${plantMolecules.percentageTypical} IS NULL`,
      desc(plantMolecules.percentageTypical),
      asc(plantMolecules.plantId),
      asc(plantMolecules.moleculeId)
    )
    .limit(RECHERCHE_PAR_PLANTE_MAX);
  return lignes.map(l => ({
    plant: { id: l.plantId, name: l.plantName, latinName: l.latinName },
    molecule: { id: l.moleculeId, name: l.moleculeName },
    percentage: l.percentage,
    role: l.role,
  }));
}

export async function searchRawMaterialsByMolecule(moleculeName: string) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      rawMaterial: rawMaterials,
      molecule: molecules,
      percentage: rawMaterialMolecules.percentage,
    })
    .from(rawMaterialMolecules)
    .innerJoin(rawMaterials, eq(rawMaterialMolecules.rawMaterialId, rawMaterials.id))
    .innerJoin(molecules, eq(rawMaterialMolecules.moleculeId, molecules.id))
    .where(like(molecules.name, `%${moleculeName}%`))
    .orderBy(desc(rawMaterialMolecules.percentage));
}

export async function getFullMoleculeProfile(moleculeId: number, masquer = false) {
  const db = await getDb();
  if (!db) return null;
  
  const molecule = await getMoleculeById(moleculeId);
  if (!molecule) return null;
  
  // Lot N4a : plant_molecules (molecule_plant_sources absorbée), 200 couples au plus, sans les
  // plantes masquées pour un visiteur.
  const plantSources = await getMoleculePlantSources(moleculeId, masquer);
  const rawMaterialSources = await getMoleculeRawMaterials(moleculeId);
  const origins = await getMoleculeOrigins(moleculeId);
  const ifraRestrictions = await getMoleculeIfraRestrictions(moleculeId);
  
  return {
    molecule,
    plantSources,
    rawMaterialSources,
    origins,
    ifraRestrictions,
  };
}

export async function getFullPlantProfile(plantId: number, masquer = false) {
  const db = await getDb();
  if (!db) return null;
  
  const plant = await getPlantById(plantId);
  if (!plant) return null;
  
  const molecules = await getPlantMoleculeSources(plantId, masquer);
  const rawMaterials = await getRawMaterialsByPlant(plantId);
  const terroirs = await getPlantTerroirSpecialties(plantId);
  const varieties = await getPlantVarietiesByPlant(plantId);
  
  return {
    plant,
    molecules,
    rawMaterials,
    terroirs,
    varieties,
  };
}

export async function getMoleculePlantsWithPercentages(moleculeId: number, masquer = false) {
  const db = await getDb();
  if (!db) return [];
  const horsMasquees = masquer ? await horsPlantesMasquees(plantMolecules.plantId) : undefined;
  
  return db
    .select({
      plant: plants,
      percentageMin: plantMolecules.percentageMin,
      percentageMax: plantMolecules.percentageMax,
      percentageTypical: plantMolecules.percentageTypical,
      isSignature: plantMolecules.isSignature,
      role: plantMolecules.role,
      variabilityFactor: plantMolecules.variabilityFactor,
      source: plantMolecules.source,
    })
    .from(plantMolecules)
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(and(eq(plantMolecules.moleculeId, moleculeId), horsMasquees))
    .orderBy(desc(plantMolecules.percentageTypical));
}



// ====================================================================
// CHEMOTYPES CRUD
// ====================================================================
// ============================================================================
// CHEMOTYPES CRUD
// ============================================================================
