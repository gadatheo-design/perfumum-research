/**
 * Refait les réponses de PubChem que rejouent les tests du lot N5b-1 :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-n5b.ts
 *
 * Appelle le réseau (pubchem.ncbi.nlm.nih.gov) : ne jamais le lancer dans un test. Fait lire au vrai
 * PubChem les fiches inventées de server/test-support/n5b/fiches.ts, par
 * deploy/nettoyage/n5b-pubchem-lecture.mjs lui-même, et garde chaque demande avec son statut et
 * son corps dans server/test-support/n5b/reponses.json. Aucune donnée de la base.
 *
 * S'arrête sans rien écrire si PubChem refuse l'adresse (« On the blacklist », statut Black) :
 * c'était le cas de la session qui a écrit le lot, d'où des réponses construites d'après
 * l'enregistrement du lot N3b. Après un nouvel enregistrement, relancer
 * server/nettoyage-n5b-lecture.test.ts : un avis qui change dit que PubChem a changé.
 */
import fs from "node:fs";
import { FICHES_IDENTITES, FICHES_NOMS_QID } from "../server/test-support/n5b/fiches";
import { FICHIER_REPONSES, cleDeLaDemande } from "../server/test-support/n5b/service";
// @ts-expect-error — script .mjs sans déclarations de types
import * as lecture from "../deploy/nettoyage/n5b-pubchem-lecture.mjs";

const echanges: Array<{ demande: string; statut: number; corps: unknown }> = [];
const enregistrer = async (url: string, init?: RequestInit) => {
  const r = await fetch(url, init);
  const texte = await r.text();
  let corps: unknown = texte;
  try {
    corps = JSON.parse(texte);
  } catch {
    /* un corps qui n'est pas du JSON est gardé tel quel */
  }
  const demande = cleDeLaDemande(url, init);
  if (!echanges.some(e => e.demande === demande)) echanges.push({ demande, statut: r.status, corps });
  return new Response(texte, { status: r.status, headers: r.headers });
};

const pubchem = lecture.creerPubchem({ fetch: enregistrer });
const ID = 9_861_000;
const identites = FICHES_IDENTITES.map(({ decalage, avis: _a, raison: _r, ...f }) => ({ id: ID + decalage, ...f }));
const nomsQid = FICHES_NOMS_QID.filter(f => f.accord !== null).map(f => ({ id: ID + f.decalage, name: f.name, inchi_key: f.inchi_key, pubchem_cid: f.pubchem_cid }));

async function main(): Promise<number> {
  const ecrire = (l: string) => console.log(l);
  const a = await lecture.lireIdentites(identites, [], { pubchem, ecrire });
  // Bloqué ou incomplet : la seconde famille n'est pas demandée, rien n'est écrit.
  const b = a.bloque || a.sansReponse ? null : await lecture.lireNomsQid(nomsQid, { pubchem, ecrire });
  if (!b || b.bloque || b.sansReponse) {
    console.error("PubChem n'a pas tout rendu : rien n'est écrit.");
    return 3;
  }
  const ancien = JSON.parse(fs.readFileSync(FICHIER_REPONSES, "utf8"));
  const note = `Réponses de PubChem (PUG REST) rejouées par les tests du lot N5b-1, enregistrées le ${new Date().toISOString().slice(0, 10)} par tools/enregistrer-reponses-n5b.ts. Aucune donnée de la base.`;
  fs.writeFileSync(FICHIER_REPONSES, `${JSON.stringify({ ...ancien, note, echanges }, null, 1)}\n`);
  console.log(`${echanges.length} demandes → ${FICHIER_REPONSES}`);
  return 0;
}

main().then(
  code => process.exit(code),
  e => {
    console.error(e);
    process.exit(1);
  }
);
