/**
 * Recherche rapide (lot P), par la règle commune (lot S2).
 *
 * Pour chaque type : les premiers résultats (20 au plus), leur total, et pourquoi chacun est là. Une
 * ligne est un résultat si la saisie est un mot d'un de ses champs, ou en commence un
 * (shared/comparerLesMots.ts) ; les champs sont ceux de champsDeRecherche.ts, les mêmes que la recherche
 * globale. Le dictionnaire de synonymes n'est pas lu : seule la saisie compte.
 *
 * Tout vient de la mémoire (colonnesFouillees.ts) : tant qu'elle est fraîche, une frappe ne lit pas la
 * base. Un groupe « Mots » vient du corpus (server/lexique/), lui aussi en mémoire.
 */
import { classeur } from "../../shared/comparerLesMots";
import type { MotDeLaRecherche } from "../../shared/lexique";
import type { RaisonDuResultat } from "../../shared/raisonDuResultat";
import { motsDeLaRecherche } from "../lexique/motsDeLaRecherche";
import { TYPES_FOUILLES, type NomDeType } from "./champsDeRecherche";
import { lireLesColonnes, raisonDeLaLigne, type LigneFouillee } from "./colonnesFouillees";
import { classerLesLignes } from "./meilleuresLignes";
import { sansPlantesMasquees } from "./plantesMasquees";

export const QUICK_SEARCH_LIMIT = 20;
export const QUICK_SEARCH_QUERY_MAX = 200;
/** Le groupe « Mots » de l'en-tête. */
export const QUICK_SEARCH_MOTS = 5;

export type QuickSearchGroup<T> = { items: T[]; total: number };
type Resultat<T> = QuickSearchGroup<T & { id: number; name: string; raison: RaisonDuResultat | null }>;

export type QuickSearchResult = {
  query: string;
  molecules: Resultat<{ family: string | null; casNumber: string | null }>;
  plants: Resultat<{ latinName: string | null; family: string | null }>;
  recettes: Resultat<{ category: string | null }>;
  mots: QuickSearchGroup<MotDeLaRecherche>;
  /** Somme des totaux. */
  total: number;
};

/** `masquer` : sans les plantes masquées (lot N3d, C10), ni dans la liste ni dans le total, ni nommées par un mot. */
export async function quickSearch(rawQuery: string, limit: number = QUICK_SEARCH_LIMIT, masquer = false): Promise<QuickSearchResult> {
  const query = rawQuery.trim().slice(0, QUICK_SEARCH_QUERY_MAX);
  const vide = { items: [], total: 0 };
  if (!query) return { query, molecules: vide, plants: vide, recettes: vide, mots: vide, total: 0 };

  const colonnes = await lireLesColonnes();
  const masquees = masquer ? colonnes.masquees : new Set<number>();
  const classer = classeur(query, []);
  const chercher = <T>(type: NomDeType, lignes: LigneFouillee[], champs: (valeurs: LigneFouillee["valeurs"]) => T): Resultat<T> => {
    const { premieres, trouvees } = classerLesLignes(lignes, classer, Math.min(limit, QUICK_SEARCH_LIMIT), TYPES_FOUILLES[type].noms);
    return {
      items: premieres.map(({ ligne, classement }) => ({ id: ligne.id, name: ligne.nom ?? "", ...champs(ligne.valeurs), raison: raisonDeLaLigne(type, ligne, classement) })),
      total: trouvees,
    };
  };
  const molecules = chercher("molecules", colonnes.molecules, v => ({ family: v.family, casNumber: v.cas_number }));
  const plants = chercher("plants", sansPlantesMasquees(colonnes.plants, masquees), v => ({ latinName: v.latin_name, family: v.family }));
  const recettes = chercher("recettes", colonnes.recettes, v => ({ category: v.category }));
  const mots = motsDeLaRecherche(query, Math.min(limit, QUICK_SEARCH_MOTS), masquees);
  return { query, molecules, plants, recettes, mots, total: molecules.total + plants.total + recettes.total + mots.total };
}
