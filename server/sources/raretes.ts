/**
 * Lot N4d : les mentions de molécules d'une fiche RAR (rarete_molecules), lues pour
 * l'administration seulement : ce sont des notes de Ted (provenance N), comme les énoncés.
 *
 * Une mention montre la molécule reliée (son nom sur le site) ou, à défaut, le nom écrit dans la
 * note, « à relier ». Sans la table (migration du lot N4d pas jouée), aucune mention.
 */
import type { PoolConnection } from "mysql2/promise";

export type MentionDeRarete = {
  id: number;
  cle: string;
  moleculeId: number | null;
  /** Le nom de la molécule reliée, sur le site ; null si elle n'est pas reliée (ou plus là). */
  moleculeNom: string | null;
  /** Le nom écrit dans la note de Ted. */
  moleculeTexte: string | null;
  marqueurBrut: string | null;
  type: string | null;
  commentaire: string | null;
  aRegarder: string | null;
  etiquettes: unknown;
  provenance: string;
  /** Vrai quand aucune fiche de molécule n'est reliée. */
  aRelier: boolean;
};

export async function mentionsDeLaRarete(conn: PoolConnection, rarityId: string): Promise<MentionDeRarete[]> {
  try {
    const [rows] = await conn.query(
      `SELECT rm.id, rm.cle, rm.molecule_id, m.name AS molecule_nom, rm.molecule_texte, rm.marqueur_brut, rm.type,
              rm.commentaire, rm.a_regarder, rm.etiquettes, CAST(rm.provenance AS CHAR) AS provenance
         FROM rarete_molecules rm
         JOIN aromatic_rarities r ON r.id = rm.aromatic_rarity_id
         LEFT JOIN molecules m ON m.id = rm.molecule_id
        WHERE r.rarity_id = ?
        ORDER BY rm.id`,
      [rarityId]
    );
    return (rows as Array<Record<string, any>>).map(r => {
      const moleculeNom = r.molecule_nom == null ? null : String(r.molecule_nom);
      return {
        id: Number(r.id),
        cle: String(r.cle),
        moleculeId: r.molecule_id == null ? null : Number(r.molecule_id),
        moleculeNom,
        moleculeTexte: r.molecule_texte ?? null,
        marqueurBrut: r.marqueur_brut ?? null,
        type: r.type ?? null,
        commentaire: r.commentaire ?? null,
        aRegarder: r.a_regarder ?? null,
        etiquettes: r.etiquettes ?? null,
        provenance: String(r.provenance),
        aRelier: moleculeNom === null,
      };
    });
  } catch (error) {
    const e = error as { code?: string; errno?: number };
    if (e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146) return [];
    throw error;
  }
}
