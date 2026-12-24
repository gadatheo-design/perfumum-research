/**
 * Lot R4 : l'état de lecture d'une figure et ses trois commandes, côté client seulement (aucune
 * écriture).
 *
 *   - masquer / démasquer une marque, un groupe ou un témoin : il disparaît du dessin et des listes,
 *     aucun compte ne change ;
 *   - exclure du calcul / réinclure un témoin (un article), un sigle (toute une classe de provenance)
 *     ou une couche calculée : ses lignes ne soutiennent plus rien ; une marque qui garde une autre
 *     ligne reste, plus courte ; une marque qui n'en garde aucune devient « sans appui » et sort des
 *     totaux ;
 *   - réafficher : annule la dernière commande, et compare l'empreinte de la lecture d'avant la
 *     commande à celle d'après le rétablissement ; « tout réafficher » vide l'historique.
 *
 * Fonctions pures : un état est une donnée (tableaux triés), qui s'exporte avec le JSON.
 */
import { RANG_DE_PROVENANCE, STATUT_DE_PROVENANCE, type Provenance } from "../provenance";
import type { Couronne, Groupe, LigneDessinee, Marque, SpecPortrait, TemoinDuPortrait } from "./spec";
import type { Echelle } from "./teintes";
import { empreinteCourte } from "./svg";

export type CibleDeCommande =
  | { genre: "marque"; cle: string }
  | { genre: "groupe"; cle: string }
  | { genre: "temoin"; id: number }
  | { genre: "sigle"; sigle: Provenance }
  | { genre: "couche"; cle: string };

export type ActionDeCommande = "masquer" | "demasquer" | "exclure" | "reinclure";
export interface Commande {
  action: ActionDeCommande;
  cible: CibleDeCommande;
}

export interface EtatDeLecture {
  version: 1;
  masques: { marques: string[]; groupes: string[]; temoins: number[] };
  exclus: { temoins: number[]; sigles: Provenance[]; couches: string[] };
  /** Les commandes appliquées, chacune avec l'empreinte de la lecture d'avant elle. */
  historique: Array<{ commande: Commande; empreinte: string }>;
}

/** Les trois commandes, telles que la page « Lire une figure » les décrit. */
export const LES_TROIS_COMMANDES = [
  {
    nom: "Masquer, démasquer",
    cible: "une marque, un groupe ou un témoin",
    effet: "Il disparaît du dessin et des listes ; aucun compte ne change : les comptes disent combien sont masqués, et comptés.",
  },
  {
    nom: "Exclure du calcul, réinclure",
    cible: "un témoin (un article), un sigle (toute une classe de provenance : H, par exemple) ou une couche calculée",
    effet:
      "Ses lignes ne soutiennent plus rien. Une marque qui garde au moins une autre ligne reste, plus courte ; une marque qui n'en garde aucune devient « sans appui » et sort des totaux. Un panneau « après retrait » dit ce qui a changé et ce qui reste à chaque marque touchée.",
  },
  {
    nom: "Réafficher",
    cible: "la dernière commande",
    effet:
      "Elle est annulée ; la page compare l'empreinte de la lecture d'avant la commande à celle d'après le rétablissement et écrit si elle est identique. « Tout réafficher » revient à la première lecture et vide l'historique.",
  },
] as const;

export const PHRASE_DU_RETRAIT = "Retirer une source ne change aucune liste ; il change ce que cette page peut encore affirmer.";

/** L'état d'une première lecture : rien de masqué ; les couches calculées éteintes sont exclues. */
export function etatInitial(spec: SpecPortrait): EtatDeLecture {
  const couches = spec.couronnes.flatMap(c => c.groupes.filter(g => g.calculee && !g.allumee).map(g => g.cle));
  return { version: 1, masques: { marques: [], groupes: [], temoins: [] }, exclus: { temoins: [], sigles: [], couches: trier(couches) }, historique: [] };
}

function trier<T extends string | number>(liste: T[]): T[] {
  return [...new Set(liste)].sort((a, b) => (typeof a === "number" && typeof b === "number" ? a - b : String(a) < String(b) ? -1 : String(a) > String(b) ? 1 : 0));
}

const MASQUABLES = new Set(["marque", "groupe", "temoin"]);
const EXCLUABLES = new Set(["temoin", "sigle", "couche"]);

export function commandeValide(c: Commande): boolean {
  if (c.action === "masquer" || c.action === "demasquer") return MASQUABLES.has(c.cible.genre);
  return EXCLUABLES.has(c.cible.genre);
}

function inverse(c: Commande): Commande {
  const action: Record<ActionDeCommande, ActionDeCommande> = { masquer: "demasquer", demasquer: "masquer", exclure: "reinclure", reinclure: "exclure" };
  return { action: action[c.action], cible: c.cible };
}

/** Applique une commande sans toucher à l'historique ; rend null si elle ne change rien. */
function modifier(etat: EtatDeLecture, c: Commande): EtatDeLecture | null {
  if (!commandeValide(c)) return null;
  const ajoute = c.action === "masquer" || c.action === "exclure";
  const changer = <T extends string | number>(liste: T[], valeur: T): T[] | null => {
    const present = liste.includes(valeur);
    if (ajoute === present) return null;
    return trier(ajoute ? [...liste, valeur] : liste.filter(v => v !== valeur));
  };
  const m = { ...etat.masques };
  const x = { ...etat.exclus };
  const cible = c.cible;
  let r: unknown[] | null = null;
  if (c.action === "masquer" || c.action === "demasquer") {
    if (cible.genre === "marque") r = m.marques = changer(m.marques, cible.cle) ?? m.marques;
    if (cible.genre === "groupe") r = m.groupes = changer(m.groupes, cible.cle) ?? m.groupes;
    if (cible.genre === "temoin") r = m.temoins = changer(m.temoins, cible.id) ?? m.temoins;
  } else {
    if (cible.genre === "temoin") r = x.temoins = changer(x.temoins, cible.id) ?? x.temoins;
    if (cible.genre === "sigle") r = x.sigles = changer(x.sigles, cible.sigle) ?? x.sigles;
    if (cible.genre === "couche") r = x.couches = changer(x.couches, cible.cle) ?? x.couches;
  }
  const avant = JSON.stringify([etat.masques, etat.exclus]);
  if (!r || JSON.stringify([m, x]) === avant) return null;
  return { ...etat, masques: m, exclus: x };
}

/** Applique une commande ; l'historique garde l'empreinte de la lecture d'avant elle. */
export function appliquer(spec: SpecPortrait, etat: EtatDeLecture, commande: Commande): EtatDeLecture {
  const suivant = modifier(etat, commande);
  if (!suivant) return etat;
  return { ...suivant, historique: [...etat.historique, { commande, empreinte: empreinte(lire(spec, etat)) }] };
}

export interface Retablissement {
  etat: EtatDeLecture;
  /** null : rien à réafficher. */
  identique: boolean | null;
  empreinte: string;
}

/** Annule la dernière commande et compare l'empreinte rétablie à celle d'avant la commande. */
export function reafficher(spec: SpecPortrait, etat: EtatDeLecture): Retablissement {
  const derniere = etat.historique[etat.historique.length - 1];
  if (!derniere) return { etat, identique: null, empreinte: empreinte(lire(spec, etat)) };
  const defait = modifier(etat, inverse(derniere.commande)) ?? etat;
  const rendu: EtatDeLecture = { ...defait, historique: etat.historique.slice(0, -1) };
  const apres = empreinte(lire(spec, rendu));
  return { etat: rendu, identique: apres === derniere.empreinte, empreinte: apres };
}

/** Tout réafficher : la première lecture, historique vide. */
export const toutReafficher = (spec: SpecPortrait): EtatDeLecture => etatInitial(spec);

// ——— La lecture : ce que l'état laisse affirmer ———

export interface MarqueLue {
  marque: Marque;
  groupe: string;
  echelle: Echelle;
  lignes: LigneDessinee[];
  actives: LigneDessinee[];
  /** Les témoins de ses lignes actives. */
  temoins: number[];
  /** Le sigle le plus fort de ses lignes actives ; null sans appui. */
  sigle: Provenance | null;
  appui: boolean;
  masquee: boolean;
}

export interface GroupeLu {
  groupe: Groupe;
  /** Faux pour une couche calculée exclue (éteinte) : elle n'est ni dessinée ni comptée. */
  dessine: boolean;
  masque: boolean;
  marques: MarqueLue[];
  avecAppui: number;
  sansAppui: number;
  masquees: number;
  parSigle: Partial<Record<Provenance, number>>;
}

export interface CouronneLue {
  couronne: Couronne;
  echelle: Echelle;
  groupes: GroupeLu[];
  avecAppui: number;
  sansAppui: number;
  masquees: number;
  parSigle: Partial<Record<Provenance, number>>;
}

export interface TemoinLu {
  temoin: TemoinDuPortrait;
  actif: boolean;
  exclu: boolean;
  masque: boolean;
  /** Marques que ses lignes actives soutiennent. */
  marques: number;
}

export interface Lecture {
  couronnes: CouronneLue[];
  temoins: TemoinLu[];
  avecAppui: number;
  sansAppui: number;
  masquees: number;
}

export function plusFort(sigles: Provenance[]): Provenance | null {
  let r: Provenance | null = null;
  for (const s of sigles) if (r === null || RANG_DE_PROVENANCE.indexOf(s) < RANG_DE_PROVENANCE.indexOf(r)) r = s;
  return r;
}

export function lignesParMarque(spec: SpecPortrait): Map<string, LigneDessinee[]> {
  const m = new Map<string, LigneDessinee[]>();
  for (const l of spec.lignes) {
    if (!m.has(l.marque)) m.set(l.marque, []);
    m.get(l.marque)!.push(l);
  }
  return m;
}

export function lire(spec: SpecPortrait, etat: EtatDeLecture): Lecture {
  const exclT = new Set(etat.exclus.temoins);
  const exclS = new Set<string>(etat.exclus.sigles);
  const exclC = new Set(etat.exclus.couches);
  const masqM = new Set(etat.masques.marques);
  const masqG = new Set(etat.masques.groupes);
  const masqT = new Set(etat.masques.temoins);
  const actif = (l: LigneDessinee) => !exclS.has(l.provenance) && !(l.temoin !== null && exclT.has(l.temoin)) && !exclC.has(l.groupe);
  const parMarque = lignesParMarque(spec);

  const couronnes: CouronneLue[] = spec.couronnes.map(c => {
    const groupes: GroupeLu[] = c.groupes.map(g => {
      const dessine = !exclC.has(g.cle);
      const masque = masqG.has(g.cle);
      const marques: MarqueLue[] = g.marques.map(m => {
        const lignes = parMarque.get(m.cle) ?? [{ table: m.origine.table, ligne: m.origine.ligne, provenance: m.sigle, marque: m.cle, groupe: g.cle, temoin: null }];
        const actives = dessine ? lignes.filter(actif) : [];
        const temoins = [...new Set(actives.map(l => l.temoin).filter((t): t is number => t !== null))].sort((a, b) => a - b);
        const sigle = plusFort(actives.map(l => l.provenance));
        return { marque: m, groupe: g.cle, echelle: c.echelle, lignes, actives, temoins, sigle, appui: actives.length > 0, masquee: masque || masqM.has(m.cle) };
      });
      const parSigle: Partial<Record<Provenance, number>> = {};
      let avecAppui = 0;
      let sansAppui = 0;
      let masquees = 0;
      if (dessine)
        for (const ml of marques) {
          if (ml.masquee) masquees++;
          if (ml.appui && ml.sigle) {
            avecAppui++;
            parSigle[ml.sigle] = (parSigle[ml.sigle] ?? 0) + 1;
          } else sansAppui++;
        }
      return { groupe: g, dessine, masque, marques, avecAppui, sansAppui, masquees, parSigle };
    });
    const parSigle: Partial<Record<Provenance, number>> = {};
    for (const g of groupes) for (const [s, k] of Object.entries(g.parSigle)) parSigle[s as Provenance] = (parSigle[s as Provenance] ?? 0) + (k ?? 0);
    const somme = (f: (g: GroupeLu) => number) => groupes.reduce((t, g) => t + f(g), 0);
    return { couronne: c, echelle: c.echelle, groupes, avecAppui: somme(g => g.avecAppui), sansAppui: somme(g => g.sansAppui), masquees: somme(g => g.masquees), parSigle };
  });

  const parTemoin = new Map<number, LigneDessinee[]>();
  for (const l of spec.lignes) if (l.temoin !== null) (parTemoin.get(l.temoin) ?? parTemoin.set(l.temoin, []).get(l.temoin)!).push(l);
  const temoins: TemoinLu[] = spec.temoins.map(t => {
    const lignes = parTemoin.get(t.id) ?? [];
    const actives = lignes.filter(actif);
    const exclu = exclT.has(t.id);
    return {
      temoin: t,
      actif: !exclu && (lignes.length === 0 || actives.length > 0),
      exclu,
      masque: masqT.has(t.id),
      marques: new Set(actives.map(l => l.marque).filter(Boolean)).size,
    };
  });

  const somme = (f: (c: CouronneLue) => number) => couronnes.reduce((t, c) => t + f(c), 0);
  return { couronnes, temoins, avecAppui: somme(c => c.avecAppui), sansAppui: somme(c => c.sansAppui), masquees: somme(c => c.masquees) };
}

/**
 * L'empreinte d'une lecture : par couronne, les marques qui ont un appui et leur nombre de témoins ;
 * puis les témoins actifs. Masquer ne la change pas : aucun compte ne change.
 */
export function empreinte(lecture: Lecture): string {
  const parts = lecture.couronnes.map(
    c =>
      `${c.echelle}=${c.groupes
        .filter(g => g.dessine)
        .flatMap(g => g.marques.filter(m => m.appui).map(m => `${m.marque.cle}:${m.temoins.length}`))
        .sort()
        .join(",")}`
  );
  parts.push(`temoins=${lecture.temoins.filter(t => t.actif).map(t => t.temoin.id).sort((a, b) => a - b).join(",")}`);
  return parts.join("|");
}

export const empreinteAffichee = (lecture: Lecture): string => empreinteCourte(empreinte(lecture));

// ——— Après un retrait ———

export interface ResteDUneMarque {
  marque: Marque;
  echelle: Echelle;
  appui: boolean;
  /** Les témoins qui lui restent. */
  temoins: number[];
  /** Une ligne B qui lui reste, avec sa source ; `lotus` : même provenance que les lignes lues. */
  ligneB: { source: string | null; lotus: boolean } | null;
  /** Une odeur décrite pour cette molécule dans un catalogue importé. */
  odeurDecrite: boolean;
  /** Ce qui lui reste en mots, sans appui compris. */
  phrase: string;
}

export interface ApresRetrait {
  couronnes: Array<{ echelle: Echelle; avant: number; apres: number }>;
  touchees: ResteDUneMarque[];
  phrase: string;
}

const estLotus = (source: string | null) => !!source && /^lotus/i.test(source.trim());

/** Ce qu'un retrait a changé : par couronne, marques avec appui avant → après ; les marques touchées. */
export function apresRetrait(spec: SpecPortrait, avant: Lecture, apres: Lecture): ApresRetrait {
  const decrites = new Set<string>();
  for (const c of spec.couronnes) for (const g of c.groupes) if (g.genre === "liste" && g.cle === "odeur_decrite") for (const e of g.liste?.elements ?? []) decrites.add(String(e.id));
  const anciennes = new Map<string, MarqueLue>();
  for (const c of avant.couronnes) for (const g of c.groupes) for (const m of g.marques) anciennes.set(m.marque.cle, m);
  const touchees: ResteDUneMarque[] = [];
  for (const c of apres.couronnes)
    for (const g of c.groupes)
      for (const m of g.marques) {
        const a = anciennes.get(m.marque.cle);
        if (!a || m.actives.length >= a.actives.length) continue;
        const b = m.actives.find(l => l.provenance === "B");
        const source = b ? (m.marque.details.find(d => d.cle === "source")?.valeur ?? null) : null;
        const ligneB = b ? { source, lotus: estLotus(source) } : null;
        const odeurDecrite = m.marque.type === "molécule" && decrites.has(String(m.marque.id));
        const morceaux: string[] = [];
        if (m.temoins.length) morceaux.push(`${m.temoins.length} autre${m.temoins.length > 1 ? "s" : ""} témoin${m.temoins.length > 1 ? "s" : ""}`);
        const autres = m.actives.filter(l => l.provenance !== "B" && l.temoin === null);
        for (const s of [...new Set(autres.map(l => l.provenance))]) morceaux.push(`une ligne ${STATUT_DE_PROVENANCE[s]} (${s})`);
        if (ligneB)
          morceaux.push(
            ligneB.lotus
              ? `une ligne présente dans la base (B), source « ${ligneB.source} » : même provenance que les lignes lues, pas un appui indépendant`
              : `une ligne présente dans la base (B)${ligneB.source ? `, source « ${ligneB.source} »` : ", sans source"}`
          );
        if (odeurDecrite) morceaux.push("une odeur décrite dans un catalogue importé (pas une mesure sur la plante)");
        touchees.push({
          marque: m.marque,
          echelle: c.echelle,
          appui: m.appui,
          temoins: m.temoins,
          ligneB,
          odeurDecrite,
          phrase: m.appui ? `reste : ${morceaux.join(" ; ")}` : `sans appui${morceaux.length ? ` ; reste : ${morceaux.join(" ; ")}` : ""}`,
        });
      }
  touchees.sort((x, y) => Number(x.appui) - Number(y.appui) || (x.marque.nom < y.marque.nom ? -1 : x.marque.nom > y.marque.nom ? 1 : 0));
  return {
    couronnes: apres.couronnes.map((c, i) => ({ echelle: c.echelle, avant: avant.couronnes[i]?.avecAppui ?? 0, apres: c.avecAppui })),
    touchees,
    phrase: PHRASE_DU_RETRAIT,
  };
}
