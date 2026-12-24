/**
 * Lot S1 : publier et masquer un énoncé (administration), et le bilan des énoncés.
 *
 * La règle de Ted (24.12) : tout énoncé est public, sauf les rejetés. Trois colonnes d'enonces le
 * disent : publique ; publie_le et publie_par, la date et le compte du dernier geste (0 : la règle).
 * Un énoncé masqué à la main (publique = 0, publie_par renseigné) le reste : ni la règle, ni un
 * changement de statut ne le republient. Chaque écriture archive d'abord la ligne.
 */
import type { PoolConnection } from "mysql2/promise";
import { archiverLigne } from "./import";

export const ORIGINE_PUBLICATION = "administration : publication des énoncés";
/**
 * Les énoncés que la règle publie. Le script deploy/sources/s1-publier-enonces.mjs porte la même
 * condition (server/lot-s1.test.ts compare les deux) ; estPublieParLaRegle (shared/enonces.ts) la redit.
 */
export const CONDITION_DE_LA_REGLE = "statut <> 'Rejetée' AND publique = 0 AND publie_par IS NULL";
/** publie_par d'un énoncé publié par la règle, et non par une personne. */
export const PUBLIE_PAR_LA_REGLE = 0;

export class ConflitDePublication extends Error {}

type Ligne = Record<string, any>;
async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

export async function publierEnonce(conn: PoolConnection, id: number, publique: boolean, userId: number): Promise<boolean> {
  await conn.beginTransaction();
  try {
    const [e] = await lignes(conn, "SELECT id, statut FROM enonces WHERE id = ? FOR UPDATE", [id]);
    if (!e) {
      await conn.rollback();
      return false;
    }
    if (publique && e.statut === "Rejetée") throw new ConflitDePublication("Un énoncé rejeté ne se publie pas : changer d'abord son statut.");
    await archiverLigne(conn, "enonces", id, `${publique ? "publié" : "masqué"} à la main (compte ${userId})`, ORIGINE_PUBLICATION, null);
    await conn.query("UPDATE enonces SET publique = ?, publie_le = CURRENT_TIMESTAMP, publie_par = ? WHERE id = ?", [publique ? 1 : 0, userId, id]);
    await conn.commit();
    return true;
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}

/** Ce que la règle publierait maintenant, par statut. N'écrit rien. */
export async function apercuDeLaRegle(conn: PoolConnection) {
  const parStatut = (
    await lignes(conn, `SELECT statut AS valeur, COUNT(*) AS n FROM enonces WHERE ${CONDITION_DE_LA_REGLE} GROUP BY statut ORDER BY n DESC, valeur`)
  ).map(r => ({ valeur: String(r.valeur), n: Number(r.n) }));
  return { total: parStatut.reduce((s, x) => s + x.n, 0), parStatut };
}

/** Applique la règle, si le nombre d'énoncés est encore celui que l'aperçu a montré. */
export async function appliquerLaRegle(conn: PoolConnection, attendu: number, userId: number): Promise<{ publies: number }> {
  await conn.beginTransaction();
  try {
    const ids = (await lignes(conn, `SELECT id FROM enonces WHERE ${CONDITION_DE_LA_REGLE} ORDER BY id FOR UPDATE`)).map(r => Number(r.id));
    if (ids.length !== attendu) {
      throw new ConflitDePublication(`La règle viserait maintenant ${ids.length} énoncé(s), et non ${attendu} : relire l'aperçu.`);
    }
    for (const id of ids) await archiverLigne(conn, "enonces", id, `règle du 24.12 : publié (compte ${userId})`, ORIGINE_PUBLICATION, null);
    if (ids.length) {
      await conn.query("UPDATE enonces SET publique = 1, publie_le = CURRENT_TIMESTAMP, publie_par = ? WHERE id IN (?)", [PUBLIE_PAR_LA_REGLE, ids]);
    }
    await conn.commit();
    return { publies: ids.length };
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}

/** Les énoncés, par statut et par publication, et ce à quoi ils sont reliés (ponts acceptés, appuis). */
export async function bilanDesEnonces(conn: PoolConnection) {
  const pont = (types: string) =>
    `EXISTS (SELECT 1 FROM rapprochements_proposes r WHERE r.objet_table = 'enonces' AND r.objet_id = e.id AND r.statut = 'Acceptée'${types ? ` AND r.cible_type IN (${types})` : ""})`;
  const notice = "EXISTS (SELECT 1 FROM enonce_entree_liens l WHERE l.enonce_id = e.id)";
  const document = "EXISTS (SELECT 1 FROM enonce_document_liens d WHERE d.enonce_id = e.id)";
  const [t] = await lignes(
    conn,
    `SELECT COUNT(*) AS total, SUM(e.publique = 1) AS publics,
            SUM(${pont("'Taxon', 'Molécule'")}) AS fiches,
            SUM(${pont("'Axe', 'Thème'")}) AS axes,
            SUM(${notice}) AS notices,
            SUM(NOT ${pont("")} AND NOT ${notice} AND NOT ${document}) AS sans_lien,
            SUM(CHAR_LENGTH(TRIM(e.justification)) = 1) AS courtes
       FROM enonces e`
  );
  const n = (v: unknown) => Number(v ?? 0);
  return {
    total: n(t.total),
    publics: n(t.publics),
    parStatut: (
      await lignes(conn, "SELECT statut, SUM(publique = 1) AS publics, SUM(publique = 0) AS masques FROM enonces GROUP BY statut ORDER BY COUNT(*) DESC, statut")
    ).map(r => ({ statut: String(r.statut), publics: n(r.publics), masques: n(r.masques) })),
    relies: { plantesOuMolecules: n(t.fiches), axesOuThemes: n(t.axes), notices: n(t.notices) },
    /** Ni pont accepté, ni notice, ni document de travail. */
    sansLien: n(t.sans_lien),
    /** Justifications d'un seul caractère : voir deploy/sources/s1-justifications-archivees.mjs. */
    justificationsCourtes: n(t.courtes),
  };
}
export type BilanDesEnonces = Awaited<ReturnType<typeof bilanDesEnonces>>;
