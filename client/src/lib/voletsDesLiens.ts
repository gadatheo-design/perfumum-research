/**
 * Lot R1 : le volet « Pourquoi ce lien ? » et la carte d'un énoncé, un seul à la fois.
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

export interface DemandeCarte {
  id: number;
  retour: HTMLElement | null;
}

export interface EtatDesVolets {
  pourquoi: DemandePourquoi | null;
  carte: DemandeCarte | null;
}

let etat: EtatDesVolets = { pourquoi: null, carte: null };
const abonnes = new Set<() => void>();

function changer(suivant: EtatDesVolets) {
  etat = suivant;
  for (const f of abonnes) f();
}

/** Ouvre le volet « Pourquoi ce lien ? », à la place de ce qui était ouvert. */
export function ouvrirPourquoi(demande: DemandePourquoi): void {
  changer({ pourquoi: demande, carte: null });
}

/**
 * Ouvre la carte d'un énoncé (administration), à la place de ce qui était ouvert. Ouverte depuis le
 * volet, le focus reviendra au bouton qui avait ouvert le volet.
 */
export function ouvrirCarte(demande: DemandeCarte): void {
  const retour = demande.retour?.isConnected && !demande.retour.closest("[data-volet-des-liens]") ? demande.retour : (etat.pourquoi?.retour ?? demande.retour);
  changer({ pourquoi: null, carte: { ...demande, retour } });
}

/** Ferme ce qui est ouvert ; rend le bouton où remettre le focus. */
export function fermerLesVolets(): HTMLElement | null {
  const retour = etat.pourquoi?.retour ?? etat.carte?.retour ?? null;
  changer({ pourquoi: null, carte: null });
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
