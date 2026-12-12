/**
 * Enregistre les réponses réelles d'OpenAlex pour les tests des liens de littérature (lot L3) :
 *
 *   NODE_USE_ENV_PROXY=1 pnpm exec tsx tools/enregistrer-reponses-litterature.ts
 *
 * Appelle le réseau (OpenAlex, sans clé) : ne jamais le lancer dans un test. Aucune donnée de Ted.
 * 1. Méthode A en masse : la demande exacte de « Appliquer » (getWorksByDoi, champs CHAMPS_FICHE)
 *    pour les DOI de server/test-support/litterature/donnees.ts.
 * 2. « Enregistrer les candidats » : pour chaque passage enregistré du pilote (rejoué sans réseau
 *    sur la base synthétique), le lot de DOI des articles dont il faudrait créer la fiche.
 * Chaque enregistrement garde les seuls en-têtes utiles (coût, limites, type), et de chaque article
 * les seuls champs que lit la création d'une fiche (les auteurs réduits à leur nom).
 */
import fs from "node:fs";
import { createOpenAlexClient } from "../server/_core/openalex";
import { lancerPilote, viderLaMemoireDuPilote } from "../server/bibliographie/pilote";
import { doisDesCandidats } from "../server/litterature/candidats";
import { CHAMPS_FICHE } from "../server/litterature/commun";
import { DOIS_A_LIRE, ENREGISTREMENT_LOT_DOI, enregistrementDuPassage } from "../server/test-support/litterature/donnees";
import { baseSynthetique } from "../server/test-support/pilote/base-synthetique";
import { PASSAGES_ENREGISTRES, REGLAGES_ENREGISTRES, rejouer } from "../server/test-support/pilote/rejouer";

const reseau = globalThis.fetch;

/** Un article réduit à ce que lit ficheDepuisOpenAlex. */
function allege(w: Record<string, any>): Record<string, unknown> {
  return {
    id: w.id,
    doi: w.doi,
    title: w.title,
    display_name: w.display_name,
    publication_year: w.publication_year,
    ids: w.ids,
    primary_location: w.primary_location
      ? { license: w.primary_location.license ?? null, source: w.primary_location.source ? { display_name: w.primary_location.source.display_name ?? null } : null }
      : null,
    open_access: w.open_access ? { is_oa: w.open_access.is_oa, oa_status: w.open_access.oa_status } : null,
    authorships: (w.authorships ?? []).map((a: Record<string, any>) => ({ author: { display_name: a.author?.display_name ?? null } })),
  };
}

function capture(fichier: string): { fetch: typeof fetch; fait: () => boolean } {
  let enregistre = false;
  const f = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const reponse = await reseau(input, init);
    const texte = await reponse.clone().text();
    const entetes: Record<string, string> = {};
    reponse.headers.forEach((valeur, nom) => {
      if (nom.startsWith("x-ratelimit") || nom === "retry-after" || nom === "content-type") entetes[nom] = valeur;
    });
    if (enregistre) throw new Error(`Une seule demande attendue pour ${fichier}`);
    const corps = JSON.parse(texte) as { results?: Array<Record<string, any>> };
    corps.results = corps.results?.map(allege);
    const enregistrement = { demande: url, enregistre_le: new Date().toISOString().slice(0, 10), statut: reponse.status, entetes, corps };
    fs.writeFileSync(fichier, `${JSON.stringify(enregistrement, null, 1)}\n`);
    enregistre = true;
    console.log(reponse.status, decodeURIComponent(url).slice(0, 160));
    return reponse;
  }) as typeof fetch;
  return { fetch: f, fait: () => enregistre };
}

// 1. Méthode A en masse.
{
  const c = capture(ENREGISTREMENT_LOT_DOI);
  const client = createOpenAlexClient({ apiKey: null, fetch: c.fetch });
  const { works } = await client.getWorksByDoi(DOIS_A_LIRE, { access: "reserved", select: CHAMPS_FICHE });
  if (!c.fait()) throw new Error("Rien d'enregistré");
  for (const [doi, work] of works) console.log(" ", doi, "→", work ? work.id : "introuvable");
}

// 2. Les passages du pilote, rejoués sans réseau ; seul le lot de DOI part sur le réseau.
for (const passage of PASSAGES_ENREGISTRES) {
  viderLaMemoireDuPilote();
  const rejeu = rejouer();
  globalThis.fetch = rejeu.fetch;
  const resultat = await lancerPilote(passage, {
    lire: baseSynthetique().lire,
    openalex: createOpenAlexClient({ apiKey: null, fetch: rejeu.fetch, sleep: async () => undefined }),
    ...REGLAGES_ENREGISTRES,
  });
  globalThis.fetch = reseau;
  if (rejeu.inconnues.length) throw new Error(`Demandes non enregistrées : ${rejeu.inconnues.join(" ; ")}`);
  const dois = doisDesCandidats(resultat.candidats);
  console.log(`${passage.type} ${passage.id} : ${resultat.candidats.length} candidats, ${dois.length} DOI`);
  if (dois.length === 0) continue;
  const c = capture(enregistrementDuPassage(passage.type, passage.id));
  const client = createOpenAlexClient({ apiKey: null, fetch: c.fetch });
  const { works } = await client.getWorksByDoi(dois, { access: "reserved", select: CHAMPS_FICHE });
  if (!c.fait()) throw new Error("Rien d'enregistré");
  console.log("  introuvables :", [...works].filter(([, w]) => !w).map(([d]) => d).join(", ") || "aucun");
}
