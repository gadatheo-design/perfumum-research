#!/usr/bin/env node
/**
 * Lot N1, étape 4 : retire les doublons exacts des tables de liens.
 *
 *     node deploy/nettoyage/n1-doublons.mjs [--liste]   N'ÉCRIT RIEN (défaut)
 *     node deploy/nettoyage/n1-doublons.mjs --appliquer
 *
 * Tables et clés : la liste « doublons » de la carte
 * (deploy/nettoyage/references.json) — celles de Cowork, puis toute autre
 * table de liens de la carte, clé = ses références. Dans chaque groupe de
 * lignes identiques sur les colonnes de la clé, la plus ancienne (le plus
 * petit id) est gardée ; les autres sont copiées en entier dans
 * archive_valeurs (raison « doublon exact de la ligne <id> »), puis retirées.
 * molecule_synergies : une ligne par paire, quel que soit l'ordre.
 *
 * Un groupe dont les lignes diffèrent hors de la clé (une proportion, une
 * note) est signalé dans le journal ; l'archive garde tout.
 * Une transaction par table, par paquets de 500. Relancé, il ne fait rien de plus.
 * À lancer après n1-orphelins.mjs.
 */
import {
  archiverEtRetirer,
  chargerCarte,
  echantillon,
  enTransaction,
  lancer,
  lireOptions,
  lireStructure,
  nb,
  ORIGINE,
  ouvrir,
  trouverDoublons,
} from "./commun.mjs";

export async function executer(conn, { appliquer = false } = {}) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const tables = [];
  const absentes = [];
  for (const d of carte.doublons) {
    if (!structure.has(d.table) || ![...d.cle, "id"].every(c => structure.get(d.table).includes(c))) {
      absentes.push(d.table);
      continue;
    }
    const r = await trouverDoublons(conn, d, structure);
    const t = { table: d.table, cle: d.cle, symetrique: d.symetrique, groupes: r.groupes, enTrop: r.enTrop.length, differents: r.differents, archivees: 0, retirees: 0 };
    if (appliquer && r.enTrop.length) {
      const garde = new Map(r.enTrop.map(x => [x.id, x.garde]));
      const cle = d.symetrique ? `${d.cle.join(", ")}, ordre indifférent` : d.cle.join(", ");
      const ids = [...garde.keys()];
      const fait = await enTransaction(conn, c =>
        archiverEtRetirer(c, {
          table: d.table,
          colonnes: structure.get(d.table),
          ligne: ["id"],
          where: "t.id IN (?)",
          params: [ids],
          raison: l => `doublon exact de la ligne ${garde.get(Number(l.id))} (clé : ${cle})`,
        })
      );
      t.archivees = fait.archivees;
      t.retirees = fait.retirees;
    }
    tables.push(t);
  }
  return {
    ecrit: appliquer,
    tables,
    absentes,
    aRetirer: tables.reduce((s, t) => s + t.enTrop, 0),
    archivees: tables.reduce((s, t) => s + t.archivees, 0),
    retirees: tables.reduce((s, t) => s + t.retirees, 0),
  };
}

export function decrire(r) {
  const L = [r.ecrit ? "DOUBLONS EXACTS — appliqué" : "DOUBLONS EXACTS — liste (rien n'est écrit)", ""];
  for (const t of r.tables) {
    L.push(`  ${t.table} (${t.cle.join(", ")}${t.symetrique ? ", ordre indifférent" : ""}) : ${nb(t.groupes)} groupes, ${nb(t.enTrop)} lignes en trop` + (r.ecrit && t.enTrop ? ` → ${nb(t.archivees)} archivées, ${nb(t.retirees)} retirées` : ""));
    if (t.differents.length) {
      L.push(`    ${nb(t.differents.length)} groupes dont les lignes diffèrent hors de la clé (l'archive garde tout) :`);
      for (const g of t.differents.slice(0, 10)) L.push(`      garde ${g.garde}, retire ${echantillon(g.ids, 8)}`);
      if (t.differents.length > 10) L.push(`      … et ${nb(t.differents.length - 10)} autres (--json pour tout)`);
    }
  }
  if (r.absentes.length) L.push("", `Dans la carte, absentes de cette base : ${r.absentes.join(", ")}`);
  L.push("");
  if (r.ecrit) L.push(`Écrit : ${nb(r.archivees)} lignes archivées (archive_valeurs, origine « ${ORIGINE} »), ${nb(r.retirees)} retirées.`);
  else L.push(`À retirer : ${nb(r.aRetirer)} lignes. Rien n'a été écrit. Relancer avec --appliquer pour écrire.`);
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
