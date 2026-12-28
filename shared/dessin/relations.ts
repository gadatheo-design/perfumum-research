/**
 * Lot X1 : assembler la spécification de l'explorateur (relations.sousGraphe), et la relire en
 * portrait. Des fonctions pures : la visibilité se décide avant, côté serveur.
 *
 *   - assemblerRelations : un groupe par catégorie ; le filtre (sigles, date) s'applique aux lignes,
 *     une marque sans ligne n'existe plus. Une catégorie hors de la sélection garde ses comptes et
 *     n'a pas de marque ;
 *   - rangerSecondSaut : un compte par objet atteint, jamais un réseau de nœuds reliés deux à deux ;
 *   - portraitDesRelations : la même plante, rangée par échelle. Le rendu « portrait » de
 *     l'explorateur se dessine d'ici : il ne peut pas contredire le graphe.
 */
import { comparerNaturel } from "../ordreNaturel";
import { RANG_DE_PROVENANCE, estEtabli, type Provenance } from "../provenance";
import { estChoisie } from "../exploration";
import { assemblerGroupe, temoinsDesLignes, type ArticlesConnus, type GroupeBrut, type LigneBrute } from "./assembler";
import { GROUPE_DES_ENONCES } from "./etat";
import type { Couronne, Groupe, GroupeDeRelations, LigneDessinee, MarqueDeRelation, ObjetDuSecondSaut, SecondSaut, SourceDuGroupe, SpecPortrait, SpecRelations } from "./spec";
import { cleDeMarque } from "./spec";
import { ECHELLES, nomDEchelle, type Echelle } from "./teintes";

/** Marques par groupe : 100 par défaut, 400 au plus. */
export const MARQUES_DE_RELATION_DEFAUT = 100;
export const MARQUES_DE_RELATION_MAX = 400;
/** Le second saut : 40 marques développées au plus, 400 objets rendus au plus. */
export const MARQUES_DEVELOPPEES_MAX = 40;
export const OBJETS_DU_SECOND_SAUT_MAX = 400;

export interface GroupeBrutDeRelations extends GroupeBrut {
  echelle: Echelle | null;
  temoins?: true;
  plafonne?: boolean;
  formes?: GroupeDeRelations["formes"];
  /** La source d'une ligne, quand le groupe se range par source (les molécules d'une plante). */
  sourceDeLaLigne?: (l: LigneBrute) => string;
}

export interface EntreeDesRelations {
  instantane: string;
  centre: SpecRelations["centre"];
  groupes: GroupeBrutDeRelations[];
  articles: ArticlesConnus;
  regles: SpecRelations["regles"];
  /** Les catégories choisies ; vide : toutes. */
  categories: string[];
  limite: number;
  offset: number;
  /** La ligne reste-t-elle dans la lecture (sigles, date) ? Une ligne calculée (D) n'y passe pas. */
  garder: (l: LigneBrute, groupe: string) => boolean;
}

/** Les groupes, leurs lignes filtrées. */
export function filtrerLesGroupes(groupes: GroupeBrutDeRelations[], garder: EntreeDesRelations["garder"]): GroupeBrutDeRelations[] {
  return groupes.map(g => (g.calculee ? g : { ...g, marques: g.marques.map(m => ({ ...m, lignes: m.lignes.filter(l => garder(l, g.cle)) })).filter(m => m.lignes.length) }));
}

export function assemblerRelations(e: EntreeDesRelations): SpecRelations {
  const limite = Math.min(MARQUES_DE_RELATION_MAX, Math.max(1, e.limite));
  const offset = Math.max(0, e.offset);
  const lignes: LigneDessinee[] = [];
  const groupes = filtrerLesGroupes(e.groupes, e.garder).map((gb): GroupeDeRelations => {
    const choisi = estChoisie(e.categories, gb.cle);
    const g = assemblerGroupe(gb, e.articles, lignes, choisi ? offset : 0, choisi ? limite : 0);
    return {
      ...g,
      nextOffset: choisi ? g.nextOffset : null,
      echelle: gb.echelle,
      choisi,
      plafonne: gb.plafonne ?? false,
      ...(gb.temoins ? { temoins: true as const } : {}),
      ...(gb.formes ? { formes: choisi ? gb.formes : { ...gb.formes, lues: [] } } : {}),
      ...(gb.sourceDeLaLigne ? { parSource: rangerParSource(gb, new Set(g.marques.map(m => m.cle))) } : {}),
    };
  });
  const quiTraitent = new Set(e.groupes.filter(g => g.temoins).map(g => g.cle));
  return {
    figure: "relations",
    version: 1,
    instantane: e.instantane,
    centre: e.centre,
    groupes,
    temoins: temoinsDesLignes(lignes, e.articles, quiTraitent),
    lignes,
    regles: e.regles,
  };
}

/** Les objets d'un groupe par source de leurs lignes : le total avant la pagination, les clés des marques servies. */
function rangerParSource(gb: GroupeBrutDeRelations, servies: ReadonlySet<string>): SourceDuGroupe[] {
  const par = new Map<string, Set<string>>();
  for (const m of gb.marques)
    for (const l of m.lignes) {
      const s = gb.sourceDeLaLigne!(l);
      if (!par.has(s)) par.set(s, new Set());
      par.get(s)!.add(m.cle ?? cleDeMarque(gb.cle, m.type, m.id));
    }
  return [...par].map(([source, cles]) => ({ source, total: cles.size, marques: [...cles].filter(c => servies.has(c)) })).sort((a, b) => b.total - a.total || comparerNaturel(a.source, b.source));
}

/** Ajoute à la spécification la page suivante d'une catégorie (« Afficher la suite »). */
export function ajouterUnePage(spec: SpecRelations, page: SpecRelations, cle: string): SpecRelations {
  const suite = page.groupes.find(g => g.cle === cle);
  if (!suite?.marques.length) return spec;
  const temoins = new Map(spec.temoins.map(t => [t.id, t]));
  for (const t of page.temoins) {
    const connu = temoins.get(t.id);
    temoins.set(t.id, connu ? { ...connu, marques: connu.marques + t.marques, traite: connu.traite ?? t.traite } : t);
  }
  return {
    ...spec,
    groupes: spec.groupes.map(g => (g.cle === cle ? { ...g, marques: [...g.marques, ...suite.marques], nextOffset: suite.nextOffset, ...(g.parSource ? { parSource: g.parSource.map(s => ({ ...s, marques: [...s.marques, ...(suite.parSource?.find(x => x.source === s.source)?.marques ?? [])] })) } : {}) } : g)),
    temoins: [...temoins.values()].sort((a, b) => (a.annee === null ? 1 : 0) - (b.annee === null ? 1 : 0) || (a.annee ?? 0) - (b.annee ?? 0) || a.id - b.id),
    lignes: [...spec.lignes, ...page.lignes.filter(l => l.groupe === cle)],
  };
}

// ——— Le second saut ———

export interface CheminDuSecondSaut {
  /** La clé de la marque du premier rang. */
  premier: string;
  siglePremier: Provenance;
  type: string;
  id: number;
  /** Le sigle le plus fort des lignes entre les deux objets. */
  sigle: Provenance;
}

const rang = (s: Provenance) => RANG_DE_PROVENANCE.indexOf(s);

/**
 * Un compte par objet atteint : n, le nombre d'objets du premier rang par lesquels on y arrive ; le
 * sigle le plus faible de chaque chemin, puis le meilleur chemin. Le compte porte sur toutes les
 * marques reçues ; `via` ne nomme que les marques développées.
 */
export function rangerSecondSaut(
  chemins: CheminDuSecondSaut[],
  noms: (type: string, id: number) => { nom: string; adresse: string | null },
  developpees: ReadonlySet<string>
): { total: number; objets: ObjetDuSecondSaut[] } {
  const parObjet = new Map<string, { type: string; id: number; par: Map<string, Provenance> }>();
  for (const c of chemins) {
    const cle = `${c.type}:${c.id}`;
    if (!parObjet.has(cle)) parObjet.set(cle, { type: c.type, id: c.id, par: new Map() });
    const par = parObjet.get(cle)!.par;
    const faible = rang(c.siglePremier) >= rang(c.sigle) ? c.siglePremier : c.sigle;
    const connu = par.get(c.premier);
    if (connu === undefined || rang(faible) < rang(connu)) par.set(c.premier, faible);
  }
  const ranges = [...parObjet.values()]
    .map(o => ({ type: o.type, id: o.id, par: o.par, n: o.par.size, ...noms(o.type, o.id) }))
    .sort((a, b) => b.n - a.n || comparerNaturel(a.nom, b.nom) || a.id - b.id);
  return {
    total: ranges.length,
    objets: ranges.slice(0, OBJETS_DU_SECOND_SAUT_MAX).map(o => ({
      type: o.type,
      id: o.id,
      nom: o.nom,
      adresse: o.adresse,
      via: [...o.par.keys()].filter(k => developpees.has(k)).map(cle => ({ cle })),
      n: o.n,
      sigle: [...o.par.values()].reduce((a, b) => (rang(b) < rang(a) ? b : a)),
    })),
  };
}

/** Les marques développées : les plus attestées, au plus quarante. */
export const marquesDeveloppees = <T>(marques: T[]): T[] => marques.slice(0, MARQUES_DEVELOPPEES_MAX);

/** Un lien proposé ou calculé sur le chemin : l'objet atteint n'est pas établi. */
export const estAtteintEtabli = (o: SecondSaut["objets"][number]): boolean => estEtabli(o.sigle);

// ——— La même plante, en portrait ———

/** La spécification d'une plante, rangée par échelle : les mêmes marques, les mêmes clés, les mêmes lignes. */
export function portraitDesRelations(spec: SpecRelations): SpecPortrait {
  if (spec.centre.type !== "plante") throw new Error("Seule une fiche plante a un portrait aux cinq échelles.");
  const quiTraitent = new Set(spec.groupes.filter(g => g.temoins).map(g => g.cle));
  const enonces = spec.groupes.find(g => g.cle === GROUPE_DES_ENONCES);
  const echelleDe = (m: MarqueDeRelation, g: GroupeDeRelations) => (m.echelle !== undefined ? m.echelle : g.echelle);
  const compter = (marques: MarqueDeRelation[]) => {
    const parSigle: Partial<Record<Provenance, number>> = {};
    for (const m of marques) parSigle[m.sigle] = (parSigle[m.sigle] ?? 0) + 1;
    return parSigle;
  };
  const couronnes: Couronne[] = ECHELLES.map(echelle => {
    const groupes: Groupe[] = spec.groupes.filter(g => g.echelle === echelle && !g.temoins && g.choisi);
    const siens = enonces?.choisi ? enonces.marques.filter(m => echelleDe(m, enonces) === echelle) : [];
    if (enonces && siens.length)
      groupes.push({ ...enonces, cle: `enonces:${echelle}`, total: siens.length, parSigle: compter(siens), marques: siens, offset: 0, nextOffset: null });
    const comptes = groupes.filter(g => g.genre === "marques" && !g.calculee);
    const total = comptes.reduce((t, g) => t + g.total, 0);
    const parSigle: Partial<Record<Provenance, number>> = {};
    for (const g of comptes) for (const [s, k] of Object.entries(g.parSigle)) parSigle[s as Provenance] = (parSigle[s as Provenance] ?? 0) + (k ?? 0);
    const absences = [...new Set(comptes.map(g => g.absence).filter(Boolean))];
    return {
      echelle,
      libelle: nomDEchelle(echelle),
      total,
      parSigle,
      groupes,
      lacune: total === 0 ? { phrase: comptes.length ? `${absences.join(", ") || "aucune marque à cette échelle"} dans cette sélection.` : "aucune catégorie de cette échelle n'est choisie." } : null,
      voile: [],
    };
  });
  const auBord = new Set(enonces?.marques.filter(m => echelleDe(m, enonces) === null).map(m => m.cle));
  const lignes = spec.lignes
    .filter(l => !auBord.has(l.marque))
    .map(l => (quiTraitent.has(l.groupe) ? { ...l, marque: "" } : l.groupe === GROUPE_DES_ENONCES ? { ...l, groupe: l.marque.split("|")[0] } : l));
  const cites = new Set(lignes.map(l => l.temoin));
  const { convention, couchesCalculees } = spec.regles;
  return {
    figure: "portrait",
    version: 1,
    instantane: spec.instantane,
    centre: { ...spec.centre, type: "plante" },
    couronnes,
    temoins: spec.temoins.filter(t => cites.has(t.id)),
    regles: { convention, disposition: "", couchesCalculees },
    lignes,
    ...(auBord.size ? { bord: { enonces: enonces!.marques.filter(m => auBord.has(m.cle)).map(m => ({ id: Number(m.id), cle: m.nom, sigle: m.sigle === "P" ? ("P" as const) : ("V" as const) })) } } : {}),
  };
}
