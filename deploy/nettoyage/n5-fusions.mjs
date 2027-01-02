#!/usr/bin/env node
/**
 * Lot N5a, partie C : les notices en double et une matière en double, par le moteur du lot N2
 * (fusionner(), une transaction par fusion), origine « nettoyage-N5a ». Décisions dans l'annexe
 * (deploy/nettoyage/n5/) :
 *   articles  n5-articles.tsv (garder, absorber, groupe) — 196 fusions de notices, 178 groupes
 *   matieres  n5-matieres.tsv (garder, absorber, raison) — 120163 garde, 510007 absorbée
 *
 * Avant chaque fusion, le script revérifie :
 *   - notices : les deux titres sont égaux une fois pliés (sans accents, en minuscules, tout signe
 *     autre qu'une lettre ou un chiffre changé en espace) ; les deux notices n'ont pas chacune une
 *     ligne dans entrees_notion (clé unique sur bibliography_entry_id) ;
 *   - matières : les deux noms sont égaux une fois pliés.
 * Sinon : refus, nommé ; rien n'est écrit pour cette fusion.
 *
 * Usage (Shell de Render) :
 *   node deploy/nettoyage/n5-fusions.mjs [--famille=articles|matieres] [--liste | --appliquer] [--json]
 * Rejouer ne fait rien (« déjà faite »). Code 3 si une fusion est refusée.
 */
import { lancer, nb, ouvrir } from "./commun.mjs";
import { decrireOperation, fusionner } from "./fusionner.mjs";
import { ligneFinale, lireAnnexe, lireOptionsN5, ORIGINE_N5A, plier } from "./n5-commun.mjs";

export { plier };

export const FAMILLES = {
  articles: { fichier: "n5-articles.tsv", table: "bibliography_entries", colonne: "title", quoi: "titres" },
  matieres: { fichier: "n5-matieres.tsv", table: "raw_materials", colonne: "name", quoi: "noms" },
};
export const ORDRE = ["articles", "matieres"];

/** Les décisions de l'annexe, famille par famille. */
export const lireDecisions = () => Object.fromEntries(ORDRE.map(f => [f, lireAnnexe(FAMILLES[f].fichier)]));

/** Ce qu'une fusion écrit : la fiche absorbée retirée, la gardée complétée, chaque ligne redirigée, retirée ou vidée. */
const lignesDe = r => (r.etat === "a-faire" || r.etat === "faite" ? 1 + (r.champs?.length ? 1 : 0) + r.references.reduce((s, b) => s + b.redirigees + b.retirees + b.videes, 0) : 0);

/** Les vérifications du lot avant la fusion ; rend un motif de refus, ou null. */
async function verifier(conn, famille, garde, absorbe) {
  const { table, colonne, quoi } = FAMILLES[famille];
  const [lues] = await conn.query(`SELECT id, \`${colonne}\` AS v FROM \`${table}\` WHERE id IN (?, ?)`, [garde, absorbe]);
  // Une fiche absente : le moteur le dit (déjà faite, ou refus).
  if (lues.length === 2) {
    const v = new Map(lues.map(l => [Number(l.id), l.v]));
    if (plier(v.get(garde)) !== plier(v.get(absorbe))) return `${quoi} différents une fois pliés`;
  }
  if (famille === "articles") {
    const [n] = await conn.query("SELECT bibliography_entry_id AS id FROM entrees_notion WHERE bibliography_entry_id IN (?, ?) GROUP BY bibliography_entry_id", [garde, absorbe]).catch(e => {
      if (e.code === "ER_NO_SUCH_TABLE") return [[]];
      throw e;
    });
    if (n.length === 2) return "les deux notices ont chacune une entrée décrite (entrees_notion) : à trancher à la main";
  }
  return null;
}

/**
 * Passe les fusions des familles demandées. `decisions` remplace l'annexe (tests) :
 * { articles: [{ garder, absorber, groupe }], matieres: [{ garder, absorber, raison }] }.
 */
export async function executer(conn, { appliquer = false, familles = ORDRE, decisions = null } = {}) {
  const lues = decisions ?? lireDecisions();
  const sortie = { appliquer, familles: [], operations: [], faites: 0, aFaire: 0, dejaFaites: 0, refusees: 0, parTable: {}, sansLien: 0, aEcrire: 0, ecrites: 0 };
  for (const famille of familles) {
    if (!FAMILLES[famille]) throw new Error(`famille « ${famille} » inconnue : ${ORDRE.join(", ")}`);
    const { table } = FAMILLES[famille];
    const bilan = { famille, table, decisions: 0, faites: 0, aFaire: 0, dejaFaites: 0, refusees: 0, sansLien: 0, parTable: {} };
    for (const l of lues[famille] ?? []) {
      bilan.decisions++;
      const garde = Number(l.garder);
      const absorbe = Number(l.absorber);
      const motif = await verifier(conn, famille, garde, absorbe);
      const raison = `${l.raison || (famille === "articles" ? "notices en double (même titre)" : "fiches en double")} (lot N5a${l.groupe ? `, ${l.groupe}` : ""})`;
      const r = motif
        ? { table, garde, absorbe, etat: "refusee", motif, references: [] }
        : await fusionner(conn, { table, garde, absorbe, raison, appliquer, origine: ORIGINE_N5A });
      r.famille = famille;
      r.groupe = l.groupe ?? null;
      sortie.operations.push(r);
      const cle = { faite: "faites", "a-faire": "aFaire", "deja-faite": "dejaFaites", refusee: "refusees" }[r.etat];
      bilan[cle]++;
      sortie[cle]++;
      if (r.etat === "faite" || r.etat === "a-faire") {
        if (!r.references.length) {
          bilan.sansLien++;
          sortie.sansLien++;
        }
        for (const b of r.references) {
          for (const p of [bilan.parTable, sortie.parTable]) p[b.table] = (p[b.table] ?? 0) + b.lignes;
        }
        sortie.aEcrire += lignesDe(r);
        if (r.etat === "faite") sortie.ecrites += lignesDe(r);
      }
    }
    sortie.familles.push(bilan);
  }
  return sortie;
}

export function decrire(r) {
  const L = [r.appliquer ? "Mode --appliquer : une transaction par fusion, archive d'abord (origine nettoyage-N5a)." : "Mode --liste : rien n'est écrit (--appliquer pour écrire)."];
  for (const f of r.familles) {
    L.push("", `=== ${f.famille} (${f.table}) : ${nb(f.decisions)} fusions ===`);
    for (const o of r.operations.filter(o => o.famille === f.famille)) {
      const lignes = decrireOperation(o);
      if (o.groupe) lignes[0] = `[${o.groupe}] ${lignes[0]}`;
      L.push(...lignes);
    }
    const tables = Object.entries(f.parTable).map(([t, n]) => `${t} ${nb(n)}`);
    L.push(
      `Total ${f.famille} : ${nb(f.faites)} faites, ${nb(f.aFaire)} à faire, ${nb(f.dejaFaites)} déjà faites, ${nb(f.refusees)} refusées.`,
      `  absorbées sans aucun lien : ${nb(f.sansLien)} ; lignes qui les désignent : ${tables.length ? tables.join(", ") : "aucune"}.`
    );
  }
  L.push("", ligneFinale(r.aEcrire, r.ecrites));
  return L.join("\n");
}

lancer(import.meta.url, async () => {
  const o = lireOptionsN5(process.argv.slice(2), { familles: ORDRE });
  if (o.erreur || o.entre) {
    console.error(o.erreur ?? "--entre n'a pas de sens ici : les fusions sont celles de l'annexe.");
    return 2;
  }
  if (o.famille && !FAMILLES[o.famille]) {
    console.error(`Famille inconnue : ${o.famille} (${ORDRE.join(", ")})`);
    return 2;
  }
  const conn = await ouvrir();
  try {
    const r = await executer(conn, { appliquer: o.appliquer, familles: o.famille ? [o.famille] : ORDRE });
    console.log(o.json ? JSON.stringify(r, null, 2) : decrire(r));
    return r.refusees ? 3 : 0;
  } finally {
    await conn.end();
  }
});
