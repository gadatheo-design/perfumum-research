/**
 * Lot R1, partie 3 : la page d'un article (/articles/:id), une fiche de bibliography_entries.
 *
 * Fonctions lues par le serveur (articles.page) et par le client (ArticlePage) : la composition
 * rapportée groupée par plante et coupée en pages de 500 couples, le rang des autres articles
 * qui rapportent les mêmes couples (calculés, D), le titre du fil d'Ariane, l'adresse sûre.
 */
import { comparerNaturel } from "./ordreNaturel";

/** Au plus tant de couples par page de la composition rapportée ; puis « afficher la suite ». */
export const COUPLES_PAR_PAGE = 500;
/** Au plus tant d'autres articles qui rapportent les mêmes couples. */
export const AUTRES_ARTICLES_MAX = 10;
/** Le titre d'un article, dans le fil d'Ariane, est coupé à tant de caractères. */
export const TITRE_DU_FIL_MAX = 60;

export function couperTitre(titre: string | null | undefined, max = TITRE_DU_FIL_MAX): string {
  const t = (titre ?? "").replace(/\s+/g, " ").trim();
  if (!t) return "Article";
  return t.length > max ? `${t.slice(0, max - 1)}…` : t;
}

/** L'adresse d'une fiche : http ou https seulement, jamais « javascript: » ni autre chose. */
export function adresseSure(url: string | null | undefined): string | null {
  const t = (url ?? "").trim();
  return /^https?:\/\/[^\s]+$/i.test(t) ? t : null;
}

export interface CoupleDeLArticle {
  plante: { id: number; nom: string; nomLatin: string | null };
  molecule: { id: number; nom: string };
  /** Vrai si le lien de littérature est validé (V) ; sinon il est lu dans une source (L). */
  valide: boolean;
}

export interface MoleculeDuGroupe {
  id: number;
  nom: string;
  adresse: string;
  sigle: "V" | "L";
}

export interface GroupeDePlante {
  plante: { id: number; nom: string; nomLatin: string | null; adresse: string; ancre: string };
  /** Le nombre de couples de cette plante dans l'article (toutes pages). */
  total: number;
  molecules: MoleculeDuGroupe[];
}

/** Les couples d'un article, groupés par plante : le plus de couples d'abord, puis par nom ; les molécules par nom. */
export function grouperCouplesParPlante(couples: CoupleDeLArticle[]): GroupeDePlante[] {
  const parPlante = new Map<number, GroupeDePlante>();
  for (const c of couples) {
    let g = parPlante.get(c.plante.id);
    if (!g) {
      g = {
        plante: { ...c.plante, adresse: `/plantes/${c.plante.id}`, ancre: `plante-${c.plante.id}` },
        total: 0,
        molecules: [],
      };
      parPlante.set(c.plante.id, g);
    }
    if (g.molecules.some(m => m.id === c.molecule.id)) {
      // Un même couple vu deux fois : le plus fort reste.
      if (c.valide) g.molecules = g.molecules.map(m => (m.id === c.molecule.id ? { ...m, sigle: "V" } : m));
      continue;
    }
    g.molecules.push({ id: c.molecule.id, nom: c.molecule.nom, adresse: `/molecules/${c.molecule.id}`, sigle: c.valide ? "V" : "L" });
    g.total++;
  }
  const groupes = [...parPlante.values()];
  for (const g of groupes) g.molecules.sort((a, b) => comparerNaturel(a.nom, b.nom) || a.id - b.id);
  return groupes.sort(
    (a, b) => b.total - a.total || comparerNaturel(a.plante.nom, b.plante.nom) || comparerNaturel(a.plante.nomLatin, b.plante.nomLatin) || a.plante.id - b.plante.id
  );
}

/** Une page de la composition : les couples [offset, offset + limite), regroupés ; chaque groupe garde son total. */
export function pageDeComposition(
  groupes: GroupeDePlante[],
  offset: number,
  limite = COUPLES_PAR_PAGE
): { groupes: GroupeDePlante[]; nextOffset: number | null } {
  const debut = Math.max(0, Math.trunc(offset));
  const fin = debut + Math.max(1, Math.trunc(limite));
  const sortie: GroupeDePlante[] = [];
  let rang = 0;
  for (const g of groupes) {
    const premier = rang;
    rang += g.molecules.length;
    if (rang <= debut || premier >= fin) continue;
    sortie.push({ ...g, molecules: g.molecules.slice(Math.max(0, debut - premier), fin - premier) });
  }
  return { groupes: sortie, nextOffset: fin < rang ? fin : null };
}

/** Les autres articles : par couples communs, puis par année (la plus récente d'abord, sans année à la fin), puis par identifiant. */
export function rangerAutresArticles<T extends { id: number; communs: number; annee: number | null }>(lignes: T[]): T[] {
  return [...lignes].sort(
    (a, b) =>
      b.communs - a.communs ||
      (a.annee === null ? 1 : 0) - (b.annee === null ? 1 : 0) ||
      (b.annee ?? 0) - (a.annee ?? 0) ||
      a.id - b.id
  );
}
