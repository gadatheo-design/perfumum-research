/**
 * Lot X1 : le fil d'enquête de cet onglet (sessionStorage). Rien ne part au serveur. Sans
 * sessionStorage (navigation privée stricte), le fil vit le temps de la page.
 */
import { useSyncExternalStore } from "react";
import { CLE_DE_L_ENQUETE, enJson, enqueteVide, lireEnquete, type Enquete } from "@shared/enquete";

let enquete: Enquete | null = null;
const abonnes = new Set<() => void>();

export function lireLEnquete(): Enquete {
  if (!enquete) {
    let garde: string | null = null;
    try {
      garde = sessionStorage.getItem(CLE_DE_L_ENQUETE);
    } catch {
      /* stockage refusé */
    }
    enquete = (garde && lireEnquete(garde)) || enqueteVide();
  }
  return enquete;
}

export function changerLEnquete(changer: (e: Enquete) => Enquete): void {
  const avant = lireLEnquete();
  const apres = changer(avant);
  if (apres === avant) return;
  enquete = apres;
  try {
    if (apres.etapes.length || apres.epingles.length) sessionStorage.setItem(CLE_DE_L_ENQUETE, enJson(apres));
    else sessionStorage.removeItem(CLE_DE_L_ENQUETE);
  } catch {
    /* stockage refusé ou plein */
  }
  for (const f of abonnes) f();
}

export function useEnquete(): Enquete {
  return useSyncExternalStore(f => {
    abonnes.add(f);
    return () => abonnes.delete(f);
  }, lireLEnquete);
}
