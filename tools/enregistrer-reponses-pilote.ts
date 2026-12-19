/**
 * Enregistre les réponses réelles des sources du pilote bibliographique, pour ses tests.
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-pilote.ts
 *
 * Appelle le réseau (Wikidata, OpenAlex sans clé, Europe PMC) : ne jamais le lancer dans un test.
 * Fait tourner le pilote sur la base synthétique (server/test-support/pilote/base-synthetique.ts),
 * jamais sur une vraie base, avec les réglages de REGLAGES_ENREGISTRES, puis le contrôle de tous
 * les DOI. Chaque passage part d'un client OpenAlex neuf et d'une mémoire du pilote vide, pour
 * qu'un test puisse le rejouer seul. Réécrit server/test-support/pilote/reponses/ : une réponse
 * par demande, sous sa demande exacte, avec les seuls en-têtes utiles (coût, limites, type).
 * La clé OPENALEX_API_KEY n'est pas lue : les demandes enregistrées n'en portent pas.
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-pilote.ts --seulement-wikidata
 *
 * ne réécrit que les réponses de Wikidata (requêtes LOTUS) : les autres demandes sont rejouées
 * depuis leurs enregistrements, gardés tels quels. Pour une requête LOTUS changée sans toucher aux
 * réponses d'OpenAlex et d'Europe PMC, dont les demandes n'ont pas changé (19.12.2026).
 */
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { resetOpenAlexClient } from "../server/_core/openalex";
import { controlerTousLesDoi, lancerPilote, viderLaMemoireDuPilote } from "../server/bibliographie/pilote";
import { baseSynthetique } from "../server/test-support/pilote/base-synthetique";
import { DOSSIER_DES_REPONSES, PASSAGES_ENREGISTRES, REGLAGES_ENREGISTRES, rejouer, type Enregistrement } from "../server/test-support/pilote/rejouer";
import { SPARQL_ENDPOINT } from "../server/utils/sparql";

const seulementWikidata = process.argv.includes("--seulement-wikidata");
const deWikidata = (url: string) => url.startsWith(SPARQL_ENDPOINT);
/** Avec --seulement-wikidata : les enregistrements d'OpenAlex et d'Europe PMC, lus avant toute écriture. */
const gardes = seulementWikidata ? rejouer() : null;

delete process.env.OPENALEX_API_KEY;
const vrai = globalThis.fetch;
const vues = new Set<string>();
let rang = 0;
globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  if (gardes && !deWikidata(url)) {
    // Compté comme au premier enregistrement, pour que les fichiers de Wikidata gardent leur rang.
    if (!vues.has(url)) {
      vues.add(url);
      rang++;
    }
    return gardes.fetch(input, init);
  }
  const reponse = await vrai(input, init);
  if (vues.has(url)) return reponse;
  vues.add(url);
  const texte = await reponse.clone().text();
  let corps: unknown = texte;
  try {
    corps = JSON.parse(texte);
  } catch {
    // la réponse reste du texte
  }
  const entetes: Record<string, string> = {};
  reponse.headers.forEach((valeur, nom) => {
    if (nom.startsWith("x-ratelimit") || nom === "retry-after" || nom === "content-type") entetes[nom] = valeur;
  });
  const hote = new URL(url).hostname.replace(/^(api|query|www)\./, "").split(".")[0];
  const nom = `${String(++rang).padStart(2, "0")}-${hote}-${crypto.createHash("sha1").update(url).digest("hex").slice(0, 8)}.json`;
  const enregistrement = { demande: url, enregistre_le: new Date().toISOString().slice(0, 10), statut: reponse.status, entetes, corps };
  fs.writeFileSync(path.join(DOSSIER_DES_REPONSES, nom), `${JSON.stringify(enregistrement, null, 1)}\n`);
  console.log(nom, reponse.status, texte.length, decodeURIComponent(url).replace(/\s+/g, " ").slice(0, 150));
  return reponse;
}) as typeof fetch;

for (const fichier of fs.readdirSync(DOSSIER_DES_REPONSES)) {
  if (!fichier.endsWith(".json")) continue;
  const chemin = path.join(DOSSIER_DES_REPONSES, fichier);
  if (seulementWikidata && !deWikidata((JSON.parse(fs.readFileSync(chemin, "utf8")) as Enregistrement).demande)) continue;
  fs.rmSync(chemin);
}

for (const { type, id } of PASSAGES_ENREGISTRES) {
  resetOpenAlexClient();
  viderLaMemoireDuPilote();
  const resultat = await lancerPilote({ type, id }, { lire: baseSynthetique().lire, ...REGLAGES_ENREGISTRES });
  console.log(`== ${type} ${id} : ${resultat.candidats.length} candidats, ${resultat.appelsOpenAlex} appels, ${resultat.coutOpenAlexUsd} $, ${resultat.dureeMs} ms`);
  for (const m of resultat.methodes) console.log(`   ${m.methode} ${m.etat} ${m.candidats} — ${m.note} ${JSON.stringify(m.comptes)}`);
}
resetOpenAlexClient();
viderLaMemoireDuPilote();
const controle = await controlerTousLesDoi({}, { lire: baseSynthetique().lire });
console.log("== contrôle des DOI", JSON.stringify({ ...controle, tsv: undefined, lignes: controle.lignes.length }));
if (gardes && gardes.inconnues.length > 0) {
  console.error("Demandes sans enregistrement (relancer sans --seulement-wikidata) :", gardes.inconnues);
  process.exitCode = 1;
}
