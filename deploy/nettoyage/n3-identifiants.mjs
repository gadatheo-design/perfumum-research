#!/usr/bin/env node
/**
 * Lot N3b, A : les dix paires d'identifiants différents (fusions du lot N2).
 *
 *   node deploy/nettoyage/n3-identifiants.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/n3-identifiants-verifies.tsv (écrit par n3b-verifier.mjs
 * --partie=identifiants, d'après Wikidata et GBIF) : une ligne par champ (wikidata_qid, gbif_id,
 * latin_name) d'une fiche gardée, avec la valeur gardée, l'absorbée et la retenue. Pour chaque ligne :
 * - valeur retenue vide (aucune réponse nette) : signalée, rien n'est écrit ;
 * - la fiche porte la valeur retenue : rien à faire ;
 * - la fiche porte la valeur gardée ou l'absorbée : la valeur retenue est écrite ;
 * - elle porte autre chose (changée depuis la lecture) : signalée.
 * Règle du lot N3a : une matière rattachée (plante_rattachements, matiere_de) ne porte pas le QID
 * de son espèce. Pour un QID dont la fiche gardée est une telle matière, la valeur retenue est posée
 * sur la fiche d'espèce si elle n'a pas de QID (une espèce qui en porte un autre : signalée), et la
 * matière perd le sien s'il est l'une des valeurs de la paire.
 * Chaque fiche écrite est archivée d'abord (archive_valeurs, origine « nettoyage-N3 »).
 * Relancé, il ne fait rien de plus.
 */
import { lancer, ouvrir } from "./commun.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";
import { ORIGINE_N3, compter, ecrireChamps, egales, especeDeMatiere, lireFichierN3, lireFiche, lirePlante, vide } from "./n3b-commun.mjs";

export const FICHIER = "n3-identifiants-verifies.tsv";
export const CHAMPS = ["wikidata_qid", "gbif_id", "latin_name"];
const ETATS = ["à écrire", "écrite", "déjà", "signalée"];

export function lireDecisions() {
  return lireFichierN3(FICHIER, "identifiants");
}

const montrer = v => (vide(v) ? "(vide)" : String(v));

export async function executer(conn, { appliquer = false, decisions = null } = {}) {
  const sortie = { ecrit: false, lignes: [], comptes: {} };
  for (const d of decisions ?? lireDecisions()) {
    const { id } = lireFiche(d.fiche);
    const l = {
      fiche: id,
      champ: d.champ,
      gardee: d["valeur gardée"] ?? "",
      absorbee: d["valeur absorbée"] ?? "",
      retenue: d["valeur retenue"] ?? "",
      preuve: d.preuve ?? "",
      espece: null,
      etat: null,
      motif: null,
      ecritures: [],
    };
    sortie.lignes.push(l);
    const signaler = motif => Object.assign(l, { etat: "signalée", motif, ecritures: [] });
    if (!id) {
      signaler(`fiche « ${d.fiche} » illisible`);
      continue;
    }
    if (!CHAMPS.includes(l.champ)) {
      signaler(`champ « ${l.champ} » hors du lot (${CHAMPS.join(", ")})`);
      continue;
    }
    if (vide(l.retenue)) {
      signaler(`aucune réponse nette : ${l.preuve}`);
      continue;
    }
    const p = await lirePlante(conn, id);
    if (!p) {
      signaler(`fiche ${id} absente de plants`);
      continue;
    }
    l.nom = p.name;
    const paire = [l.gardee, l.absorbee, l.retenue].filter(v => !vide(v));
    const raison = quoi => `N3b (n3-identifiants) : ${quoi} ; ${l.preuve}`;
    const espece = l.champ === "wikidata_qid" ? await especeDeMatiere(conn, id) : null;
    if (espece) {
      // Une matière rattachée : le QID va à son espèce ; elle le perd.
      l.espece = espece;
      const e = await lirePlante(conn, espece);
      if (!e) {
        signaler(`matière rattachée à ${espece}, fiche absente de plants`);
        continue;
      }
      if (vide(e.wikidata_qid)) {
        l.ecritures.push({ id: espece, avant: e.wikidata_qid, apres: l.retenue, raison: raison(`QID ${l.retenue} posé sur l'espèce ${espece} de la matière ${id}`) });
      } else if (!egales(e.wikidata_qid, l.retenue)) {
        signaler(`matière rattachée à ${espece}, qui porte déjà ${e.wikidata_qid} (vérifié au lot N3a), pas ${l.retenue} : rien n'est écrit`);
        continue;
      }
      if (!vide(p.wikidata_qid)) {
        if (!paire.some(v => egales(v, p.wikidata_qid))) {
          signaler(`la matière porte ${p.wikidata_qid}, aucune des valeurs de la paire : changée depuis la lecture`);
          continue;
        }
        l.ecritures.push({ id, avant: p.wikidata_qid, apres: null, raison: raison(`matière rattachée à ${espece} : sans QID (règle N3a), ${p.wikidata_qid} retiré`) });
      }
    } else {
      const actuel = p[l.champ];
      if (!egales(actuel, l.retenue)) {
        if (![l.gardee, l.absorbee].some(v => egales(v, actuel))) {
          signaler(`la fiche porte « ${montrer(actuel)} », ni la valeur gardée ni l'absorbée : changée depuis la lecture`);
          continue;
        }
        l.ecritures.push({ id, avant: actuel, apres: l.retenue, raison: raison(`${l.champ} ${montrer(actuel)} → ${l.retenue}`) });
      }
    }
    l.etat = l.ecritures.length ? "à écrire" : "déjà";
  }

  if (appliquer) {
    for (const l of sortie.lignes.filter(x => x.etat === "à écrire")) {
      for (const e of l.ecritures) await ecrireChamps(conn, "plants", e.id, { [l.champ]: e.avant }, { [l.champ]: e.apres }, e.raison);
      l.etat = "écrite";
      sortie.ecrit = true;
    }
  }
  const c = compter(sortie.lignes, ETATS);
  sortie.comptes = { aEcrire: c["à écrire"], ecrites: c["écrite"], deja: c["déjà"], signalees: c["signalée"] };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Paires d'identifiants différents (n3-identifiants-verifies.tsv) ==="];
  for (const l of r.lignes) {
    const tete = `${l.fiche ?? "?"}${l.nom ? ` ${l.nom}` : ""} ${l.champ}`;
    if (l.etat === "signalée") out.push(`SIGNALÉE ${tete} : ${l.motif}`);
    else if (l.etat === "déjà") out.push(`déjà : ${tete} = ${l.retenue}${l.espece ? ` (sur l'espèce ${l.espece})` : ""}`);
    else for (const e of l.ecritures) out.push(`${l.etat} : ${tete} : fiche ${e.id} ${montrer(e.avant)} → ${montrer(e.apres)}${e.id !== l.fiche ? " (espèce de la matière)" : ""}`);
  }
  const c = r.comptes;
  out.push(`Total : ${c.ecrites} écrites, ${c.aEcrire} à écrire, ${c.deja} déjà faites, ${c.signalees} signalées.`);
  out.push(r.ecrit ? `Écrit : plants, chaque fiche archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste).");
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
    return r.comptes.signalees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
