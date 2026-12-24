#!/usr/bin/env node
/**
 * Lot S1 : rétablir les justifications d'énoncés remplacées par un seul caractère.
 *
 *   node deploy/sources/s1-justifications-archivees.mjs              → --liste : n'écrit rien
 *   node deploy/sources/s1-justifications-archivees.mjs --appliquer  → archive la valeur actuelle, puis rétablit
 *
 * Un énoncé est repris si sa justification ne fait qu'un caractère et si l'archive
 * (archive_valeurs) en garde une de plus de 20 caractères : la plus récente. Seule la
 * colonne justification est écrite. Attendu le 20.12 : 9 énoncés.
 */
import { lancer, lireOptions, ouvrir } from "../nettoyage/commun.mjs";

export const ORIGINE = "lot S1 : justifications archivées";
const LONGUEUR_MIN = 20;

/** La justification gardée par une ligne de l'archive, si elle en vaut une. */
function justificationArchivee(valeurs) {
  const v = typeof valeurs === "string" ? JSON.parse(valeurs) : valeurs;
  const j = typeof v?.justification === "string" ? v.justification : "";
  return [...j.trim()].length > LONGUEUR_MIN ? j : null;
}

export async function executer(conn, { appliquer = false } = {}) {
  const [courtes] = await conn.query("SELECT id, cle, statut, justification FROM enonces WHERE CHAR_LENGTH(TRIM(justification)) = 1 ORDER BY id");
  const lignes = [];
  const sansArchive = [];
  for (const e of courtes) {
    const [archives] = await conn.query("SELECT id, valeurs FROM archive_valeurs WHERE table_nom = 'enonces' AND ligne_id = ? ORDER BY id DESC", [e.id]);
    const trouvee = archives.map(a => ({ archiveId: Number(a.id), apres: justificationArchivee(a.valeurs) })).find(a => a.apres !== null);
    if (trouvee) lignes.push({ id: Number(e.id), cle: e.cle, statut: e.statut, avant: e.justification, ...trouvee });
    else sansArchive.push({ id: Number(e.id), cle: e.cle });
  }
  const rapport = { lignes, sansArchive, ecrits: 0 };
  if (!appliquer || !lignes.length) return rapport;

  await conn.beginTransaction();
  try {
    for (const l of lignes) {
      const [[e]] = await conn.query("SELECT * FROM enonces WHERE id = ? FOR UPDATE", [l.id]);
      if (!e || e.justification !== l.avant) continue;
      await conn.query("INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) VALUES ('enonces', ?, ?, ?, ?)", [
        l.id,
        JSON.stringify(e),
        `justification rétablie depuis l'archive n° ${l.archiveId}`,
        ORIGINE,
      ]);
      await conn.query("UPDATE enonces SET justification = ? WHERE id = ?", [l.apres, l.id]);
      rapport.ecrits++;
    }
    await conn.commit();
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
  return rapport;
}

const couper = texte => {
  const t = String(texte).replace(/\s+/g, " ").trim();
  return t.length > 100 ? `${t.slice(0, 100)}…` : t;
};

async function main() {
  const options = lireOptions(process.argv.slice(2), ["--liste", "--appliquer"]);
  if (options.inconnues.length) {
    console.error(`Options inconnues : ${options.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, options);
    console.log(`Justifications à rétablir : ${r.lignes.length}.`);
    for (const l of r.lignes) console.log(`  énoncé ${l.id} · ${l.cle} · ${l.statut} : « ${l.avant} » → « ${couper(l.apres)} »`);
    console.log(`D'un seul caractère, sans texte dans l'archive (laissées) : ${r.sansArchive.length}.`);
    for (const l of r.sansArchive) console.log(`  énoncé ${l.id} · ${l.cle}`);
    console.log(options.appliquer ? `Écrit : ${r.ecrits} justification(s) rétablie(s), chaque ligne archivée d'abord.` : "Rien n'a été écrit (--appliquer pour écrire).");
    return 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
