/**
 * Lot N1 : ce que partagent les scripts de deploy/nettoyage/.
 *
 * - la carte des références (references.json, fabriquée par
 *   tools/carte-des-references.ts) ;
 * - la connexion (DATABASE_URL, comme deploy/axes-ted.mjs) ;
 * - les prédicats SQL d'une référence orpheline ;
 * - l'archivage d'une ligne entière dans archive_valeurs, puis son retrait,
 *   par paquets de 500, dans la transaction de la table ;
 * - la restitution d'une ligne depuis l'archive.
 *
 * Aucune valeur de la base n'est écrite en dur : tout se lit dans la base visée.
 */
import { readFileSync } from "node:fs";

export const ORIGINE = "nettoyage-N1";
export const PAQUET = 500;

/** Le nom d'une fiche de test : « test », « Test Plant 1 », « … var test ». */
export const NOM_DE_TEST = /^test$|^test\s|\stest$/i;
/** Le même filtre, en SQL, sur une colonne de nom. */
export const sqlNomDeTest = colonne =>
  `(LOWER(TRIM(${colonne})) = 'test' OR LOWER(TRIM(${colonne})) LIKE 'test %' OR LOWER(TRIM(${colonne})) LIKE '% test')`;

/**
 * molecules_recettes : lignes gardées même si leur molécule manque. Leurs
 * notes nomment une molécule ; elles seront redirigées au lot N2, une fois les
 * doublons de molécules fusionnés (brief du lot N1).
 */
export const GARDER = {
  "molecules_recettes.molecule_id": [4, 5, 6, 7, 30009, 90048, 210005, 660002, 1110027, 810022, 810043],
};

export function chargerCarte() {
  return JSON.parse(readFileSync(new URL("./references.json", import.meta.url), "utf8"));
}

export const q = nom => "`" + String(nom).replace(/`/g, "``") + "`";

export function lireOptions(argv, permises = ["--liste", "--appliquer", "--json"]) {
  const inconnues = argv.filter(a => !permises.includes(a));
  return {
    appliquer: argv.includes("--appliquer"),
    json: argv.includes("--json"),
    inconnues,
  };
}

/** Ouvre la connexion de DATABASE_URL (même connexion que deploy/axes-ted.mjs). */
export async function ouvrir() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    console.error("DATABASE_URL manquant.");
    process.exit(2);
  }
  const mysql = (await import("mysql2/promise")).default;
  // Un passage long (lot N2 bis) : la connexion reste vivante entre deux paquets.
  return mysql.createConnection({ uri: url, enableKeepAlive: true, keepAliveInitialDelay: 10_000 });
}

/** Lance main() quand le fichier est le script appelé. */
export function lancer(metaUrl, main) {
  const appele = process.argv[1] ? new URL(`file://${process.argv[1]}`).href : "";
  if (metaUrl !== appele) return;
  main().then(
    code => process.exit(code ?? 0),
    erreur => {
      console.error(erreur?.message ?? erreur);
      process.exit(1);
    }
  );
}

/** Tables de la base visée → colonnes (dans l'ordre), et nom de la base. */
export async function lireStructure(conn) {
  const [lignes] = await conn.query(
    `SELECT c.TABLE_NAME AS t, c.COLUMN_NAME AS c, c.DATA_TYPE AS d
       FROM information_schema.COLUMNS c
       JOIN information_schema.TABLES t ON t.TABLE_SCHEMA = c.TABLE_SCHEMA AND t.TABLE_NAME = c.TABLE_NAME
      WHERE c.TABLE_SCHEMA = DATABASE() AND t.TABLE_TYPE = 'BASE TABLE'
      ORDER BY c.TABLE_NAME, c.ORDINAL_POSITION`
  );
  const tables = new Map();
  tables.types = new Map();
  for (const l of lignes) {
    if (!tables.has(l.t)) tables.set(l.t, []);
    tables.get(l.t).push(l.c);
    tables.types.set(`${l.t}.${l.c}`, String(l.d).toLowerCase());
  }
  return tables;
}

/** Les colonnes qu'une référence lit sont-elles toutes dans la base ? */
export function presente(structure, ref, carte) {
  const cols = structure.get(ref.table);
  if (!cols) return false;
  const lues = [ref.colonne, ref.colonneType, ref.colonneId].filter(Boolean);
  if (!lues.every(c => cols.includes(c))) return false;
  const cibles = ref.genre === "type" ? Object.values(ref.types) : [ref.cible];
  return cibles.every(t => structure.has(t) && structure.get(t).includes(carte.cibles[t].cle));
}

/**
 * Les « morceaux » d'une référence : une clé simple en donne un ; un lien à
 * type d'entité en donne un par valeur de type connue.
 * Chaque morceau : { colonne, cible, type?, where, params, libelle }.
 * `where` vise les lignes de la table (alias `t`) dont la fiche manque.
 */
export function morceaux(ref, carte, structure) {
  const sortie = [];
  const ajouter = (colonne, cible, type) => {
    const cle = carte.cibles[cible].cle;
    let where = `t.${q(colonne)} IS NOT NULL AND NOT EXISTS (SELECT 1 FROM ${q(cible)} c WHERE c.${q(cle)} = t.${q(colonne)})`;
    const params = [];
    if (type !== undefined) {
      where = `t.${q(ref.colonneType)} = ? AND ${where}`;
      params.push(type);
    }
    const garde = ref.aussiDans && structure.has(ref.aussiDans.table) ? ref.aussiDans : null;
    const libelle = type !== undefined ? `${ref.colonneType} = '${type}' : ${colonne} → ${cible}` : `${colonne} → ${cible}`;
    sortie.push({ colonne, cible, type, where, params, garde, libelle });
  };
  if (ref.genre === "cle") ajouter(ref.colonne, ref.cible);
  else if (ref.genre === "type") for (const [type, cible] of Object.entries(ref.types)) ajouter(ref.colonneId, cible, type);
  return sortie;
}

/** Ajoute à un morceau la garde « aussi dans une autre table ». */
export function avecGarde(m) {
  if (!m.garde) return m.where;
  return `${m.where} AND NOT EXISTS (SELECT 1 FROM ${q(m.garde.table)} g WHERE g.id = t.${q(m.colonne)})`;
}

/** Comment désigner une ligne : ["id"] ou les colonnes d'une clé. */
export const colonnesDeLigne = ref => (ref.ligne === "id" ? ["id"] : ref.ligne);

/**
 * Archive puis retire, par paquets, les lignes de `table` qui vérifient
 * `where` (alias `t`). Doit tourner dans une transaction ouverte par
 * l'appelant. `raison` : texte, ou fonction (ligne désignée → texte).
 * Rend le nombre de lignes archivées et retirées.
 */
export async function archiverEtRetirer(conn, { table, colonnes, ligne, where, params = [], raison, origine = ORIGINE }) {
  const cles = ligne;
  const parId = cles.length === 1 && cles[0] === "id";
  let archivees = 0;
  let retirees = 0;
  const vus = new Set();
  for (;;) {
    const [lot] = await conn.query(
      `SELECT ${cles.map(c => `t.${q(c)}`).join(", ")} FROM ${q(table)} t WHERE ${where} ORDER BY ${cles.map(c => `t.${q(c)}`).join(", ")} LIMIT ${PAQUET} FOR UPDATE`,
      params
    );
    if (!lot.length) break;
    const signature = JSON.stringify(lot[0]);
    if (vus.has(signature)) throw new Error(`${table} : la ligne ${signature} n'a pas été retirée ; arrêt.`);
    vus.add(signature);

    // Désignation des lignes du paquet.
    let cible;
    let cibleParams;
    if (parId) {
      cible = `t.id IN (?)`;
      cibleParams = [lot.map(l => l.id)];
    } else {
      const uniques = [...new Map(lot.map(l => [JSON.stringify(cles.map(c => l[c])), l])).values()];
      cible = uniques.map(() => `(${cles.map(c => `t.${q(c)} <=> ?`).join(" AND ")})`).join(" OR ");
      cibleParams = uniques.flatMap(l => cles.map(c => l[c]));
    }

    // Raison : la même pour tout le paquet, ou une par ligne (CASE sur l'id).
    let raisonSql = "?";
    let raisonParams = [typeof raison === "function" ? null : raison];
    if (typeof raison === "function") {
      if (!parId) throw new Error("une raison par ligne demande une colonne id");
      raisonSql = `CASE t.id ${lot.map(() => "WHEN ? THEN ?").join(" ")} END`;
      raisonParams = lot.flatMap(l => [l.id, String(raison(l)).slice(0, 255)]);
    } else {
      raisonParams = [String(raison).slice(0, 255)];
    }

    const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', t.${q(c)}`).join(", ")})`;
    const ligneId = parId ? "IF(t.id BETWEEN -2147483648 AND 2147483647, t.id, NULL)" : "NULL";
    const ligneCle = parId
      ? "IF(t.id BETWEEN -2147483648 AND 2147483647, NULL, JSON_OBJECT('id', t.id))"
      : `JSON_OBJECT(${cles.map(c => `'${c.replace(/'/g, "''")}', t.${q(c)}`).join(", ")})`;
    const [ins] = await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
       SELECT ?, ${ligneId}, ${ligneCle}, ${valeurs}, ${raisonSql}, ?
         FROM ${q(table)} t WHERE (${cible})`,
      [table, ...raisonParams, origine, ...cibleParams]
    );
    const [del] = await conn.query(`DELETE t FROM ${q(table)} t WHERE (${cible})`, cibleParams);
    if (ins.affectedRows !== del.affectedRows) {
      throw new Error(`${table} : ${ins.affectedRows} lignes archivées pour ${del.affectedRows} retirées ; arrêt.`);
    }
    archivees += ins.affectedRows;
    retirees += del.affectedRows;
  }
  return { archivees, retirees };
}

/** Une transaction autour de `travail(conn)`. */
export async function enTransaction(conn, travail) {
  await conn.beginTransaction();
  try {
    const r = await travail(conn);
    await conn.commit();
    return r;
  } catch (erreur) {
    await conn.rollback();
    throw erreur;
  }
}

/**
 * Remet une ligne archivée par le lot N1 (ou N2) dans sa table, telle
 * qu'elle était (toutes ses colonnes, id compris). N'efface pas l'archive.
 * `remplacer` : si la ligne existe encore (une fiche gardée par une fusion du
 * lot N2), ses colonnes reprennent les valeurs archivées.
 */
export async function restituer(conn, archiveId, { remplacer = false } = {}) {
  const [[a]] = await conn.query("SELECT table_nom, valeurs FROM archive_valeurs WHERE id = ?", [archiveId]);
  if (!a) throw new Error(`archive n° ${archiveId} introuvable`);
  const valeurs = typeof a.valeurs === "string" ? JSON.parse(a.valeurs) : a.valeurs;
  const colonnes = Object.keys(valeurs);
  const [types] = await conn.query(
    "SELECT COLUMN_NAME AS c, DATA_TYPE AS d FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?",
    [a.table_nom]
  );
  const json = new Set(types.filter(t => String(t.d).toLowerCase() === "json").map(t => t.c));
  // Une colonne JSON reprend la valeur JSON telle quelle ; une autre, son texte.
  const extraits = colonnes.map(c =>
    json.has(c)
      ? `CASE WHEN JSON_TYPE(JSON_EXTRACT(valeurs, ?)) = 'NULL' THEN NULL ELSE JSON_EXTRACT(valeurs, ?) END`
      : `CASE WHEN JSON_TYPE(JSON_EXTRACT(valeurs, ?)) = 'NULL' THEN NULL
              WHEN JSON_TYPE(JSON_EXTRACT(valeurs, ?)) IN ('OBJECT', 'ARRAY') THEN JSON_EXTRACT(valeurs, ?)
              ELSE JSON_UNQUOTE(JSON_EXTRACT(valeurs, ?)) END`
  );
  const chemins = colonnes.flatMap(c => {
    const chemin = `$."${c.replace(/"/g, '\\"')}"`;
    return json.has(c) ? [chemin, chemin] : [chemin, chemin, chemin, chemin];
  });
  await conn.query(
    `INSERT INTO ${q(a.table_nom)} (${colonnes.map(q).join(", ")}) SELECT ${extraits.join(", ")} FROM archive_valeurs WHERE id = ?` +
      (remplacer ? ` ON DUPLICATE KEY UPDATE ${colonnes.map(c => `${q(c)} = VALUES(${q(c)})`).join(", ")}` : ""),
    [...chemins, archiveId]
  );
  return { table: a.table_nom, colonnes };
}

/** Lit une liste d'identifiants rangée en texte (JSON ou « 1, 2, 3 »). */
export function identifiantsDuTexte(valeur) {
  if (valeur === null || valeur === undefined) return [];
  let v = valeur;
  if (typeof v === "string") {
    const s = v.trim();
    if (!s) return [];
    try {
      v = JSON.parse(s);
    } catch {
      v = s.split(/[\s,;]+/);
    }
  }
  if (!Array.isArray(v)) v = [v];
  const ids = [];
  for (const x of v.flat(2)) {
    const brut = typeof x === "object" && x !== null ? (x.id ?? x.molecule_id ?? x.plant_id) : x;
    const n = Number(brut);
    if (brut !== "" && brut !== null && Number.isInteger(n) && n > 0) ids.push(n);
  }
  return ids;
}

/** Formate un nombre à la française. */
export const nb = n => Number(n).toLocaleString("fr-FR");

/** Quelques identifiants, pour le journal. */
export const echantillon = (ids, max = 12) => (ids.length > max ? `${ids.slice(0, max).join(", ")}, … (${ids.length})` : ids.join(", "));

/** Exclusion SQL des lignes gardées (GARDER) pour un morceau, ou "" s'il n'y en a pas. */
export function sqlGarder(ref, m) {
  const ids = GARDER[`${ref.table}.${m.colonne}`];
  return ids ? { sql: ` AND t.${q(m.colonne)} NOT IN (?)`, params: [ids] } : { sql: "", params: [] };
}

// --------------------------------------------------------------------------
// Doublons exacts

const HORS_COMPARAISON = new Set(["id", "created_at", "updated_at", "createdAt", "updatedAt", "cree_le", "modifie_le"]);
const TYPES_LONGS = /text|blob|json/;

/** Expression de groupe d'une colonne : les textes longs passent par leur empreinte. */
function exprCle(structure, table, colonne, alias = "") {
  const type = structure.types.get(`${table}.${colonne}`) ?? "";
  const c = `${alias}${q(colonne)}`;
  return TYPES_LONGS.test(type) ? `SHA2(CAST(${c} AS CHAR), 256)` : c;
}

/**
 * Doublons exacts d'une table : lignes identiques sur les colonnes de la clé
 * (paire sans ordre si `symetrique`). Garde le plus petit id de chaque groupe.
 * Rend { groupes, enTrop: [{id, garde}], differents: [{garde, ids}] } ;
 * `differents` : groupes dont les lignes diffèrent hors de la clé.
 */
export async function trouverDoublons(conn, d, structure) {
  const colonnes = structure.get(d.table);
  let cles = d.cle.map((c, i) => ({ expr: exprCle(structure, d.table, c), exprT: exprCle(structure, d.table, c, "t."), alias: `k${i}` }));
  if (d.symetrique) {
    const [a, b] = d.cle.map(q);
    cles = [
      { expr: `LEAST(${a}, ${b})`, exprT: `LEAST(t.${a}, t.${b})`, alias: "k0" },
      { expr: `GREATEST(${a}, ${b})`, exprT: `GREATEST(t.${a}, t.${b})`, alias: "k1" },
    ];
  }
  const autres = colonnes.filter(c => !d.cle.includes(c) && !HORS_COMPARAISON.has(c));
  const empreinte = autres.length
    ? `MD5(CAST(JSON_OBJECT(${autres.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")}) AS CHAR))`
    : "''";
  const [groupes] = await conn.query(
    `SELECT ${cles.map(k => `${k.expr} AS ${k.alias}`).join(", ")}, MIN(id) AS garde, COUNT(*) AS n,
            COUNT(DISTINCT ${empreinte}) AS variantes
       FROM ${q(d.table)} GROUP BY ${cles.map(k => k.alias).join(", ")} HAVING COUNT(*) > 1`
  );
  if (!groupes.length) return { groupes: 0, enTrop: [], differents: [] };
  const [lignes] = await conn.query(
    `SELECT t.id, g.garde FROM ${q(d.table)} t
       JOIN (SELECT ${cles.map(k => `${k.expr} AS ${k.alias}`).join(", ")}, MIN(id) AS garde
               FROM ${q(d.table)} GROUP BY ${cles.map(k => k.alias).join(", ")} HAVING COUNT(*) > 1) g
         ON ${cles.map(k => `${k.exprT} <=> g.${k.alias}`).join(" AND ")}
      WHERE t.id <> g.garde ORDER BY t.id`
  );
  const parGarde = new Map();
  for (const l of lignes) parGarde.set(Number(l.garde), [...(parGarde.get(Number(l.garde)) ?? []), Number(l.id)]);
  const differents = groupes
    .filter(g => Number(g.variantes) > 1)
    .map(g => ({ garde: Number(g.garde), ids: parGarde.get(Number(g.garde)) ?? [] }));
  return { groupes: groupes.length, enTrop: lignes.map(l => ({ id: Number(l.id), garde: Number(l.garde) })), differents };
}

// --------------------------------------------------------------------------
// Fiches de test

/** Fiches dont le nom est un nom de test, dans les tables données. */
export async function fichesDeTest(conn, carte, structure, tables) {
  const sortie = [];
  for (const table of tables) {
    const { cle, nom } = carte.cibles[table];
    if (!structure.get(table)?.includes(nom)) continue;
    const [lignes] = await conn.query(
      `SELECT ${q(cle)} AS id, ${q(nom)} AS nom FROM ${q(table)} t WHERE ${sqlNomDeTest(`t.${q(nom)}`)} ORDER BY ${q(cle)}`
    );
    for (const l of lignes) if (NOM_DE_TEST.test(String(l.nom).trim())) sortie.push({ table, id: Number(l.id), nom: String(l.nom) });
  }
  return sortie;
}

/**
 * Lignes de la carte qui désignent des fiches données de `table` : clés
 * simples, liens à type, identifiants en texte. Journaux compris, marqués.
 * Rend [{ id, reference, categorie, lignes }].
 */
export async function referencesVers(conn, carte, structure, table, ids) {
  if (!ids.length) return [];
  const sortie = [];
  for (const ref of carte.references) {
    if (!presente(structure, ref, carte)) continue;
    if (ref.genre === "texte") {
      if (ref.cible !== table) continue;
      const [lignes] = await conn.query(`SELECT ${q(ref.colonne)} AS v FROM ${q(ref.table)} WHERE ${q(ref.colonne)} IS NOT NULL`);
      for (const id of ids) {
        const n = lignes.filter(l => identifiantsDuTexte(l.v).includes(id)).length;
        if (n) sortie.push({ id, reference: `${ref.table}.${ref.colonne} (texte)`, categorie: ref.categorie, lignes: n });
      }
      continue;
    }
    for (const m of morceaux(ref, carte, structure)) {
      if (m.cible !== table) continue;
      const typeSql = m.type !== undefined ? ` AND t.${q(ref.colonneType)} = ?` : "";
      const [lignes] = await conn.query(
        `SELECT t.${q(m.colonne)} AS id, COUNT(*) AS n FROM ${q(ref.table)} t WHERE t.${q(m.colonne)} IN (?)${typeSql} GROUP BY t.${q(m.colonne)}`,
        [ids, ...(m.type !== undefined ? [m.type] : [])]
      );
      for (const l of lignes) sortie.push({ id: Number(l.id), reference: `${ref.table}.${m.libelle}`, categorie: ref.categorie, lignes: Number(l.n) });
    }
  }
  return sortie;
}
