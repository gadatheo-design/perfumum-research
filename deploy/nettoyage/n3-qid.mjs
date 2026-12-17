#!/usr/bin/env node
/**
 * Lot N3a, étape 4 : le QID Wikidata va à la fiche d'espèce, plus à la matière.
 *
 *   node deploy/nettoyage/n3-qid.mjs [--liste|--appliquer] [--json]
 *
 * 1. Fiches d'espèce du lot N2 (E01 à E18, clés de deploy/nettoyage/n2/n2-creations.tsv, lues
 *    dans nettoyage_cles) : reçoivent le QID de deploy/nettoyage/n3/n3-qid-verifies.tsv si son
 *    verdict est « ok ». Une clé sans QID « ok », absente de nettoyage_cles, ou dont la fiche porte
 *    déjà un autre QID, est signalée et laissée.
 * 2. Matières rattachées (plante_rattachements, type « matiere_de », origine nettoyage-N2 ou
 *    nettoyage-N3) : si la matière porte le QID de la fiche à laquelle elle est rattachée (après
 *    l'étape 1), il est vidé, avec la raison « QID de l'espèce, portée par la fiche d'espèce
 *    depuis le lot N3 ». Une matière dont le QID diffère, ou dont l'espèce n'a pas de QID, est
 *    signalée et laissée : les QID de produits (« huile essentielle de … ») viendront à la main.
 *
 * Chaque ligne est copiée entière dans archive_valeurs (origine « nettoyage-N3 ») avant d'être
 * changée ; une transaction par fiche. Relancer ne change rien de plus. Conséquence voulue : les
 * lectures LOTUS (par wikidata_qid) ne lisent plus les matières.
 */
import { enTransaction, lancer, lireStructure, ouvrir, q } from "./commun.mjs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { ORIGINE_N3, annexe, ficheDeCle, lireOptionsN2, suivreFusions } from "./n2-commun.mjs";

export const RAISON_ESPECE = "QID vérifié sur Wikidata (n3-qid-verifies.tsv), posé sur la fiche d'espèce (lot N3)";
export const RAISON_MATIERE = "QID de l'espèce, portée par la fiche d'espèce depuis le lot N3";

/** Le QID d'une valeur de wikidata_qid (« Q500 », « q500 », une adresse…), ou "". */
export const qidDe = v => /Q[1-9]\d*/i.exec(String(v ?? ""))?.[0].toUpperCase() ?? "";

/** Copie une ligne entière de `table` dans archive_valeurs, dans la transaction de l'appelant. */
async function archiver(conn, colonnes, table, id, raison) {
  const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine) SELECT ?, id, NULL, ${valeurs}, ?, ? FROM ${q(table)} WHERE id = ?`,
    [table, raison.slice(0, 255), ORIGINE_N3, id]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${r.affectedRows} lignes archivées pour une ; arrêt.`);
}

/** Écrit wikidata_qid si la valeur lue n'a pas changé entre-temps ; archive d'abord. */
async function ecrireQid(conn, colonnes, id, avant, apres, raison) {
  await enTransaction(conn, async c => {
    await archiver(c, colonnes, "plants", id, raison);
    const [r] = await c.query("UPDATE plants SET wikidata_qid = ? WHERE id = ? AND wikidata_qid <=> ?", [apres, id, avant]);
    if (r.affectedRows !== 1) throw new Error(`plants ${id} : wikidata_qid a changé pendant le script ; arrêt (rien d'écrit pour cette fiche).`);
  });
}

export async function executer(conn, { appliquer = false, decisions = {} } = {}) {
  const n3 = annexe("n3");
  const verifies = decisions.qidVerifies ?? n3.qid();
  const cles = decisions.especes ?? annexe("n2").lire(annexe("n2").creations).map(l => l["clé"]);
  const colonnes = (await lireStructure(conn)).get("plants");
  const sortie = { ecrit: false, especes: [], matieres: [], comptes: { aPoser: 0, posees: 0, deja: 0, especesSignalees: 0, aVider: 0, videes: 0, matieresSignalees: 0, sansQid: 0 } };
  const c = sortie.comptes;

  // 1. Les fiches d'espèce du lot N2.
  const qidPrevu = new Map(); // id de la fiche d'espèce → QID qu'elle portera
  for (const cle of cles) {
    const e = { cle, id: null, nom: null, etat: null, qid: null, motif: null };
    sortie.especes.push(e);
    const signaler = motif => Object.assign(e, { etat: "signalee", motif }) && c.especesSignalees++;
    const v = verifies.get(cle);
    const f = await ficheDeCle(conn, cle);
    if (!f) {
      signaler("clé absente de nettoyage_cles (lot N2 pas appliqué ?)");
      continue;
    }
    e.id = await suivreFusions(conn, "plants", f.id);
    const [[p]] = await conn.query("SELECT id, name, latin_name, wikidata_qid FROM plants WHERE id = ?", [e.id]);
    if (!p) {
      signaler(`fiche ${e.id} absente de plants`);
      continue;
    }
    e.nom = p.latin_name || p.name;
    const actuel = qidDe(p.wikidata_qid);
    if (!v || v.verdict !== "ok" || !v.qid) {
      if (actuel) qidPrevu.set(e.id, actuel);
      signaler(v ? `verdict « ${v.verdict} » dans n3-qid-verifies.tsv : laissée${actuel ? ` (porte ${actuel})` : " sans QID"}` : "clé absente de n3-qid-verifies.tsv : laissée");
      continue;
    }
    e.qid = v.qid;
    if (actuel === v.qid) {
      e.etat = "deja";
      c.deja++;
      qidPrevu.set(e.id, actuel);
      continue;
    }
    if (actuel) {
      qidPrevu.set(e.id, actuel);
      signaler(`porte déjà ${actuel}, différent du QID vérifié ${v.qid} : laissée`);
      continue;
    }
    qidPrevu.set(e.id, v.qid);
    if (!appliquer) {
      e.etat = "a-poser";
      c.aPoser++;
      continue;
    }
    await ecrireQid(conn, colonnes, e.id, p.wikidata_qid, v.qid, RAISON_ESPECE);
    e.etat = "posee";
    c.posees++;
    sortie.ecrit = true;
  }

  // 2. Les matières rattachées.
  const [rattachees] = await conn.query(
    `SELECT r.plant_id, r.espece_id, r.origine, p.name, p.wikidata_qid AS qid, e.id AS e_id, e.wikidata_qid AS qid_espece, k.cle
       FROM plante_rattachements r
       JOIN plants p ON p.id = r.plant_id
       LEFT JOIN plants e ON e.id = r.espece_id
       LEFT JOIN nettoyage_cles k ON k.table_nom = 'plants' AND k.ligne_id = r.espece_id
      WHERE r.type = 'matiere_de' AND r.origine IN (?, ?)
      ORDER BY r.plant_id`,
    [ORIGINE_N2, ORIGINE_N3]
  );
  for (const r of rattachees) {
    const m = { plante: Number(r.plant_id), nom: r.name, espece: Number(r.espece_id), cle: r.cle ?? null, origine: r.origine, etat: null, qid: qidDe(r.qid), qidEspece: null, motif: null };
    sortie.matieres.push(m);
    if (!m.qid) {
      m.etat = "sans-qid";
      c.sansQid++;
      continue;
    }
    if (r.e_id === null) {
      Object.assign(m, { etat: "signalee", motif: `fiche d'espèce ${m.espece} absente de plants : laissée` });
      c.matieresSignalees++;
      continue;
    }
    m.qidEspece = qidPrevu.get(m.espece) ?? qidDe(r.qid_espece);
    if (!m.qidEspece) {
      Object.assign(m, { etat: "signalee", motif: `l'espèce n'a pas de QID (aucun QID « ok ») : la matière garde ${m.qid}` });
      c.matieresSignalees++;
      continue;
    }
    if (m.qidEspece !== m.qid) {
      Object.assign(m, { etat: "signalee", motif: `${m.qid} diffère du QID de l'espèce, ${m.qidEspece} : laissé (un QID de produit ?)` });
      c.matieresSignalees++;
      continue;
    }
    if (!appliquer) {
      m.etat = "a-vider";
      c.aVider++;
      continue;
    }
    await ecrireQid(conn, colonnes, m.plante, r.qid, null, RAISON_MATIERE);
    m.etat = "videe";
    c.videes++;
    sortie.ecrit = true;
  }
  return sortie;
}

const espece = m => `${m.cle ? `${m.cle}, ` : ""}plants ${m.espece}`;

export function decrire(r) {
  const c = r.comptes;
  const out = ["=== QID des fiches d'espèce du lot N2 (n3-qid-verifies.tsv) ==="];
  for (const e of r.especes) {
    const nom = `${e.cle}${e.nom ? ` ${e.nom}` : ""}${e.id ? ` (plants ${e.id})` : ""}`;
    if (e.etat === "signalee") out.push(`${nom} : SIGNALÉE — ${e.motif}`);
    else out.push(`${nom} : ${e.etat === "deja" ? "porte déjà" : e.etat === "posee" ? "QID posé :" : "QID à poser :"} ${e.qid}`);
  }
  out.push("=== QID des matières rattachées (plante_rattachements, matiere_de) ===");
  for (const m of r.matieres) {
    if (m.etat === "signalee") out.push(`SIGNALÉE ${m.plante} ${m.nom} → ${espece(m)} : ${m.motif}`);
    else if (m.etat === "a-vider" || m.etat === "videe") out.push(`${m.etat === "videe" ? "vidé" : "à vider"} : ${m.plante} ${m.nom} → ${espece(m)} : ${m.qid}`);
  }
  out.push(
    `Total : fiches d'espèce — ${c.posees} QID posés, ${c.aPoser} à poser, ${c.deja} déjà posés, ${c.especesSignalees} signalées ; ` +
      `matières — ${c.videes} QID vidés, ${c.aVider} à vider, ${c.matieresSignalees} signalées, ${c.sansQid} sans QID.`
  );
  out.push(r.ecrit ? `Écrit : plants.wikidata_qid, chaque ligne archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste).");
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
    return r.comptes.especesSignalees || r.comptes.matieresSignalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
