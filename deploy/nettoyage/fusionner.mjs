/**
 * Lot N2 : fusionner deux fiches d'une même table, ou supprimer une fiche,
 * d'après la carte des références du lot N1 (references.json).
 *
 * Fusion d'un couple (fiche gardée, fiche absorbée), en une transaction :
 *   1. archive les deux lignes dans archive_valeurs (origine « nettoyage-N2 ») ;
 *   2. redirige vers la gardée toutes les références de la carte qui visent
 *      l'absorbée : clés simples, liens à type d'entité, identifiants rangés
 *      en texte, tables des lots L2 et L3 comprises. Les journaux
 *      (analytics_events, modification_history…) ne bougent pas.
 *      Une ligne redirigée qui existe déjà pour la gardée (même clé unique,
 *      même clé de doublon, ou ligne de lien identique) : la ligne existante
 *      reste et reçoit les champs vides que portait la redirigée, puis la
 *      redirigée est archivée et retirée ;
 *   3. complète les champs vides de la gardée avec ceux de l'absorbée (sauf
 *      l'id, le nom ou le titre, les dates) ; un identifiant externe
 *      différent reste celui de la gardée et se note ;
 *   4. retire l'absorbée, ferme les cas de qualité que la fusion règle, écrit
 *      la ligne de `fusions`.
 *
 * Suppression d'une fiche : une ligne qui n'est qu'un lien est archivée puis
 * retirée ; une ligne qui est une fiche à part entière (une matière, une
 * recette, un énoncé…) n'est jamais retirée : sa référence est reportée sur
 * la fiche de report, ou vidée, après archive. Puis la fiche est archivée et
 * retirée.
 *
 * Sans `appliquer`, rien n'est écrit : le résultat dit ce qui serait fait.
 * Rejouer une fusion faite ne fait rien (« deja-faite »).
 */
import { chargerCarte, enTransaction, identifiantsDuTexte, lireStructure, morceaux, presente, q } from "./commun.mjs";
import { plantesVoisines, tenirNatureAJour } from "./nature-des-plantes.mjs";

export const ORIGINE_N2 = "nettoyage-N2";
export const TABLES_FICHES = ["plants", "molecules", "recettes", "bibliography_entries", "raw_materials"];

/** Colonnes d'une fiche que la fusion ne complète jamais. */
const PROTEGEES = new Set(["id", "name", "title", "created_at", "createdAt", "cree_le", "updated_at", "updatedAt", "modifie_le"]);
/** Colonnes d'une ligne de lien qu'on ne compare ni ne complète. */
const HORS_COMPARAISON = new Set(["id", "created_at", "updated_at", "createdAt", "updatedAt", "cree_le", "modifie_le"]);

/**
 * Lot N4b : deux lignes du même lien réunies (conflit d'une fusion, d'un déplacement ou d'un
 * report) : la ligne gardée prend la provenance la plus forte des deux, V puis N, L, B, H, P
 * (shared/provenance.ts, RANG_DE_PROVENANCE ; un test veille à l'accord). Une ligne déplacée garde
 * la sienne.
 */
export const RANG_DE_PROVENANCE = ["V", "N", "L", "B", "H", "P", "D"];
export function provenancePlusForte(a, b) {
  const rang = p => {
    const i = RANG_DE_PROVENANCE.indexOf(String(p ?? "").trim().toUpperCase());
    return i < 0 ? RANG_DE_PROVENANCE.indexOf("B") : i;
  };
  return RANG_DE_PROVENANCE[Math.min(rang(a), rang(b))];
}

/** Le champ provenance à écrire sur la ligne gardée, s'il change (rien sans la colonne). */
function provenanceGardee(gardee, autre) {
  if (gardee?.provenance === undefined || autre?.provenance === undefined) return {};
  const p = provenancePlusForte(gardee.provenance, autre.provenance);
  return p === gardee.provenance ? {} : { provenance: p };
}

/** Identifiants externes : s'ils diffèrent, la gardée garde le sien et l'autre se note. */
export const IDENTIFIANTS_EXTERNES = {
  plants: ["wikidata_qid", "gbif_id", "itis_id", "pow_id", "ncbi_tax_id", "europeana_id", "iucn_id"],
  molecules: ["pubchem_cid", "cas_number", "inchi_key", "chebi_id", "coconut_id", "wikidata_qid"],
  recettes: ["wikidata_qid"],
  bibliography_entries: ["doi", "isbn", "issn", "pmid", "arxiv_id", "wikidata_qid"],
  raw_materials: ["wikidata_qid"],
};

/** Profil radar : 50 partout est la valeur par défaut, pas une mesure (CLAUDE.md). */
const RADAR = ["radar_earthiness", "radar_freshness", "radar_intensity", "radar_spiciness", "radar_sweetness", "radar_warmth"];

/** Tables de travail (L2, L3, N3d) dont une ligne n'est qu'un lien : retirée quand sa fiche est supprimée. */
const LIENS_DE_TRAVAIL = new Set([
  "plantes_masquees",
  "litterature_liens",
  "litterature_lotus_lectures",
  "litterature_lotus_enonces",
  "litterature_file",
  "document_entree_liens",
  "enonce_entree_liens",
]);

/**
 * Lot N3d : une ligne qui dit quelque chose de la fiche elle-même, pas de son contenu. À la fusion,
 * celle de l'absorbée est archivée puis retirée au lieu d'être redirigée : masquer l'absorbée ne
 * dit rien de la gardée, que n3-masquer.mjs recalcule.
 */
const RETIREES_A_LA_FUSION = new Set(["plantes_masquees"]);

/**
 * Correctif du 19.12 (lot N3e, étape 4) : ce que LOTUS a lu ne change pas de fiche quand la fiche
 * gardée a été lue sous un autre QID. Une lecture vaut pour le QID sous lequel elle a été faite
 * (litterature_lotus_lectures.plante_qid), et ses énoncés avec elle (même lot, même fiche). À la
 * fusion de deux plantes, une lecture de l'absorbée et ses énoncés ne suivent que si ce QID est l'un
 * de ceux sous lesquels la gardée a été lue, ou celui qu'elle portera ; sinon archivés puis retirés
 * (un énoncé sans lecture de l'absorbée, QID inconnu, aussi). Pour deux molécules, un énoncé ne suit
 * que si la gardée porte le QID du composé ou son InChIKey.
 */
const LOTUS_LECTURES = "litterature_lotus_lectures";
const LOTUS_ENONCES = "litterature_lotus_enonces";
const identifiant = v => (vide(v) ? null : String(v).trim().toUpperCase());

/** La plante est une matière rattachée à une espèce (plante_rattachements, type matiere_de). */
async function estMatiereRattachee(conn, ctx, id) {
  if (!ctx.structure.has("plante_rattachements")) return false;
  const [r] = await conn.query("SELECT 1 FROM plante_rattachements WHERE plant_id = ? AND type = 'matiere_de' LIMIT 1", [id]);
  return r.length > 0;
}

/** Les lectures LOTUS de l'absorbée, par lot : celles qui suivent la fusion, celles qui sont retirées. */
async function lotusDesPlantes(conn, ctx, { garde, absorbe, qidApres }) {
  if (!ctx.structure.has(LOTUS_LECTURES) || !ctx.structure.has(LOTUS_ENONCES)) return null;
  const [lectG] = await conn.query(`SELECT DISTINCT plante_qid FROM ${q(LOTUS_LECTURES)} WHERE plant_id = ?`, [garde]);
  const qids = new Set(lectG.map(r => identifiant(r.plante_qid)).filter(Boolean));
  if (identifiant(qidApres)) qids.add(identifiant(qidApres));
  const [lectA] = await conn.query(`SELECT lot_id, plante_qid FROM ${q(LOTUS_LECTURES)} WHERE plant_id = ?`, [absorbe]);
  const [enA] = await conn.query(`SELECT lot_id, COUNT(*) AS n FROM ${q(LOTUS_ENONCES)} WHERE plant_id = ? GROUP BY lot_id`, [absorbe]);
  const lots = new Map();
  for (const l of lectA) lots.set(Number(l.lot_id), { lot: Number(l.lot_id), qid: identifiant(l.plante_qid), lectures: 1, enonces: 0 });
  for (const e of enA) {
    const x = lots.get(Number(e.lot_id)) ?? { lot: Number(e.lot_id), qid: null, lectures: 0, enonces: 0 };
    x.enonces = Number(e.n);
    lots.set(x.lot, x);
  }
  const suivent = [];
  const retires = [];
  for (const x of [...lots.values()].sort((a, b) => a.lot - b.lot)) (x.qid && qids.has(x.qid) ? suivent : retires).push(x);
  return { genre: "plantes", qidsDeLaGardee: [...qids].sort(), suivent, retires };
}

/** Les énoncés LOTUS rapprochés de la molécule absorbée : ceux qui suivent, ceux qui sont retirés, par composé. */
async function lotusDesMolecules(conn, ctx, { absorbe, qidApres, inchikeyApres }) {
  if (!ctx.structure.has(LOTUS_ENONCES)) return null;
  const [en] = await conn.query(`SELECT id, compose_qid, inchikey FROM ${q(LOTUS_ENONCES)} WHERE molecule_id = ? ORDER BY id`, [absorbe]);
  const qid = identifiant(qidApres);
  const ik = identifiant(inchikeyApres);
  const suivent = [];
  const parCompose = new Map();
  for (const e of en) {
    if ((qid && identifiant(e.compose_qid) === qid) || (ik && identifiant(e.inchikey) === ik)) {
      suivent.push(Number(e.id));
      continue;
    }
    const cle = `${identifiant(e.compose_qid) ?? ""}\u0001${identifiant(e.inchikey) ?? ""}`;
    const g = parCompose.get(cle) ?? { compose: identifiant(e.compose_qid), inchikey: identifiant(e.inchikey), ids: [] };
    g.ids.push(Number(e.id));
    parCompose.set(cle, g);
  }
  const retires = [...parCompose.values()].map(g => ({ compose: g.compose, inchikey: g.inchikey, enonces: g.ids.length, ids: g.ids }));
  return { genre: "molecules", qidDeLaGardee: qid, inchikeyDeLaGardee: ik, suivent, retires };
}

const dansLaListe = (colonne, ids, dedans = true) => ({ sql: `${colonne} ${dedans ? "" : "NOT "}IN (${ids.map(() => "?").join(", ")})`, params: ids });

/** Une référence LOTUS d'une fusion : retire ce qui ne suit pas (archivé), redirige le reste. */
async function traiterLotus(conn, ctx, m, lotus, { table, absorbe, garde, appliquer, raisonFusion, origine }) {
  const bilans = [];
  const traiter = async (mode, filtre, raison) => {
    const b = await traiterMorceau(conn, ctx, m, { cible: table, de: absorbe, vers: garde, mode, appliquer, raison, origine, filtre });
    if (b.lignes) bilans.push(b);
  };
  if (lotus.genre === "plantes") {
    const gardee = lotus.qidsDeLaGardee.length ? `la fiche gardée ${garde} est lue sous ${lotus.qidsDeLaGardee.join(", ")}` : `la fiche gardée ${garde} n'est lue sous aucun QID`;
    for (const x of lotus.retires) {
      const lu = x.qid ? `lu sous ${x.qid}` : "sans lecture de la fiche absorbée (QID inconnu)";
      await traiter("retirer", { sql: "lot_id = ?", params: [x.lot] }, `${raisonFusion} : LOTUS, lot ${x.lot}, ${lu} ; ${gardee}`);
    }
    const suivent = lotus.suivent.map(x => x.lot);
    if (suivent.length) await traiter("rediriger", dansLaListe("lot_id", suivent), raisonFusion);
    return bilans;
  }
  const gardee = `la molécule gardée ${garde} porte ${lotus.qidDeLaGardee ?? "aucun QID"} et ${lotus.inchikeyDeLaGardee ?? "aucune InChIKey"}`;
  for (const x of lotus.retires) {
    await traiter("retirer", dansLaListe("id", x.ids), `${raisonFusion} : LOTUS, énoncé rapproché par ${x.compose ?? "?"} / ${x.inchikey ?? "sans InChIKey"} ; ${gardee}`);
  }
  if (lotus.suivent.length) await traiter("rediriger", dansLaListe("id", lotus.suivent), raisonFusion);
  return bilans;
}

// --------------------------------------------------------------------------
// Contexte : la carte, la structure de la base, ses clés uniques.

const contextes = new WeakMap();

export async function contexte(conn) {
  if (contextes.has(conn)) return contextes.get(conn);
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const [stats] = await conn.query(
    `SELECT TABLE_NAME AS t, INDEX_NAME AS i, COLUMN_NAME AS c FROM information_schema.STATISTICS
      WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0 ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`
  );
  const uniques = new Map();
  for (const s of stats) {
    const cle = `${s.t}\u0000${s.i}`;
    if (!uniques.has(cle)) uniques.set(cle, { table: s.t, colonnes: [] });
    uniques.get(cle).colonnes.push(s.c);
  }
  const parTable = new Map();
  for (const u of uniques.values()) {
    if (u.colonnes.length === 1 && u.colonnes[0] === "id") continue;
    parTable.set(u.table, [...(parTable.get(u.table) ?? []), u.colonnes]);
  }
  const [nullables] = await conn.query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND IS_NULLABLE = 'YES'"
  );
  const ctx = {
    carte,
    structure,
    uniques: parTable,
    nullable: new Set(nullables.map(n => `${n.t}.${n.c}`)),
  };
  contextes.set(conn, ctx);
  return ctx;
}

/** Oublie le contexte d'une connexion (après une migration, dans un test). */
export function oublierContexte(conn) {
  contextes.delete(conn);
}

/**
 * Les journaux ne se redirigent jamais (compléments N2, 16.12) : ils gardent
 * l'identifiant d'origine, que la table fusions permet de retrouver. Écrits
 * ici en plus de la carte, pour qu'une carte refaite ne les fasse pas bouger.
 */
/** Le lien d'article que bibliography_sources peut aussi viser (compléments N2, point 4). */
const LIEN_ARTICLE = { table: "bibliography_entity_links", colonne: "bibliography_id" };

async function existeDansSources(conn, ctx, id) {
  if (!ctx.structure.has("bibliography_sources")) return false;
  const [r] = await conn.query("SELECT 1 FROM bibliography_sources WHERE id = ? LIMIT 1", [id]);
  return r.length > 0;
}

export const JOURNAUX = new Set(["analytics_events", "modification_history", "descriptor_link_audit_log"]);

/**
 * Les morceaux de la carte qui visent `cible` : une clé simple, une valeur de
 * type d'un lien à type, ou une colonne de texte. Journaux exclus.
 */
function morceauxVers(ctx, cible) {
  const { carte, structure } = ctx;
  const sortie = [];
  for (const ref of carte.references) {
    if (ref.categorie === "journal" || JOURNAUX.has(ref.table) || ref.table === "archive_valeurs") continue;
    if (!presente(structure, ref, carte)) continue;
    const cols = structure.get(ref.table);
    const ligne = ref.ligne === "id" || !ref.ligne ? (cols.includes("id") ? ["id"] : null) : ref.ligne;
    if (ref.genre === "texte") {
      if (ref.cible === cible && ligne) sortie.push({ ref, table: ref.table, colonne: ref.colonne, texte: true, ligne, libelle: `${ref.colonne} (texte)` });
      continue;
    }
    for (const m of morceaux(ref, carte, structure)) {
      if (m.cible !== cible) continue;
      sortie.push({ ref, table: ref.table, colonne: m.colonne, type: m.type, colonneType: ref.colonneType, ligne: ligne ?? cols, libelle: m.libelle });
    }
  }
  return sortie;
}

// --------------------------------------------------------------------------
// Petits outils

export function vide(v) {
  if (v === null || v === undefined) return true;
  if (typeof v === "string") return v.trim() === "";
  if (Array.isArray(v)) return v.length === 0;
  if (typeof v === "object" && v.constructor === Object) return Object.keys(v).length === 0;
  return false;
}

function norme(v) {
  if (v === null || v === undefined) return "∅";
  if (v instanceof Date) return v.toISOString();
  if (Buffer.isBuffer(v)) return v.toString("hex");
  if (typeof v === "object") return JSON.stringify(v);
  return String(v);
}

/** Valeur à passer en paramètre : un objet JSON en texte. */
function param(ctx, table, colonne, v) {
  if (v !== null && typeof v === "object" && !(v instanceof Date) && !Buffer.isBuffer(v)) return JSON.stringify(v);
  if (ctx.structure.types.get(`${table}.${colonne}`) === "json" && typeof v !== "string" && v !== null && v !== undefined) return JSON.stringify(v);
  return v;
}

/** Désigne une ligne par ses colonnes (`id`, ou les colonnes de sa clé). */
function designer(ctx, table, ligne, row) {
  return {
    sql: ligne.map(c => `${q(c)} <=> ?`).join(" AND "),
    params: ligne.map(c => param(ctx, table, c, row[c])),
    limite: !(ligne.length === 1 && ligne[0] === "id") ? " LIMIT 1" : "",
  };
}

/** Archive une ligne entière (désignée par `ligne`) dans archive_valeurs (origine « nettoyage-N2 » par défaut). */
async function archiver(conn, ctx, table, ligne, row, raison, origine = ORIGINE_N2) {
  const colonnes = ctx.structure.get(table);
  const d = designer(ctx, table, ligne, row);
  const parId = ligne.length === 1 && ligne[0] === "id";
  const valeurs = `JSON_OBJECT(${colonnes.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const ligneId = parId ? "IF(id BETWEEN -2147483648 AND 2147483647, id, NULL)" : "NULL";
  const ligneCle = parId
    ? "IF(id BETWEEN -2147483648 AND 2147483647, NULL, JSON_OBJECT('id', id))"
    : `JSON_OBJECT(${ligne.map(c => `'${c.replace(/'/g, "''")}', ${q(c)}`).join(", ")})`;
  const [r] = await conn.query(
    `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
     SELECT ?, ${ligneId}, ${ligneCle}, ${valeurs}, ?, ? FROM ${q(table)} WHERE ${d.sql}${d.limite}`,
    [table, String(raison).slice(0, 255), origine, ...d.params]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} : ${r.affectedRows} lignes archivées pour une ligne désignée ; arrêt.`);
}

async function retirer(conn, ctx, table, ligne, row) {
  const d = designer(ctx, table, ligne, row);
  const [r] = await conn.query(`DELETE FROM ${q(table)} WHERE ${d.sql}${d.limite}`, d.params);
  if (r.affectedRows !== 1) throw new Error(`${table} : ${r.affectedRows} lignes retirées pour une ligne désignée ; arrêt.`);
}

async function modifier(conn, ctx, table, ligne, row, valeurs) {
  const cols = Object.keys(valeurs);
  if (!cols.length) return;
  const d = designer(ctx, table, ligne, row);
  const [r] = await conn.query(
    `UPDATE ${q(table)} SET ${cols.map(c => `${q(c)} = ?`).join(", ")} WHERE ${d.sql}${d.limite}`,
    [...cols.map(c => param(ctx, table, c, valeurs[c])), ...d.params]
  );
  if (r.affectedRows !== 1) throw new Error(`${table} : ${r.affectedRows} lignes modifiées pour une ligne désignée ; arrêt.`);
}

// --------------------------------------------------------------------------
// Les clés qui disent qu'une ligne redirigée existe déjà.

function clesDeConflit(ctx, m) {
  const { table, colonne, ref } = m;
  const doublon = ctx.carte.doublons.find(d => d.table === table);
  const symetrique = c => !!(doublon?.symetrique && doublon.cle.length === c.length && doublon.cle.every(x => c.includes(x)));
  const uniques = (ctx.uniques.get(table) ?? []).filter(c => c.includes(colonne));
  if (uniques.length) return uniques.map(c => ({ colonnes: c, symetrique: symetrique(c) }));
  if (doublon?.cle.includes(colonne)) return [{ colonnes: doublon.cle, symetrique: !!doublon.symetrique }];
  if (ref.categorie === "liaison" || LIENS_DE_TRAVAIL.has(table)) {
    const colonnes = ctx.structure.get(table).filter(c => !HORS_COMPARAISON.has(c));
    return [{ colonnes, symetrique: false }];
  }
  return [];
}

function empreinte(cle, row) {
  const v = cle.colonnes.map(c => norme(row[c]));
  if (cle.symetrique) v.sort();
  return v.join("\u0001");
}

/** Colonnes de la même table qui désignent aussi la cible (paire a,b). */
function voisines(ctx, m, cible) {
  if (m.texte || m.type !== undefined) return [];
  return ctx.carte.references
    .filter(r => r.genre === "cle" && r.table === m.table && r.cible === cible && r.colonne !== m.colonne)
    .map(r => r.colonne)
    .filter(c => ctx.structure.get(m.table)?.includes(c));
}

// --------------------------------------------------------------------------
// Un morceau : rediriger (de → vers), vider (vers = null), ou retirer.

/**
 * mode : "rediriger" (vers une autre fiche), "vider", "retirer".
 * `origine` : celle des lignes archivées (nettoyage-N2 par défaut). `filtre` (lot N3b) :
 * { sql, params }, une condition de plus sur les lignes à traiter (pas sur les lignes existantes
 * de la fiche visée, qui servent au règlement des conflits).
 * Rend { table, reference, lignes, redirigees, conflits, retirees, videes }.
 */
async function traiterMorceau(conn, ctx, m, { cible, de, vers, mode, appliquer, raison, origine = ORIGINE_N2, filtre = null }) {
  const bilan = { table: m.table, reference: m.libelle, lignes: 0, redirigees: 0, conflits: 0, retirees: 0, videes: 0 };
  if (m.texte) return traiterTexte(conn, ctx, m, { de, vers, mode, appliquer, raison, bilan, origine });
  const archiver_ = (table, ligne, row, texte) => archiver(conn, ctx, table, ligne, row, texte, origine);

  const typeSql = m.type !== undefined ? ` AND ${q(m.colonneType)} = ?` : "";
  const typeParams = m.type !== undefined ? [m.type] : [];
  const filtreSql = filtre ? ` AND (${filtre.sql})` : "";
  const [aTraiter] = await conn.query(
    `SELECT * FROM ${q(m.table)} WHERE ${q(m.colonne)} = ?${typeSql}${filtreSql}${appliquer ? " FOR UPDATE" : ""}`,
    [de, ...typeParams, ...(filtre?.params ?? [])]
  );
  bilan.lignes = aTraiter.length;
  if (!aTraiter.length) return bilan;
  const libelle = m.type !== undefined ? `${m.colonneType} = '${m.type}' : ${m.colonne}` : m.colonne;
  const nullable = ctx.nullable.has(`${m.table}.${m.colonne}`);

  if (mode === "retirer") {
    for (const r of aTraiter) {
      if (appliquer) {
        await archiver_(m.table, m.ligne, r, `${raison} : lien retiré (${libelle} = ${de})`);
        await retirer(conn, ctx, m.table, m.ligne, r);
      }
      bilan.retirees++;
    }
    return bilan;
  }

  if (mode === "vider") {
    if (!nullable) throw new Error(`${m.table}.${m.colonne} ne peut pas être vidé (NOT NULL) et aucune fiche de report n'est donnée.`);
    for (const r of aTraiter) {
      if (appliquer) {
        await archiver_(m.table, m.ligne, r, `${raison} : ${libelle} ${de} vidé`);
        await modifier(conn, ctx, m.table, m.ligne, r, { [m.colonne]: null });
      }
      bilan.videes++;
    }
    return bilan;
  }

  // Rediriger : les lignes qui existent déjà pour la fiche visée.
  const cles = clesDeConflit(ctx, m);
  const autres = voisines(ctx, m, cible);
  const partenaires = [...new Set(cles.filter(c => c.symetrique).flatMap(c => c.colonnes).filter(c => c !== m.colonne))];
  const [existantes] = cles.length
    ? await conn.query(
        `SELECT * FROM ${q(m.table)} WHERE (${[m.colonne, ...partenaires].map(c => `${q(c)} = ?`).join(" OR ")})${typeSql}${appliquer ? " FOR UPDATE" : ""}`,
        [...[m.colonne, ...partenaires].map(() => vers), ...typeParams]
      )
    : [[]];
  const index = cles.map(() => new Map());
  const indexer = row => cles.forEach((c, i) => index[i].set(empreinte(c, row), row));
  existantes.forEach(indexer);
  const exclues = new Set(cles.flatMap(c => c.colonnes));

  for (const r of aTraiter) {
    const nouvelle = { ...r, [m.colonne]: vers };
    // La fiche se désignerait elle-même (une recette parente d'elle-même).
    const soiMeme = m.table === cible && Number(r.id) === Number(vers);
    // Une paire qui deviendrait (g, g).
    const boucle = autres.some(c => Number(nouvelle[c]) === Number(vers));
    if (soiMeme || boucle) {
      const lien = m.ref.categorie === "liaison" || LIENS_DE_TRAVAIL.has(m.table);
      if (boucle && lien) {
        if (appliquer) {
          await archiver_(m.table, m.ligne, r, `${raison} : ${libelle} ${de} → ${vers} ferait une paire (${vers}, ${vers}) ; retirée`);
          await retirer(conn, ctx, m.table, m.ligne, r);
        }
        bilan.retirees++;
      } else {
        if (!nullable) throw new Error(`${m.table}.${m.colonne} : la ligne se désignerait elle-même et ne peut pas être vidée.`);
        if (appliquer) {
          await archiver_(m.table, m.ligne, r, `${raison} : ${libelle} ${de} → ${vers} se désignerait lui-même ; vidé`);
          await modifier(conn, ctx, m.table, m.ligne, r, { [m.colonne]: null });
        }
        bilan.videes++;
      }
      continue;
    }
    let existante = null;
    for (let i = 0; i < cles.length && !existante; i++) existante = index[i].get(empreinte(cles[i], nouvelle)) ?? null;
    if (existante) {
      // Garder l'existante, compléter ses champs vides, retirer la redirigée.
      const champs = {};
      for (const c of ctx.structure.get(m.table)) {
        if (HORS_COMPARAISON.has(c) || exclues.has(c) || c === m.colonne || autres.includes(c)) continue;
        if (vide(existante[c]) && !vide(r[c])) champs[c] = r[c];
      }
      Object.assign(champs, provenanceGardee(existante, r));
      if (appliquer) {
        if (Object.keys(champs).length) {
          await archiver_(m.table, m.ligne, existante, `${raison} : ligne complétée par celle de ${libelle} = ${de}`);
          await modifier(conn, ctx, m.table, m.ligne, existante, champs);
        }
        await archiver_(m.table, m.ligne, r, `${raison} : ${libelle} ${de} → ${vers} existait déjà ; retirée`);
        await retirer(conn, ctx, m.table, m.ligne, r);
      }
      Object.assign(existante, champs);
      bilan.conflits++;
      bilan.retirees++;
      continue;
    }
    if (appliquer) {
      await archiver_(m.table, m.ligne, r, `${raison} : ${libelle} ${de} → ${vers}`);
      await modifier(conn, ctx, m.table, m.ligne, r, { [m.colonne]: vers });
    }
    indexer(nouvelle);
    bilan.redirigees++;
  }
  return bilan;
}

/** Remplace (ou retire, si `nouveau` est null) un identifiant dans une liste rangée en texte. */
export function remplacerDansTexte(valeur, ancien, nouveau) {
  const idDe = x => {
    if (x !== null && typeof x === "object") {
      const cle = ["id", "molecule_id", "plant_id"].find(k => x[k] !== undefined);
      return cle ? { cle, n: Number(x[cle]) } : { cle: null, n: NaN };
    }
    return { cle: null, n: Number(x) };
  };
  const remplacer = x => {
    const { cle, n } = idDe(x);
    if (n !== ancien) return x;
    if (nouveau === null) return undefined;
    if (cle) return { ...x, [cle]: typeof x[cle] === "string" ? String(nouveau) : nouveau };
    return typeof x === "string" ? String(nouveau) : nouveau;
  };
  const dedoublonner = liste => {
    const vus = new Set();
    return liste.filter(x => {
      if (x === undefined) return false;
      const { n } = idDe(x);
      if (!Number.isInteger(n)) return true;
      if (vus.has(n)) return false;
      vus.add(n);
      return true;
    });
  };
  let v = valeur;
  let enJson = typeof v !== "string";
  if (typeof v === "string") {
    try {
      const p = JSON.parse(v);
      if (Array.isArray(p) || typeof p === "number") {
        v = p;
        enJson = true;
      }
    } catch {
      /* liste séparée */
    }
  }
  if (enJson) {
    const liste = Array.isArray(v) ? v : [v];
    return JSON.stringify(dedoublonner(liste.map(remplacer)));
  }
  const s = String(v);
  const sep = (s.match(/\s*[,;]\s*/) ?? [", "])[0];
  return dedoublonner(s.split(/[\s,;]+/).filter(Boolean).map(remplacer)).join(sep);
}

async function traiterTexte(conn, ctx, m, { de, vers, mode, appliquer, raison, bilan, origine = ORIGINE_N2 }) {
  const [candidates] = await conn.query(
    `SELECT * FROM ${q(m.table)} WHERE CAST(${q(m.colonne)} AS CHAR) LIKE ?${appliquer ? " FOR UPDATE" : ""}`,
    [`%${de}%`]
  );
  for (const r of candidates) {
    if (!identifiantsDuTexte(r[m.colonne]).includes(de)) continue;
    bilan.lignes++;
    const nouveau = remplacerDansTexte(r[m.colonne], de, mode === "rediriger" ? vers : null);
    if (appliquer) {
      await archiver(conn, ctx, m.table, m.ligne, r, `${raison} : ${m.colonne} (texte) ${de} → ${mode === "rediriger" ? vers : "retiré"}`, origine);
      await modifier(conn, ctx, m.table, m.ligne, r, { [m.colonne]: nouveau });
    }
    if (mode === "rediriger") bilan.redirigees++;
    else bilan.videes++;
  }
  return bilan;
}

// --------------------------------------------------------------------------
// Les cas de qualité qu'une fusion règle.

async function casAFermer(conn, table, garde, absorbe) {
  const groupes = [];
  if (table === "molecules") {
    for (const f of [garde, absorbe]) {
      const cas = f.cas_number === null || f.cas_number === undefined ? "" : String(f.cas_number).trim();
      if (!cas) continue;
      const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM molecules WHERE cas_number = ? AND id <> ?", [cas, absorbe.id]);
      if (Number(n) <= 1) groupes.push({ type: "cas_conflict", cle: `cas:${cas}` });
    }
  }
  if (table === "bibliography_entries") {
    for (const f of [garde, absorbe]) {
      const doi = f.doi === null || f.doi === undefined ? "" : String(f.doi).trim().toLowerCase();
      if (!doi) continue;
      const [[{ n }]] = await conn.query("SELECT COUNT(*) AS n FROM bibliography_entries WHERE LOWER(TRIM(doi)) = ? AND id <> ?", [doi, absorbe.id]);
      if (Number(n) <= 1) groupes.push({ type: "bibliography_duplicate", cle: `doi:${doi}` });
    }
  }
  const sortie = [];
  for (const g of groupes) {
    const [cas] = await conn.query(
      "SELECT * FROM data_quality_remediation_cases WHERE case_type = ? AND group_key = ? AND status IN ('open', 'reviewed')",
      [g.type, g.cle]
    );
    for (const c of cas) if (!sortie.some(s => s.id === c.id)) sortie.push(c);
  }
  return sortie;
}

// --------------------------------------------------------------------------
// Fusion

async function lire(conn, table, id, verrou) {
  const [[l]] = await conn.query(`SELECT * FROM ${q(table)} WHERE id = ?${verrou ? " FOR UPDATE" : ""}`, [id]);
  return l ?? null;
}

async function fusionDe(conn, table, absorbe) {
  try {
    const [[f]] = await conn.query("SELECT * FROM fusions WHERE table_nom = ? AND absorbe_id = ?", [table, absorbe]);
    return f ?? null;
  } catch {
    return null;
  }
}

/**
 * Fusionne `absorbe` dans `garde` (même table). Rend
 * { table, garde, absorbe, etat: "a-faire" | "faite" | "deja-faite" | "refusee",
 *   motif?, references, champs, identifiantsDifferents, casFermes }.
 */
export async function fusionner(conn, { table, garde, absorbe, raison, appliquer = false, origine = ORIGINE_N2 }) {
  const ctx = await contexte(conn);
  garde = Number(garde);
  absorbe = Number(absorbe);
  const sortie = { table, garde, absorbe, etat: "a-faire", motif: null, references: [], champs: [], identifiantsDifferents: [], casFermes: 0 };
  const refus = motif => Object.assign(sortie, { etat: "refusee", motif });
  if (!TABLES_FICHES.includes(table)) return refus(`table ${table} hors des fiches fusionnables`);
  if (garde === absorbe) return refus("la fiche gardée et la fiche absorbée sont la même");

  const verifier = async verrou => {
    const g = await lire(conn, table, garde, verrou);
    const a = await lire(conn, table, absorbe, verrou);
    if (!a) {
      const f = await fusionDe(conn, table, absorbe);
      if (f && Number(f.garde_id) === garde) return { deja: true };
      if (f) return { motif: `fiche absorbée ${absorbe} absente : déjà absorbée par ${f.garde_id}` };
      return { motif: `fiche absorbée ${absorbe} absente de ${table}` };
    }
    if (!g) {
      const f = await fusionDe(conn, table, garde);
      return { motif: `fiche gardée ${garde} absente de ${table}${f ? ` : absorbée par ${f.garde_id}` : ""}` };
    }
    return { g, a };
  };

  const premier = await verifier(false);
  if (premier.deja) return Object.assign(sortie, { etat: "deja-faite" });
  if (premier.motif) return refus(premier.motif);

  // Lot N4b : les plantes dont la nature peut changer (les deux fiches, leurs espèces, leurs rattachées).
  const voisines = table === "plants" ? [...(await plantesVoisines(conn, garde)), ...(await plantesVoisines(conn, absorbe))] : [];

  const travail = async conn => {
    const v = await verifier(appliquer);
    if (v.deja || v.motif) throw new Error(v.motif ?? "fusion faite entre-temps");
    const { g, a } = v;

    // Champs de la gardée à compléter, identifiants différents.
    const colonnes = ctx.structure.get(table);
    for (const c of colonnes) {
      if (PROTEGEES.has(c) || RADAR.includes(c)) continue;
      // Lot N4b : la nature d'une plante se tire des rattachements ; elle se recalcule après.
      if (table === "plants" && c === "nature") continue;
      if (vide(g[c]) && !vide(a[c])) sortie.champs.push(c);
    }
    if (table === "molecules" && RADAR.every(c => colonnes.includes(c))) {
      const parDefaut = f => RADAR.every(c => f[c] === null || Number(f[c]) === 50);
      if (parDefaut(g) && !parDefaut(a)) sortie.champs.push(...RADAR);
    }
    // Une matière rattachée ne porte pas de QID de taxon (lot N3a) : la fusion ne lui pose pas celui de l'absorbée.
    if (table === "plants" && sortie.champs.includes("wikidata_qid") && (await estMatiereRattachee(conn, ctx, garde))) {
      sortie.champs = sortie.champs.filter(c => c !== "wikidata_qid");
      sortie.qidNonRepris = a.wikidata_qid;
    }
    for (const c of IDENTIFIANTS_EXTERNES[table] ?? []) {
      if (!colonnes.includes(c) || vide(g[c]) || vide(a[c])) continue;
      if (String(g[c]).trim().toLowerCase() !== String(a[c]).trim().toLowerCase()) {
        sortie.identifiantsDifferents.push({ colonne: c, garde: g[c], absorbe: a[c] });
      }
    }
    const notes = sortie.identifiantsDifferents.map(d => `${d.colonne} différent : gardé ${d.garde}, absorbé ${d.absorbe}`);
    if (sortie.qidNonRepris) notes.push(`wikidata_qid ${sortie.qidNonRepris} non repris : la fiche gardée est une matière rattachée`);
    const raisonFusion = `fusion ${table} ${absorbe} → ${garde}`;

    // Ce que LOTUS a lu : ce qui suit la fusion, ce qui est retiré (correctif du 19.12).
    const apres = c => (sortie.champs.includes(c) ? a[c] : g[c]);
    const lotus =
      table === "plants"
        ? await lotusDesPlantes(conn, ctx, { garde, absorbe, qidApres: apres("wikidata_qid") })
        : table === "molecules"
          ? await lotusDesMolecules(conn, ctx, { absorbe, qidApres: apres("wikidata_qid"), inchikeyApres: apres("inchi_key") })
          : null;
    if (lotus?.retires.length) sortie.lotus = lotus;

    if (appliquer) {
      await archiver(conn, ctx, table, ["id"], g, `${raisonFusion} : fiche gardée, avant la fusion`, origine);
      await archiver(conn, ctx, table, ["id"], a, `${raisonFusion} : fiche absorbée`, origine);
    }

    // Compléments N2 (point 4) : un lien d'article dont le bibliography_id
    // existe dans bibliography_sources vise cette table, pas l'article : il ne
    // suit jamais la fusion. Vérifié pour chaque article absorbé, et dit.
    const dansSources = table === "bibliography_entries" && (await existeDansSources(conn, ctx, absorbe));
    if (table === "bibliography_entries") sortie.sourcesVerifiee = true;

    for (const m of morceauxVers(ctx, table)) {
      if (dansSources && m.table === LIEN_ARTICLE.table && m.colonne === LIEN_ARTICLE.colonne && m.type === undefined) {
        const [[{ n }]] = await conn.query(`SELECT COUNT(*) AS n FROM ${q(m.table)} WHERE ${q(m.colonne)} = ?`, [absorbe]);
        sortie.liensSources = { table: m.table, colonne: m.colonne, lignes: Number(n) };
        continue;
      }
      const colonneLotus = lotus?.genre === "plantes" ? "plant_id" : "molecule_id";
      if (lotus && !m.texte && m.type === undefined && m.colonne === colonneLotus && (m.table === LOTUS_ENONCES || (lotus.genre === "plantes" && m.table === LOTUS_LECTURES))) {
        sortie.references.push(...(await traiterLotus(conn, ctx, m, lotus, { table, absorbe, garde, appliquer, raisonFusion, origine })));
        continue;
      }
      const mode = RETIREES_A_LA_FUSION.has(m.table) ? "retirer" : "rediriger";
      const b = await traiterMorceau(conn, ctx, m, { cible: table, de: absorbe, vers: garde, mode, appliquer, raison: raisonFusion, origine });
      if (b.lignes) sortie.references.push(b);
    }

    const cas = await casAFermer(conn, table, g, a);
    sortie.casFermes = cas.length;

    if (appliquer) {
      if (sortie.champs.length) {
        await conn.query(
          `UPDATE ${q(table)} g JOIN ${q(table)} a ON a.id = ? SET ${sortie.champs.map(c => `g.${q(c)} = a.${q(c)}`).join(", ")} WHERE g.id = ?`,
          [absorbe, garde]
        );
      }
      const [del] = await conn.query(`DELETE FROM ${q(table)} WHERE id = ?`, [absorbe]);
      if (del.affectedRows !== 1) throw new Error(`${table} ${absorbe} : retrait impossible ; arrêt.`);
      for (const c of await casAFermer(conn, table, g, a)) {
        await archiver(conn, ctx, "data_quality_remediation_cases", ["id"], c, `${raisonFusion} : cas réglé par la fusion`, origine);
        await conn.query("UPDATE data_quality_remediation_cases SET status = 'accepted' WHERE id = ?", [c.id]);
      }
      await conn.query("INSERT INTO fusions (table_nom, garde_id, absorbe_id, raison, origine) VALUES (?, ?, ?, ?, ?)", [
        table,
        garde,
        absorbe,
        [raison, ...notes].filter(Boolean).join(" ; "),
        origine,
      ]);
      if (voisines.length) await tenirNatureAJour(conn, voisines, { raison: raisonFusion, origine });
    }
  };

  if (appliquer) {
    await enTransaction(conn, travail);
    sortie.etat = "faite";
  } else {
    await travail(conn);
  }
  return sortie;
}

// --------------------------------------------------------------------------
// Suppression

/**
 * Le travail d'une suppression, sans transaction à lui (l'appelant l'ouvre quand `appliquer`) :
 * chaque référence de la carte vers la fiche est retirée (un lien), reportée sur `report` (une fiche
 * à part entière, si `report`) ou vidée ; puis la fiche est archivée et retirée. `sauf` : des
 * références à ne pas traiter (« table.colonne » ou « table.colonne:type »), que l'appelant a déjà
 * reportées ailleurs. Rend les bilans par référence.
 */
async function retirerLaFiche(conn, ctx, { table, id, report, raison, appliquer, origine, sauf = new Set() }) {
  const references = [];
  for (const m of morceauxVers(ctx, table)) {
    if (sauf.has(`${m.table}.${m.colonne}`) || sauf.has(`${m.table}.${m.colonne}:${m.type}`)) continue;
    const lien = !m.texte && (m.ref.categorie === "liaison" || LIENS_DE_TRAVAIL.has(m.table));
    const mode = lien ? "retirer" : report !== null ? "rediriger" : "vider";
    const b = await traiterMorceau(conn, ctx, m, { cible: table, de: id, vers: report, mode, appliquer, raison, origine });
    if (b.lignes) references.push({ ...b, action: mode === "rediriger" ? "reporter" : mode });
  }
  if (appliquer) {
    const f = await lire(conn, table, id, true);
    await archiver(conn, ctx, table, ["id"], f, raison, origine);
    const [del] = await conn.query(`DELETE FROM ${q(table)} WHERE id = ?`, [id]);
    if (del.affectedRows !== 1) throw new Error(`${table} ${id} : retrait impossible ; arrêt.`);
  }
  return references;
}

/**
 * Supprime la fiche `id` de `table`. `report` : fiche de la même table qui
 * reçoit les références des fiches à part entière (ou null : elles sont
 * vidées). `origine` : celle des lignes archivées (nettoyage-N2 par défaut).
 * Rend { table, id, report, etat, motif?, references }.
 */
export async function supprimer(conn, { table, id, report = null, raison, appliquer = false, origine = ORIGINE_N2 }) {
  const ctx = await contexte(conn);
  id = Number(id);
  report = report === null || report === undefined || report === "" ? null : Number(report);
  const sortie = { table, id, report, etat: "a-faire", motif: null, references: [] };
  const refus = motif => Object.assign(sortie, { etat: "refusee", motif });
  if (!TABLES_FICHES.includes(table)) return refus(`table ${table} hors des fiches du lot`);
  if (report === id) return refus("la fiche de report est la fiche supprimée");

  const fiche = await lire(conn, table, id, false);
  if (!fiche) {
    const [[a]] = await conn.query(
      "SELECT id FROM archive_valeurs WHERE origine = ? AND table_nom = ? AND ligne_id = ? AND raison LIKE 'suppression%' LIMIT 1",
      [origine, table, id]
    );
    if (a) return Object.assign(sortie, { etat: "deja-faite" });
    return refus(`fiche ${id} absente de ${table}`);
  }
  if (report !== null && !(await lire(conn, table, report, false))) return refus(`fiche de report ${report} absente de ${table}`);

  const raisonSuppr = `suppression ${table} ${id}${raison ? ` (${raison})` : ""}`;
  const voisines = table === "plants" ? await plantesVoisines(conn, id) : [];
  const travail = async c => {
    sortie.references = await retirerLaFiche(c, ctx, { table, id, report, raison: raisonSuppr, appliquer, origine });
    // Lot N4b : l'espèce de la fiche et les fiches qui lui étaient rattachées.
    if (appliquer && voisines.length) await tenirNatureAJour(c, voisines, { raison: raisonSuppr, origine });
  };
  try {
    if (appliquer) {
      await enTransaction(conn, travail);
      sortie.etat = "faite";
    } else {
      await travail(conn);
    }
  } catch (e) {
    return refus(e.message);
  }
  return sortie;
}

// --------------------------------------------------------------------------
// Report d'une fiche vers les matières premières (lots N3d et N3e)

/** Le rôle d'une molécule dans une recette (molecules_recettes) → celui d'une matière (recette_raw_materials). */
const ROLE_EN_RECETTE = { "tête": "tete", "cœur": "coeur", fond: "base" };
const joindre = (...morceaux) => morceaux.map(m => (m === null || m === undefined ? "" : String(m).trim())).filter(Boolean).join(" ; ") || null;

/**
 * Les références qui ont un équivalent côté matières premières : une ligne de `table.colonne` qui
 * désigne la fiche devient une ligne de `vers` qui désigne la matière (`cle` : les colonnes qui,
 * avec raw_material_id, disent qu'elle existe déjà ; `ligne(r)` : ses valeurs), ou, pour un lien à
 * type d'entité, la même ligne avec le type `versType`. Les autres références sont retirées (un
 * lien) ou vidées (une fiche à part entière), comme à la suppression.
 */
export const EQUIVALENCES = {
  molecules: [
    {
      table: "molecules_recettes", colonne: "molecule_id", vers: "recette_raw_materials", cle: ["recette_id"],
      // Lot N4b : la ligne de la matière garde la provenance de la ligne d'origine.
      ligne: r => ({ recette_id: r.recette_id, percentage: r.proportion, role: ROLE_EN_RECETTE[r.role] ?? "autre", notes: r.notes, provenance: r.provenance }),
    },
    {
      table: "recette_molecules", colonne: "molecule_id", vers: "recette_raw_materials", cle: ["recette_id"],
      ligne: r => ({ recette_id: r.recette_id, percentage: r.proportion, notes: r.role ? `rôle : ${r.role}` : null }),
    },
    { table: "molecule_recettes", colonne: "moleculeId", vers: "recette_raw_materials", cle: ["recette_id"], ligne: r => ({ recette_id: r.recetteId }) },
    // Lot N4 (1.2 c) : plus d'équivalent pour plant_molecules. Un couple plante–molécule dit
    // ce que contient une plante, pas l'origine de la matière (raw_materials.plant_id la dit) :
    // il est archivé puis retiré avec les autres liens, jamais converti en raw_material_plants.
    { table: "bibliography_entity_links", colonne: "entity_id", type: "molecule", versType: "raw_material" },
    { table: "story_elements", colonne: "entity_id", type: "molecule", versType: "raw_material" },
  ],
  plants: [
    {
      table: "plant_molecules", colonne: "plant_id", vers: "raw_material_molecules", cle: ["molecule_id"],
      ligne: r => ({
        molecule_id: r.molecule_id,
        percentage: r.percentage ?? r.percentage_typical,
        is_signature: r.is_signature,
        variability: r.variability_factor,
        notes: joindre(r.notes, r.source && `source : ${r.source}`),
      }),
    },
    { table: "bibliography_entity_links", colonne: "entity_id", type: "plant", versType: "raw_material" },
    { table: "story_elements", colonne: "entity_id", type: "plant", versType: "raw_material" },
  ],
};

/** L'identifiant stable de la matière née d'une fiche : « N3-MOL-570071 », « N3-PLA-480025 ». */
export const materialIdDe = (table, id) => `N3-${table === "molecules" ? "MOL" : "PLA"}-${id}`;

/**
 * Reporte la fiche `id` de `table` (molecules ou plants) vers une matière première nouvelle :
 * 1. crée la ligne de raw_materials (`matiere` : name, category, et au choix latin_name, plant_id,
 *    notes, olfactive_profile, olfactive_family ; material_id stable, materialIdDe) ;
 * 2. reporte sur elle les références qui ont un équivalent (EQUIVALENCES) : la ligne de la fiche est
 *    archivée puis retirée (ou retypée, pour un lien à type), la ligne de la matière écrite ; si la
 *    matière l'a déjà, l'existante est gardée et complétée de ses champs vides, comme à la fusion ;
 * 3. supprime la fiche comme `supprimer` : les autres liens archivés puis retirés, les références
 *    d'une fiche à part entière vidées, la fiche archivée puis retirée.
 * Une transaction quand `appliquer`. Relancé : « deja-faite ». Rend
 * { table, id, etat, motif?, matiere: { id, material_id, valeurs }, reports: [...], references: [...] }.
 */
export async function reporterVersMatiere(conn, { table, id, matiere, raison, appliquer = false, origine = ORIGINE_N2 }) {
  const ctx = await contexte(conn);
  id = Number(id);
  const materialId = materialIdDe(table, id);
  const sortie = { table, id, etat: "a-faire", motif: null, matiere: { id: null, material_id: materialId, valeurs: null }, reports: [], references: [] };
  const refus = motif => Object.assign(sortie, { etat: "refusee", motif });
  if (!EQUIVALENCES[table]) return refus(`table ${table} : aucun report vers les matières prévu (molecules ou plants)`);
  if (!matiere?.name || !matiere?.category) return refus("la matière à créer n'a pas de nom ou de catégorie");

  const [[existante]] = await conn.query("SELECT id FROM raw_materials WHERE material_id = ?", [materialId]);
  const fiche = await lire(conn, table, id, false);
  if (!fiche) {
    if (existante) return Object.assign(sortie, { etat: "deja-faite", matiere: { ...sortie.matiere, id: Number(existante.id) } });
    return refus(`fiche ${id} absente de ${table}`);
  }
  const raisonReport = `report ${table} ${id} vers raw_materials ${materialId}${raison ? ` (${raison})` : ""}`;
  const valeurs = { material_id: materialId, ...matiere };
  sortie.matiere.valeurs = valeurs;
  const tous = morceauxVers(ctx, table);
  const voisinesDuReport = table === "plants" ? await plantesVoisines(conn, id) : [];

  const travail = async c => {
    let rm = existante ? Number(existante.id) : null;
    if (appliquer && rm === null) {
      const cols = Object.keys(valeurs).filter(k => valeurs[k] !== undefined);
      const [ins] = await c.query(
        `INSERT INTO raw_materials (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        cols.map(k => param(ctx, "raw_materials", k, valeurs[k]))
      );
      rm = Number(ins.insertId);
    }
    sortie.matiere.id = rm;
    const sauf = new Set();
    for (const e of EQUIVALENCES[table]) {
      const m = tous.find(x => !x.texte && x.table === e.table && x.colonne === e.colonne && (e.type === undefined ? x.type === undefined : x.type === e.type));
      sauf.add(`${e.table}.${e.colonne}${e.type !== undefined ? `:${e.type}` : ""}`);
      const bilan = { table: e.table, reference: m?.libelle ?? e.colonne, vers: e.vers ?? `${e.table} (${e.versType})`, lignes: 0, reportees: 0, conflits: 0 };
      sortie.reports.push(bilan);
      if (!m || !ctx.structure.has(e.vers ?? e.table)) continue;
      const typeSql = m.type !== undefined ? ` AND ${q(m.colonneType)} = ?` : "";
      const [lignes] = await c.query(`SELECT * FROM ${q(m.table)} WHERE ${q(m.colonne)} = ?${typeSql}${appliquer ? " FOR UPDATE" : ""}`, [id, ...(m.type !== undefined ? [m.type] : [])]);
      bilan.lignes = lignes.length;
      for (const r of lignes) {
        const avant = `${raisonReport} : ${e.table}.${m.libelle} ${id}`;
        if (e.versType) {
          // Un lien à type d'entité : la même ligne, retypée vers la matière, sauf si elle y est déjà.
          const autres = ctx.structure.get(m.table).filter(col => !HORS_COMPARAISON.has(col) && col !== m.colonne && col !== m.colonneType);
          const [deja] = rm === null ? [[]] : await c.query(
            `SELECT * FROM ${q(m.table)} WHERE ${q(m.colonneType)} = ? AND ${q(m.colonne)} = ?`, [e.versType, rm]
          );
          const cleUnique = (ctx.uniques.get(m.table) ?? []).find(u => u.includes(m.colonne)) ?? [];
          const meme = deja.find(d => cleUnique.filter(col => col !== m.colonne && col !== m.colonneType).every(col => norme(d[col]) === norme(r[col])) && cleUnique.length);
          if (meme) {
            const champs = {
              ...Object.fromEntries(autres.filter(col => vide(meme[col]) && !vide(r[col]) && !cleUnique.includes(col)).map(col => [col, r[col]])),
              ...provenanceGardee(meme, r),
            };
            if (appliquer) {
              if (Object.keys(champs).length) {
                await archiver(c, ctx, m.table, m.ligne, meme, `${avant} : ligne de la matière complétée`, origine);
                await modifier(c, ctx, m.table, m.ligne, meme, champs);
              }
              await archiver(c, ctx, m.table, m.ligne, r, `${avant} : la matière avait déjà ce lien ; retirée`, origine);
              await retirer(c, ctx, m.table, m.ligne, r);
            }
            bilan.conflits++;
          } else {
            if (appliquer) {
              await archiver(c, ctx, m.table, m.ligne, r, `${avant} → ${e.versType} ${rm}`, origine);
              await modifier(c, ctx, m.table, m.ligne, r, { [m.colonneType]: e.versType, [m.colonne]: rm });
            }
            bilan.reportees++;
          }
          continue;
        }
        // Une autre table : la ligne de la matière, écrite ou complétée ; celle de la fiche, retirée.
        const nouvelle = e.ligne(r);
        const [deja] = rm === null ? [[]] : await c.query(
          `SELECT * FROM ${q(e.vers)} WHERE raw_material_id = ? AND ${e.cle.map(col => `${q(col)} <=> ?`).join(" AND ")} LIMIT 1${appliquer ? " FOR UPDATE" : ""}`,
          [rm, ...e.cle.map(col => nouvelle[col])]
        );
        if (deja.length) {
          const ex = deja[0];
          const champs = {
            ...Object.fromEntries(Object.entries(nouvelle).filter(([col, v]) => !e.cle.includes(col) && vide(ex[col]) && !vide(v))),
            ...provenanceGardee(ex, nouvelle),
          };
          if (appliquer && Object.keys(champs).length) {
            await archiver(c, ctx, e.vers, ["id"], ex, `${avant} : ligne de la matière complétée`, origine);
            await modifier(c, ctx, e.vers, ["id"], ex, champs);
          }
          bilan.conflits++;
        } else {
          if (appliquer) {
            const cols = ["raw_material_id", ...Object.keys(nouvelle).filter(col => nouvelle[col] !== undefined && nouvelle[col] !== null)];
            const v = { raw_material_id: rm, ...nouvelle };
            await c.query(`INSERT INTO ${q(e.vers)} (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map(col => param(ctx, e.vers, col, v[col])));
          }
          bilan.reportees++;
        }
        if (appliquer) {
          await archiver(c, ctx, m.table, m.ligne, r, `${avant} → ${e.vers} (matière ${rm})`, origine);
          await retirer(c, ctx, m.table, m.ligne, r);
        }
      }
    }
    sortie.references = await retirerLaFiche(c, ctx, { table, id, report: null, raison: `suppression ${table} ${id} (${raisonReport})`, appliquer, origine, sauf });
    // Lot N4b : l'espèce de la fiche reportée et les fiches qui lui étaient rattachées.
    if (appliquer && voisinesDuReport.length) await tenirNatureAJour(c, voisinesDuReport, { raison: raisonReport, origine });
  };
  try {
    if (appliquer) {
      await enTransaction(conn, travail);
      sortie.etat = "faite";
    } else {
      await travail(conn);
    }
  } catch (err) {
    return refus(err.message);
  }
  return sortie;
}

/** Le journal d'un report vers les matières, en quelques lignes. */
export function decrireReport(r) {
  const tete = `${r.table} ${r.id} → raw_materials ${r.matiere.material_id}${r.matiere.id ? ` (id ${r.matiere.id})` : ""}`;
  if (r.etat === "refusee") return [`${tete} — REFUSÉ : ${r.motif}`];
  if (r.etat === "deja-faite") return [`${tete} — déjà fait, rien à faire`];
  const v = r.matiere.valeurs ?? {};
  const sortie = [`${tete}${r.etat === "faite" ? " — fait" : ""} : « ${v.name} » (${v.category}${v.plant_id ? `, plante ${v.plant_id}` : ", sans plante"})`];
  for (const b of r.reports) {
    if (!b.lignes) continue;
    sortie.push(`    reporté : ${b.table}.${b.reference} → ${b.vers} : ${b.lignes} lignes — ${b.reportees} reportées${b.conflits ? `, ${b.conflits} déjà sur la matière (gardée, complétée)` : ""}`);
  }
  for (const b of r.references) {
    const parts = [];
    if (b.retirees) parts.push(`${b.retirees} retirées (archivées)`);
    if (b.videes) parts.push(`${b.videes} vidées (archivées)`);
    sortie.push(`    sans équivalent : ${b.table}.${b.reference} : ${b.lignes} lignes — ${parts.join(", ")}`);
  }
  return sortie;
}

/** Le journal d'une fusion ou d'une suppression, en quelques lignes. */
const nombre = (n, mot) => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Ce qu'une fusion retire de LOTUS, une ligne par lecture ou par composé. */
export function decrireLotus(lotus) {
  if (!lotus?.retires?.length) return [];
  if (lotus.genre === "plantes") {
    const gardee = lotus.qidsDeLaGardee.length ? `la fiche gardée est lue sous ${lotus.qidsDeLaGardee.join(", ")}` : "la fiche gardée n'est lue sous aucun QID";
    return lotus.retires.map(x => {
      const quoi = [x.lectures ? nombre(x.lectures, "lecture") : null, x.enonces ? nombre(x.enonces, "énoncé") : null].filter(Boolean).join(" et ");
      const pluriel = x.lectures + x.enonces > 1;
      const accord = x.enonces ? (pluriel ? ["lus", "retirés"] : ["lu", "retiré"]) : pluriel ? ["lues", "retirées"] : ["lue", "retirée"];
      const sous = x.qid ? `${accord[0]} sous ${x.qid}` : "sans lecture (QID inconnu)";
      return `LOTUS : ${quoi} ${sous} ${accord[1]} après archive (lot ${x.lot} ; ${gardee})`;
    });
  }
  return lotus.retires.map(
    x =>
      `LOTUS : ${nombre(x.enonces, "énoncé")} rapproché${x.enonces > 1 ? "s" : ""} par ${x.compose ?? "?"} / ${x.inchikey ?? "sans InChIKey"} retiré${x.enonces > 1 ? "s" : ""} après archive (la molécule gardée porte ${lotus.qidDeLaGardee ?? "aucun QID"} et ${lotus.inchikeyDeLaGardee ?? "aucune InChIKey"})`
  );
}

export function decrireOperation(r) {
  const tete =
    r.garde !== undefined
      ? `${r.table} : ${r.absorbe} → ${r.garde}`
      : `${r.table} : suppression de ${r.id}${r.report !== null ? `, report sur ${r.report}` : ""}`;
  if (r.etat === "refusee") return [`${tete} — REFUSÉE : ${r.motif}`];
  if (r.etat === "deja-faite") return [`${tete} — déjà faite, rien à faire`];
  const sortie = [`${tete}${r.etat === "faite" ? " — faite" : ""}`];
  for (const b of r.references) {
    const parts = [];
    if (b.redirigees) parts.push(`${b.redirigees} ${r.garde !== undefined ? "redirigées" : "reportées"}`);
    if (b.conflits) parts.push(`${b.conflits} en conflit (ligne existante gardée, complétée)`);
    if (b.retirees - (b.conflits ?? 0) > 0) parts.push(`${b.retirees - (b.conflits ?? 0)} retirées`);
    if (b.videes) parts.push(`${b.videes} vidées`);
    sortie.push(`    ${b.table}.${b.reference} : ${b.lignes} lignes — ${parts.join(", ")}`);
  }
  if (r.champs?.length) sortie.push(`    champs complétés : ${r.champs.join(", ")}`);
  if (r.qidNonRepris) sortie.push(`    wikidata_qid ${r.qidNonRepris} non repris : la fiche gardée est une matière rattachée`);
  for (const l of decrireLotus(r.lotus)) sortie.push(`    ${l}`);
  for (const d of r.identifiantsDifferents ?? []) sortie.push(`    ${d.colonne} différent : gardé ${d.garde}, absorbé ${d.absorbe} (noté)`);
  if (r.casFermes) sortie.push(`    cas de qualité fermés : ${r.casFermes}`);
  if (r.liensSources) {
    sortie.push(
      `    ${r.liensSources.table}.${r.liensSources.colonne} : ${r.liensSources.lignes} lignes laissées telles quelles — ${r.absorbe} existe dans bibliography_sources`
    );
  }
  return sortie;
}

/**
 * Une seule référence de la carte (`table.colonne` vers `cible`) : redirige
 * les lignes qui désignent `de` vers `vers`, ou les retire (mode "retirer"),
 * avec le même règlement des conflits qu'une fusion. Sert aux lignes de
 * recettes orphelines (étape 6). Une transaction quand `appliquer`.
 */
export async function traiterReference(conn, { table, colonne, cible, de, vers = null, mode, appliquer = false, raison }) {
  const ctx = await contexte(conn);
  const m = morceauxVers(ctx, cible).find(x => x.table === table && x.colonne === colonne && x.type === undefined && !x.texte);
  if (!m) throw new Error(`${table}.${colonne} → ${cible} : référence absente de la carte ou de la base`);
  const travail = c => traiterMorceau(c, ctx, m, { cible, de: Number(de), vers: vers === null ? null : Number(vers), mode, appliquer, raison });
  return appliquer ? enTransaction(conn, travail) : travail(conn);
}

/**
 * Lot N3b : déplace vers la fiche `vers` les lignes qui désignent la fiche `de` dans quelques
 * références de la carte, restreintes chacune par un filtre, avec le règlement des conflits d'une
 * fusion (une ligne qui existe déjà pour `vers` reste, complétée ; la déplacée est archivée puis
 * retirée). Sert à déplacer une partie des couples d'une plante vers une autre (n3-corrections).
 * references : [{ table, colonne, type?, filtre?: { sql, params } }] ; `type` : la valeur de type
 * d'un lien à type d'entité (litterature_liens, « couple »). N'ouvre pas de transaction : quand
 * `appliquer`, l'appelant l'ouvre (enTransaction). Rend un bilan par référence.
 */
export async function deplacerLignes(conn, { cible, de, vers, references, appliquer = false, raison, origine = ORIGINE_N2 }) {
  const ctx = await contexte(conn);
  const tous = morceauxVers(ctx, cible);
  const bilans = [];
  const voisines = cible === "plants" ? [...(await plantesVoisines(conn, de)), ...(await plantesVoisines(conn, vers))] : [];
  for (const r of references) {
    const m = tous.find(x => !x.texte && x.table === r.table && x.colonne === r.colonne && (r.type === undefined ? x.type === undefined : x.type === r.type));
    if (!m) throw new Error(`${r.table}.${r.colonne}${r.type !== undefined ? ` (${r.type})` : ""} → ${cible} : référence absente de la carte ou de la base`);
    bilans.push(await traiterMorceau(conn, ctx, m, { cible, de: Number(de), vers: Number(vers), mode: "rediriger", appliquer, raison, origine, filtre: r.filtre ?? null }));
  }
  // Lot N4b : un rattachement déplacé change la nature des fiches.
  if (appliquer && voisines.length) await tenirNatureAJour(conn, voisines, { raison, origine });
  return bilans;
}

/**
 * Lot N3e : retire (archive d'abord) les lignes qui désignent la fiche `de` dans quelques
 * références de la carte, restreintes chacune par un filtre. Sert à retirer une partie des couples
 * d'une plante (les couples douteux du Xylopia), avec leurs sources et leurs liens de la
 * littérature. Mêmes `references` que deplacerLignes ; n'ouvre pas de transaction.
 */
export async function retirerLignes(conn, { cible, de, references, appliquer = false, raison, origine = ORIGINE_N2 }) {
  const ctx = await contexte(conn);
  const tous = morceauxVers(ctx, cible);
  const bilans = [];
  const voisines = cible === "plants" ? await plantesVoisines(conn, de) : [];
  for (const r of references) {
    const m = tous.find(x => !x.texte && x.table === r.table && x.colonne === r.colonne && (r.type === undefined ? x.type === undefined : x.type === r.type));
    if (!m) throw new Error(`${r.table}.${r.colonne}${r.type !== undefined ? ` (${r.type})` : ""} → ${cible} : référence absente de la carte ou de la base`);
    bilans.push(await traiterMorceau(conn, ctx, m, { cible, de: Number(de), vers: null, mode: "retirer", appliquer, raison, origine, filtre: r.filtre ?? null }));
  }
  if (appliquer && voisines.length) await tenirNatureAJour(conn, voisines, { raison, origine });
  return bilans;
}
