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
 * Compléments N2 (16.12) : un cas de data_quality_remediation_cases qui porte
 * sur une fiche de test ne l'arrête pas non plus quand c'est la seule ligne
 * qui la désigne. Il est alors archivé, puis retiré avec la fiche, dans la
 * même transaction.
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

/** La table des cas de qualité, retirés avec la fiche de test qu'ils seuls désignent. */
const CAS = "data_quality_remediation_cases";

/** Les seules tables où le lot N1 retire une fiche (brief). */
export const TABLES = ["plants", "molecules", "raw_materials"];

export async function executer(conn, { appliquer = false } = {}) {
  const carte = chargerCarte();
  const structure = await lireStructure(conn);
  const fiches = await fichesDeTest(conn, carte, structure, TABLES);
  const bloquantes = [];
  const journaux = [];
  const cas = [];
  for (const table of TABLES) {
    const ids = fiches.filter(f => f.table === table).map(f => f.id);
    const parFiche = new Map();
    for (const r of await referencesVers(conn, carte, structure, table, ids)) {
      const f = fiches.find(x => x.table === table && x.id === r.id);
      if (r.categorie === "journal") journaux.push({ ...f, ...r });
      else {
        if (!parFiche.has(r.id)) parFiche.set(r.id, { ...f, designeePar: [] });
        parFiche.get(r.id).designeePar.push(r);
      }
    }
    for (const f of parFiche.values()) {
      if (f.designeePar.every(r => r.reference.startsWith(`${CAS}.`))) cas.push({ ...f, lignes: f.designeePar.reduce((s, r) => s + r.lignes, 0) });
      else bloquantes.push(f);
    }
  }
  const arrete = bloquantes.length > 0;
  const resultat = { ecrit: false, arrete, fiches, bloquantes, journaux, cas, casRetires: 0, archivees: 0, retirees: 0 };
  if (!appliquer || arrete || !fiches.length) return resultat;

  for (const table of TABLES) {
    const ids = fiches.filter(f => f.table === table).map(f => f.id);
    if (!ids.length) continue;
    const cle = carte.cibles[table].cle;
    const avecCas = cas.filter(f => f.table === table).map(f => f.id);
    const refCas = carte.references.find(x => x.table === CAS && x.genre === "type");
    const types = refCas ? Object.entries(refCas.types).filter(([, cible]) => cible === table).map(([type]) => type) : [];
    const r = await enTransaction(conn, async c => {
      if (avecCas.length && types.length) {
        const rc = await archiverEtRetirer(c, {
          table: CAS,
          colonnes: structure.get(CAS),
          ligne: ["id"],
          where: `t.${q(refCas.colonneType)} IN (?) AND t.${q(refCas.colonneId)} IN (?)`,
          params: [types, avecCas],
          raison: "cas de qualité sur une fiche de test, seule ligne qui la désigne",
        });
        resultat.casRetires += rc.retirees;
      }
      return archiverEtRetirer(c, {
        table,
        colonnes: structure.get(table),
        ligne: [cle],
        where: `t.${q(cle)} IN (?)`,
        params: [ids],
        raison: "fiche de test : nom de test, aucune ligne ne la désigne",
      });
    });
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
    const c = (r.cas ?? []).find(x => x.table === f.table && x.id === f.id);
    L.push(
      `  ${f.table} ${f.id} « ${f.nom} »` +
        (b
          ? ` : DÉSIGNÉE PAR ${b.designeePar.map(x => `${x.reference} (${x.lignes})`).join(" ; ")}`
          : c
            ? ` : seulement ${c.lignes} cas de ${CAS}, archivé(s) puis retiré(s) avec elle`
            : " : aucune ligne ne la désigne")
    );
  }
  if (r.journaux.length) {
    L.push("", "Lignes de journal qui les nomment (n'arrêtent pas le script, restent en place) :");
    for (const j of r.journaux) L.push(`  ${j.table} ${j.id} : ${j.reference} (${j.lignes})`);
  }
  L.push("");
  if (r.arrete) {
    L.push(`ARRÊT : ${nb(r.bloquantes.length)} fiche(s) de test encore désignée(s) par une ligne de la base. Rien n'a été écrit, rien n'est retiré.`);
  } else if (r.ecrit) {
    L.push(`Écrit : ${nb(r.archivees)} fiches archivées (archive_valeurs, origine « ${ORIGINE} »), ${nb(r.retirees)} retirées ; ${nb(r.casRetires)} cas de qualité archivés puis retirés avec elles.`);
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
