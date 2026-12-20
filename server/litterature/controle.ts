/**
 * Lot L3, étape 5 : vérifier après coup ce que les méthodes ont posé seules, et pouvoir le défaire.
 *
 * - Contrôle par échantillon : 20 liens automatiques d'une méthode, tirés au hasard parmi ceux
 *   qui ne sont pas encore jugés. Ted juge juste ou faux ; la justesse se calcule par méthode.
 *   Sous 90 % sur au moins 20 jugements, la page propose de passer la méthode en « proposé »
 *   pour ses nouveaux liens (réglage `mode_X`, l'ancienne valeur archivée).
 * - Décision : une proposition (ou un lien automatique) se valide ou se rejette. Valider un
 *   couple de la méthode A crée la ligne de plant_molecules s'il manque.
 * - Retrait : par lot ou par méthode. Un aperçu compte sans rien écrire. Le retrait archive
 *   chaque lien dans archive_valeurs, puis le passe « retiré » ; il n'efface aucun lien. Un couple
 *   de plant_molecules créé par le lot L3 et que plus aucun lien actif ne soutient est archivé,
 *   puis ôté ; un couple qui existait avant n'est jamais touché. Les fiches restent.
 *   Un lien validé par un administrateur n'est pas retiré avec son lot.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "../db/mysqlPool";
import { sqlInt } from "../db/sqlInt";
import { creerLot, finirLot, Journal, lireReglages, METHODES_L3, requete, texte, TITRE_METHODE, type MethodeL3, type ModeMethode } from "./commun";
import { SOURCE_PLANT_MOLECULES } from "./lotusEnMasse";
import { PROVENANCE_DE_L_ECRITURE } from "../../shared/provenance";

export const TAILLE_ECHANTILLON = 20;
export const SEUIL_JUSTESSE = 0.9;
export const MIN_JUGEMENTS = 20;
/** Les statuts qu'un retrait passe « retiré ». Un lien validé ou rejeté par un administrateur reste tel quel. */
const STATUTS_RETIRABLES = ["automatique", "proposé"] as const;
const PAQUET = 500;

type Ligne = Record<string, unknown>;

async function enTransaction<T>(travail: (conn: PoolConnection) => Promise<T>): Promise<T> {
  return withMysqlConnection(async conn => {
    await conn.beginTransaction();
    try {
      const r = await travail(conn);
      await conn.commit();
      return r;
    } catch (err) {
      await conn.rollback();
      throw err;
    }
  });
}

async function archiver(conn: PoolConnection, table: string, ligneId: number | null, cle: string | null, valeurs: Ligne, raison: string): Promise<void> {
  await conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine, import_id) VALUES (?, ?, ?, ?, ?, 'lot L3', NULL)", [
    table,
    ligneId,
    cle,
    JSON.stringify(valeurs),
    raison.slice(0, 255),
  ]);
}

// ─── Noms des entités, pour les pages d'administration ──────────────────────

export async function nomsDesEntites(conn: PoolConnection, liens: Ligne[]): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  const ids = { plante: new Set<number>(), molecule: new Set<number>(), axe: new Set<number>() };
  for (const l of liens) {
    const t = texte(l.entite_type);
    if (t === "couple") {
      ids.plante.add(Number(l.entite_id));
      ids.molecule.add(Number(l.entite_id2));
    } else if (t === "plante" || t === "molecule" || t === "axe") ids[t].add(Number(l.entite_id));
  }
  const lire = async (type: keyof typeof ids, sql: string, nom: (r: Ligne) => string) => {
    const liste = [...ids[type]];
    if (!liste.length) return;
    for (const r of await requete(conn, sql.replace("(?)", `(${liste.map(() => "?").join(", ")})`), liste)) noms.set(`${type}:${r.id}`, nom(r));
  };
  await lire("plante", "SELECT id, name, latin_name FROM plants WHERE id IN (?)", r => texte(r.latin_name) || texte(r.name));
  await lire("molecule", "SELECT id, name FROM molecules WHERE id IN (?)", r => texte(r.name));
  await lire("axe", "SELECT id, code, name FROM research_axes WHERE id IN (?)", r => [texte(r.code), texte(r.name)].filter(Boolean).join(" · "));
  return noms;
}

export function libelleEntite(l: Ligne, noms: Map<string, string>): string {
  const t = texte(l.entite_type);
  if (t === "couple") return `${noms.get(`plante:${l.entite_id}`) ?? `plante ${l.entite_id}`} — ${noms.get(`molecule:${l.entite_id2}`) ?? `molécule ${l.entite_id2}`}`;
  return noms.get(`${t}:${l.entite_id}`) ?? `${t} ${l.entite_id}`;
}

export type LienAJuger = {
  id: number;
  methode: string;
  statut: string;
  relation: string;
  entiteType: string;
  entiteId: number;
  entite: string;
  extrait: string | null;
  position: string | null;
  date: string;
  lotId: number;
  fiche: { id: number; titre: string; annee: number | null; doi: string | null; url: string | null };
};

const versLien = (r: Ligne, noms: Map<string, string>): LienAJuger => ({
  id: Number(r.id),
  methode: texte(r.methode),
  statut: texte(r.statut),
  relation: texte(r.relation),
  entiteType: texte(r.entite_type),
  entiteId: Number(r.entite_id),
  entite: libelleEntite(r, noms),
  extrait: texte(r.extrait) || null,
  position: texte(r.position) || null,
  date: r.cree_le instanceof Date ? r.cree_le.toISOString().slice(0, 10) : texte(r.cree_le).slice(0, 10),
  lotId: Number(r.lot_id),
  fiche: {
    id: Number(r.fiche_id),
    titre: texte(r.title),
    annee: r.year === null || r.year === undefined ? null : Number(r.year),
    doi: texte(r.doi) || null,
    url: texte(r.doi) ? `https://doi.org/${texte(r.doi).replace(/^https?:\/\/(dx\.)?doi\.org\//i, "")}` : texte(r.url) || null,
  },
});

const COLONNES_LIEN = `l.id, l.methode, l.statut, l.relation, l.entite_type, l.entite_id, l.entite_id2, l.extrait, l.position, l.cree_le, l.lot_id, l.motif,
  b.id AS fiche_id, b.title, b.year, b.doi, b.url`;

// ─── Contrôle par échantillon ────────────────────────────────────────────────

export async function tirerEchantillon(methode: MethodeL3, taille = TAILLE_ECHANTILLON): Promise<LienAJuger[]> {
  return withMysqlConnection(async conn => {
    const rows = await requete(
      conn,
      `SELECT ${COLONNES_LIEN}
       FROM litterature_liens l
       JOIN bibliography_entries b ON b.id = l.bibliography_entry_id
       LEFT JOIN litterature_jugements j ON j.lien_id = l.id
       WHERE l.methode = ? AND l.statut = 'automatique' AND j.id IS NULL
       ORDER BY RAND() LIMIT ${sqlInt(taille, { min: 1, max: 100 })}`,
      [methode]
    );
    const noms = await nomsDesEntites(conn, rows);
    return rows.map(r => versLien(r, noms));
  });
}

export async function juger(j: { lienId: number; juste: boolean; note?: string | null }, userId: number | null): Promise<void> {
  await enTransaction(async conn => {
    const [lien] = await requete(conn, "SELECT id, methode, statut FROM litterature_liens WHERE id = ? FOR UPDATE", [j.lienId]);
    if (!lien) throw new Error(`Lien ${j.lienId} introuvable.`);
    if (lien.statut !== "automatique") throw new Error(`Seul un lien automatique se juge dans le contrôle par échantillon (ce lien est « ${lien.statut} »).`);
    const [avant] = await requete(conn, "SELECT * FROM litterature_jugements WHERE lien_id = ? FOR UPDATE", [j.lienId]);
    if (avant) await archiver(conn, "litterature_jugements", j.lienId, `jugement ${avant.id}`, avant, "Jugement refait (contrôle par échantillon)");
    await conn.query(
      `INSERT INTO litterature_jugements (lien_id, methode, juste, note, juge_par) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE juste = VALUES(juste), note = VALUES(note), juge_par = VALUES(juge_par), juge_le = CURRENT_TIMESTAMP`,
      [j.lienId, lien.methode, j.juste ? 1 : 0, j.note?.trim().slice(0, 500) || null, userId]
    );
  });
}

export type JustesseMethode = {
  methode: MethodeL3;
  titre: string;
  mode: ModeMethode;
  liensAutomatiques: number;
  jugements: number;
  justes: number;
  taux: number | null;
  /** Vrai quand la méthode, encore automatique, tombe sous 90 % sur au moins 20 jugements. */
  alerte: boolean;
};

export async function justesse(): Promise<JustesseMethode[]> {
  return withMysqlConnection(async conn => {
    const reglages = await lireReglages(conn);
    const jug = new Map<string, Ligne>();
    for (const r of await requete(conn, "SELECT methode, COUNT(*) AS n, SUM(juste) AS justes FROM litterature_jugements GROUP BY methode")) jug.set(texte(r.methode), r);
    const auto = new Map<string, number>();
    for (const r of await requete(conn, "SELECT methode, COUNT(*) AS n FROM litterature_liens WHERE statut = 'automatique' GROUP BY methode")) auto.set(texte(r.methode), Number(r.n));
    return METHODES_L3.map(methode => {
      const n = Number(jug.get(methode)?.n ?? 0);
      const justes = Number(jug.get(methode)?.justes ?? 0);
      const taux = n ? justes / n : null;
      const mode = reglages.modes[methode];
      return {
        methode,
        titre: TITRE_METHODE[methode],
        mode,
        liensAutomatiques: auto.get(methode) ?? 0,
        jugements: n,
        justes,
        taux,
        alerte: mode === "automatique" && n >= MIN_JUGEMENTS && taux !== null && taux < SEUIL_JUSTESSE,
      };
    });
  });
}

// ─── Couples de plant_molecules ──────────────────────────────────────────────

/**
 * Ôte un couple créé par le lot L3 si plus aucun lien actif (automatique ou validé, hors
 * `sauf`) ne le soutient. La ligne est archivée d'abord. Une ligne dont la source a changé
 * (reprise à la main) n'est pas ôtée.
 */
async function oterCoupleSiOrphelin(
  conn: PoolConnection,
  plantId: number,
  moleculeId: number,
  sauf: number[],
  raison: string,
  ecrire: boolean
): Promise<"ôté" | "gardé"> {
  const autres = await requete(
    conn,
    `SELECT COUNT(*) AS n FROM litterature_liens
     WHERE methode = 'A' AND plant_id = ? AND molecule_id = ? AND statut IN ('automatique', 'validé')${sauf.length ? ` AND id NOT IN (${sauf.map(() => "?").join(", ")})` : ""}`,
    [plantId, moleculeId, ...sauf]
  );
  if (Number(autres[0]?.n) > 0) return "gardé";
  const [ligne] = await requete(conn, "SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [plantId, moleculeId]);
  if (!ligne || texte(ligne.source) !== SOURCE_PLANT_MOLECULES) return "gardé";
  if (ecrire) {
    await archiver(conn, "plant_molecules", null, `${plantId}:${moleculeId}`, ligne, raison);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [plantId, moleculeId]);
  }
  return "ôté";
}

// ─── Décision ────────────────────────────────────────────────────────────────

export async function deciderLien(d: { lienId: number; statut: "validé" | "rejeté"; raison: string }, userId: number | null): Promise<{ statut: string; coupleCree: boolean; coupleOte: boolean }> {
  return enTransaction(async conn => {
    const [lien] = await requete(conn, "SELECT * FROM litterature_liens WHERE id = ? FOR UPDATE", [d.lienId]);
    if (!lien) throw new Error(`Lien ${d.lienId} introuvable.`);
    if (lien.statut === "rejeté" || lien.statut === "retiré") throw new Error(`Ce lien est « ${lien.statut} » : il ne se décide plus.`);
    if (lien.statut === d.statut) return { statut: d.statut, coupleCree: false, coupleOte: false };
    const raison = `Décision : ${d.statut}${d.raison.trim() ? ` (${d.raison.trim()})` : ""}`;
    await archiver(conn, "litterature_liens", Number(lien.id), null, lien, raison);
    let coupleCree = false;
    let coupleOte = false;
    if (lien.methode === "A" && lien.plant_id && lien.molecule_id) {
      const plantId = Number(lien.plant_id);
      const moleculeId = Number(lien.molecule_id);
      if (d.statut === "validé") {
        const [existant] = await requete(conn, "SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ? FOR UPDATE", [plantId, moleculeId]);
        if (!existant) {
          const date = new Date().toISOString().slice(0, 10);
          // Lot N4b : un couple dont le lien est validé par un administrateur porte V.
          await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, notes, provenance) VALUES (?, ?, ?, ?, ?)", [
            plantId,
            moleculeId,
            SOURCE_PLANT_MOLECULES,
            `Créé par la validation d'un lien du lot L3 (lien ${lien.id}, ${date}) : LOTUS par Wikidata, référence ${texte(lien.reference_wikidata) || "—"}.`,
            PROVENANCE_DE_L_ECRITURE.formulaireAdministration,
          ]);
          coupleCree = true;
        } else if (existant.provenance !== undefined && existant.provenance !== "V") {
          // Le couple existait : il devient validé (V), comme le dit la règle de n4-provenance.mjs.
          await archiver(conn, "plant_molecules", null, `${plantId}:${moleculeId}`, existant, `${raison} : couple validé (provenance V)`);
          await conn.query("UPDATE plant_molecules SET provenance = ? WHERE plant_id = ? AND molecule_id = ?", [
            PROVENANCE_DE_L_ECRITURE.formulaireAdministration,
            plantId,
            moleculeId,
          ]);
        }
      } else if (Number(lien.couple_cree) === 1) {
        coupleOte = (await oterCoupleSiOrphelin(conn, plantId, moleculeId, [Number(lien.id)], `Lien ${lien.id} rejeté`, true)) === "ôté";
      }
    }
    await conn.query(
      `UPDATE litterature_liens SET statut = ?, ${coupleCree ? "couple_cree = 1, " : ""}detail = CONCAT(COALESCE(detail, ''), ?), modifie_le = CURRENT_TIMESTAMP, modifie_par = ? WHERE id = ?`,
      [d.statut, `\n${raison}`.slice(0, 500), userId, lien.id]
    );
    return { statut: d.statut, coupleCree, coupleOte };
  });
}

// ─── Retrait ─────────────────────────────────────────────────────────────────

export type CibleRetrait = { lotId?: number; methode?: MethodeL3 };

function filtreCible(c: CibleRetrait): { clause: string; params: unknown[] } {
  if ((c.lotId === undefined) === (c.methode === undefined)) throw new Error("Un retrait vise un lot ou une méthode, l'un des deux.");
  return c.lotId !== undefined ? { clause: "lot_id = ?", params: [c.lotId] } : { clause: "methode = ?", params: [c.methode] };
}

async function liensARetirer(conn: PoolConnection, c: CibleRetrait, verrouiller: boolean): Promise<Ligne[]> {
  const f = filtreCible(c);
  return requete(
    conn,
    `SELECT * FROM litterature_liens WHERE ${f.clause} AND statut IN (${STATUTS_RETIRABLES.map(() => "?").join(", ")}) ORDER BY id${verrouiller ? " FOR UPDATE" : ""}`,
    [...f.params, ...STATUTS_RETIRABLES]
  );
}

async function bilanDesCouples(conn: PoolConnection, liens: Ligne[], raison: string, ecrire: boolean, journal?: Journal) {
  const ids = liens.map(l => Number(l.id));
  let couplesARetirer = 0;
  let couplesGardes = 0;
  const vus = new Set<string>();
  for (const l of liens) {
    if (l.methode !== "A" || Number(l.couple_cree) !== 1 || !l.plant_id || !l.molecule_id) continue;
    const cle = `${l.plant_id}:${l.molecule_id}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const r = await oterCoupleSiOrphelin(conn, Number(l.plant_id), Number(l.molecule_id), ids, raison, ecrire);
    if (r === "ôté") couplesARetirer += 1;
    else couplesGardes += 1;
    await journal?.noter(r === "ôté" ? "couple ôté" : "couple gardé", "plant_molecules", cle, r === "ôté" ? "archivé puis ôté" : "un autre lien le soutient, ou la ligne a été reprise");
  }
  return { couplesARetirer, couplesGardes };
}

export type ApercuRetrait = { liens: number; parMethode: Record<string, number>; parStatut: Record<string, number>; couplesARetirer: number; couplesGardes: number; validesGardes: number };

export async function apercuRetrait(c: CibleRetrait): Promise<ApercuRetrait> {
  return withMysqlConnection(async conn => {
    const liens = await liensARetirer(conn, c, false);
    const parMethode: Record<string, number> = {};
    const parStatut: Record<string, number> = {};
    for (const l of liens) {
      parMethode[texte(l.methode)] = (parMethode[texte(l.methode)] ?? 0) + 1;
      parStatut[texte(l.statut)] = (parStatut[texte(l.statut)] ?? 0) + 1;
    }
    const f = filtreCible(c);
    const [valides] = await requete(conn, `SELECT COUNT(*) AS n FROM litterature_liens WHERE ${f.clause} AND statut = 'validé'`, f.params);
    const couples = await bilanDesCouples(conn, liens, "", false);
    return { liens: liens.length, parMethode, parStatut, ...couples, validesGardes: Number(valides?.n ?? 0) };
  });
}

export async function retirerLiens(c: CibleRetrait, userId: number | null, raison: string): Promise<{ lotId: number; liensRetires: number; couplesRetires: number; couplesGardes: number }> {
  const motif = raison.trim() || "retrait";
  return enTransaction(async conn => {
    const liens = await liensARetirer(conn, c, true);
    const lotId = await creerLot(conn, {
      nature: "retrait",
      methode: c.methode ?? null,
      userId,
      note: `${c.lotId !== undefined ? `Retrait des liens du lot ${c.lotId}` : `Retrait des liens de la méthode ${c.methode}`} : ${motif}`.slice(0, 1000),
    });
    const journal = new Journal(conn, lotId);
    const raisonArchive = `Retrait (lot ${lotId}) : ${motif}`;
    for (let i = 0; i < liens.length; i += PAQUET) {
      const paquet = liens.slice(i, i + PAQUET);
      await conn.query(
        `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine, import_id) VALUES ${paquet.map(() => "('litterature_liens', ?, NULL, ?, ?, 'lot L3', NULL)").join(", ")}`,
        paquet.flatMap(l => [l.id, JSON.stringify(l), raisonArchive.slice(0, 255)])
      );
      const ids = paquet.map(l => Number(l.id));
      await conn.query(
        `UPDATE litterature_liens SET statut = 'retiré', motif = ?, modifie_le = CURRENT_TIMESTAMP, modifie_par = ? WHERE id IN (${ids.map(() => "?").join(", ")})`,
        [`retrait (lot ${lotId})`.slice(0, 100), userId, ...ids]
      );
      await journal.noter("retiré", "liens", `${ids[0]}–${ids[ids.length - 1]}`, `${ids.length} lien(s) archivé(s), puis passé(s) « retiré »`);
    }
    const couples = await bilanDesCouples(conn, liens, raisonArchive, true, journal);
    await journal.vider();
    const comptes = { liens_retires: liens.length, couples_otes: couples.couplesARetirer, couples_gardes: couples.couplesGardes };
    await finirLot(conn, lotId, { etat: "fini", comptes });
    return { lotId, liensRetires: liens.length, couplesRetires: couples.couplesARetirer, couplesGardes: couples.couplesGardes };
  });
}

// ─── Liste des liens, pour l'administration ──────────────────────────────────

export async function listeDesLiens(f: { statut?: string; methode?: string; lotId?: number; page: number }): Promise<{ total: number; page: number; parPage: number; liens: Array<LienAJuger & { motif: string | null }> }> {
  const parPage = 50;
  const conditions: string[] = [];
  const params: unknown[] = [];
  if (f.statut) {
    conditions.push("l.statut = ?");
    params.push(f.statut);
  }
  if (f.methode) {
    conditions.push("l.methode = ?");
    params.push(f.methode);
  }
  if (f.lotId) {
    conditions.push("l.lot_id = ?");
    params.push(f.lotId);
  }
  const where = conditions.length ? `WHERE ${conditions.join(" AND ")}` : "";
  return withMysqlConnection(async conn => {
    const [t] = await requete(conn, `SELECT COUNT(*) AS n FROM litterature_liens l ${where}`, params);
    const rows = await requete(
      conn,
      `SELECT ${COLONNES_LIEN} FROM litterature_liens l JOIN bibliography_entries b ON b.id = l.bibliography_entry_id ${where}
       ORDER BY l.id DESC LIMIT ${sqlInt(parPage, { min: 1, max: 100 })} OFFSET ${sqlInt((f.page - 1) * parPage, { min: 0, max: 10_000_000 })}`,
      params
    );
    const noms = await nomsDesEntites(conn, rows);
    return { total: Number(t?.n ?? 0), page: f.page, parPage, liens: rows.map(r => ({ ...versLien(r, noms), motif: texte(r.motif) || null })) };
  });
}
