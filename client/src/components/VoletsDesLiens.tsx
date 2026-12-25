/**
 * Lot R1 : l'hôte des volets qui se déplient, monté une fois dans App.tsx.
 *
 * Il affiche ce que demande l'état partagé (client/src/lib/voletsDesLiens.ts) : le volet
 * « Pourquoi ce lien ? », la carte d'un énoncé (administration), ou la ligne d'origine d'une marque
 * du portrait (lot R4). Un seul à la fois ; une
 * navigation ferme ce qui est ouvert. Fermé, il ne rend rien et n'appelle aucune procédure.
 */
import { useEffect, useRef } from "react";
import { useLocation } from "wouter";
import { CarteEnonce } from "@/components/CarteEnonce";
import { VoletPourquoi } from "@/components/PourquoiCeLien";
import { VoletOrigine } from "@/components/VoletOrigine";
import { fermerLesVolets, useVoletsDesLiens } from "@/lib/voletsDesLiens";

export function VoletsDesLiens() {
  const { pourquoi, carte, origine } = useVoletsDesLiens();
  const [location] = useLocation();
  const premiere = useRef(true);
  useEffect(() => {
    // Un lien suivi depuis un volet mène à une autre page : le volet se ferme.
    if (premiere.current) {
      premiere.current = false;
      return;
    }
    fermerLesVolets();
  }, [location]);
  return (
    <>
      <VoletPourquoi demande={pourquoi} onFermer={fermerLesVolets} />
      <CarteEnonce demande={carte} onFermer={fermerLesVolets} />
      <VoletOrigine demande={origine} onFermer={fermerLesVolets} />
    </>
  );
}

export default VoletsDesLiens;
