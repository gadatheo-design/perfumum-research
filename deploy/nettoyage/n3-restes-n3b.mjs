#!/usr/bin/env node
/**
 * Lot N3e : les restes du lot N3b (décisions de Ted du 19.12, annexe n3e-decisions.tsv).
 *
 *   node deploy/nettoyage/n3-restes-n3b.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/n3e-decisions.tsv (une ligne par action, dans l'ordre où elles se font)
 * et n3e-verifies.tsv (écrit par n3b-verifier.mjs --partie=n3e d'après Wikidata et PubChem : le
 * P225 et le rang de chaque QID, la structure du CID). Le moteur des fusions fait le travail :
 * - « renommer genre » (étape 1 : E42, E61, E124) : nom et QID du genre, si le QID est « ok » ;
 * - « fusionner » : fusionner.mjs (plants ou molecules), règle de conflit de la fusion. Avant de
 *   fondre une fiche dans une matière rattachée sans QID (690128 dans 210018), le QID de la fiche
 *   absorbée est vidé, archivé : la fusion ne pose pas le QID d'un taxon sur une matière (lot N3a) ;
 * - « renommer espèce » (E20) : nom et nom latin ; le QID reste celui de la fiche, même quand son
 *   P225 diffère (Q932729 : « Acacia farnesiana ») — c'est la décision de Ted, et la ligne le dit ;
 * - « déplacer les couples » (420001 → 690175) : deplacerLignes, avec leurs sources et leurs liens ;
 * - « retirer les couples » (690128) : les couples dont la source dit l'un des mots de la valeur
 *   (« sans source » : source vide), avec leurs sources et leurs liens, archivés puis retirés ;
 * - « renommer matière », « noms vernaculaires » (ajoutés aux notes : plants n'a pas de champ de
 *   description ni de nom commun), « corriger » : un champ écrit ;
 * - « poser le QID » (330001) : si le P225 est le nom latin de la fiche sans l'auteur du nom
 *   (memeTaxon) ; les autres fiches qui portent ce QID doivent être celles que la ligne du QID
 *   dans n2-lotus-cibles.tsv lit (des variétés, des profils), sinon la ligne est signalée ;
 * - « structure PubChem » (1050026) : les champs « écrire » et « vider » de n3e-verifies.tsv, sauf
 *   si une autre molécule porte déjà ce CID ou cette InChIKey (signalé) ;
 * - « reporter vers les matières » (570071, 2293426, 2353321) : reporterVersMatiere (fusionner.mjs)
 *   crée la matière (catégorie : la colonne champ ; plante : la fiche dont le nom latin est la
 *   colonne vers, s'il y en a une seule), y reporte ce qui a un équivalent (recettes, liens
 *   d'articles, plantes), archive puis retire le reste, puis la molécule.
 * Une étape dont une ligne est signalée n'est pas appliquée (ses autres lignes non plus : un
 * déplacement manqué changerait ce que la fusion emporte). Chaque écriture est archivée d'abord
 * (archive_valeurs, origine « nettoyage-N3 »). Relancé, il ne fait rien de plus.
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { decrireOperation, decrireReport, deplacerLignes, fusionner, reporterVersMatiere, retirerLignes } from "./fusionner.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";
import { referencesDuDeplacement } from "./n3-corrections.mjs";
import { lireCibles, p225DeLaPreuve } from "./n3-restes.mjs";
import { ORIGINE_N3, colonnesDe, compter, ecrireChamps, egales, especeDeMatiere, lireFichierN3, memeTaxon, nomSansAuteur, vide } from "./n3b-commun.mjs";

export const FICHIER_DECISIONS = "n3e-decisions.tsv";
export const FICHIER_VERIFIES = "n3e-verifies.tsv";
const ETATS = ["à écrire", "écrite", "déjà", "signalée", "non appliquée"];

export const lireDecisions = () => lireFichierN3(FICHIER_DECISIONS, "n3e");
export const lireVerifies = () => lireFichierN3(FICHIER_VERIFIES, "n3e");

const montrer = v => (vide(v) ? "(vide)" : String(v));
const enListe = n => Array(n).fill("?").join(", ");
/** Deux valeurs de la base et d'un fichier : égales, en nombre quand ce sont des nombres. */
const memeValeur = (a, b) => {
  if (vide(a) || vide(b)) return vide(a) && vide(b);
  const x = Number(a);
  const y = Number(b);
  if (Number.isFinite(x) && Number.isFinite(y) && /^-?[\d.]+$/.test(String(a).trim()) && /^-?[\d.]+$/.test(String(b).trim())) return x === y;
  return egales(a, b);
};
const ETAT_DU_MOTEUR = { "a-faire": "à écrire", faite: "écrite", "deja-faite": "déjà", refusee: "signalée" };

async function lireLigne(conn, table, id) {
  const [[r]] = await conn.query(`SELECT * FROM \`${table}\` WHERE id = ?`, [id]);
  return r ?? null;
}

async function absorbeePar(conn, table, id) {
  const [[f]] = await conn.query("SELECT garde_id FROM fusions WHERE table_nom = ? AND absorbe_id = ?", [table, id]);
  return f ? Number(f.garde_id) : null;
}

/** La fiche d'une plante dont le nom latin (ou le nom) est ce taxon : une espèce E d'abord, puis une fiche qui n'est pas une matière. */
async function planteDuTaxon(conn, taxon) {
  if (vide(taxon)) return { plante: null, motif: null };
  const genre = String(taxon).trim().split(/\s+/)[0];
  const [r] = await conn.query(
    `SELECT p.id, p.name, p.latin_name, c.cle, ra.espece_id
       FROM plants p
       LEFT JOIN nettoyage_cles c ON c.table_nom = 'plants' AND c.ligne_id = p.id
       LEFT JOIN plante_rattachements ra ON ra.plant_id = p.id AND ra.type = 'matiere_de'
      WHERE p.latin_name LIKE ? OR p.name LIKE ?
      ORDER BY p.id`,
    [`${genre}%`, `${genre}%`]
  );
  const memes = r.filter(p => memeTaxon(p.latin_name || p.name, taxon) || memeTaxon(p.name, taxon));
  const especes = memes.filter(p => p.cle);
  const libres = memes.filter(p => p.espece_id === null);
  const choix = especes.length === 1 ? especes : especes.length ? [] : libres.length === 1 ? libres : [];
  if (choix.length === 1) {
    const p = choix[0];
    return { plante: { id: Number(p.id), nom: p.name, latin: p.latin_name, cle: p.cle ?? null }, motif: null };
  }
  if (!memes.length) return { plante: null, motif: `aucune fiche de plante « ${taxon} » : la matière est créée sans plante` };
  return { plante: null, motif: `plusieurs fiches « ${taxon} » (${memes.map(p => `${p.id}${p.cle ? ` ${p.cle}` : ""}`).join(", ")}) : la matière est créée sans plante, Ted la rattachera` };
}

/** Les autres fiches de plants qui portent ce QID. */
async function autresPorteurs(conn, qid, id) {
  const [r] = await conn.query("SELECT id, name FROM plants WHERE wikidata_qid = ? AND id <> ? ORDER BY id", [qid, id]);
  return r.map(x => ({ id: Number(x.id), nom: x.name }));
}

/** Le filtre SQL des couples d'une liste de mots de source (« KNApSAcK ; sans source ; enrichment »). */
export function filtreDesSources(valeur) {
  const mots = String(valeur ?? "").split(";").map(m => m.trim()).filter(Boolean);
  const parts = [];
  const params = [];
  for (const m of mots) {
    if (/^sans source$/i.test(m)) parts.push("(source IS NULL OR TRIM(source) = '')");
    else {
      parts.push("LOWER(source) LIKE ?");
      params.push(`%${m.toLowerCase()}%`);
    }
  }
  if (!parts.length) return null;
  return { sql: parts.join(" OR "), params, mots };
}

/** Une décision, évaluée (et appliquée quand `appliquer`). Rend la ligne du journal. */
async function traiter(conn, d, { appliquer, verifies, ciblesParQid }) {
  const l = {
    etape: String(d.etape ?? "").trim(),
    action: String(d.action ?? "").trim(),
    table: String(d.table ?? "").trim(),
    fiche: Number(d.fiche),
    vers: String(d.vers ?? "").trim(),
    champ: String(d.champ ?? "").trim(),
    valeur: String(d.valeur ?? "").trim(),
    qidDecide: String(d.QID ?? "").trim(),
    nomAttendu: String(d["nom attendu"] ?? "").trim(),
    raison: String(d.raison ?? "").trim(),
    etat: null,
    motif: null,
  };
  const signaler = motif => Object.assign(l, { etat: "signalée", motif });
  const raison = quoi => `N3e (étape ${l.etape}) : ${quoi}${l.raison ? ` ; ${l.raison}` : ""}`;
  const verifie = (champ, quoi = l.qidDecide) => verifies.find(v => Number(v.fiche) === l.fiche && String(v["QID ou CID"]).trim() === quoi && (!champ || v.champ === champ));
  /** Écrit des champs d'une fiche (archive d'abord), ou dit ce qui serait écrit. */
  const ecrire = async (table, id, avant, apres, texte) => {
    const change = Object.keys(apres).filter(c => !memeValeur(avant[c], apres[c]));
    if (!change.length) return Object.assign(l, { etat: "déjà" });
    l.avant = Object.fromEntries(change.map(c => [c, avant[c] ?? null]));
    l.apres = Object.fromEntries(change.map(c => [c, apres[c]]));
    if (!appliquer) return Object.assign(l, { etat: "à écrire" });
    await ecrireChamps(conn, table, id, l.avant, l.apres, raison(texte));
    return Object.assign(l, { etat: "écrite" });
  };

  if (!Number.isInteger(l.fiche) || l.fiche <= 0) return signaler(`« ${d.fiche} » n'est pas un identifiant de fiche`);
  if (!["plants", "molecules"].includes(l.table)) return signaler(`table « ${l.table} » hors du lot`);

  // Les actions sur une fiche qui peut avoir été absorbée par une étape précédente (relance).
  if (l.action === "fusionner") {
    const garde = Number(l.vers);
    if (!Number.isInteger(garde) || garde <= 0) return signaler(`fiche gardée « ${l.vers} » illisible`);
    const avantFusion = async () => {
      // Une fiche fondue dans une matière rattachée sans QID : son QID n'y passe pas (règle du lot N3a).
      if (l.table !== "plants") return;
      const a = await lireLigne(conn, "plants", l.fiche);
      const g = await lireLigne(conn, "plants", garde);
      if (!a || !g || vide(a.wikidata_qid) || !vide(g.wikidata_qid) || !(await especeDeMatiere(conn, garde))) return;
      l.qidRetire = a.wikidata_qid;
      if (appliquer) await ecrireChamps(conn, "plants", l.fiche, { wikidata_qid: a.wikidata_qid }, { wikidata_qid: null }, raison(`QID ${a.wikidata_qid} de ${l.fiche} vidé avant sa fusion dans la matière ${garde}`));
    };
    if (appliquer) {
      // D'abord ce que dirait la fusion, sans écrire : un refus n'écrit rien, pas même le QID.
      const essai = await fusionner(conn, { table: l.table, garde, absorbe: l.fiche, raison: raison(`fusion ${l.fiche} → ${garde}`), appliquer: false, origine: ORIGINE_N3 });
      if (essai.etat === "refusee") return Object.assign(l, { operation: essai, etat: "signalée", motif: essai.motif });
      if (essai.etat === "deja-faite") return Object.assign(l, { operation: essai, etat: "déjà" });
    }
    await avantFusion();
    const r = await fusionner(conn, { table: l.table, garde, absorbe: l.fiche, raison: raison(`fusion ${l.fiche} → ${garde}`), appliquer, origine: ORIGINE_N3 });
    return Object.assign(l, { operation: r, etat: ETAT_DU_MOTEUR[r.etat], motif: r.motif ?? null });
  }

  if (l.action === "reporter vers les matières") {
    if (l.table !== "molecules") return signaler("seules les molécules se reportent vers les matières dans ce lot");
    const m = await lireLigne(conn, "molecules", l.fiche);
    const { plante, motif } = await planteDuTaxon(conn, l.vers);
    Object.assign(l, { plante, plantemotif: motif, nom: m?.name ?? null });
    const matiere = {
      name: l.valeur,
      category: l.champ,
      latin_name: plante?.latin ?? undefined,
      plant_id: plante?.id ?? undefined,
      olfactive_profile: vide(m?.olfactiveProfile) ? undefined : m.olfactiveProfile,
      notes: [m?.notes, `Fiche née de la molécule ${l.fiche} « ${m?.name ?? "?"} » (lot N3e) : ${l.raison}`].filter(x => !vide(x)).join("\n"),
    };
    const r = await reporterVersMatiere(conn, { table: "molecules", id: l.fiche, matiere, raison: raison(`report de la molécule ${l.fiche}`), appliquer, origine: ORIGINE_N3 });
    return Object.assign(l, { report: r, etat: ETAT_DU_MOTEUR[r.etat], motif: r.motif ?? null });
  }

  if (l.action === "déplacer les couples" || l.action === "retirer les couples") {
    const fiche = await lireLigne(conn, "plants", l.fiche);
    if (!fiche) {
      const garde = await absorbeePar(conn, "plants", l.fiche);
      if (garde) return Object.assign(l, { etat: "déjà", motif: null, absorbee: garde });
      return signaler(`fiche ${l.fiche} absente de plants`);
    }
    l.nom = fiche.name;
    let filtre = null;
    if (l.action === "retirer les couples") {
      filtre = filtreDesSources(l.valeur);
      if (!filtre) return signaler("aucune source dite : rien à retirer");
    } else {
      const vers = await lireLigne(conn, "plants", Number(l.vers));
      if (!vers) return signaler(`fiche ${l.vers} absente de plants`);
      l.versNom = vers.name;
    }
    const [couples] = await conn.query(
      `SELECT molecule_id, source, percentage FROM plant_molecules WHERE plant_id = ?${filtre ? ` AND (${filtre.sql})` : ""} ORDER BY molecule_id`,
      [l.fiche, ...(filtre?.params ?? [])]
    );
    l.couples = couples.map(c => ({ molecule: Number(c.molecule_id), source: c.source ?? null, percentage: c.percentage === null ? null : Number(c.percentage) }));
    const parSource = new Map();
    for (const c of l.couples) parSource.set(c.source ?? "(sans source)", (parSource.get(c.source ?? "(sans source)") ?? 0) + 1);
    l.parSource = [...parSource].map(([source, n]) => ({ source, couples: n })).sort((a, b) => b.couples - a.couples || a.source.localeCompare(b.source));
    if (!l.couples.length) return Object.assign(l, { etat: "déjà" });
    const ids = l.couples.map(c => c.molecule);
    if (l.action === "déplacer les couples") {
      const [[n]] = await conn.query(`SELECT COUNT(*) AS n FROM plant_molecules WHERE plant_id = ? AND molecule_id IN (${enListe(ids.length)})`, [Number(l.vers), ...ids]);
      l.conflits = Number(n.n);
    }
    const travail = async c => {
      const args = { cible: "plants", de: l.fiche, references: referencesDuDeplacement(ids), appliquer, origine: ORIGINE_N3 };
      return l.action === "déplacer les couples"
        ? deplacerLignes(c, { ...args, vers: Number(l.vers), raison: raison(`couples de ${l.fiche} déplacés vers ${l.vers}`) })
        : retirerLignes(c, { ...args, raison: raison(`couples douteux de ${l.fiche} retirés (${filtre.mots.join(", ")})`) });
    };
    l.bilans = appliquer ? await enTransaction(conn, travail) : await travail(conn);
    return Object.assign(l, { etat: appliquer ? "écrite" : "à écrire" });
  }

  const fiche = await lireLigne(conn, l.table, l.fiche);
  if (!fiche) {
    const garde = await absorbeePar(conn, l.table, l.fiche);
    return signaler(`fiche ${l.fiche} absente de ${l.table}${garde ? ` : absorbée par ${garde}` : ""}`);
  }
  l.nom = fiche.name;

  if (l.action === "renommer genre") {
    const v = verifie("wikidata_qid");
    if (!v || v.verdict !== "ok") return signaler(`${l.qidDecide} n'est pas « ok » dans ${FICHIER_VERIFIES}${v ? ` (${v.verdict} : ${v.preuve})` : ""}`);
    const p225 = p225DeLaPreuve(v.preuve, l.qidDecide);
    if (!p225 || !memeTaxon(p225, l.nomAttendu)) return signaler(`le P225 de ${l.qidDecide} (« ${p225 ?? "?"} ») n'est pas « ${l.nomAttendu} »`);
    if (!/rang genre/.test(v.preuve)) return signaler(`${l.qidDecide} n'est pas de rang genre : ${v.preuve}`);
    const espece = await especeDeMatiere(conn, l.fiche);
    if (espece) return signaler(`matière rattachée à ${espece} : pas de QID de taxon sur une matière (règle du lot N3a)`);
    if (!vide(fiche.wikidata_qid) && !egales(fiche.wikidata_qid, l.qidDecide)) return signaler(`la fiche porte ${fiche.wikidata_qid}, pas ${l.qidDecide} ni rien`);
    const autres = await autresPorteurs(conn, l.qidDecide, l.fiche);
    if (autres.length) return signaler(`${l.qidDecide} est déjà porté par ${autres.map(a => `${a.id} « ${a.nom} »`).join(", ")}`);
    const c = ciblesParQid.get(l.qidDecide);
    l.cible = c ? `cible « ${c["fiche cible"]} » dans n2-lotus-cibles.tsv` : "absente de n2-lotus-cibles.tsv";
    return ecrire("plants", l.fiche, fiche, { [l.champ]: l.valeur, wikidata_qid: l.qidDecide }, `${l.champ} « ${l.valeur} », QID ${l.qidDecide}`);
  }

  if (l.action === "renommer espèce") {
    const champs = l.champ.split(",").map(c => c.trim()).filter(Boolean);
    const v = verifie("wikidata_qid");
    if (l.qidDecide) {
      if (!egales(fiche.wikidata_qid, l.qidDecide)) return signaler(`la fiche porte ${montrer(fiche.wikidata_qid)}, pas ${l.qidDecide} : changée depuis la décision`);
      const p225 = v ? p225DeLaPreuve(v.preuve, l.qidDecide) : null;
      l.qid = v?.verdict === "ok"
        ? `${l.qidDecide} gardé, P225 « ${p225} »`
        : `${l.qidDecide} gardé (décision de Ted) ; son P225 est « ${p225 ?? "?"} », pas « ${l.nomAttendu} » : à revoir par Ted`;
    }
    return ecrire("plants", l.fiche, fiche, Object.fromEntries(champs.map(c => [c, l.valeur])), `${champs.join(", ")} « ${l.valeur} »`);
  }

  if (l.action === "renommer matière" || l.action === "corriger") {
    if (!(await colonnesDe(conn, l.table)).includes(l.champ)) return signaler(`colonne ${l.table}.${l.champ} absente`);
    return ecrire(l.table, l.fiche, fiche, { [l.champ]: l.valeur }, `${l.champ} ${montrer(fiche[l.champ])} → ${l.valeur}`);
  }

  if (l.action === "noms vernaculaires") {
    if (!(await colonnesDe(conn, l.table)).includes(l.champ)) return signaler(`colonne ${l.table}.${l.champ} absente`);
    const actuel = fiche[l.champ];
    if (!vide(actuel) && String(actuel).includes(l.valeur)) return Object.assign(l, { etat: "déjà" });
    const nouveau = vide(actuel) ? l.valeur : `${String(actuel).replace(/\s+$/, "")}\n${l.valeur}`;
    return ecrire(l.table, l.fiche, fiche, { [l.champ]: nouveau }, `${l.champ} complété : « ${l.valeur} »`);
  }

  if (l.action === "poser le QID") {
    const qid = l.valeur || l.qidDecide;
    const v = verifie("wikidata_qid", qid);
    if (!v || v.verdict !== "ok") return signaler(`${qid} n'est pas « ok » dans ${FICHIER_VERIFIES}${v ? ` (${v.verdict} : ${v.preuve})` : ""}`);
    const p225 = p225DeLaPreuve(v.preuve, qid);
    const sien = fiche.latin_name || fiche.name;
    l.comparaison = `P225 « ${p225 ?? "?"} » ; nom latin « ${sien} » (sans l'auteur : « ${nomSansAuteur(sien)} »)`;
    if (!p225 || !memeTaxon(p225, l.nomAttendu || p225) || !memeTaxon(p225, sien)) return signaler(`le P225 de ${qid} (« ${p225 ?? "?"} ») n'est pas le nom latin de la fiche (« ${sien} »)`);
    const espece = await especeDeMatiere(conn, l.fiche);
    if (espece) return signaler(`matière rattachée à ${espece} : pas de QID de taxon sur une matière (règle du lot N3a)`);
    const c = ciblesParQid.get(qid);
    const lues = new Set(String(c?.["fiches lues"] ?? "").split(/[,\s]+/).filter(Boolean).map(Number));
    const autres = await autresPorteurs(conn, qid, l.fiche);
    l.autres = autres.map(a => `${a.id} « ${a.nom} »`);
    const etrangeres = autres.filter(a => !lues.has(a.id));
    if (etrangeres.length) return signaler(`${qid} est aussi porté par ${etrangeres.map(a => `${a.id} « ${a.nom} »`).join(", ")}, hors des fiches lues de sa ligne dans n2-lotus-cibles.tsv`);
    l.cible = c ? `cible « ${c["fiche cible"]} » dans n2-lotus-cibles.tsv` : "absente de n2-lotus-cibles.tsv";
    return ecrire("plants", l.fiche, fiche, { wikidata_qid: qid }, `QID ${montrer(fiche.wikidata_qid)} → ${qid} (${l.comparaison})`);
  }

  if (l.action === "structure PubChem") {
    const cid = l.valeur.replace(/^CID\s*/i, "").trim();
    const lignes = verifies.filter(v => Number(v.fiche) === l.fiche && String(v["QID ou CID"]).trim() === `CID ${cid}`);
    if (!lignes.length) return signaler(`aucune ligne « CID ${cid} » pour ${l.fiche} dans ${FICHIER_VERIFIES}`);
    const colonnes = await colonnesDe(conn, "molecules");
    const apres = {};
    l.absentes = [];
    for (const v of lignes) {
      if (!colonnes.includes(v.champ)) {
        l.absentes.push(v.champ);
        continue;
      }
      if (v.verdict === "écrire") apres[v.champ] = v.valeur;
      else if (v.verdict === "vider") apres[v.champ] = null;
      else return signaler(`verdict « ${v.verdict} » pour ${v.champ} : ni « écrire » ni « vider »`);
    }
    // Une autre molécule qui porte déjà ce CID ou cette InChIKey : écrire ferait un doublon.
    const doublons = [];
    for (const c of ["pubchem_cid", "inchi_key"]) {
      if (vide(apres[c])) continue;
      const [r] = await conn.query(`SELECT id, name FROM molecules WHERE \`${c}\` = ? AND id <> ?`, [apres[c], l.fiche]);
      doublons.push(...r.map(x => `${x.id} « ${x.name} » (${c})`));
    }
    if (doublons.length) return signaler(`la structure du CID ${cid} est déjà portée par ${doublons.join(", ")} : une fusion, pas une écriture`);
    return ecrire("molecules", l.fiche, fiche, apres, `structure du CID ${cid}`);
  }

  return signaler(`action « ${l.action} » inconnue`);
}

export async function executer(conn, { appliquer = false, decisions = null, verifies = null, cibles = null } = {}) {
  const lesDecisions = decisions ?? lireDecisions();
  const lesVerifies = verifies ?? lireVerifies();
  const ciblesParQid = new Map((cibles ?? lireCibles()).map(c => [c.QID, c]));
  const contexte = { verifies: lesVerifies, ciblesParQid };
  const sortie = { ecrit: false, lignes: [], bloquees: [], comptes: {} };

  // D'abord sans écrire : une étape dont une ligne est signalée n'est pas appliquée.
  const essai = [];
  for (const d of lesDecisions) essai.push(await traiter(conn, d, { appliquer: false, ...contexte }));
  if (!appliquer) {
    sortie.lignes = essai;
  } else {
    const bloquees = new Set(essai.filter(l => l.etat === "signalée").map(l => l.etape));
    for (const [i, d] of lesDecisions.entries()) {
      const etape = String(d.etape ?? "").trim();
      if (bloquees.has(etape)) {
        sortie.lignes.push({ ...essai[i], etat: essai[i].etat === "signalée" ? "signalée" : "non appliquée", motif: essai[i].motif ?? `étape ${etape} signalée : rien n'en est écrit` });
        continue;
      }
      const l = await traiter(conn, d, { appliquer: true, ...contexte });
      sortie.lignes.push(l);
      if (l.etat === "écrite") sortie.ecrit = true;
      if (l.etat === "signalée") bloquees.add(etape);
    }
    sortie.bloquees = [...bloquees].sort();
  }
  const c = compter(sortie.lignes, ETATS);
  sortie.comptes = { aEcrire: c["à écrire"], ecrites: c["écrite"], deja: c["déjà"], signalees: c["signalée"], nonAppliquees: c["non appliquée"] };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Restes du lot N3b (n3e-decisions.tsv) ==="];
  let etape = null;
  for (const l of r.lignes) {
    if (l.etape !== etape) {
      etape = l.etape;
      out.push(`--- étape ${etape}`);
    }
    const tete = `${l.action} : ${l.table} ${l.fiche}${l.nom ? ` « ${l.nom} »` : ""}`;
    const etat = l.etat === "signalée" ? "SIGNALÉE" : l.etat;
    if (l.operation) {
      out.push(`${etat} : ${tete}${l.etat === "signalée" ? ` : ${l.motif}` : ""}`);
      if (l.qidRetire) out.push(`    QID ${l.qidRetire} de ${l.fiche} vidé d'abord (archivé) : la fiche gardée est une matière rattachée, sans QID`);
      if (l.etat !== "signalée" && l.etat !== "déjà") for (const x of decrireOperation(l.operation)) out.push(`    ${x}`);
    } else if (l.report) {
      out.push(`${etat} : ${tete}${l.etat === "signalée" ? ` : ${l.motif}` : ""}`);
      out.push(`    plante : ${l.plante ? `${l.plante.id} « ${l.plante.nom} »${l.plante.cle ? ` (${l.plante.cle})` : ""}` : l.plantemotif ?? "aucune demandée"}`);
      if (l.etat !== "signalée" && l.etat !== "déjà") for (const x of decrireReport(l.report)) out.push(`    ${x}`);
    } else if (l.couples) {
      const quoi = l.action === "déplacer les couples" ? `vers ${l.vers}${l.versNom ? ` « ${l.versNom} »` : ""}` : `sources « ${l.valeur} »`;
      out.push(`${etat} : ${tete}, ${quoi} : ${l.couples.length} couples${l.conflits ? `, dont ${l.conflits} déjà sur ${l.vers} (gardés, complétés)` : ""}${l.etat === "signalée" ? ` : ${l.motif}` : ""}`);
      for (const s of l.parSource ?? []) out.push(`    ${s.couples}\t${s.source}`);
      for (const b of l.bilans ?? []) if (b.lignes) out.push(`    ${b.table}.${b.reference} : ${b.lignes} lignes`);
    } else if (l.etat === "signalée" || l.etat === "non appliquée") out.push(`${etat} : ${tete} : ${l.motif}`);
    else if (l.etat === "déjà") out.push(`déjà : ${tete}${l.absorbee ? ` (absorbée par ${l.absorbee})` : ""}`);
    else {
      const champs = Object.keys(l.apres ?? {}).map(c => `${c} ${montrer(l.avant[c])} → ${montrer(l.apres[c])}`);
      out.push(`${etat} : ${tete} : ${champs.join(" ; ")}`);
    }
    if (l.qid) out.push(`    QID : ${l.qid}`);
    if (l.comparaison) out.push(`    ${l.comparaison}`);
    if (l.autres?.length) out.push(`    portent aussi ce QID (fiches lues de sa ligne) : ${l.autres.join(", ")}`);
    if (l.cible) out.push(`    ${l.cible}`);
    if (l.absentes?.length) out.push(`    colonnes absentes de molecules, non écrites : ${l.absentes.join(", ")}`);
  }
  const c = r.comptes;
  out.push(`Total : ${c.ecrites} écrites, ${c.aEcrire} à écrire, ${c.deja} déjà faites, ${c.signalees} signalées, ${c.nonAppliquees} non appliquées.`);
  if (r.bloquees?.length) out.push(`Étapes non appliquées (une ligne signalée) : ${r.bloquees.join(", ")}.`);
  out.push(r.ecrit ? `Écrit : chaque ligne archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit.");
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
