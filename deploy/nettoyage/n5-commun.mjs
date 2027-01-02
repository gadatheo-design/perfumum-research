/**
 * Lot N5a : ce que partagent ses scripts (n5-retraits, n5-fusions, n5-preparations,
 * n5-especes-enonces, n5-tables-non-lues).
 *
 * Mêmes règles qu'aux lots N1 à N4 : --liste par défaut, --appliquer pour écrire ; toute ligne
 * modifiée ou retirée est d'abord copiée entière dans archive_valeurs (origine « nettoyage-N5a »),
 * avec sa raison ; rejouer ne fait rien ; la dernière ligne imprimée dit combien de lignes sont à
 * écrire et combien l'ont été.
 */
import { q, nb } from "./commun.mjs";
import { lireTsv } from "./n2-commun.mjs";

export const ORIGINE_N5A = "nettoyage-N5a";
/** L'annexe du lot, rangée dans l'image avec deploy/. */
export const DOSSIER_N5 = new URL("./n5/", import.meta.url);
export const lireAnnexe = nom => lireTsv(nom, DOSSIER_N5);

/** La dernière ligne imprimée par chaque script du lot. */
export const ligneFinale = (aEcrire, ecrites) => `Lignes : ${nb(aEcrire)} à écrire, ${nb(ecrites)} écrites.`;

/** Sans accents, en minuscules ; rien d'autre ne change. */
export const sansAccents = texte =>
  String(texte ?? "")
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase();

/**
 * Le pli d'un titre ou d'un nom : sans accents, en minuscules, tout signe autre qu'une lettre ou un
 * chiffre changé en espace ; espaces réduits à un, ôtés aux bords.
 */
export const plier = texte =>
  sansAccents(texte)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

export const vide = v => v === null || v === undefined || String(v).trim() === "";

/** « --entre=MIN-MAX » : borne les identifiants lus (les tests ne lisent que leurs lignes). */
export function lireEntre(texte) {
  const m = /^(\d+)-(\d+)$/.exec(String(texte ?? "").trim());
  if (!m || Number(m[1]) > Number(m[2])) throw new Error(`--entre=${texte} illisible : MIN-MAX, deux identifiants`);
  return [Number(m[1]), Number(m[2])];
}

/** Une condition SQL de plus sur `colonne` quand `entre` est donné ; ses paramètres. */
export const borne = (entre, colonne) => (entre ? { sql: ` AND ${colonne} BETWEEN ? AND ?`, params: entre } : { sql: "", params: [] });

/**
 * Options d'un script du lot : --liste (défaut), --appliquer, --json, --entre=MIN-MAX, et
 * --famille=… si `familles` est donné. Rend aussi `erreur`, à imprimer avant de sortir (code 2).
 */
export function lireOptionsN5(argv, { familles = null } = {}) {
  const o = { appliquer: argv.includes("--appliquer"), json: argv.includes("--json"), entre: null, famille: null, erreur: null };
  const inconnues = [];
  for (const a of argv) {
    if (["--liste", "--appliquer", "--json"].includes(a)) continue;
    if (a.startsWith("--entre=")) o.entre = lireEntre(a.slice("--entre=".length));
    else if (familles && a.startsWith("--famille=")) o.famille = a.slice("--famille=".length);
    else inconnues.push(a);
  }
  if (inconnues.length) o.erreur = `Options inconnues : ${inconnues.join(" ")}`;
  else if (argv.includes("--liste") && o.appliquer) o.erreur = "--liste ou --appliquer, pas les deux.";
  return o;
}

/** La ligne entière, en JSON, comme deploy/nettoyage : `restituer` la remet telle quelle. */
export const jsonDeLaLigne = (colonnes, alias = "t") => `JSON_OBJECT(${colonnes.map(c => `'${String(c).replace(/'/g, "''")}', ${alias}.${q(c)}`).join(", ")})`;

/**
 * Archive des lignes de `table` désignées par leur id (par paquets de 500), avant de les modifier.
 * `raison` : une phrase, ou une fonction de l'id. Rend le nombre de lignes archivées ; s'arrête si
 * une ligne manque.
 */
export async function archiverParId(conn, { table, colonnes, ids, raison, origine = ORIGINE_N5A }) {
  let archivees = 0;
  for (let i = 0; i < ids.length; i += 500) {
    const paquet = ids.slice(i, i + 500);
    const raisonSql = typeof raison === "function" ? `CASE t.id ${paquet.map(() => "WHEN ? THEN ?").join(" ")} END` : "?";
    const raisonParams = typeof raison === "function" ? paquet.flatMap(id => [id, String(raison(id)).slice(0, 255)]) : [String(raison).slice(0, 255)];
    const [r] = await conn.query(
      `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
       SELECT ?, t.id, NULL, ${jsonDeLaLigne(colonnes)}, ${raisonSql}, ? FROM ${q(table)} t WHERE t.id IN (?)`,
      [table, ...raisonParams, origine, paquet]
    );
    if (r.affectedRows !== paquet.length) throw new Error(`${table} : ${paquet.length} lignes à archiver, ${r.affectedRows} archivées ; arrêt, rien n'est écrit.`);
    archivees += r.affectedRows;
  }
  return archivees;
}
