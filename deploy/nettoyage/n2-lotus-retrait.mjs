#!/usr/bin/env node
/**
 * Lot N2, deuxième complément (16.12), repris au lot N2 bis : défaire
 * l'application de LOTUS qui a tourné sur la vraie base selon l'ancienne règle
 * (une fiche par lecture), avant les fusions. La nouvelle application, une
 * fiche par taxon, se fera après les scripts de N2.
 *
 *   node deploy/nettoyage/n2-lotus-retrait.mjs [--liste|--appliquer] [--fond] [--paquet=200] [--json]
 *
 * Pour les lots « lotus-application » d'avant le lot N2 (finis, interrompus ou
 * en échec), dans cet ordre :
 *   1. leurs liens de méthode A (automatiques, proposés ou retirés) sont
 *      archivés, puis retirés, avec leurs jugements ; un lien validé ou rejeté
 *      par un administrateur reste, et il est compté ;
 *   2. les couples de plant_molecules de source « LOTUS (Wikidata) » que ne
 *      soutient aucun lien (d'une autre méthode, ou de méthode A hors de ces
 *      lots, automatique ou validé) sont archivés, puis retirés. Un couple d'une
 *      autre source n'est jamais touché. Les couples se retrouvent par leur
 *      source, et non par leurs liens : un passage coupé après les liens se
 *      reprend (lot N2 bis) ;
 *   3. les fiches l3- que ces lots ont créées et que plus rien ne désigne dans
 *      la carte des références (journaux et provenance mis à part) sont
 *      archivées, puis retirées, avec leur ligne de litterature_fiches. Elles se
 *      retrouvent par litterature_fiches, sinon par l'archive de
 *      litterature_fiches, sinon (un lot sans l'une ni l'autre) par leur date
 *      de création, dans l'intervalle du lot. Une fiche réunie par le lot L2
 *      (entrees_notion) ou désignée par un autre lien reste, et le journal dit
 *      par quoi.
 * Les lectures (litterature_lotus_*) et les lots restent : la nouvelle
 * application les relit.
 *
 * Ce que le lot N2 bis a ajouté, après l'arrêt du premier passage en
 * production (deux --appliquer y ont tourné en même temps) :
 *   - un verrou : --appliquer ouvre un lot « retrait-lotus-n2 » qui donne signe
 *     de vie à chaque paquet ; un autre passage qui en a donné un depuis moins
 *     de cinq minutes arrête le script (code 3) ; au-delà, il est repris ;
 *   - un paquet (200 lignes par défaut, --paquet=N, 500 au plus) est une
 *     transaction, avec sa ligne de journal (litterature_lot_journal du lot de
 *     retrait) ; il est imprimé ; une connexion perdue est rouverte et le
 *     paquet rejoué, sans rien écrire deux fois (chaque paquet relit ce qui
 *     reste) ;
 *   - le résumé dit l'état au début du passage et le recompte à la fin ;
 *   - --fond lance le passage en tâche de fond, sa sortie dans un fichier :
 *     fermer le Shell ne l'arrête pas ;
 *   - le script refuse (code 3) s'il existe une application « par taxon » :
 *     la règle par la source retirerait aussi ses couples.
 *
 * Archive : archive_valeurs, origine « nettoyage-N2 ». Relancé, il ne fait
 * rien de plus.
 */
import { spawn } from "node:child_process";
import { openSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { archiverEtRetirer, chargerCarte, lancer, lireStructure, nb, ouvrir, PAQUET, referencesVers } from "./commun.mjs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";

export const SOURCE_LOTUS = "LOTUS (Wikidata)";
/** Les statuts qu'un retrait ôte ; « validé » et « rejeté » sont des décisions d'un administrateur. */
export const STATUTS_RETIRES = ["automatique", "proposé", "retiré"];
const STATUTS_GARDES = ["validé", "rejeté"];
/** Un lien qui soutient un couple. */
const STATUTS_SOUTIEN = ["automatique", "validé"];
/** Le lot d'un passage --appliquer : verrou, journal et signe de vie. */
export const NATURE_RETRAIT = "retrait-lotus-n2";
/** Ce que la note d'une application « par taxon » porte (server/litterature/lotusEnMasse.ts). */
export const MARQUE_PAR_TAXON = "une fiche par taxon";
/** Un passage sans signe de vie depuis ce délai est tenu pour arrêté. */
export const DELAI_VERROU_S = 300;
export const PAQUET_RETRAIT = 200;
const ESSAIS = 5;

const enListe = valeurs => valeurs.map(() => "?").join(", ");
/**
 * Les sous-requêtes qui cherchent les liens d'un couple passent par l'index
 * de la plante. Juste après une écriture en masse, les statistiques de
 * litterature_liens peuvent dire une cardinalité de 1 : l'optimiseur lisait
 * alors toute la table pour chaque couple (plus de 160 s, puis des heures, sur
 * la base à l'échelle ; 1,8 s avec l'index).
 */
const PAR_PLANTE = "FORCE INDEX (litterature_liens_plante_idx)";
const PAR_FICHE = "FORCE INDEX (litterature_liens_fiche_idx)";
const dormir = ms => new Promise(r => setTimeout(r, ms));

// ─── Connexion : reprise après une coupure ───────────────────────────────────

const CODES_CONNEXION = new Set([
  "PROTOCOL_CONNECTION_LOST",
  "PROTOCOL_SEQUENCE_TIMEOUT",
  "ECONNRESET",
  "ECONNREFUSED",
  "ETIMEDOUT",
  "EPIPE",
  "ENOTFOUND",
  "EAI_AGAIN",
  "ER_CLIENT_INTERACTION_TIMEOUT",
  "ER_SERVER_SHUTDOWN",
  "ER_CON_COUNT_ERROR",
]);
/** Verrou attendu trop longtemps, interblocage ; conflits et indisponibilités de TiDB, à rejouer. */
const ERRNO_A_REJOUER = new Set([1205, 1213, 8002, 8022, 8028, 9001, 9002, 9005, 9006, 9007]);

export function connexionPerdue(e) {
  return Boolean(e && (e.fatal || CODES_CONNEXION.has(e.code) || /closed state|Connection lost|Can't add new command/i.test(String(e.message))));
}

/**
 * Lance `travail(conn)` ; après une connexion perdue, rouvre la connexion
 * (`rouvrir`) et rejoue, jusqu'à cinq fois, en attendant de plus en plus.
 * Un conflit (verrou, interblocage, TiDB) se rejoue sur la même connexion.
 * Chaque travail relit ce qui reste à faire : le rejouer n'écrit rien deux fois.
 */
async function avecReprise(b, quoi, travail) {
  for (let essai = 1; ; essai++) {
    try {
      return await travail(b.conn);
    } catch (e) {
      const perdue = connexionPerdue(e);
      const rejouable = perdue ? Boolean(b.rouvrir) : ERRNO_A_REJOUER.has(Number(e?.errno));
      if (essai >= ESSAIS || !rejouable) throw e;
      b.ecrire(`  ${quoi} : ${perdue ? "connexion perdue" : "conflit"} (${e.code ?? e.errno ?? "?"} : ${String(e.message).slice(0, 120)}) — essai ${essai + 1} sur ${ESSAIS}`);
      await dormir(b.attente * 2 ** (essai - 1));
      if (perdue) {
        b.conn = await b.rouvrir(b.conn);
        b.rouvertures += 1;
      }
    }
  }
}

/** Une transaction ; un retour en arrière qui échoue (connexion perdue) n'efface pas l'erreur d'origine. */
async function transaction(c, travail) {
  await c.beginTransaction();
  try {
    const r = await travail(c);
    await c.commit();
    return r;
  } catch (e) {
    try {
      await c.rollback();
    } catch {
      // la connexion est partie : le serveur annule la transaction de lui-même
    }
    throw e;
  }
}

const lire = async (b, quoi, sql, params = []) => avecReprise(b, quoi, async c => (await c.query(sql, params))[0]);

// ─── Ce qui est visé ─────────────────────────────────────────────────────────

/** Les liens de ces lots qu'un retrait ôte (alias de table `a`). */
const liensVises = (a, ids) => ({
  sql: `${a}.methode = 'A' AND ${a}.lot_id IN (${enListe(ids)}) AND ${a}.statut IN (${enListe(STATUTS_RETIRES)})`,
  params: [...ids, ...STATUTS_RETIRES],
});

/** Aucun lien ne soutient le couple `t` (hors des liens visés). */
const sansSoutien = (t, ids) => {
  const v = liensVises("s", ids);
  return {
    sql: `NOT EXISTS (SELECT 1 FROM litterature_liens s ${PAR_PLANTE} WHERE s.plant_id = ${t}.plant_id AND s.molecule_id = ${t}.molecule_id
            AND s.statut IN (${enListe(STATUTS_SOUTIEN)}) AND NOT (${v.sql}))`,
    params: [...STATUTS_SOUTIEN, ...v.params],
  };
};

const comptesDuLot = l => {
  if (!l.comptes) return {};
  if (typeof l.comptes === "string") {
    try {
      return JSON.parse(l.comptes) ?? {};
    } catch {
      return {};
    }
  }
  return l.comptes;
};

/** Une application « par taxon » : sa note le dit ; une application du code du lot N2 compte aussi couples_sans_fiche. */
export const estParTaxon = l => String(l.note ?? "").includes(MARQUE_PAR_TAXON) || Object.prototype.hasOwnProperty.call(comptesDuLot(l), "couples_sans_fiche");

/** Le passage --appliquer qui tourne encore (signe de vie depuis moins de DELAI_VERROU_S), hors `sauf`. */
async function passagesDeRetrait(b, sauf = null) {
  const lignes = await lire(
    b,
    "verrou",
    `SELECT id, etat, UNIX_TIMESTAMP() - COALESCE(CAST(JSON_UNQUOTE(JSON_EXTRACT(comptes, '$.battement')) AS SIGNED), UNIX_TIMESTAMP(cree_le)) AS silence
       FROM litterature_lots WHERE nature = ? AND etat IN ('en cours', 'interrompu') ORDER BY id`,
    [NATURE_RETRAIT]
  );
  const autres = lignes.filter(l => Number(l.id) !== sauf).map(l => ({ lot: Number(l.id), etat: l.etat, silence: Number(l.silence) }));
  return { vivant: autres.filter(l => l.silence < DELAI_VERROU_S).at(-1) ?? null, perimes: autres.filter(l => l.silence >= DELAI_VERROU_S && l.etat === "en cours") };
}

/** Les fiches l3- de ces lots : par leur provenance, sinon par l'archive de la provenance, sinon par les dates du lot. */
async function fichesDesLots(b, lots) {
  const ids = lots.map(l => l.id);
  const provenance = await lire(b, "fiches", `SELECT bibliography_entry_id AS id, lot_id AS lot FROM litterature_fiches WHERE lot_id IN (${enListe(ids)})`, ids);
  const archive = await lire(
    b,
    "fiches",
    `SELECT DISTINCT CAST(JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.bibliography_entry_id')) AS SIGNED) AS id, CAST(JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.lot_id')) AS SIGNED) AS lot
       FROM archive_valeurs WHERE table_nom = 'litterature_fiches' AND CAST(JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.lot_id')) AS SIGNED) IN (${enListe(ids)})`,
    ids
  );
  const origine = new Map();
  for (const f of provenance) origine.set(Number(f.id), "provenance");
  for (const f of archive) if (!origine.has(Number(f.id))) origine.set(Number(f.id), "archive");
  const lotsConnus = new Set([...provenance, ...archive].map(f => Number(f.lot)));
  for (const l of lots) {
    if (lotsConnus.has(l.id)) continue;
    const parDates = await lire(
      b,
      "fiches",
      `SELECT e.id FROM bibliography_entries e, litterature_lots l
        WHERE l.id = ? AND e.entry_key LIKE 'l3-%' AND e.created_at BETWEEN l.cree_le AND COALESCE(l.fini_le, CURRENT_TIMESTAMP)`,
      [l.id]
    );
    for (const f of parDates) if (!origine.has(Number(f.id))) origine.set(Number(f.id), "dates");
  }
  const connues = [...origine.keys()].sort((x, y) => x - y);
  const enBase = new Set();
  for (let i = 0; i < connues.length; i += PAQUET) {
    const paquet = connues.slice(i, i + PAQUET);
    for (const f of await lire(b, "fiches", "SELECT id FROM bibliography_entries WHERE id IN (?) AND entry_key LIKE 'l3-%'", [paquet])) enBase.add(Number(f.id));
  }
  const compte = o => connues.filter(id => origine.get(id) === o && enBase.has(id)).length;
  return {
    enBase: connues.filter(id => enBase.has(id)),
    connues: connues.length,
    parProvenance: compte("provenance"),
    parArchive: compte("archive"),
    parDates: compte("dates"),
    dejaRetirees: connues.length - enBase.size,
  };
}

/** Parmi ces fiches, celles que plus rien ne désigne (journaux, provenance et liens visés mis à part). */
async function fichesLibres(b, carte, structure, fiches, ids) {
  const libres = [];
  const designeesPar = {};
  const v = liensVises("l", ids);
  for (let i = 0; i < fiches.length; i += PAQUET) {
    const paquet = fiches.slice(i, i + PAQUET);
    const tenues = new Set();
    const tenir = (id, nom) => {
      tenues.add(id);
      designeesPar[nom] = (designeesPar[nom] ?? 0) + 1;
    };
    const refs = await avecReprise(b, "fiches", c => referencesVers(c, carte, structure, "bibliography_entries", paquet));
    for (const r of refs) {
      if (r.categorie === "journal" || r.reference.startsWith("litterature_fiches.") || r.reference.startsWith("litterature_liens.")) continue;
      tenir(r.id, r.reference.split(" ")[0]);
    }
    // Un lien de ces lots, qui va être retiré, ne tient pas la fiche ; un autre lien la tient.
    for (const l of await lire(b, "fiches", `SELECT DISTINCT l.bibliography_entry_id AS id FROM litterature_liens l ${PAR_FICHE} WHERE l.bibliography_entry_id IN (?) AND NOT (${v.sql})`, [paquet, ...v.params])) {
      tenir(Number(l.id), "litterature_liens (hors de ces lots)");
    }
    for (const id of paquet) if (!tenues.has(id)) libres.push(id);
  }
  return { libres, designeesPar };
}

/** L'état de la base pour ces lots : ce qu'un passage retirerait. N'écrit rien. */
async function compter(b, lots, carte, structure) {
  const ids = lots.map(l => l.id);
  const e = {
    liens: { aRetirer: 0, gardes: 0, parStatut: {} },
    couples: { lotus: 0, autresSources: 0, aRetirer: 0, soutenus: 0, liesAuLot: 0, sansLien: 0 },
    fiches: { connues: 0, enBase: 0, parProvenance: 0, parArchive: 0, parDates: 0, dejaRetirees: 0, aRetirer: 0, gardees: 0, designeesPar: {}, libres: [] },
    plantMolecules: { total: 0, lotus: 0 },
  };
  for (const s of await lire(b, "liens", `SELECT statut, COUNT(*) AS n FROM litterature_liens WHERE methode = 'A' AND lot_id IN (${enListe(ids)}) GROUP BY statut`, ids)) {
    e.liens.parStatut[s.statut] = Number(s.n);
    if (STATUTS_RETIRES.includes(s.statut)) e.liens.aRetirer += Number(s.n);
    if (STATUTS_GARDES.includes(s.statut)) e.liens.gardes += Number(s.n);
  }
  const [pm] = await lire(b, "couples", "SELECT COUNT(*) AS n, COALESCE(SUM(source = ?), 0) AS lotus FROM plant_molecules", [SOURCE_LOTUS]);
  e.plantMolecules = { total: Number(pm.n), lotus: Number(pm.lotus) };
  e.couples.lotus = Number(pm.lotus);
  e.couples.autresSources = Number(pm.n) - Number(pm.lotus);
  const ss = sansSoutien("pm", ids);
  const v = liensVises("x", ids);
  const [c] = await lire(
    b,
    "couples",
    `SELECT COUNT(*) AS n,
            COALESCE(SUM(EXISTS (SELECT 1 FROM litterature_liens x ${PAR_PLANTE} WHERE x.plant_id = pm.plant_id AND x.molecule_id = pm.molecule_id AND ${v.sql})), 0) AS lies,
            COALESCE(SUM(NOT EXISTS (SELECT 1 FROM litterature_liens y ${PAR_PLANTE} WHERE y.plant_id = pm.plant_id AND y.molecule_id = pm.molecule_id)), 0) AS seuls
       FROM plant_molecules pm WHERE pm.source = ? AND ${ss.sql}`,
    [...v.params, SOURCE_LOTUS, ...ss.params]
  );
  e.couples.aRetirer = Number(c.n);
  e.couples.liesAuLot = Number(c.lies);
  e.couples.sansLien = Number(c.seuls);
  e.couples.soutenus = e.couples.lotus - e.couples.aRetirer;

  const f = await fichesDesLots(b, lots);
  const { libres, designeesPar } = await fichesLibres(b, carte, structure, f.enBase, ids);
  e.fiches = {
    connues: f.connues,
    enBase: f.enBase.length,
    parProvenance: f.parProvenance,
    parArchive: f.parArchive,
    parDates: f.parDates,
    dejaRetirees: f.dejaRetirees,
    aRetirer: libres.length,
    gardees: f.enBase.length - libres.length,
    designeesPar,
    libres,
  };
  return e;
}

// ─── Le lot de retrait : verrou, journal, signe de vie ──────────────────────

class LotDeRetrait {
  constructor(b, id) {
    this.b = b;
    this.id = id;
    this.rang = 0;
    this.comptes = { liens_retires: 0, jugements_retires: 0, couples_retires: 0, fiches_retirees: 0 };
  }

  /** Dans la transaction d'un paquet : la ligne du journal et le signe de vie. */
  async noter(c, objet, cle, detail) {
    await c.query("INSERT INTO litterature_lot_journal (lot_id, rang, action, objet, cle, detail) VALUES (?, ?, 'paquet', ?, ?, ?)", [this.id, this.rang + 1, objet, cle, detail]);
    await this.battre(c);
  }

  async battre(c) {
    await c.query(
      `UPDATE litterature_lots SET etat = 'en cours', comptes = JSON_SET(JSON_OBJECT(${Object.keys(this.comptes).map(k => `'${k}', ?`).join(", ")}), '$.battement', UNIX_TIMESTAMP()) WHERE id = ?`,
      [...Object.values(this.comptes), this.id]
    );
  }

  async finir(etat, note = null) {
    await avecReprise(this.b, "lot de retrait", c =>
      c.query("UPDATE litterature_lots SET etat = ?, comptes = ?, note = CONCAT_WS(' ', note, ?), fini_le = CURRENT_TIMESTAMP WHERE id = ?", [
        etat,
        JSON.stringify(this.comptes),
        note,
        this.id,
      ])
    );
  }
}

// ─── Le passage ─────────────────────────────────────────────────────────────

/**
 * options : { appliquer, lots?, paquet?, ecrire?, rouvrir?, attente?, surEtape?, surPaquet? }.
 * `lots` restreint le retrait à ces lots d'application (pour les tests) ; par
 * défaut, tous les lots « lotus-application » d'avant le lot N2. `ecrire(ligne)`
 * reçoit l'avancement ; `rouvrir(ancienne)` rend une connexion neuve après une
 * coupure ; `surEtape(nom)` et `surPaquet(étape, n)` servent aux tests.
 */
export async function executer(conn, options = {}) {
  const { appliquer = false, lots = null, surEtape = () => {}, surPaquet = () => {} } = options;
  const paquet = Math.min(Math.max(Math.trunc(Number(options.paquet ?? PAQUET_RETRAIT)) || PAQUET_RETRAIT, 1), PAQUET);
  const b = { conn, rouvrir: options.rouvrir ?? null, attente: options.attente ?? 2000, ecrire: options.ecrire ?? (() => {}), rouvertures: 0 };
  const sortie = {
    ecrit: false,
    arrete: null,
    autrePassage: null,
    lotRetrait: null,
    lots: [],
    paquet,
    liens: { aRetirer: 0, retires: 0, gardes: 0, parStatut: {}, jugements: 0 },
    couples: { lotus: 0, autresSources: 0, aRetirer: 0, retires: 0, soutenus: 0, liesAuLot: 0, sansLien: 0 },
    fiches: { connues: 0, creees: 0, enBase: 0, parProvenance: 0, parArchive: 0, parDates: 0, dejaRetirees: 0, aRetirer: 0, retirees: 0, gardees: 0, designeesPar: {} },
    // Le total de plant_molecules au début du passage, dont la source « LOTUS (Wikidata) », et attendu après le retrait.
    plantMolecules: { avant: 0, lotus: 0, apres: 0 },
    fin: null,
    rouvertures: 0,
  };

  const tous = await lire(b, "lots", "SELECT id, etat, note, comptes, cree_le, fini_le FROM litterature_lots WHERE nature = 'lotus-application' ORDER BY id");
  const enCours = tous.filter(l => l.etat === "en cours");
  if (enCours.length) {
    sortie.arrete = `application LOTUS en cours (lot ${enCours.map(l => l.id).join(", ")}) : l'attendre ou l'interrompre (redémarrage), puis relancer`;
    return sortie;
  }
  const parTaxon = tous.filter(estParTaxon);
  if (parTaxon.length) {
    sortie.arrete =
      `une application « par taxon » existe (lot ${parTaxon.map(l => l.id).join(", ")}) : ce script retrouve les couples à retirer par leur source, ` +
      `et retirerait aussi les siens. Il ne se lance qu'avant elle`;
    return sortie;
  }
  const passages = await passagesDeRetrait(b);
  if (passages.vivant) {
    sortie.autrePassage = passages.vivant;
    if (appliquer) {
      sortie.arrete =
        `un autre passage --appliquer tourne (lot ${passages.vivant.lot}, dernier signe il y a ${passages.vivant.silence} s) : l'attendre, puis relancer. ` +
        `S'il s'est arrêté (processus tué), relancer dans ${Math.max(DELAI_VERROU_S - passages.vivant.silence, 0)} s : il sera tenu pour arrêté et ce passage reprendra où il en était`;
      return sortie;
    }
  }

  const vises = tous.filter(l => !lots || lots.includes(Number(l.id))).map(l => ({ id: Number(l.id), etat: l.etat, creeLe: l.cree_le, finiLe: l.fini_le }));
  sortie.lots = vises;
  if (!vises.length) return sortie;
  const ids = vises.map(l => l.id);
  const carte = chargerCarte();
  const structure = await avecReprise(b, "structure", c => lireStructure(c));

  b.ecrire("Comptage de ce qui reste à retirer…");
  const debut = await compter(b, vises, carte, structure);
  Object.assign(sortie.liens, { aRetirer: debut.liens.aRetirer, gardes: debut.liens.gardes, parStatut: debut.liens.parStatut });
  Object.assign(sortie.couples, debut.couples);
  const { libres: _libres, ...fiches } = debut.fiches;
  Object.assign(sortie.fiches, fiches, { creees: fiches.enBase });
  sortie.plantMolecules = { avant: debut.plantMolecules.total, lotus: debut.plantMolecules.lotus, apres: debut.plantMolecules.total - debut.couples.aRetirer };
  if (!appliquer) return sortie;

  // Le verrou : un lot de retrait, puis un dernier regard (deux passages lancés ensemble : le plus récent cède).
  for (const p of passages.perimes) {
    await avecReprise(b, "verrou", c =>
      c.query("UPDATE litterature_lots SET etat = 'interrompu', note = CONCAT_WS(' ', note, ?) WHERE id = ? AND etat = 'en cours'", [
        `Sans signe de vie depuis ${p.silence} s : tenu pour arrêté.`,
        p.lot,
      ])
    );
  }
  const [cree] = await avecReprise(b, "verrou", c =>
    c.query("INSERT INTO litterature_lots (nature, methode, etat, note, comptes) VALUES (?, 'A', 'en cours', ?, JSON_OBJECT('battement', UNIX_TIMESTAMP()))", [
      NATURE_RETRAIT,
      `deploy/nettoyage/n2-lotus-retrait.mjs : retrait des lots d'application ${ids.join(", ")}`,
    ])
  );
  const lot = new LotDeRetrait(b, Number(cree.insertId));
  sortie.lotRetrait = lot.id;
  const course = (await passagesDeRetrait(b, lot.id)).vivant;
  if (course && course.lot < lot.id) {
    await lot.finir("abandonné", `Un autre passage (lot ${course.lot}) tournait.`);
    sortie.arrete = `un autre passage --appliquer tourne (lot ${course.lot}) : l'attendre, puis relancer`;
    return sortie;
  }
  sortie.ecrit = true;
  b.ecrire(`Lot de retrait ${lot.id} : chaque paquet de ${paquet} lignes est une transaction, notée dans son journal.`);

  try {
    // 1. Les liens, avec leurs jugements.
    await surEtape("liens");
    const v = liensVises("l", ids);
    let dernier = 0;
    for (let n = 1; ; n++) {
      const lus = await lire(b, "liens", `SELECT l.id FROM litterature_liens l WHERE ${v.sql} AND l.id > ? ORDER BY l.id LIMIT ${paquet}`, [...v.params, dernier]);
      if (!lus.length) break;
      const idsLiens = lus.map(l => Number(l.id));
      dernier = idsLiens.at(-1);
      const r = await avecReprise(b, `litterature_liens, paquet ${n}`, c =>
        transaction(c, async t => {
          const j = await archiverEtRetirer(t, {
            table: "litterature_jugements",
            colonnes: structure.get("litterature_jugements"),
            ligne: ["id"],
            where: "t.lien_id IN (?)",
            params: [idsLiens],
            raison: "retrait de l'application LOTUS d'avant le lot N2 : jugement d'un lien retiré",
            origine: ORIGINE_N2,
          });
          const l = await archiverEtRetirer(t, {
            table: "litterature_liens",
            colonnes: structure.get("litterature_liens"),
            ligne: ["id"],
            where: `t.id IN (?) AND t.statut IN (${enListe(STATUTS_RETIRES)})`,
            params: [idsLiens, ...STATUTS_RETIRES],
            raison: "retrait de l'application LOTUS d'avant le lot N2 : lien de méthode A",
            origine: ORIGINE_N2,
          });
          lot.comptes.liens_retires += l.retirees;
          lot.comptes.jugements_retires += j.retirees;
          try {
            await lot.noter(t, "litterature_liens", `${idsLiens[0]}-${dernier}`, `${l.archivees} archivés, ${l.retirees} retirés ; ${j.retirees} jugements`);
          } catch (e) {
            lot.comptes.liens_retires -= l.retirees;
            lot.comptes.jugements_retires -= j.retirees;
            throw e;
          }
          return { l, j };
        })
      );
      lot.rang += 1;
      sortie.liens.retires += r.l.retirees;
      sortie.liens.jugements += r.j.retirees;
      b.ecrire(
        `litterature_liens : paquet ${n} — ${r.l.archivees} archivés, ${r.l.retirees} retirés${r.j.retirees ? ` (et ${r.j.retirees} jugements)` : ""} ; total ${nb(sortie.liens.retires)} / ${nb(sortie.liens.aRetirer)}`
      );
      await surPaquet("liens", n);
    }

    // 2. Les couples de source LOTUS qu'aucun lien ne soutient.
    await surEtape("couples");
    await avecReprise(b, "lot de retrait", c => lot.battre(c));
    let apres = null;
    for (let n = 1; ; n++) {
      const ss = sansSoutien("pm", ids);
      const lus = await lire(
        b,
        "couples",
        `SELECT pm.plant_id, pm.molecule_id FROM plant_molecules pm
          WHERE pm.source = ? ${apres ? "AND (pm.plant_id, pm.molecule_id) > (?, ?)" : ""} AND ${ss.sql}
          ORDER BY pm.plant_id, pm.molecule_id LIMIT ${paquet}`,
        [SOURCE_LOTUS, ...(apres ?? []), ...ss.params]
      );
      if (!lus.length) break;
      apres = [lus.at(-1).plant_id, lus.at(-1).molecule_id];
      const st = sansSoutien("t", ids);
      const r = await avecReprise(b, `plant_molecules, paquet ${n}`, c =>
        transaction(c, async t => {
          const x = await archiverEtRetirer(t, {
            table: "plant_molecules",
            colonnes: structure.get("plant_molecules"),
            ligne: ["plant_id", "molecule_id"],
            where: `(t.plant_id, t.molecule_id) IN (${lus.map(() => "(?, ?)").join(", ")}) AND t.source = ? AND ${st.sql}`,
            params: [...lus.flatMap(p => [p.plant_id, p.molecule_id]), SOURCE_LOTUS, ...st.params],
            raison: "retrait de l'application LOTUS d'avant le lot N2 : couple de source LOTUS qu'aucun lien ne soutient",
            origine: ORIGINE_N2,
          });
          lot.comptes.couples_retires += x.retirees;
          try {
            await lot.noter(t, "plant_molecules", `${lus[0].plant_id}:${lus[0].molecule_id}`, `${x.archivees} archivés, ${x.retirees} retirés`);
          } catch (e) {
            lot.comptes.couples_retires -= x.retirees;
            throw e;
          }
          return x;
        })
      );
      lot.rang += 1;
      sortie.couples.retires += r.retirees;
      b.ecrire(`plant_molecules : paquet ${n} — ${r.archivees} archivés, ${r.retirees} retirés ; total ${nb(sortie.couples.retires)} / ${nb(sortie.couples.aRetirer)}`);
      await surPaquet("couples", n);
    }

    // 3. Les fiches que plus rien ne désigne, recalculées une fois les liens retirés.
    await surEtape("fiches");
    const f = await fichesDesLots(b, vises);
    const { libres } = await fichesLibres(b, carte, structure, f.enBase, ids);
    await avecReprise(b, "lot de retrait", c => lot.battre(c));
    for (let i = 0, n = 1; i < libres.length; i += paquet, n++) {
      const morceau = libres.slice(i, i + paquet);
      const r = await avecReprise(b, `bibliography_entries, paquet ${n}`, c =>
        transaction(c, async t => {
          await archiverEtRetirer(t, {
            table: "litterature_fiches",
            colonnes: structure.get("litterature_fiches"),
            ligne: ["id"],
            where: "t.bibliography_entry_id IN (?)",
            params: [morceau],
            raison: "retrait de l'application LOTUS d'avant le lot N2 : provenance d'une fiche retirée",
            origine: ORIGINE_N2,
          });
          const x = await archiverEtRetirer(t, {
            table: "bibliography_entries",
            colonnes: structure.get("bibliography_entries"),
            ligne: ["id"],
            where: "t.id IN (?) AND t.entry_key LIKE 'l3-%'",
            params: [morceau],
            raison: "retrait de l'application LOTUS d'avant le lot N2 : fiche l3- que plus rien ne désigne",
            origine: ORIGINE_N2,
          });
          lot.comptes.fiches_retirees += x.retirees;
          try {
            await lot.noter(t, "bibliography_entries", `${morceau[0]}-${morceau.at(-1)}`, `${x.archivees} archivées, ${x.retirees} retirées`);
          } catch (e) {
            lot.comptes.fiches_retirees -= x.retirees;
            throw e;
          }
          return x;
        })
      );
      lot.rang += 1;
      sortie.fiches.retirees += r.retirees;
      b.ecrire(`bibliography_entries : paquet ${n} — ${r.archivees} archivées, ${r.retirees} retirées ; total ${nb(sortie.fiches.retirees)} / ${nb(libres.length)}`);
      await surPaquet("fiches", n);
    }

    // 4. Ce qui reste, recompté.
    await surEtape("fin");
    b.ecrire("Recomptage de la base…");
    const fin = await compter(b, vises, carte, structure);
    sortie.fin = {
      plantMolecules: fin.plantMolecules,
      liens: fin.liens.aRetirer,
      couples: fin.couples.aRetirer,
      fiches: fin.fiches.aRetirer,
    };
    sortie.rouvertures = b.rouvertures;
    await lot.finir("fini");
    return sortie;
  } catch (e) {
    sortie.rouvertures = b.rouvertures;
    try {
      await lot.finir("échec", `Arrêt : ${String(e?.message ?? e).slice(0, 300)}. Relancer la même commande pour reprendre.`);
    } catch {
      // le lot restera « en cours » : sans signe de vie, il sera tenu pour arrêté après DELAI_VERROU_S
    }
    throw e;
  }
}

export function decrire(r) {
  const titre = r.arrete ? "arrêté" : r.ecrit ? "appliqué" : "liste (rien n'est écrit)";
  const L = [`=== Retrait de l'application LOTUS — ${titre} ===`, ""];
  if (r.arrete) {
    L.push(`ARRÊT : ${r.arrete}. Rien n'a été écrit.`);
    return L.join("\n");
  }
  if (r.autrePassage) {
    L.push(
      `ATTENTION : un autre passage --appliquer tourne (lot ${r.autrePassage.lot}, dernier signe il y a ${r.autrePassage.silence} s) : ` +
        `ces nombres bougent pendant qu'il écrit. Relancer --liste une fois qu'il a fini.`,
      ""
    );
  }
  if (!r.lots.length) {
    L.push("Aucun lot « lotus-application » d'avant le lot N2 : rien à retirer.");
    return L.join("\n");
  }
  L.push(`Lots d'application d'avant le lot N2 : ${r.lots.map(l => `${l.id} (${l.etat})`).join(", ")}.`, "");
  L.push(r.ecrit ? "Au début de ce passage :" : "Dans la base, maintenant :");
  const s = Object.entries(r.liens.parStatut).map(([k, v]) => `${k} ${nb(v)}`).join(", ");
  L.push(`  Liens de méthode A de ces lots : ${s || "aucun"} — à retirer ${nb(r.liens.aRetirer)} ; gardés (validés ou rejetés par un administrateur) ${nb(r.liens.gardes)}.`);
  L.push(
    `  plant_molecules : ${nb(r.plantMolecules.avant)} couples, dont ${nb(r.couples.lotus)} de source « ${SOURCE_LOTUS} » ` +
      `et ${nb(r.couples.autresSources)} d'autres sources (jamais touchés).`
  );
  const autres = r.couples.aRetirer - r.couples.liesAuLot - r.couples.sansLien;
  L.push(
    `  Couples LOTUS à retirer : ${nb(r.couples.aRetirer)} (encore portés par un lien de ces lots ${nb(r.couples.liesAuLot)} ; ` +
      `sans lien, reste d'un passage coupé ${nb(r.couples.sansLien)}${autres ? ` ; portés seulement par des liens proposés ou rejetés ${nb(autres)}` : ""}) ; ` +
      `soutenus par un autre lien, gardés ${nb(r.couples.soutenus)}.`
  );
  L.push(
    `  Fiches l3- de ces lots : ${nb(r.fiches.connues)} connues (par leur provenance ${nb(r.fiches.parProvenance)}, par l'archive ${nb(r.fiches.parArchive)}, ` +
      `par les dates du lot ${nb(r.fiches.parDates)} — encore en base) ; ${nb(r.fiches.enBase)} encore en base, ${nb(r.fiches.dejaRetirees)} déjà retirées ; ` +
      `à retirer ${nb(r.fiches.aRetirer)}, gardées ${nb(r.fiches.gardees)}.`
  );
  for (const [ref, n] of Object.entries(r.fiches.designeesPar)) L.push(`    gardées car désignées par ${ref} : ${nb(n)}`);
  L.push(`  plant_molecules : ${nb(r.plantMolecules.avant)} couples maintenant, ${nb(r.plantMolecules.apres)} attendus après le retrait.`);
  L.push("Les lectures (litterature_lotus_*) et les lots d'application restent.", "");
  if (r.ecrit) {
    L.push(
      `Écrit par ce passage (lot de retrait ${r.lotRetrait}, paquets de ${r.paquet}) : ${nb(r.liens.retires)} liens (et ${nb(r.liens.jugements)} jugements), ` +
        `${nb(r.couples.retires)} couples, ${nb(r.fiches.retirees)} fiches, chacun archivé d'abord (archive_valeurs, origine « ${ORIGINE_N2} »).` +
        (r.rouvertures ? ` Connexion rouverte ${r.rouvertures} fois.` : "")
    );
    if (r.fin) {
      L.push(
        `À la fin de ce passage : plant_molecules ${nb(r.fin.plantMolecules.total)} couples, dont ${nb(r.fin.plantMolecules.lotus)} de source LOTUS ; ` +
          `restent à retirer ${nb(r.fin.liens)} liens, ${nb(r.fin.couples)} couples, ${nb(r.fin.fiches)} fiches.`
      );
    }
  } else {
    L.push("Rien n'a été écrit (--liste). Relancer avec --appliquer pour écrire ; --appliquer --fond le lance en tâche de fond.");
  }
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const o = lireOptionsN2(argv, ["--paquet", "--fond"]);
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  if (o.fond) {
    if (!o.appliquer) {
      console.error("--fond va avec --appliquer.");
      return 2;
    }
    const fichier = `/tmp/n2-lotus-retrait-${new Date().toISOString().replace(/[:.]/g, "-")}.log`;
    const sortie = openSync(fichier, "a");
    const enfant = spawn(process.execPath, [fileURLToPath(import.meta.url), ...argv.filter(a => a !== "--fond")], { detached: true, stdio: ["ignore", sortie, sortie], env: process.env });
    enfant.unref();
    console.log(`Passage lancé en tâche de fond (processus ${enfant.pid}) : fermer le Shell ne l'arrête pas.`);
    console.log(`Avancement : tail -f ${fichier}`);
    console.log("Où il en est, sans rien écrire : node deploy/nettoyage/n2-lotus-retrait.mjs");
    return 0;
  }
  if (o.appliquer) {
    // Le Shell fermé, le passage continue ; son journal reste dans la base (lot « retrait-lotus-n2 »).
    process.on("SIGHUP", () => {});
    process.stdout.on("error", () => {});
    process.stderr.on("error", () => {});
  }
  const ecrire = o.json ? () => {} : ligne => console.log(ligne);
  const conn = await ouvrir();
  const b = { conn };
  try {
    const r = await executer(conn, {
      appliquer: o.appliquer,
      paquet: o.paquet ?? PAQUET_RETRAIT,
      ecrire,
      rouvrir: async ancienne => {
        try {
          ancienne.destroy();
        } catch {
          // déjà fermée
        }
        b.conn = await ouvrir();
        return b.conn;
      },
    });
    console.log(o.json ? JSON.stringify(r, null, 2) : `\n${decrire(r)}`);
    return r.arrete ? 3 : 0;
  } finally {
    try {
      await b.conn.end();
    } catch {
      // déjà fermée
    }
  }
});
