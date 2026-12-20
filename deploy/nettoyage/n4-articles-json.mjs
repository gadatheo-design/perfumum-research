#!/usr/bin/env node
/**
 * Lot N4a, 1.3 : le texte JSON des articles. Les colonnes linked_plant_ids, linked_molecule_ids et
 * linked_recette_ids de bibliography_entries répètent, en texte, des liens que porte
 * bibliography_entity_links ; la plupart ont été posés en masse (les articles du 04.03, un jeu de
 * 43 plantes répété sur 50 articles) ou visent une fiche absente.
 *
 *   node deploy/nettoyage/n4-articles-json.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX]
 *
 * 1. Les liens de l'annexe n4/n4-json-a-convertir.tsv (décision de Ted, 20.12 : 65 identifiants
 *    qui visent une fiche existante, encore sans lien) deviennent des liens de
 *    bibliography_entity_links : provenance 'H' (hérité, à vérifier), link_type et
 *    relevance_score vides (rien ne les fonde), notes « converti du texte JSON (lot N4) ». Avant
 *    chaque écriture : l'article et la fiche existent, et le lien n'existe pas encore (sinon :
 *    sauté, listé). Demande la migration du lot N4 (colonne provenance).
 * 2. Chacune des trois colonnes de chaque article qui en porte une est archivée (une ligne
 *    d'archive par article et par colonne, origine « nettoyage-N4 »), puis mise à NULL. Aucun
 *    autre identifiant n'est converti : la liste dit combien visent une fiche absente, combien ont
 *    déjà leur lien, combien restent hors de l'annexe.
 *
 * Les colonnes JSON des autres tables (research_entries, olfaction_memory, …) ne sont pas
 * touchées : lot des tables. Une transaction pour tout le script : tout ou rien. Relancé après
 * --appliquer : rien à faire.
 *
 * --entre=MIN-MAX borne les articles lus (essai sur une partie, tests).
 */
import { enTransaction, lancer, ouvrir } from "./commun.mjs";
import { ORIGINE_N4, archiverColonne, colonnes, lireAnnexeN4, lireOptionsN4, migrationN4 } from "./n4-commun.mjs";

export const ANNEXE_JSON = "n4-json-a-convertir.tsv";
export const COLONNES_JSON = ["linked_plant_ids", "linked_molecule_ids", "linked_recette_ids"];
export const NOTE_CONVERSION = "converti du texte JSON (lot N4)";
const TYPE_DE_COLONNE = { linked_plant_ids: "plant", linked_molecule_ids: "molecule", linked_recette_ids: "recette" };
const TABLE_DU_TYPE = { plant: "plants", molecule: "molecules", recette: "recettes" };

/** Les identifiants écrits dans une colonne JSON : un tableau (nombres ou textes), ou du texte. */
export function identifiantsDe(valeur) {
  if (valeur === null || valeur === undefined) return [];
  let v = valeur;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [...new Set((v.match(/\d+/g) ?? []).map(Number))];
    }
  }
  if (typeof v === "number") return Number.isSafeInteger(v) ? [v] : [];
  if (typeof v === "string") return identifiantsDe(v);
  if (!Array.isArray(v)) return [];
  const ids = v.map(x => (typeof x === "number" ? x : /^\s*\d+\s*$/.test(String(x)) ? Number(x) : NaN)).filter(Number.isSafeInteger);
  return [...new Set(ids)];
}

/** L'annexe de Ted : une conversion par ligne. */
export function lireConversions(lignes = lireAnnexeN4(ANNEXE_JSON)) {
  return lignes.map(l => {
    const c = {
      article: Number(l.article),
      colonne: l.colonne,
      entityType: l.entity_type,
      entityId: Number(l.entity_id),
      nom: l["nom de la fiche"] ?? "",
      titre: l["titre de l'article"] ?? "",
    };
    if (!Number.isSafeInteger(c.article) || !Number.isSafeInteger(c.entityId)) throw new Error(`${ANNEXE_JSON} : ligne illisible ${JSON.stringify(l)}`);
    if (!COLONNES_JSON.includes(c.colonne)) throw new Error(`${ANNEXE_JSON} : colonne inconnue « ${c.colonne} »`);
    if (TYPE_DE_COLONNE[c.colonne] !== c.entityType) throw new Error(`${ANNEXE_JSON} : ${c.colonne} ne désigne pas des fiches « ${c.entityType} »`);
    return c;
  });
}

const dans = (entre, id) => !entre || (id >= entre[0] && id <= entre[1]);

async function existe(conn, table, id) {
  const [r] = await conn.query(`SELECT 1 FROM \`${table}\` WHERE id = ? LIMIT 1`, [id]);
  return r.length > 0;
}

async function lienExistant(conn, article, type, id) {
  const [r] = await conn.query(
    "SELECT id, provenance FROM bibliography_entity_links WHERE bibliography_id = ? AND entity_type = ? AND entity_id = ?",
    [article, type, id]
  );
  return r[0] ?? null;
}

/** Étape 1 : les conversions de l'annexe. */
async function convertir(conn, { appliquer, entre, conversions, migration }) {
  const r = { annexe: 0, converties: [], sautees: [] };
  for (const c of conversions) {
    if (!dans(entre, c.article)) continue;
    r.annexe++;
    const lien = `${c.article} → ${c.entityType} ${c.entityId} « ${c.nom} »`;
    if (!(await existe(conn, "bibliography_entries", c.article))) {
      r.sautees.push({ ...c, lien, motif: "article absent" });
      continue;
    }
    if (!(await existe(conn, TABLE_DU_TYPE[c.entityType], c.entityId))) {
      r.sautees.push({ ...c, lien, motif: "fiche absente" });
      continue;
    }
    const deja = await lienExistant(conn, c.article, c.entityType, c.entityId);
    if (deja) {
      r.sautees.push({ ...c, lien, motif: `lien déjà là (n° ${deja.id}${deja.provenance ? `, provenance ${deja.provenance}` : ""})` });
      continue;
    }
    if (appliquer) {
      if (!migration) throw new Error("bibliography_entity_links.provenance absente : jouer la migration du lot N4 avant --appliquer (rien d'écrit).");
      await conn.query(
        `INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, relevance_score, notes, provenance)
         VALUES (?, ?, ?, NULL, NULL, ?, 'H')`,
        [c.article, c.entityType, c.entityId, NOTE_CONVERSION]
      );
    }
    r.converties.push({ ...c, lien });
  }
  return r;
}

/** Étape 2 : ce que portent les colonnes, puis l'archive et la mise à NULL. */
async function vider(conn, { appliquer, entre, conversions }) {
  const presentes = (await colonnes(conn, "bibliography_entries")).filter(c => COLONNES_JSON.includes(c));
  const r = { presentes, articles: 0, parColonne: {}, archivees: 0, videes: 0 };
  if (!presentes.length) return r;
  const [rows] = await conn.query(
    `SELECT id, ${presentes.join(", ")} FROM bibliography_entries
      WHERE (${presentes.map(c => `${c} IS NOT NULL`).join(" OR ")})${entre ? " AND id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  );
  const annexe = new Set(conversions.map(c => `${c.article}|${c.colonne}|${c.entityId}`));
  // Les fiches et les liens existants, lus une fois pour toute la liste.
  const fiches = {};
  for (const [type, table] of Object.entries(TABLE_DU_TYPE)) {
    const [ids] = await conn.query(`SELECT id FROM \`${table}\``);
    fiches[type] = new Set(ids.map(x => Number(x.id)));
  }
  const [liens] = await conn.query("SELECT bibliography_id, entity_type, entity_id FROM bibliography_entity_links");
  const lies = new Set(liens.map(l => `${l.bibliography_id}|${l.entity_type}|${l.entity_id}`));
  r.articles = rows.length;
  for (const colonne of presentes) {
    const type = TYPE_DE_COLONNE[colonne];
    const c = { articles: 0, identifiants: 0, ficheAbsente: 0, dejaLie: 0, dansLAnnexe: 0, autres: 0, texteIlisible: 0 };
    for (const row of rows) {
      if (row[colonne] === null) continue;
      c.articles++;
      const ids = identifiantsDe(row[colonne]);
      if (!ids.length) c.texteIlisible++;
      for (const id of ids) {
        c.identifiants++;
        if (annexe.has(`${row.id}|${colonne}|${id}`)) c.dansLAnnexe++;
        else if (!fiches[type].has(id)) c.ficheAbsente++;
        else if (lies.has(`${row.id}|${type}|${id}`)) c.dejaLie++;
        else c.autres++;
      }
    }
    r.parColonne[colonne] = c;
  }
  if (appliquer) {
    for (const row of rows) {
      for (const colonne of presentes) {
        if (row[colonne] === null) continue;
        r.archivees += await archiverColonne(conn, "bibliography_entries", row.id, colonne, `lot N4a : ${colonne} (texte JSON) mis à NULL`);
        const [u] = await conn.query(`UPDATE bibliography_entries SET ${colonne} = NULL WHERE id = ? AND ${colonne} IS NOT NULL`, [row.id]);
        if (u.affectedRows !== 1) throw new Error(`bibliography_entries ${row.id} : ${colonne} a changé pendant le script ; arrêt (rien d'écrit).`);
        r.videes++;
      }
    }
  }
  return r;
}

export async function executer({ appliquer = false, entre = null, conn: donnee = null, conversions = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const migration = await migrationN4(conn, "bibliography_entity_links");
    const options = { appliquer, entre, migration, conversions: conversions ?? lireConversions() };
    const travail = async c => ({
      ecrit: appliquer,
      migration,
      conversion: await convertir(c, options),
      colonnes: await vider(c, options),
    });
    return appliquer ? await enTransaction(conn, travail) : await travail(conn);
  } finally {
    if (!donnee) await conn.end();
  }
}

export function decrire(r) {
  const fait = r.ecrit;
  const c = r.conversion;
  const L = ["=== Le texte JSON des articles (lot N4a, 1.3) ===", ""];
  L.push(`1. Annexe ${ANNEXE_JSON} : ${c.annexe} liens ; ${fait ? "convertis" : "à convertir"} : ${c.converties.length} ; sautés : ${c.sautees.length}.`);
  const parType = {};
  for (const x of c.converties) parType[x.entityType] = (parType[x.entityType] ?? 0) + 1;
  if (c.converties.length) L.push(`   par type : ${Object.entries(parType).map(([k, n]) => `${k} ${n}`).join(", ")} ; provenance H, link_type et relevance_score vides, notes « ${NOTE_CONVERSION} ».`);
  for (const x of c.sautees) L.push(`   sauté : ${x.lien} (${x.motif})`);
  if (!r.migration) L.push("   bibliography_entity_links.provenance absente : jouer la migration du lot N4 avant --appliquer.");
  L.push("");
  const v = r.colonnes;
  if (!v.presentes.length) L.push("2. Aucune des trois colonnes dans cette base : rien à vider.");
  else {
    L.push(`2. Articles qui portent du texte JSON : ${v.articles}.`);
    for (const [colonne, x] of Object.entries(v.parColonne)) {
      L.push(
        `   ${colonne} : ${x.articles} articles, ${x.identifiants} identifiants — dans l'annexe ${x.dansLAnnexe}, fiche absente ${x.ficheAbsente}, ` +
          `lien déjà là ${x.dejaLie}, autres (posés en masse, non convertis) ${x.autres}${x.texteIlisible ? ` ; texte sans identifiant : ${x.texteIlisible} articles` : ""}.`
      );
    }
    L.push(fait ? `   Archivées (une ligne par article et par colonne) : ${v.archivees} ; mises à NULL : ${v.videes}.` : "   À archiver (une ligne par article et par colonne), puis à mettre à NULL.");
  }
  L.push("", fait ? `Écrit, en une transaction : chaque valeur d'abord archivée (archive_valeurs, origine « ${ORIGINE_N4} »).` : "Rien n'a été écrit (--appliquer pour écrire).");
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
