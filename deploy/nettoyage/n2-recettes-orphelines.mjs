#!/usr/bin/env node
/**
 * Lot N2, étape 6 : les lignes de molecules_recettes que le lot N1 a gardées
 * alors que leur molécule n'existe plus (n2-recettes-orphelines.tsv).
 *
 *   node deploy/nettoyage/n2-recettes-orphelines.mjs [--liste|--appliquer] [--json]
 *
 * « rediriger » : les lignes passent à la molécule que leurs notes nomment,
 * après archive ; si la recette porte déjà cette molécule, la ligne existante
 * reste, complétée, et l'orpheline est archivée puis retirée.
 * « archiver puis retirer » : les lignes sont archivées puis retirées.
 * Une molécule « disparue » qui existe, ou une cible absente : signalé, rien
 * d'écrit pour elle. Une transaction par molécule ; relancer ne fait rien.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { traiterReference } from "./fusionner.mjs";
import { absorbeePar, existe, lireOptionsN2, lireTsv } from "./n2-commun.mjs";

export async function executer(conn, { appliquer = false, decisions = {} } = {}) {
  const lignes = decisions.orphelines ?? lireTsv("n2-recettes-orphelines.tsv");
  const sortie = { ecrit: false, aRediriger: 0, aRetirer: 0, conflits: 0, signales: [], molecules: [] };
  for (const l of lignes) {
    const de = Number(l["molecule_id disparue"]);
    const rediriger = l.action === "rediriger";
    const vers = rediriger ? Number(l["molécule cible"]) : null;
    const m = { de, action: l.action, vers, attendues: Number(l.lignes) || null, lignes: 0, redirigees: 0, conflits: 0, retirees: 0, motif: null };
    sortie.molecules.push(m);
    if (!rediriger && l.action !== "archiver puis retirer") m.motif = `action « ${l.action} » inconnue`;
    else if (await existe(conn, "molecules", de)) m.motif = `la molécule ${de} existe : ses lignes ne sont pas orphelines`;
    else if (rediriger && !(await existe(conn, "molecules", vers))) {
      const g = await absorbeePar(conn, "molecules", vers);
      m.motif = `molécule cible ${vers} absente${g !== null ? ` (absorbée par ${g})` : ""}`;
    }
    if (m.motif) {
      sortie.signales.push({ de, motif: m.motif });
      continue;
    }
    const b = await traiterReference(conn, {
      table: "molecules_recettes",
      colonne: "molecule_id",
      cible: "molecules",
      de,
      vers,
      mode: rediriger ? "rediriger" : "retirer",
      appliquer,
      raison: `recette orpheline (lot N2) : ${l.raison || l.action}`,
    });
    Object.assign(m, { lignes: b.lignes, redirigees: b.redirigees, conflits: b.conflits, retirees: b.retirees });
    if (rediriger) sortie.aRediriger += b.lignes;
    else sortie.aRetirer += b.lignes;
    sortie.conflits += b.conflits;
    if (appliquer && b.lignes) sortie.ecrit = true;
  }
  return sortie;
}

export function decrire(r) {
  const out = ["=== Lignes de recettes orphelines (n2-recettes-orphelines.tsv) ==="];
  for (const m of r.molecules) {
    if (m.motif) out.push(`${m.de} : SIGNALÉ — ${m.motif}`);
    else if (m.action === "rediriger")
      out.push(`${m.de} → ${m.vers} : ${m.lignes} lignes${m.attendues !== null ? ` (annexe : ${m.attendues})` : ""} — ${m.redirigees} redirigées, ${m.conflits} en conflit (ligne existante gardée, complétée)`);
    else out.push(`${m.de} : ${m.lignes} lignes${m.attendues !== null ? ` (annexe : ${m.attendues})` : ""} — archivées puis retirées`);
  }
  out.push(`Total : ${r.aRediriger} lignes à rediriger (${r.conflits} en conflit), ${r.aRetirer} à retirer, ${r.signales.length} signalées.`);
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
    return r.signales.length ? 3 : 0;
  } finally {
    await conn.end();
  }
});
