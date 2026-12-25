/**
 * Lot R1, partie 4 : les articles atteints par les notes de Ted, pour une fiche plante ou
 * molécule (administration seulement, sourcesTed.enonces.parFiche). Lecture seule.
 *
 * Un énoncé porte sur la fiche par un rapprochement (« Acceptée » : V ; « Candidate » : P ; rien
 * pour « Rejetée ») et s'appuie sur un article, directement (enonce_entree_liens) ou par un
 * document qui l'analyse (enonce_document_liens, document_entree_liens). Les articles sont rangés
 * par nombre d'énoncés, puis par année ; chaque énoncé ouvre sa carte. `enonces` donne en plus tous
 * les énoncés reliés à la fiche, avec ou sans article : le portrait (lot R4) les place tous.
 */
import type { PoolConnection } from "mysql2/promise";
import { fichesMasquees } from "../db/fichesMasquees";
import { comparerNaturel } from "../../shared/ordreNaturel";
import { siglePont } from "../../shared/enonces";

type Ligne = Record<string, any>;

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

export type VoieVersLArticle = { par: "article" } | { par: "document"; id: number; titre: string };

export interface EnoncesParFiche {
  /** Tous les énoncés reliés à la fiche par un pont, avec ou sans article. */
  enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; sigle: "V" | "P" }>;
  articles: Array<{
    id: number;
    titre: string;
    annee: number | null;
    adresse: string;
    masquee: boolean;
    enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; sigle: "V" | "P"; par: VoieVersLArticle[] }>;
  }>;
}

export async function enoncesParFiche(conn: PoolConnection, type: "plante" | "molecule" | "Taxon" | "Molécule" | "Lieu-période", id: number): Promise<EnoncesParFiche> {
  // Les énoncés qui portent sur la fiche, avec le sigle de leur pont le plus fort.
  const sigles = new Map<number, "V" | "P">();
  for (const r of await lignes(
    conn,
    `SELECT objet_id, statut FROM rapprochements_proposes
      WHERE objet_table = 'enonces' AND cible_type = ? AND cible_id = ? AND statut IN ('Acceptée', 'Candidate')`,
    [{ plante: "Taxon", molecule: "Molécule" }[type as string] ?? type, id]
  )) {
    const sigle = siglePont(r.statut);
    if (!sigle) continue;
    const e = Number(r.objet_id);
    if (sigle === "V" || !sigles.has(e)) sigles.set(e, sigle);
  }
  const ids = [...sigles.keys()];
  if (!ids.length) return { enonces: [], articles: [] };
  const enonces = new Map((await lignes(conn, "SELECT id, cle, statut, echelle FROM enonces WHERE id IN (?)", [ids])).map(r => [Number(r.id), r]));
  const relies: EnoncesParFiche["enonces"] = [...enonces.entries()]
    .map(([e, r]) => ({ id: e, cle: String(r.cle), statut: String(r.statut), echelle: (r.echelle ?? null) as string | null, sigle: sigles.get(e)! }))
    .sort((x, y) => comparerNaturel(x.cle, y.cle) || x.id - y.id);

  // Les articles sur lesquels ils s'appuient, et par où.
  const voies = new Map<string, VoieVersLArticle[]>(); // « article:énoncé »
  const ajouter = (article: number, enonce: number, voie: VoieVersLArticle) => {
    const k = `${article}:${enonce}`;
    if (!voies.has(k)) voies.set(k, []);
    const liste = voies.get(k)!;
    if (!liste.some(v => v.par === voie.par && (v.par === "article" || (voie.par === "document" && v.id === voie.id)))) liste.push(voie);
  };
  for (const r of await lignes(conn, "SELECT enonce_id, bibliography_entry_id FROM enonce_entree_liens WHERE enonce_id IN (?)", [ids]))
    ajouter(Number(r.bibliography_entry_id), Number(r.enonce_id), { par: "article" });
  for (const r of await lignes(
    conn,
    `SELECT el.enonce_id, dl.bibliography_entry_id, d.id AS document_id, d.titre
       FROM enonce_document_liens el
       JOIN document_entree_liens dl ON dl.document_id = el.document_id
       JOIN documents_travail d ON d.id = el.document_id
      WHERE el.enonce_id IN (?)
      ORDER BY d.titre, d.id`,
    [ids]
  ))
    ajouter(Number(r.bibliography_entry_id), Number(r.enonce_id), { par: "document", id: Number(r.document_id), titre: String(r.titre) });
  if (!voies.size) return { enonces: relies, articles: [] };

  const idsArticles = [...new Set([...voies.keys()].map(k => Number(k.split(":")[0])))];
  const refs = new Map((await lignes(conn, "SELECT id, title, year FROM bibliography_entries WHERE id IN (?)", [idsArticles])).map(r => [Number(r.id), r]));
  const masquees = await fichesMasquees();

  const articles: EnoncesParFiche["articles"] = [];
  for (const a of idsArticles) {
    const ref = refs.get(a);
    if (!ref) continue;
    const liste = [...voies.entries()]
      .filter(([k]) => Number(k.split(":")[0]) === a)
      .map(([k, par]) => {
        const e = Number(k.split(":")[1]);
        const r = enonces.get(e);
        return r
          ? {
              id: e,
              cle: String(r.cle),
              statut: String(r.statut),
              echelle: (r.echelle ?? null) as string | null,
              sigle: sigles.get(e)!,
              par: par.sort((x, y) => (x.par === y.par ? 0 : x.par === "article" ? -1 : 1)),
            }
          : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((x, y) => comparerNaturel(x.cle, y.cle) || x.id - y.id);
    if (!liste.length) continue;
    articles.push({
      id: a,
      titre: String(ref.title ?? ""),
      annee: ref.year === null || ref.year === undefined ? null : Number(ref.year),
      adresse: `/articles/${a}`,
      masquee: masquees.has(a),
      enonces: liste,
    });
  }
  articles.sort(
    (x, y) =>
      y.enonces.length - x.enonces.length || (x.annee === null ? 1 : 0) - (y.annee === null ? 1 : 0) || (y.annee ?? 0) - (x.annee ?? 0) || x.id - y.id
  );
  return { enonces: relies, articles };
}
