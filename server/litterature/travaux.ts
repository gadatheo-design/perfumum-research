/**
 * Lot L3 : les travaux longs (lecture de LOTUS, application, file) tournent après la réponse de
 * la procédure qui les lance. Leur avancement se lit ici ; leur état durable est dans
 * litterature_lots (une lecture interrompue par un redémarrage se reprend).
 */
import { withMysqlConnection } from "../db/mysqlPool";

export type Avancement = { lotId: number; nature: string; fait: number; total: number; message: string; debut: number; fin: number | null; erreur: string | null };

const avancements = new Map<number, Avancement>();
const enCours = new Set<string>();

export function avancementDe(lotId: number): Avancement | null {
  return avancements.get(lotId) ?? null;
}

export function noterAvancement(lotId: number, nature: string, champs: Partial<Omit<Avancement, "lotId" | "nature">>): void {
  const avant = avancements.get(lotId) ?? { lotId, nature, fait: 0, total: 0, message: "", debut: Date.now(), fin: null, erreur: null };
  avancements.set(lotId, { ...avant, ...champs });
}

/** Un seul travail de chaque sorte à la fois. */
export function reserver(sorte: string): boolean {
  if (enCours.has(sorte)) return false;
  enCours.add(sorte);
  return true;
}

export function liberer(sorte: string): void {
  enCours.delete(sorte);
}

export function estEnCours(sorte: string): boolean {
  return enCours.has(sorte);
}

/** Lance un travail sans l'attendre ; une erreur est notée, jamais perdue en silence. */
export function lancerEnFond(lotId: number, nature: string, travail: () => Promise<unknown>): void {
  void travail().catch(err => {
    noterAvancement(lotId, nature, { fin: Date.now(), erreur: err instanceof Error ? err.message : String(err) });
    console.error(`[litterature] lot ${lotId} (${nature}) :`, err);
  });
}

/**
 * Au démarrage du service (15.12) : un lot encore « en cours » dans litterature_lots ne tourne
 * plus, puisque les travaux de fond vivent dans la mémoire du processus. Il passe « interrompu »,
 * avec la date dans sa note : la page propose alors « Reprendre » (ou « Abandonner »). Un lot que
 * ce processus fait tourner n'est pas touché. Rend les lots marqués ; sans la table (base sans la
 * migration du lot L3), ne fait rien.
 */
export async function marquerLotsInterrompus(maintenant: Date = new Date()): Promise<number[]> {
  const quand = maintenant.toISOString().slice(0, 16).replace("T", " ");
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT id FROM litterature_lots WHERE etat = 'en cours' ORDER BY id");
    const ids = (rows as Array<{ id: number }>).map(r => Number(r.id)).filter(id => {
      const a = avancements.get(id);
      return !a || a.fin !== null;
    });
    for (const id of ids) {
      await conn.query(
        "UPDATE litterature_lots SET etat = 'interrompu', note = CONCAT_WS(' — ', NULLIF(note, ''), ?) WHERE id = ? AND etat = 'en cours'",
        [`Interrompue par un redémarrage du service le ${quand} (UTC)`, id]
      );
    }
    return ids;
  });
}
