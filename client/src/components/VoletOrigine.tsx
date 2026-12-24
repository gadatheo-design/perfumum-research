/**
 * Lot R4 : le volet de la ligne d'origine d'une marque du portrait, pour un objet qui n'est pas dans
 * la vue relations (terroir, parfum, chimiotype, expérience…). Même composant et même place que
 * « Pourquoi ce lien ? » (un volet à la fois, Échap ferme, le focus revient) ; il montre ce que la
 * spécification de figure donne de la marque, par liste blanche, et n'appelle aucune procédure.
 */
import { useRef } from "react";
import { Link } from "wouter";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LegendeProvenance, SigleProvenance } from "@/components/SigleProvenance";
import type { DemandeOrigine } from "@/lib/voletsDesLiens";

function Contenu({ demande }: { demande: DemandeOrigine }) {
  const { marque, contexte, lignes } = demande;
  const sigles = [...new Set(lignes.map(l => l.provenance))];
  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>D'où vient-elle ?</SheetTitle>
        <SheetDescription data-volet-contexte>
          Ouvert depuis {contexte.fiche} : {contexte.groupe} → {marque.nom}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4 text-sm">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <SigleProvenance provenance={marque.sigle} avecStatut />
            {marque.adresse ? (
              <Link href={marque.adresse} className="font-medium text-primary hover:underline">
                {marque.nom}
              </Link>
            ) : (
              <span className="font-medium">{marque.nom}</span>
            )}
            <span className="text-xs text-muted-foreground">({marque.type})</span>
          </div>
          {contexte.regle && <p className="text-xs text-muted-foreground">{contexte.regle}</p>}
        </div>
        {marque.details.length > 0 && (
          <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs" data-details-origine>
            {marque.details.map(d => (
              <div key={`${d.cle}:${d.valeur}`} className="contents">
                <dt className="text-muted-foreground">{d.libelle}</dt>
                <dd className="break-words">{d.valeur}</dd>
              </div>
            ))}
          </dl>
        )}
        <section className="space-y-2">
          <h3 className="text-sm font-semibold">
            {lignes.length} ligne{lignes.length > 1 ? "s" : ""} de la base
          </h3>
          <ul className="space-y-2">
            {lignes.map(l => (
              <li key={`${l.table}:${l.ligne}`} className="rounded-md border p-2 space-y-1" data-ligne-origine={`${l.table}:${l.ligne}`}>
                <SigleProvenance provenance={l.provenance} avecStatut />
                {l.temoin && (
                  <p className="text-xs">
                    Témoin :{" "}
                    <Link href={l.temoin.adresse} className="text-primary hover:underline">
                      {l.temoin.titre}
                    </Link>
                    {l.temoin.annee !== null ? ` (${l.temoin.annee})` : " (sans date)"}
                  </p>
                )}
                <p className="text-[11px] text-muted-foreground">
                  origine : <span className="font-mono">{l.table}</span> · ligne <span className="font-mono">{l.ligne}</span>
                </p>
              </li>
            ))}
          </ul>
        </section>
      </div>
      {sigles.length > 0 && (
        <div className="border-t px-4 py-3">
          <p className="text-xs font-medium mb-1.5">Légende</p>
          <LegendeProvenance sigles={sigles} />
        </div>
      )}
    </>
  );
}

export function VoletOrigine({ demande, onFermer }: { demande: DemandeOrigine | null; onFermer: () => HTMLElement | null }) {
  const retour = useRef<HTMLElement | null>(null);
  if (demande) retour.current = demande.retour;
  return (
    <Sheet open={!!demande} onOpenChange={ouvert => (!ouvert ? onFermer() : undefined)}>
      <SheetContent
        side="right"
        data-volet-des-liens="origine"
        className="w-full sm:max-w-lg gap-0 p-0"
        onCloseAutoFocus={e => {
          e.preventDefault();
          if (retour.current?.isConnected) retour.current.focus();
        }}
      >
        {demande && <Contenu key={`${demande.marque.origine.table}:${demande.marque.origine.ligne}`} demande={demande} />}
      </SheetContent>
    </Sheet>
  );
}

export default VoletOrigine;
