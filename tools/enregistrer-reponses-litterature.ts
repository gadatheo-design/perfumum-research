/**
 * Enregistre les réponses réelles d'OpenAlex pour les tests des liens de littérature (lot L3) :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-litterature.ts
 *
 * Appelle le réseau (OpenAlex, sans clé) : ne jamais le lancer dans un test. Envoie la demande
 * exacte que fait « Appliquer » de la méthode A (getWorksByDoi, champs CHAMPS_FICHE) pour les DOI
 * de server/test-support/litterature/donnees.ts, et réécrit l'enregistrement avec les seuls
 * en-têtes utiles (coût, limites, type). Aucune donnée de Ted.
 */
import fs from "node:fs";
import { createOpenAlexClient } from "../server/_core/openalex";
import { CHAMPS_FICHE } from "../server/litterature/commun";
import { DOIS_A_LIRE, ENREGISTREMENT_LOT_DOI } from "../server/test-support/litterature/donnees";

let enregistre = false;
const capture = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = String(input);
  const reponse = await fetch(input, init);
  const texte = await reponse.clone().text();
  const entetes: Record<string, string> = {};
  reponse.headers.forEach((valeur, nom) => {
    if (nom.startsWith("x-ratelimit") || nom === "retry-after" || nom === "content-type") entetes[nom] = valeur;
  });
  const enregistrement = { demande: url, enregistre_le: new Date().toISOString().slice(0, 10), statut: reponse.status, entetes, corps: JSON.parse(texte) };
  fs.writeFileSync(ENREGISTREMENT_LOT_DOI, `${JSON.stringify(enregistrement, null, 1)}\n`);
  enregistre = true;
  console.log(reponse.status, decodeURIComponent(url).slice(0, 200));
  return reponse;
}) as typeof fetch;

const client = createOpenAlexClient({ apiKey: null, fetch: capture });
const { works } = await client.getWorksByDoi(DOIS_A_LIRE, { access: "reserved", select: CHAMPS_FICHE });
if (!enregistre) throw new Error("Rien d'enregistré");
for (const [doi, work] of works) console.log(doi, "→", work ? `${work.id} ${work.title}` : "introuvable");
