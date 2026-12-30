#!/usr/bin/env node
/**
 * Lot V1, étape 3 : pose les équivalences que Ted a acceptées vers les vocabulaires d'Odeuropa
 * (v1-odeuropa.tsv, préparé par tools/odeuropa.ts ; jamais dans le dépôt, qui est public).
 *
 *   node deploy/glossaire/v1-odeuropa.mjs --fichier=/etc/secrets/v1-odeuropa.tsv    → --liste, n'écrit rien
 *   … --appliquer    → « oui » : posé (V) ; « non » : retiré s'il avait été posé
 *
 * Seule l'adresse du concept d'Odeuropa est écrite, aucun de ses textes. Une ligne sans décision ne fait
 * rien. Une faute refuse le fichier entier. Ce qui est retiré est archivé d'abord.
 */
import { enTransaction, lancer, ouvrir } from "../nettoyage/commun.mjs";
import { lirePropositions } from "./commun.mjs";
import { direLesErreurs, lireArguments, retirer } from "./v1-ecrire.mjs";

export const ORIGINE = "vocabulaire-V1-odeuropa";
const POSE_PAR = "v1-odeuropa";

export async function executer(conn, { texte, appliquer = false }) {
  const travail = async () => {
    const [concepts] = await conn.query("SELECT id, cle FROM concepts");
    const ids = new Map(concepts.map(c => [c.cle, c.id]));
    const [presents] = await conn.query("SELECT id, concept_id, type, cible_uri FROM concept_liens WHERE origine = ?", [POSE_PAR]);
    const { erreurs, liens, refus, sansDecision } = lirePropositions(texte, new Set(ids.keys()));
    const aPoser = liens.filter(l => !presents.some(p => p.concept_id === ids.get(l.cle) && p.cible_uri === l.uri && p.type === l.type));
    const aRetirer = presents.filter(
      p => refus.some(r => ids.get(r.cle) === p.concept_id && r.uri === p.cible_uri) || liens.some(l => ids.get(l.cle) === p.concept_id && l.uri === p.cible_uri && l.type !== p.type)
    );
    if (appliquer && !erreurs.length) {
      await retirer(conn, "concept_liens", ["concept_id", "type", "cible_concept_id", "cible_uri", "provenance", "origine"], aRetirer.map(p => p.id), "décision de Ted : équivalence refusée ou changée", ORIGINE);
      for (const l of aPoser) await conn.query("INSERT INTO concept_liens (concept_id, type, cible_uri, provenance, origine) VALUES (?, ?, ?, 'V', ?)", [ids.get(l.cle), l.type, l.uri, POSE_PAR]);
    }
    return { erreurs, poses: aPoser.length, retires: aRetirer.length, sansDecision, details: [...aPoser.map(l => `+ ${l.cle} ${l.type} ${l.uri}`), ...aRetirer.map(p => `- ${p.type} ${p.cible_uri}`)] };
  };
  return appliquer ? enTransaction(conn, travail) : travail();
}

lancer(import.meta.url, async () => {
  const { appliquer, texte } = lireArguments(process.argv.slice(2), "v1-odeuropa.tsv");
  const conn = await ouvrir();
  try {
    const b = await executer(conn, { texte, appliquer });
    if (b.erreurs.length) return direLesErreurs(b.erreurs);
    for (const d of b.details) console.log(d);
    console.log(`Équivalences : ${b.poses} à poser, ${b.retires} à retirer, ${b.sansDecision} sans décision.`);
    console.log(appliquer ? "Écrit." : "Rien n'est écrit (--appliquer pour écrire).");
    return 0;
  } finally {
    await conn.end();
  }
});
