#!/usr/bin/env node
/**
 * Lot N3b, D : ce que le lot N3a laisse derrière lui (contrôle 61 du 18.12).
 *
 *   node deploy/nettoyage/n3-restes.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/n3-restes-verifies.tsv (n3-restes.tsv de Ted, avec la valeur retenue et
 * sa preuve, écrit par n3b-verifier.mjs --partie=restes d'après Wikidata). Une ligne par action :
 * - « vider » : le QID de la fiche est vidé s'il est encore la valeur relevée ;
 * - « poser après P225 » : le QID retenu est posé sur la fiche si elle porte encore la valeur
 *   relevée (ou rien), si son nom latin est le P225 de ce QID (sans l'auteur du nom, depuis le lot
 *   N3e : « Cannabis sativa L. » = « Cannabis sativa », memeTaxon), et si elle n'est pas une matière
 *   rattachée (plante_rattachements, matiere_de : règle du lot N3a) ; une clé E entre parenthèses
 *   doit désigner la fiche (nettoyage_cles) ;
 * - « vider la cible » : la cible de ce QID doit être vide dans n2-lotus-cibles.tsv (le fichier
 *   versionné, mis à jour par ce lot) ; puis la base dit ce que LOTUS a lu et posé sous ce QID
 *   (litterature_lotus_lectures, litterature_lotus_enonces, litterature_liens, plant_molecules).
 *   Une lecture sans énoncé : rien à retirer. Des liens ou des couples encore posés : le script
 *   s'arrête sur ce QID, n'écrit rien, et donne les lignes à ajouter à n3-cibles-fausses.tsv ;
 *   n3-retrait-cibles-fausses.mjs les retire, puis ce script se relance ;
 * - « proposer, sans écrire » (fiches de genre E42, E61, E124 ; doublon E20 / E151) : ce que la
 *   base porte, pour que Ted tranche ; rien n'est écrit.
 * Chaque fiche écrite est archivée d'abord (archive_valeurs, origine « nettoyage-N3 »). Ce script
 * ne lance aucune lecture de LOTUS. Relancé, il ne fait rien de plus.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { STATUTS_RETIRES } from "./n2-lotus-retrait.mjs";
import { CLE_E, ficheDeCle, lireOptionsN2, lireTsv } from "./n2-commun.mjs";
import { compter, ecrireChamps, egales, especeDeMatiere, lireFiche, lireFichierN3, lirePlante, memeTaxon, ORIGINE_N3, vide } from "./n3b-commun.mjs";

export const FICHIER = "n3-restes-verifies.tsv";
const SOURCE_LOTUS = "LOTUS (Wikidata)";
const ETATS = ["à écrire", "écrite", "déjà", "signalée", "proposée", "vidée sans retrait", "vidée, couples déjà retirés"];
const DOSSIER_N2 = new URL("./n2/", import.meta.url);

export function lireDecisions() {
  return lireFichierN3(FICHIER, "restes");
}
export const lireCibles = () => lireTsv("n2-lotus-cibles.tsv", DOSSIER_N2);

const montrer = v => (vide(v) ? "(vide)" : String(v));
const enListe = n => Array(n).fill("?").join(", ");

/** Le P225 que la preuve donne au QID retenu (« Qx « libellé », P225 « nom » »). */
export function p225DeLaPreuve(preuve, qid) {
  const m = new RegExp(`${qid}(?: \\([^)]*\\))?(?: «[^»]*»)?, P225 « ([^»]+) »`).exec(preuve ?? "");
  return m ? m[1] : null;
}

/** Ce que LOTUS a lu et posé sous un QID. */
async function sousLeQid(conn, qid) {
  const [lectures] = await conn.query("SELECT lot_id, plant_id, etat, enonces FROM litterature_lotus_lectures WHERE plante_qid = ? ORDER BY lot_id, plant_id", [qid]);
  const [[e]] = await conn.query(
    `SELECT COUNT(*) AS n FROM litterature_lotus_enonces e
       JOIN litterature_lotus_lectures l ON l.lot_id = e.lot_id AND l.plant_id = e.plant_id
      WHERE l.plante_qid = ?`,
    [qid]
  );
  const [liens] = await conn.query(
    `SELECT plant_id, lot_id, COUNT(*) AS n FROM litterature_liens
      WHERE methode = 'A' AND detail LIKE ? AND statut IN (${enListe(STATUTS_RETIRES.length)})
      GROUP BY plant_id, lot_id ORDER BY plant_id, lot_id`,
    [`%trouvé dans ${qid} ;%`, ...STATUTS_RETIRES]
  );
  const [[c]] = await conn.query("SELECT COUNT(*) AS n FROM plant_molecules WHERE source = ? AND notes LIKE ?", [SOURCE_LOTUS, `%trouvé dans ${qid},%`]);
  const declares = lectures.reduce((s, l) => s + Number(l.enonces ?? 0), 0);
  return {
    lectures: lectures.length,
    etats: [...new Set(lectures.map(l => l.etat))],
    enonces: Math.max(Number(e.n), declares),
    liens: liens.reduce((s, l) => s + Number(l.n), 0),
    couples: Number(c.n),
    groupes: liens.map(l => ({ fiche: Number(l.plant_id), lot: Number(l.lot_id), liens: Number(l.n) })),
  };
}

/** Une fiche désignée par une clé E : id, nom, QID, matières rattachées, couples. */
async function decrireCle(conn, cle) {
  const f = await ficheDeCle(conn, cle);
  if (!f) return { cle, motif: `clé ${cle} absente de nettoyage_cles` };
  const p = await lirePlante(conn, f.id);
  const [matieres] = await conn.query(
    "SELECT r.plant_id, p.name, r.type FROM plante_rattachements r LEFT JOIN plants p ON p.id = r.plant_id WHERE r.espece_id = ? ORDER BY r.plant_id",
    [f.id]
  );
  const [[n]] = await conn.query("SELECT COUNT(*) AS n FROM plant_molecules WHERE plant_id = ?", [f.id]);
  return { cle, id: f.id, nom: p?.name ?? null, latin: p?.latin_name ?? null, qid: p?.wikidata_qid ?? null, matieres: matieres.map(m => ({ id: Number(m.plant_id), nom: m.name, type: m.type })), couples: Number(n.n) };
}

export async function executer(conn, { appliquer = false, decisions = null, cibles = null } = {}) {
  const sortie = { ecrit: false, arrete: null, lignes: [], comptes: {} };
  const ciblesParQid = new Map((cibles ?? lireCibles()).map(c => [c.QID, c]));
  for (const d of decisions ?? lireDecisions()) {
    const cle = d["fiche ou ligne"];
    const l = { ligne: cle, champ: d.champ, actuelle: d["valeur actuelle"] ?? "", retenue: d["valeur retenue"] ?? "", action: d.action, preuve: d.preuve ?? "", etat: null, motif: null };
    sortie.lignes.push(l);
    const signaler = motif => Object.assign(l, { etat: "signalée", motif, apres: undefined });
    const raison = quoi => `N3b (n3-restes) : ${quoi} ; ${l.preuve}`;

    if (l.action === "vider" || l.action === "poser après P225") {
      const { id, cle: entre } = lireFiche(cle);
      l.fiche = id;
      if (!id) {
        signaler(`« ${cle} » ne désigne pas une fiche`);
        continue;
      }
      const p = await lirePlante(conn, id);
      if (!p) {
        signaler(`fiche ${id} absente de plants`);
        continue;
      }
      l.nom = p.name;
      l.avant = p.wikidata_qid;
      if (l.champ !== "wikidata_qid") {
        signaler(`champ « ${l.champ} » hors du lot`);
        continue;
      }
      if (l.action === "vider") {
        if (vide(p.wikidata_qid)) l.etat = "déjà";
        else if (!egales(p.wikidata_qid, l.actuelle)) signaler(`la fiche porte ${p.wikidata_qid}, pas ${l.actuelle} : changée depuis la lecture`);
        else Object.assign(l, { etat: "à écrire", apres: null, raison: raison(`QID ${p.wikidata_qid} vidé`) });
        continue;
      }
      // Poser un QID : sur une espèce, jamais sur une matière rattachée.
      if (vide(l.retenue)) {
        signaler(`aucun QID retenu : ${l.preuve}`);
        continue;
      }
      if (entre && CLE_E.test(entre)) {
        const f = await ficheDeCle(conn, entre);
        if (!f || f.id !== id) {
          signaler(`la clé ${entre} désigne ${f ? `${f.table} ${f.id}` : "aucune fiche"} dans nettoyage_cles, pas ${id}`);
          continue;
        }
        l.cle = entre;
        const c = ciblesParQid.get(l.retenue);
        l.cible = c ? (c["fiche cible"] === entre ? "présente" : `écrite vers « ${c["fiche cible"]} »`) : "absente";
      }
      const espece = await especeDeMatiere(conn, id);
      if (espece) {
        signaler(`matière rattachée à ${espece} : pas de QID de taxon sur une matière (règle du lot N3a)`);
        continue;
      }
      const nom = p225DeLaPreuve(l.preuve, l.retenue);
      const sien = p.latin_name || p.name;
      if (!nom || !memeTaxon(nom, sien)) {
        signaler(`le P225 de ${l.retenue} (${nom ? `« ${nom} »` : "absent de la preuve"}) n'est pas le nom latin de la fiche (« ${sien} »)${/^[A-Z][a-z]+$/.test(String(sien).trim()) ? " : la fiche est celle du genre" : ""}`);
        continue;
      }
      if (egales(p.wikidata_qid, l.retenue)) l.etat = "déjà";
      else if (!vide(p.wikidata_qid) && !egales(p.wikidata_qid, l.actuelle)) signaler(`la fiche porte ${p.wikidata_qid}, pas ${montrer(l.actuelle)} : changée depuis la lecture`);
      else Object.assign(l, { etat: "à écrire", apres: l.retenue, raison: raison(`QID ${montrer(p.wikidata_qid)} → ${l.retenue}`) });
    } else if (l.action === "vider la cible") {
      const qid = cle.replace(/^cibles\s+/, "").trim();
      l.qid = qid;
      Object.assign(l, await sousLeQid(conn, qid));
      const c = ciblesParQid.get(qid);
      if (!c) {
        signaler(`${qid} absent de n2-lotus-cibles.tsv`);
        continue;
      }
      if (!vide(c["fiche cible"])) {
        signaler(`n2-lotus-cibles.tsv donne encore la cible « ${c["fiche cible"]} » à ${qid} : le fichier n'est pas à jour`);
        continue;
      }
      if (l.liens || l.couples) {
        l.aRetirer = l.groupes.map(g => ({ QID: qid, fiche: String(g.fiche), lot: String(g.lot) }));
        signaler(
          `${l.enonces} énoncé(s), ${l.liens} lien(s) et ${l.couples} couple(s) LOTUS encore posés sous ${qid} : ajouter ${l.aRetirer.length ? "les lignes ci-dessous" : "les lignes (couples sans lien : à relever à la main)"} à n3-cibles-fausses.tsv, lancer n3-retrait-cibles-fausses.mjs, puis relancer ce script`
        );
        continue;
      }
      l.etat = l.enonces ? "vidée, couples déjà retirés" : "vidée sans retrait";
    } else if (l.action === "proposer, sans écrire") {
      const cles = [...cle.matchAll(/\bE\d{2,3}\b/g)].map(m => m[0]);
      if (cles.includes("E151")) cles.unshift("E20");
      if (cles.includes("E124")) cles.push("E123");
      l.fiches = [];
      for (const k of [...new Set(cles)]) l.fiches.push(await decrireCle(conn, k));
      const absentes = l.fiches.filter(f => f.motif);
      if (absentes.length) {
        signaler(absentes.map(f => f.motif).join(" ; "));
        continue;
      }
      // Les identifiants des fiches d'espèce du lot N3 suivent la clé : E − 17 + 3030000.
      l.ecarts = l.fiches.filter(f => Number(f.cle.slice(1)) >= 19 && f.id !== Number(f.cle.slice(1)) - 17 + 3_030_000).map(f => `${f.cle} → ${f.id}`);
      l.etat = "proposée";
    } else signaler(`action « ${l.action} » inconnue`);
  }

  // Une cible dont LOTUS a encore posé des couples arrête tout : le retrait passe d'abord.
  const bloquees = sortie.lignes.filter(l => l.action === "vider la cible" && (l.liens || l.couples));
  if (bloquees.length) sortie.arrete = `couples LOTUS encore posés sous ${bloquees.map(l => l.qid).join(", ")} : n3-retrait-cibles-fausses.mjs d'abord ; rien n'a été écrit`;
  else if (appliquer) {
    for (const l of sortie.lignes.filter(x => x.etat === "à écrire")) {
      await ecrireChamps(conn, "plants", l.fiche, { wikidata_qid: l.avant }, { wikidata_qid: l.apres }, l.raison);
      l.etat = "écrite";
      sortie.ecrit = true;
    }
  }
  const c = compter(sortie.lignes, ETATS);
  sortie.comptes = {
    aEcrire: c["à écrire"],
    ecrites: c["écrite"],
    deja: c["déjà"],
    signalees: c["signalée"],
    proposees: c["proposée"],
    ciblesVidees: c["vidée sans retrait"] + c["vidée, couples déjà retirés"],
  };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Restes du lot N3a (n3-restes-verifies.tsv) ==="];
  for (const l of r.lignes) {
    const tete = l.fiche ? `${l.fiche}${l.nom ? ` ${l.nom}` : ""}` : l.ligne;
    if (l.action === "vider la cible" && l.qid) {
      const lu = `${l.lectures} lecture(s)${l.etats?.length ? ` (${l.etats.join(", ")})` : ""}, ${l.enonces} énoncé(s), ${l.liens} lien(s), ${l.couples} couple(s)`;
      out.push(`${l.etat === "signalée" ? "SIGNALÉE" : l.etat} : cible de ${l.qid} : ${lu}${l.etat === "signalée" ? ` : ${l.motif}` : ""}`);
      if (l.aRetirer?.length) {
        out.push("    lignes à ajouter à deploy/nettoyage/n3/n3-cibles-fausses.tsv (QID, fiche, lot, raison) :");
        for (const a of l.aRetirer) out.push(`    ${a.QID}\t${a.fiche}\t${a.lot}\t${a.QID} n'est pas une plante (n3-restes) ; ses couples sont retirés`);
      }
    } else if (l.etat === "signalée") out.push(`SIGNALÉE ${tete} ${l.champ} : ${l.motif}`);
    else if (l.etat === "proposée") {
      out.push(`proposition (rien n'est écrit) : ${l.ligne} : valeur retenue ${l.retenue || "—"}`);
      for (const f of l.fiches) out.push(`    ${f.cle} = ${f.id} « ${f.nom} » (${f.latin ?? "sans nom latin"}, QID ${f.qid ?? "aucun"}) : ${f.couples} couples ; rattachées : ${f.matieres.map(m => `${m.id} ${m.nom} (${m.type})`).join(", ") || "aucune"}`);
      if (l.ecarts?.length) out.push(`    identifiant hors de la règle E − 17 + 3030000 : ${l.ecarts.join(", ")}`);
    } else if (l.etat === "déjà") out.push(`déjà : ${tete} wikidata_qid = ${montrer(l.avant)}`);
    else out.push(`${l.etat} : ${tete} wikidata_qid ${montrer(l.avant)} → ${montrer(l.apres)}${l.cible ? ` ; ligne ${l.retenue} → ${l.cle} de n2-lotus-cibles.tsv : ${l.cible}` : ""}`);
  }
  const c = r.comptes;
  out.push(`Total : ${c.ecrites} écrites, ${c.aEcrire} à écrire, ${c.deja} déjà faites, ${c.ciblesVidees} cibles vidées vérifiées, ${c.signalees} signalées, ${c.proposees} propositions.`);
  if (r.arrete) out.push(`ARRÊT : ${r.arrete}.`);
  out.push(r.ecrit ? `Écrit : plants.wikidata_qid, chaque fiche archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste).");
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
    return r.arrete || r.comptes.signalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
