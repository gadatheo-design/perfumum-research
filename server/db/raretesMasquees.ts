/**
 * Lot N4d : les fiches RAR cachées du site public (table raretes_masquees, migration
 * 2026-12-21-lot-n4d-raretes.sql), sur le modèle de plantesMasquees.ts (lot N3d).
 *
 * L'import des notes de Ted crée des fiches aromatic_rarities dont seuls le nom et les molécules
 * mentionnées sont connus ; elles restent hors de toute réponse publique (« fiche à compléter »)
 * jusqu'à ce que Ted les complète. Un administrateur les voit, avec la mention « Fiche à
 * compléter » (`masqueDeLaRarete`, `masquesDesRaretes`).
 *
 * Seules deux procédures publiques lisent aromatic_rarities (research.getAromaticRarities et
 * research.getAromaticRarityById) : elles passent par ce module. Une nouvelle lecture publique de
 * la table aussi.
 *
 * Si la table n'existe pas (migration pas encore appliquée), rien n'est masqué. Toute autre erreur
 * remonte : mieux vaut une page en erreur qu'une fiche cachée affichée.
 */
import { isAdminAccount } from "../_core/publicView";
import { withMysqlConnection } from "./mysqlPool";

/** La raison écrite par l'import pour une fiche qu'il crée. */
export const RAISON_FICHE_A_COMPLETER = "fiche à compléter";

export type MasqueDeRarete = { raison: string | null; origine: string | null; masqueeLe: Date | string | null };

function tableAbsente(error: unknown): boolean {
  const e = error as { code?: string; errno?: number; cause?: unknown };
  if (e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146) return true;
  return e?.cause ? tableAbsente(e.cause) : false;
}

/** La table raretes_masquees existe-t-elle ? */
export async function raretesMasqueesPresentes(): Promise<boolean> {
  try {
    await withMysqlConnection(conn => conn.query("SELECT 1 FROM raretes_masquees LIMIT 0"));
    return true;
  } catch (error) {
    if (tableAbsente(error)) return false;
    throw error;
  }
}

const COLONNE = /^[A-Za-z_][A-Za-z0-9_]*(\.[A-Za-z_][A-Za-z0-9_]*)?$/;

/**
 * Le fragment « AND NOT EXISTS (…) » qui écarte les fiches cachées, pour une colonne écrite dans
 * le code (« id », « r.id ») ; vide pour un administrateur, ou sans la table.
 */
export async function etHorsRaretesMasqueesPour(user: { role?: string | null } | null | undefined, colonne: string): Promise<string> {
  if (!COLONNE.test(colonne)) throw new Error(`raretesMasquees : colonne invalide « ${colonne} »`);
  if (isAdminAccount(user) || !(await raretesMasqueesPresentes())) return "";
  return ` AND NOT EXISTS (SELECT 1 FROM raretes_masquees masque_n4d WHERE masque_n4d.aromatic_rarity_id = ${colonne})`;
}

/** Les lignes de raretes_masquees de ces fiches (la mention de l'administration) ; vide sans la table. */
export async function masquesDesRaretes(ids: unknown[]): Promise<Map<number, MasqueDeRarete>> {
  const liste = ids.map(Number).filter(Number.isSafeInteger);
  if (!liste.length) return new Map();
  try {
    return await withMysqlConnection(async conn => {
      const [rows] = await conn.query(
        "SELECT aromatic_rarity_id, raison, origine, masquee_le FROM raretes_masquees WHERE aromatic_rarity_id IN (?)",
        [liste]
      );
      return new Map(
        (rows as Array<{ aromatic_rarity_id: unknown; raison: string | null; origine: string | null; masquee_le: Date | string | null }>).map(r => [
          Number(r.aromatic_rarity_id),
          { raison: r.raison, origine: r.origine, masqueeLe: r.masquee_le },
        ])
      );
    });
  } catch (error) {
    if (tableAbsente(error)) return new Map();
    throw error;
  }
}

/** La ligne de raretes_masquees d'une fiche, ou null. */
export async function masqueDeLaRarete(id: unknown): Promise<MasqueDeRarete | null> {
  return (await masquesDesRaretes([id])).get(Number(id)) ?? null;
}
