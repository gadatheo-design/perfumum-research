/**
 * Lot X1 : les noms d'un objet. Chaque graphie s'écrit dans son sens (dir="auto"), avec la colonne où elle
 * se lit ; l'écriture est détectée et le mot le dit, la langue n'est donnée que si la colonne la dit.
 * Les formes du jeu local privé (site d'essai) ont leur bloc à part, sans compte commun ni adresse.
 */
import { useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { SigleProvenance } from "@/components/SigleProvenance";
import { LANGUE_NON_RENSEIGNEE, MENTION_DU_JEU_PRIVE, detecterEcriture, type Forme, type FormePrivee } from "@shared/formes";

const PREMIERES = 20;
export const adresseDeLaGraphie = (graphie: string) => `/explorer?graphie=${encodeURIComponent(graphie)}`;
/** exploration.chercher prend quatre-vingts caractères au plus. */
const cherchable = (graphie: string) => graphie.length <= 80;

export const Graphie = ({ texte }: { texte: string }) => (
  <bdi dir="auto" className="font-medium" data-graphie>
    {texte}
  </bdi>
);

export function FormesRelevees({ formes }: { formes: { total: number; lues: Forme[] } }) {
  const [tout, setTout] = useState(false);
  const montrees = tout ? formes.lues : formes.lues.slice(0, PREMIERES);
  return (
    <div className="space-y-1" data-formes-relevees>
      <ul className="divide-y text-sm">
        {montrees.map((f, i) => (
          <li key={i} className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-forme={f.ecriture}>
            <Graphie texte={f.graphie} />
            <span className="text-xs text-muted-foreground">
              écriture {f.ecriture} (détectée) · langue : {f.langue} · {f.source} · {f.statut}
            </span>
            <span className="ml-auto flex flex-wrap gap-3 text-xs">
              {f.passage?.adresse && (
                <Link href={f.passage.adresse} className="text-primary hover:underline">
                  voir le passage
                </Link>
              )}
              {cherchable(f.graphie) && (
                <Link href={adresseDeLaGraphie(f.graphie)} className="text-primary hover:underline" data-chercher-cette-graphie>
                  chercher cette graphie
                </Link>
              )}
            </span>
          </li>
        ))}
      </ul>
      {montrees.length < formes.lues.length ? (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setTout(true)}>
          Tout afficher ({formes.lues.length})
        </Button>
      ) : (
        formes.total > formes.lues.length && <p className="text-xs text-muted-foreground">Les {formes.lues.length} premières graphies sur {formes.total}.</p>
      )}
    </div>
  );
}

/** Le jeu local privé : proposé (P) quoi qu'il en dise, son statut et sa source écrits tels quels. */
export function FormesPrivees({ formes, total = formes.length }: { formes: FormePrivee[]; total?: number }) {
  if (!formes.length) return null;
  return (
    <section className="rounded-md border border-dashed p-3 space-y-1 text-sm" aria-label={MENTION_DU_JEU_PRIVE} data-jeu-local-prive>
      <h3 className="text-sm font-semibold">
        {MENTION_DU_JEU_PRIVE} · {total}
      </h3>
      <p className="text-xs text-muted-foreground">Lues dans un fichier de ce site d'essai, hors de la base et de tout compte.</p>
      <ul className="divide-y">
        {formes.map((f, i) => (
          <li key={i} className="py-1 space-y-0.5">
            <p className="flex flex-wrap items-center gap-x-2">
              <SigleProvenance provenance="P" /> <Graphie texte={f.graphie} />
              {f.translitteration && <span className="text-xs">{f.translitteration}</span>}
              <span className="text-xs text-muted-foreground">
                écriture {f.ecriture ?? `${detecterEcriture(f.graphie)} (détectée)`} · langue : {f.langue ?? LANGUE_NON_RENSEIGNEE} · statut écrit : {f.statut}
              </span>
            </p>
            {f.sens && <p className="text-xs">Sens : {f.sens}</p>}
            {f.traduction?.texte && (
              <p className="text-xs">
                Traduction : <bdi dir="auto">{f.traduction.texte}</bdi>
                {` (${[f.traduction.auteur ?? "sans auteur écrit", f.traduction.statut].filter(Boolean).join(", ")})`}
              </p>
            )}
            <p className="text-xs text-muted-foreground">Source : {[f.source?.type, f.source?.reference, f.source?.lieu, f.source?.periode].filter(Boolean).join(", ") || "non écrite"}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
