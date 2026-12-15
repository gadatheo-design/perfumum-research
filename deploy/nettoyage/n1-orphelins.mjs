#!/usr/bin/env node
/**
 * Lot N1, étape 3 : retire les liens vers des fiches disparues.
 *
 *     node deploy/nettoyage/n1-orphelins.mjs [--liste]   N'ÉCRIT RIEN (défaut)
 *     node deploy/nettoyage/n1-orphelins.mjs --appliquer
 *
 * La base visée est celle de DATABASE_URL ; la migration du lot L2
 * (archive_valeurs) doit y être jouée.
 *
 * Pour chaque clé simple et chaque lien à type d'entité de la carte
 * (deploy/nettoyage/references.json) dont l'action est « retirer » : les
 * lignes dont la fiche visée n'existe pas sont copiées en entier dans
 * archive_valeurs (origine « nettoyage-N1 », raison « orphelin : … »), puis
 * retirées. Une transaction par table, par paquets de 500.
 *
 * Jamais touchés :
 *   - les références « signaler » (une fiche, ou une référence facultative
 *     dans une table qui a son propre contenu) : comptées, laissées au lot N2 ;
 *   - les journaux (analytics_events…) et les tables de travail L2/L3 ;
 *   - les identifiants rangés en texte (lot N4) ; les colonnes à code interne ;
 *   - dans molecules_recettes, les lignes des molécules gardées (GARDER,
 *     commun.mjs) ;
 *   - un identifiant de bibliography_entity_links présent dans
 *     bibliography_sources (la carte : aussiDans).
 * Relancé, il ne fait rien de plus.
 */
import {
  archiverEtRetirer,
  avecGarde,
  chargerCarte,
  colonnesDeLigne,
  echantillon,
  enTransaction,
  lancer,
  lireOptions,
  lireStructure,
  morceaux,
  nb,
  ORIGINE,
  ouvrir,
  presente,
  q,
  sqlGarder,
} from "./commun.mjs";

export async function executer(conn, { appliquer = false } = {}) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const parTable = new Map();
  const signales = [];
  const absentes = [];

  for (const ref of carte.references) {
    if (ref.genre === "texte" || ref.action === "compter") continue;
    if (!presente(structure, ref, carte)) {
      absentes.push(`${ref.table}.${ref.colonne ?? ref.colonneId}`);
      continue;
    }
    for (const m of morceaux(ref, carte, structure)) {
      const garder = sqlGarder(ref, m);
      const where = `${avecGarde(m)}${garder.sql}`;
      const params = [...m.params, ...garder.params];
      const [absents] = await conn.query(
        `SELECT t.${q(m.colonne)} AS id, COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${where} GROUP BY t.${q(m.colonne)} ORDER BY t.${q(m.colonne)}`,
        params
      );
      const lignes = absents.reduce((s, a) => s + Number(a.n), 0);
      const [[tous]] = await conn.query(`SELECT COUNT(*) AS n FROM ${q(ref.table)} t WHERE ${m.where}`, m.params);
      const mesure = {
        table: ref.table,
        libelle: m.libelle,
        lignes,
        gardees: Number(tous.n) - lignes,
        idsAbsents: absents.length,
        echantillon: absents.slice(0, 12).map(a => Number(a.id)),
        where,
        params,
      };
      if (ref.action === "signaler") {
        if (Number(tous.n)) signales.push({ ...mesure, lignes: Number(tous.n), gardees: 0, categorie: ref.categorie });
        continue;
      }
      if (!parTable.has(ref.table)) parTable.set(ref.table, { table: ref.table, ligne: colonnesDeLigne(ref), morceaux: [], archivees: 0, retirees: 0 });
      parTable.get(ref.table).morceaux.push(mesure);
    }
  }

  const tables = [...parTable.values()].filter(t => t.morceaux.some(m => m.lignes || m.gardees));
  // Lignes distinctes d'une table : une ligne orpheline par deux colonnes ne compte qu'une fois.
  for (const t of tables) {
    const avec = t.morceaux.filter(m => m.lignes);
    t.distinctes = 0;
    if (!avec.length) continue;
    const [[d]] = await conn.query(
      `SELECT COUNT(*) AS n FROM ${q(t.table)} t WHERE ${avec.map(m => `(${m.where})`).join(" OR ")}`,
      avec.flatMap(m => m.params)
    );
    t.distinctes = Number(d.n);
  }
  if (appliquer) {
    for (const t of tables) {
      if (!t.morceaux.some(m => m.lignes)) continue;
      await enTransaction(conn, async c => {
        for (const m of t.morceaux) {
          if (!m.lignes) continue;
          const r = await archiverEtRetirer(c, {
            table: t.table,
            colonnes: structure.get(t.table),
            ligne: t.ligne,
            where: m.where,
            params: m.params,
            raison: `orphelin : ${m.libelle} absente`,
          });
          m.archivees = r.archivees;
          m.retirees = r.retirees;
          t.archivees += r.archivees;
          t.retirees += r.retirees;
        }
      });
    }
  }
  const nettoyer = ({ where, params, ...m }) => m;
  return {
    ecrit: appliquer,
    tables: tables.map(t => ({ ...t, morceaux: t.morceaux.map(nettoyer) })),
    signales: signales.map(nettoyer),
    absentes,
    aRetirer: tables.reduce((s, t) => s + t.distinctes, 0),
    archivees: tables.reduce((s, t) => s + t.archivees, 0),
    retirees: tables.reduce((s, t) => s + t.retirees, 0),
  };
}

export function decrire(r) {
  const L = [r.ecrit ? "ORPHELINS — appliqué" : "ORPHELINS — liste (rien n'est écrit)", ""];
  L.push("Lignes dont la fiche visée n'existe pas, à archiver puis retirer :");
  if (!r.tables.length) L.push("  aucune");
  for (const t of r.tables) {
    for (const m of t.morceaux) {
      L.push(
        `  ${t.table}.${m.libelle} : ${nb(m.lignes)} lignes, ${nb(m.idsAbsents)} identifiants absents` +
          (m.gardees ? `, ${nb(m.gardees)} gardées (exception)` : "") +
          (m.lignes ? ` — ex. ${echantillon(m.echantillon)}` : "")
      );
    }
    if (t.morceaux.filter(m => m.lignes).length > 1) L.push(`    ${t.table} : ${nb(t.distinctes)} lignes distinctes`);
    if (r.ecrit) L.push(`    → ${t.table} : ${nb(t.archivees)} archivées, ${nb(t.retirees)} retirées`);
  }
  L.push("", "Signalées seulement (fiche, ou référence facultative : lot N2) :");
  if (!r.signales.length) L.push("  aucune");
  for (const s of r.signales) L.push(`  ${s.table}.${s.libelle} (${s.categorie}) : ${nb(s.lignes)} lignes, ${nb(s.idsAbsents)} identifiants absents — ex. ${echantillon(s.echantillon)}`);
  if (r.absentes.length) L.push("", `Dans la carte, absentes de cette base : ${r.absentes.join(", ")}`);
  L.push("");
  if (r.ecrit) {
    L.push(`Écrit : ${nb(r.archivees)} lignes archivées (archive_valeurs, origine « ${ORIGINE} »), ${nb(r.retirees)} retirées.`);
  } else {
    L.push(`À retirer : ${nb(r.aRetirer)} lignes. Rien n'a été écrit. Relancer avec --appliquer pour écrire.`);
  }
  return L.join("\n");
}

async function main() {
  const options = lireOptions(process.argv.slice(2));
  if (options.inconnues.length) {
    console.error(`Options inconnues : ${options.inconnues.join(" ")}`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: options.appliquer });
    console.log(options.json ? JSON.stringify(r, null, 2) : decrire(r));
    return 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
