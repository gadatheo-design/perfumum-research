/**
 * Lot L3, étape 3 : la file quotidienne des méthodes B, C et E (et A pour l'entité passée).
 *
 * Une entité par ligne (plante, molécule, axe), dans l'ordre du rang. Deux façons de la remplir :
 * - « consultations » : toutes les entités qui n'y sont pas encore, les plus consultées d'abord
 *   (événements de analytics_events ; seules les molécules y sont comptées aujourd'hui — les pages
 *   plante et axe ne s'y enregistrent pas, elles viennent ensuite, par identifiant) ;
 * - « liste » : une liste donnée par Ted, mise en tête de la file, dans son ordre.
 *
 * Un passage de la file enregistre les candidats d'une entité après l'autre tant que le budget du
 * jour (réglage `budget_jour_usd`, 0,50 $ par défaut) le permet : chaque passage reçoit au plus
 * autant d'appels à OpenAlex que le reste du budget en paie (0,001 $ l'appel au plus), et la file
 * s'arrête quand il en reste moins de trois. Le client OpenAlex garde aussi son propre plafond.
 *
 * Le passage automatique (toutes les heures) n'est actif que si LITTERATURE_FILE_AUTO=1 (règle 3) ;
 * sinon, la page d'administration le lance à la main.
 */
import { getOpenAlexClient } from "../_core/openalex";
import { withMysqlConnection } from "../db/mysqlPool";
import { MAX_APPELS_OPENALEX } from "../bibliographie/pilote";
import type { TypeEntite } from "../bibliographie/dictionnaire";
import { COUT_LOT_DOI_USD, COUT_RECHERCHE_USD, ecrireReglage, entier, lireReglages, requete, tablesL3Presentes, texte } from "./commun";
import { enregistrerCandidats, type OptionsCandidats } from "./candidats";
import { estEnCours, liberer, reserver } from "./travaux";

export const APPELS_MIN_PAR_PASSAGE = 3;
export const INTERVALLE_AUTO_MS = 60 * 60 * 1000;

export type EntiteDeFile = { type: TypeEntite; id: number };

const TABLES: Record<TypeEntite, string> = { plante: "plants", molecule: "molecules", axe: "research_axes" };
const TYPES_ANALYTICS: Record<TypeEntite, string[]> = { plante: ["plant", "plante"], molecule: ["molecule"], axe: ["axis", "axe", "research_axis"] };

/** Minuit UTC du jour : le budget de la file est compté depuis cette heure-là, comme celui d'OpenAlex. */
export function debutDuJour(now: Date): Date {
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

/** Met une liste en tête de la file, dans son ordre ; les autres entités en attente passent après. */
export async function remplirParListe(entites: readonly EntiteDeFile[]): Promise<{ ajoutees: number; deplacees: number }> {
  return withMysqlConnection(async conn => {
    const distinctes = [...new Map(entites.map(e => [`${e.type}:${e.id}`, e])).values()];
    const n = distinctes.length;
    if (n === 0) return { ajoutees: 0, deplacees: 0 };
    await conn.query("UPDATE litterature_file SET rang = rang + ? WHERE etat = 'en attente'", [n]);
    let ajoutees = 0;
    let deplacees = 0;
    for (const [i, e] of distinctes.entries()) {
      const [deja] = await requete(conn, "SELECT id, etat FROM litterature_file WHERE entite_type = ? AND entite_id = ?", [e.type, e.id]);
      if (deja) {
        // Une entité déjà passée est remise en attente : Ted la redemande.
        await conn.query("UPDATE litterature_file SET rang = ?, origine = 'liste', etat = 'en attente', note = NULL WHERE id = ?", [i + 1, deja.id]);
        deplacees += 1;
      } else {
        await conn.query("INSERT INTO litterature_file (entite_type, entite_id, rang, origine) VALUES (?, ?, ?, 'liste')", [e.type, e.id, i + 1]);
        ajoutees += 1;
      }
    }
    return { ajoutees, deplacees };
  });
}

/** Ajoute en fin de file les entités qui n'y sont pas encore, les plus consultées d'abord. */
export async function remplirParConsultations(types: readonly TypeEntite[] = ["axe", "plante", "molecule"]): Promise<{ ajoutees: number }> {
  return withMysqlConnection(async conn => {
    const presentes = new Set((await requete(conn, "SELECT entite_type, entite_id FROM litterature_file")).map(r => `${r.entite_type}:${r.entite_id}`));
    const vues = new Map<string, number>();
    const typesAnalytics = Object.entries(TYPES_ANALYTICS).filter(([t]) => types.includes(t as TypeEntite));
    for (const row of await requete(
      conn,
      `SELECT entity_type, entity_id, COUNT(*) AS n FROM analytics_events WHERE entity_id IS NOT NULL AND entity_type IN (${typesAnalytics.flatMap(([, v]) => v).map(() => "?").join(", ")}) GROUP BY entity_type, entity_id`,
      typesAnalytics.flatMap(([, v]) => v)
    )) {
      const type = typesAnalytics.find(([, v]) => v.includes(texte(row.entity_type)))?.[0];
      if (type) vues.set(`${type}:${row.entity_id}`, (vues.get(`${type}:${row.entity_id}`) ?? 0) + Number(row.n));
    }
    const candidates: Array<EntiteDeFile & { vues: number }> = [];
    for (const type of types) {
      for (const row of await requete(conn, `SELECT id FROM ${TABLES[type]} ORDER BY id`)) {
        const id = entier(row.id);
        if (id === null || presentes.has(`${type}:${id}`)) continue;
        candidates.push({ type, id, vues: vues.get(`${type}:${id}`) ?? 0 });
      }
    }
    candidates.sort((a, b) => b.vues - a.vues || types.indexOf(a.type) - types.indexOf(b.type) || a.id - b.id);
    const [max] = await requete(conn, "SELECT COALESCE(MAX(rang), 0) AS m FROM litterature_file");
    let rang = Number(max?.m ?? 0);
    for (let i = 0; i < candidates.length; i += 500) {
      const paquet = candidates.slice(i, i + 500);
      await conn.query(
        `INSERT INTO litterature_file (entite_type, entite_id, rang, origine, note) VALUES ${paquet.map(() => "(?, ?, ?, 'consultations', ?)").join(", ")}`,
        paquet.flatMap(c => [c.type, c.id, ++rang, c.vues ? `${c.vues} consultations` : null])
      );
    }
    return { ajoutees: candidates.length };
  });
}

/** Ce qui a été dépensé aujourd'hui par la file (lots « file » depuis minuit UTC). */
export async function depenseDuJour(now: Date = new Date()): Promise<number> {
  return withMysqlConnection(async conn => {
    const [row] = await requete(conn, "SELECT COALESCE(SUM(cout_usd), 0) AS s FROM litterature_lots WHERE nature IN ('file', 'sources', 'notice') AND cree_le >= ?", [debutDuJour(now)]);
    return Number(row?.s ?? 0);
  });
}

export type EtatDeLaFile = {
  comptes: Record<string, number>;
  budgetJourUsd: number;
  depenseDuJourUsd: number;
  enCours: boolean;
  automatique: boolean;
  prochaines: Array<{ id: number; type: string; entiteId: number; nom: string; rang: number; origine: string; note: string | null }>;
  dernieres: Array<{ id: number; type: string; entiteId: number; nom: string; etat: string; lotId: number | null; coutUsd: number; traiteLe: string | null; note: string | null }>;
};

async function nomsDe(conn: Parameters<typeof requete>[0], lignes: Array<{ type: string; entiteId: number }>): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  for (const type of ["plante", "molecule", "axe"] as const) {
    const ids = lignes.filter(l => l.type === type).map(l => l.entiteId);
    if (!ids.length) continue;
    const colonnes = type === "plante" ? "id, name, latin_name" : type === "axe" ? "id, name, code" : "id, name";
    for (const r of await requete(conn, `SELECT ${colonnes} FROM ${TABLES[type]} WHERE id IN (${ids.map(() => "?").join(", ")})`, ids)) {
      noms.set(`${type}:${r.id}`, type === "plante" ? texte(r.latin_name) || texte(r.name) : type === "axe" ? `${texte(r.code)} ${texte(r.name)}`.trim() : texte(r.name));
    }
  }
  return noms;
}

export async function etatDeLaFile(now: Date = new Date()): Promise<EtatDeLaFile> {
  return withMysqlConnection(async conn => {
    const reglages = await lireReglages(conn);
    const comptes: Record<string, number> = { "en attente": 0, fait: 0, échec: 0 };
    for (const r of await requete(conn, "SELECT etat, COUNT(*) AS n FROM litterature_file GROUP BY etat")) comptes[texte(r.etat)] = Number(r.n);
    const [depense] = await requete(conn, "SELECT COALESCE(SUM(cout_usd), 0) AS s FROM litterature_lots WHERE nature IN ('file', 'sources', 'notice') AND cree_le >= ?", [debutDuJour(now)]);
    const prochaines = (await requete(conn, "SELECT id, entite_type, entite_id, rang, origine, note FROM litterature_file WHERE etat = 'en attente' ORDER BY rang, id LIMIT 50")).map(r => ({
      id: Number(r.id),
      type: texte(r.entite_type),
      entiteId: Number(r.entite_id),
      nom: "",
      rang: Number(r.rang),
      origine: texte(r.origine),
      note: texte(r.note) || null,
    }));
    const dernieres = (
      await requete(conn, "SELECT id, entite_type, entite_id, etat, lot_id, cout_usd, traite_le, note FROM litterature_file WHERE etat <> 'en attente' ORDER BY traite_le DESC, lot_id DESC, id DESC LIMIT 50")
    ).map(r => ({
      id: Number(r.id),
      type: texte(r.entite_type),
      entiteId: Number(r.entite_id),
      nom: "",
      etat: texte(r.etat),
      lotId: r.lot_id === null ? null : Number(r.lot_id),
      coutUsd: Number(r.cout_usd ?? 0),
      traiteLe: r.traite_le instanceof Date ? r.traite_le.toISOString() : r.traite_le ? texte(r.traite_le) : null,
      note: texte(r.note) || null,
    }));
    const noms = await nomsDe(conn, [...prochaines, ...dernieres]);
    for (const l of [...prochaines, ...dernieres]) l.nom = noms.get(`${l.type}:${l.entiteId}`) ?? `${l.type} ${l.entiteId}`;
    return {
      comptes,
      budgetJourUsd: reglages.budgetJourUsd,
      depenseDuJourUsd: Number(depense?.s ?? 0),
      enCours: estEnCours("file"),
      automatique: fileAutomatiqueDemandee(),
      prochaines,
      dernieres,
    };
  });
}

export type ResultatDeLaFile = { traitees: number; echecs: number; depenseUsd: number; arret: string };

/** Un passage de la file, dans le budget du jour. */
export async function faireTournerLaFile(
  opts: Omit<OptionsCandidats, "nature" | "maxAppelsOpenAlex"> & { maxEntites?: number } = { userId: null }
): Promise<ResultatDeLaFile> {
  if (!reserver("file")) return { traitees: 0, echecs: 0, depenseUsd: 0, arret: "Un passage de la file tourne déjà." };
  const now = () => opts.now?.() ?? new Date();
  const openalex = opts.openalex ?? getOpenAlexClient();
  let traitees = 0;
  let echecs = 0;
  let depenseUsd = 0;
  try {
    for (;;) {
      if (opts.maxEntites !== undefined && traitees + echecs >= opts.maxEntites) return { traitees, echecs, depenseUsd, arret: "Nombre d'entités demandé atteint." };
      const budget = (await withMysqlConnection(conn => lireReglages(conn))).budgetJourUsd;
      const reste = budget - (await depenseDuJour(now()));
      const appels = Math.min(MAX_APPELS_OPENALEX, Math.floor((reste - COUT_LOT_DOI_USD) / COUT_RECHERCHE_USD + 1e-9));
      if (appels < APPELS_MIN_PAR_PASSAGE) return { traitees, echecs, depenseUsd, arret: `Budget du jour atteint (${budget.toFixed(2)} $).` };
      const [suivante] = await withMysqlConnection(conn =>
        requete(conn, "SELECT id, entite_type, entite_id FROM litterature_file WHERE etat = 'en attente' ORDER BY rang, id LIMIT 1")
      );
      if (!suivante) return { traitees, echecs, depenseUsd, arret: "La file est vide." };
      const entite = { type: texte(suivante.entite_type) as TypeEntite, id: Number(suivante.entite_id) };
      try {
        const res = await enregistrerCandidats(entite, { ...opts, openalex, nature: "file", maxAppelsOpenAlex: appels });
        depenseUsd += res.coutUsd;
        traitees += 1;
        await withMysqlConnection(conn =>
          conn.query("UPDATE litterature_file SET etat = 'fait', lot_id = ?, cout_usd = ?, traite_le = CURRENT_TIMESTAMP, note = ? WHERE id = ?", [
            res.lotId,
            Number(res.coutUsd.toFixed(4)),
            `${res.comptes.liens_automatiques ?? 0} automatiques, ${res.comptes.liens_proposes ?? 0} proposés`,
            suivante.id,
          ])
        );
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        // Le budget d'OpenAlex épuisé n'est pas la faute de l'entité : elle reste en attente.
        if (/budget|429|rate.?limit/i.test(message)) return { traitees, echecs, depenseUsd, arret: `OpenAlex refuse : ${message}` };
        echecs += 1;
        await withMysqlConnection(conn =>
          conn.query("UPDATE litterature_file SET etat = 'échec', traite_le = CURRENT_TIMESTAMP, note = ? WHERE id = ?", [message.slice(0, 500), suivante.id])
        );
      }
    }
  } finally {
    liberer("file");
  }
}

export async function changerBudget(valeurUsd: number, userId: number | null): Promise<void> {
  await withMysqlConnection(conn => ecrireReglage(conn, "budget_jour_usd", valeurUsd.toFixed(4), userId, "Budget quotidien de la file changé"));
}

// ─── Le passage automatique ──────────────────────────────────────────────────

export function fileAutomatiqueDemandee(env: NodeJS.ProcessEnv = process.env): boolean {
  return env.LITTERATURE_FILE_AUTO?.trim() === "1";
}

let minuterie: NodeJS.Timeout | null = null;

/** Démarre le passage horaire de la file si LITTERATURE_FILE_AUTO=1 ; sinon ne fait rien. */
export function demarrerFileAutomatique(env: NodeJS.ProcessEnv = process.env): boolean {
  if (!fileAutomatiqueDemandee(env) || minuterie) return false;
  minuterie = setInterval(() => {
    void (async () => {
      if (!(await tablesL3Presentes())) return;
      const res = await faireTournerLaFile({ userId: null });
      if (res.traitees || res.echecs) console.info(`[litterature] file : ${res.traitees} entités, ${res.echecs} échecs, ${res.depenseUsd.toFixed(4)} $ ; ${res.arret}`);
    })().catch(err => console.error("[litterature] file :", err));
  }, INTERVALLE_AUTO_MS);
  minuterie.unref();
  return true;
}

export function arreterFileAutomatique(): void {
  if (minuterie) clearInterval(minuterie);
  minuterie = null;
}
