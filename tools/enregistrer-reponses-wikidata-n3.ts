/**
 * Enregistre les réponses réelles de Wikidata pour les tests de la vérification des QID (lot N3a) :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-wikidata-n3.ts
 *
 * Appelle le réseau (query.wikidata.org) : ne jamais le lancer dans un test. Joue la vérification
 * sur les cas de server/test-support/wikidata/n3-qid.ts et réécrit n3-qid-reponses.json avec
 * chaque requête et ses lignes de réponse. Aucune donnée de la base.
 */
import fs from "node:fs";
import { FICHIER_REPONSES, LIGNES_N3_QID, type Echange } from "../server/test-support/wikidata/n3-qid";
// @ts-expect-error — module .mjs sans déclarations de types
import { interrogerWikidata, verifier } from "../deploy/nettoyage/n3-qid-verifier.mjs";

const echanges: Echange[] = [];
const resultat = await verifier(LIGNES_N3_QID, {
  interroger: async (requete: string) => {
    const reponse = await interrogerWikidata(requete);
    echanges.push({ requete, reponse });
    return reponse;
  },
});
fs.writeFileSync(FICHIER_REPONSES, `${JSON.stringify({ enregistre_le: new Date().toISOString().slice(0, 10), echanges }, null, 1)}\n`);
for (const c of resultat.cles) console.log(c.cle, c.verdict, c.qid, "—", c.detail);
console.log(`${echanges.length} requêtes enregistrées dans ${FICHIER_REPONSES}`);
