/**
 * Lot N3d, C10 : les fiches de plantes masquées (table plantes_masquees, migration
 * 2026-12-19-lot-n3d-categories.sql), sur le modèle de fichesMasquees.ts (lot L2).
 *
 * Une fiche de taxon sans contenu (importée de Wikidata, rang de classification, cultivar vide :
 * deploy/nettoyage/n3-masquer.mjs) ou nommée par un identifiant sans libellé (C6) reste dans la
 * base, mais n'apparaît dans aucune réponse publique : listes, recherches, cartes, réseaux,
 * plantes d'une molécule ou d'un terroir, détail. Les comptes publics ne la comptent pas.
 * L'administration la voit, avec la mention « masquée » (`masqueDeLaPlante`).
 *
 * Différence avec les fiches de la bibliographie : quelque 3 000 fiches. Une requête SQL les exclut
 * par NOT EXISTS sur la table (aucune liste d'identifiants à lier) ; une liste déjà lue se filtre
 * par l'ensemble des identifiants (`plantesMasquees`).
 *
 * Si la table n'existe pas (migration pas encore appliquée), rien n'est masqué : les conditions
 * sont vides et les lectures répondent comme avant. La présence de la table est vérifiée à chaque
 * appel (une requête sans ligne). Toute autre erreur remonte : mieux vaut une page en erreur qu'une
 * fiche masquée affichée.
 */
import { sql, type SQL } from "drizzle-orm";
import type { MySqlColumn } from "drizzle-orm/mysql-core";
import { isAdminAccount } from "../_core/publicView";
import { withMysqlConnection } from "./mysqlPool";

export const TABLE_PLANTES_MASQUEES = "plantes_masquees";

/** La lecture des identifiants masqués (jamais rendus : ils servent à filtrer). */
export const REQUETE_PLANTES_MASQUEES = "SELECT plant_id AS id FROM plantes_masquees";

function tableAbsente(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; cause?: unknown };
  if (e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146) return true;
  return e?.cause ? tableAbsente(e.cause) : false;
}

/** La table plantes_masquees existe-t-elle ? */
export async function plantesMasqueesPresentes(): Promise<boolean> {
  try {
    await withMysqlConnection(conn => conn.query("SELECT 1 FROM plantes_masquees LIMIT 0"));
    return true;
  } catch (error) {
    if (tableAbsente(error)) return false;
    throw error;
  }
}

const COLONNE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/;
function verifierColonne(colonne: string): string {
  if (!COLONNE.test(colonne)) throw new Error(`plantesMasquees : colonne invalide « ${colonne} »`);
  return colonne;
}

/** Le texte de la condition « la plante n'est pas masquée », pour une colonne écrite dans le code. */
function texteHorsMasquees(colonne: string): string {
  return `NOT EXISTS (SELECT 1 FROM plantes_masquees masque_n3d WHERE masque_n3d.plant_id = ${verifierColonne(colonne)})`;
}

/**
 * Condition Drizzle « la plante n'est pas masquée », pour une colonne Drizzle (`plants.id`,
 * `plantMolecules.plantId`…) ou un nom écrit dans le code (« p.id ») ; undefined sans la table (à
 * passer à `and(…)`, qui l'ignore).
 */
export async function horsPlantesMasquees(colonne: MySqlColumn | string): Promise<SQL | undefined> {
  if (!(await plantesMasqueesPresentes())) return undefined;
  if (typeof colonne === "string") return sql.raw(texteHorsMasquees(colonne));
  return sql`NOT EXISTS (SELECT 1 FROM plantes_masquees masque_n3d WHERE masque_n3d.plant_id = ${colonne})`;
}

/** Fragment Drizzle à placer après une condition : « AND NOT EXISTS (…) », vide sans la table. */
export async function etHorsPlantesMasquees(colonne: string): Promise<SQL> {
  return (await plantesMasqueesPresentes()) ? sql.raw(` AND ${texteHorsMasquees(colonne)}`) : sql``;
}

/** Même fragment, en texte, pour mysql2 (`conn.query`) : « AND NOT EXISTS (…) », vide sans la table. */
export async function etHorsPlantesMasqueesTexte(colonne: string): Promise<string> {
  return (await plantesMasqueesPresentes()) ? ` AND ${texteHorsMasquees(colonne)}` : "";
}

/**
 * Une empreinte de la table (nombre, somme des identifiants, dernière date), à mettre dans la clé
 * d'une réponse gardée en cache : masquer ou démasquer une fiche change la clé, la réponse suivante
 * est recalculée. « absente » sans la table.
 */
export async function etatDesMasques(): Promise<string> {
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query(
        "SELECT COUNT(*) AS n, COALESCE(SUM(plant_id), 0) AS somme, MAX(masquee_le) AS dernier FROM plantes_masquees"
      );
      const r = (rows as Array<{ n: unknown; somme: unknown; dernier: unknown }>)[0];
      const dernier = r?.dernier instanceof Date ? r.dernier.getTime() : String(r?.dernier ?? "");
      return `${Number(r?.n ?? 0)}-${String(r?.somme ?? 0)}-${dernier}`;
    });
  } catch (error) {
    if (tableAbsente(error)) return "absente";
    throw error;
  }
}

/** La partie de clé de cache d'un appelant : tout pour un administrateur, l'état des masques sinon. */
export async function cleDesMasquesPour(user: { role?: string | null } | null | undefined): Promise<string> {
  return isAdminAccount(user) ? "admin" : `masques:${await etatDesMasques()}`;
}

/** Les identifiants des plantes masquées ; vide si la table n'existe pas. */
export async function idsDesPlantesMasquees(): Promise<number[]> {
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query(REQUETE_PLANTES_MASQUEES);
      return (rows as Array<{ id: unknown }>).map(r => Number(r.id)).filter(Number.isSafeInteger);
    });
  } catch (error) {
    if (tableAbsente(error)) return [];
    throw error;
  }
}

/** Ensemble des plantes masquées, pour filtrer une liste déjà lue. */
export async function plantesMasquees(): Promise<Set<number>> {
  return new Set(await idsDesPlantesMasquees());
}

/** La ligne de plantes_masquees d'une plante (raison, origine, date), ou null : la mention de l'administration. */
export async function masqueDeLaPlante(id: unknown): Promise<{ raison: string | null; origine: string | null; masqueeLe: Date | string | null } | null> {
  const n = Number(id);
  if (!Number.isSafeInteger(n)) return null;
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query("SELECT raison, origine, masquee_le FROM plantes_masquees WHERE plant_id = ?", [n]);
      const r = (rows as Array<{ raison: string | null; origine: string | null; masquee_le: Date | string | null }>)[0];
      return r ? { raison: r.raison, origine: r.origine, masqueeLe: r.masquee_le } : null;
    });
  } catch (error) {
    if (tableAbsente(error)) return null;
    throw error;
  }
}

export type MasqueDePlante = { raison: string | null; origine: string | null; masqueeLe: Date | string | null };

/** Les lignes de plantes_masquees de ces plantes (la mention de l'administration) ; vide sans la table. */
export async function masquesDesPlantes(ids: number[]): Promise<Map<number, MasqueDePlante>> {
  const liste = ids.map(Number).filter(Number.isSafeInteger);
  if (!liste.length) return new Map();
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query("SELECT plant_id, raison, origine, masquee_le FROM plantes_masquees WHERE plant_id IN (?)", [liste]);
      return new Map(
        (rows as Array<{ plant_id: unknown; raison: string | null; origine: string | null; masquee_le: Date | string | null }>).map(r => [
          Number(r.plant_id),
          { raison: r.raison, origine: r.origine, masqueeLe: r.masquee_le },
        ])
      );
    });
  } catch (error) {
    if (tableAbsente(error)) return new Map();
    throw error;
  }
}

export async function estPlanteMasquee(id: unknown): Promise<boolean> {
  return (await masqueDeLaPlante(id)) !== null;
}

/** Retire d'une liste déjà lue les lignes qui désignent une plante masquée. */
export function sansPlantesMasquees<T>(lignes: T[], masquees: Set<number>, id: (ligne: T) => unknown = l => (l as { id?: unknown }).id): T[] {
  if (!masquees.size) return lignes;
  return lignes.filter(l => !masquees.has(Number(id(l))));
}

type Compte = { role?: string | null } | null | undefined;

/**
 * Masquer pour cet appelant ? Un administrateur voit les fiches masquées, partout (les pages
 * d'administration appellent aussi des procédures publiques) ; tout autre appelant ne les voit pas.
 */
export function masquerPour(user: Compte): boolean {
  return !isAdminAccount(user);
}

/** Les plantes à retirer d'une liste pour cet appelant : aucune pour un administrateur. */
export async function plantesMasqueesPour(user: Compte): Promise<Set<number>> {
  return masquerPour(user) ? plantesMasquees() : new Set();
}

/** La condition « hors plantes masquées » pour cet appelant ; undefined pour un administrateur. */
export async function horsPlantesMasqueesPour(user: Compte, colonne: MySqlColumn | string): Promise<SQL | undefined> {
  return masquerPour(user) ? horsPlantesMasquees(colonne) : undefined;
}

/** Le fragment « AND NOT EXISTS (…) » pour cet appelant ; vide pour un administrateur. */
export async function etHorsPlantesMasqueesPour(user: Compte, colonne: string): Promise<SQL> {
  return masquerPour(user) ? etHorsPlantesMasquees(colonne) : sql``;
}

/** Le même fragment en texte (mysql2) ; vide pour un administrateur. */
export async function etHorsPlantesMasqueesTextePour(user: Compte, colonne: string): Promise<string> {
  return masquerPour(user) ? etHorsPlantesMasqueesTexte(colonne) : "";
}
