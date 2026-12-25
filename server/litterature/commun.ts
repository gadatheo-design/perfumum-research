/**
 * Lot L3 : ce que partagent les liens automatiques de la littérature.
 *
 * Les décisions de Ted (mesure du 12.12, docs/RAPPORT-LOT-L3.md) :
 * - A (LOTUS par Wikidata) : le couple plante–molécule « rapporte la présence » dans l'article de
 *   la référence LOTUS, automatique ;
 * - B (OpenAlex, phrases exactes) et C (annotations Europe PMC) : le lien article ↔ entité,
 *   « mentionne », automatique, avec l'extrait exact ; les autres entités nommées dans l'extrait
 *   sont seulement proposées ;
 * - E (recherche sémantique) : le lien article ↔ axe, « suggestion », automatique ;
 * - D (liens déjà en base) : rien ne change dans ce lot.
 * Un lien repéré dans un texte vaut « mentionne », jamais « démontre ».
 *
 * Chaque méthode a un mode, « automatique » ou « proposé », réglable (contrôle par échantillon) :
 * en « proposé », ses nouveaux liens attendent la décision de Ted.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "../db/mysqlPool";

export const METHODES_L3 = ["A", "B", "C", "E"] as const;
export type MethodeL3 = (typeof METHODES_L3)[number];

export const SOURCE_DE: Record<MethodeL3, string> = { A: "LOTUS", B: "OpenAlex", C: "Europe PMC", E: "OpenAlex" };
export const RELATION_DE: Record<MethodeL3, string> = { A: "rapporte la présence", B: "mentionne", C: "mentionne", E: "suggestion" };
export const TITRE_METHODE: Record<MethodeL3, string> = {
  A: "LOTUS par Wikidata",
  B: "OpenAlex, phrases exactes",
  C: "Annotations Europe PMC",
  E: "Recherche sémantique (suggestion)",
};

export const STATUTS_LIEN = ["automatique", "proposé", "validé", "rejeté", "retiré"] as const;
export type StatutLien = (typeof STATUTS_LIEN)[number];
/** Les statuts qu'une page publique montre. */
export const STATUTS_PUBLICS: readonly StatutLien[] = ["automatique", "validé"];

export type ModeMethode = "automatique" | "proposé";

export const REGLAGES_PAR_DEFAUT = {
  budget_jour_usd: "0.50",
  mode_A: "automatique",
  mode_B: "automatique",
  mode_C: "automatique",
  mode_E: "automatique",
} as const;
export type CleReglage = keyof typeof REGLAGES_PAR_DEFAUT;
export type Reglages = { budgetJourUsd: number; modes: Record<MethodeL3, ModeMethode> };

/** Un appel « par lot de DOI » coûte un crédit d'OpenAlex (0,0001 $) ; une recherche, dix. */
export const COUT_LOT_DOI_USD = 0.0001;
export const COUT_RECHERCHE_USD = 0.001;

/** Les champs d'un article lus pour créer une fiche. */
export const CHAMPS_FICHE = ["id", "doi", "title", "display_name", "publication_year", "primary_location", "open_access", "ids", "authorships"] as const;

export type Ligne = Record<string, unknown>;

export const texte = (v: unknown): string => (v === null || v === undefined ? "" : String(v).trim());
export const entier = (v: unknown): number | null => {
  const n = Number(v);
  return v !== null && v !== undefined && v !== "" && Number.isFinite(n) ? Math.trunc(n) : null;
};

export async function requete(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return Array.isArray(rows) ? (rows as Ligne[]) : [];
}

// ─── Réglages ────────────────────────────────────────────────────────────────

export async function lireReglages(conn: PoolConnection): Promise<Reglages> {
  const valeurs: Record<string, string> = { ...REGLAGES_PAR_DEFAUT };
  for (const row of await requete(conn, "SELECT cle, valeur FROM litterature_reglages")) valeurs[texte(row.cle)] = texte(row.valeur);
  const budget = Number(valeurs.budget_jour_usd);
  const mode = (m: MethodeL3): ModeMethode => (valeurs[`mode_${m}`] === "proposé" ? "proposé" : "automatique");
  return {
    budgetJourUsd: Number.isFinite(budget) && budget >= 0 ? budget : Number(REGLAGES_PAR_DEFAUT.budget_jour_usd),
    modes: { A: mode("A"), B: mode("B"), C: mode("C"), E: mode("E") },
  };
}

/** Change un réglage ; l'ancienne valeur est d'abord copiée dans archive_valeurs. */
export async function ecrireReglage(conn: PoolConnection, cle: CleReglage, valeur: string, userId: number | null, raison: string): Promise<void> {
  const avant = await requete(conn, "SELECT * FROM litterature_reglages WHERE cle = ?", [cle]);
  if (avant[0]) {
    if (texte(avant[0].valeur) === valeur) return;
    await conn.query(
      "INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine, import_id) VALUES ('litterature_reglages', NULL, ?, ?, ?, 'lot L3', NULL)",
      [cle, JSON.stringify(avant[0]), raison.slice(0, 255)]
    );
  }
  await conn.query(
    "INSERT INTO litterature_reglages (cle, valeur, modifie_par) VALUES (?, ?, ?) ON DUPLICATE KEY UPDATE valeur = VALUES(valeur), modifie_par = VALUES(modifie_par), modifie_le = CURRENT_TIMESTAMP",
    [cle, valeur, userId]
  );
}

// ─── Lots et journal ─────────────────────────────────────────────────────────

/** « notice » et « sources » : lot S1, les notices créées pour un énoncé et les PMID lus dans ses sources. */
export type NatureLot = "lotus-lecture" | "lotus-application" | "entite" | "file" | "retrait" | "decision" | "notice" | "sources";

export async function creerLot(
  conn: PoolConnection,
  lot: { nature: NatureLot; methode?: string | null; entiteType?: string | null; entiteId?: number | null; userId: number | null; note?: string | null }
): Promise<number> {
  const [res] = await conn.query(
    "INSERT INTO litterature_lots (nature, methode, entite_type, entite_id, etat, cree_par, note) VALUES (?, ?, ?, ?, 'en cours', ?, ?)",
    [lot.nature, lot.methode ?? null, lot.entiteType ?? null, lot.entiteId ?? null, lot.userId, lot.note ?? null]
  );
  return Number((res as { insertId: number }).insertId);
}

export async function finirLot(
  conn: PoolConnection,
  lotId: number,
  fin: { etat: "fini" | "échec" | "interrompu"; comptes?: Record<string, unknown>; coutUsd?: number; appels?: number; note?: string | null }
): Promise<void> {
  await conn.query(
    "UPDATE litterature_lots SET etat = ?, comptes = ?, cout_usd = ?, appels_openalex = ?, note = COALESCE(?, note), fini_le = CURRENT_TIMESTAMP WHERE id = ?",
    [fin.etat, JSON.stringify(fin.comptes ?? {}), Number((fin.coutUsd ?? 0).toFixed(4)), fin.appels ?? 0, fin.note ?? null, lotId]
  );
}

export type LigneJournal = { action: string; objet: string; cle: string | null; detail: string | null };

/** Le journal d'un lot, écrit par paquets. */
export class Journal {
  private rang = 0;
  private enAttente: LigneJournal[] = [];
  readonly lignes: LigneJournal[] = [];
  constructor(private readonly conn: PoolConnection, private readonly lotId: number, private readonly garderEnMemoire = 200) {}

  async noter(action: string, objet: string, cle: string | null, detail: string | null = null): Promise<void> {
    const ligne = { action, objet, cle: cle?.slice(0, 191) ?? null, detail };
    this.enAttente.push(ligne);
    if (this.lignes.length < this.garderEnMemoire) this.lignes.push(ligne);
    if (this.enAttente.length >= 200) await this.vider();
  }

  async vider(): Promise<void> {
    if (this.enAttente.length === 0) return;
    const lot = this.enAttente;
    this.enAttente = [];
    await this.conn.query(
      `INSERT INTO litterature_lot_journal (lot_id, rang, action, objet, cle, detail) VALUES ${lot.map(() => "(?, ?, ?, ?, ?, ?)").join(", ")}`,
      lot.flatMap(l => [this.lotId, ++this.rang, l.action, l.objet, l.cle, l.detail])
    );
  }
}

/**
 * Les tables du lot L3 existent-elles ? (La migration n'est peut-être pas encore appliquée.)
 * Une requête vide par table, sans lire information_schema (MySQL y lève en interne une erreur
 * d'accès aux tables système, que le test de fumée compte). La lecture publique ne demande que
 * `litterature_liens` : elle ne nomme aucune table réservée.
 */
export async function tablesL3Presentes(tables: readonly string[] = ["litterature_liens", "litterature_lots"]): Promise<boolean> {
  try {
    return await withMysqlConnection(async conn => {
      for (const table of tables) {
        if (!/^litterature_[a-z_]+$/.test(table)) throw new Error(`Table inattendue : ${table}`);
        await conn.query(`SELECT 1 FROM \`${table}\` LIMIT 0`);
      }
      return true;
    });
  } catch (err) {
    if (tableAbsente(err)) return false;
    throw err;
  }
}

function tableAbsente(err: unknown): boolean {
  const e = err as { code?: string; errno?: number; cause?: unknown };
  if (e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146) return true;
  return e?.cause ? tableAbsente(e.cause) : false;
}

export function auteursDe(authorships: unknown): string | null {
  if (!Array.isArray(authorships)) return null;
  const noms = authorships.map(a => texte((a as { author?: { display_name?: unknown } })?.author?.display_name)).filter(Boolean);
  if (noms.length === 0) return null;
  return noms.length > 20 ? `${noms.slice(0, 20).join(", ")}, et al.` : noms.join(", ");
}

export const openalexIdDe = (id: unknown): string => /(W\d+)$/.exec(texte(id))?.[1] ?? "";
