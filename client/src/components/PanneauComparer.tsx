/**
 * Lot X1 : « Comparer », dans l'explorateur. Deux fiches (plante, molécule, article, énoncé), une relation
 * qu'elles ont en commun, et un objet suivi qui reste affiché avec son état de chaque côté, même quand il sort
 * de ce que les deux fiches partagent. Tout compte vient du serveur (exploration.comparer), avant tout
 * plafond ; la paire, la relation et l'objet suivi vivent dans l'adresse.
 */
import { useState } from "react";
import { keepPreviousData } from "@tanstack/react-query";
import { Loader2, Scale, X } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { UNITE, type ComparaisonRendue, type CoteCompare, type EtatDUnCote } from "@shared/comparer";
import { relationsComparables, type Comparaison, type Reference, type TypeComparable } from "@shared/exploration";
import { useEnquete } from "@/lib/enquete";
import { libelleDUnObjet, niveauDUnePlante } from "@shared/objets";
import { PROVENANCES, type Provenance } from "@shared/provenance";

/** Objets partagés montrés d'abord. */
const PREMIERS = 20;

interface Ouvrable {
  type: string;
  id: number | string;
  nom: string;
  adresse: string | null;
}

export interface ProprietesDuPanneau {
  comparaison: Comparaison;
  sigles: Provenance[];
  /** La date choisie dans l'explorateur, que la comparaison n'applique pas. */
  depuis: string | null;
  /** La fiche ouverte, si elle se compare à b et qu'elle n'est pas de la paire. */
  autreFiche: Reference | null;
  changer: (c: Comparaison | null, nouveauPas?: boolean) => void;
  ouvrir: (o: Ouvrable) => void;
}

/** La comparaison affichée, et celle d'avant : c'est elle qui permet de dire ce qui a changé. */
function useAvant(comparaison: Comparaison, sigles: Provenance[]) {
  const { a, b, relation } = comparaison;
  const demande = { a, b, relation, sigles };
  const cle = JSON.stringify(demande);
  const [vue, setVue] = useState<{ cle: string; demande: typeof demande; avant: typeof demande | null }>({ cle, demande, avant: null });
  if (vue.cle === cle) return vue.avant;
  setVue({ cle, demande, avant: vue.demande });
  return vue.demande;
}

export function PanneauComparer({ comparaison, sigles, depuis, autreFiche, changer, ouvrir }: ProprietesDuPanneau) {
  const { a, b, relation, suivi } = comparaison;
  const avant = useAvant(comparaison, sigles);
  const [remplacer, setRemplacer] = useState(false);
  const lue = trpc.exploration.comparer.useQuery({ a: fiche(a), b: fiche(b), relation, suivi: suivi as never, sigles, avant: avant && { ...avant, a: fiche(avant.a), b: fiche(avant.b) } }, { retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false, placeholderData: keepPreviousData });
  const relations = relationsComparables(a.type, b.type);
  /** Une autre fiche d'un côté : la relation reste si les deux l'ont encore ; l'objet suivi aussi. */
  const avec = (paire: { a: Reference; b: Reference }): Comparaison => {
    const permises = relationsComparables(paire.a.type, paire.b.type);
    return { ...paire, relation: permises.includes(relation) ? relation : permises[0], suivi: suivi && (permises as string[]).includes(suivi.type) ? suivi : null };
  };
  const c = lue.data as ComparaisonRendue | undefined;
  return (
    <section className={`rounded-md border p-3 space-y-3 text-sm ${lue.isPlaceholderData ? "opacity-60" : ""}`} aria-labelledby="comparer-titre" aria-busy={lue.isPlaceholderData} data-comparer={`${a.id}|${b.id}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 id="comparer-titre" className="text-base md:text-base font-semibold flex items-center gap-2">
          <Scale className="h-4 w-4" aria-hidden="true" /> Comparer
        </h3>
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => changer(null, true)} data-fermer-la-comparaison>
          <X className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Fermer la comparaison
        </Button>
      </div>
      {lue.error ? (
        <p>{lue.error.data?.code === "NOT_FOUND" ? "Une des deux fiches n'existe pas, ou n'est pas publique." : "La comparaison ne peut pas être lue pour l'instant."}</p>
      ) : !c ? (
        <p className="text-muted-foreground flex items-center gap-2">
          <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Lecture des deux fiches…
        </p>
      ) : (
        <>
          <p className="text-xs" data-phrase-de-la-comparaison>
            {c.phrase}
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <Cote lettre="a" cote={c.a} unite={c.unite} ouvrir={ouvrir} />
            <div className="space-y-2">
              <Cote lettre="b" cote={c.b} unite={c.unite} ouvrir={ouvrir} />
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" aria-expanded={remplacer} onClick={() => setRemplacer(!remplacer)} data-remplacer-b>
                Remplacer b
              </Button>
              {remplacer && a.type === "plante" && <ChoisirUneFiche sauf={[a, b].filter(x => x.type === "plante").map(x => x.id)} choisir={id => (setRemplacer(false), changer(avec({ a, b: { type: "plante", id } }), true))} />}
              {remplacer && <ChoisirUneEpingle avec={a} sauf={[a, b]} choisir={x => (setRemplacer(false), changer(avec({ a, b: x }), true))} />}
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Ce que l'on compare">
            {relations.map(r => (
              <Button key={r} type="button" size="sm" variant={relation === r ? "default" : "outline"} className="h-8" aria-pressed={relation === r} data-relation-comparee={r} onClick={() => relation !== r && changer({ ...comparaison, relation: r }, true)}>
                {UNITE[r]}
              </Button>
            ))}
          </div>
          <p>
            <span className="font-semibold" data-rapport>
              {c.rapport}
            </span>{" "}
            <span className="text-xs text-muted-foreground">
              — unité : {c.unite} ; périmètre : {c.perimetre} ; compté avant tout plafond d'affichage{depuis ? " ; la date choisie plus haut ne s'y applique pas" : ""}.
            </span>
          </p>
          {c.incomplet && (
            <p className="font-semibold" data-calcul-incomplet>
              Calcul incomplet : une des lectures a été tronquée, ces comptes sont des minimums.
            </p>
          )}
          {c.parVoie && (
            <ul className="text-xs" data-par-voie>
              {c.parVoie.map(v => (
                <li key={v.voie}>
                  Par {v.voie} : {v.communs} en commun sur {v.union} ({v.a} et {v.b})
                </li>
              ))}
            </ul>
          )}
          {c.suivi && <Suivi c={c} ouvrir={ouvrir} arreter={() => changer({ ...comparaison, suivi: null })} />}
          {c.difference && <Difference d={c.difference} />}
          <Communs c={c} suivi={suivi} suivre={o => changer({ ...comparaison, suivi: o })} ouvrir={ouvrir} />
        </>
      )}
      {autreFiche && (
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => changer(avec({ a: autreFiche, b }), true)} data-comparer-cette-fiche>
          Mettre la fiche ouverte à la place de a
        </Button>
      )}
    </section>
  );
}

const fiche = (r: Reference) => ({ type: r.type as TypeComparable, id: r.id });

/** Une épingle à comparer : publique, d'un type qui a une relation en commun avec la fiche. */
export function ChoisirUneEpingle({ avec, sauf, choisir }: { avec: Reference; sauf: Reference[]; choisir: (o: Reference) => void }) {
  const { epingles } = useEnquete();
  const proposees = epingles.flatMap(e => (typeof e.id === "number" && !e.prive && relationsComparables(avec.type, e.type).length && !sauf.some(s => s.type === e.type && s.id === e.id) ? [{ type: e.type, id: e.id, nom: e.nom }] : []));
  if (!proposees.length) return avec.type === "plante" ? null : <p className="text-xs text-muted-foreground">Épinglez d'abord une autre fiche : elle se propose ici.</p>;
  return (
    <div className="space-y-1" data-choisir-une-epingle>
      <p className="text-xs text-muted-foreground">Parmi vos épingles</p>
      <ul>
        {proposees.map(e => (
          <li key={`${e.type}:${e.id}`}>
            <button type="button" className="text-left text-sm hover:underline" onClick={() => choisir({ type: e.type, id: e.id })} data-epingle-proposee={`${e.type}:${e.id}`}>
              {e.nom} <span className="text-xs text-muted-foreground">({libelleDUnObjet(e.type)})</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Cote({ lettre, cote, unite, ouvrir }: { lettre: "a" | "b"; cote: CoteCompare; unite: string; ouvrir: (o: Ouvrable) => void }) {
  return (
    <div className="space-y-1" data-cote={lettre}>
      <p>
        <span className="font-mono font-semibold">{lettre}</span>{" "}
        <button type="button" className="text-left text-primary hover:underline font-medium" onClick={() => ouvrir(cote.fiche)}>
          {cote.fiche.nom}
        </button>{" "}
        <span className="text-xs text-muted-foreground">
          ({cote.fiche.nature}, {cote.fiche.id})
        </span>
      </p>
      <p className="text-xs">
        <span data-total>{cote.total}</span> {unite}
        {cote.total > 0 && ` · ${PROVENANCES.filter(s => cote.parSigle[s]).map(s => `${s} ${cote.parSigle[s]}`).join(", ")}`}
      </p>
      {cote.parSource.length > 0 && (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer">Par source de ligne ({cote.parSource.length})</summary>
          <ul>
            {cote.parSource.map(s => (
              <li key={s.source}>
                {s.source} : {s.n}
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}

function Etat({ lettre, nom, etat }: { lettre: "a" | "b"; nom: string; etat: EtatDUnCote }) {
  return (
    <p className="text-xs" data-etat={lettre} data-present={etat.present}>
      <span className="font-mono font-semibold">{lettre}</span> {nom} : {etat.present ? etat.sources.map(s => `${s.texte} (${s.sigle}${s.sigle === "P" ? ", non établi" : ""})`).join(" ; ") : etat.phrase}
    </p>
  );
}

function Suivi({ c, ouvrir, arreter }: { c: ComparaisonRendue; ouvrir: (o: Ouvrable) => void; arreter: () => void }) {
  const s = c.suivi!;
  const commun = s.a.present && s.b.present;
  return (
    <div className="rounded border p-2 space-y-1" data-suivi={`${s.type}:${s.id}`}>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">Suivi : {libelleDUnObjet(s.type)}</span>
        <span className="font-medium">{s.nom ?? "objet absent, ou non public"}</span>
        {s.nom !== null && <span className="text-xs text-muted-foreground">{commun ? "des deux côtés" : s.a.present || s.b.present ? "d'un seul côté" : "d'aucun côté"}</span>}
        <span className="ml-auto flex flex-wrap gap-1">
          {s.nom !== null && s.adresse && (
            <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => ouvrir({ type: s.type, id: s.id, nom: s.nom!, adresse: s.adresse })} data-ouvrir-le-suivi>
              ouvrir
            </Button>
          )}
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={arreter}>
            ne plus suivre
          </Button>
        </span>
      </div>
      {s.nom !== null && (
        <>
          <Etat lettre="a" nom={c.a.fiche.nom} etat={s.a} />
          <Etat lettre="b" nom={c.b.fiche.nom} etat={s.b} />
        </>
      )}
    </div>
  );
}

function Difference({ d }: { d: NonNullable<ComparaisonRendue["difference"]> }) {
  const ligne = (titre: string, l: typeof d.entres, attribut: string) => (
    <div data-difference={attribut}>
      <p className="font-medium text-xs">
        {titre} : {l.length}
      </p>
      {l.length > 0 && (
        <ul className="text-xs space-y-0.5">
          {l.slice(0, PREMIERS).map(x => (
            <li key={x.id}>
              {x.nom} — {x.raison}
            </li>
          ))}
          {l.length > PREMIERS && <li className="text-muted-foreground">et {l.length - PREMIERS} autres</li>}
        </ul>
      )}
    </div>
  );
  return (
    <div className="rounded border border-dashed p-2 space-y-1.5" role="status" data-ce-qui-a-change>
      <p>
        <span className="font-semibold">Ce qui a changé.</span> {d.pourquoi.join(" ; ")}
      </p>
      {d.comparable ? (
        <>
          <p className="text-xs">
            Partagés : {d.communs.avant} → {d.communs.apres} ; union : {d.union.avant} → {d.union.apres}
          </p>
          {ligne("Entrés dans ce qui est partagé", d.entres, "entres")}
          {ligne("Sortis de ce qui est partagé", d.sortis, "sortis")}
        </>
      ) : (
        <p className="text-xs">Les identifiants ne sont plus de la même sorte : entrées et sorties ne se comparent pas.</p>
      )}
    </div>
  );
}

function Communs({ c, suivi, suivre, ouvrir }: { c: ComparaisonRendue; suivi: Reference | null; suivre: (o: Reference) => void; ouvrir: (o: Ouvrable) => void }) {
  const [tout, setTout] = useState(false);
  if (!c.communs.length) return <p className="text-xs text-muted-foreground">Aucun des identifiants lus n'est porté par les deux fiches.</p>;
  const montres = tout ? c.communs : c.communs.slice(0, PREMIERS);
  return (
    <div className="space-y-1" data-communs>
      <p className="font-medium text-xs">Des deux côtés : {c.communs.length}</p>
      <ul className="divide-y">
        {montres.map(o => {
          const suivie = suivi?.type === o.type && suivi.id === o.id;
          return (
            <li key={o.id} className="py-1 space-y-0.5" data-commun={o.id}>
              <div className="flex flex-wrap items-center gap-2">
                <span>{o.nom}</span>
                <span className="ml-auto flex flex-wrap gap-1">
                  {o.adresse && (
                    <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`Ouvrir ${o.nom}`} onClick={() => ouvrir(o)}>
                      ouvrir
                    </Button>
                  )}
                  {!o.prive && (
                    <Button type="button" size="sm" variant={suivie ? "default" : "ghost"} className="h-7 text-xs" aria-pressed={suivie} aria-label={`Suivre ${o.nom}`} onClick={() => suivre({ type: o.type, id: o.id })}>
                      {suivie ? "suivi" : "suivre"}
                    </Button>
                  )}
                </span>
              </div>
              <Etat lettre="a" nom={c.a.fiche.nom} etat={o.a} />
              <Etat lettre="b" nom={c.b.fiche.nom} etat={o.b} />
            </li>
          );
        })}
      </ul>
      {montres.length < c.communs.length && (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setTout(true)}>
          Tout afficher ({c.communs.length})
        </Button>
      )}
    </div>
  );
}

/** Une fiche plante, cherchée par son nom parmi les fiches publiques : vingt propositions au plus. */
export function ChoisirUneFiche({ sauf, choisir }: { sauf: number[]; choisir: (id: number) => void }) {
  const [saisie, setSaisie] = useState("");
  const q = saisie.trim();
  const lue = trpc.exploration.fichesAComparer.useQuery({ q }, { enabled: q.length >= 2, retry: false, staleTime: 60_000, placeholderData: keepPreviousData });
  const fiches = q.length >= 2 ? (lue.data?.fiches ?? []).filter(f => !sauf.includes(f.id)) : [];
  return (
    <div className="space-y-1" data-choisir-une-fiche>
      <Input type="search" className="h-8" placeholder="Nom d'une fiche plante" aria-label="Chercher la fiche plante à comparer" value={saisie} onChange={e => setSaisie(e.target.value)} />
      {q.length >= 2 && lue.isSuccess && !fiches.length && <p className="text-xs text-muted-foreground">Aucune autre fiche publique ne porte ce nom.</p>}
      <ul className="max-h-60 overflow-y-auto divide-y">
        {fiches.map(f => (
          <li key={f.id}>
            <button type="button" className="w-full text-left py-1 text-sm hover:underline" onClick={() => choisir(f.id)} data-fiche-proposee={f.id}>
              {f.nom}{" "}
              <span className="text-xs text-muted-foreground">
                {f.nomLatin ? `${f.nomLatin} · ` : ""}
                {niveauDUnePlante(f.nature)} · {f.id}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {lue.data && q.length >= 2 && lue.data.total > lue.data.fiches.length && <p className="text-xs text-muted-foreground">Les {lue.data.fiches.length} premières sur {lue.data.total} : précisez le nom.</p>}
    </div>
  );
}
