/**
 * Citations entre deux fiches de la bibliographie (lot N4a, 1.2 d).
 *
 * Une relation, une table : reference_citations est vidée par deploy/nettoyage/n4-doublons.mjs
 * (deux citations impossibles, posées ensemble le 07.01) et les citations se lisent dans
 * bibliography_cross_citations, la table que remplissent Crossref et OpenAlex. Seules les lignes
 * dont la fiche citée est dans la base (target_id renseigné) sont des citations entre fiches ;
 * « is_cited_by » se lit dans l'autre sens, « co_cited » n'est pas une citation. C'est la même
 * règle que la branche « cite » de la vue relations.
 *
 * Cette table ne porte ni type de citation, ni poids, ni vérification : les réponses les rendent
 * vides (null, false), sans en inventer. Un filtre sur l'un d'eux ne trouve donc rien.
 * Plus aucune écriture : create, update, delete et verify refusent.
 */
import { TRPCError } from "@trpc/server";
import { getDb } from "./core";
import { idsDesFichesMasquees } from "./fichesMasquees";
import { withMysqlConnection } from "./mysqlPool";
import { sqlInt } from "./sqlInt";
import { CITATIONS_ENTRE_FICHES_SQL } from "./verifiableQueries";

export { CITATIONS_ENTRE_FICHES_SQL };

export const CITATIONS_TABLE_ABSORBEE =
  "Les citations entre fiches se lisent dans bibliography_cross_citations (Crossref, OpenAlex) depuis le lot N4 : reference_citations ne reçoit plus rien.";

type Ligne = Record<string, unknown>;

export type FicheCitee = {
  id: number;
  /** Colonnes NOT NULL de bibliography_entries. */
  entryKey: string;
  title: string;
  authors: string | null;
  year: number | null;
  entryType: string | null;
  researchDomain: string | null;
};

export type CitationEntreFiches = {
  id: number;
  citingId: number;
  citedId: number;
  dataSource: string;
  createdAt: Date | null;
  /** Rien de ceci n'est enregistré dans bibliography_cross_citations. */
  citationType: null;
  context: null;
  pageNumber: null;
  notes: null;
  weight: null;
  verified: false;
};

/** Sans base configurée, comme avant le lot N4 : rien à lire (listes vides, graphe vide). */
const sansBase = async () => !(await getDb());

async function lignes(requete: string, params: unknown[] = []): Promise<Ligne[]> {
  if (await sansBase()) return [];
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Ligne[];
  });
}

function citation(l: Ligne): CitationEntreFiches {
  return {
    id: Number(l.id),
    citingId: Number(l.citing_id),
    citedId: Number(l.cited_id),
    dataSource: String(l.data_source ?? ""),
    createdAt: (l.fetched_at as Date | null) ?? null,
    citationType: null,
    context: null,
    pageNumber: null,
    notes: null,
    weight: null,
    verified: false,
  };
}

const COLONNES_FICHE = "id, entry_key, title, authors, year, entry_type, research_domain";

function fiche(l: Ligne): FicheCitee {
  return {
    id: Number(l.id),
    entryKey: String(l.entry_key ?? ""),
    title: String(l.title ?? ""),
    authors: (l.authors as string | null) ?? null,
    year: l.year == null ? null : Number(l.year),
    entryType: (l.entry_type as string | null) ?? null,
    researchDomain: (l.research_domain as string | null) ?? null,
  };
}

async function fichesParId(ids: number[]): Promise<Map<number, FicheCitee>> {
  const uniques = Array.from(new Set(ids.filter(Number.isSafeInteger)));
  if (uniques.length === 0) return new Map();
  const rows = await lignes(`SELECT ${COLONNES_FICHE} FROM bibliography_entries WHERE id IN (?)`, [uniques]);
  return new Map(rows.map(r => [Number(r.id), fiche(r)]));
}

/** Un filtre que la table ne peut pas satisfaire : aucun type, aucun poids, aucune vérification. */
function filtreSansObjet(filters?: { citationType?: string; verified?: boolean; minWeight?: number }): boolean {
  return Boolean(filters?.citationType) || filters?.verified === true || (filters?.minWeight ?? 0) > 1;
}

/** Liste de l'administration (gestionnaire de citations d'une fiche). */
export async function getAllReferenceCitations(filters?: {
  citingId?: number;
  citedId?: number;
  citationType?: string;
  verified?: boolean;
  limit?: number;
  offset?: number;
}) {
  if (filtreSansObjet(filters)) return { citations: [], total: 0 };
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (filters?.citingId) {
    conditions.push("cc.citing_id = ?");
    params.push(filters.citingId);
  }
  if (filters?.citedId) {
    conditions.push("cc.cited_id = ?");
    params.push(filters.citedId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  const limit = sqlInt(filters?.limit ?? 100, { min: 1, max: 1000 });
  const offset = sqlInt(filters?.offset ?? 0, { min: 0, max: 1_000_000 });
  const [compte] = await lignes(`SELECT COUNT(*) AS total FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc ${where}`, params);
  const rows = await lignes(
    `SELECT cc.* FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc ${where} ORDER BY cc.fetched_at DESC, cc.id DESC LIMIT ${limit} OFFSET ${offset}`,
    params
  );
  const citations = rows.map(citation);
  const fiches = await fichesParId(citations.flatMap(c => [c.citingId, c.citedId]));
  return {
    citations: citations.map(c => ({ ...c, citing: fiches.get(c.citingId) ?? null, cited: fiches.get(c.citedId) ?? null })),
    total: Number(compte?.total ?? 0),
  };
}

/** Une citation, pour une procédure publique : rien si l'une des deux fiches est masquée. */
export async function getReferenceCitationById(id: number) {
  const [row] = await lignes(`SELECT cc.* FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc WHERE cc.id = ?`, [id]);
  if (!row) return null;
  const c = citation(row);
  const masquees = new Set(await idsDesFichesMasquees());
  if (masquees.has(c.citingId) || masquees.has(c.citedId)) return null;
  return c;
}

/** Graphe des citations (administration) : les fiches reliées et leurs citations. */
export async function getCitationGraph(filters?: {
  citationType?: string;
  researchDomain?: string;
  minWeight?: number;
  verified?: boolean;
}) {
  if (filtreSansObjet(filters)) return { nodes: [], links: [] };
  const citations = (await lignes(`SELECT cc.* FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc`)).map(citation);
  if (citations.length === 0) return { nodes: [], links: [] };
  const fiches = await fichesParId(citations.flatMap(c => [c.citingId, c.citedId]));
  const retenues = Array.from(fiches.values()).filter(
    f => !filters?.researchDomain || f.researchDomain === filters.researchDomain
  );
  const ids = new Set(retenues.map(f => f.id));
  const liens = citations.filter(c => ids.has(c.citingId) && ids.has(c.citedId));
  const entrants = new Map<number, number>();
  const sortants = new Map<number, number>();
  for (const c of liens) {
    entrants.set(c.citedId, (entrants.get(c.citedId) ?? 0) + 1);
    sortants.set(c.citingId, (sortants.get(c.citingId) ?? 0) + 1);
  }
  return {
    nodes: retenues.map(f => ({ ...f, inDegree: entrants.get(f.id) ?? 0, outDegree: sortants.get(f.id) ?? 0 })),
    links: liens.map(c => ({
      id: c.id,
      source: c.citingId,
      target: c.citedId,
      dataSource: c.dataSource,
      citationType: null,
      weight: null,
      verified: false,
    })),
  };
}

/** Les fiches qui citent une fiche (procédure publique : fiches masquées exclues). */
export async function getCitationsOf(citedId: number) {
  if (await sansBase()) return [];
  const masquees = new Set(await idsDesFichesMasquees());
  if (masquees.has(citedId)) return [];
  const citations = (await lignes(`SELECT cc.* FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc WHERE cc.cited_id = ?`, [citedId]))
    .map(citation)
    .filter(c => !masquees.has(c.citingId));
  const fiches = await fichesParId(citations.map(c => c.citingId));
  return citations
    .filter(c => fiches.has(c.citingId))
    .map(c => ({ ...c, citingReference: fiches.get(c.citingId)! }))
    .sort((x, y) => (y.citingReference.year ?? -Infinity) - (x.citingReference.year ?? -Infinity));
}

/** Les fiches citées par une fiche (procédure publique : fiches masquées exclues). */
export async function getCitedBy(citingId: number) {
  if (await sansBase()) return [];
  const masquees = new Set(await idsDesFichesMasquees());
  if (masquees.has(citingId)) return [];
  const citations = (await lignes(`SELECT cc.* FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc WHERE cc.citing_id = ?`, [citingId]))
    .map(citation)
    .filter(c => !masquees.has(c.citedId));
  const fiches = await fichesParId(citations.map(c => c.citedId));
  return citations
    .filter(c => fiches.has(c.citedId))
    .map(c => ({ ...c, citedReference: fiches.get(c.citedId)! }))
    .sort((x, y) => (y.citedReference.year ?? -Infinity) - (x.citedReference.year ?? -Infinity));
}

function refuser(): never {
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: CITATIONS_TABLE_ABSORBEE });
}

export async function createReferenceCitation(_data: unknown): Promise<never> {
  return refuser();
}
export async function updateReferenceCitation(_id: number, _data: unknown): Promise<never> {
  return refuser();
}
export async function deleteReferenceCitation(_id: number): Promise<never> {
  return refuser();
}
export async function verifyReferenceCitation(_id: number, _userId?: number): Promise<never> {
  return refuser();
}

/** Statistiques du graphe (administration). */
export async function getCitationGraphStats() {
  if (await sansBase()) return null;
  const [totaux] = await lignes(
    `SELECT COUNT(*) AS total, COUNT(DISTINCT cc.citing_id) AS citing, COUNT(DISTINCT cc.cited_id) AS cited
       FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc`
  );
  const total = Number(totaux?.total ?? 0);
  const parSource = await lignes(
    `SELECT cc.data_source AS source, COUNT(*) AS n FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc GROUP BY cc.data_source ORDER BY n DESC`
  );
  const plus = async (colonne: "citing_id" | "cited_id") => {
    const rows = await lignes(
      `SELECT cc.${colonne} AS id, COUNT(*) AS n FROM (${CITATIONS_ENTRE_FICHES_SQL}) cc
        GROUP BY cc.${colonne} ORDER BY n DESC, cc.${colonne} LIMIT 10`
    );
    const fiches = await fichesParId(rows.map(r => Number(r.id)));
    return rows.map(r => ({ id: Number(r.id), count: Number(r.n), reference: fiches.get(Number(r.id)) ?? null }));
  };
  const plusCitees = await plus("cited_id");
  const plusCitantes = await plus("citing_id");
  return {
    totalCitations: total,
    totalCitingReferences: Number(totaux?.citing ?? 0),
    totalCitedReferences: Number(totaux?.cited ?? 0),
    // Aucun type n'est enregistré : une seule ligne « non classé ».
    byType: total > 0 ? [{ type: null, count: total }] : [],
    bySource: parSource.map(r => ({ source: String(r.source ?? ""), count: Number(r.n) })),
    mostCited: plusCitees.map(p => ({ citedId: p.id, count: p.count, reference: p.reference })),
    mostCiting: plusCitantes.map(p => ({ citingId: p.id, count: p.count, reference: p.reference })),
    verifiedCount: 0,
    unverifiedCount: total,
  };
}
