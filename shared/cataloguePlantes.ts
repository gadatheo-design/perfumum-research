/**
 * Catalogue des plantes (lot P) : les filtres des pages Plantes et
 * Conservation, appliqués par le serveur.
 *
 * Avant le lot P, ces deux pages téléchargeaient toutes les plantes
 * (`plants.list`, 80 colonnes par plante) et les filtraient dans le
 * navigateur. Les conditions sont reprises telles quelles ; seul l'endroit
 * où elles tournent a changé.
 */
import { comparerNaturel } from "./ordreNaturel";
import { NATURES_DE_PLANTE, type NatureDePlante } from "./provenance";

/** Ce que les filtres lisent d'une plante. */
export interface PlantCatalogueRow {
  id: number;
  name: string;
  latinName: string | null;
  family: string | null;
  origin: string | null;
  category: string | null;
  climaticAxis: string | null;
  conservationStatus: string | null;
  citesAppendix: string | null;
  /** Lot N4b (2.2) : espèce, variété, matière ; vide si non précisée. */
  nature: string | null;
}

/** Lot N4b (2.2) : le filtre des plantes dont la nature n'est pas précisée. */
export const NATURE_NON_PRECISEE = "non-precisee";
/** Les filtres de nature de la page Plantes, dans l'ordre de la liste déroulante. */
export const FILTRES_DE_NATURE = [...NATURES_DE_PLANTE, NATURE_NON_PRECISEE] as const;
export type FiltreDeNature = (typeof FILTRES_DE_NATURE)[number];

const LIBELLES_DE_NATURE: Record<NatureDePlante, string> = {
  "espèce": "Espèce",
  "variété": "Variété",
  "matière": "Matière première",
};

/** Le libellé d'une nature (ou d'un filtre) ; vide ou inconnue : « Nature non précisée ». */
export function libelleDeNature(nature: string | null | undefined): string {
  return LIBELLES_DE_NATURE[nature as NatureDePlante] ?? "Nature non précisée";
}

export interface PlantCatalogueFilters {
  /** Cherché dans le nom, le nom latin, la famille et l'origine, sans casse. */
  search?: string;
  category?: string;
  climaticAxis?: string;
  /** Une nature, ou NATURE_NON_PRECISEE pour les plantes sans nature. */
  nature?: string;
}

function contains(text: string | null | undefined, lowered: string): boolean {
  return !!text && text.toLowerCase().includes(lowered);
}

/** Page Plantes : vrai si la plante passe les filtres. */
export function matchesPlant(plant: PlantCatalogueRow, filters: PlantCatalogueFilters): boolean {
  const search = filters.search?.toLowerCase() ?? "";
  if (
    search &&
    !(
      plant.name.toLowerCase().includes(search) ||
      contains(plant.latinName, search) ||
      contains(plant.family, search) ||
      contains(plant.origin, search)
    )
  ) {
    return false;
  }
  if (filters.category && plant.category !== filters.category) return false;
  if (filters.climaticAxis && plant.climaticAxis !== filters.climaticAxis) return false;
  if (filters.nature) {
    if (filters.nature === NATURE_NON_PRECISEE ? plant.nature !== null : plant.nature !== filters.nature) return false;
  }
  return true;
}

/** Statuts UICN, du plus grave au moins grave : l'ordre de la page Conservation. */
export const STATUTS_UICN = ["EX", "EW", "CR", "EN", "VU", "NT", "DD", "LC"] as const;

export interface ThreatenedPlantFilters {
  /** Cherché dans le nom et le nom latin, sans casse. */
  search?: string;
  /** Statut UICN exact. */
  status?: string;
  /** « yes » : listée à une annexe CITES ; « no » : non listée. */
  cites?: "yes" | "no";
}

/** Page Conservation : une plante y figure si elle a un statut UICN autre que NE et LC. */
export function isThreatened(plant: PlantCatalogueRow): boolean {
  const status = plant.conservationStatus;
  return !!status && status !== "NE" && status !== "LC";
}

function citesListed(appendix: string | null): boolean {
  return !!appendix && appendix !== "NONE" && appendix !== "NULL";
}

/** Page Conservation : vrai si la plante menacée passe les filtres. */
export function matchesThreatenedPlant(plant: PlantCatalogueRow, filters: ThreatenedPlantFilters): boolean {
  const search = filters.search?.toLowerCase() ?? "";
  if (search && !(plant.name.toLowerCase().includes(search) || (plant.latinName ?? "").toLowerCase().includes(search))) {
    return false;
  }
  if (filters.status && plant.conservationStatus !== filters.status) return false;
  if (filters.cites === "yes" && !citesListed(plant.citesAppendix)) return false;
  if (filters.cites === "no" && citesListed(plant.citesAppendix)) return false;
  return true;
}

/** Page Conservation : du statut le plus grave au moins grave, puis par nom. */
export function compareThreatened(a: PlantCatalogueRow, b: PlantCatalogueRow): number {
  const rankA = (STATUTS_UICN as readonly string[]).indexOf(a.conservationStatus || "");
  const rankB = (STATUTS_UICN as readonly string[]).indexOf(b.conservationStatus || "");
  if (rankA !== rankB) return rankA - rankB;
  return comparerNaturel(a.name, b.name) || a.id - b.id;
}
