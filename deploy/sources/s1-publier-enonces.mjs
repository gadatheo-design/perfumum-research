#!/usr/bin/env node
/**
 * Lot S1 : la règle de Ted du 24.12 — tous les énoncés sont publics, sauf les rejetés.
 *
 *   node deploy/sources/s1-publier-enonces.mjs              → --liste : compte par statut, n'écrit rien
 *   node deploy/sources/s1-publier-enonces.mjs --appliquer  → archive chaque ligne, puis publie
 *
 * Après la migration 2026-12-24-lot-s1-enonces.sql. Un énoncé masqué à la main
 * (publique = 0, publie_par renseigné) le reste. publie_par = 0 : publié par la règle.
 * Relancé, le script ne publie que les énoncés entrés depuis. Le même geste existe
 * dans /admin/sources/enonces (« Appliquer la règle »).
 */
import { lancer, lireOptions, ouvrir } from "../nettoyage/commun.mjs";

export const ORIGINE = "lot S1 : règle du 24.12";
/** La même condition que server/sources/publicationEnonces.ts (server/lot-s1.test.ts compare). */
export const CONDITION_DE_LA_REGLE = "statut <> 'Rejetée' AND publique = 0 AND publie_par IS NULL";

export async function executer(conn, { appliquer = false } = {}) {
  const compter = async condition => {
    const [rows] = await conn.query(`SELECT statut, COUNT(*) AS n FROM enonces WHERE ${condition} GROUP BY statut ORDER BY n DESC, statut`);
    return rows.map(r => ({ statut: r.statut, n: Number(r.n) }));
  };
  const parStatut = await compter(CONDITION_DE_LA_REGLE);
  const rapport = {
    total: parStatut.reduce((s, x) => s + x.n, 0),
    parStatut,
    dejaPublics: await compter("publique = 1"),
    laisses: await compter("publique = 0 AND (statut = 'Rejetée' OR publie_par IS NOT NULL)"),
    ecrits: 0,
  };
  if (!appliquer) return rapport;

  await conn.beginTransaction();
  try {
    const [rows] = await conn.query(`SELECT * FROM enonces WHERE ${CONDITION_DE_LA_REGLE} ORDER BY id FOR UPDATE`);
    for (const e of rows) {
      await conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES ('enonces', ?, ?, 'publié par la règle : tous sauf les rejetés', ?)", [
        e.id,
        JSON.stringify(e),
        ORIGINE,
      ]);
    }
    if (rows.length) {
      await conn.query("UPDATE enonces SET publique = 1, publie_le = CURRENT_TIMESTAMP, publie_par = 0 WHERE id IN (?)", [rows.map(e => e.id)]);
    }
    await conn.commit();
    rapport.ecrits = rows.length;
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
  return rapport;
}

const enListe = comptes => comptes.map(c => `${c.statut} ${c.n}`).join(", ") || "aucun";

async function main() {
  const options = lireOptions(process.argv.slice(2), ["--liste", "--appliquer"]);
  if (options.inconnues.length) {
    console.error(`Options inconnues : ${options.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, options);
    console.log(`Énoncés à publier : ${r.total} (${enListe(r.parStatut)}).`);
    console.log(`Déjà publics avant ce passage : ${enListe(r.dejaPublics)}.`);
    console.log(`Laissés masqués (rejetés, ou masqués à la main) : ${enListe(r.laisses)}.`);
    console.log(options.appliquer ? `Écrit : ${r.ecrits} énoncé(s) publié(s), chaque ligne archivée d'abord.` : "Rien n'a été écrit (--appliquer pour écrire).");
    return 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
