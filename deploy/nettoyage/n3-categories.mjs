#!/usr/bin/env node
/**
 * Lot N3d : les catégories (annexe C-categories.tsv, accord de Ted du 15.12).
 *
 *   node deploy/nettoyage/n3-categories.mjs [--liste|--appliquer] [--json]
 *
 * Lit deploy/nettoyage/n3/C-categories.tsv (C1, C5) et n3d-categories-verifiees.tsv (C4, C6 : écrit
 * par n3b-verifier.mjs --partie=categories d'après Wikidata) :
 * - C1, matière animale rangée parmi les plantes (5 fiches) : une matière première nouvelle,
 *   catégorie « matiere_animale », famille « animal », reprend le nom, le nom latin, la signature
 *   olfactive et les notes de la fiche ; sa composition (plant_molecules → raw_material_molecules)
 *   et ses liens d'articles (entity_type « raw_material ») y sont reportés ; puis la fiche de plante
 *   est retirée comme une suppression (fusionner.mjs, reporterVersMatiere : les autres liens
 *   archivés puis retirés, une matière qui la désignait par plant_id vidée, la fiche archivée) ;
 * - C4, nom latin rempli en français (25) : le binôme écrit quand Wikidata donne une seule réponse de
 *   rang espèce (verdict « écrire ») et que la fiche porte encore le nom relevé ; « signaler » sinon.
 *   Une autre fiche qui porte déjà ce binôme est dite (doublon possible : Ted tranche) ;
 * - C5, règne rempli avec un nom de molécule ou d'odeur (19) : kingdom = « Plantae » si la fiche
 *   porte encore la valeur relevée ;
 * - C6, fiche nommée par un QID (2) : son libellé devient son nom (verdict « écrire ») ; sans
 *   libellé, la fiche est masquée (plantes_masquees, raison « C6 … ») ;
 * - C8, couples venus d'une source sur la pyrolyse : rôle « fumée » (migration du lot), notes
 *   complétées de « dans sa fumée, selon la source ». La source est reconnue par « pyroly » (pyrolyse,
 *   pyrolysis) ; --liste les compte par source : 476 attendus sur la copie du 14.12.
 * C2 (rangs de classification) est masqué par n3-masquer ; C3 et les extraits rangés parmi les
 * molécules (lot N3e, n3-restes-n3b) ne sont pas de ce script. Chaque écriture est archivée d'abord
 * (archive_valeurs, origine « nettoyage-N3 »). Relancé, il ne fait rien de plus.
 */
import { enTransaction, lancer, ouvrir, q } from "./commun.mjs";
import { decrireReport, reporterVersMatiere } from "./fusionner.mjs";
import { annexe, lireOptionsN2, lireTsv } from "./n2-commun.mjs";
import { ORIGINE_N3, colonnesDe, compter, ecrireChamps, egales, lireFichierN3, vide } from "./n3b-commun.mjs";
import { lireMasques, masquer, tableDesMasques } from "./masques.mjs";

export const FICHIER_ANNEXE = "C-categories.tsv";
export const FICHIER_VERIFIE = "n3d-categories-verifiees.tsv";
export const PROBLEMES = {
  C1: "matière animale rangée parmi les plantes",
  C5: "règne mal rempli",
};
/** Une source sur la pyrolyse (C8). */
export const PYROLYSE = ["pyroly", "pyrolis"];
export const NOTE_FUMEE = "dans sa fumée, selon la source";
const ETATS = ["à écrire", "écrite", "déjà", "signalée"];

export const lireAnnexe = () => lireTsv(FICHIER_ANNEXE, annexe("n3").dossier);
export const lireVerifiees = () => lireFichierN3(FICHIER_VERIFIE, "categories");

const montrer = v => (vide(v) ? "(vide)" : String(v));
const joindre = (...t) => t.filter(x => !vide(x)).join("\n");

async function lirePlante(conn, id) {
  const [[p]] = await conn.query("SELECT * FROM plants WHERE id = ?", [id]);
  return p ?? null;
}

/** C1 : une fiche animale vers les matières premières. */
async function c1(conn, d, appliquer) {
  const id = Number(d.id);
  const l = { categorie: "C1", fiche: id, nom: d.nom, action: "vers les matières", etat: null, motif: null };
  const p = await lirePlante(conn, id);
  const matiere = p
    ? {
        name: p.name,
        latin_name: vide(p.latin_name) ? undefined : p.latin_name,
        category: "matiere_animale",
        olfactive_family: "animal",
        olfactive_profile: vide(p.olfactive_signature) ? undefined : p.olfactive_signature,
        notes: joindre(p.notes, `Fiche née de la plante ${id} (lot N3d, C1 : matière animale rangée parmi les plantes ; la fiche de plante entière est archivée).`),
      }
    : { name: d.nom, category: "matiere_animale" };
  const r = await reporterVersMatiere(conn, { table: "plants", id, matiere, raison: "N3d (C1) : matière animale rangée parmi les plantes", appliquer, origine: ORIGINE_N3 });
  l.report = r;
  l.etat = { "a-faire": "à écrire", faite: "écrite", "deja-faite": "déjà", refusee: "signalée" }[r.etat];
  l.motif = r.motif ?? null;
  return l;
}

/** C4, C5, C6 (nom) : un champ de plants écrit si la fiche porte encore la valeur relevée. */
async function champ(conn, { categorie, fiche, nom, colonne, releve, apres, raison, preuve }, appliquer) {
  const l = { categorie, fiche, nom, action: colonne, champ: colonne, avant: null, apres, etat: null, motif: null, preuve };
  const p = await lirePlante(conn, fiche);
  if (!p) return Object.assign(l, { etat: "signalée", motif: `fiche ${fiche} absente de plants` });
  l.avant = p[colonne];
  if (egales(p[colonne], apres)) return Object.assign(l, { etat: "déjà" });
  if (!egales(p[colonne], releve)) return Object.assign(l, { etat: "signalée", motif: `la fiche porte « ${montrer(p[colonne])} », pas « ${montrer(releve)} » : changée depuis le relevé` });
  if (!appliquer) return Object.assign(l, { etat: "à écrire" });
  await ecrireChamps(conn, "plants", fiche, { [colonne]: p[colonne] }, { [colonne]: apres }, raison);
  return Object.assign(l, { etat: "écrite" });
}

/** C8 : les couples d'une source sur la pyrolyse. */
async function c8(conn, appliquer) {
  const filtre = PYROLYSE.map(() => "LOWER(source) LIKE ?").join(" OR ");
  const [couples] = await conn.query(
    `SELECT * FROM plant_molecules WHERE ${filtre} ORDER BY plant_id, molecule_id`,
    PYROLYSE.map(m => `%${m}%`)
  );
  const f = { couples: couples.length, parSource: [], aEcrire: 0, ecrits: 0, deja: 0, plantes: new Set(couples.map(c => Number(c.plant_id))).size };
  const parSource = new Map();
  const aFaire = [];
  for (const c of couples) {
    parSource.set(c.source, (parSource.get(c.source) ?? 0) + 1);
    const deja = c.role === "fumée" && String(c.notes ?? "").includes(NOTE_FUMEE);
    if (deja) f.deja++;
    else aFaire.push(c);
  }
  f.parSource = [...parSource].map(([source, n]) => ({ source, couples: n })).sort((a, b) => b.couples - a.couples || String(a.source).localeCompare(String(b.source)));
  if (!appliquer) {
    f.aEcrire = aFaire.length;
    return f;
  }
  if (!aFaire.length) return f;
  const colonnes = await colonnesDe(conn, "plant_molecules");
  const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  await enTransaction(conn, async t => {
    for (const c of aFaire) {
      const [a] = await t.query(
        `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
         SELECT 'plant_molecules', NULL, JSON_OBJECT('plant_id', plant_id, 'molecule_id', molecule_id), ${valeurs}, ?, ?
           FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?`,
        ["N3d (C8) : couple d'une source sur la pyrolyse : rôle « fumée »", ORIGINE_N3, c.plant_id, c.molecule_id]
      );
      if (a.affectedRows !== 1) throw new Error(`plant_molecules (${c.plant_id}, ${c.molecule_id}) : ${a.affectedRows} lignes archivées pour une ; arrêt.`);
      const notes = String(c.notes ?? "").includes(NOTE_FUMEE) ? c.notes : vide(c.notes) ? NOTE_FUMEE : `${String(c.notes).trim()} ; ${NOTE_FUMEE}`;
      const [u] = await t.query(
        "UPDATE plant_molecules SET role = 'fumée', notes = ? WHERE plant_id = ? AND molecule_id = ? AND role <=> ? AND notes <=> ?",
        [notes, c.plant_id, c.molecule_id, c.role, c.notes]
      );
      if (u.affectedRows !== 1) throw new Error(`plant_molecules (${c.plant_id}, ${c.molecule_id}) a changé pendant le script ; arrêt (rien n'est écrit).`);
    }
  });
  f.ecrits = aFaire.length;
  return f;
}

export async function executer(conn, { appliquer = false, annexe: lignesAnnexe = null, verifiees = null } = {}) {
  const sortie = { ecrit: false, lignes: [], fumee: null, comptes: {} };
  const lesAnnexe = lignesAnnexe ?? lireAnnexe();
  const lesVerifiees = verifiees ?? lireVerifiees();
  const masquesPresents = await tableDesMasques(conn);
  const masques = masquesPresents ? await lireMasques(conn) : new Map();

  // C1.
  for (const d of lesAnnexe.filter(x => x.type === "plante" && x["problème"] === PROBLEMES.C1)) sortie.lignes.push(await c1(conn, d, appliquer));

  // C4 et C6 : d'après la vérification sur Wikidata.
  for (const v of lesVerifiees) {
    const fiche = Number(v.fiche);
    const base = { categorie: v["catégorie"], fiche, nom: v.nom, preuve: v.preuve };
    if (v["catégorie"] === "C4") {
      if (v.verdict !== "écrire") {
        sortie.lignes.push({ ...base, action: "latin_name", etat: "signalée", motif: v.preuve });
        continue;
      }
      const l = await champ(conn, { ...base, colonne: "latin_name", releve: v["valeur actuelle"], apres: v["valeur retenue"], raison: `N3d (C4) : nom latin « ${v["valeur actuelle"]} » → « ${v["valeur retenue"]} » ; ${v.preuve}` }, appliquer);
      const [autres] = await conn.query("SELECT id, name FROM plants WHERE latin_name = ? AND id <> ? ORDER BY id", [v["valeur retenue"], fiche]);
      if (autres.length) l.doublons = autres.map(a => `${a.id} « ${a.name} »`);
      sortie.lignes.push(l);
    } else if (v["catégorie"] === "C6") {
      if (v.verdict === "écrire") {
        sortie.lignes.push(
          Object.assign(await champ(conn, { ...base, colonne: "name", releve: v["valeur actuelle"], apres: v["valeur retenue"], raison: `N3d (C6) : nom « ${v["valeur actuelle"]} » → « ${v["valeur retenue"]} » ; ${v.preuve}` }, appliquer), { action: "nommer" })
        );
      } else if (v.verdict === "masquer") {
        const l = { ...base, action: "masquer", etat: null, motif: null };
        sortie.lignes.push(l);
        const p = await lirePlante(conn, fiche);
        if (!p) Object.assign(l, { etat: "signalée", motif: `fiche ${fiche} absente de plants` });
        else if (!masquesPresents) Object.assign(l, { etat: "signalée", motif: "table plantes_masquees absente : jouer d'abord la migration du lot (2026-12-19-lot-n3d-categories.sql)" });
        else if (masques.has(fiche)) Object.assign(l, { etat: "déjà" });
        else if (!egales(p.name, v["valeur actuelle"])) Object.assign(l, { etat: "signalée", motif: `la fiche s'appelle « ${p.name} », plus « ${v["valeur actuelle"]} » : changée depuis le relevé` });
        else if (!appliquer) Object.assign(l, { etat: "à écrire" });
        else {
          await masquer(conn, fiche, `C6 : fiche nommée par l'identifiant Wikidata ${v["valeur actuelle"]}, sans libellé français ni anglais (${v.preuve})`, ORIGINE_N3);
          Object.assign(l, { etat: "écrite" });
        }
      } else sortie.lignes.push({ ...base, action: "name", etat: "signalée", motif: `verdict « ${v.verdict} » : ni « écrire » ni « masquer »` });
    }
  }

  // C5.
  for (const d of lesAnnexe.filter(x => x.type === "plante" && x["problème"] === PROBLEMES.C5)) {
    sortie.lignes.push(await champ(conn, { categorie: "C5", fiche: Number(d.id), nom: d.nom, colonne: "kingdom", releve: d.valeur, apres: "Plantae", raison: `N3d (C5) : règne « ${d.valeur} » → « Plantae »` }, appliquer));
  }

  // C8.
  sortie.fumee = await c8(conn, appliquer);

  sortie.ecrit = sortie.lignes.some(l => l.etat === "écrite") || sortie.fumee.ecrits > 0;
  const c = compter(sortie.lignes, ETATS);
  sortie.comptes = { aEcrire: c["à écrire"], ecrites: c["écrite"], deja: c["déjà"], signalees: c["signalée"] };
  return sortie;
}

export function decrire(r) {
  const out = ["=== Catégories du lot N3d (C-categories.tsv, n3d-categories-verifiees.tsv) ==="];
  for (const cat of ["C1", "C4", "C5", "C6"]) {
    const ls = r.lignes.filter(l => l.categorie === cat);
    if (!ls.length) continue;
    out.push(`--- ${cat} (${ls.length} fiches)`);
    for (const l of ls) {
      const tete = `${l.fiche} « ${l.nom ?? ""} »`;
      const etat = l.etat === "signalée" ? "SIGNALÉE" : l.etat;
      if (l.report) {
        out.push(`${etat} : ${tete}${l.motif ? ` : ${l.motif}` : ""}`);
        if (l.etat !== "signalée" && l.etat !== "déjà") for (const x of decrireReport(l.report)) out.push(`    ${x}`);
      } else if (l.action === "masquer") out.push(`${etat} : ${tete} masquée${l.motif ? ` : ${l.motif}` : ""}${l.etat !== "signalée" ? ` (${l.preuve})` : ""}`);
      else if (l.etat === "signalée") out.push(`${etat} : ${tete} ${l.champ ?? l.action} : ${l.motif}`);
      else out.push(`${etat} : ${tete} ${l.champ} « ${montrer(l.avant)} » → « ${montrer(l.apres)} »`);
      if (l.doublons?.length) out.push(`    autre fiche au même nom latin (doublon possible, Ted tranche) : ${l.doublons.join(", ")}`);
    }
  }
  const f = r.fumee;
  if (f) {
    out.push(`--- C8 : ${f.couples} couples d'une source sur la pyrolyse, sur ${f.plantes} plantes (476 attendus sur la copie du 14.12) : ${f.ecrits} écrits, ${f.aEcrire} à écrire, ${f.deja} déjà « fumée »`);
    for (const s of f.parSource) out.push(`    ${s.couples}\t${s.source}`);
  }
  const c = r.comptes;
  out.push(`Total (C1, C4, C5, C6) : ${c.ecrites} écrites, ${c.aEcrire} à écrire, ${c.deja} déjà faites, ${c.signalees} signalées.`);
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
