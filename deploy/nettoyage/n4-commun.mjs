/**
 * Lots N4a et N4b : ce que partagent les scripts n4-*.mjs.
 *
 * - l'origine des archives : « nettoyage-N4 » ;
 * - les annexes de Ted, rangées telles quelles dans deploy/nettoyage/n4/ ;
 * - archiver une ligne entière (par son id) avant de l'écrire, puis l'écrire si ses valeurs n'ont
 *   pas changé depuis la lecture (sinon : arrêt, rien d'écrit pour elle) ;
 * - les options : --liste (défaut), --appliquer, --json, --entre=MIN-MAX (borne les fiches lues,
 *   pour un essai sur une partie et pour les tests).
 *
 * Chaque script tourne en une transaction quand il écrit : tout ou rien. Relancé après
 * --appliquer, il n'a plus rien à faire.
 */
import { lireTsv } from "./n2-commun.mjs";
import { lireEntre } from "./n3-defauts.mjs";
import { lireStructure, q } from "./commun.mjs";

export const ORIGINE_N4 = "nettoyage-N4";
export const DOSSIER_N4 = new URL("./n4/", import.meta.url);

/** Lit une annexe de deploy/nettoyage/n4/ (tabulations, une ligne d'en-tête). */
export const lireAnnexeN4 = nom => lireTsv(nom, DOSSIER_N4);

/** Options : --liste (défaut), --appliquer, --json, --entre=MIN-MAX ; le reste est inconnu. */
export function lireOptionsN4(argv) {
  const o = { appliquer: false, json: false, entre: null, inconnues: [] };
  for (const a of argv) {
    if (a === "--liste") continue;
    else if (a === "--appliquer") o.appliquer = true;
    else if (a === "--json") o.json = true;
    else if (a.startsWith("--entre=")) o.entre = lireEntre(a.slice("--entre=".length));
    else o.inconnues.push(a);
  }
  return o;
}

const structures = new WeakMap();
/** Les tables et colonnes de la base (lues une fois par connexion). */
export async function structureDe(conn) {
  if (!structures.has(conn)) structures.set(conn, await lireStructure(conn));
  return structures.get(conn);
}

/** Oublie la structure lue (après une migration, dans un test). */
export const oublierStructure = conn => structures.delete(conn);

export async function colonnes(conn, table) {
  const c = (await structureDe(conn)).get(table);
  if (!c) throw new Error(`table ${table} absente de la base`);
  return c;
}

export async function aLaTable(conn, table) {
  return (await structureDe(conn)).has(table);
}

/** La migration du lot N4 est-elle jouée ? (une colonne qu'elle ajoute) */
export async function migrationN4(conn, table = "plant_molecules", colonne = "provenance") {
  const c = (await structureDe(conn)).get(table);
  return !!c?.includes(colonne);
}

/** Archive la ligne `id` de `table` (toutes ses colonnes), origine nettoyage-N4. Une ligne et une seule. */
export async function archiverLigne(conn, table, id, raison, cle = "id") {
  const cols = await colonnes(conn, table);
  const valeurs = `JSON_OBJECT(${cols.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
     SELECT ?, ${cle === "id" ? "id" : "NULL"}, ${cle === "id" ? "NULL" : `JSON_OBJECT('${cle}', ${q(cle)})`}, ${valeurs}, ?, ? FROM ${q(table)} WHERE ${q(cle)} = ?`,
    [table, String(raison).slice(0, 255), ORIGINE_N4, id]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${r.affectedRows} lignes archivées pour une ; arrêt.`);
}

/**
 * Archive puis écrit des champs d'une ligne : UPDATE conditionné aux valeurs lues (`avant`).
 * `apres` : { colonne: valeur } (null pour vider). Dans la transaction de l'appelant.
 */
export async function ecrireLigne(conn, table, id, avant, apres, raison) {
  const cols = Object.keys(apres);
  if (!cols.length) return;
  await archiverLigne(conn, table, id, raison);
  const [r] = await conn.query(
    `UPDATE ${q(table)} SET ${cols.map(x => `${q(x)} = ?`).join(", ")} WHERE id = ? AND ${cols.map(x => `${q(x)} <=> ?`).join(" AND ")}`,
    [...cols.map(x => apres[x]), id, ...cols.map(x => avant[x] ?? null)]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${cols.join(", ")} a changé pendant le script ; arrêt (rien d'écrit).`);
}

/** Archive puis retire une ligne par son id. Dans la transaction de l'appelant. */
export async function retirerLigne(conn, table, id, raison) {
  await archiverLigne(conn, table, id, raison);
  const [r] = await conn.query(`DELETE FROM ${q(table)} WHERE id = ?`, [id]);
  if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${r.affectedRows} lignes retirées pour une ; arrêt.`);
}

/**
 * Archive la ligne de `table` désignée par une clé composée (`cle` : { colonne: valeur }), pour une
 * table sans colonne id (plant_molecules). ligne_cle reçoit la clé en JSON. Une ligne et une seule.
 */
export async function archiverParCle(conn, table, cle, raison) {
  const cols = await colonnes(conn, table);
  const noms = Object.keys(cle);
  const valeurs = `JSON_OBJECT(${cols.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const cleJson = `JSON_OBJECT(${noms.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
     SELECT ?, NULL, ${cleJson}, ${valeurs}, ?, ? FROM ${q(table)} WHERE ${noms.map(c => `${q(c)} = ?`).join(" AND ")}`,
    [table, String(raison).slice(0, 255), ORIGINE_N4, ...noms.map(c => cle[c])]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${JSON.stringify(cle)} : ${r.affectedRows} lignes archivées pour une ; arrêt.`);
}

/** Comme ecrireLigne, pour une ligne désignée par une clé composée. */
export async function ecrireParCle(conn, table, cle, avant, apres, raison) {
  const cols = Object.keys(apres);
  if (!cols.length) return;
  const noms = Object.keys(cle);
  await archiverParCle(conn, table, cle, raison);
  const [r] = await conn.query(
    `UPDATE ${q(table)} SET ${cols.map(x => `${q(x)} = ?`).join(", ")} WHERE ${noms.map(c => `${q(c)} = ?`).join(" AND ")} AND ${cols.map(x => `${q(x)} <=> ?`).join(" AND ")}`,
    [...cols.map(x => apres[x]), ...noms.map(c => cle[c]), ...cols.map(x => avant[x] ?? null)]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${JSON.stringify(cle)} : ${cols.join(", ")} a changé pendant le script ; arrêt (rien d'écrit).`);
}

/**
 * Archive une seule colonne d'une ligne (avec son id) : une ligne d'archive par ligne et par
 * colonne. La valeur archivée est celle de la base au moment de l'archive, dans la transaction de
 * l'appelant. Rien n'est archivé si la colonne est déjà vide ; rend le nombre de lignes archivées.
 */
export async function archiverColonne(conn, table, id, colonne, raison) {
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
     SELECT ?, id, NULL, JSON_OBJECT('id', id, '${colonne.replace(/'/g, "''")}', ${q(colonne)}), ?, ?
       FROM ${q(table)} WHERE id = ? AND ${q(colonne)} IS NOT NULL`,
    [table, String(raison).slice(0, 255), ORIGINE_N4, id]
  );
  if (r.affectedRows > 1) throw new Error(`${table} ${id} : ${r.affectedRows} lignes archivées pour une ; arrêt.`);
  return r.affectedRows;
}

/** Joint des morceaux de texte non vides, sans doublon, par « ; ». */
export function joindre(...morceaux) {
  const vus = [];
  for (const m of morceaux.flat()) {
    const t = m === null || m === undefined ? "" : String(m).trim();
    if (t && !vus.includes(t)) vus.push(t);
  }
  return vus.length ? vus.join(" ; ") : null;
}

/** Un nombre lu dans la base (DECIMAL en texte) ; vide → null. */
export const nombre = v => (v === null || v === undefined || String(v).trim() === "" ? null : Number(v));

/** Deux proportions égales (au centième). */
export const egales = (a, b) => (a === null && b === null) || (a !== null && b !== null && Math.abs(a - b) < 0.005);

/** Le compte d'une liste par une clé. */
export function compterPar(liste, f) {
  const c = {};
  for (const x of liste) {
    const k = f(x);
    c[k] = (c[k] ?? 0) + 1;
  }
  return c;
}
