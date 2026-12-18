#!/usr/bin/env node
/**
 * Lot N3b, C : quatre structures fausses, deux extraits et une huile parmi les molécules
 * (annexe n3-molecules.tsv).
 *
 *   node deploy/nettoyage/n3-molecules.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/n3-molecules-verifiees.tsv (écrit par n3b-verifier.mjs
 * --partie=molecules, d'après PubChem, par le numéro CAS) : une ligne par champ de structure, avec
 * la valeur de PubChem et un verdict. Pour chaque molécule :
 * - « corriger » : le numéro CAS de la fiche doit être celui de la ligne ; chaque champ qui diffère
 *   de PubChem est écrit, en une fois, la fiche archivée d'abord. Un champ dont la valeur actuelle
 *   était relevée et a changé depuis, ou un CID / une InChIKey déjà portés par une autre molécule
 *   (un doublon, qui relève d'une fusion), font signaler la molécule, sans rien écrire ;
 * - « laisser » : rien ;
 * - « à trancher » : signalée ;
 * - « vers les matières » (Cade, extraits) : signalée, laissée en place. Le moteur des fusions ne
 *   reporte pas une fiche d'une table vers une autre (molecules → raw_materials) : le script compte
 *   ce qui la désigne, et n'invente pas ce report.
 * Relancé, il ne fait rien de plus.
 */
import { chargerCarte, lancer, lireStructure, ouvrir, q, referencesVers } from "./commun.mjs";
import { lireOptionsN2 } from "./n2-commun.mjs";
import { ORIGINE_N3, compter, ecrireChamps, egales, lireFichierN3, relevee, vide } from "./n3b-commun.mjs";

export const FICHIER = "n3-molecules-verifiees.tsv";
export const CHAMPS = ["pubchem_cid", "inchi_key", "inchi", "smiles", "formula", "chemicalFormula", "molecularWeight", "exact_mass", "iupac_name"];
const ENTIERS = new Set(["pubchem_cid", "molecularWeight"]);
const ETATS = ["à corriger", "corrigée", "déjà", "laissée", "signalée"];

export function lireDecisions() {
  return lireFichierN3(FICHIER, "molecules");
}

/** Une valeur de la base écrite comme le fichier l'écrit. */
function commeLeFichier(champ, v) {
  if (v === null || v === undefined || v === "") return "";
  if (champ === "exact_mass") return Number(v).toFixed(6);
  if (champ === "molecularWeight") return String(Math.round(Number(v)));
  return String(v);
}
const versLaBase = (champ, v) => (ENTIERS.has(champ) ? Number(v) : v);

export async function executer(conn, { appliquer = false, decisions = null } = {}) {
  const sortie = { ecrit: false, molecules: [], comptes: {} };
  const parMolecule = new Map();
  for (const d of decisions ?? lireDecisions()) {
    const id = Number(d["molécule"]);
    if (!parMolecule.has(id)) parMolecule.set(id, []);
    parMolecule.get(id).push(d);
  }
  let carte = null;
  let structure = null;
  for (const [id, lignes] of parMolecule) {
    const premiere = lignes[0];
    const m = { molecule: id, nom: premiere.nom, cas: premiere.CAS ?? "", verdicts: [...new Set(lignes.map(l => l.verdict))], etat: null, motif: null, avant: {}, apres: {}, preuve: premiere.preuve ?? "" };
    sortie.molecules.push(m);
    const signaler = motif => Object.assign(m, { etat: "signalée", motif, apres: {} });
    if (!Number.isInteger(id) || id <= 0) {
      signaler(`molécule « ${premiere["molécule"]} » illisible`);
      continue;
    }
    const [[f]] = await conn.query(`SELECT id, name, cas_number, ${CHAMPS.map(q).join(", ")} FROM molecules WHERE id = ?`, [id]);
    if (!f) {
      signaler(`molécule ${id} absente de molecules`);
      continue;
    }
    m.nomBase = f.name;
    if (m.verdicts.includes("vers les matières")) {
      carte ??= chargerCarte();
      structure ??= await lireStructure(conn);
      const refs = (await referencesVers(conn, carte, structure, "molecules", [id])).filter(r => r.categorie !== "journal");
      m.references = refs.map(r => ({ reference: r.reference, lignes: r.lignes }));
      signaler(`à ranger parmi les matières premières (décision de Ted) ; le moteur ne reporte pas d'une table vers une autre : laissée en place, ${refs.reduce((s, r) => s + r.lignes, 0)} ligne(s) la désignent`);
      continue;
    }
    if (m.verdicts.some(v => v !== "corriger" && v !== "laisser")) {
      signaler(`à trancher : ${m.preuve}`);
      continue;
    }
    if (m.verdicts.includes("laisser") && !m.verdicts.includes("corriger")) {
      m.etat = "laissée";
      continue;
    }
    if (!vide(m.cas) && !egales(f.cas_number, m.cas)) {
      signaler(`la fiche porte le CAS « ${f.cas_number ?? "(vide)"} », pas « ${m.cas} »`);
      continue;
    }
    const changees = [];
    for (const l of lignes.filter(x => x.verdict === "corriger")) {
      const champ = l.champ;
      if (!CHAMPS.includes(champ)) {
        changees.push(`champ « ${champ} » hors du lot`);
        continue;
      }
      const pub = l["valeur PubChem"] ?? "";
      if (vide(pub)) continue;
      const base = commeLeFichier(champ, f[champ]);
      if (base === pub) continue;
      if (relevee(l["valeur actuelle"]) && !egales(base, l["valeur actuelle"])) {
        changees.push(`${champ} vaut « ${base || "(vide)"} », pas « ${l["valeur actuelle"]} » relevée`);
        continue;
      }
      m.avant[champ] = f[champ];
      m.apres[champ] = versLaBase(champ, pub);
    }
    if (changees.length) {
      signaler(`changée depuis la lecture : ${changees.join(" ; ")}`);
      continue;
    }
    // Un CID ou une InChIKey déjà portés par une autre molécule : un doublon, qui relève d'une fusion.
    const conditions = [];
    const params = [];
    for (const champ of ["pubchem_cid", "inchi_key"]) {
      if (m.apres[champ] === undefined) continue;
      conditions.push(`${q(champ)} = ?`);
      params.push(m.apres[champ]);
    }
    if (conditions.length) {
      const [autres] = await conn.query(`SELECT id, name FROM molecules WHERE id <> ? AND (${conditions.join(" OR ")}) ORDER BY id`, [id, ...params]);
      if (autres.length) {
        signaler(`${autres.map(a => `${a.id} « ${a.name} »`).join(", ")} porte déjà ce CID ou cette InChIKey : un doublon, à fusionner d'abord (fusionner.mjs), rien n'est écrit`);
        continue;
      }
    }
    m.etat = Object.keys(m.apres).length ? "à corriger" : "déjà";
  }

  if (appliquer) {
    for (const m of sortie.molecules.filter(x => x.etat === "à corriger")) {
      await ecrireChamps(conn, "molecules", m.molecule, m.avant, m.apres, `N3b (n3-molecules) : structure corrigée par PubChem (${Object.keys(m.apres).join(", ")}) ; ${m.preuve}`);
      m.etat = "corrigée";
      sortie.ecrit = true;
    }
  }
  const c = compter(sortie.molecules, ETATS);
  sortie.comptes = { aCorriger: c["à corriger"], ecrites: c["corrigée"], deja: c["déjà"], laissees: c["laissée"], signalees: c["signalée"] };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Molécules (n3-molecules-verifiees.tsv) ==="];
  for (const m of r.molecules) {
    const tete = `${m.molecule} ${m.nomBase ?? m.nom}${m.cas ? ` (CAS ${m.cas})` : ""}`;
    if (m.etat === "signalée") {
      out.push(`SIGNALÉE ${tete} : ${m.motif}`);
      for (const x of m.references ?? []) out.push(`    ${x.reference} : ${x.lignes}`);
    } else if (m.etat === "à corriger" || m.etat === "corrigée") {
      out.push(`${m.etat} : ${tete} :`);
      for (const c of Object.keys(m.apres)) out.push(`    ${c} : ${m.avant[c] ?? "(vide)"} → ${m.apres[c]}`);
    } else out.push(`${m.etat} : ${tete}`);
  }
  const c = r.comptes;
  out.push(`Total : ${c.ecrites} corrigées, ${c.aCorriger} à corriger, ${c.deja} déjà justes, ${c.laissees} laissées, ${c.signalees} signalées.`);
  out.push(r.ecrit ? `Écrit : molecules, chaque fiche archivée d'abord (archive_valeurs, origine « ${ORIGINE_N3} »).` : "Rien n'a été écrit (--liste).");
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
