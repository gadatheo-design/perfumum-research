/**
 * Lot R4 : assembler une spécification de portrait à partir de lignes lues (le serveur) ou écrites
 * (l'exemple de la page « Lire une figure », les tests). Une fonction pure : elle range, compte et
 * découpe en pages ; elle ne filtre rien (la visibilité se décide avant, côté serveur).
 *
 * Une marque prend le sigle le plus fort de ses lignes ; ses témoins sont les articles de ses
 * lignes. Les marques d'un groupe sont rangées par nombre de témoins décroissant, puis par nom
 * (ordre naturel), puis par identifiant ; 1 000 au plus par page.
 */
import { STATUT_DE_PROVENANCE, estEtabli, type Provenance } from "../provenance";
import { comparerNaturel } from "../ordreNaturel";
import { plusFort } from "./etat";
import { cleDeMarque, type Couronne, type DetailDeMarque, type Groupe, type LigneDessinee, type ListeDuGroupe, type Marque, type SpecPortrait, type TemoinDuPortrait } from "./spec";
import type { Echelle } from "./teintes";

export const MARQUES_PAR_PAGE = 1000;

export interface LigneBrute {
  table: string;
  ligne: string;
  provenance: Provenance;
  temoin: number | null;
}

export interface MarqueBrute {
  type: string;
  id: number | string;
  nom: string;
  adresse: string | null;
  details: DetailDeMarque[];
  dansLaVue: boolean;
  lignes: LigneBrute[];
}

export interface GroupeBrut {
  cle: string;
  libelle: string;
  regle: string;
  absence: string;
  genre: "marques" | "liste";
  marques: MarqueBrute[];
  calculee?: boolean;
  /** Pour une couche calculée : la phrase, selon son total. */
  mention?: (total: number) => string;
  liste?: ListeDuGroupe;
}

export interface CouronneBrute {
  echelle: Echelle;
  libelle: string;
  groupes: GroupeBrut[];
  voile: string[];
}

export interface EntreeDAssemblage {
  instantane: string;
  centre: SpecPortrait["centre"];
  couronnes: CouronneBrute[];
  /** Les articles connus : titre, année, revue (ceux qui ne sont pas là ne deviennent pas témoins). */
  articles: Map<number, { annee: number | null; titre: string; revue: string | null }>;
  /** Les liens « traite de » vers la fiche ouverte. */
  traites: Array<LigneBrute & { temoin: number }>;
  regles: SpecPortrait["regles"];
  /** Une page d'un groupe : les autres commencent à 0. */
  page?: { groupe: string; offset: number };
  parPage?: number;
  bord?: SpecPortrait["bord"];
}

const TITRE_MAX = 60;
const couperTitre = (t: string) => ([...t].length <= TITRE_MAX ? t : `${[...t].slice(0, TITRE_MAX - 1).join("").trimEnd()}…`);

export function assemblerPortrait(e: EntreeDAssemblage): SpecPortrait {
  const parPage = e.parPage ?? MARQUES_PAR_PAGE;
  const lignes: LigneDessinee[] = [];
  const couronnes: Couronne[] = e.couronnes.map(cb => {
    const groupes: Groupe[] = cb.groupes.map(gb => {
      const toutes = gb.marques
        .filter(mb => mb.lignes.length)
        .map(mb => {
          const sigle = plusFort(mb.lignes.map(l => l.provenance)) as Provenance;
          const temoins = [...new Set(mb.lignes.map(l => l.temoin).filter((t): t is number => t !== null && e.articles.has(t)))].sort((a, b) => a - b);
          const forte = mb.lignes.find(l => l.provenance === sigle)!;
          const marque: Marque = {
            cle: cleDeMarque(gb.cle, mb.type, mb.id),
            type: mb.type,
            id: mb.id,
            nom: mb.nom,
            adresse: mb.adresse,
            sigle,
            statut: STATUT_DE_PROVENANCE[sigle],
            etabli: estEtabli(sigle),
            preuves: temoins.length,
            temoins,
            origine: { table: forte.table, ligne: forte.ligne },
            details: mb.details,
            dansLaVue: mb.dansLaVue,
          };
          return { marque, brute: mb };
        });
      toutes.sort((a, b) => b.marque.temoins.length - a.marque.temoins.length || comparerNaturel(a.marque.nom, b.marque.nom) || String(a.marque.id).localeCompare(String(b.marque.id), "fr", { numeric: true }));
      const parSigle: Partial<Record<Provenance, number>> = {};
      for (const { marque } of toutes) parSigle[marque.sigle] = (parSigle[marque.sigle] ?? 0) + 1;
      const offset = e.page && e.page.groupe === gb.cle ? Math.max(0, e.page.offset) : 0;
      const page = toutes.slice(offset, offset + parPage);
      for (const { marque, brute } of page)
        for (const l of brute.lignes) lignes.push({ table: l.table, ligne: l.ligne, provenance: l.provenance, marque: marque.cle, groupe: gb.cle, temoin: l.temoin !== null && e.articles.has(l.temoin) ? l.temoin : null });
      const g: Groupe = {
        cle: gb.cle,
        libelle: gb.libelle,
        regle: gb.regle,
        genre: gb.genre,
        absence: gb.absence,
        total: toutes.length,
        parSigle,
        marques: page.map(x => x.marque),
        offset,
        nextOffset: offset + parPage < toutes.length ? offset + parPage : null,
      };
      if (gb.calculee) {
        g.calculee = true;
        g.allumee = false;
        if (gb.mention) g.mention = gb.mention(toutes.length);
      }
      if (gb.liste) g.liste = gb.liste;
      return g;
    });
    const comptees = groupes.filter(g => g.genre === "marques" && !g.calculee);
    const parSigle: Partial<Record<Provenance, number>> = {};
    for (const g of comptees) for (const [s, k] of Object.entries(g.parSigle)) parSigle[s as Provenance] = (parSigle[s as Provenance] ?? 0) + (k ?? 0);
    const total = comptees.reduce((t, g) => t + g.total, 0);
    const absences = groupes.filter(g => g.genre === "marques" && !g.calculee).map(g => g.absence);
    return {
      echelle: cb.echelle,
      libelle: cb.libelle,
      total,
      parSigle,
      groupes,
      lacune: total === 0 ? { phrase: `${[...new Set(absences.filter(Boolean))].join(", ") || "aucune marque à cette échelle"}.` } : null,
      voile: cb.voile,
    };
  });

  for (const t of e.traites) if (e.articles.has(t.temoin)) lignes.push({ table: t.table, ligne: t.ligne, provenance: t.provenance, marque: "", groupe: "traite_de:entrant:article", temoin: t.temoin });

  const parTemoin = new Map<number, Set<string>>();
  const traites = new Map<number, Provenance>();
  for (const l of lignes) {
    if (l.temoin === null) continue;
    if (!parTemoin.has(l.temoin)) parTemoin.set(l.temoin, new Set());
    if (l.marque) parTemoin.get(l.temoin)!.add(l.marque);
    else traites.set(l.temoin, plusFort([l.provenance, ...(traites.has(l.temoin) ? [traites.get(l.temoin)!] : [])])!);
  }
  const temoins: TemoinDuPortrait[] = [...parTemoin.entries()].map(([id, marques]) => {
    const a = e.articles.get(id)!;
    return { id, annee: a.annee, titre: couperTitre(a.titre), revue: a.revue, adresse: `/articles/${id}`, marques: marques.size, traite: traites.get(id) ?? null };
  });
  temoins.sort((a, b) => (a.annee === null ? 1 : 0) - (b.annee === null ? 1 : 0) || (a.annee ?? 0) - (b.annee ?? 0) || a.id - b.id);

  const spec: SpecPortrait = { figure: "portrait", version: 1, instantane: e.instantane, centre: e.centre, couronnes, temoins, regles: e.regles, lignes };
  if (e.bord) spec.bord = e.bord;
  return spec;
}
