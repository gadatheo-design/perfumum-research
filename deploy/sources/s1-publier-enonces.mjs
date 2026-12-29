#!/usr/bin/env node
/**
 * La règle de Ted du 24.12 (lot S1) : les énoncés sont publics, sauf les rejetés. Depuis le lot I1
 * (28.12), elle ne s'applique qu'à un import, après affichage de sa liste.
 *
 *   node deploy/sources/s1-publier-enonces.mjs                          → --liste : une ligne par import, n'écrit rien
 *   node deploy/sources/s1-publier-enonces.mjs --import=12              → la liste de ses énoncés en attente, n'écrit rien
 *   node deploy/sources/s1-publier-enonces.mjs --appliquer --import=12  → montre la liste, archive chaque ligne, publie
 *
 * Après la migration 2026-12-24-lot-s1-enonces.sql. « En attente » : non rejeté, non public, jamais
 * décidé. Un énoncé masqué à la main ou par un paquet (publique = 0, publie_par renseigné) le reste.
 * publie_par = 0 : publié par la règle. L'import d'un énoncé est le dernier qui l'a écrit ; un énoncé
 * sans import ne se publie qu'à la main. Le même geste existe dans /admin/sources/enonces.
 */
import { lancer, lireOptions, ouvrir } from "../nettoyage/commun.mjs";

export const ORIGINE = "lot S1 : règle du 24.12";
/** La même condition que server/sources/publicationEnonces.ts (server/lot-s1.test.ts compare). */
export const CONDITION_DE_LA_REGLE = "statut <> 'Rejetée' AND publique = 0 AND publie_par IS NULL";

const SANS_IMPORT = "--appliquer exige --import=<n> : lire d'abord la liste de cet import (--liste, puis --import=<n>).";
const estUnImport = n => Number.isInteger(n) && n > 0;

export function lireLesOptions(argv) {
  const choix = argv.filter(a => a.startsWith("--import"));
  const options = lireOptions(argv.filter(a => !choix.includes(a)), ["--liste", "--appliquer"]);
  const lu = choix.length === 1 ? /^--import=([1-9]\d{0,9})$/.exec(choix[0]) : null;
  const importId = lu ? Number(lu[1]) : null;
  let erreur = null;
  if (options.inconnues.length) erreur = `Options inconnues : ${options.inconnues.join(" ")}`;
  else if (choix.length && !importId) erreur = `« ${choix.join(" ")} » : attendu un seul numéro d'import, --import=<n>.`;
  else if (options.appliquer && !importId) erreur = SANS_IMPORT;
  return { appliquer: options.appliquer, importId, erreur };
}

/**
 * Sans import, la table ; avec, la liste de ses énoncés en attente. `appliquer` exige l'import, et,
 * si `attendu` est donné, n'écrit que si ce nombre est encore le bon.
 */
export async function executer(conn, { appliquer = false, importId = null, attendu = null } = {}) {
  if (appliquer && !estUnImport(importId)) throw new Error(SANS_IMPORT);
  if (!importId) {
    const [rows] = await conn.query(
      `SELECT c.import_id, c.enonces, c.publics, c.en_attente, i.debut, COALESCE(i.paquet_origine, i.nom_fichier) AS origine
         FROM (SELECT import_id, COUNT(*) AS enonces, SUM(publique = 1) AS publics, SUM(${CONDITION_DE_LA_REGLE}) AS en_attente
                 FROM enonces GROUP BY import_id) c
         LEFT JOIN sources_imports i ON i.id = c.import_id
        ORDER BY c.import_id IS NULL, c.import_id DESC`
    );
    return {
      imports: rows.map(r => ({
        importId: r.import_id == null ? null : Number(r.import_id),
        date: r.debut ?? null,
        origine: r.origine ?? null,
        enonces: Number(r.enonces),
        publics: Number(r.publics ?? 0),
        enAttente: Number(r.en_attente ?? 0),
      })),
      ecrits: 0,
    };
  }

  const lire = async (verrou = "") => (await conn.query(`SELECT * FROM enonces WHERE ${CONDITION_DE_LA_REGLE} AND import_id = ? ORDER BY cle, id${verrou}`, [importId]))[0];
  const resumer = rows => ({
    importId,
    total: rows.length,
    enonces: rows.map(e => ({ id: Number(e.id), cle: e.cle, statut: e.statut, affirmation: String(e.assertion).slice(0, 160) })),
    ecrits: 0,
  });
  if (!appliquer) return resumer(await lire());

  await conn.beginTransaction();
  try {
    const rows = await lire(" FOR UPDATE");
    if (attendu !== null && rows.length !== attendu) {
      throw new Error(`${rows.length} énoncé(s) en attente dans l'import n° ${importId}, et non ${attendu} : relire la liste. Rien n'a été écrit.`);
    }
    for (const e of rows) {
      await conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES ('enonces', ?, ?, ?, ?)", [
        e.id,
        JSON.stringify(e),
        `publié par la règle (tous sauf les rejetés), import n° ${importId}`,
        ORIGINE,
      ]);
    }
    if (rows.length) {
      await conn.query("UPDATE enonces SET publique = 1, publie_le = CURRENT_TIMESTAMP, publie_par = 0 WHERE id IN (?)", [rows.map(e => e.id)]);
    }
    await conn.commit();
    return { ...resumer(rows), ecrits: rows.length };
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}

const jour = d => (d ? new Date(d).toISOString().slice(0, 10) : "—");

async function main() {
  const options = lireLesOptions(process.argv.slice(2));
  if (options.erreur) {
    console.error(options.erreur);
    return 2;
  }
  const conn = await ouvrir();
  try {
    if (!options.importId) {
      const { imports } = await executer(conn);
      console.log("Import | date | énoncés | publics | en attente | origine du paquet");
      for (const i of imports) {
        console.log(`${i.importId ? `n° ${i.importId}` : "sans import"} | ${jour(i.date)} | ${i.enonces} | ${i.publics} | ${i.enAttente} | ${i.origine ?? "—"}`);
      }
      console.log("Rien n'a été écrit. --import=<n> montre la liste d'un import.");
      return 0;
    }
    const liste = await executer(conn, { importId: options.importId });
    console.log(`Import n° ${options.importId} : ${liste.total} énoncé(s) en attente.`);
    for (const e of liste.enonces) console.log(`  ${e.cle} | ${e.statut} | ${e.affirmation}`);
    if (!options.appliquer) {
      console.log(`Rien n'a été écrit (--appliquer --import=${options.importId} pour les publier).`);
      return 0;
    }
    const { ecrits } = await executer(conn, { appliquer: true, importId: options.importId, attendu: liste.total });
    console.log(`Écrit : ${ecrits} énoncé(s) de l'import n° ${options.importId} publié(s), chaque ligne archivée d'abord.`);
    return 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
