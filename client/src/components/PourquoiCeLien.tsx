/**
 * Lot R1, partie 1 : « Pourquoi ce lien ? ».
 *
 * Un bouton « pourquoi ? » sur chaque lien de « Liens et provenance » et sur chaque couple de la
 * page d'un article ouvre un volet latéral : toutes les lignes qui relient les deux objets
 * (relations.pourquoi), groupées par sigle, chacune avec son sigle et son statut, sa preuve, ses
 * détails et son origine ; en pied, la légende des seuls sigles présents. Un lien proposé (P) n'est
 * jamais présenté comme établi (SigleProvenance) ; un lien calculé (D) n'est jamais dans la vue.
 *
 * Un volet à la fois (client/src/lib/voletsDesLiens.ts) : en ouvrir un autre remplace le premier.
 * Échap ferme, le focus revient au bouton. Pleine largeur sur un téléphone.
 */
import { useEffect, useRef, useState } from "react";
import { Link } from "wouter";
import { ExternalLink, HelpCircle, Loader2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { LegendeProvenance, SigleProvenance } from "@/components/SigleProvenance";
import { ouvrirCarte, ouvrirPourquoi, type DemandePourquoi, type ObjetDuLien } from "@/lib/voletsDesLiens";
import { LIBELLES_DES_DETAILS, grouperParSigle, type Detail, type LignePourquoi, type TypeDeLaVue } from "@shared/pourquoi";

const SUITE = 50;

/** Le bouton « pourquoi ? » d'un lien entre a et b. */
export function BoutonPourquoi({ a, b, groupe, objet }: { a: ObjetDuLien; b: ObjetDuLien; groupe: string; objet: string | null }) {
  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className="h-7 px-2 text-xs text-muted-foreground"
      aria-label="Pourquoi ce lien ?"
      data-bouton-pourquoi={`${b.type}:${b.id}`}
      onClick={e => ouvrirPourquoi({ a, b, contexte: { groupe, objet }, retour: e.currentTarget })}
    >
      <HelpCircle className="h-3.5 w-3.5 mr-1" aria-hidden="true" />
      pourquoi ?
    </Button>
  );
}

function valeurLisible(d: Detail): React.ReactNode {
  if (d.champ === "reference_wikidata" && typeof d.valeur === "string" && /^Q\d+$/.test(d.valeur)) {
    return (
      <a href={`https://www.wikidata.org/wiki/${d.valeur}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
        {d.valeur} <ExternalLink className="h-3 w-3" aria-hidden="true" />
      </a>
    );
  }
  if (d.champ === "is_signature") return Number(d.valeur) ? "oui" : "non";
  if (typeof d.valeur === "boolean") return d.valeur ? "oui" : "non";
  return String(d.valeur);
}

function Details({ details }: { details: Detail[] }) {
  return (
    <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs">
      {details.map(d => (
        <div key={d.champ} className="contents">
          <dt className="text-muted-foreground">{LIBELLES_DES_DETAILS[d.champ] ?? d.champ}</dt>
          <dd className="break-words">
            {valeurLisible(d)}
            {d.note && <span className="ml-1 italic text-muted-foreground">({d.note})</span>}
          </dd>
        </div>
      ))}
    </dl>
  );
}

function LigneDuVolet({ ligne }: { ligne: LignePourquoi }) {
  return (
    <li className="rounded-md border p-3 space-y-2 text-sm" data-ligne-pourquoi={`${ligne.origine.table}:${ligne.origine.ligne}`}>
      <div className="flex flex-wrap items-center gap-2">
        <SigleProvenance provenance={ligne.sigle} avecStatut />
        <span className="font-medium">{ligne.libelle}</span>
      </div>
      {ligne.preuve && (
        <div className="space-y-0.5">
          <p className="text-xs text-muted-foreground">Preuve : l'article</p>
          <Link href={ligne.preuve.adresse} className="font-medium text-primary hover:underline leading-snug">
            {ligne.preuve.titre || "Sans titre"}
          </Link>
          <p className="text-xs text-muted-foreground">
            {[ligne.preuve.annee, ligne.preuve.revue].filter(Boolean).join(" · ")}
            {ligne.preuve.doi && (
              <>
                {" · "}
                <a href={`https://doi.org/${ligne.preuve.doi}`} target="_blank" rel="noopener noreferrer" className="hover:underline">
                  DOI {ligne.preuve.doi}
                </a>
              </>
            )}
          </p>
        </div>
      )}
      {ligne.details.length > 0 && <Details details={ligne.details} />}
      <p className="text-[11px] text-muted-foreground">
        origine : <span className="font-mono">{ligne.origine.table}</span> · ligne <span className="font-mono">{ligne.origine.ligne}</span>
      </p>
    </li>
  );
}

/** Le contenu du volet, pour une demande. */
function ContenuDuVolet({ demande }: { demande: DemandePourquoi }) {
  const utils = trpc.useUtils();
  const { a, b } = demande;
  // Les types viennent de la vue relations (shared/pourquoi.ts, TYPES_DE_LA_VUE).
  const objets = { a: a as { type: TypeDeLaVue; id: number }, b: b as { type: TypeDeLaVue; id: number } };
  const { data, isLoading, error } = trpc.relations.pourquoi.useQuery({ ...objets, offset: 0, limit: SUITE }, { retry: false, staleTime: 60_000 });
  const [suite, setSuite] = useState<LignePourquoi[]>([]);
  const [prochain, setProchain] = useState<number | null>(null);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    setSuite([]);
    setProchain(data?.nextOffset ?? null);
  }, [data]);
  const charger = async () => {
    if (prochain === null) return;
    setEnCours(true);
    try {
      const r = await utils.relations.pourquoi.fetch({ ...objets, offset: prochain, limit: SUITE });
      setSuite(s => [...s, ...r.lignes]);
      setProchain(r.nextOffset);
    } finally {
      setEnCours(false);
    }
  };
  const lignes = [...(data?.lignes ?? []), ...suite];
  const fiche = data?.a.nom ?? "cette fiche";
  const enonce = data?.enonce ?? null;

  return (
    <>
      <SheetHeader className="border-b">
        <SheetTitle>Pourquoi ce lien ?</SheetTitle>
        <SheetDescription data-volet-contexte>
          Ouvert depuis {fiche} : {demande.contexte.groupe} → {demande.contexte.objet ?? data?.b.nom ?? `${b.type} ${b.id}`}
        </SheetDescription>
      </SheetHeader>
      <div className="flex-1 overflow-y-auto px-4 pb-4 space-y-4">
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {error && <p className="text-sm text-muted-foreground">Ce lien ne peut pas être montré.</p>}
        {data && data.total === 0 && <p className="text-sm text-muted-foreground">Aucune ligne enregistrée ne relie ces deux fiches.</p>}
        {data && data.total > 0 && (
          <p className="text-xs text-muted-foreground">
            {data.total} ligne{data.total > 1 ? "s" : ""} relie{data.total > 1 ? "nt" : ""} ces deux fiches, la plus sûre d'abord, puis la preuve la plus récente.
          </p>
        )}
        {enonce && (
          // Lot S1 : l'énoncé d'un bout du lien, par la liste blanche de shared/pourquoi.ts.
          <section className="rounded-md bg-muted/50 p-3 space-y-2" data-enonce-du-lien={enonce.id}>
            <h3 className="text-sm font-semibold">L'énoncé</h3>
            <Details details={enonce.details} />
            <Button type="button" variant="outline" size="sm" onClick={e => ouvrirCarte({ id: enonce.id, retour: e.currentTarget })}>
              Voir la carte de l'énoncé
            </Button>
          </section>
        )}
        {grouperParSigle(lignes).map(g => (
          <section key={g.sigle} className="space-y-2" data-groupe-sigle={g.sigle}>
            <h3 className="flex items-center gap-2 text-sm font-semibold">
              <SigleProvenance provenance={g.sigle} avecStatut />
              <span className="font-normal text-muted-foreground">({data?.parSigle[g.sigle] ?? g.lignes.length})</span>
            </h3>
            <ul className="space-y-2">
              {g.lignes.map(l => (
                <LigneDuVolet key={`${l.origine.table}:${l.origine.ligne}`} ligne={l} />
              ))}
            </ul>
          </section>
        ))}
        {prochain !== null && (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {lignes.length} affichées sur {data?.total}
            </span>
            <Button variant="outline" size="sm" onClick={charger} disabled={enCours}>
              {enCours && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
              Afficher la suite
            </Button>
          </div>
        )}
      </div>
      {data && data.sigles.length > 0 && (
        <div className="border-t px-4 py-3">
          <p className="text-xs font-medium mb-1.5">Légende</p>
          <LegendeProvenance sigles={data.sigles} />
        </div>
      )}
    </>
  );
}

/** Le volet : affiché par l'hôte (VoletsDesLiens) quand une demande est ouverte. */
export function VoletPourquoi({ demande, onFermer }: { demande: DemandePourquoi | null; onFermer: () => HTMLElement | null }) {
  const retour = useRef<HTMLElement | null>(null);
  if (demande) retour.current = demande.retour;
  return (
    <Sheet open={!!demande} onOpenChange={ouvert => (!ouvert ? onFermer() : undefined)}>
      <SheetContent
        side="right"
        data-volet-des-liens="pourquoi"
        className="w-full sm:max-w-lg gap-0 p-0"
        onCloseAutoFocus={e => {
          // Le focus revient au bouton « pourquoi ? », s'il est encore dans la page.
          e.preventDefault();
          if (retour.current?.isConnected) retour.current.focus();
        }}
      >
        {demande && <ContenuDuVolet key={`${demande.a.type}:${demande.a.id}-${demande.b.type}:${demande.b.id}`} demande={demande} />}
      </SheetContent>
    </Sheet>
  );
}
