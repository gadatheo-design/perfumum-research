#!/usr/bin/env node
/**
 * Lot N1, étape 1 : contrôle d'intégrité de la base. LECTURE SEULE.
 *
 *     node deploy/nettoyage/controle-integrite.mjs [--json]
 *
 * La base visée est celle de DATABASE_URL. N'envoie que des SELECT ; n'écrit
 * jamais. À lancer avant et après chaque lot.
 *
 * À partir de la carte (deploy/nettoyage/references.json), il imprime :
 *   - pour chaque référence (clé simple, lien à type d'entité) : les lignes
 *     renseignées, les lignes orphelines (la fiche visée n'existe pas) et le
 *     nombre d'identifiants absents ; ce que n1-orphelins en fera ;
 *   - à part : les journaux (analytics_events…) et les tables de travail des
 *     lots L2 et L3, qui ne sont jamais modifiés ;
 *   - les identifiants rangés en texte (lot N4) ;
 *   - les doublons exacts des tables de liens ;
 *   - les fiches dont le nom est un nom de test, et ce qui les désigne ;
 *   - les clés de nettoyage_cles dont la fiche n'existe plus (lot N4) ;
 *   - les plantes dont la nature (plants.nature) n'est pas celle que donnent
 *     les rattachements et les clés E (lot N4b ; n4-provenance.mjs l'écrit).
 *
 * --json : la même chose, lisible par machine, sur la sortie standard.
 * Code de sortie : 0 ; 2 si la base est injoignable ou l'option inconnue.
 */
import {
  avecGarde,
  chargerCarte,
  echantillon,
  fichesDeTest,
  identifiantsDuTexte,
  lancer,
  lireOptions,
  lireStructure,
  morceaux,
  nb,
  ouvrir,
  presente,
  q,
  referencesVers,
  sqlGarder,
  trouverDoublons,
} from "./commun.mjs";
import { ecartsDeNature } from "./nature-des-plantes.mjs";

/** Mesure une référence : un résultat par morceau (par valeur de type). */
async function mesurerReference(conn, ref, carte, structure) {
  const sortie = [];
  for (const m of morceaux(ref, carte, structure)) {
    const typeSql = m.type !== undefined ? ` AND t.${q(ref.colonneType)} = ?` : "";
    const typeParams = m.type !== undefined ? [m.type] : [];
    const [[r]] = await conn.query(
      `SELECT COUNT(*) AS n FROM ${q(ref.table)} t WHERE t.${q(m.colonne)} IS NOT NULL${typeSql}`,
      typeParams
    );
    const [absents] = await conn.query(
      `SELECT t.${q(m.colonne)} AS id, COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${m.where} GROUP BY t.${q(m.colonne)} ORDER BY t.${q(m.colonne)}`,
      m.params
    );
    const orphelines = absents.reduce((s, a) => s + Number(a.n), 0);
    // Lignes que n1-orphelins garde : liste du brief, ou identifiant présent ailleurs.
    let gardees = 0;
    if (orphelines) {
      const garder = sqlGarder(ref, m);
      const [[g]] = await conn.query(
        `SELECT COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${avecGarde(m)}${garder.sql}`,
        [...m.params, ...garder.params]
      );
      gardees = orphelines - Number(g.n);
    }
    sortie.push({
      table: ref.table,
      colonne: m.colonne,
      type: m.type ?? null,
      cible: m.cible,
      genre: ref.genre,
      categorie: ref.categorie,
      action: ref.action,
      renseignees: Number(r.n),
      orphelines,
      gardees,
      idsAbsents: absents.length,
      echantillon: absents.slice(0, 12).map(a => Number(a.id)),
    });
  }
  return sortie;
}

/** Identifiants rangés en texte : lignes renseignées, lignes avec un absent. */
async function mesurerTexte(conn, ref, structure, carte, existants) {
  if (!existants.has(ref.cible)) {
    const [lignes] = await conn.query(`SELECT ${q(carte.cibles[ref.cible].cle)} AS id FROM ${q(ref.cible)}`);
    existants.set(ref.cible, new Set(lignes.map(l => Number(l.id))));
  }
  const ids = existants.get(ref.cible);
  const [lignes] = await conn.query(`SELECT ${q(ref.colonne)} AS v FROM ${q(ref.table)} WHERE ${q(ref.colonne)} IS NOT NULL`);
  let renseignees = 0;
  let orphelines = 0;
  const absents = new Set();
  for (const l of lignes) {
    const lus = identifiantsDuTexte(l.v);
    if (!lus.length) continue;
    renseignees += 1;
    const manquants = lus.filter(id => !ids.has(id));
    if (manquants.length) orphelines += 1;
    manquants.forEach(id => absents.add(id));
  }
  return {
    table: ref.table,
    colonne: ref.colonne,
    cible: ref.cible,
    genre: "texte",
    categorie: ref.categorie,
    action: "compter",
    renseignees,
    orphelines,
    idsAbsents: absents.size,
    echantillon: [...absents].sort((a, b) => a - b).slice(0, 12),
  };
}

/**
 * Lot N4 (1.2 f) : les clés de nettoyage_cles (E01 à E155) dont la fiche n'existe plus.
 *
 * nettoyage_cles est rangée parmi les journaux de la carte (catégorie « journal », action
 * « compter ») : une fusion ne réécrit jamais un journal (fusionner.mjs, morceauxVers), et la
 * section 2 compte ses orphelines à part, hors des totaux. La clé E151 est ainsi restée sur la
 * fiche 3030134 après son absorption dans 3030003 (E20), le 20.12, sans qu'aucun total ne bouge.
 * Elle reste un journal (n2-references-orphelines ne doit pas la vider : ligne_id est obligatoire),
 * mais une clé sans fiche est maintenant comptée ici, dans les totaux, avec la fiche qui l'a
 * absorbée ; n4-doublons.mjs (partie f) la retire.
 */
export async function clesSansFiche(conn, structure) {
  if (!structure.has("nettoyage_cles")) return [];
  const fusions = structure.has("fusions");
  const [tables] = await conn.query("SELECT DISTINCT table_nom FROM nettoyage_cles ORDER BY table_nom");
  const sortie = [];
  for (const { table_nom: table } of tables) {
    if (!structure.get(table)?.includes("id")) {
      const [l] = await conn.query("SELECT cle, ligne_id FROM nettoyage_cles WHERE table_nom = ? ORDER BY cle", [table]);
      sortie.push(...l.map(x => ({ cle: x.cle, table, ligneId: Number(x.ligne_id), absorbeeDans: null, motif: "table absente" })));
      continue;
    }
    const [l] = await conn.query(
      `SELECT k.cle, k.ligne_id, ${fusions ? "f.garde_id" : "NULL AS garde_id"}
         FROM nettoyage_cles k
         LEFT JOIN ${q(table)} x ON x.id = k.ligne_id
         ${fusions ? "LEFT JOIN fusions f ON f.table_nom = k.table_nom AND f.absorbe_id = k.ligne_id" : ""}
        WHERE k.table_nom = ? AND x.id IS NULL
        ORDER BY k.cle`,
      [table]
    );
    sortie.push(
      ...l.map(x => ({ cle: x.cle, table, ligneId: Number(x.ligne_id), absorbeeDans: x.garde_id === null ? null : Number(x.garde_id), motif: x.garde_id === null ? "fiche absente" : "fiche absorbée" }))
    );
  }
  return sortie;
}

/**
 * Lot N4b (2.2) : les plantes dont la nature n'est pas celle que donnent les rattachements et les
 * clés E (la règle de nature-des-plantes.mjs, la même que n4-provenance.mjs et le moteur). Sans la
 * colonne (migration du lot N4 pas jouée) : { colonne: false }.
 */
export async function naturesEnDesaccord(conn) {
  const ecarts = await ecartsDeNature(conn);
  if (ecarts === null) return { colonne: false, ecarts: [], parPassage: {} };
  const parPassage = {};
  for (const e of ecarts) {
    const k = `${e.nature ?? "non précisée"} → ${e.attendue ?? "non précisée"}`;
    parPassage[k] = (parPassage[k] ?? 0) + 1;
  }
  return { colonne: true, ecarts, parPassage };
}

/** Tables dont un nom ne dit pas une fiche de test (un titre scientifique peut contenir « test »). */
export const SANS_NOM_DE_TEST = new Set(["bibliography_entries"]);

export async function executer(conn) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const resultat = { references: [], aPart: [], texte: [], doublons: [], fichesDeTest: [], absentes: [] };
  const existants = new Map();

  for (const ref of carte.references) {
    if (!presente(structure, ref, carte)) {
      resultat.absentes.push(`${ref.table}.${ref.colonne ?? ref.colonneId}`);
      continue;
    }
    if (ref.genre === "texte") {
      resultat.texte.push(await mesurerTexte(conn, ref, structure, carte, existants));
      continue;
    }
    const mesures = await mesurerReference(conn, ref, carte, structure);
    (ref.action === "compter" ? resultat.aPart : resultat.references).push(...mesures);
  }

  for (const d of carte.doublons) {
    if (!structure.has(d.table) || !d.cle.every(c => structure.get(d.table).includes(c))) {
      resultat.absentes.push(`${d.table} (doublons)`);
      continue;
    }
    const r = await trouverDoublons(conn, d, structure);
    resultat.doublons.push({ table: d.table, cle: d.cle, symetrique: d.symetrique, groupes: r.groupes, enTrop: r.enTrop.length, differents: r.differents.length, echantillonDifferents: r.differents.slice(0, 5) });
  }

  // Un titre d'article peut contenir « test » (« … Triangle test ») : bibliography_entries n'est
  // pas cherchée (compléments N2, 16.12), comme n1-fiches-test, qui ne la vise pas.
  const fiches = await fichesDeTest(conn, carte, structure, Object.keys(carte.cibles).filter(t => !SANS_NOM_DE_TEST.has(t)));
  for (const table of new Set(fiches.map(f => f.table))) {
    const ids = fiches.filter(f => f.table === table).map(f => f.id);
    const refs = await referencesVers(conn, carte, structure, table, ids);
    for (const f of fiches.filter(x => x.table === table)) {
      resultat.fichesDeTest.push({ ...f, designeePar: refs.filter(r => r.id === f.id).map(({ id, ...r }) => r) });
    }
  }
  resultat.clesSansFiche = await clesSansFiche(conn, structure);
  resultat.natures = await naturesEnDesaccord(conn);
  resultat.totaux = {
    lignesOrphelines: resultat.references.reduce((s, r) => s + r.orphelines, 0),
    lignesOrphelinesARetirer: resultat.references.filter(r => r.action === "retirer").reduce((s, r) => s + r.orphelines - r.gardees, 0),
    lignesOrphelinesASignaler: resultat.references.filter(r => r.action === "signaler").reduce((s, r) => s + r.orphelines, 0),
    tablesAvecOrphelins: new Set(resultat.references.filter(r => r.orphelines).map(r => r.table)).size,
    doublonsEnTrop: resultat.doublons.reduce((s, d) => s + d.enTrop, 0),
    fichesDeTest: resultat.fichesDeTest.length,
    clesSansFiche: resultat.clesSansFiche.length,
    naturesEnDesaccord: resultat.natures.ecarts.length,
  };
  return resultat;
}

export function decrire(r) {
  const L = [];
  const ligne = x =>
    `  ${x.table}.${x.colonne}${x.type !== null && x.type !== undefined ? ` [${x.type}]` : ""} → ${x.cible} : ` +
    `${nb(x.renseignees)} renseignées, ${nb(x.orphelines)} orphelines, ${nb(x.idsAbsents)} identifiants absents` +
    (x.gardees ? `, ${nb(x.gardees)} gardées` : "") +
    (x.orphelines ? ` (${x.action}) — ex. ${echantillon(x.echantillon)}` : "");
  L.push("CONTRÔLE D'INTÉGRITÉ (lecture seule)", "");
  L.push("1. Références vers une fiche (orphelines seulement ; le détail complet est dans --json)");
  const avec = r.references.filter(x => x.orphelines);
  L.push(...(avec.length ? avec.map(ligne) : ["  aucune ligne orpheline"]));
  L.push(`  ${nb(r.references.length)} références contrôlées, ${nb(r.references.length - avec.length)} sans orphelin.`);
  L.push("", "2. Comptés à part (journaux et tables de travail L2/L3 : jamais modifiés)");
  L.push(...r.aPart.map(ligne));
  L.push("", "3. Identifiants rangés en texte (lot N4 ; jamais modifiés ici)");
  L.push(...r.texte.map(x => `  ${x.table}.${x.colonne} → ${x.cible} : ${nb(x.renseignees)} lignes avec des identifiants, ${nb(x.orphelines)} avec un identifiant absent, ${nb(x.idsAbsents)} identifiants absents`));
  L.push("", "4. Doublons exacts (lignes en trop ; on garde le plus petit id)");
  for (const d of r.doublons) {
    L.push(
      `  ${d.table} (${d.cle.join(", ")}${d.symetrique ? ", ordre indifférent" : ""}) : ${nb(d.groupes)} groupes, ${nb(d.enTrop)} lignes en trop` +
        (d.differents ? `, ${nb(d.differents)} groupes qui diffèrent hors de la clé` : "")
    );
  }
  L.push("", "5. Fiches au nom de test");
  if (!r.fichesDeTest.length) L.push("  aucune");
  for (const f of r.fichesDeTest) {
    const par = f.designeePar.length ? f.designeePar.map(x => `${x.reference} (${x.lignes}${x.categorie === "journal" ? ", journal" : ""})`).join(" ; ") : "aucune ligne ne la désigne";
    L.push(`  ${f.table} ${f.id} « ${f.nom} » : ${par}`);
  }
  L.push("", "6. Clés de nettoyage_cles dont la fiche n'existe plus (lot N4 ; n4-doublons.mjs les retire)");
  if (!r.clesSansFiche?.length) L.push("  aucune");
  for (const k of r.clesSansFiche ?? []) L.push(`  ${k.cle} → ${k.table} ${k.ligneId} : ${k.motif}${k.absorbeeDans ? ` dans ${k.absorbeeDans}` : ""}`);
  L.push("", "7. Nature des plantes en désaccord avec les rattachements et les clés E (lot N4b ; n4-provenance.mjs l'écrit)");
  if (!r.natures?.colonne) L.push("  colonne plants.nature absente : migration du lot N4 pas jouée");
  else if (!r.natures.ecarts.length) L.push("  aucune");
  else {
    for (const [k, n] of Object.entries(r.natures.parPassage)) L.push(`  ${k} : ${nb(n)}`);
    L.push(`  ex. ${r.natures.ecarts.slice(0, 5).map(e => `${e.id} « ${e.name} »`).join(", ")}`);
  }
  if (r.absentes.length) L.push("", `8. Dans la carte, absentes de cette base : ${r.absentes.join(", ")}`);
  const t = r.totaux;
  L.push(
    "",
    `TOTAUX : ${nb(t.lignesOrphelines)} lignes orphelines dans ${nb(t.tablesAvecOrphelins)} tables ` +
      `(${nb(t.lignesOrphelinesARetirer)} à retirer, ${nb(t.lignesOrphelinesASignaler)} à signaler) ; ` +
      `${nb(t.doublonsEnTrop)} doublons en trop ; ${nb(t.fichesDeTest)} fiches de test ; ${nb(t.clesSansFiche ?? 0)} clés sans fiche ; ` +
      `${nb(t.naturesEnDesaccord ?? 0)} plantes dont la nature est en désaccord.`,
    "Rien n'a été écrit."
  );
  return L.join("\n");
}

async function main() {
  const options = lireOptions(process.argv.slice(2), ["--json"]);
  if (options.inconnues.length) {
    console.error(`Options inconnues : ${options.inconnues.join(" ")}`);
    return 2;
  }
  let conn;
  try {
    conn = await ouvrir();
  } catch (e) {
    console.error(`Base injoignable : ${e.code ?? e.message}`);
    return 2;
  }
  try {
    const r = await executer(conn);
    console.log(options.json ? JSON.stringify(r, null, 2) : decrire(r));
    return 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
