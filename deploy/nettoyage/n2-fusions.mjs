#!/usr/bin/env node
/**
 * Lot N2, étape 3 : les fusions décidées par Ted (deploy/nettoyage/n2/).
 *
 *   node deploy/nettoyage/n2-fusions.mjs [--famille=molecules|recettes|matieres|articles|plantes] [--liste|--appliquer] [--json]
 *
 * Sans --famille : toutes, dans cet ordre. --liste (par défaut) n'écrit rien :
 * pour chaque couple, les références à rediriger table par table, les lignes
 * en conflit, les champs qui seraient complétés ; puis le total par famille.
 * --appliquer fusionne, une transaction par couple (deploy/nettoyage/fusionner.mjs).
 * Une fiche citée absente (ou déjà absorbée par une autre) : la décision est
 * refusée et signalée, sans rien écrire. Relancer ne fait rien de plus.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { decrireOperation, fusionner } from "./fusionner.mjs";
import { lireOptionsN2, lireTsv } from "./n2-commun.mjs";

export const FAMILLES = {
  molecules: { fichier: "n2-molecules.tsv", table: "molecules" },
  recettes: { fichier: "n2-recettes.tsv", table: "recettes" },
  matieres: { fichier: "n2-matieres.tsv", table: "raw_materials" },
  articles: { fichier: "n2-articles.tsv", table: "bibliography_entries" },
  plantes: { fichier: "n2-plantes-fusions.tsv", table: "plants" },
};
export const ORDRE = ["molecules", "recettes", "matieres", "articles", "plantes"];

/**
 * options : { appliquer, familles?, decisions? } ; `decisions[famille]`
 * remplace le fichier de l'annexe (tests).
 */
export async function executer(conn, { appliquer = false, familles = ORDRE, decisions = {} } = {}) {
  const sortie = { ecrit: false, familles: [] };
  for (const famille of familles) {
    const { fichier, table } = FAMILLES[famille];
    const lignes = decisions[famille] ?? lireTsv(fichier);
    const bilan = { famille, table, couples: lignes.length, faites: 0, dejaFaites: 0, refusees: 0, aFaire: 0, redirigees: 0, conflits: 0, retirees: 0, videes: 0, operations: [] };
    for (const l of lignes) {
      const raison = `${l.raison || "décision de Ted"} (lot N2${l.groupe ? `, ${l.groupe}` : ""})`;
      const r = await fusionner(conn, { table, garde: l.garder, absorbe: l.absorber, raison, appliquer });
      bilan.operations.push(r);
      if (r.etat === "faite") bilan.faites++;
      else if (r.etat === "deja-faite") bilan.dejaFaites++;
      else if (r.etat === "refusee") bilan.refusees++;
      else bilan.aFaire++;
      if (r.sourcesVerifiee) {
        bilan.sources ??= { verifies: 0, dedans: [] };
        bilan.sources.verifies++;
        if (r.liensSources) bilan.sources.dedans.push(r.absorbe);
      }
      for (const b of r.references) {
        bilan.redirigees += b.redirigees;
        bilan.conflits += b.conflits;
        bilan.retirees += b.retirees;
        bilan.videes += b.videes;
      }
    }
    if (bilan.faites) sortie.ecrit = true;
    sortie.familles.push(bilan);
  }
  return sortie;
}

export function decrire(r) {
  const out = [];
  for (const f of r.familles) {
    out.push(`=== ${f.famille} (${f.table}) : ${f.couples} couples ===`);
    for (const o of f.operations) out.push(...decrireOperation(o));
    out.push(
      `Total ${f.famille} : ${f.couples} couples — ${f.faites} faits, ${f.aFaire} à faire, ${f.dejaFaites} déjà faits, ${f.refusees} refusés ; ` +
        `lignes redirigées ${f.redirigees}, en conflit ${f.conflits}, retirées ${f.retirees}, vidées ${f.videes}.`
    );
    if (f.table === "bibliography_entries") {
      const v = f.sources ?? { verifies: 0, dedans: [] };
      out.push(
        v.dedans.length
          ? `bibliography_sources : ${v.dedans.length} des ${v.verifies} articles absorbés vérifiés y figurent (${v.dedans.join(", ")}) ; leurs liens ne sont pas redirigés.`
          : `bibliography_sources : vérifié pour ${v.verifies} articles absorbés, aucun n'y figure.`
      );
    }
    out.push("");
  }
  out.push(r.ecrit ? "Écrit : chaque ligne modifiée ou retirée est d'abord archivée (archive_valeurs, origine nettoyage-N2)." : "Rien n'a été écrit (--liste).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2), ["--famille"]);
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  if (o.famille && !FAMILLES[o.famille]) {
    console.error(`Famille inconnue : ${o.famille} (${ORDRE.join(", ")})`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, familles: o.famille ? [o.famille] : ORDRE });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.familles.some(f => f.refusees) ? 3 : 0;
  } finally {
    await conn.end();
  }
});
