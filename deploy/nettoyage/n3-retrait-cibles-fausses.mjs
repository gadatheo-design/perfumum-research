#!/usr/bin/env node
/**
 * Lot N3a, complément du 17.12 : défaire ce que LOTUS a écrit sous un QID qui n'est pas la plante.
 *
 *   node deploy/nettoyage/n3-retrait-cibles-fausses.mjs [--liste|--appliquer] [--json]
 *
 * L'application LOTUS du 17.12 (lot 90001) a lu Q165137 — Prunus avium, le merisier — que la fiche
 * 480024 (rose de Damas) portait à tort, et a posé sa composition sur E02. Pour chaque ligne
 * (QID, fiche, lot) de deploy/nettoyage/n3/n3-cibles-fausses.tsv (fiche : un identifiant ou une
 * clé E, lue dans nettoyage_cles) :
 *   1. les couples de plant_molecules que les liens visés ont créés (couple_cree = 1), de source
 *      « LOTUS (Wikidata) », dont les notes disent « (lot <lot>, » et « trouvé dans <QID>, », sont
 *      archivés, puis retirés, sauf si un autre lien A automatique ou validé les soutient. Un couple
 *      qui existait avant n'est jamais retiré ;
 *   2. les liens visés — méthode A, du lot, sur la fiche (plant_id), dont le détail dit
 *      « trouvé dans <QID> ; » — sont archivés, puis retirés, avec leurs jugements. Un lien validé
 *      ou rejeté par un administrateur reste, et il est compté ;
 *   3. les fiches de bibliography_entries créées par LOTUS (clé l3-, litterature_fiches de méthode
 *      A) que ces liens désignaient et que plus rien ne désigne ensuite (journaux et provenance mis
 *      à part) sont archivées, puis retirées, avec leur ligne de litterature_fiches.
 * Les lectures (litterature_lotus_*) et les lots restent. Le QID des fiches n'est pas touché (celui
 * de 480024 relève du lot N3b). Une application « en cours » arrête le script. Une ligne dont la
 * fiche ou le lot est introuvable est signalée et ne retire rien.
 *
 * Même règle que n2-lotus-retrait.mjs, restreinte à un QID, une fiche, un lot. Archive :
 * archive_valeurs, origine « nettoyage-N3 », raison qui nomme le QID et la fiche. Une transaction
 * par paquet de 500. Relancé, il ne fait rien de plus. À lancer avant les créations du lot N3.
 */
import { archiverEtRetirer, chargerCarte, enTransaction, lancer, lireStructure, nb, ouvrir, PAQUET, referencesVers } from "./commun.mjs";
import { SOURCE_LOTUS, STATUTS_RETIRES } from "./n2-lotus-retrait.mjs";
import { ORIGINE_N3, annexe, existe, lireOptionsN2, lireTsv, resoudre } from "./n2-commun.mjs";

export const FICHIER = "n3-cibles-fausses.tsv";
export const COLONNES = ["QID", "fiche", "lot", "raison"];
const STATUTS_GARDES = ["validé", "rejeté"];
const QID = /^Q[1-9]\d*$/;

/** Les lignes du fichier versionné. */
export function lireDecisions() {
  return lireTsv(FICHIER, annexe("n3").dossier);
}

const enListe = valeurs => valeurs.map(() => "?").join(", ");

/** La condition SQL des liens qu'une ligne vise (alias l), et ses paramètres. */
const viseLigne = d => ({
  sql: `(l.methode = 'A' AND l.lot_id = ? AND l.plant_id = ? AND l.detail LIKE ? AND l.statut IN (${enListe(STATUTS_RETIRES)}))`,
  params: [d.lot, d.fiche, `%trouvé dans ${d.qid} ;%`, ...STATUTS_RETIRES],
});

/**
 * La condition des liens visés par toutes les lignes (FALSE si aucune). COALESCE : pour un lien au
 * détail vide, LIKE vaut NULL, et « NOT (…) » aussi ; sans lui, ce lien ne serait compté ni visé ni
 * restant, et ne tiendrait plus sa fiche ni son couple.
 */
function viseTout(lignes) {
  const v = lignes.map(viseLigne);
  return v.length ? { sql: `COALESCE(${v.map(x => x.sql).join(" OR ")}, FALSE)`, params: v.flatMap(x => x.params) } : { sql: "FALSE", params: [] };
}

/**
 * options : { appliquer, decisions? }. `decisions` remplace les lignes du fichier (pour les tests) :
 * des objets { QID, fiche, lot, raison }.
 */
export async function executer(conn, { appliquer = false, decisions = null } = {}) {
  const sortie = {
    ecrit: false,
    arrete: null,
    lignes: [],
    fiches: { candidates: 0, aRetirer: 0, retirees: 0, gardees: 0, designeesPar: {} },
    plantMolecules: { avant: 0, apres: 0 },
  };
  const [enCours] = await conn.query("SELECT id FROM litterature_lots WHERE nature = 'lotus-application' AND etat = 'en cours' ORDER BY id");
  if (enCours.length) {
    sortie.arrete = `application LOTUS en cours (lot ${enCours.map(l => l.id).join(", ")}) : l'attendre ou l'interrompre (redémarrage), puis relancer`;
    return sortie;
  }
  const [[pm]] = await conn.query("SELECT COUNT(*) AS n FROM plant_molecules");
  sortie.plantMolecules = { avant: Number(pm.n), apres: Number(pm.n) };

  // Les lignes : QID, fiche et lot lus et vérifiés.
  for (const d of decisions ?? lireDecisions()) {
    const l = {
      qid: String(d.QID ?? "").trim(),
      fiche: null,
      cle: null,
      lot: Number.isInteger(Number(d.lot)) && Number(d.lot) > 0 ? Number(d.lot) : null,
      raison: d.raison ?? "",
      motif: null,
      liens: { aRetirer: 0, retires: 0, gardes: 0, parStatut: {}, jugements: 0 },
      couples: { candidats: 0, aRetirer: 0, retires: 0, soutenus: 0, dAvant: 0, autresNotes: 0, absents: 0 },
      aRetirer: [],
    };
    sortie.lignes.push(l);
    if (!QID.test(l.qid)) {
      l.motif = `« ${l.qid} » n'est pas un QID`;
      continue;
    }
    const f = await resoudre(conn, d.fiche);
    l.cle = f.cle;
    if (!f.id) {
      l.motif = f.motif ?? "fiche vide";
      continue;
    }
    l.fiche = f.id;
    if (!(await existe(conn, "plants", f.id))) {
      l.motif = `fiche ${f.id} absente de plants`;
      continue;
    }
    const lot = l.lot;
    if (!lot) {
      l.motif = `lot « ${d.lot} » illisible`;
      continue;
    }
    const [[t]] = await conn.query("SELECT nature, etat FROM litterature_lots WHERE id = ?", [lot]);
    if (!t) l.motif = `lot ${lot} absent de litterature_lots`;
    else if (t.nature !== "lotus-application") l.motif = `lot ${lot} : nature « ${t.nature} », pas une application LOTUS`;
  }
  const valides = sortie.lignes.filter(l => !l.motif);
  const tout = viseTout(valides);

  // 1 et 2 (comptés). Pour chaque ligne : les liens, puis les couples qu'ils ont créés.
  for (const l of valides) {
    const [statuts] = await conn.query(
      "SELECT statut, COUNT(*) AS n FROM litterature_liens l WHERE l.methode = 'A' AND l.lot_id = ? AND l.plant_id = ? AND l.detail LIKE ? GROUP BY statut",
      [l.lot, l.fiche, `%trouvé dans ${l.qid} ;%`]
    );
    for (const s of statuts) {
      l.liens.parStatut[s.statut] = Number(s.n);
      if (STATUTS_RETIRES.includes(s.statut)) l.liens.aRetirer += Number(s.n);
      if (STATUTS_GARDES.includes(s.statut)) l.liens.gardes += Number(s.n);
    }
    const v = viseLigne(l);
    const [candidats] = await conn.query(
      `SELECT DISTINCT l.molecule_id FROM litterature_liens l WHERE ${v.sql} AND l.couple_cree = 1 AND l.molecule_id IS NOT NULL ORDER BY 1`,
      v.params
    );
    l.couples.candidats = candidats.length;
    for (let i = 0; i < candidats.length; i += PAQUET) {
      const molecules = candidats.slice(i, i + PAQUET).map(c => Number(c.molecule_id));
      const [presents] = await conn.query(
        `SELECT molecule_id, source, notes FROM plant_molecules WHERE plant_id = ? AND molecule_id IN (${enListe(molecules)})`,
        [l.fiche, ...molecules]
      );
      const [soutenus] = await conn.query(
        `SELECT DISTINCT l.molecule_id FROM litterature_liens l
          WHERE l.methode = 'A' AND l.statut IN ('automatique', 'validé') AND l.plant_id = ? AND l.molecule_id IN (${enListe(molecules)})
            AND NOT ${tout.sql}`,
        [l.fiche, ...molecules, ...tout.params]
      );
      const soutien = new Set(soutenus.map(s => Number(s.molecule_id)));
      const notes = new RegExp(`\\(lot ${l.lot}, .*trouvé dans ${l.qid},`);
      l.couples.absents += molecules.length - presents.length;
      for (const p of presents) {
        if (p.source !== SOURCE_LOTUS) l.couples.dAvant += 1;
        else if (!notes.test(String(p.notes ?? ""))) l.couples.autresNotes += 1;
        else if (soutien.has(Number(p.molecule_id))) l.couples.soutenus += 1;
        else l.aRetirer.push(Number(p.molecule_id));
      }
    }
    l.couples.aRetirer = l.aRetirer.length;
    sortie.plantMolecules.apres -= l.aRetirer.length;
  }

  // 3 (compté d'abord). Les fiches l3- de LOTUS que les liens visés désignent.
  const [candidates] = valides.length
    ? await conn.query(
        `SELECT DISTINCT b.id FROM litterature_liens l
           JOIN bibliography_entries b ON b.id = l.bibliography_entry_id AND b.entry_key LIKE 'l3-%'
           JOIN litterature_fiches f ON f.bibliography_entry_id = b.id AND f.methode = 'A'
          WHERE ${tout.sql} ORDER BY 1`,
        tout.params
      )
    : [[]];
  const fichesCandidates = candidates.map(f => Number(f.id));
  sortie.fiches.candidates = fichesCandidates.length;
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const fichesLibres = async ids => {
    const libres = [];
    const designeesPar = {};
    for (let i = 0; i < ids.length; i += PAQUET) {
      const paquet = ids.slice(i, i + PAQUET);
      const tenues = new Set();
      for (const r of await referencesVers(conn, carte, structure, "bibliography_entries", paquet)) {
        if (r.categorie === "journal" || r.reference.startsWith("litterature_fiches.")) continue;
        // Un lien visé, qui va être retiré, ne tient pas la fiche.
        if (r.reference.startsWith("litterature_liens.")) {
          const [[n]] = await conn.query(`SELECT COUNT(*) AS n FROM litterature_liens l WHERE l.bibliography_entry_id = ? AND NOT ${tout.sql}`, [r.id, ...tout.params]);
          if (!Number(n.n)) continue;
        }
        tenues.add(r.id);
        const nom = r.reference.split(" ")[0];
        designeesPar[nom] = (designeesPar[nom] ?? 0) + 1;
      }
      for (const id of paquet) if (!tenues.has(id)) libres.push(id);
    }
    return { libres, designeesPar };
  };
  const avant = await fichesLibres(fichesCandidates);
  sortie.fiches.aRetirer = avant.libres.length;
  sortie.fiches.gardees = fichesCandidates.length - avant.libres.length;
  sortie.fiches.designeesPar = avant.designeesPar;

  if (!appliquer || !valides.length) return sortie;
  sortie.ecrit = true;
  const raison = (l, quoi) => `complément N3a : ${quoi} posé par LOTUS (lot ${l.lot}) sous ${l.qid}, qui n'est pas la plante de la fiche ${l.fiche}`;

  for (const l of valides) {
    // 1. Couples.
    for (let i = 0; i < l.aRetirer.length; i += PAQUET) {
      const molecules = l.aRetirer.slice(i, i + PAQUET);
      const r = await enTransaction(conn, c =>
        archiverEtRetirer(c, {
          table: "plant_molecules",
          colonnes: structure.get("plant_molecules"),
          ligne: ["plant_id", "molecule_id"],
          where: `t.plant_id = ? AND t.molecule_id IN (${enListe(molecules)}) AND t.source = ?`,
          params: [l.fiche, ...molecules, SOURCE_LOTUS],
          raison: raison(l, "couple"),
          origine: ORIGINE_N3,
        })
      );
      l.couples.retires += r.retirees;
    }
    // 2. Liens, avec leurs jugements, par paquets.
    const v = viseLigne(l);
    for (;;) {
      const [paquet] = await conn.query(`SELECT l.id FROM litterature_liens l WHERE ${v.sql} ORDER BY l.id LIMIT ${PAQUET}`, v.params);
      if (!paquet.length) break;
      const ids = paquet.map(x => Number(x.id));
      await enTransaction(conn, async c => {
        const j = await archiverEtRetirer(c, {
          table: "litterature_jugements",
          colonnes: structure.get("litterature_jugements"),
          ligne: ["id"],
          where: "t.lien_id IN (?)",
          params: [ids],
          raison: raison(l, "jugement d'un lien"),
          origine: ORIGINE_N3,
        });
        l.liens.jugements += j.retirees;
        const r = await archiverEtRetirer(c, {
          table: "litterature_liens",
          colonnes: structure.get("litterature_liens"),
          ligne: ["id"],
          where: "t.id IN (?)",
          params: [ids],
          raison: raison(l, "lien de méthode A"),
          origine: ORIGINE_N3,
        });
        l.liens.retires += r.retirees;
      });
    }
  }

  // 3. Fiches que plus rien ne désigne, recalculées après le retrait des liens.
  const qids = [...new Set(valides.map(l => l.qid))].join(", ");
  const apres = await fichesLibres(fichesCandidates);
  for (let i = 0; i < apres.libres.length; i += PAQUET) {
    const paquet = apres.libres.slice(i, i + PAQUET);
    await enTransaction(conn, async c => {
      await archiverEtRetirer(c, {
        table: "litterature_fiches",
        colonnes: structure.get("litterature_fiches"),
        ligne: ["id"],
        where: "t.bibliography_entry_id IN (?)",
        params: [paquet],
        raison: `complément N3a : provenance d'une fiche l3- que plus rien ne désigne après le retrait de LOTUS sous ${qids}`.slice(0, 255),
        origine: ORIGINE_N3,
      });
      const r = await archiverEtRetirer(c, {
        table: "bibliography_entries",
        colonnes: structure.get("bibliography_entries"),
        ligne: ["id"],
        where: "t.id IN (?) AND t.entry_key LIKE 'l3-%'",
        params: [paquet],
        raison: `complément N3a : fiche l3- que plus rien ne désigne après le retrait de LOTUS sous ${qids}`.slice(0, 255),
        origine: ORIGINE_N3,
      });
      sortie.fiches.retirees += r.retirees;
    });
  }
  return sortie;
}

export function decrire(r) {
  const L = [r.ecrit ? "=== Retrait des écritures LOTUS sous un QID faux — appliqué ===" : "=== Retrait des écritures LOTUS sous un QID faux — liste (rien n'est écrit) ===", ""];
  if (r.arrete) {
    L.push(`ARRÊT : ${r.arrete}. Rien n'a été écrit.`);
    return L.join("\n");
  }
  for (const l of r.lignes) {
    const nom = `${l.qid} sur ${l.fiche ?? "?"}${l.cle ? ` (${l.cle})` : ""}, lot ${l.lot ?? "?"}`;
    if (l.motif) {
      L.push(`SIGNALÉE ${nom} : ${l.motif}. Rien n'est retiré pour cette ligne.`);
      continue;
    }
    L.push(`${nom} — ${l.raison}`);
    const s = Object.entries(l.liens.parStatut).map(([k, v]) => `${k} ${nb(v)}`).join(", ");
    L.push(`  liens de méthode A : ${s || "aucun"} ; ${r.ecrit ? `retirés ${nb(l.liens.retires)} (et ${nb(l.liens.jugements)} jugements)` : `à retirer ${nb(l.liens.aRetirer)}`} ; gardés (validés ou rejetés) ${nb(l.liens.gardes)}.`);
    L.push(
      `  couples créés par ces liens : ${nb(l.couples.candidats)} — ${r.ecrit ? `retirés ${nb(l.couples.retires)}` : `à retirer ${nb(l.couples.aRetirer)}`}, ` +
        `soutenus par un autre lien ${nb(l.couples.soutenus)}, d'une autre source ${nb(l.couples.dAvant)}, notes d'un autre lot ou QID ${nb(l.couples.autresNotes)}, déjà absents ${nb(l.couples.absents)}.`
    );
  }
  L.push(`Fiches l3- de LOTUS désignées par ces liens : ${nb(r.fiches.candidates)} — ${r.ecrit ? `retirées ${nb(r.fiches.retirees)}` : `à retirer ${nb(r.fiches.aRetirer)}`}, gardées ${nb(r.fiches.gardees)}.`);
  for (const [ref, n] of Object.entries(r.fiches.designeesPar)) L.push(`  gardées car désignées par ${ref} : ${nb(n)}`);
  L.push(`plant_molecules : ${nb(r.plantMolecules.avant)} couples ${r.ecrit ? "avant" : "maintenant"} ; ${nb(r.plantMolecules.apres)} après le retrait.`);
  L.push("Les lectures (litterature_lotus_*), les lots et le QID des fiches restent.", "");
  L.push(r.ecrit ? `Écrit : chaque ligne retirée archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste). Relancer avec --appliquer pour écrire.");
  return L.join("\n");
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
    return r.arrete || r.lignes.some(l => l.motif) ? 3 : 0;
  } finally {
    await conn.end();
  }
});
