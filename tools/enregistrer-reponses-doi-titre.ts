/**
 * Enregistre les réponses réelles d'OpenAlex pour les tests de la recherche du DOI par le titre
 * (lot L2, suite 2) :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-doi-titre.ts
 *
 * Appelle le réseau (OpenAlex, sans clé) : ne jamais le lancer dans un test. Envoie, pour chaque
 * fiche synthétique de server/test-support/sources/doi-titre.ts, la demande exacte que fait
 * chercherDoiParTitre (demandeDeRecherche), et réécrit server/test-support/openalex/doi-titre-*.json
 * avec les seuls en-têtes utiles (coût, limites, type). Aucune donnée de Ted.
 */
import fs from "node:fs";
import path from "node:path";
import { createOpenAlexClient } from "../server/_core/openalex";
import { demandeDeRecherche } from "../server/sources/doiParTitre";
import { DOSSIER_OPENALEX, FICHES_DOI_TITRE } from "../server/test-support/sources/doi-titre";

for (const fiche of FICHES_DOI_TITRE) {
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
    fs.writeFileSync(path.join(DOSSIER_OPENALEX, `${fiche.enregistrement}.json`), `${JSON.stringify(enregistrement, null, 1)}\n`);
    enregistre = true;
    console.log(fiche.enregistrement, reponse.status, decodeURIComponent(url).slice(0, 160));
    return reponse;
  }) as typeof fetch;
  const client = createOpenAlexClient({ apiKey: null, fetch: capture });
  const demande = demandeDeRecherche(fiche);
  if (!demande) throw new Error(`Titre vide : ${fiche.suffixe}`);
  await client.searchWorks(demande, { access: "reserved" });
  if (!enregistre) throw new Error(`Rien d'enregistré pour ${fiche.suffixe}`);
}
