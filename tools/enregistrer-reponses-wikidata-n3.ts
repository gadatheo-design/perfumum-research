/**
 * Enregistre les réponses réelles de Wikidata pour les tests du lot N3a :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-wikidata-n3.ts [verification|natures]
 *
 * Appelle le réseau (query.wikidata.org) : ne jamais le lancer dans un test. Sans argument, refait
 * les deux enregistrements :
 *   - verification : la vérification des QID sur les cas de server/test-support/wikidata/n3-qid.ts,
 *     réécrit n3-qid-reponses.json ;
 *   - natures (complément du 17.12) : ce que désignent les QID de QIDS_NATURES, réécrit
 *     n3-qid-natures-reponses.json.
 * Chaque requête est gardée avec ses lignes de réponse. Aucune donnée de la base.
 */
import fs from "node:fs";
import { FICHIER_REPONSES, FICHIER_REPONSES_NATURES, LIGNES_N3_QID, QIDS_NATURES, type Echange } from "../server/test-support/wikidata/n3-qid";
// @ts-expect-error — module .mjs sans déclarations de types
import { interrogerWikidata, verifier } from "../deploy/nettoyage/n3-qid-verifier.mjs";
// @ts-expect-error — module .mjs sans déclarations de types
import { lireNatures } from "../deploy/nettoyage/n3-qid-natures.mjs";

const quoi = process.argv[2] ?? "tout";
if (!["tout", "verification", "natures"].includes(quoi)) {
  console.error(`Argument inconnu : ${quoi} (verification ou natures)`);
  process.exit(2);
}

function enregistreur() {
  const echanges: Echange[] = [];
  return {
    echanges,
    interroger: async (requete: string) => {
      const reponse = await interrogerWikidata(requete);
      echanges.push({ requete, reponse });
      return reponse;
    },
  };
}
const ecrire = (fichier: string, echanges: Echange[]) => {
  fs.writeFileSync(fichier, `${JSON.stringify({ enregistre_le: new Date().toISOString().slice(0, 10), echanges }, null, 1)}\n`);
  console.log(`${echanges.length} requêtes enregistrées dans ${fichier}`);
};

if (quoi !== "natures") {
  const e = enregistreur();
  const resultat = await verifier(LIGNES_N3_QID, { interroger: e.interroger });
  for (const c of resultat.cles) console.log(c.cle, c.verdict, c.qid, "—", c.detail);
  ecrire(FICHIER_REPONSES, e.echanges);
}
if (quoi !== "verification") {
  const e = enregistreur();
  const natures = await lireNatures(QIDS_NATURES.map(c => c.qid), { interroger: e.interroger });
  for (const n of natures.values()) console.log(n.qid, n.existe, n.p225 || n.libelle, "—", n.taxon ? `taxon, ${n.regne}` : "pas un taxon", n.plante ? "PLANTE" : "");
  ecrire(FICHIER_REPONSES_NATURES, e.echanges);
}
