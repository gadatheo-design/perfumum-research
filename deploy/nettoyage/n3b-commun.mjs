/**
 * Lot N3b : ce que partagent n3-identifiants, n3-corrections, n3-molecules et n3-restes.
 *
 * Chaque écriture d'une fiche passe par `ecrireChamps` : la ligne entière est archivée
 * (archive_valeurs, origine « nettoyage-N3 »), puis les champs sont écrits si leur valeur n'a pas
 * changé depuis la lecture ; sinon rien n'est écrit pour cette fiche et le script s'arrête.
 */
import { enTransaction, lireStructure, q } from "./commun.mjs";
import { ORIGINE_N3, annexe, lireTsv } from "./n2-commun.mjs";

export { ORIGINE_N3 };

/** Une valeur absente : NULL, chaîne vide, ou les marques « (vide) » des annexes. */
export const vide = v => v === null || v === undefined || String(v).trim() === "" || String(v).trim() === "(vide)";

/** Deux valeurs égales telles que la base et les fichiers les écrivent (vide = vide). */
export const egales = (a, b) => (vide(a) && vide(b)) || (!vide(a) && !vide(b) && String(a).trim() === String(b).trim());

/** Une valeur relevée par l'annexe (« (non relevée) » : rien de relevé, tout convient). */
export const relevee = v => !/^\(non relevée\)$/.test(String(v ?? "").trim());

/** Lit un fichier versionné de deploy/nettoyage/n3/ ; un fichier absent est une erreur qui dit quoi lancer. */
export function lireFichierN3(nom, partie) {
  try {
    return lireTsv(nom, annexe("n3").dossier);
  } catch (e) {
    throw new Error(`${nom} illisible (${e.message}) : lancer d'abord node deploy/nettoyage/n3b-verifier.mjs --partie=${partie} --ecrire`);
  }
}

let structure = null;
/** Les colonnes d'une table (lues une fois par connexion de script). */
export async function colonnesDe(conn, table) {
  if (!structure || structure.conn !== conn) structure = { conn, s: await lireStructure(conn) };
  const c = structure.s.get(table);
  if (!c) throw new Error(`table ${table} absente de la base`);
  return c;
}

/** Archive la ligne `id` de `table` (toutes ses colonnes) ; une ligne et une seule, sinon arrêt. */
export async function archiverLigne(conn, table, id, raison, origine = ORIGINE_N3) {
  const colonnes = await colonnesDe(conn, table);
  const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine) SELECT ?, id, NULL, ${valeurs}, ?, ? FROM ${q(table)} WHERE id = ?`,
    [table, String(raison).slice(0, 255), origine, id]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${r.affectedRows} lignes archivées pour une ; arrêt.`);
}

/**
 * Écrit des champs d'une ligne, dans une transaction : archive, puis UPDATE conditionné aux
 * valeurs lues (`avant`). `apres` : { colonne: valeur } (null pour vider).
 */
export async function ecrireChamps(conn, table, id, avant, apres, raison, origine = ORIGINE_N3) {
  const cols = Object.keys(apres);
  if (!cols.length) return;
  await enTransaction(conn, async c => {
    await archiverLigne(c, table, id, raison, origine);
    const [r] = await c.query(
      `UPDATE ${q(table)} SET ${cols.map(x => `${q(x)} = ?`).join(", ")} WHERE id = ? AND ${cols.map(x => `${q(x)} <=> ?`).join(" AND ")}`,
      [...cols.map(x => apres[x]), id, ...cols.map(x => avant[x] ?? null)]
    );
    if (r.affectedRows !== 1) throw new Error(`${table} ${id} : ${cols.join(", ")} a changé pendant le script ; arrêt (rien d'écrit pour cette ligne).`);
  });
}

/** Une fiche de plants (les champs que le lot lit), ou null. */
export async function lirePlante(conn, id) {
  const [[p]] = await conn.query("SELECT id, name, latin_name, wikidata_qid, gbif_id, notes FROM plants WHERE id = ?", [id]);
  return p ?? null;
}

/** L'espèce dont la fiche est une matière (plante_rattachements, type matiere_de), ou null. */
export async function especeDeMatiere(conn, id) {
  const [[r]] = await conn.query("SELECT espece_id FROM plante_rattachements WHERE plant_id = ? AND type = 'matiere_de'", [id]);
  return r ? Number(r.espece_id) : null;
}

/** Un identifiant de fiche lu dans un fichier (« 690128 », « plants 690128 (E15) ») : { id, cle }. */
export function lireFiche(texte) {
  const m = /^(?:plants\s+)?(\d+)(?:\s*\(([^)]*)\))?\s*$/.exec(String(texte ?? "").trim());
  return m ? { id: Number(m[1]), cle: m[2]?.trim() ?? null } : { id: null, cle: null };
}

/** Le compte des états d'une liste de lignes. */
export function compter(lignes, etats) {
  const c = Object.fromEntries(etats.map(e => [e, 0]));
  for (const l of lignes) c[l.etat] = (c[l.etat] ?? 0) + 1;
  return c;
}

/**
 * Lot N3e : un nom scientifique sans l'auteur du nom. « Cannabis sativa L. » → « Cannabis sativa » ;
 * « Vachellia farnesiana (L.) Wight & Arn. » → « Vachellia farnesiana » ; « Cymbopogon caesius
 * subsp. giganteus (Hochst. ex A.Rich.) Sood » → « Cymbopogon caesius subsp. giganteus » ;
 * « Bursera Jacq. ex L. » → « Bursera ». Le genre, puis les épithètes (en minuscules, un « × »
 * compris) et les marques de rang ; l'auteur commence au premier mot qui n'en est pas un. Un texte
 * qui ne commence pas par un genre, ou dont la suite n'est pas un auteur, est rendu tel quel.
 */
const GENRE = /^×?[A-Z][a-zà-ÿë-]+$/;
const EPITHETE = /^×?[a-zà-ÿë][a-zà-ÿë-]*$/;
const RANG = /^(subsp|ssp|var|subvar|f|forma|nothosubsp|nothovar)\.$/;
const FRANCAIS = new Set(["de", "du", "des", "la", "le", "les", "à", "au", "aux"]);
const AUTEUR = /^([(A-ZÀ-Þ&]|ex$|et$|in$)/;
export function nomSansAuteur(nom) {
  const mots = String(nom ?? "").trim().split(/\s+/).filter(Boolean);
  if (!mots.length || !GENRE.test(mots[0])) return mots.join(" ");
  const garde = [mots[0]];
  for (let i = 1; i < mots.length; i++) {
    const m = mots[i];
    if (FRANCAIS.has(m)) return mots.join(" ");
    if (m === "×" || EPITHETE.test(m)) garde.push(m);
    else if (RANG.test(m) && EPITHETE.test(mots[i + 1] ?? "")) garde.push(m);
    // Un auteur commence par une majuscule, une parenthèse, « & », « ex » ou « et » ; un autre mot
    // (« Pois d’Angole ») : ce n'est pas un nom scientifique, rendu tel quel.
    else if (AUTEUR.test(m)) break;
    else return mots.join(" ");
  }
  return garde.join(" ");
}

/** Le nom comparable : sans auteur, sans marque de rang ni d'hybride (« × », « x »), en minuscules. */
const comparable = nom =>
  nomSansAuteur(nom)
    .replace(/×/g, " ")
    .replace(/(^|\s)x(?=\s)/gi, " ")
    .replace(/(^|\s)(subsp|ssp|var|subvar|f|forma|nothosubsp|nothovar)\.(?=\s)/gi, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();

/**
 * Deux noms désignent le même taxon (le nom latin d'une fiche et le P225 d'un élément Wikidata) :
 * même nom sans l'auteur, sans tenir compte du « × », de la casse ni des marques de rang.
 * « Cannabis sativa L. » = « Cannabis sativa » ; « Cannabis indica Lam. » ≠ « Cannabis sativa ».
 */
export function memeTaxon(a, b) {
  const x = comparable(a);
  return x !== "" && x === comparable(b);
}
