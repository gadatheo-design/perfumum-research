/**
 * Les couples plante–molécule d'une plante, ou d'une molécule, par pages (lot L3, 14.12).
 *
 * « Appliquer » de la méthode A peut multiplier plant_molecules : sur la base à l'échelle
 * portée à trois fois le relevé, une plante de 3 000 couples rendait 7,56 Mo, une molécule
 * présente dans 2 300 plantes 4,46 Mo. Une ligne porte la fiche entière de la molécule ou de
 * la plante (les pages s'en servent) ; ce qui borne la réponse, c'est la page :
 * 48 couples par défaut, 200 au plus, avec le total.
 *
 * Ordre stable, pour que les pages se suivent sans trou ni doublon : les couples « signature »
 * d'abord, puis le pourcentage typique décroissant (non renseigné à la fin), puis l'identifiant.
 */
import { z } from "zod";
import { and, asc, count, desc, eq, exists, inArray, sql } from "drizzle-orm";
import { ifraRestrictions, molecules, plantMolecules, plants, plantVarieties } from "../../drizzle/schema";
import { getDb } from "./core";
import { horsPlantesMasquees } from "./plantesMasquees";
import { toPage, type Page } from "../_core/pagination";

export const COUPLES_PAGE_DEFAUT = 48;
/** 200 molécules pèsent environ 0,6 Mo sur la base à l'échelle (3 Ko la fiche) : loin des 2 Mo. */
export const COUPLES_PAGE_MAX = 200;

/** `limit`, `offset` et `cursor` (qui double `offset` pour useInfiniteQuery). */
export const couplesPageInput = {
  limit: z.number().int().min(1).max(COUPLES_PAGE_MAX).default(COUPLES_PAGE_DEFAUT),
  offset: z.number().int().min(0).default(0),
  cursor: z.number().int().min(0).nullish(),
};

export type PageDeCouples = { limit: number; offset: number; cursor?: number | null };

const decalage = (p: PageDeCouples) => p.cursor ?? p.offset;

/** Ce qu'un couple dit, en plus de la fiche. */
const colonnesDuCouple = {
  percentageMin: plantMolecules.percentageMin,
  percentageMax: plantMolecules.percentageMax,
  percentageTypical: plantMolecules.percentageTypical,
  isSignature: plantMolecules.isSignature,
  role: plantMolecules.role,
  variabilityFactor: plantMolecules.variabilityFactor,
  source: plantMolecules.source,
  notes: plantMolecules.notes,
};

// Lot N3d, C8 : un couple « fumée » (ce qu'une source a trouvé dans la fumée de la plante) vient
// après les autres, même signature : les pages l'affichent à part, sous un intertitre.
const ordreFumee = sql`COALESCE(${plantMolecules.role} = 'fumée', 0)`;
const ordreDesCouples = [ordreFumee, desc(plantMolecules.isSignature), sql`${plantMolecules.percentageTypical} IS NULL`, desc(plantMolecules.percentageTypical)];

async function base() {
  const db = await getDb();
  if (!db) throw new Error("Database not available");
  return db;
}

/** Les molécules d'une plante, une page. */
export async function moleculesDeLaPlante(plantId: number, page: PageDeCouples) {
  const db = await base();
  const offset = decalage(page);
  const items = await db
    .select({ molecule: molecules, ...colonnesDuCouple })
    .from(plantMolecules)
    .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
    .where(eq(plantMolecules.plantId, plantId))
    .orderBy(...ordreDesCouples, asc(plantMolecules.moleculeId))
    .limit(page.limit)
    .offset(offset);
  const [{ n }] = await db
    .select({ n: count() })
    .from(plantMolecules)
    .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
    .where(eq(plantMolecules.plantId, plantId));
  return toPage(items, Number(n), page.limit, offset);
}

/**
 * Les plantes d'une molécule, une page. `masquer` : sans les plantes masquées (lot N3d, C10),
 * pour une lecture publique ; le total ne les compte pas non plus.
 */
export async function plantesDeLaMolecule(moleculeId: number, page: PageDeCouples, options: { masquer?: boolean } = {}) {
  const db = await base();
  const offset = decalage(page);
  const condition = and(
    eq(plantMolecules.moleculeId, moleculeId),
    options.masquer ? await horsPlantesMasquees(plantMolecules.plantId) : undefined
  );
  const items = await db
    .select({ plant: plants, ...colonnesDuCouple })
    .from(plantMolecules)
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(condition)
    .orderBy(...ordreDesCouples, asc(plantMolecules.plantId))
    .limit(page.limit)
    .offset(offset);
  const [{ n }] = await db
    .select({ n: count() })
    .from(plantMolecules)
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(condition);
  return toPage(items, Number(n), page.limit, offset);
}

export type ResumeIfra = {
  /** Molécules de la plante, toutes pages confondues. */
  molecules: number;
  /** Au moins une restriction « restricted ». */
  restreintes: number;
  /** Au moins une restriction « specification ». */
  specifiees: number;
  /** Aucune restriction, ou au moins une « no_restriction ». */
  sansRestriction: number;
};

/** Les comptes IFRA de toutes les molécules d'une plante (la fiche plante les affiche). */
export async function resumeIfraDeLaPlante(plantId: number): Promise<ResumeIfra> {
  const db = await base();
  const avec = (type: "restricted" | "specification" | "no_restriction") =>
    exists(
      db
        .select({ un: sql`1` })
        .from(ifraRestrictions)
        .where(and(eq(ifraRestrictions.moleculeId, plantMolecules.moleculeId), eq(ifraRestrictions.restrictionType, type)))
    );
  const aucune = sql`NOT EXISTS (SELECT 1 FROM ${ifraRestrictions} WHERE ${ifraRestrictions.moleculeId} = ${plantMolecules.moleculeId})`;
  const [r] = await db
    .select({
      molecules: count(),
      restreintes: sql<number>`COALESCE(SUM(CASE WHEN ${avec("restricted")} THEN 1 ELSE 0 END), 0)`,
      specifiees: sql<number>`COALESCE(SUM(CASE WHEN ${avec("specification")} THEN 1 ELSE 0 END), 0)`,
      sansRestriction: sql<number>`COALESCE(SUM(CASE WHEN ${aucune} OR ${avec("no_restriction")} THEN 1 ELSE 0 END), 0)`,
    })
    .from(plantMolecules)
    .innerJoin(molecules, eq(plantMolecules.moleculeId, molecules.id))
    .where(eq(plantMolecules.plantId, plantId));
  return {
    molecules: Number(r?.molecules ?? 0),
    restreintes: Number(r?.restreintes ?? 0),
    specifiees: Number(r?.specifiees ?? 0),
    sansRestriction: Number(r?.sansRestriction ?? 0),
  };
}

/** Une variété et sa plante parente (ce que getVarietyWithMolecules lisait avant ses molécules). */
export async function varieteEtPlante(varietyId: number) {
  const db = await base();
  const [ligne] = await db
    .select({ variety: plantVarieties, plant: plants })
    .from(plantVarieties)
    .leftJoin(plants, eq(plantVarieties.plantId, plants.id))
    .where(eq(plantVarieties.id, varietyId));
  return ligne ?? null;
}

/** Une variété, sa plante, et une page des molécules de sa plante. */
export async function varieteAvecMolecules(varietyId: number, page: PageDeCouples) {
  const ligne = await varieteEtPlante(varietyId);
  if (!ligne) return null;
  const plantId = ligne.variety.plantId;
  const molecules = plantId
    ? await moleculesDeLaPlante(plantId, page)
    : toPage([] as Awaited<ReturnType<typeof moleculesDeLaPlante>>["items"], 0, page.limit, decalage(page));
  return { ...ligne, molecules };
}

/**
 * Plafond des liens plante–molécule du graphe plantes–terroirs–molécules
 * (networkGraph.getFilteredNetworkData). 10 000 liens pèsent environ 0,85 Mo ; avant LOTUS, le
 * graphe en portait bien moins (50 molécules, 330 plantes au plus par molécule).
 */
export const LIENS_DU_GRAPHE_MAX = 10_000;

/**
 * Les couples de ces molécules, en une requête : au plus `plafond`, les plus marquants d'abord
 * (signature, puis pourcentage typique), avec le total exact.
 */
export async function liensPlanteMolecule(
  moleculeIds: number[],
  plafond: number = LIENS_DU_GRAPHE_MAX,
  /** Seulement les plantes de cette catégorie (filtre du graphe). */
  categorie?: string,
  /** Sans les plantes masquées (lot N3d, C10). */
  masquer = false
): Promise<{ liens: Array<{ plantId: number; moleculeId: number; percentageTypical: string | null }>; total: number; tronques: boolean }> {
  if (moleculeIds.length === 0) return { liens: [], total: 0, tronques: false };
  const db = await base();
  const condition = and(
    inArray(plantMolecules.moleculeId, moleculeIds),
    categorie ? sql`${plants.category} = ${categorie}` : undefined,
    masquer ? await horsPlantesMasquees(plantMolecules.plantId) : undefined
  );
  const liens = await db
    .select({ plantId: plantMolecules.plantId, moleculeId: plantMolecules.moleculeId, percentageTypical: plantMolecules.percentageTypical })
    .from(plantMolecules)
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(condition)
    .orderBy(...ordreDesCouples, asc(plantMolecules.moleculeId), asc(plantMolecules.plantId))
    .limit(plafond);
  const [{ n }] = await db
    .select({ n: count() })
    .from(plantMolecules)
    .innerJoin(plants, eq(plantMolecules.plantId, plants.id))
    .where(condition);
  const total = Number(n);
  return { liens: liens.map(l => ({ ...l, percentageTypical: l.percentageTypical === null ? null : String(l.percentageTypical) })), total, tronques: liens.length < total };
}

export type { Page };
