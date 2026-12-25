/**
 * Lot R1 : le volet « Pourquoi ce lien ? » et la carte d'un énoncé, un seul à la fois. Lot R4 : le
 * volet de la ligne d'origine d'une marque du portrait, dans le même état.
 *
 * Un état partagé par toute l'application : un bouton demande l'ouverture, l'hôte
 * (client/src/components/VoletsDesLiens.tsx, monté une fois dans App.tsx) affiche ce qui est
 * demandé. En ouvrir un autre remplace le premier ; la carte d'un énoncé ouverte depuis le volet
 * le remplace aussi (pas de volets empilés : lots suivants). À la fermeture, le focus revient au
 * bouton qui a ouvert, s'il est encore dans la page.
 */
import { useSyncExternalStore } from "react";

export interface ObjetDuLien {
  type: string;
  id: number;
}

export interface DemandePourquoi {
  a: ObjetDuLien;
  b: ObjetDuLien;
  /** D'où le volet est ouvert : le libellé du groupe, et le nom de l'objet lié. */
  contexte: { groupe: string; objet: string | null };
  /** Le bouton qui a ouvert le volet : le focus y revient. */
  retour: HTMLElement | null;
}

/** Ce qu'un pont de la carte ouvre (lot X1). */
export interface Branche {
  type: string;
  id: number;
  nom: string;
  adresse: string;
}

export interface DemandeCarte {
  id: number;
  /** Lot X1 : ouverte depuis l'explorateur, une branche suivie garde la sélection et laisse une étape dans le fil. */
  surBranche?: (branche: Branche | null, enonce: { id: number; nom: string }) => void;
  retour: HTMLElement | null;
}

/**
 * Lot R4 : la ligne d'origine d'une marque du portrait dont l'objet n'est pas dans la vue relations
 * (terroir, parfum, chimiotype…). Le volet la montre telle que la spécification la donne, par liste
 * blanche : il n'appelle aucune procédure.
 */
export interface DemandeOrigine {
  /** Le nom de la fiche ouverte, et le libellé du groupe. */
  contexte: { fiche: string; groupe: string; regle: string };
  marque: {
    type: string;
    nom: string;
    adresse: string | null;
    sigle: string;
    details: Array<{ cle: string; libelle: string; valeur: string }>;
    origine: { table: string; ligne: string };
  };
  /** Les lignes de la marque (table jumelle), avec leurs témoins. */
  lignes: Array<{ table: string; ligne: string; provenance: string; temoin: { id: number; titre: string; annee: number | null; adresse: string } | null }>;
  retour: HTMLElement | null;
}

export interface EtatDesVolets {
  pourquoi: DemandePourquoi | null;
  carte: DemandeCarte | null;
  origine: DemandeOrigine | null;
}

let etat: EtatDesVolets = { pourquoi: null, carte: null, origine: null };
const abonnes = new Set<() => void>();

function changer(suivant: EtatDesVolets) {
  etat = suivant;
  for (const f of abonnes) f();
}

/** Ouvre le volet « Pourquoi ce lien ? », à la place de ce qui était ouvert. */
export function ouvrirPourquoi(demande: DemandePourquoi): void {
  changer({ pourquoi: demande, carte: null, origine: null });
}

/** Ouvre le volet de la ligne d'origine d'une marque (lot R4), à la place de ce qui était ouvert. */
export function ouvrirOrigine(demande: DemandeOrigine): void {
  changer({ pourquoi: null, carte: null, origine: demande });
}

/**
 * Ouvre la carte d'un énoncé, à la place de ce qui était ouvert. Ouverte depuis le
 * volet ou depuis une carte, le focus reviendra au bouton qui avait ouvert le premier.
 */
export function ouvrirCarte(demande: DemandeCarte): void {
  // Ouverte depuis le volet ou depuis une autre carte (un voisin) : le focus reviendra au bouton
  // qui avait ouvert le premier.
  const dedans = demande.retour?.closest("[data-volet-des-liens]");
  const retour = demande.retour?.isConnected && !dedans ? demande.retour : (etat.pourquoi?.retour ?? etat.carte?.retour ?? etat.origine?.retour ?? demande.retour);
  changer({ pourquoi: null, carte: { ...demande, retour }, origine: null });
}

/** Ferme ce qui est ouvert ; rend le bouton où remettre le focus. */
export function fermerLesVolets(): HTMLElement | null {
  const retour = etat.pourquoi?.retour ?? etat.carte?.retour ?? etat.origine?.retour ?? null;
  changer({ pourquoi: null, carte: null, origine: null });
  return retour;
}

export function useVoletsDesLiens(): EtatDesVolets {
  return useSyncExternalStore(
    f => {
      abonnes.add(f);
      return () => abonnes.delete(f);
    },
    () => etat,
    () => etat
  );
}
