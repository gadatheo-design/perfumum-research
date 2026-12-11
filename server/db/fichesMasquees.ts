/**
 * Fiches masquées de la bibliographie (lot L2, décision de Ted du 11.12).
 *
 * Une fiche de `bibliography_entries` créée par l'import des sources de Ted
 * (`entrees_notion.creee_par_import = 1`) n'apparaît dans aucune réponse
 * publique tant que `entrees_notion.publique = 0`. Une fiche existante,
 * seulement reliée par l'import, n'est jamais masquée.
 *
 * Toute lecture publique qui peut rendre une fiche, ou la compter, passe par
 * ce module. La liste des fiches masquées est relue à chaque appel (quelques
 * centaines d'identifiants au plus) : une publication se voit aussitôt.
 *
 * Si la table `entrees_notion` n'existe pas (migration du lot L2 pas encore
 * appliquée), aucune fiche ne peut être masquée : la liste est vide et les
 * lectures répondent comme avant. Toute autre erreur remonte : mieux vaut une
 * page en erreur qu'une fiche masquée affichée.
 */
import { notInArray, sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { withMysqlConnection } from "./mysqlPool";

function tableAbsente(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; cause?: unknown };
  if (e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146) return true;
  return e?.cause ? tableAbsente(e.cause) : false;
}

/**
 * La seule lecture d'entrees_notion faite pendant une procédure publique : des
 * identifiants, jamais rendus. Le test des champs sensibles la reconnaît à ce
 * texte exact (server/test-support/champs-sensibles.ts, REQUETES_PERMISES).
 */
export const REQUETE_FICHES_MASQUEES =
  "SELECT bibliography_entry_id AS id FROM entrees_notion WHERE creee_par_import = 1 AND publique = 0";

/** Les identifiants des fiches masquées ; vide si la table n'existe pas. */
export async function idsDesFichesMasquees(): Promise<number[]> {
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query(REQUETE_FICHES_MASQUEES);
      return (rows as Array<{ id: unknown }>).map(r => Number(r.id)).filter(Number.isSafeInteger);
    });
  } catch (error) {
    if (tableAbsente(error)) return [];
    throw error;
  }
}

/** Ensemble des fiches masquées, pour filtrer une liste déjà lue. */
export async function fichesMasquees(): Promise<Set<number>> {
  return new Set(await idsDesFichesMasquees());
}

export async function estMasquee(id: unknown): Promise<boolean> {
  const n = Number(id);
  if (!Number.isSafeInteger(n)) return false;
  return (await fichesMasquees()).has(n);
}

/** Condition Drizzle « la colonne n'est pas une fiche masquée », ou undefined s'il n'y en a pas. */
export function horsMasqueesDrizzle(colonne: MySqlColumn, ids: number[]): SQL | undefined {
  return ids.length ? notInArray(colonne, ids) : undefined;
}

/**
 * Fragment `sql` à placer après une condition : « AND <colonne> NOT IN (…) »,
 * vide s'il n'y a rien à masquer. `colonne` est un nom écrit dans le code,
 * jamais une valeur reçue ; les identifiants sont liés en paramètres.
 */
export function etHorsMasquees(colonne: string, ids: number[]): SQL {
  if (!/^[a-z_]+(\.[a-z_]+)?$/.test(colonne)) throw new Error(`fichesMasquees : colonne invalide « ${colonne} »`);
  if (!ids.length) return sql``;
  return sql`AND ${sql.raw(colonne)} NOT IN (${sql.join(
    ids.map(id => sql`${id}`),
    sql`, `
  )})`;
}

/** Même fragment pour mysql2 (`conn.query` / `conn.execute`) : texte et paramètres. */
export function etHorsMasqueesMysql(colonne: string, ids: number[]): { clause: string; params: number[] } {
  if (!/^[a-z_]+(\.[a-z_]+)?$/.test(colonne)) throw new Error(`fichesMasquees : colonne invalide « ${colonne} »`);
  if (!ids.length) return { clause: "", params: [] };
  return { clause: ` AND ${colonne} NOT IN (${ids.map(() => "?").join(", ")})`, params: ids };
}

/** Retire d'une liste déjà lue les lignes qui sont des fiches masquées. */
export function sansMasquees<T>(lignes: T[], masquees: Set<number>, id: (ligne: T) => unknown = l => (l as { id?: unknown }).id): T[] {
  if (!masquees.size) return lignes;
  return lignes.filter(l => !masquees.has(Number(id(l))));
}
