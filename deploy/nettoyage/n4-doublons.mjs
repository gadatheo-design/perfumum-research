#!/usr/bin/env node
/**
 * Lot N4a, 1.2 : une relation, une table. Les tables en double sont archivées puis vidées
 * (décisions 1, 3 et 6 de Ted, 20.12). Les tables restent dans le schéma (lot des tables).
 *
 *   node deploy/nettoyage/n4-doublons.mjs [--liste|--appliquer] [--json] [--entre=MIN-MAX] [--partie=a,b,…]
 *
 * a) olfactive_emissions : copie du 18.03 de plant_molecules, tabac_molecule_links, gcms_peaks et
 *    landrace_terpene_profiles. Archivée, vidée ; rien n'est repris.
 * b) molecule_plant_sources, absorbée par plant_molecules (décision 3) :
 *    - un couple absent de plant_molecules y entre : source « molecule_plant_sources »,
 *      provenance 'B', sans pourcentage (les pourcentages restent dans l'archive), created_at de la
 *      ligne la plus ancienne ; notes : la partie si elle n'est pas « Plante entière » (valeur par
 *      défaut), et la note de la ligne si ce n'est pas la mention d'enrichissement, sous l'une de
 *      ses deux formes : « Enrichissement scientifique 2026-01-30 » (lignes du 30.01) ou
 *      « | Enrichissement 2026-01-30 » (lignes du 09.01, dont Palmarosa – Linalol) ; une note vide
 *      reste NULL ; un couple dont la plante ou la molécule n'existe plus n'entre pas (listé) ;
 *    - un couple déjà dans plant_molecules : seules les lignes qui ne sont pas de l'enrichissement
 *      et dont la partie n'est pas « Plante entière » (la résine du breu branco, le 20.12) ajoutent
 *      leur partie et leur note aux notes du couple, si elles n'y sont pas déjà (archive avant) ;
 *    - rien d'autre n'est repris ; toutes les lignes sont archivées puis retirées.
 * c) raw_material_plants : raw_materials.plant_id reste le lien de la matière à sa plante. Chaque
 *    ligne est classée (doublon de raw_materials.plant_id ; contradiction, où raw_materials.plant_id
 *    est gardé et la plante écartée signalée ; lien posé par le report vers les matières du lot N3e,
 *    matière « N3-MOL-… », dont raw_materials.plant_id reste vide), puis archivée et retirée.
 * d) reference_citations : citations impossibles (posées ensemble le 07.01). Archivées, retirées,
 *    jamais reprises dans bibliography_cross_citations.
 * e) terpene_synergies : une paire absente de molecule_synergies (dans un sens ou dans l'autre) y
 *    entre, type vide, description = synergy_notes, provenance 'B' ; la note de compatibilité
 *    (0–100, sans source) ne reste que dans l'archive. Toutes les lignes archivées puis retirées.
 *    Demande la migration du lot N4 (type facultatif).
 * f) nettoyage_cles : une clé dont la fiche n'existe plus (E151, fiche 3030134 absorbée le 20.12
 *    dans 3030003, E20) est archivée puis retirée, si le fichier des cibles LOTUS
 *    (n2/n2-lotus-cibles.tsv, colonne « fiche cible ») ne nomme ni la clé ni sa fiche ; sinon : signalée.
 * g) lieux_periodes (décision 6) : aucune fusion ; chaque lieu de n4/n4-lieux-parents.tsv reçoit
 *    parent_id, si son nom et celui du parent sont ceux de l'annexe et qu'il n'a pas déjà un autre
 *    parent (sinon : signalé). Archive avant. Demande la migration du lot N4.
 *
 * Chaque ligne écrite ou retirée est d'abord copiée dans archive_valeurs (origine
 * « nettoyage-N4 »). Une transaction pour tout le script : tout ou rien. Relancé après
 * --appliquer : rien à faire.
 *
 * --entre=MIN-MAX borne les lignes lues (essai sur une partie, tests) : l'id de la ligne pour a à
 * e, ligne_id pour f, l'id du lieu pour g. --partie=… ne joue que ces parties.
 */
import { archiverEtRetirer, enTransaction, lancer, ouvrir, q } from "./commun.mjs";
import { lireTsv } from "./n2-commun.mjs";
import {
  ORIGINE_N4,
  aLaTable,
  archiverLigne,
  colonnes,
  compterPar,
  ecrireLigne,
  ecrireParCle,
  joindre,
  lireAnnexeN4,
  lireOptionsN4,
  migrationN4,
} from "./n4-commun.mjs";

export const PARTIES = ["a", "b", "c", "d", "e", "f", "g"];
export const ANNEXE_LIEUX = "n4-lieux-parents.tsv";
export const SOURCE_MPS = "molecule_plant_sources";
export const PARTIE_PAR_DEFAUT = "plante entière";
/**
 * La mention d'enrichissement, sous ses deux formes : « Enrichissement scientifique 2026-01-30 »
 * (44 lignes du 30.01) et « | Enrichissement 2026-01-30 » (32 lignes du 09.01). Lue sur le texte
 * mis en minuscules, « | » changés en espaces et espaces réduits : « enrichissement », puis
 * « scientifique » facultatif, puis 2026-01-30 ; « enrichissement » ne suit pas une lettre.
 */
export const MENTION_ENRICHISSEMENT = /(?:^|[^\p{L}])enrichissement (?:scientifique )?2026-01-30/u;
const RAISON = "N4a doublons";

const texte = v => (v === null || v === undefined ? "" : String(v).trim());
const norme = v => texte(v).toLowerCase().replace(/\s+/g, " ");

/** La partie d'une ligne de molecule_plant_sources dit-elle quelque chose (pas « Plante entière ») ? */
export const partieUtile = partie => norme(partie) !== "" && norme(partie) !== PARTIE_PAR_DEFAUT;
/** La note d'une ligne porte-t-elle la mention d'enrichissement du 30.01 (l'une de ses deux formes) ? */
export const estEnrichissement = notes => MENTION_ENRICHISSEMENT.test(norme(texte(notes).replace(/\|/g, " ")));
/** La note d'une ligne, sans les « | » qui la bordent ; NULL si elle est vide ou si c'est la mention d'enrichissement. */
export const noteUtile = notes => {
  const t = texte(notes).replace(/^[\s|]+|[\s|]+$/g, "");
  return t && !estEnrichissement(t) ? t : null;
};
/** Une note qui porte la mention et autre chose : elle n'est pas reprise (archive seulement), le --liste la compte. */
export const enrichissementAvecAutreTexte = notes =>
  estEnrichissement(notes) && norme(texte(notes).replace(/\|/g, " ")).replace(MENTION_ENRICHISSEMENT, " ").replace(/[\s|]+/g, "") !== "";
/** Ce qu'une ligne de molecule_plant_sources apporte aux notes d'un couple. */
export const morceauxDeNotes = r => [partieUtile(r.plant_part) ? `partie : ${texte(r.plant_part)}` : null, noteUtile(r.notes)].filter(Boolean);

const bornes = (entre, colonne = "id", alias = "") => (entre ? { sql: ` WHERE ${alias}${q(colonne)} BETWEEN ? AND ?`, params: entre } : { sql: "", params: [] });

// --------------------------------------------------------------------------
// a) olfactive_emissions

async function partieA(c, { appliquer, entre }) {
  const sortie = { table: "olfactive_emissions", presente: await aLaTable(c, "olfactive_emissions"), lignes: 0, parSource: {}, retirees: 0 };
  if (!sortie.presente) return sortie;
  const b = bornes(entre);
  const [l] = await c.query(`SELECT source_table, COUNT(*) AS n FROM olfactive_emissions${b.sql} GROUP BY source_table`, b.params);
  for (const x of l) {
    sortie.parSource[x.source_table ?? "(vide)"] = Number(x.n);
    sortie.lignes += Number(x.n);
  }
  if (appliquer && sortie.lignes) {
    const r = await archiverEtRetirer(c, {
      table: "olfactive_emissions",
      colonnes: await colonnes(c, "olfactive_emissions"),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: `${RAISON} (1.2 a) : copie de plant_molecules et d'autres tables, vidée`,
      origine: ORIGINE_N4,
    });
    sortie.retirees = r.retirees;
  }
  return sortie;
}

// --------------------------------------------------------------------------
// b) molecule_plant_sources → plant_molecules

async function partieB(c, { appliquer, entre, provenance }) {
  const sortie = {
    table: SOURCE_MPS,
    presente: await aLaTable(c, SOURCE_MPS),
    lignes: 0,
    parPartie: {},
    enrichissement: 0,
    enrichissementAvecAutreTexte: [],
    couples: 0,
    repris: [],
    sansFiche: [],
    completes: [],
    dejaDansLesNotes: 0,
    rienAReprendre: 0,
    retirees: 0,
  };
  if (!sortie.presente) return sortie;
  const b = bornes(entre);
  const verrou = appliquer ? " FOR UPDATE" : "";
  const [lignes] = await c.query(
    `SELECT id, molecule_id, plant_id, plant_part, percentage_in_plant, percentage_in_oil, notes, created_at FROM ${SOURCE_MPS}${b.sql} ORDER BY id${verrou}`,
    b.params
  );
  sortie.lignes = lignes.length;
  sortie.parPartie = compterPar(lignes, r => (texte(r.plant_part) || "(vide)"));
  sortie.enrichissement = lignes.filter(r => estEnrichissement(r.notes)).length;
  sortie.enrichissementAvecAutreTexte = lignes.filter(r => enrichissementAvecAutreTexte(r.notes)).map(r => Number(r.id));

  const parCouple = new Map();
  for (const r of lignes) {
    const k = `${Number(r.plant_id)}|${Number(r.molecule_id)}`;
    parCouple.set(k, [...(parCouple.get(k) ?? []), r]);
  }
  sortie.couples = parCouple.size;

  for (const [k, rs] of parCouple) {
    const [plant, molecule] = k.split("|").map(Number);
    const [[pm]] = await c.query(`SELECT plant_id, molecule_id, notes FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?${verrou}`, [plant, molecule]);
    if (!pm) {
      const [[p]] = await c.query("SELECT id, name FROM plants WHERE id = ?", [plant]);
      const [[m]] = await c.query("SELECT id, name FROM molecules WHERE id = ?", [molecule]);
      if (!p || !m) {
        sortie.sansFiche.push({ plant, molecule, manque: !p ? "plante" : "molécule" });
        continue;
      }
      const notes = joindre(...rs.map(morceauxDeNotes));
      const cree = rs.map(r => r.created_at).filter(Boolean).sort((x, y) => new Date(x) - new Date(y))[0] ?? null;
      sortie.repris.push({ plant, molecule, plante: p.name, nomMolecule: m.name, notes, lignes: rs.length });
      if (appliquer) {
        const v = { plant_id: plant, molecule_id: molecule, source: SOURCE_MPS, notes, ...(cree ? { created_at: cree } : {}), ...(provenance ? { provenance: "B" } : {}) };
        const cols = Object.keys(v);
        await c.query(`INSERT INTO plant_molecules (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map(x => v[x]));
      }
      continue;
    }
    // Couple déjà là : seules les lignes qui ne sont pas de l'enrichissement et dont la partie dit quelque chose.
    const porteuses = rs.filter(r => !estEnrichissement(r.notes) && partieUtile(r.plant_part));
    if (!porteuses.length) {
      sortie.rienAReprendre += 1;
      continue;
    }
    const avant = texte(pm.notes);
    const nouveaux = porteuses.flatMap(morceauxDeNotes).filter(x => !norme(avant).includes(norme(x)));
    if (!nouveaux.length) {
      sortie.dejaDansLesNotes += 1;
      continue;
    }
    const apres = joindre(avant, ...nouveaux);
    sortie.completes.push({ plant, molecule, avant: pm.notes, apres });
    if (appliquer) {
      await ecrireParCle(c, "plant_molecules", { plant_id: plant, molecule_id: molecule }, { notes: pm.notes }, { notes: apres }, `${RAISON} (1.2 b) : notes complétées depuis molecule_plant_sources`);
    }
  }

  if (appliquer && sortie.lignes) {
    const r = await archiverEtRetirer(c, {
      table: SOURCE_MPS,
      colonnes: await colonnes(c, SOURCE_MPS),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: `${RAISON} (1.2 b) : absorbée par plant_molecules`,
      origine: ORIGINE_N4,
    });
    sortie.retirees = r.retirees;
  }
  return sortie;
}

// --------------------------------------------------------------------------
// c) raw_material_plants

export function classerLienMatiere(l) {
  if (l.rm_id === null || l.rm_id === undefined) return "matière absente";
  if (l.rm_plant_id !== null && l.rm_plant_id !== undefined) {
    return Number(l.rm_plant_id) === Number(l.plant_id) ? "doublon de raw_materials.plant_id" : "contradiction : raw_materials.plant_id gardé";
  }
  return String(l.material_id ?? "").startsWith("N3-MOL-")
    ? "posé par le report vers les matières (lot N3e) : couple d'une ancienne molécule, pas l'origine"
    : "matière sans plant_id : lien retiré, à trancher";
}

async function partieC(c, { appliquer, entre }) {
  const sortie = { table: "raw_material_plants", presente: await aLaTable(c, "raw_material_plants"), lignes: 0, parCas: {}, detail: [], retirees: 0 };
  if (!sortie.presente) return sortie;
  const b = bornes(entre, "id", "l.");
  const [lignes] = await c.query(
    `SELECT l.id, l.raw_material_id, l.plant_id, p.name AS plante, rm.id AS rm_id, rm.name AS matiere, rm.material_id, rm.plant_id AS rm_plant_id, p2.name AS plante_gardee
       FROM raw_material_plants l
       LEFT JOIN raw_materials rm ON rm.id = l.raw_material_id
       LEFT JOIN plants p ON p.id = l.plant_id
       LEFT JOIN plants p2 ON p2.id = rm.plant_id${b.sql}
      ORDER BY l.id`,
    b.params
  );
  sortie.lignes = lignes.length;
  for (const l of lignes) {
    const cas = classerLienMatiere(l);
    sortie.detail.push({
      id: Number(l.id),
      matiere: `${l.raw_material_id} ${l.matiere ?? "(absente)"}`,
      plante: `${l.plant_id} ${l.plante ?? "(absente)"}`,
      gardee: l.rm_plant_id === null ? null : `${l.rm_plant_id} ${l.plante_gardee ?? "(absente)"}`,
      cas,
    });
  }
  sortie.parCas = compterPar(sortie.detail, d => d.cas);
  if (appliquer && sortie.lignes) {
    const r = await archiverEtRetirer(c, {
      table: "raw_material_plants",
      colonnes: await colonnes(c, "raw_material_plants"),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: l => `${RAISON} (1.2 c) : ${sortie.detail.find(d => d.id === Number(l.id))?.cas ?? "raw_materials.plant_id reste le lien"}`,
      origine: ORIGINE_N4,
    });
    sortie.retirees = r.retirees;
  }
  return sortie;
}

// --------------------------------------------------------------------------
// d) reference_citations

async function partieD(c, { appliquer, entre }) {
  const sortie = { table: "reference_citations", presente: await aLaTable(c, "reference_citations"), lignes: 0, detail: [], retirees: 0 };
  if (!sortie.presente) return sortie;
  const b = bornes(entre, "id", "rc.");
  const [lignes] = await c.query(
    `SELECT rc.id, rc.citing_id, rc.cited_id, rc.created_at, a.title AS cite_par, a.year AS annee_citant, z.title AS citee, z.year AS annee_citee
       FROM reference_citations rc
       LEFT JOIN bibliography_entries a ON a.id = rc.citing_id
       LEFT JOIN bibliography_entries z ON z.id = rc.cited_id${b.sql}
      ORDER BY rc.id`,
    b.params
  );
  sortie.lignes = lignes.length;
  sortie.detail = lignes.map(l => ({
    id: Number(l.id),
    citant: `${l.citing_id} ${l.cite_par ?? "(absente)"}${l.annee_citant ? ` (${l.annee_citant})` : ""}`,
    cite: `${l.cited_id} ${l.citee ?? "(absente)"}${l.annee_citee ? ` (${l.annee_citee})` : ""}`,
    impossible: l.annee_citant && l.annee_citee ? Number(l.annee_citant) < Number(l.annee_citee) : null,
  }));
  if (appliquer && sortie.lignes) {
    const r = await archiverEtRetirer(c, {
      table: "reference_citations",
      colonnes: await colonnes(c, "reference_citations"),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: `${RAISON} (1.2 d) : citation impossible, non reprise dans bibliography_cross_citations`,
      origine: ORIGINE_N4,
    });
    sortie.retirees = r.retirees;
  }
  return sortie;
}

// --------------------------------------------------------------------------
// e) terpene_synergies → molecule_synergies

async function typeFacultatif(c) {
  const [[l]] = await c.query(
    "SELECT IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'molecule_synergies' AND COLUMN_NAME = 'type'"
  );
  return l?.n === "YES";
}

async function partieE(c, { appliquer, entre, provenance }) {
  const sortie = { table: "terpene_synergies", presente: await aLaTable(c, "terpene_synergies"), lignes: 0, dejaLa: [], reprises: [], retirees: 0, migration: true };
  if (!sortie.presente) return sortie;
  const b = bornes(entre, "id", "t.");
  const verrou = appliquer ? " FOR UPDATE" : "";
  const [lignes] = await c.query(
    `SELECT t.id, t.terpene1_id, t.terpene2_id, t.compatibility_score, t.synergy_notes, t.created_at, m1.name AS nom1, m2.name AS nom2
       FROM terpene_synergies t
       LEFT JOIN molecules m1 ON m1.id = t.terpene1_id
       LEFT JOIN molecules m2 ON m2.id = t.terpene2_id${b.sql}
      ORDER BY t.id${verrou}`,
    b.params
  );
  sortie.lignes = lignes.length;
  for (const l of lignes) {
    const [[ms]] = await c.query(
      "SELECT id FROM molecule_synergies WHERE (molecule1_id = ? AND molecule2_id = ?) OR (molecule1_id = ? AND molecule2_id = ?) LIMIT 1",
      [l.terpene1_id, l.terpene2_id, l.terpene2_id, l.terpene1_id]
    );
    const paire = `${l.nom1 ?? l.terpene1_id} – ${l.nom2 ?? l.terpene2_id}`;
    if (ms) sortie.dejaLa.push({ id: Number(l.id), paire, synergie: Number(ms.id) });
    else sortie.reprises.push({ id: Number(l.id), paire, description: texte(l.synergy_notes), note: l.compatibility_score });
  }
  if (sortie.reprises.length) sortie.migration = await typeFacultatif(c);
  if (appliquer && sortie.lignes) {
    if (sortie.reprises.length && !sortie.migration) {
      throw new Error("molecule_synergies.type est encore obligatoire : jouer d'abord la migration du lot N4 ; rien n'a été écrit.");
    }
    for (const r of sortie.reprises) {
      const l = lignes.find(x => Number(x.id) === r.id);
      const v = {
        molecule1_id: l.terpene1_id,
        molecule2_id: l.terpene2_id,
        type: null,
        description: texte(l.synergy_notes),
        ...(l.created_at ? { createdAt: l.created_at } : {}),
        ...(provenance ? { provenance: "B" } : {}),
      };
      const cols = Object.keys(v);
      await c.query(`INSERT INTO molecule_synergies (${cols.map(q).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map(x => v[x]));
    }
    const r = await archiverEtRetirer(c, {
      table: "terpene_synergies",
      colonnes: await colonnes(c, "terpene_synergies"),
      ligne: ["id"],
      where: entre ? "t.id BETWEEN ? AND ?" : "1 = 1",
      params: entre ?? [],
      raison: `${RAISON} (1.2 e) : une relation, une table (molecule_synergies) ; la note de compatibilité reste ici`,
      origine: ORIGINE_N4,
    });
    sortie.retirees = r.retirees;
  }
  return sortie;
}

// --------------------------------------------------------------------------
// f) nettoyage_cles orphelines

/** Ce que le fichier des cibles LOTUS nomme (colonne « fiche cible ») : une clé E ou un identifiant de plants. */
export function fichesDesCiblesLotus(lignes = lireTsv("n2-lotus-cibles.tsv", new URL("./n2/", import.meta.url))) {
  return new Set(lignes.map(l => texte(l["fiche cible"])).filter(Boolean));
}

const TABLES_DES_CLES = ["plants", "molecules", "recettes", "raw_materials", "bibliography_entries"];

async function partieF(c, { appliquer, entre, ciblesLotus }) {
  const sortie = { table: "nettoyage_cles", presente: await aLaTable(c, "nettoyage_cles"), orphelines: [], retirees: 0 };
  if (!sortie.presente) return sortie;
  const b = entre ? { sql: " AND k.ligne_id BETWEEN ? AND ?", params: entre } : { sql: "", params: [] };
  const fusions = await aLaTable(c, "fusions");
  for (const t of TABLES_DES_CLES) {
    if (!(await aLaTable(c, t))) continue;
    const [lignes] = await c.query(
      `SELECT k.cle, k.table_nom, k.ligne_id, ${fusions ? "f.garde_id" : "NULL AS garde_id"}
         FROM nettoyage_cles k
         LEFT JOIN ${q(t)} x ON x.id = k.ligne_id
         ${fusions ? "LEFT JOIN fusions f ON f.table_nom = k.table_nom AND f.absorbe_id = k.ligne_id" : ""}
        WHERE k.table_nom = ? AND x.id IS NULL${b.sql}
        ORDER BY k.cle`,
      [t, ...b.params]
    );
    for (const l of lignes) {
      const [[cleGarde]] = l.garde_id === null ? [[]] : await c.query("SELECT cle FROM nettoyage_cles WHERE table_nom = ? AND ligne_id = ?", [t, l.garde_id]);
      const nommee = ciblesLotus.has(texte(l.cle)) || (t === "plants" && ciblesLotus.has(String(l.ligne_id)));
      sortie.orphelines.push({
        cle: l.cle,
        table: t,
        fiche: Number(l.ligne_id),
        absorbeeDans: l.garde_id === null ? null : Number(l.garde_id),
        cleDeLaGardee: cleGarde?.cle ?? null,
        etat: nommee ? "signalée : le fichier des cibles LOTUS la nomme encore" : appliquer ? "retirée" : "à retirer",
      });
    }
  }
  if (appliquer) {
    for (const o of sortie.orphelines.filter(x => x.etat === "retirée")) {
      await archiverLigne(c, "nettoyage_cles", o.cle, `${RAISON} (1.2 f) : clé d'une fiche absente${o.absorbeeDans ? ` (absorbée dans ${o.absorbeeDans})` : ""}`, "cle");
      const [r] = await c.query("DELETE FROM nettoyage_cles WHERE cle = ?", [o.cle]);
      if (r.affectedRows !== 1) throw new Error(`nettoyage_cles ${o.cle} : retrait impossible ; arrêt.`);
      sortie.retirees += 1;
    }
  }
  return sortie;
}

// --------------------------------------------------------------------------
// g) lieux_periodes : le lieu qui contient celui-ci

export function lireLieux(lignes = lireAnnexeN4(ANNEXE_LIEUX)) {
  return lignes.map(l => ({ lieu: Number(l.lieu), nom: texte(l["nom du lieu"]), parent: Number(l.parent), nomParent: texte(l["nom du parent"]), raison: texte(l.raison) }));
}

async function partieG(c, { appliquer, entre, lieux }) {
  const sortie = { table: "lieux_periodes", presente: await aLaTable(c, "lieux_periodes"), migration: await migrationN4(c, "lieux_periodes", "parent_id"), detail: [], ecrits: 0 };
  if (!sortie.presente) return sortie;
  const verrou = appliquer ? " FOR UPDATE" : "";
  for (const d of lieux) {
    if (entre && (d.lieu < entre[0] || d.lieu > entre[1])) continue;
    const ligne = { ...d, etat: null, motif: null };
    sortie.detail.push(ligne);
    if (!sortie.migration) {
      ligne.etat = "signalé";
      ligne.motif = "lieux_periodes.parent_id absente : jouer la migration du lot N4";
      continue;
    }
    const [[l]] = await c.query(`SELECT id, nom, parent_id FROM lieux_periodes WHERE id = ?${verrou}`, [d.lieu]);
    const [[p]] = await c.query("SELECT id, nom, parent_id FROM lieux_periodes WHERE id = ?", [d.parent]);
    if (!l || !p) {
      ligne.etat = "signalé";
      ligne.motif = `${!l ? `lieu ${d.lieu}` : `parent ${d.parent}`} absent`;
    } else if (texte(l.nom) !== d.nom || texte(p.nom) !== d.nomParent) {
      ligne.etat = "signalé";
      ligne.motif = `noms dans la base : « ${l.nom} » et « ${p.nom} »`;
    } else if (Number(p.parent_id) === d.lieu) {
      ligne.etat = "signalé";
      ligne.motif = "le parent est lui-même rattaché à ce lieu (boucle)";
    } else if (l.parent_id !== null && Number(l.parent_id) === d.parent) {
      ligne.etat = "déjà rattaché";
    } else if (l.parent_id !== null) {
      ligne.etat = "signalé";
      ligne.motif = `déjà rattaché à ${l.parent_id}`;
    } else {
      ligne.etat = appliquer ? "écrit" : "à écrire";
      if (appliquer) {
        await ecrireLigne(c, "lieux_periodes", d.lieu, { parent_id: null }, { parent_id: d.parent }, `${RAISON} (1.2 g) : situé dans ${d.parent} (${d.nomParent})`);
        sortie.ecrits += 1;
      }
    }
  }
  return sortie;
}

// --------------------------------------------------------------------------

export async function executer({ appliquer = false, entre = null, parties = PARTIES, conn: donnee = null, lieux = null, ciblesLotus = null } = {}) {
  const conn = donnee ?? (await ouvrir());
  try {
    const provenance = await migrationN4(conn, "plant_molecules");
    const provenanceSynergies = await migrationN4(conn, "molecule_synergies");
    const options = {
      appliquer,
      entre,
      lieux: lieux ?? lireLieux(),
      ciblesLotus: ciblesLotus ?? fichesDesCiblesLotus(),
    };
    const travail = async c => {
      const r = { parties, ecrit: appliquer, provenance };
      if (parties.includes("a")) r.a = await partieA(c, options);
      if (parties.includes("b")) r.b = await partieB(c, { ...options, provenance });
      if (parties.includes("c")) r.c = await partieC(c, options);
      if (parties.includes("d")) r.d = await partieD(c, options);
      if (parties.includes("e")) r.e = await partieE(c, { ...options, provenance: provenanceSynergies });
      if (parties.includes("f")) r.f = await partieF(c, options);
      if (parties.includes("g")) r.g = await partieG(c, options);
      return r;
    };
    return appliquer ? await enTransaction(conn, travail) : await travail(conn);
  } finally {
    if (!donnee) await conn.end();
  }
}

const liste = (o, f) => Object.entries(o ?? {}).map(([k, n]) => f(k, n)).join(" ; ") || "—";

export function decrire(r) {
  const fait = r.ecrit;
  const L = ["=== Une relation, une table : les tables en double (lot N4a, 1.2) ===", ""];
  const absente = x => (x && !x.presente ? `  ${x.table} : absente de cette base, rien à faire.` : null);
  if (r.a) {
    L.push(`a) olfactive_emissions : ${r.a.lignes} lignes (${liste(r.a.parSource, (k, n) => `${k} ${n}`)}).`);
    L.push(absente(r.a) ?? `  ${fait ? `archivées puis retirées : ${r.a.retirees}` : "à archiver puis retirer ; rien n'est repris"}.`, "");
  }
  if (r.b) {
    const b = r.b;
    L.push(`b) molecule_plant_sources : ${b.lignes} lignes, ${b.couples} couples ; parties : ${liste(b.parPartie, (k, n) => `« ${k} » ${n}`)} ; lignes qui portent la mention d'enrichissement du 30.01 (ses deux formes) : ${b.enrichissement}${b.enrichissementAvecAutreTexte?.length ? `, dont ${b.enrichissementAvecAutreTexte.length} avec un autre texte, non repris, gardé dans l'archive (lignes ${b.enrichissementAvecAutreTexte.join(", ")})` : ""}.`);
    if (absente(b)) L.push(absente(b));
    else {
      L.push(`  couples absents de plant_molecules, ${fait ? "repris" : "à reprendre"} (source « ${SOURCE_MPS} », provenance B, sans pourcentage) : ${b.repris.length}, dont ${b.repris.filter(x => x.notes !== null).length} avec une note`);
      for (const x of b.repris) L.push(`    ${x.plant} ${x.plante} – ${x.molecule} ${x.nomMolecule}${x.notes ? ` ; notes « ${x.notes} »` : ""}`);
      if (b.sansFiche.length) {
        L.push(`  couples dont une fiche n'existe plus (non repris, dans l'archive) : ${b.sansFiche.length}`);
        for (const x of b.sansFiche) L.push(`    plante ${x.plant}, molécule ${x.molecule} : ${x.manque} absente`);
      }
      L.push(`  couples déjà dans plant_molecules dont les notes ${fait ? "ont été" : "seront"} complétées : ${b.completes.length}`);
      for (const x of b.completes) L.push(`    ${x.plant} – ${x.molecule} : « ${x.avant ?? ""} » → « ${x.apres} »`);
      L.push(`  couples déjà là, notes déjà complètes : ${b.dejaDansLesNotes} ; rien à reprendre (« Plante entière » ou enrichissement) : ${b.rienAReprendre}.`);
      L.push(`  lignes ${fait ? `archivées puis retirées : ${b.retirees}` : `à archiver puis retirer : ${b.lignes}`}.`);
    }
    L.push("");
  }
  if (r.c) {
    L.push(`c) raw_material_plants : ${r.c.lignes} lignes ; raw_materials.plant_id reste le lien. ${liste(r.c.parCas, (k, n) => `${k} : ${n}`)}.`);
    for (const d of (r.c.detail ?? []).filter(x => !x.cas.startsWith("doublon"))) {
      L.push(`    ${d.matiere} → ${d.plante}${d.gardee ? ` ; gardé : ${d.gardee}` : ""} — ${d.cas}`);
    }
    L.push(absente(r.c) ?? `  ${fait ? `archivées puis retirées : ${r.c.retirees}` : "à archiver puis retirer"}.`, "");
  }
  if (r.d) {
    L.push(`d) reference_citations : ${r.d.lignes} lignes, non reprises dans bibliography_cross_citations.`);
    for (const d of r.d.detail ?? []) L.push(`    ${d.citant} « cite » ${d.cite}${d.impossible ? " — impossible : l'article cité est plus récent" : ""}`);
    L.push(absente(r.d) ?? `  ${fait ? `archivées puis retirées : ${r.d.retirees}` : "à archiver puis retirer"}.`, "");
  }
  if (r.e) {
    const e = r.e;
    L.push(`e) terpene_synergies : ${e.lignes} lignes ; déjà dans molecule_synergies : ${e.dejaLa?.length ?? 0} ; ${fait ? "reprises" : "à reprendre"} (type vide, description = synergy_notes, provenance B) : ${e.reprises?.length ?? 0}.`);
    for (const x of e.dejaLa ?? []) L.push(`    ${x.paire} : déjà là (synergie ${x.synergie})`);
    for (const x of e.reprises ?? []) L.push(`    ${x.paire} : « ${x.description} » (note de compatibilité ${x.note}, gardée dans l'archive seulement)`);
    if (!e.migration) L.push("  molecule_synergies.type est encore obligatoire : jouer la migration du lot N4 avant --appliquer.");
    L.push(absente(e) ?? `  ${fait ? `archivées puis retirées : ${e.retirees}` : "à archiver puis retirer"}.`, "");
  }
  if (r.f) {
    L.push(`f) nettoyage_cles : clés dont la fiche n'existe plus : ${r.f.orphelines.length}.`);
    for (const o of r.f.orphelines) {
      L.push(`    ${o.cle} → ${o.table} ${o.fiche}${o.absorbeeDans ? `, absorbée dans ${o.absorbeeDans}${o.cleDeLaGardee ? ` (${o.cleDeLaGardee})` : ""}` : ""} : ${o.etat}`);
    }
    L.push("");
  }
  if (r.g) {
    L.push(`g) lieux_periodes, le lieu qui contient celui-ci (annexe ${ANNEXE_LIEUX}) :`);
    for (const d of r.g.detail) L.push(`    ${d.lieu} « ${d.nom} » → ${d.parent} « ${d.nomParent} » : ${d.etat}${d.motif ? ` (${d.motif})` : ""}`);
    L.push("");
  }
  L.push(
    r.provenance ? "" : "Migration du lot N4 non jouée : les couples repris n'ont pas de colonne provenance.",
    fait ? `Écrit, en une transaction : chaque ligne écrite ou retirée d'abord archivée (archive_valeurs, origine « ${ORIGINE_N4} »).` : "Rien n'a été écrit (--appliquer pour écrire)."
  );
  return L.filter((l, i, t) => l !== null && !(l === "" && t[i - 1] === "")).join("\n");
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
    console.error(`Parties inconnues : ${inconnues.join(", ")} (a à g)`);
    return 2;
  }
  const r = await executer({ appliquer: o.appliquer, entre: o.entre, parties });
  console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
  return 0;
});
