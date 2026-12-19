/**
 * Lot N3b : les réponses du réseau (Wikidata, GBIF, PubChem) enregistrées pour
 * deploy/nettoyage/n3b-verifier.mjs, que les tests rejouent sans réseau. Une requête non
 * enregistrée échoue : rien ne part sur le réseau.
 *
 * Pour les refaire : NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-n3b.ts [parties]
 * Des identifiants publics (QID, clés GBIF, CID et numéros CAS des annexes du lot), aucune donnée
 * de la base.
 */
import fs from "node:fs";
import path from "node:path";

export const DOSSIER_REPONSES = path.resolve(process.cwd(), "server/test-support/n3b");
export const fichierReponses = (partie: string) => path.join(DOSSIER_REPONSES, `reponses-${partie}.json`);

export type EchangesN3b = {
  enregistre_le: string;
  wikidata: Array<{ requete: string; reponse: unknown[] }>;
  gbif: Array<{ cle: string; reponse: unknown }>;
  pubchem: Array<{ chemin: string; reponse: unknown }>;
};

export const echangesVides = (): EchangesN3b => ({ enregistre_le: new Date().toISOString().slice(0, 10), wikidata: [], gbif: [], pubchem: [] });

/** Le réseau rejoué d'une partie : { wikidata, gbif, pubchem }, et les demandes faites. */
export function reseauEnregistre(partie: string) {
  const e = JSON.parse(fs.readFileSync(fichierReponses(partie), "utf8")) as EchangesN3b;
  const demandes: string[] = [];
  const manque = (quoi: string) => new Error(`${quoi} non enregistré pour la partie « ${partie} » : refaire tools/enregistrer-reponses-n3b.ts ${partie}`);
  return {
    demandes,
    reseau: {
      wikidata: async (requete: string) => {
        demandes.push(`wikidata ${requete.slice(0, 40)}`);
        const x = e.wikidata.find(w => w.requete === requete);
        if (!x) throw manque("requête Wikidata");
        return x.reponse;
      },
      gbif: async (cle: string) => {
        demandes.push(`gbif ${cle}`);
        const x = e.gbif.find(g => g.cle === String(cle));
        if (!x) throw manque(`clé GBIF ${cle}`);
        return x.reponse;
      },
      pubchem: async (chemin: string) => {
        demandes.push(`pubchem ${chemin}`);
        const x = e.pubchem.find(p => p.chemin === chemin);
        if (!x) throw manque(`chemin PubChem ${chemin}`);
        return x.reponse;
      },
    },
  };
}
