/**
 * Lot L3 : les travaux longs (lecture de LOTUS, application, file) tournent après la réponse de
 * la procédure qui les lance. Leur avancement se lit ici ; leur état durable est dans
 * litterature_lots (une lecture interrompue par un redémarrage se reprend).
 */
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
