#!/usr/bin/env node
/**
 * Lot N2, étape 4 : les fiches que Ted ne veut plus (n2-suppressions.tsv).
 *
 *   node deploy/nettoyage/n2-suppressions.mjs [--liste|--appliquer] [--json]
 *
 * Une ligne qui n'est qu'un lien (couple plante–molécule, lien d'article,
 * terroir, émission, lecture LOTUS…) est archivée puis retirée ; une fiche à
 * part entière (une matière, une recette, un énoncé…) n'est jamais retirée :
 * sa référence passe sur la fiche de report (identifiant ou clé E01 à E18),
 * ou est vidée s'il n'y en a pas. Puis la fiche est archivée et retirée.
 * Les matières passent avant les plantes : une matière supprimée garde ainsi,
 * dans l'archive, la plante qu'elle désignait. Relancer ne fait rien de plus.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { decrireOperation, supprimer } from "./fusionner.mjs";
import { lireOptionsN2, lireTsv, resoudre } from "./n2-commun.mjs";

const ORDRE_TABLES = ["raw_materials", "recettes", "bibliography_entries", "molecules", "plants"];

export async function executer(conn, { appliquer = false, decisions = {} } = {}) {
  const lignes = [...(decisions.suppressions ?? lireTsv("n2-suppressions.tsv"))].sort(
    (a, b) => ORDRE_TABLES.indexOf(a.table) - ORDRE_TABLES.indexOf(b.table)
  );
  const sortie = { ecrit: false, operations: [] };
  for (const l of lignes) {
    const report = await resoudre(conn, l["report des références"], l.table);
    if (report.motif) {
      sortie.operations.push({ table: l.table, id: Number(l.id), report: null, etat: "refusee", motif: `report : ${report.motif}`, references: [] });
      continue;
    }
    const r = await supprimer(conn, { table: l.table, id: l.id, report: report.id, raison: l.raison || "décision de Ted", appliquer });
    if (report.cle) r.reportCle = report.cle;
    if (r.etat === "faite") sortie.ecrit = true;
    sortie.operations.push(r);
  }
  return sortie;
}

export function decrire(r) {
  const out = ["=== Suppressions (n2-suppressions.tsv) ==="];
  for (const o of r.operations) out.push(...decrireOperation(o).map((l, i) => (i === 0 && o.reportCle ? `${l} (${o.reportCle})` : l)));
  const n = etat => r.operations.filter(o => o.etat === etat).length;
  out.push(`Total : ${r.operations.length} fiches — ${n("faite")} supprimées, ${n("a-faire")} à supprimer, ${n("deja-faite")} déjà supprimées, ${n("refusee")} refusées.`);
  out.push(r.ecrit ? "Écrit : chaque ligne modifiée ou retirée est d'abord archivée (archive_valeurs, origine nettoyage-N2)." : "Rien n'a été écrit (--liste).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.operations.some(x => x.etat === "refusee") ? 3 : 0;
  } finally {
    await conn.end();
  }
});
