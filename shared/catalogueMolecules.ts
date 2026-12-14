/**
 * Catalogue des molécules (lot P) : les filtres de la page Molécules,
 * appliqués par le serveur.
 *
 * Avant le lot P, la page téléchargeait toutes les molécules et les filtrait
 * dans le navigateur. Le tri des lignes est le même, ligne pour ligne : ce
 * fichier reprend les conditions de l'ancienne page, y compris celles qui
 * surprennent (voir `matchesMolecule`). Seul l'endroit où elles tournent a
 * changé.
 */
import { getGammeFromOlfactiveProfile, type Gamme } from "./gammes";

/** Bornes d'un curseur : [minimum, maximum], bornes comprises. */
export type Etendue = [number, number];

export interface MoleculeCatalogueFilters {
  /** Cherché dans le nom, le profil olfactif et la résonance émotionnelle. */
  search?: string;
  family?: string;
  chemicalClass?: string;
  /** Famille chimique de la table dédiée ; résolue par le serveur en liste d'identifiants. */
  chemicalFamilyId?: number;
  /** Notes olfactives : une molécule est gardée si l'une de ses notes contient l'une d'elles. */
  profiles?: string[];
  concentration?: Etendue;
  gamme?: Gamme;
  /** Percept Flavornet. */
  percept?: string;
  ifraStatus?: string;
  /** Statut de validation ; « valide » garde aussi les molécules sans statut. */
  validation?: string;
  radarIntensity?: Etendue;
  radarFreshness?: Etendue;
  radarWarmth?: Etendue;
  radarSweetness?: Etendue;
  radarSpiciness?: Etendue;
  radarEarthiness?: Etendue;
  boilingPoint?: Etendue;
  molecularWeight?: Etendue;
}

/**
 * Position de départ des curseurs de la page Molécules. Décision de Ted
 * (13.12) : à cette position, un curseur n'écarte aucune molécule, qu'elle ait
 * une valeur ou non ; il ne filtre que si la personne le déplace.
 */
export const CURSEURS_PAR_DEFAUT = {
  concentration: [0.0001, 0.1],
  radar: [0, 100],
  boilingPoint: [0, 500],
  molecularWeight: [0, 500],
} as const satisfies Record<string, Readonly<Etendue>>;

/** Les bornes d'un curseur à envoyer au serveur : aucune tant qu'il est à sa position de départ. */
export function bornesDuCurseur(range: Readonly<Etendue>, defaut: Readonly<Etendue>): Etendue | undefined {
  return range[0] === defaut[0] && range[1] === defaut[1] ? undefined : [range[0], range[1]];
}

/** Ce que le filtre lit d'une molécule. */
export interface MoleculeCatalogueRow {
  id: number;
  name: string;
  family: string | null;
  chemicalClass: string | null;
  olfactiveProfile: string | string[] | null;
  emotionalResonance: string | null;
  concentration: string | null;
  flavornetPercepts: string[] | null;
  ifraStatus: string | null;
  validationStatus: string | null;
  radarIntensity: number | null;
  radarFreshness: number | null;
  radarWarmth: number | null;
  radarSweetness: number | null;
  radarSpiciness: number | null;
  radarEarthiness: number | null;
  boilingPoint: number | null;
  molecularWeight: number | null;
}

/** Notes olfactives d'une molécule : le tableau, ou le texte coupé aux virgules, points-virgules et retours. */
export function olfactiveTags(profile: string | string[] | null | undefined): string[] {
  if (!profile) return [];
  if (Array.isArray(profile)) return profile;
  return profile
    .split(/[,;\n]/)
    .map(part => part.trim())
    .filter(Boolean);
}

/** Profil olfactif en une ligne de texte. */
export function olfactiveText(profile: string | string[] | null | undefined): string {
  if (!profile) return "";
  if (Array.isArray(profile)) return profile.join(", ");
  return profile;
}

/** « 0.05% » → 0,05 : le premier nombre du texte. */
export function parseConcentration(text: string | null | undefined): number | null {
  if (!text) return null;
  const match = text.match(/([\d.]+)/);
  return match ? parseFloat(match[1]) : null;
}

function within(value: number, range: Etendue | undefined): boolean {
  return !range || (value >= range[0] && value <= range[1]);
}

/** Un axe du radar absent ou nul compte pour 50, la valeur par défaut de la colonne. */
function radarWithin(value: number | null, range: Etendue | undefined): boolean {
  return within(value || 50, range);
}

/** Une mesure absente passe toujours ; une mesure présente doit être dans les bornes. */
function measureWithin(value: number | null | undefined, range: Etendue | undefined): boolean {
  if (value === null || value === undefined) return true;
  return within(Number(value), range);
}

/**
 * Vrai si la molécule passe tous les filtres. Un filtre absent ne retient rien.
 *
 * Conditions reprises telles quelles de l'ancienne page :
 *   - la concentration, le point d'ébullition et la masse molaire ne
 *     retiennent que les molécules qui ont une valeur hors des bornes ;
 *   - « valide » garde les molécules sans statut de validation ;
 *   - un axe de radar non renseigné vaut 50.
 * `familyIds` : identifiants des molécules de la famille chimique demandée.
 */
export function matchesMolecule(
  molecule: MoleculeCatalogueRow,
  filters: MoleculeCatalogueFilters,
  familyIds?: ReadonlySet<number>
): boolean {
  const search = filters.search?.toLowerCase() ?? "";
  if (search) {
    const found =
      molecule.name.toLowerCase().includes(search) ||
      olfactiveText(molecule.olfactiveProfile).toLowerCase().includes(search) ||
      (molecule.emotionalResonance?.toLowerCase().includes(search) ?? false);
    if (!found) return false;
  }
  if (filters.family && molecule.family !== filters.family) return false;
  if (filters.chemicalClass && molecule.chemicalClass !== filters.chemicalClass) return false;
  if (filters.chemicalFamilyId !== undefined && !familyIds?.has(molecule.id)) return false;

  if (filters.profiles?.length) {
    const tags = olfactiveTags(molecule.olfactiveProfile).map(tag => tag.toLowerCase());
    const wanted = filters.profiles.map(profile => profile.toLowerCase());
    if (!wanted.some(profile => tags.some(tag => tag.includes(profile)))) return false;
  }

  const concentration = parseConcentration(molecule.concentration);
  if (concentration !== null && !within(concentration, filters.concentration)) return false;

  if (filters.gamme && getGammeFromOlfactiveProfile(olfactiveText(molecule.olfactiveProfile)) !== filters.gamme) {
    return false;
  }

  if (filters.percept) {
    const percept = filters.percept.toLowerCase();
    const percepts = molecule.flavornetPercepts ?? [];
    if (!percepts.some(value => String(value).toLowerCase().includes(percept))) return false;
  }

  if (filters.ifraStatus && molecule.ifraStatus !== filters.ifraStatus) return false;

  if (filters.validation) {
    const status = molecule.validationStatus;
    if (filters.validation === "valide") {
      if (status && status !== "valide") return false;
    } else if (status !== filters.validation) {
      return false;
    }
  }

  return (
    radarWithin(molecule.radarIntensity, filters.radarIntensity) &&
    radarWithin(molecule.radarFreshness, filters.radarFreshness) &&
    radarWithin(molecule.radarWarmth, filters.radarWarmth) &&
    radarWithin(molecule.radarSweetness, filters.radarSweetness) &&
    radarWithin(molecule.radarSpiciness, filters.radarSpiciness) &&
    radarWithin(molecule.radarEarthiness, filters.radarEarthiness) &&
    measureWithin(molecule.boilingPoint, filters.boilingPoint) &&
    measureWithin(molecule.molecularWeight, filters.molecularWeight)
  );
}
