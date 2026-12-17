/**
 * Lot N3a : les cas de la vérification des QID (deploy/nettoyage/n3-qid-verifier.mjs), et les
 * réponses de Wikidata enregistrées pour eux (n3-qid-reponses.json), que les tests rejouent sans
 * réseau. Pour les refaire : NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-wikidata-n3.ts
 *
 * Des QID publics et les binômes qu'ils doivent porter ; des clés X1 à X9, qui ne sont pas celles
 * de l'annexe. Aucune donnée de la base.
 */
import fs from "node:fs";
import path from "node:path";

export const FICHIER_REPONSES = path.resolve(process.cwd(), "server/test-support/wikidata/n3-qid-reponses.json");
/** Complément du 17.12 : ce que désigne un QID (deploy/nettoyage/n3-qid-natures.mjs). */
export const FICHIER_REPONSES_NATURES = path.resolve(process.cwd(), "server/test-support/wikidata/n3-qid-natures-reponses.json");

export const LIGNES_N3_QID = [
  { "clé": "X1", "binôme attendu": "Chamaemelum nobile", "QID candidats": "Q5723577", attendu: "ok : P225 égal, taxon" },
  { "clé": "X2", "binôme attendu": "Cymbopogon martinii", "QID candidats": "Q2671107", attendu: "écart : P225 « Cymbopogon martini »" },
  { "clé": "X3", "binôme attendu": "Aquilaria crassna", "QID candidats": "Q38848577", attendu: "introuvable : l'élément n'existe pas" },
  { "clé": "X4", "binôme attendu": "Citrus limon", "QID candidats": "Q12826071", attendu: "introuvable : fusionné dans Q500" },
  { "clé": "X5", "binôme attendu": "Citrus × aurantium", "QID candidats": "Q27547, Q147096, Q165145", attendu: "ok : Q147096 seul « ok » parmi trois" },
  { "clé": "X6", "binôme attendu": "Rosa alba", "QID candidats": "Q478530", attendu: "ok : P225 « Rosa × alba », taxon hybride" },
  { "clé": "X7", "binôme attendu": "Artemisia dracunculus", "QID candidats": "Q155814", attendu: "ok : nature « espèce », le rang écrit comme nature" },
  { "clé": "X8", "binôme attendu": "Copaifera sp", "QID candidats": "Q1115847", attendu: "écart : pas un taxon" },
  { "clé": "X9", "binôme attendu": "Rosa × damascena", "QID candidats": "Q165137, Q193178", attendu: "écart : aucun des deux" },
];

/** Des QID publics et ce qu'ils désignent, pour la lecture des natures (complément du 17.12). */
export const QIDS_NATURES = [
  { qid: "Q165137", attendu: "plante : Prunus avium" },
  { qid: "Q469652", attendu: "plante : Liquidambar styraciflua" },
  { qid: "Q27547", attendu: "taxon du règne Animalia (une sterne) : pas une plante" },
  { qid: "Q1394547", attendu: "pas un taxon (anatomie) : pas une plante" },
  { qid: "Q193178", attendu: "pas un taxon (parti politique) : pas une plante" },
  { qid: "Q1077358", attendu: "absent de Wikidata : pas une plante" },
  { qid: "Q12826071", attendu: "fusionné dans Q500 (Citrus × limon) : une plante" },
];

export type Echange = { requete: string; reponse: unknown[] };
export type Enregistrement = { enregistre_le: string; echanges: Echange[] };

/** Rejoue les réponses enregistrées : une requête non enregistrée échoue, rien ne part sur le réseau. */
export function interrogerEnregistre(fichier = FICHIER_REPONSES): { interroger: (requete: string) => Promise<unknown[]>; demandees: string[] } {
  const enregistrement = JSON.parse(fs.readFileSync(fichier, "utf8")) as Enregistrement;
  const demandees: string[] = [];
  return {
    demandees,
    interroger: async (requete: string) => {
      demandees.push(requete);
      const e = enregistrement.echanges.find(x => x.requete === requete);
      if (!e) throw new Error("requête Wikidata non enregistrée : refaire tools/enregistrer-reponses-wikidata-n3.ts");
      return e.reponse;
    },
  };
}
