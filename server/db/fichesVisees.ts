/**
 * Lot X1 : ce qu'est la fiche visée par le pont d'un énoncé, lu sur la fiche elle-même. Pour une fiche
 * plante : plants.nature et plants.material_type, tels quels. Rien n'est déduit du texte de l'énoncé, de
 * la décision sur le pont ni du statut. Lecture seule ; les ponts reçus sont déjà ceux que l'appelant voit.
 */
import type { PoolConnection } from "mysql2/promise";
import { typeDeLaVuePourCible, type FicheVisee } from "../../shared/enonces";

type Pont = { cibleType: string; cibleId: number | null };

export async function lireFichesVisees(conn: PoolConnection, ponts: Pont[]): Promise<(p: Pont) => FicheVisee | null> {
  const ids = [...new Set(ponts.filter(p => p.cibleType === "Taxon" && p.cibleId !== null).map(p => p.cibleId!))];
  const [rows] = ids.length ? await conn.query("SELECT id, nature, material_type FROM plants WHERE id IN (?)", [ids]) : [[]];
  const plantes = new Map((rows as Array<Record<string, any>>).map(r => [Number(r.id), r]));
  return p => {
    const type = typeDeLaVuePourCible(p.cibleType);
    if (!type) return null;
    const r = type === "plante" && p.cibleId !== null ? plantes.get(p.cibleId) : undefined;
    return { type, nature: r?.nature ? String(r.nature) : null, typeDeMatiere: r?.material_type ? String(r.material_type) : null };
  };
}
