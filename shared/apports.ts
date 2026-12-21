/**
 * Lot R1, partie 4 : « Ce que les articles apportent » à une fiche plante ou molécule.
 *
 * Fonctions lues par le serveur (litterature.apports) et par le client (ApportsDesArticles) :
 *   - le bloc d'un article : « apporte » s'il rapporte des couples de la fiche (méthode A) ;
 *     sinon « traite » s'il en traite par un lien établi (V, N, L, B) ; sinon « herite » s'il ne
 *     tient qu'à un lien hérité (H, « Hérités, à vérifier ») ; un lien proposé (P) ou calculé (D)
 *     n'apporte rien ici ;
 *   - le rang : les blocs dans cet ordre ; dans « apporte », le plus de couples puis le plus
 *     récent ; dans « traite », le sigle le plus fort puis le plus récent ; dans « herite », le
 *     plus récent ;
 *   - les noms montrés (12 au plus, puis « et N autres ») et l'adresse de la suite.
 */
import { comparerNaturel } from "./ordreNaturel";
import { RANG_DE_PROVENANCE, type Provenance } from "./provenance";

export const APPORTS_PAR_PAGE = 20;
export const NOMS_MONTRES = 12;

export type BlocDApport = "apporte" | "traite" | "herite";
export const BLOCS_D_APPORT: readonly BlocDApport[] = ["apporte", "traite", "herite"];

export interface ApportBrut {
  id: number;
  annee: number | null;
  /** Les couples de la fiche que l'article rapporte (méthode A) : V si l'un est validé, sinon L. */
  rapporte: { nombre: number; sigle: "V" | "L" } | null;
  /** Le sigle du lien de bibliography_entity_links vers la fiche, s'il y en a un. */
  traite: Provenance | null;
}

const ETABLIS: readonly Provenance[] = ["V", "N", "L", "B"];

export function blocDeLApport(a: ApportBrut): BlocDApport | null {
  if (a.rapporte && a.rapporte.nombre > 0) return "apporte";
  if (a.traite && ETABLIS.includes(a.traite)) return "traite";
  if (a.traite === "H") return "herite";
  return null;
}

const parAnnee = (a: { annee: number | null; id: number }, b: { annee: number | null; id: number }) =>
  (a.annee === null ? 1 : 0) - (b.annee === null ? 1 : 0) || (b.annee ?? 0) - (a.annee ?? 0) || a.id - b.id;

export function rangerApports<T extends ApportBrut>(articles: T[]): Array<T & { bloc: BlocDApport }> {
  const ranges = articles.map(a => ({ ...a, bloc: blocDeLApport(a) })).filter((a): a is T & { bloc: BlocDApport } => a.bloc !== null);
  return ranges.sort((a, b) => {
    const blocs = BLOCS_D_APPORT.indexOf(a.bloc) - BLOCS_D_APPORT.indexOf(b.bloc);
    if (blocs) return blocs;
    if (a.bloc === "apporte") return (b.rapporte?.nombre ?? 0) - (a.rapporte?.nombre ?? 0) || parAnnee(a, b);
    if (a.bloc === "traite") return RANG_DE_PROVENANCE.indexOf(a.traite!) - RANG_DE_PROVENANCE.indexOf(b.traite!) || parAnnee(a, b);
    return parAnnee(a, b);
  });
}

export interface EntiteRapportee {
  id: number;
  nom: string;
  adresse: string;
}

/** Les noms à montrer : par ordre naturel, 12 au plus ; « autres » compte le reste. */
export function resumerRapport(noms: Array<{ id: number; nom: string }>, type: "plante" | "molécule"): { entites: EntiteRapportee[]; autres: number } {
  const tries = [...noms].sort((a, b) => comparerNaturel(a.nom, b.nom) || a.id - b.id);
  const base = type === "plante" ? "/plantes/" : "/molecules/";
  return {
    entites: tries.slice(0, NOMS_MONTRES).map(n => ({ id: n.id, nom: n.nom, adresse: `${base}${n.id}` })),
    autres: Math.max(0, tries.length - NOMS_MONTRES),
  };
}

/** « et N autres » mène à l'article ; sur une fiche plante, au groupe de cette plante. */
export function adresseDeLaSuite(articleId: number, type: "plante" | "molecule", entiteId: number): string {
  return type === "plante" ? `/articles/${articleId}#plante-${entiteId}` : `/articles/${articleId}`;
}

/** Trois auteurs au plus (même règle que l'onglet « Littérature », lot L3). */
export function troisAuteurs(auteurs: string | null | undefined): string | null {
  const t = (auteurs ?? "").trim();
  if (!t) return null;
  const separateur = t.includes(";") ? /\s*;\s*/ : /\s*,\s*/;
  const noms = t.split(separateur).filter(n => n && n !== "et al.");
  if (noms.length === 0) return null;
  return noms.length > 3 ? `${noms.slice(0, 3).join(", ")} et al.` : noms.join(", ");
}
