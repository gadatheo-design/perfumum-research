#!/usr/bin/env node
/**
 * Lot N1, étape 5 : retire les fiches de test.
 *
 *     node deploy/nettoyage/n1-fiches-test.mjs [--liste]   N'ÉCRIT RIEN (défaut)
 *     node deploy/nettoyage/n1-fiches-test.mjs --appliquer
 *
 * Retrouve, dans plants, molecules et raw_materials, les fiches dont le nom
 * est un nom de test (« test », « Test Plant 1 », « … var test » :
 * NOM_DE_TEST, commun.mjs), puis vérifie dans la carte
 * (deploy/nettoyage/references.json) qu'aucune ligne ne les désigne : clé
 * simple, lien à type d'entité, identifiants rangés en texte, tables de
 * travail comprises. S'il en trouve une, il s'arrête sans rien retirer et le
 * dit. Une ligne de journal (analytics_events…) ne l'arrête pas : elle est
 * affichée, et reste.
 *
 * Sinon, chaque fiche est copiée en entier dans archive_valeurs (raison
 * « fiche de test »), puis retirée ; une transaction par table.
 * Les autres fiches au nom de test (recettes, tabacs…) sont affichées par
 * controle-integrite.mjs, jamais retirées ici.
 * Relancé, il ne fait rien de plus. À lancer après n1-doublons.mjs.
 */
import {
  archiverEtRetirer,
  chargerCarte,
  enTransaction,
  fichesDeTest,
  lancer,
  lireOptions,
  lireStructure,
  nb,
  ORIGINE,
  ouvrir,
  q,
  referencesVers,
} from "./commun.mjs";

/** Les seules tables où le lot N1 retire une fiche (brief). */
export const TABLES = ["plants", "molecules", "raw_materials"];

export async function executer(conn, { appliquer = false } = {}) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const fiches = await fichesDeTest(conn, carte, structure, TABLES);
  const bloquantes = [];
  const journaux = [];
  for (const table of TABLES) {
    const ids = fiches.filter(f => f.table === table).map(f => f.id);
    for (const r of await referencesVers(conn, carte, structure, table, ids)) {
      const f = fiches.find(x => x.table === table && x.id === r.id);
      if (r.categorie === "journal") journaux.push({ ...f, ...r });
      else {
        const b = bloquantes.find(x => x.table === table && x.id === r.id);
        if (b) b.designeePar.push(r);
        else bloquantes.push({ ...f, designeePar: [r] });
      }
    }
  }
  const arrete = bloquantes.length > 0;
  const resultat = { ecrit: false, arrete, fiches, bloquantes, journaux, archivees: 0, retirees: 0 };
  if (!appliquer || arrete || !fiches.length) return resultat;

  for (const table of TABLES) {
    const ids = fiches.filter(f => f.table === table).map(f => f.id);
    if (!ids.length) continue;
    const cle = carte.cibles[table].cle;
    const r = await enTransaction(conn, c =>
      archiverEtRetirer(c, {
        table,
        colonnes: structure.get(table),
        ligne: [cle],
        where: `t.${q(cle)} IN (?)`,
        params: [ids],
        raison: "fiche de test : nom de test, aucune ligne ne la désigne",
      })
    );
    resultat.archivees += r.archivees;
    resultat.retirees += r.retirees;
  }
  resultat.ecrit = true;
  return resultat;
}

export function decrire(r) {
  const L = [r.ecrit ? "FICHES DE TEST — appliqué" : "FICHES DE TEST — liste (rien n'est écrit)", ""];
  if (!r.fiches.length) L.push("  aucune fiche au nom de test");
  for (const f of r.fiches) {
    const b = r.bloquantes.find(x => x.table === f.table && x.id === f.id);
    L.push(`  ${f.table} ${f.id} « ${f.nom} »` + (b ? ` : DÉSIGNÉE PAR ${b.designeePar.map(x => `${x.reference} (${x.lignes})`).join(" ; ")}` : " : aucune ligne ne la désigne"));
  }
  if (r.journaux.length) {
    L.push("", "Lignes de journal qui les nomment (n'arrêtent pas le script, restent en place) :");
    for (const j of r.journaux) L.push(`  ${j.table} ${j.id} : ${j.reference} (${j.lignes})`);
  }
  L.push("");
  if (r.arrete) {
    L.push(`ARRÊT : ${nb(r.bloquantes.length)} fiche(s) de test encore désignée(s) par une ligne de la base. Rien n'a été écrit, rien n'est retiré.`);
  } else if (r.ecrit) {
    L.push(`Écrit : ${nb(r.archivees)} fiches archivées (archive_valeurs, origine « ${ORIGINE} »), ${nb(r.retirees)} retirées.`);
  } else {
    L.push(`À retirer : ${nb(r.fiches.length)} fiches. Rien n'a été écrit. Relancer avec --appliquer pour écrire.`);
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
    return r.arrete ? 1 : 0;
  } finally {
    await conn.end();
  }
}

lancer(import.meta.url, main);
