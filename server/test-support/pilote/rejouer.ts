/**
 * Rejoue les réponses enregistrées des sources du pilote (lot L, étape 2).
 *
 * Les fichiers de server/test-support/pilote/reponses/ sont des réponses réelles de Wikidata,
 * d'OpenAlex et d'Europe PMC, enregistrées le 11.12.2026 en faisant tourner le pilote sur la base
 * synthétique. Les deux réponses de Wikidata ont été réenregistrées le 19.12.2026, quand les requêtes
 * LOTUS ont reçu la référence fictive (SANS_REFERENCE) : mêmes lignes qu'au 11.12. Chacun porte la
 * demande exacte qui l'a produit : un test qui demande autre chose échoue, il ne touche pas le réseau.
 *
 * LIMIT 150 sans ORDER BY : pour le linalol (966 énoncés), les 150 lignes rendues dépendent du
 * serveur de Wikidata qui répond (vérifié le 19.12 : Boswellia sacra y est sur certains, pas sur
 * d'autres). Un réenregistrement peut donc changer ce que voit le test de la molécule.
 */
import fs from "node:fs";
import path from "node:path";

export type Enregistrement = { demande: string; enregistre_le: string; statut: number; entetes: Record<string, string>; corps: unknown };

export const DOSSIER_DES_REPONSES = path.join(import.meta.dirname, "reponses");

/**
 * Les réglages des passages enregistrés : moins de résultats que sur le site, pour des fichiers
 * légers. Les tests les reprennent ; un autre réglage ferait une autre demande, non enregistrée.
 */
export const REGLAGES_ENREGISTRES = { resultatsParRecherche: 5, limiteLotus: 150, maxArticlesEuropePmc: 3 } as const;

/** Les passages enregistrés, chacun sur un client OpenAlex neuf et une mémoire du pilote vide. */
export const PASSAGES_ENREGISTRES = [
  { type: "plante", id: 150008 },
  { type: "molecule", id: 30002 },
  { type: "axe", id: 4 },
] as const;

const DOSSIER = DOSSIER_DES_REPONSES;

/** Les réponses enregistrées, par demande. */
export function reponsesEnregistrees(): Map<string, Enregistrement> {
  const reponses = new Map<string, Enregistrement>();
  for (const fichier of fs.readdirSync(DOSSIER).filter(nom => nom.endsWith(".json")).sort()) {
    const enregistrement = JSON.parse(fs.readFileSync(path.join(DOSSIER, fichier), "utf8")) as Enregistrement;
    reponses.set(enregistrement.demande, enregistrement);
  }
  return reponses;
}

export class DemandeNonEnregistree extends Error {
  constructor(url: string) {
    super(`Demande non enregistrée : ${decodeURIComponent(url).replace(/\s+/g, " ").slice(0, 300)}`);
    this.name = "DemandeNonEnregistree";
  }
}

/**
 * Un `fetch` qui ne répond que par les enregistrements. `appels` garde chaque demande faite ;
 * `inconnues` celles qui n'avaient pas d'enregistrement (elles lèvent une erreur de réseau).
 */
export function rejouer(): { fetch: typeof fetch; appels: string[]; inconnues: string[] } {
  const reponses = reponsesEnregistrees();
  const appels: string[] = [];
  const inconnues: string[] = [];
  const faux = (async (input: RequestInfo | URL) => {
    const url = String(input);
    appels.push(url);
    const enregistrement = reponses.get(url);
    if (!enregistrement) {
      inconnues.push(url);
      throw new DemandeNonEnregistree(url);
    }
    const corps = typeof enregistrement.corps === "string" ? enregistrement.corps : JSON.stringify(enregistrement.corps);
    return new Response(corps, { status: enregistrement.statut, headers: enregistrement.entetes });
  }) as typeof fetch;
  return { fetch: faux, appels, inconnues };
}
