/**
 * Enregistre les réponses réelles du réseau pour les tests du lot N3b :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-n3b.ts [identifiants corrections restes molecules n3e categories]
 *
 * Appelle le réseau (query.wikidata.org, api.gbif.org, pubchem.ncbi.nlm.nih.gov) : ne jamais le
 * lancer dans un test. Pour chaque partie, rejoue deploy/nettoyage/n3b-verifier.mjs sur les
 * annexes du dépôt et garde chaque demande avec sa réponse dans
 * server/test-support/n3b/reponses-<partie>.json. Une réponse de GBIF n'est gardée que pour les
 * champs que le vérificateur lit. La partie « produits » (une proposition, rien n'est écrit en
 * base) n'est pas enregistrée : sa réponse pèse plusieurs centaines de kilo-octets.
 * Aucune donnée de la base.
 */
import fs from "node:fs";
import { echangesVides, fichierReponses } from "../server/test-support/n3b/reseau";
// @ts-expect-error — module .mjs sans déclarations de types
import { enTsv, reseauReel, verifier } from "../deploy/nettoyage/n3b-verifier.mjs";

const PARTIES = ["identifiants", "corrections", "restes", "molecules", "n3e", "categories"];
const demandees = process.argv.slice(2);
const inconnues = demandees.filter(p => !PARTIES.includes(p));
if (inconnues.length) {
  console.error(`Parties inconnues : ${inconnues.join(", ")} (${PARTIES.join(", ")})`);
  process.exit(2);
}
const CHAMPS_GBIF = ["key", "canonicalName", "scientificName", "rank", "taxonomicStatus", "acceptedKey", "accepted"];

for (const partie of demandees.length ? demandees : PARTIES) {
  const reel = reseauReel();
  const e = echangesVides();
  const reseau = {
    wikidata: async (requete: string) => {
      const reponse = await reel.wikidata(requete);
      if (!e.wikidata.some(w => w.requete === requete)) e.wikidata.push({ requete, reponse });
      return reponse;
    },
    gbif: async (cle: string) => {
      const brut = (await reel.gbif(cle)) as Record<string, unknown>;
      const reponse = brut.introuvable ? brut : Object.fromEntries(CHAMPS_GBIF.filter(c => brut[c] !== undefined).map(c => [c, brut[c]]));
      if (!e.gbif.some(g => g.cle === String(cle))) e.gbif.push({ cle: String(cle), reponse });
      return reponse;
    },
    pubchem: async (chemin: string) => {
      const reponse = await reel.pubchem(chemin);
      if (!e.pubchem.some(p => p.chemin === chemin)) e.pubchem.push({ chemin, reponse });
      return reponse;
    },
  };
  const lignes = await verifier(partie, { reseau });
  process.stdout.write(enTsv(partie, lignes));
  fs.writeFileSync(fichierReponses(partie), `${JSON.stringify(e, null, 1)}\n`);
  console.log(`${partie} : ${e.wikidata.length} requêtes Wikidata, ${e.gbif.length} clés GBIF, ${e.pubchem.length} chemins PubChem → ${fichierReponses(partie)}`);
}
