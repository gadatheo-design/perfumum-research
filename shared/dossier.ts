/**
 * Lot X1, parcours 2 : le dossier d'une fiche plante. La lecture de l'explorateur (lireRelations), la même
 * que celle de la liste et du graphe, rangée par niveau : le taxon ou les matières, les préparations par
 * catégorie, les molécules par source de ligne, les articles, les énoncés, puis les noms.
 *
 * Rien n'est lu ni compté ailleurs : chaque total est celui du groupe. Rien n'est additionné entre deux
 * fiches ; « aussi sur le taxon » est une trace, pas un lien. Le dossier ne montre que des énoncés publics,
 * même à l'administration.
 */
import { GROUPE_DES_NOMS } from "./categories";
import { GROUPE_DES_ENONCES, type GroupeDeRelationsLu, type MarqueLue } from "./dessin/etat";
import type { MarqueDeRelation } from "./dessin/spec";
import { comparerNaturel } from "./ordreNaturel";

export const SANS_SOURCE = "sans source écrite";
export const NOTICE_SEULE = "notice de la littérature seulement, sans ligne de composition";
export const SANS_CATEGORIE = "sans catégorie";

export interface SousListe {
  titre: string;
  total: number;
  /** Vrai quand toutes les marques du groupe ne sont pas chargées : le total est un minimum. */
  auMoins: boolean;
  marques: MarqueLue[];
  aussiSurLeTaxon: number;
}
export interface GroupeDuDossier {
  cle: string;
  libelle: string;
  regle: string;
  absence: string;
  total: number;
  auMoins: boolean;
  aussiSurLeTaxon: number;
  sousListes: SousListe[];
  nextOffset: number | null;
}
export interface NiveauDuDossier {
  cle: "taxon" | "préparations" | "molécules" | "articles" | "énoncés";
  titre: string;
  groupes: GroupeDuDossier[];
}
export interface Dossier {
  niveaux: NiveauDuDossier[];
  noms: GroupeDeRelationsLu | null;
  /** Les fiches peut-être équivalentes (calculé, D) : seulement quand la couche est allumée. */
  equivalentes: GroupeDuDossier | null;
  /** Ce que le dossier ne range pas (terroirs, recettes…) : la liste le montre. */
  ailleurs: Array<{ cle: string; libelle: string; total: number }>;
}

const detail = (m: MarqueDeRelation, cle: string) => m.details.find(d => d.cle === cle)?.valeur;

const PREPARATIONS = "issue_de:entrant:matière";
const MOLECULES = "contient:sortant:molécule";
const EQUIVALENTES = "fiches_equivalentes";
const NIVEAUX: ReadonlyArray<{ cle: NiveauDuDossier["cle"]; titre: string; groupes: readonly string[]; par?: (m: MarqueLue) => string }> = [
  { cle: "taxon", titre: "Le taxon et ses matières", groupes: ["matiere_de:sortant:plante", "variete_de:sortant:plante", "matiere_de:entrant:plante", "variete_de:entrant:plante"] },
  { cle: "préparations", titre: "Les préparations, par catégorie", groupes: [PREPARATIONS], par: m => detail(m.marque, "categorie") ?? SANS_CATEGORIE },
  {
    cle: "molécules",
    titre: "Les molécules, par source de ligne",
    groupes: [MOLECULES],
    // La colonne source de la ligne de composition, telle qu'écrite ; une notice seule est à part.
    par: m => (m.lignes.some(l => l.table === "plant_molecules") ? (detail(m.marque, "source") ?? SANS_SOURCE) : NOTICE_SEULE),
  },
  { cle: "articles", titre: "Les articles", groupes: ["traite_de:entrant:article"] },
  { cle: "énoncés", titre: "Les énoncés publics", groupes: [GROUPE_DES_ENONCES] },
];

const traces = (l: MarqueLue[]) => l.filter(m => m.marque.aussiSurLeTaxon).length;

function ranger(g: GroupeDeRelationsLu, par?: (m: MarqueLue) => string): GroupeDuDossier {
  const { cle, libelle, regle, absence, nextOffset } = g.groupe;
  const enonces = cle === GROUPE_DES_ENONCES;
  const marques = enonces ? g.marques.filter(m => !m.marque.prive) : g.marques;
  const auMoins = nextOffset !== null;
  const paquets = new Map<string, MarqueLue[]>();
  for (const m of marques) {
    const titre = par?.(m) ?? "";
    (paquets.get(titre) ?? paquets.set(titre, []).get(titre)!).push(m);
  }
  const sousListes = [...paquets]
    .map(([titre, l]): SousListe => ({ titre, total: l.length, auMoins, marques: l, aussiSurLeTaxon: traces(l) }))
    .sort((a, b) => b.total - a.total || comparerNaturel(a.titre, b.titre));
  // Un énoncé non public n'est pas compté : le total est alors celui des marques lues.
  const ecartes = marques.length !== g.marques.length;
  return { cle, libelle, regle, absence, total: ecartes ? marques.length : g.groupe.total, auMoins: ecartes && auMoins, aussiSurLeTaxon: traces(marques), sousListes, nextOffset };
}

export function rangerLeDossier(groupes: GroupeDeRelationsLu[]): Dossier {
  const montres = groupes.filter(g => g.groupe.choisi && g.dessine);
  const parCle = new Map(montres.map(g => [g.groupe.cle, g]));
  const ranges = new Set<string>([...NIVEAUX.flatMap(n => n.groupes), GROUPE_DES_NOMS, EQUIVALENTES]);
  return {
    niveaux: NIVEAUX.map(n => ({ cle: n.cle, titre: n.titre, groupes: n.groupes.flatMap(cle => (parCle.has(cle) ? [ranger(parCle.get(cle)!, n.par)] : [])) })),
    noms: parCle.get(GROUPE_DES_NOMS) ?? null,
    equivalentes: parCle.has(EQUIVALENTES) ? ranger(parCle.get(EQUIVALENTES)!) : null,
    ailleurs: montres
      .filter(g => !ranges.has(g.groupe.cle))
      .map(g => ({ cle: g.groupe.cle, libelle: g.groupe.libelle, total: g.groupe.genre === "liste" ? (g.groupe.liste?.total ?? 0) : g.groupe.total }))
      .filter(g => g.total > 0),
  };
}
