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
 * 3. Complément du 17.12, pour une matière dont le QID n'est pas celui de son espèce, d'après ce
 *    que désigne ce QID (deploy/nettoyage/n3/n3-qid-natures.tsv, relevé par n3-qid-natures.mjs) :
 *    - il ne désigne pas une plante (pas un taxon, absent de Wikidata, ou taxon d'un autre règne
 *      que Plantae ou Viridiplantae) : il est vidé ;
 *    - l'espèce porte un QID absent de Wikidata (ou qui n'est pas un taxon) et celui de la matière
 *      est une plante dont le P225 est le binôme de l'espèce : il est copié sur l'espèce, puis vidé
 *      sur la matière (540022 et 540033 sur la vraie base) ;
 *    - une autre plante, un taxon de règne inconnu, un QID dont la nature n'est pas relevée :
 *      signalés et laissés.
 *
 * Chaque ligne est copiée entière dans archive_valeurs (origine « nettoyage-N3 ») avant d'être
 * changée ; une transaction par fiche. Relancer ne change rien de plus. Conséquence voulue : les
 * lectures LOTUS (par wikidata_qid) ne lisent plus les matières.
 */
import { enTransaction, lancer, lireStructure, ouvrir, q } from "./commun.mjs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { ORIGINE_N3, annexe, ficheDeCle, lireOptionsN2, suivreFusions } from "./n2-commun.mjs";
import { lireNaturesVersionnees } from "./n3-qid-natures.mjs";
import { normaliser } from "./n3-qid-verifier.mjs";

export const RAISON_ESPECE = "QID vérifié sur Wikidata (n3-qid-verifies.tsv), posé sur la fiche d'espèce (lot N3)";
export const RAISON_MATIERE = "QID de l'espèce, portée par la fiche d'espèce depuis le lot N3";

const absent = n => n.existe.startsWith("non") || n.existe.endsWith("(absent)");
/** Ce que désigne un QID, en quelques mots, d'après n3-qid-natures.tsv. */
export const quoi = n => (absent(n) ? "absent de Wikidata" : `${n.libelle || "sans libellé"} ; ${n.taxon ? `taxon du règne ${n.regne || "inconnu"}` : n.nature || "aucune nature"}`);
/** Un QID qui ne désigne pas une plante : pas un taxon (absent compris), ou un taxon d'un autre règne. */
const pasPlante = n => !n.taxon || (!!n.regne && !n.plante);
/** Le QID d'une espèce à remplacer : absent de Wikidata, ou pas un taxon. */
const qidMort = n => !!n && !n.taxon;
export const raisonPasPlante = n => `QID qui ne désigne pas une plante (${quoi(n)}) : retiré de la matière (lot N3a, complément)`.slice(0, 255);
const raisonCopie = (cp, n) =>
  `QID ${cp.ancien} ${absent(n) ? "absent de Wikidata" : `qui n'est pas un taxon (${quoi(n)})`} : remplacé par ${cp.qid}, copié de la matière ${cp.matiere} (P225 = binôme de l'espèce ; lot N3a, complément)`.slice(0, 255);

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
  const natures = decisions.natures ?? lireNaturesVersionnees();
  const colonnes = (await lireStructure(conn)).get("plants");
  const sortie = {
    ecrit: false,
    especes: [],
    copies: [],
    matieres: [],
    comptes: { aPoser: 0, posees: 0, deja: 0, especesSignalees: 0, aCopier: 0, copiees: 0, copiesSignalees: 0, aVider: 0, videes: 0, pasPlante: 0, matieresSignalees: 0, sansQid: 0 },
  };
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
    `SELECT r.plant_id, r.espece_id, r.origine, p.name, p.wikidata_qid AS qid, e.id AS e_id, e.wikidata_qid AS qid_espece, e.name AS e_nom, e.latin_name AS e_latin, k.cle
       FROM plante_rattachements r
       JOIN plants p ON p.id = r.plant_id
       LEFT JOIN plants e ON e.id = r.espece_id
       LEFT JOIN nettoyage_cles k ON k.table_nom = 'plants' AND k.ligne_id = r.espece_id
      WHERE r.type = 'matiere_de' AND r.origine IN (?, ?)
      ORDER BY r.plant_id`,
    [ORIGINE_N2, ORIGINE_N3]
  );
  // 3 (d'abord). Une espèce au QID mort reçoit celui de sa matière, si son P225 est le binôme de l'espèce.
  const estBinome = (n, r) => n.p225.split(" | ").some(p => p && [r.e_latin, r.e_nom].some(b => b && normaliser(p) === normaliser(b)));
  const copies = new Map(); // id de l'espèce → copie prévue
  for (const r of rattachees) {
    const q = qidDe(r.qid);
    const e = Number(r.espece_id);
    const qe = qidPrevu.get(e) ?? qidDe(r.qid_espece);
    if (!q || r.e_id === null || !qe || qe === q) continue;
    const nm = natures.get(q);
    if (!qidMort(natures.get(qe)) || !nm?.plante || !estBinome(nm, r)) continue;
    const prevue = copies.get(e);
    if (prevue) {
      if (prevue.qid !== q) prevue.conflit = (prevue.conflit ?? [prevue.qid]).concat(q);
      continue;
    }
    copies.set(e, { espece: e, nom: r.e_latin || r.e_nom, ancien: qe, ancienBrut: r.qid_espece, qid: q, matiere: Number(r.plant_id), etat: null, motif: null });
  }
  for (const cp of copies.values()) {
    const sortieCp = { espece: cp.espece, nom: cp.nom, ancien: cp.ancien, qid: cp.qid, matiere: cp.matiere, etat: null, motif: null };
    sortie.copies.push(sortieCp);
    if (cp.conflit) {
      Object.assign(sortieCp, { etat: "signalee", motif: `plusieurs matières proposent un QID : ${cp.conflit.join(", ")} ; laissée` });
      c.copiesSignalees++;
      continue;
    }
    qidPrevu.set(cp.espece, cp.qid);
    if (!appliquer) {
      sortieCp.etat = "a-copier";
      c.aCopier++;
      continue;
    }
    await ecrireQid(conn, colonnes, cp.espece, cp.ancienBrut, cp.qid, raisonCopie(cp, natures.get(cp.ancien)));
    sortieCp.etat = "copiee";
    c.copiees++;
    sortie.ecrit = true;
  }

  for (const r of rattachees) {
    const m = { plante: Number(r.plant_id), nom: r.name, espece: Number(r.espece_id), cle: r.cle ?? null, origine: r.origine, etat: null, pourquoi: null, qid: qidDe(r.qid), qidEspece: null, motif: null };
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
    let raison = RAISON_MATIERE;
    if (m.qidEspece === m.qid) {
      m.pourquoi = copies.get(m.espece)?.matiere === m.plante ? "copie" : "egal";
    } else {
      const base = m.qidEspece
        ? `${m.qid} diffère du QID de l'espèce, ${m.qidEspece} : laissé (un QID de produit ?)`
        : `l'espèce n'a pas de QID (aucun QID « ok ») : la matière garde ${m.qid}`;
      const nm = natures.get(m.qid);
      const signaler = motif => {
        Object.assign(m, { etat: "signalee", motif });
        c.matieresSignalees++;
      };
      if (!nm) {
        signaler(`${base} ; nature inconnue (absent de n3-qid-natures.tsv)`);
        continue;
      }
      if (!pasPlante(nm) && !nm.regne) {
        signaler(`${base} ; ${m.qid} est un taxon (${nm.p225 || nm.libelle}) dont le règne n'est pas connu`);
        continue;
      }
      if (!pasPlante(nm)) {
        const ne = m.qidEspece ? natures.get(m.qidEspece) : null;
        const binome = !m.qidEspece && estBinome(nm, r) ? " ; son P225 est le binôme de l'espèce : le poser sur l'espèce est une décision de Ted" : "";
        const mort = ne && qidMort(ne) ? ` ; ${m.qidEspece}, le QID de l'espèce, est ${quoi(ne)}` : "";
        signaler(`${base} ; ${m.qid} est ${nm.p225 || nm.libelle} (une plante)${binome}${mort}`);
        continue;
      }
      m.pourquoi = "pas-plante";
      m.motif = `${m.qid} ne désigne pas une plante (${quoi(nm)})`;
      raison = raisonPasPlante(nm);
      c.pasPlante++;
    }
    if (!appliquer) {
      m.etat = "a-vider";
      c.aVider++;
      continue;
    }
    await ecrireQid(conn, colonnes, m.plante, r.qid, null, raison);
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
  if (r.copies.length) {
    out.push("=== QID absent de Wikidata sur une fiche d'espèce : remplacé par celui de sa matière (P225 = binôme) ===");
    for (const cp of r.copies) {
      const nom = `plants ${cp.espece}${cp.nom ? ` ${cp.nom}` : ""}`;
      if (cp.etat === "signalee") out.push(`SIGNALÉE ${nom} : ${cp.motif}`);
      else out.push(`${cp.etat === "copiee" ? "copié" : "à copier"} : ${nom} : ${cp.ancien} → ${cp.qid} (de la matière ${cp.matiere})`);
    }
  }
  out.push("=== QID des matières rattachées (plante_rattachements, matiere_de) ===");
  for (const m of r.matieres) {
    if (m.etat === "signalee") out.push(`SIGNALÉE ${m.plante} ${m.nom} → ${espece(m)} : ${m.motif}`);
    else if (m.etat === "a-vider" || m.etat === "videe")
      out.push(`${m.etat === "videe" ? "vidé" : "à vider"} : ${m.plante} ${m.nom} → ${espece(m)} : ${m.qid}${m.pourquoi === "pas-plante" ? ` — ${m.motif}` : m.pourquoi === "copie" ? " — copié sur l'espèce" : ""}`);
  }
  out.push(
    `Total : fiches d'espèce — ${c.posees} QID posés, ${c.aPoser} à poser, ${c.deja} déjà posés, ${c.especesSignalees} signalées ; ` +
      `QID d'espèce remplacés — ${c.copiees} copiés, ${c.aCopier} à copier, ${c.copiesSignalees} signalés ; ` +
      `matières — ${c.videes} QID vidés, ${c.aVider} à vider (dont ${c.pasPlante} qui ne désignent pas une plante), ${c.matieresSignalees} signalées, ${c.sansQid} sans QID.`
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
    return r.comptes.especesSignalees || r.comptes.matieresSignalees || r.comptes.copiesSignalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
