#!/usr/bin/env node
/**
 * Lot N2, étape 4 : les rattachements de n2-plantes-rattachements.tsv
 * (variétés et matières premières → fiche d'espèce), dans plante_rattachements.
 *
 *   node deploy/nettoyage/n2-rattachements.mjs [--liste|--appliquer] [--json] [--annexe=n3|n4f]
 *
 * La fiche d'espèce peut être une clé E01 à E18 (nettoyage_cles) ; une
 * matière peut se rattacher à une variété. Le script s'arrête sans rien
 * écrire si une fiche citée a été absorbée par une fusion, ou si une clé E
 * manque. Une fiche absente est signalée et sa ligne laissée. Une
 * transaction par rattachement ; relancer ne pose rien de plus.
 *
 * Lot N3 (17.12) : --annexe=n3 lit deploy/nettoyage/n3/n3-rattachements.tsv
 * (clés E19 à E155, ou une fiche d'espèce existante) ; origine « nettoyage-N3 ».
 * Lot N4f (27.12) : --annexe=n4f, un fichier sans ligne (aucune matière à rattacher).
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { absorbeePar, annexe as lireAnnexe, existe, lireOptionsN2, resoudre } from "./n2-commun.mjs";
import { tenirNatureAJour } from "./nature-des-plantes.mjs";

const TYPES = new Set(["variete_de", "matiere_de"]);

export async function executer(conn, { appliquer = false, decisions = {}, annexe = "n2" } = {}) {
  const a = lireAnnexe(annexe);
  const lignes = decisions.rattachements ?? a.lire(a.rattachements);
  const sortie = { ecrit: false, annexe: a.nom, fichier: a.rattachements, origine: a.origine, arrete: false, arrets: [], lignes: lignes.length, aPoser: 0, poses: 0, deja: 0, signales: [], varietes: 0, matieres: 0 };

  // 1. Tout vérifier avant d'écrire.
  const plan = [];
  for (const l of lignes) {
    const plante = await resoudre(conn, l.plante);
    const espece = await resoudre(conn, l["fiche d'espèce"]);
    const signaler = motif => sortie.signales.push({ plante: l.plante, espece: l["fiche d'espèce"], motif });
    if (plante.motif || espece.motif) {
      sortie.arrets.push(`${l.plante} → ${l["fiche d'espèce"]} : ${plante.motif ?? espece.motif}`);
      continue;
    }
    let ok = true;
    for (const [role, f] of [["plante", plante], ["espèce", espece]]) {
      const g = await absorbeePar(conn, "plants", f.id);
      if (g !== null) {
        sortie.arrets.push(`${l.plante} → ${l["fiche d'espèce"]} : la fiche ${role} ${f.id} a été absorbée par ${g} (fusion)`);
        ok = false;
      } else if (!(await existe(conn, "plants", f.id))) {
        signaler(`fiche ${role} ${f.id} absente de plants`);
        ok = false;
      }
    }
    if (!ok) continue;
    if (!TYPES.has(l.type)) {
      signaler(`type « ${l.type} » inconnu`);
      continue;
    }
    if (plante.id === espece.id) {
      signaler("la plante et l'espèce sont la même fiche");
      continue;
    }
    const [[deja]] = await conn.query("SELECT espece_id, type FROM plante_rattachements WHERE plant_id = ?", [plante.id]);
    if (deja) {
      if (Number(deja.espece_id) === espece.id && deja.type === l.type) sortie.deja++;
      else signaler(`déjà rattachée à ${deja.espece_id} (${deja.type}) ; laissée`);
      continue;
    }
    plan.push({ plant_id: plante.id, espece_id: espece.id, type: l.type, raison: `${l.raison || "décision de Ted"} (lot ${a.lot})`, ligne: l });
  }
  if (sortie.arrets.length) {
    sortie.arrete = true;
    return sortie;
  }

  // 2. Poser, une transaction par rattachement.
  for (const p of plan) {
    if (p.type === "variete_de") sortie.varietes++;
    else sortie.matieres++;
    if (!appliquer) {
      sortie.aPoser++;
      continue;
    }
    await enTransaction(conn, async c => {
      await c.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, ?, ?, ?)", [
        p.plant_id,
        p.espece_id,
        p.type,
        p.raison,
        a.origine,
      ]);
      // Lot N4b : la nature des deux fiches suit le rattachement (sans effet avant la migration).
      await tenirNatureAJour(c, [p.plant_id, p.espece_id], { raison: `rattachement ${p.type} : ${p.raison}`, origine: a.origine });
    });
    sortie.poses++;
    sortie.ecrit = true;
  }
  return sortie;
}

export function decrire(r) {
  const out = [`=== Rattachements (${r.fichier ?? "n2-plantes-rattachements.tsv"}) ===`];
  if (r.arrete) {
    out.push("ARRÊT : rien n'a été écrit.");
    for (const a of r.arrets) out.push(`  ${a}`);
    return out.join("\n");
  }
  for (const s of r.signales) out.push(`SIGNALÉ ${s.plante} → ${s.espece} : ${s.motif}`);
  out.push(
    `Total : ${r.lignes} lignes — ${r.poses} posés, ${r.aPoser} à poser (${r.varietes} variétés, ${r.matieres} matières), ${r.deja} déjà posés, ${r.signales.length} signalés.`
  );
  out.push(r.ecrit ? `Écrit : plante_rattachements (origine ${r.origine ?? "nettoyage-N2"}).` : "Rien n'a été écrit (--liste).");
  return out.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2), ["--annexe"]);
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, annexe: o.annexe });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.arrete ? 4 : r.signales.length ? 3 : 0;
  } finally {
    await conn.end();
  }
});
