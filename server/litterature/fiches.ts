/**
 * Lot L3 : retrouver la fiche d'un article, ou la créer.
 *
 * Une fiche de bibliography_entries existante est reliée, jamais réécrite. Un article dont le DOI
 * manque à la base reçoit une fiche nouvelle, faite des métadonnées d'OpenAlex ; sa provenance
 * (méthode, lot, date, identifiant OpenAlex) est écrite dans litterature_fiches (méthode « S » :
 * créée à la demande de l'administration pour un énoncé, lot S1). Elle est publique : elle n'entre pas dans entrees_notion, qui ne masque que les fiches de l'import des sources de Ted.
 */
import type { PoolConnection } from "mysql2/promise";
import { normalizeDoi, type OpenAlexWork } from "../_core/openalex";
import { auteursDe, entier, openalexIdDe, requete, texte, type Journal, type MethodeL3 } from "./commun";

/** Les fiches qui portent un DOI ou un identifiant Wikidata, par DOI nu et par QID. */
export type IndexDesFiches = { parDoi: Map<string, number>; parQid: Map<string, number> };

export async function indexDesFiches(conn: PoolConnection): Promise<IndexDesFiches> {
  const parDoi = new Map<string, number>();
  const parQid = new Map<string, number>();
  const rows = await requete(
    conn,
    "SELECT id, doi, wikidata_qid FROM bibliography_entries WHERE (doi IS NOT NULL AND doi <> '') OR (wikidata_qid IS NOT NULL AND wikidata_qid <> '') ORDER BY id"
  );
  for (const row of rows) {
    const id = entier(row.id);
    if (id === null) continue;
    const doi = normalizeDoi(texte(row.doi));
    // La plus ancienne fiche d'un DOI écrit deux fois est celle qu'on relie.
    if (doi && !parDoi.has(doi)) parDoi.set(doi, id);
    const qid = /Q[1-9]\d*/i.exec(texte(row.wikidata_qid))?.[0].toUpperCase();
    if (qid && !parQid.has(qid)) parQid.set(qid, id);
  }
  return { parDoi, parQid };
}

const coupe = (valeur: string, longueur: number): string | null => (valeur ? valeur.slice(0, longueur) : null);

/**
 * Crée la fiche d'un article lu dans OpenAlex (ou rend celle qui porte déjà son DOI), et note sa
 * provenance. L'index est mis à jour.
 */
export async function ficheDepuisOpenAlex(
  conn: PoolConnection,
  work: OpenAlexWork,
  contexte: { methode: MethodeL3 | "S"; lotId: number; userId: number | null; index: IndexDesFiches; journal: Journal; date: string }
): Promise<{ id: number; creee: boolean } | null> {
  const doi = normalizeDoi(work.doi ?? work.ids?.doi ?? null);
  const openalexId = openalexIdDe(work.id);
  if (doi && contexte.index.parDoi.has(doi)) return { id: contexte.index.parDoi.get(doi)!, creee: false };
  const titre = texte(work.title ?? work.display_name);
  if (!titre || (!doi && !openalexId)) return null;

  const cle = `l3-${(openalexId || doi!).toLowerCase()}`.slice(0, 100);
  const deja = await requete(conn, "SELECT id FROM bibliography_entries WHERE entry_key = ?", [cle]);
  if (deja[0]) {
    const id = entier(deja[0].id)!;
    if (doi) contexte.index.parDoi.set(doi, id);
    return { id, creee: false };
  }

  const annee = typeof work.publication_year === "number" ? work.publication_year : null;
  const revue = texte(work.primary_location?.source?.display_name);
  const note =
    (contexte.methode === "S"
      ? `Fiche créée par l'administration (lot S1, lot ${contexte.lotId}, ${contexte.date}) pour appuyer un énoncé du projet. `
      : `Fiche créée automatiquement par le lot L3 (méthode ${contexte.methode}, lot ${contexte.lotId}, ${contexte.date}) ` +
        `pour un article trouvé dont le DOI manquait à la base. `) +
    `Métadonnées lues dans OpenAlex${openalexId ? ` (${openalexId})` : ""}.`;
  const [res] = await conn.query(
    `INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, journal, doi, url, notes, added_by)
     VALUES (?, 'article', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      cle,
      titre.slice(0, 500),
      auteursDe(work.authorships),
      annee,
      coupe(revue, 255),
      doi ? doi.slice(0, 100) : null,
      doi ? `https://doi.org/${doi}`.slice(0, 500) : `https://openalex.org/${openalexId}`,
      note,
      contexte.userId,
    ]
  );
  const id = Number((res as { insertId: number }).insertId);
  await conn.query(
    "INSERT INTO litterature_fiches (bibliography_entry_id, methode, lot_id, doi, openalex_id) VALUES (?, ?, ?, ?, ?)",
    [id, contexte.methode, contexte.lotId, doi ? doi.slice(0, 100) : null, openalexId || null]
  );
  if (doi) contexte.index.parDoi.set(doi, id);
  await contexte.journal.noter("créée", "fiche", doi ?? openalexId, `${titre.slice(0, 200)}${annee ? ` (${annee})` : ""} → fiche ${id}`);
  return { id, creee: true };
}
