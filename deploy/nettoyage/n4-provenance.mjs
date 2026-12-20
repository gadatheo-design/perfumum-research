#!/usr/bin/env node
/**
 * Lot N4b, 2.1 et 2.2 : la provenance de chaque lien ; la nature des plantes.
 *
 *   node deploy/nettoyage/n4-provenance.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX]
 *
 * Demande la migration du lot N4 (2026-12-20-lot-n4-relations.sql) : la colonne provenance des
 * neuf tables de liens (B par défaut) et plants.nature.
 *
 * 1. plant_molecules :
 *    - V si un lien de la littérature sur le couple (litterature_liens, entite_type « couple »,
 *      entite_id = la plante, entite_id2 = la molécule) est « validé » ;
 *    - sinon L si la source est « LOTUS (Wikidata) », ou si un lien de méthode A, « automatique »
 *      ou « validé », porte sur le couple ;
 *    - sinon la provenance reste. Le script ne fait que monter : B vers L, tout sauf V vers V ; il
 *      ne touche jamais un couple P, H ou N à la place de L (une proposition reste une proposition).
 *    Listés à part, sans écriture : les couples B dont la source parle de LOTUS sans être
 *    « LOTUS (Wikidata) », et ceux dont le seul lien de méthode A est retiré, rejeté ou proposé.
 * 2. bibliography_entity_links : B, sauf les liens convertis du texte JSON des articles
 *    (n4-articles-json.mjs, notes « converti du texte JSON (lot N4) ») : H.
 * 3. Les sept autres tables : B, la valeur par défaut de la colonne ; comptées, rien à écrire.
 * 4. plants.nature (nature-des-plantes.mjs) : « matière » (rattachée comme matiere_de),
 *    « variété » (variete_de), « espèce » (une clé E, ou la cible d'un rattachement sans être
 *    rattachée), sinon vide (non précisée).
 *
 * Chaque valeur écrite est d'abord copiée dans archive_valeurs (la colonne et la clé de la ligne,
 * origine « nettoyage-N4 »). Une transaction pour tout le script : tout ou rien. Relancé après
 * --appliquer : rien à faire. Il se relance aussi après une nouvelle lecture de LOTUS : il ne fait
 * que monter.
 *
 * --entre=MIN-MAX borne les plantes lues (plant_id, plants.id) et les liens d'articles (id).
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { RANG_DE_PROVENANCE as RANG } from "./fusionner.mjs";
import { NOTE_CONVERSION } from "./n4-articles-json.mjs";
import { ORIGINE_N4, aLaTable, lireOptionsN4, migrationN4 } from "./n4-commun.mjs";
import { comptesDeNature, ecartsDeNature, tenirNatureAJour } from "./nature-des-plantes.mjs";

export const SOURCE_LOTUS = "LOTUS (Wikidata)";
/** Les statuts d'un lien de méthode A qui comptent pour L (les statuts publics de la littérature). */
export const STATUTS_METHODE_A = ["automatique", "validé"];
export const TABLES_B = [
  "molecules_recettes",
  "recette_raw_materials",
  "molecule_synergies",
  "molecular_interactions",
  "molecular_transformations",
  "pyrolysis_transformations",
  "tabac_molecule_links",
];
const RAISON = "lot N4b";
const PAQUET = 500;

/** Le script ne fait que monter (RANG : V la plus forte, le même que shared/provenance.ts ; un test veille). */
export function provenanceVisee(actuelle, { valide, lotus }) {
  if (valide) return "V";
  if (lotus && actuelle === "B") return "L";
  return actuelle;
}

async function compterPar(conn, table, colonne, where = "", params = []) {
  const [rows] = await conn.query(`SELECT CAST(${colonne} AS CHAR) AS v, COUNT(*) AS n FROM \`${table}\` ${where} GROUP BY CAST(${colonne} AS CHAR)`, params);
  return Object.fromEntries(rows.map(r => [r.v ?? "vide", Number(r.n)]));
}

/** 1. plant_molecules. */
async function couples(conn, { appliquer, entre }) {
  const r = { table: "plant_molecules", avant: {}, apres: {}, montees: [], aSignaler: { lotusAutreSource: 0, sourcesLotus: {}, methodeAHorsPublic: 0 }, ecrites: 0 };
  const lit = await aLaTable(conn, "litterature_liens");
  const borne = entre ? " WHERE pm.plant_id BETWEEN ? AND ?" : "";
  const statuts = STATUTS_METHODE_A.map(() => "?").join(", ");
  const [rows] = await conn.query(
    `SELECT pm.plant_id, pm.molecule_id, CAST(pm.provenance AS CHAR) AS provenance, pm.source,
            ${lit ? `EXISTS (SELECT 1 FROM litterature_liens l WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id AND l.entite_id2 = pm.molecule_id AND l.statut = 'validé')` : "FALSE"} AS valide,
            ${lit ? `EXISTS (SELECT 1 FROM litterature_liens l WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id AND l.entite_id2 = pm.molecule_id AND l.methode = 'A' AND l.statut IN (${statuts}))` : "FALSE"} AS methode_a,
            ${lit ? `EXISTS (SELECT 1 FROM litterature_liens l WHERE l.entite_type = 'couple' AND l.entite_id = pm.plant_id AND l.entite_id2 = pm.molecule_id AND l.methode = 'A' AND l.statut NOT IN (${statuts}))` : "FALSE"} AS methode_a_hors
       FROM plant_molecules pm${borne}`,
    [...(lit ? [...STATUTS_METHODE_A, ...STATUTS_METHODE_A] : []), ...(entre ?? [])]
  );
  for (const c of rows) {
    const actuelle = c.provenance ?? "B";
    const lotus = c.source === SOURCE_LOTUS || Number(c.methode_a) === 1;
    const visee = provenanceVisee(actuelle, { valide: Number(c.valide) === 1, lotus });
    r.avant[actuelle] = (r.avant[actuelle] ?? 0) + 1;
    r.apres[visee] = (r.apres[visee] ?? 0) + 1;
    if (visee !== actuelle) r.montees.push({ plant_id: Number(c.plant_id), molecule_id: Number(c.molecule_id), de: actuelle, vers: visee });
    if (visee === "B") {
      if (/lotus/i.test(String(c.source ?? ""))) {
        r.aSignaler.lotusAutreSource++;
        r.aSignaler.sourcesLotus[c.source] = (r.aSignaler.sourcesLotus[c.source] ?? 0) + 1;
      }
      if (Number(c.methode_a_hors) === 1) r.aSignaler.methodeAHorsPublic++;
    }
  }
  r.parMontee = {};
  for (const m of r.montees) r.parMontee[`${m.de} → ${m.vers}`] = (r.parMontee[`${m.de} → ${m.vers}`] ?? 0) + 1;
  if (!appliquer) return r;

  // Par paquets d'un même passage (de → vers) : archive de la colonne, puis écriture conditionnée.
  const groupes = new Map();
  for (const m of r.montees) {
    const k = `${m.de}>${m.vers}`;
    if (!groupes.has(k)) groupes.set(k, []);
    groupes.get(k).push(m);
  }
  for (const liste of groupes.values()) {
    for (let i = 0; i < liste.length; i += PAQUET) {
      const paquet = liste.slice(i, i + PAQUET);
      const { de, vers } = paquet[0];
      const cles = paquet.map(() => "(?, ?)").join(", ");
      const params = paquet.flatMap(m => [m.plant_id, m.molecule_id]);
      const [a] = await conn.query(
        `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
         SELECT 'plant_molecules', NULL, JSON_OBJECT('plant_id', plant_id, 'molecule_id', molecule_id),
                JSON_OBJECT('plant_id', plant_id, 'molecule_id', molecule_id, 'provenance', CAST(provenance AS CHAR), 'source', source), ?, ?
           FROM plant_molecules WHERE (plant_id, molecule_id) IN (${cles}) AND CAST(provenance AS CHAR) = ?`,
        [`${RAISON} (2.1) : provenance ${de} → ${vers}`, ORIGINE_N4, ...params, de]
      );
      const [u] = await conn.query(
        `UPDATE plant_molecules SET provenance = ? WHERE (plant_id, molecule_id) IN (${cles}) AND CAST(provenance AS CHAR) = ?`,
        [vers, ...params, de]
      );
      if (a.affectedRows !== paquet.length || u.affectedRows !== paquet.length) {
        throw new Error(`plant_molecules : ${paquet.length} couples ${de} → ${vers} attendus, ${a.affectedRows} archivés, ${u.affectedRows} écrits ; arrêt (rien d'écrit).`);
      }
      r.ecrites += u.affectedRows;
    }
  }
  return r;
}

/** 2. bibliography_entity_links : H pour les liens convertis du texte JSON. */
async function liensDArticles(conn, { appliquer, entre }) {
  const r = { table: "bibliography_entity_links", presente: await aLaTable(conn, "bibliography_entity_links"), avant: {}, aPasserH: [], ecrites: 0 };
  if (!r.presente) return r;
  const borne = entre ? " AND id BETWEEN ? AND ?" : "";
  r.avant = await compterPar(conn, "bibliography_entity_links", "provenance", entre ? "WHERE id BETWEEN ? AND ?" : "", entre ?? []);
  const [rows] = await conn.query(
    `SELECT id, CAST(provenance AS CHAR) AS provenance FROM bibliography_entity_links WHERE notes = ? AND CAST(provenance AS CHAR) <> 'H'${borne} ORDER BY id`,
    [NOTE_CONVERSION, ...(entre ?? [])]
  );
  r.aPasserH = rows.map(x => ({ id: Number(x.id), de: x.provenance }));
  const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM bibliography_entity_links WHERE notes = ?${borne}`, [NOTE_CONVERSION, ...(entre ?? [])]);
  r.convertis = Number(n);
  if (!appliquer) return r;
  for (const x of r.aPasserH) {
    await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
       SELECT 'bibliography_entity_links', id, NULL, JSON_OBJECT('id', id, 'provenance', CAST(provenance AS CHAR)), ?, ? FROM bibliography_entity_links WHERE id = ?`,
      [`${RAISON} (2.1) : lien converti du texte JSON, provenance H`, ORIGINE_N4, x.id]
    );
    const [u] = await conn.query("UPDATE bibliography_entity_links SET provenance = 'H' WHERE id = ? AND CAST(provenance AS CHAR) = ?", [x.id, x.de]);
    if (u.affectedRows !== 1) throw new Error(`bibliography_entity_links ${x.id} : la provenance a changé pendant le script ; arrêt.`);
    r.ecrites++;
  }
  return r;
}

/** 3. Les autres tables : comptées. */
async function autresTables(conn) {
  const r = [];
  for (const table of TABLES_B) {
    if (!(await aLaTable(conn, table))) {
      r.push({ table, presente: false });
      continue;
    }
    r.push({ table, presente: true, parProvenance: await compterPar(conn, table, "provenance") });
  }
  return r;
}

/** 4. La nature des plantes. */
async function natures(conn, { appliquer, entre }) {
  let ids = null;
  if (entre) {
    const [rows] = await conn.query("SELECT id FROM plants WHERE id BETWEEN ? AND ?", entre);
    ids = rows.map(x => Number(x.id));
  }
  const ecarts = await ecartsDeNature(conn, ids);
  const r = { ecarts, parNatureVisee: {}, publiquesNonPrecisees: null, ecrites: 0 };
  // La nature de chaque plante après le script, et combien de « non précisées » sont publiques.
  const [toutes] = await conn.query(`SELECT id, CAST(nature AS CHAR) AS nature FROM plants${entre ? " WHERE id BETWEEN ? AND ?" : ""}`, entre ?? []);
  const visee = new Map(toutes.map(x => [Number(x.id), x.nature ?? null]));
  for (const e of ecarts) visee.set(e.id, e.attendue);
  for (const v of visee.values()) r.parNatureVisee[v ?? "non précisée"] = (r.parNatureVisee[v ?? "non précisée"] ?? 0) + 1;
  if (await aLaTable(conn, "plantes_masquees")) {
    const [masquees] = await conn.query("SELECT plant_id FROM plantes_masquees");
    const m = new Set(masquees.map(x => Number(x.plant_id)));
    r.publiquesNonPrecisees = [...visee.entries()].filter(([id, v]) => v === null && !m.has(id)).length;
  } else r.publiquesNonPrecisees = r.parNatureVisee["non précisée"] ?? 0;
  if (appliquer && ecarts.length) {
    const ecrits = await tenirNatureAJour(conn, ecarts.map(e => e.id), { raison: `${RAISON} (2.2) : nature tirée des rattachements et des clés E`, origine: ORIGINE_N4 });
    r.ecrites = ecrits.length;
  }
  if (appliquer) r.apres = await comptesDeNature(conn);
  return r;
}

export async function executer({ appliquer = false, entre = null, conn: donnee = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const migration = (await migrationN4(conn, "plant_molecules", "provenance")) && (await migrationN4(conn, "plants", "nature"));
    if (!migration) {
      if (appliquer) throw new Error("plant_molecules.provenance ou plants.nature absente : jouer la migration du lot N4 avant --appliquer (rien d'écrit).");
      return { ecrit: false, migration: false };
    }
    const travail = async c => ({
      ecrit: appliquer,
      migration: true,
      couples: await couples(c, { appliquer, entre }),
      liens: await liensDArticles(c, { appliquer, entre }),
      autres: await autresTables(c),
      natures: await natures(c, { appliquer, entre }),
    });
    return appliquer ? await enTransaction(conn, travail) : await travail(conn);
  } finally {
    if (!donnee) await conn.end();
  }
}

const nb = n => Number(n ?? 0).toLocaleString("fr-FR");
/** Les comptes par provenance, de la plus forte à la plus faible ; une valeur hors des sigles en dernier. */
const rang = s => (RANG.includes(s) ? RANG.indexOf(s) : 99);
const comptes = o => {
  const cles = Object.keys(o ?? {}).sort((a, b) => rang(a) - rang(b) || a.localeCompare(b));
  return cles.length ? cles.map(k => `${k} ${nb(o[k])}`).join(", ") : "aucune ligne";
};

export function decrire(r) {
  const L = ["=== La provenance de chaque lien ; la nature des plantes (lot N4b, 2.1 et 2.2) ===", ""];
  if (!r.migration) {
    L.push("La migration du lot N4 n'est pas jouée (plant_molecules.provenance, plants.nature) : rien à mesurer.");
    return L.join("\n");
  }
  const fait = r.ecrit;
  const c = r.couples;
  L.push(`1. plant_molecules : ${nb(Object.values(c.avant).reduce((a, b) => a + b, 0))} couples.`);
  L.push(`   avant : ${comptes(c.avant)}`);
  L.push(`   après : ${comptes(c.apres)}   (attendu sur la sauvegarde du 20.12 : V 5, L 22 833, B 19 295)`);
  L.push(`   ${fait ? "écrits" : "à écrire"} : ${Object.keys(c.parMontee).length ? Object.entries(c.parMontee).map(([k, n]) => `${k} ${nb(n)}`).join(", ") : "rien"}${fait ? ` (${nb(c.ecrites)})` : ""}`);
  if (c.aSignaler.lotusAutreSource) {
    L.push(`   restent B, signalés : ${nb(c.aSignaler.lotusAutreSource)} couples dont la source parle de LOTUS sans être « ${SOURCE_LOTUS} » :`);
    for (const [s, n] of Object.entries(c.aSignaler.sourcesLotus).sort((a, b) => b[1] - a[1])) L.push(`     « ${s} » : ${nb(n)}`);
  }
  if (c.aSignaler.methodeAHorsPublic) L.push(`   restent B, signalés : ${nb(c.aSignaler.methodeAHorsPublic)} couples dont un lien de méthode A est retiré, rejeté ou proposé.`);
  L.push("");
  const l = r.liens;
  if (!l.presente) L.push("2. bibliography_entity_links : absente de cette base.");
  else {
    L.push(`2. bibliography_entity_links : ${comptes(l.avant)} ; liens convertis du texte JSON : ${nb(l.convertis)} (attendu : 65, en H).`);
    L.push(`   ${fait ? "passés" : "à passer"} en H : ${nb(l.aPasserH.length)}`);
  }
  L.push("");
  L.push("3. Les autres tables (B par défaut, rien à écrire) :");
  for (const t of r.autres) L.push(`   ${t.table} : ${t.presente ? comptes(t.parProvenance) : "absente de cette base"}`);
  L.push("");
  const n = r.natures;
  L.push(`4. plants.nature : ${fait ? "écrites" : "à écrire"} ${nb(fait ? n.ecrites : n.ecarts.length)}.`);
  const v = n.parNatureVisee;
  L.push(
    `   après : matière ${nb(v["matière"])}, variété ${nb(v["variété"])}, espèce ${nb(v["espèce"])}, non précisée ${nb(v["non précisée"])} (dont ${nb(n.publiquesNonPrecisees)} publiques)` +
      "   (attendu : 188, 123, 180, 3 385 dont 529 publiques)"
  );
  const parPassage = {};
  for (const e of n.ecarts) parPassage[`${e.nature ?? "non précisée"} → ${e.attendue ?? "non précisée"}`] = (parPassage[`${e.nature ?? "non précisée"} → ${e.attendue ?? "non précisée"}`] ?? 0) + 1;
  for (const [k, x] of Object.entries(parPassage)) L.push(`   ${k} : ${nb(x)}`);
  L.push("");
  L.push(fait ? `Écrit, en une transaction : chaque valeur d'abord archivée (archive_valeurs, origine « ${ORIGINE_N4} »).` : "Rien n'a été écrit (--appliquer pour écrire).");
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN4(process.argv.slice(2));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const r = await executer({ appliquer: o.appliquer, entre: o.entre });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
