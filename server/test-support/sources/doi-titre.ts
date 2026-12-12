/**
 * Lot L2, suite 2 : les fiches synthétiques de la recherche du DOI par le titre, et le client
 * OpenAlex qui rejoue leurs réponses enregistrées (server/test-support/openalex/doi-titre-*.json).
 *
 * Aucune donnée de Ted : deux titres d'articles publics (déjà lus par les tests du lot L), écrits
 * comme une note de lecture les écrirait (parenthèse « (Auteur, année) », mention « [titre
 * provisoire] »), et un titre inventé qui ne trouve rien. Les réponses se refont avec
 * tools/enregistrer-reponses-doi-titre.ts (réseau).
 */
import fs from "node:fs";
import path from "node:path";
import { createOpenAlexClient, type OpenAlexClient } from "../../_core/openalex";

export type FicheDoiTitre = { suffixe: string; titre: string; annee: number | null; auteurs: string | null; enregistrement: string };

export const FICHES_DOI_TITRE: FicheDoiTitre[] = [
  {
    suffixe: "a",
    titre: "Effects of lavender and linalool on neurotransmission and contraction of smooth muscle (Poyton, 2015)",
    annee: 2015,
    auteurs: "Poyton, C. N.; Cheesman, M. J.",
    enregistrement: "doi-titre-a",
  },
  {
    suffixe: "b",
    titre: "[titre provisoire] Zqxv imaginary flowers of nowhere quorblath",
    annee: null,
    auteurs: null,
    enregistrement: "doi-titre-b",
  },
  {
    suffixe: "c",
    titre: "Linalool and linalool oxide production in transgenic carnation [à vérifier]",
    annee: null,
    auteurs: null,
    enregistrement: "doi-titre-c",
  },
];

export const DOSSIER_OPENALEX = path.join(import.meta.dirname, "..", "openalex");

type Enregistrement = { demande: string; enregistre_le: string; statut: number; entetes: Record<string, string>; corps: unknown };

export function lireEnregistrement(nom: string): Enregistrement {
  return JSON.parse(fs.readFileSync(path.join(DOSSIER_OPENALEX, `${nom}.json`), "utf8")) as Enregistrement;
}

/**
 * Un client OpenAlex qui ne répond que par les réponses enregistrées ; toute autre demande lève.
 * `entetes` remplace les en-têtes enregistrés (pour simuler un budget bas).
 */
export function openalexDoiTitre(options: { entetes?: Record<string, string> } = {}): { client: OpenAlexClient; appels: string[] } {
  const parDemande = new Map<string, Enregistrement>();
  for (const f of FICHES_DOI_TITRE) {
    const e = lireEnregistrement(f.enregistrement);
    parDemande.set(decodeURIComponent(e.demande), e);
  }
  const appels: string[] = [];
  const faux = (async (input: RequestInfo | URL) => {
    const url = decodeURIComponent(String(input));
    appels.push(url);
    const e = parDemande.get(url);
    if (!e) throw new Error(`Demande non enregistrée : ${url}`);
    return new Response(JSON.stringify(e.corps), { status: e.statut, headers: { ...e.entetes, ...options.entetes } });
  }) as typeof fetch;
  return { client: createOpenAlexClient({ apiKey: null, fetch: faux, sleep: async () => undefined }), appels };
}
