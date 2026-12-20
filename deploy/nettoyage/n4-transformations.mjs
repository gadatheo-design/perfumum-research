#!/usr/bin/env node
/**
 * Lot N4a, 1.4 : des noms aux identifiants ; les transformations.
 *
 *   node deploy/nettoyage/n4-transformations.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX] [--partie=a,b,c,d]
 *
 * Une seule règle relie un nom à une molécule (n4-noms.mjs) : son nom exact, la casse ignorée ;
 * sinon un synonyme PubChem porté par une seule fiche ; sinon rien (nom ambigu ou absent : listé).
 *
 * a) molecular_interactions : les molécules nommées dans terpene_profile (JSON) remplissent
 *    molecule1_id à molecule3_id, dans l'ordre du profil, aux places vides ; une molécule répétée
 *    dans une interaction compte une fois ; au-delà de trois, listée.
 * b) molecular_transformations : source_molecule_id et product_molecule_id, quand ils sont vides,
 *    d'après source_molecule_name et product_molecule_name, chaque côté séparément. Un identifiant
 *    déjà posé n'est pas touché (un désaccord avec le nom est listé).
 * c) pyrolysis_transformations : les deux colonnes ajoutées par la migration du lot N4, d'après
 *    source_molecule et product_molecule. Demande la migration.
 * d) transformation_recipe_impacts : les mêmes transformations données en masse aux recettes,
 *    sans source (posées le 29.01). Archivées, retirées ; la page d'une recette calcule à la place
 *    les transformations connues de ses molécules (lien « déduit », jamais enregistré).
 *
 * Chaque ligne écrite ou retirée est d'abord copiée dans archive_valeurs (origine
 * « nettoyage-N4 »). Une transaction pour tout le script : tout ou rien. Relancé après
 * --appliquer : rien à faire.
 *
 * --entre=MIN-MAX borne les lignes lues (leur id) ; --partie=… ne joue que ces parties.
 */
import { archiverEtRetirer, enTransaction, lancer, ouvrir } from "./commun.mjs";
import { ORIGINE_N4, aLaTable, colonnes, ecrireLigne, lireOptionsN4, migrationN4 } from "./n4-commun.mjs";
import { cleDeNom, lireIndexDesNoms } from "./n4-noms.mjs";

export const PARTIES = ["a", "b", "c", "d"];
const RAISON = "lot N4a, 1.4";

const bornes = (entre, alias = "") => (entre ? { sql: ` WHERE ${alias}id BETWEEN ? AND ?`, params: entre } : { sql: "", params: [] });

/** Les noms d'un profil de terpènes : un tableau d'objets { name } (ou de textes), dédoublonnés. */
export function nomsDuProfil(valeur) {
  let v = valeur;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  const vus = new Map();
  for (const x of v) {
    const nom = typeof x === "string" ? x : x && typeof x === "object" ? x.name : null;
    if (typeof nom !== "string" || !nom.trim()) continue;
    const cle = cleDeNom(nom);
    if (!vus.has(cle)) vus.set(cle, nom.trim());
  }
  return [...vus.values()];
}

/**
 * Les places d'une interaction : `actuels` (molecule1_id à molecule3_id) et les molécules désignées
 * par le profil. Les places vides se remplissent dans l'ordre, sans répéter une molécule déjà là.
 */
export function placerMolecules(actuels, designees) {
  const places = [...actuels];
  const ajoutees = [];
  const enTrop = [];
  for (const id of designees) {
    if (places.includes(id) || ajoutees.includes(id) || enTrop.includes(id)) continue;
    const libre = places.indexOf(null);
    if (libre === -1) enTrop.push(id);
    else {
      places[libre] = id;
      ajoutees.push(id);
    }
  }
  return { places, ajoutees, enTrop };
}

const libelleNon = (nom, d) => `« ${nom} » (${d.motif}${d.candidats?.length ? ` : ${d.candidats.join(", ")}` : ""})`;

// --------------------------------------------------------------------------
// a) molecular_interactions
// --------------------------------------------------------------------------
async function partieA(c, { appliquer, entre, index }) {
  const s = { table: "molecular_interactions", presente: await aLaTable(c, "molecular_interactions"), interactions: 0, noms: 0, nomsRelies: 0, entierementReliees: 0, ecrites: 0, detail: [] };
  if (!s.presente) return s;
  const b = bornes(entre);
  const [rows] = await c.query(`SELECT id, name, molecule1_id, molecule2_id, molecule3_id, terpene_profile FROM molecular_interactions${b.sql} ORDER BY id`, b.params);
  for (const r of rows) {
    const noms = nomsDuProfil(r.terpene_profile);
    if (!noms.length) continue;
    s.interactions++;
    const designes = noms.map(nom => ({ nom, d: index.designer(nom) }));
    const relies = designes.filter(x => x.d.id !== null);
    s.noms += noms.length;
    s.nomsRelies += relies.length;
    const actuels = [r.molecule1_id, r.molecule2_id, r.molecule3_id].map(x => (x === null ? null : Number(x)));
    const { places, ajoutees, enTrop } = placerMolecules(actuels, relies.map(x => x.d.id));
    const entiere = relies.length === noms.length && enTrop.length === 0;
    if (entiere) s.entierementReliees++;
    const apres = {};
    ["molecule1_id", "molecule2_id", "molecule3_id"].forEach((col, i) => {
      if (places[i] !== actuels[i]) apres[col] = places[i];
    });
    if (appliquer && Object.keys(apres).length) {
      await ecrireLigne(c, "molecular_interactions", r.id, { molecule1_id: actuels[0], molecule2_id: actuels[1], molecule3_id: actuels[2] }, apres, `${RAISON} a) : molécules du profil reliées par leur nom`);
      s.ecrites++;
    }
    s.detail.push({
      id: Number(r.id),
      nom: r.name,
      noms,
      ajoutees,
      enTrop,
      nonRelies: designes.filter(x => x.d.id === null).map(x => libelleNon(x.nom, x.d)),
      entiere,
      aEcrire: Object.keys(apres).length > 0,
    });
  }
  return s;
}

// --------------------------------------------------------------------------
// b) et c) les deux côtés d'une transformation
// --------------------------------------------------------------------------
async function deuxCotes(c, { appliquer, entre, index }, { table, idSource, nomSource, idProduit, nomProduit, lettre }) {
  const s = { table, presente: await aLaTable(c, table), migration: true, lignes: 0, deuxCotes: 0, deuxCotesDejaLa: 0, unCote: 0, aucun: 0, ecrites: 0, nonRelies: [], desaccords: [] };
  if (!s.presente) return s;
  const cols = await colonnes(c, table);
  if (!cols.includes(idSource) || !cols.includes(idProduit)) {
    s.migration = false;
    return s;
  }
  const b = bornes(entre);
  const [rows] = await c.query(`SELECT id, ${idSource}, ${nomSource}, ${idProduit}, ${nomProduit} FROM ${table}${b.sql} ORDER BY id`, b.params);
  for (const r of rows) {
    s.lignes++;
    const avant = { [idSource]: r[idSource] === null ? null : Number(r[idSource]), [idProduit]: r[idProduit] === null ? null : Number(r[idProduit]) };
    if (avant[idSource] !== null && avant[idProduit] !== null) s.deuxCotesDejaLa++;
    const apres = {};
    for (const [col, colNom, cote] of [[idSource, nomSource, "source"], [idProduit, nomProduit, "produit"]]) {
      const d = index.designer(r[colNom]);
      if (avant[col] !== null) {
        if (d.id !== null && d.id !== avant[col]) s.desaccords.push(`${r.id} ${cote} « ${r[colNom]} » : identifiant ${avant[col]}, le nom désigne ${d.id}`);
        continue;
      }
      if (d.id === null) s.nonRelies.push(`${r.id} ${cote} ${libelleNon(r[colNom], d)}`);
      else apres[col] = d.id;
    }
    const final = { ...avant, ...apres };
    const n = (final[idSource] !== null) + (final[idProduit] !== null);
    if (n === 2) s.deuxCotes++;
    else if (n === 1) s.unCote++;
    else s.aucun++;
    if (appliquer && Object.keys(apres).length) {
      await ecrireLigne(c, table, r.id, avant, apres, `${RAISON} ${lettre}) : molécule reliée par son nom`);
      s.ecrites++;
    }
  }
  return s;
}

const partieB = (c, o) =>
  deuxCotes(c, o, { table: "molecular_transformations", idSource: "source_molecule_id", nomSource: "source_molecule_name", idProduit: "product_molecule_id", nomProduit: "product_molecule_name", lettre: "b" });
const partieC = (c, o) =>
  deuxCotes(c, o, { table: "pyrolysis_transformations", idSource: "source_molecule_id", nomSource: "source_molecule", idProduit: "product_molecule_id", nomProduit: "product_molecule", lettre: "c" });

// --------------------------------------------------------------------------
// d) transformation_recipe_impacts
// --------------------------------------------------------------------------
async function partieD(c, { appliquer, entre }) {
  const s = { table: "transformation_recipe_impacts", presente: await aLaTable(c, "transformation_recipe_impacts"), lignes: 0, transformations: 0, recettes: 0, phrases: 0, sources: 0, premiere: null, derniere: null, retirees: 0 };
  if (!s.presente) return s;
  const b = bornes(entre);
  const [[x]] = await c.query(
    `SELECT COUNT(*) AS n, COUNT(DISTINCT transformation_id) AS t, COUNT(DISTINCT recette_id) AS r, COUNT(DISTINCT impact_description) AS p,
            SUM(source_reference IS NOT NULL AND source_reference <> '') AS s, MIN(created_at) AS premiere, MAX(created_at) AS derniere
       FROM transformation_recipe_impacts${b.sql}`,
    b.params
  );
  Object.assign(s, { lignes: Number(x.n), transformations: Number(x.t), recettes: Number(x.r), phrases: Number(x.p), sources: Number(x.s ?? 0), premiere: x.premiere, derniere: x.derniere });
  if (appliquer && s.lignes) {
    const r = await archiverEtRetirer(c, {
      table: "transformation_recipe_impacts",
      colonnes: await colonnes(c, "transformation_recipe_impacts"),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: `${RAISON} d) : impacts posés en masse, sans source ; remplacés par un calcul`,
      origine: ORIGINE_N4,
    });
    s.retirees = r.retirees;
  }
  return s;
}

export async function executer({ appliquer = false, entre = null, parties = PARTIES, conn: donnee = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const migration = await migrationN4(conn, "pyrolysis_transformations", "source_molecule_id");
    const travail = async c => {
      const index = parties.some(p => ["a", "b", "c"].includes(p)) ? await lireIndexDesNoms(c) : null;
      const o = { appliquer, entre, index };
      const r = { parties, ecrit: appliquer, migration };
      if (parties.includes("c") && appliquer && !migration) throw new Error("pyrolysis_transformations.source_molecule_id absente : jouer la migration du lot N4 avant --appliquer (rien d'écrit).");
      if (parties.includes("a")) r.a = await partieA(c, o);
      if (parties.includes("b")) r.b = await partieB(c, o);
      if (parties.includes("c")) r.c = await partieC(c, o);
      if (parties.includes("d")) r.d = await partieD(c, o);
      return r;
    };
    return appliquer ? await enTransaction(conn, travail) : await travail(conn);
  } finally {
    if (!donnee) await conn.end();
  }
}

const date = d => (d instanceof Date ? d.toISOString().slice(0, 16).replace("T", " ") : d ?? "—");

export function decrire(r) {
  const fait = r.ecrit;
  const L = ["=== Des noms aux identifiants ; les transformations (lot N4a, 1.4) ===", ""];
  const absente = x => (x && !x.presente ? `  ${x.table} : absente de cette base, rien à faire.` : null);
  if (r.a) {
    const a = r.a;
    L.push(`a) molecular_interactions : ${a.interactions} interactions avec un profil ; noms reliés ${a.nomsRelies} sur ${a.noms} ; entièrement reliées : ${a.entierementReliees} sur ${a.interactions}.`);
    for (const d of a.detail) {
      L.push(
        `    ${d.id} « ${d.nom} » : ${d.noms.length} noms ; ${d.ajoutees.length ? `${fait ? "posées" : "à poser"} ${d.ajoutees.join(", ")}` : "rien à poser"}` +
          `${d.nonRelies.length ? ` ; non reliés : ${d.nonRelies.join(", ")}` : ""}${d.enTrop.length ? ` ; au-delà de trois : ${d.enTrop.join(", ")}` : ""}`
      );
    }
    L.push(absente(a) ?? (fait ? `  Écrites : ${a.ecrites}.` : ""), "");
  }
  for (const [lettre, x] of [["b", r.b], ["c", r.c]]) {
    if (!x) continue;
    if (!x.presente) {
      L.push(`${lettre}) ${absente(x)}`, "");
      continue;
    }
    if (!x.migration) {
      L.push(`${lettre}) ${x.table} : colonnes d'identifiants absentes ; jouer la migration du lot N4.`, "");
      continue;
    }
    L.push(
      `${lettre}) ${x.table} : ${x.lignes} lignes ; après : les deux côtés ${x.deuxCotes} (dont ${x.deuxCotesDejaLa} déjà reliés), un seul côté ${x.unCote}, aucun ${x.aucun}.`
    );
    for (const n of x.nonRelies) L.push(`    non relié : ${n}`);
    for (const d of x.desaccords) L.push(`    désaccord (identifiant gardé) : ${d}`);
    L.push(fait ? `  Lignes écrites : ${x.ecrites}.` : "", "");
  }
  if (r.d) {
    const d = r.d;
    L.push(
      `d) transformation_recipe_impacts : ${d.lignes} lignes ; ${d.transformations} transformations, ${d.recettes} recettes, ${d.phrases} phrases, ${d.sources} avec une source ; du ${date(d.premiere)} au ${date(d.derniere)}.`
    );
    L.push(absente(d) ?? `  ${fait ? `archivées puis retirées : ${d.retirees}` : "à archiver puis retirer"} ; la page d'une recette calcule à la place les transformations de ses molécules.`, "");
  }
  L.push(fait ? `Écrit, en une transaction : chaque ligne écrite ou retirée d'abord archivée (archive_valeurs, origine « ${ORIGINE_N4} »).` : "Rien n'a été écrit (--appliquer pour écrire).");
  return L.filter((l, i, t) => !(l === "" && t[i - 1] === "")).join("\n");
}

lancer(import.meta.url, async () => {
  const argv = process.argv.slice(2);
  const partieArg = argv.find(a => a.startsWith("--partie="));
  const o = lireOptionsN4(argv.filter(a => a !== partieArg));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const parties = partieArg ? partieArg.slice("--partie=".length).split(",").map(x => x.trim()).filter(Boolean) : PARTIES;
  const inconnues = parties.filter(p => !PARTIES.includes(p));
  if (inconnues.length) {
    console.error(`Parties inconnues : ${inconnues.join(", ")} (a à d)`);
    return 2;
  }
  const r = await executer({ appliquer: o.appliquer, entre: o.entre, parties });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
