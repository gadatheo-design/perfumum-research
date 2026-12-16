#!/usr/bin/env node
/**
 * Lot N2, compléments du 16.12 (point 3) : les références « signaler » du lot
 * N1 qui visent une fiche absente.
 *
 *   node deploy/nettoyage/n2-references-orphelines.mjs [--liste|--appliquer] [--json]
 *
 * Une référence « signaler » de la carte (deploy/nettoyage/references.json)
 * est une colonne portée par une fiche à part entière (raw_materials.plant_id,
 * recettes.tabacId…) ou une référence facultative (chemotypes, varieties,
 * milestones…). N1 les a comptées sans les toucher. Ici, pour chaque ligne qui
 * vise une fiche absente : la ligne entière est copiée dans archive_valeurs
 * (origine « nettoyage-N2 »), puis la colonne est vidée (NULL). La fiche qui
 * la porte reste. Une transaction par référence, par paquets de 500.
 *
 * Laissées telles quelles :
 *   - une référence que N2 redirige (la fiche visée est absorbée par une
 *     fusion : table fusions, ou n2-<famille>.tsv) ou reporte (une suppression
 *     de n2-suppressions.tsv) ;
 *   - une colonne NOT NULL dans la base : signalée, jamais forcée ;
 *   - les journaux, les tables de travail L2 et L3, les identifiants rangés en
 *     texte (ce ne sont pas des références « signaler »).
 * À lancer après n2-suppressions. Relancé, il ne fait rien de plus.
 */
import { avecGarde, chargerCarte, echantillon, enTransaction, lancer, lireStructure, morceaux, nb, ouvrir, PAQUET, presente, q } from "./commun.mjs";
import { ORIGINE_N2 } from "./fusionner.mjs";
import { FAMILLES } from "./n2-fusions.mjs";
import { lireOptionsN2, lireTsv } from "./n2-commun.mjs";

/** Les fiches que N2 redirige ou reporte, par table visée. */
async function exceptions(conn, decisions) {
  const parTable = new Map();
  const ajouter = (table, id) => {
    const n = Number(id);
    if (!Number.isInteger(n)) return;
    if (!parTable.has(table)) parTable.set(table, new Set());
    parTable.get(table).add(n);
  };
  const [fusions] = await conn.query("SELECT table_nom, absorbe_id FROM fusions");
  for (const f of fusions) ajouter(f.table_nom, f.absorbe_id);
  for (const [famille, { fichier, table }] of Object.entries(FAMILLES)) {
    for (const l of decisions[famille] ?? lireTsv(fichier)) ajouter(table, l.absorber);
  }
  for (const l of decisions.suppressions ?? lireTsv("n2-suppressions.tsv")) ajouter(l.table, l.id);
  return parTable;
}

async function nullables(conn) {
  const [l] = await conn.query(
    "SELECT TABLE_NAME AS t, COLUMN_NAME AS c, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE()"
  );
  return new Map(l.map(x => [`${x.t}.${x.c}`, x.n === "YES"]));
}

/**
 * options : { appliquer, decisions?, tables?, referencesEnPlus? }.
 * `tables` restreint le travail à ces tables, `referencesEnPlus` ajoute des
 * références à la carte : pour les tests seulement.
 */
export async function executer(conn, { appliquer = false, decisions = {}, tables = null, referencesEnPlus = [] } = {}) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const nulles = await nullables(conn);
  const sauf = await exceptions(conn, decisions);
  const sortie = { ecrit: false, references: [], nonNulles: [], absentes: [], videes: 0, archivees: 0 };

  for (const ref of [...carte.references, ...referencesEnPlus]) {
    if (ref.action !== "signaler" || ref.genre === "texte") continue;
    if (tables && !tables.includes(ref.table)) continue;
    if (!presente(structure, ref, carte)) {
      sortie.absentes.push(`${ref.table}.${ref.colonne ?? ref.colonneId}`);
      continue;
    }
    for (const m of morceaux(ref, carte, structure)) {
      const orphelin = avecGarde(m);
      const ids = [...(sauf.get(m.cible) ?? [])];
      const horsExceptions = ids.length ? `${orphelin} AND t.${q(m.colonne)} NOT IN (?)` : orphelin;
      const params = ids.length ? [...m.params, ids] : m.params;
      const [absents] = await conn.query(
        `SELECT t.${q(m.colonne)} AS id, COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${horsExceptions} GROUP BY t.${q(m.colonne)} ORDER BY t.${q(m.colonne)}`,
        params
      );
      const [[tous]] = await conn.query(`SELECT COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${orphelin}`, m.params);
      const lignes = absents.reduce((s, a) => s + Number(a.n), 0);
      const mesure = {
        table: ref.table,
        colonne: m.colonne,
        libelle: m.libelle,
        categorie: ref.categorie,
        lignes,
        laissees: Number(tous.n) - lignes,
        idsAbsents: absents.length,
        echantillon: absents.slice(0, 12).map(a => Number(a.id)),
        videes: 0,
      };
      if (!mesure.lignes && !mesure.laissees) continue;
      if (!nulles.get(`${ref.table}.${m.colonne}`)) {
        sortie.nonNulles.push(mesure);
        continue;
      }
      if (ref.ligne !== "id" || !structure.get(ref.table).includes("id")) {
        sortie.nonNulles.push({ ...mesure, motif: "pas de colonne id pour désigner la ligne" });
        continue;
      }
      sortie.references.push(mesure);
      if (!appliquer || !mesure.lignes) continue;

      const colonnes = structure.get(ref.table);
      const raison = `orphelin : ${m.libelle} absente ; colonne vidée`.slice(0, 255);
      await enTransaction(conn, async c => {
        for (;;) {
          const [lot] = await c.query(`SELECT t.id FROM ${q(ref.table)} t WHERE ${horsExceptions} ORDER BY t.id LIMIT ${PAQUET} FOR UPDATE`, params);
          if (!lot.length) break;
          const parId = [lot.map(l => l.id)];
          const valeurs = `JSON_OBJECT(${colonnes.map(col => `'${col.replace(/'/g, "''")}', t.${q(col)}`).join(", ")})`;
          const [ins] = await c.query(
            `INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine)
             SELECT ?, t.id, NULL, ${valeurs}, ?, ? FROM ${q(ref.table)} t WHERE t.id IN (?)`,
            [ref.table, raison, ORIGINE_N2, ...parId]
          );
          const [maj] = await c.query(`UPDATE ${q(ref.table)} SET ${q(m.colonne)} = NULL WHERE id IN (?)`, parId);
          if (ins.affectedRows !== lot.length || maj.affectedRows !== lot.length) {
            throw new Error(`${ref.table}.${m.colonne} : ${ins.affectedRows} archivées, ${maj.affectedRows} vidées pour ${lot.length} ; arrêt.`);
          }
          mesure.videes += maj.affectedRows;
        }
      });
      sortie.videes += mesure.videes;
      sortie.archivees += mesure.videes;
      sortie.ecrit = true;
    }
  }
  return sortie;
}

export function decrire(r) {
  const L = ["=== Références orphelines des fiches (« signaler » au lot N1) ===", ""];
  L.push("Colonnes qui visent une fiche absente : archiver la ligne, puis vider la colonne (la fiche reste) :");
  if (!r.references.length) L.push("  aucune");
  for (const m of r.references) {
    L.push(
      `  ${m.table}.${m.libelle} (${m.categorie}) : ${nb(m.lignes)} lignes, ${nb(m.idsAbsents)} identifiants absents` +
        (m.laissees ? `, ${nb(m.laissees)} laissées (fiche redirigée ou reportée par N2)` : "") +
        (m.lignes ? ` — ex. ${echantillon(m.echantillon)}` : "") +
        (r.ecrit ? ` → ${nb(m.videes)} vidées` : "")
    );
  }
  L.push("", "Signalées, jamais forcées (colonne NOT NULL) :");
  if (!r.nonNulles.length) L.push("  aucune");
  for (const m of r.nonNulles) {
    L.push(`  ${m.table}.${m.libelle} : ${nb(m.lignes)} lignes, ${nb(m.idsAbsents)} identifiants absents — ${m.motif ?? "NOT NULL"}${m.lignes ? ` — ex. ${echantillon(m.echantillon)}` : ""}`);
  }
  if (r.absentes.length) L.push("", `Dans la carte, absentes de cette base : ${r.absentes.join(", ")}`);
  L.push("");
  const total = r.references.reduce((s, m) => s + m.lignes, 0);
  L.push(
    r.ecrit
      ? `Écrit : ${nb(r.archivees)} lignes archivées (archive_valeurs, origine « ${ORIGINE_N2} »), ${nb(r.videes)} colonnes vidées.`
      : `À vider : ${nb(total)} lignes. Rien n'a été écrit (--liste). Relancer avec --appliquer pour écrire.`
  );
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN2(process.argv.slice(2));
  if (o.inconnues.length) {
    console.error(`Options inconnues : ${o.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return 0;
  } finally {
    await conn.end();
  }
});
