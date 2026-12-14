/**
 * Administration — contrôle par échantillon, décisions et retrait (lot L3, étape 5).
 *
 * - Justesse : par méthode, les jugements de Ted sur des liens automatiques tirés au hasard.
 *   Sous 90 % sur au moins 20 jugements, la page propose de passer la méthode en « proposé »
 *   pour ses nouveaux liens (un clic ; l'ancien réglage est archivé).
 * - Échantillon : 20 liens automatiques non jugés, tirés au hasard ; juste ou faux.
 * - Liens : les propositions (et les autres), à valider ou rejeter, l'ancienne ligne archivée.
 * - Retrait : les liens d'un lot ou d'une méthode, aperçu puis retrait ; rien n'est effacé
 *   sans trace (archive_valeurs).
 */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { trpc } from "@/lib/trpc";
import { Check, Loader2, Shuffle, Undo2, X } from "lucide-react";
import { useState } from "react";
import { useSearch } from "wouter";
import { EnTeteLitterature, Erreur, TITRE_METHODE, dateHeure } from "./litterature/commun";

const METHODES = ["A", "B", "C", "E"] as const;
type Methode = (typeof METHODES)[number];
const STATUTS = ["proposé", "automatique", "validé", "rejeté", "retiré"] as const;
type Statut = (typeof STATUTS)[number];

const pourcent = (t: number | null) => (t === null ? "—" : `${(100 * t).toFixed(1)} %`);

type LienAffiche = {
  id: number;
  methode: string;
  statut: string;
  relation: string;
  entite: string;
  extrait: string | null;
  position: string | null;
  date: string;
  lotId: number;
  fiche: { titre: string; annee: number | null; url: string | null };
  motif?: string | null;
};

function CarteLien({ lien, children }: { lien: LienAffiche; children?: React.ReactNode }) {
  return (
    <div className="rounded-md border p-3 space-y-1.5" data-lien={lien.id}>
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <Badge variant="outline">{lien.methode}</Badge>
        <Badge variant="outline">{lien.statut}</Badge>
        <span>
          {lien.relation} · lot {lien.lotId} · {lien.date}
        </span>
        {lien.motif && <span>· {lien.motif}</span>}
      </div>
      <p className="text-sm">
        <strong>{lien.entite}</strong> ↔{" "}
        {lien.fiche.url ? (
          <a href={lien.fiche.url} target="_blank" rel="noopener noreferrer" className="underline">
            {lien.fiche.titre || "Sans titre"}
          </a>
        ) : (
          lien.fiche.titre || "Sans titre"
        )}
        {lien.fiche.annee ? ` (${lien.fiche.annee})` : ""}
      </p>
      {lien.extrait && (
        <blockquote className="border-l-2 pl-3 text-sm italic text-muted-foreground">
          {lien.extrait}
          {lien.position && <span className="not-italic text-xs"> ({lien.position})</span>}
        </blockquote>
      )}
      {children && <div className="flex flex-wrap items-center gap-2 pt-1">{children}</div>}
    </div>
  );
}

function Justesse() {
  const utils = trpc.useUtils();
  const j = trpc.litterature.controle.justesse.useQuery(undefined, { retry: false });
  const mode = trpc.litterature.reglages.mode.useMutation({ onSuccess: () => utils.litterature.controle.justesse.invalidate() });
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Justesse par méthode</CardTitle>
        <CardDescription>
          Calculée sur les jugements de l'échantillon. Règle de Ted : 90 % de justes ou plus. Sous ce seuil, dès 20 jugements, la méthode peut passer
          en « proposé » : ses nouveaux liens attendront une validation. Les liens déjà posés restent ; « Retrait » les ôte.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Erreur erreur={j.error ?? mode.error} />
        {j.data?.map(m => (
          <div key={m.methode} className={`flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 ${m.alerte ? "border-red-400" : ""}`} data-justesse={m.methode}>
            <div className="text-sm">
              <strong>{TITRE_METHODE[m.methode]}</strong> · mode <Badge variant="outline">{m.mode}</Badge> · {m.liensAutomatiques} liens automatiques
              <div className="text-muted-foreground">
                {m.jugements} jugements, {m.justes} justes : {pourcent(m.taux)}
                {m.jugements < 20 && " (moins de 20 jugements : pas encore de conclusion)"}
              </div>
              {m.alerte && <div className="text-red-700 dark:text-red-400">Sous 90 % : passer la méthode en « proposé » est recommandé.</div>}
            </div>
            <div className="flex flex-wrap gap-2">
              {m.mode === "automatique" ? (
                <Button
                  size="sm"
                  variant={m.alerte ? "destructive" : "outline"}
                  disabled={mode.isPending}
                  onClick={() => mode.mutate({ methode: m.methode, mode: "proposé", raison: `Contrôle par échantillon : ${pourcent(m.taux)} sur ${m.jugements} jugements` })}
                >
                  Passer en « proposé »
                </Button>
              ) : (
                <Button size="sm" variant="outline" disabled={mode.isPending} onClick={() => mode.mutate({ methode: m.methode, mode: "automatique", raison: "Retour au mode automatique" })}>
                  <Undo2 className="h-4 w-4 mr-1" aria-hidden /> Revenir à « automatique »
                </Button>
              )}
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}

function Echantillon() {
  const utils = trpc.useUtils();
  const [methode, setMethode] = useState<Methode>("A");
  const [juges, setJuges] = useState<Record<number, boolean>>({});
  const e = trpc.litterature.controle.echantillon.useQuery({ methode, taille: 20 }, { retry: false, refetchOnWindowFocus: false, staleTime: Infinity });
  const juger = trpc.litterature.controle.juger.useMutation({
    onSuccess: (_r, v) => {
      setJuges(j => ({ ...j, [v.lienId]: v.juste }));
      utils.litterature.controle.justesse.invalidate();
    },
  });
  const nouveauTirage = () => {
    setJuges({});
    void e.refetch();
  };
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Échantillon</CardTitle>
        <CardDescription>20 liens automatiques de la méthode, tirés au hasard parmi ceux qui ne sont pas encore jugés.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {METHODES.map(m => (
            <Button key={m} size="sm" variant={m === methode ? "default" : "outline"} aria-pressed={m === methode} onClick={() => { setMethode(m); setJuges({}); }}>
              {TITRE_METHODE[m]}
            </Button>
          ))}
          <Button size="sm" variant="outline" onClick={nouveauTirage}>
            <Shuffle className="h-4 w-4 mr-1" aria-hidden /> Nouveau tirage
          </Button>
        </div>
        {e.isLoading && <Loader2 className="h-5 w-5 animate-spin" aria-label="Chargement" />}
        <Erreur erreur={e.error ?? juger.error} />
        {e.data?.length === 0 && <p className="text-sm text-muted-foreground">Aucun lien automatique à juger pour cette méthode.</p>}
        {e.data?.map(l => (
          <CarteLien key={l.id} lien={l}>
            {juges[l.id] === undefined ? (
              <>
                <Button size="sm" variant="outline" disabled={juger.isPending} onClick={() => juger.mutate({ lienId: l.id, juste: true })}>
                  <Check className="h-4 w-4 mr-1" aria-hidden /> Juste
                </Button>
                <Button size="sm" variant="outline" disabled={juger.isPending} onClick={() => juger.mutate({ lienId: l.id, juste: false })}>
                  <X className="h-4 w-4 mr-1" aria-hidden /> Faux
                </Button>
              </>
            ) : (
              <Badge variant="outline">{juges[l.id] ? "jugé juste" : "jugé faux"}</Badge>
            )}
          </CarteLien>
        ))}
      </CardContent>
    </Card>
  );
}

function Liens({ lotInitial }: { lotInitial: number | null }) {
  const utils = trpc.useUtils();
  const [statut, setStatut] = useState<Statut | null>(lotInitial ? null : "proposé");
  const [methode, setMethode] = useState<Methode | null>(null);
  const [lot, setLot] = useState(lotInitial ? String(lotInitial) : "");
  const [page, setPage] = useState(1);
  const lotId = /^\d+$/.test(lot.trim()) ? Number(lot.trim()) : undefined;
  const liste = trpc.litterature.liens.liste.useQuery({ statut: statut ?? undefined, methode: methode ?? undefined, lotId, page }, { retry: false });
  const decider = trpc.litterature.liens.decider.useMutation({
    onSuccess: () => {
      utils.litterature.liens.liste.invalidate();
      utils.litterature.controle.justesse.invalidate();
    },
  });
  const pages = liste.data ? Math.max(1, Math.ceil(liste.data.total / liste.data.parPage)) : 1;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Liens et propositions</CardTitle>
        <CardDescription>
          Valider ou rejeter un lien ; l'ancienne ligne est archivée. Valider un couple proposé (méthode A) crée la ligne plante–molécule ; rejeter un
          couple qu'un lien avait créé l'ôte s'il n'a plus d'autre appui.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-2">
          <Button size="sm" variant={statut === null ? "default" : "outline"} onClick={() => { setStatut(null); setPage(1); }}>
            Tous statuts
          </Button>
          {STATUTS.map(s => (
            <Button key={s} size="sm" variant={statut === s ? "default" : "outline"} aria-pressed={statut === s} onClick={() => { setStatut(s); setPage(1); }}>
              {s}
            </Button>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-2">
          <Button size="sm" variant={methode === null ? "default" : "outline"} onClick={() => { setMethode(null); setPage(1); }}>
            Toutes méthodes
          </Button>
          {METHODES.map(m => (
            <Button key={m} size="sm" variant={methode === m ? "default" : "outline"} aria-pressed={methode === m} onClick={() => { setMethode(m); setPage(1); }}>
              {m}
            </Button>
          ))}
          <div className="space-y-1">
            <Label htmlFor="filtre-lot">Lot</Label>
            <Input id="filtre-lot" className="w-28" inputMode="numeric" value={lot} onChange={ev => { setLot(ev.target.value); setPage(1); }} />
          </div>
        </div>
        <Erreur erreur={liste.error ?? decider.error} />
        {liste.data && <p className="text-sm text-muted-foreground">{liste.data.total} lien(s).</p>}
        {liste.data?.liens.map(l => (
          <CarteLien key={l.id} lien={l}>
            {(l.statut === "proposé" || l.statut === "automatique") && (
              <>
                <Button size="sm" variant="outline" disabled={decider.isPending} onClick={() => decider.mutate({ lienId: l.id, statut: "validé", raison: "" })}>
                  <Check className="h-4 w-4 mr-1" aria-hidden /> Valider
                </Button>
                <Button size="sm" variant="outline" disabled={decider.isPending} onClick={() => decider.mutate({ lienId: l.id, statut: "rejeté", raison: "" })}>
                  <X className="h-4 w-4 mr-1" aria-hidden /> Rejeter
                </Button>
              </>
            )}
          </CarteLien>
        ))}
        {pages > 1 && (
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              Précédents
            </Button>
            <span className="text-xs text-muted-foreground">
              Page {page} sur {pages}
            </span>
            <Button size="sm" variant="outline" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>
              Suivants
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function Retrait() {
  const utils = trpc.useUtils();
  const lots = trpc.litterature.lots.liste.useQuery({ page: 1 }, { retry: false });
  const [cible, setCible] = useState<{ lotId?: number; methode?: Methode } | null>(null);
  const [raison, setRaison] = useState("");
  const apercu = trpc.litterature.retrait.apercu.useQuery(cible ?? { methode: "A" }, { enabled: cible !== null, retry: false });
  const appliquer = trpc.litterature.retrait.appliquer.useMutation({
    onSuccess: () => {
      utils.litterature.invalidate();
      setRaison("");
    },
  });
  const a = cible ? apercu.data : undefined;
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Retirer les liens d'un lot ou d'une méthode</CardTitle>
        <CardDescription>
          Chaque lien est copié dans les archives, puis passé « retiré » : il quitte les fiches publiques, rien n'est effacé sans trace. Un couple
          plante–molécule créé par le lot L3 et que plus rien ne soutient est archivé, puis ôté ; un couple qui existait avant n'est jamais touché. Les
          liens validés et les fiches restent.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap gap-2">
          {METHODES.map(m => (
            <Button key={m} size="sm" variant={cible?.methode === m ? "default" : "outline"} onClick={() => setCible({ methode: m })}>
              Toute la méthode {m}
            </Button>
          ))}
        </div>
        <div className="space-y-1 text-sm">
          {(lots.data?.lots ?? [])
            .filter(l => l.liens > 0)
            .map(l => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2">
                <span>
                  Lot {l.id} · {l.nature}
                  {l.methode ? ` · ${l.methode}` : ""}
                  {l.entiteType ? ` · ${l.entiteType} ${l.entiteId}` : ""} · {l.liens} liens · {dateHeure(l.creeLe)}
                </span>
                <Button size="sm" variant={cible?.lotId === l.id ? "default" : "outline"} onClick={() => setCible({ lotId: l.id })}>
                  Choisir
                </Button>
              </div>
            ))}
        </div>
        <Erreur erreur={(cible ? apercu.error : null) ?? appliquer.error ?? lots.error} />
        {a && cible && (
          <div className="rounded-md border p-3 space-y-2" data-retrait="apercu">
            <p className="text-sm">
              Aperçu ({cible.lotId ? `lot ${cible.lotId}` : `méthode ${cible.methode}`}) : {a.liens} lien(s) à retirer
              {Object.keys(a.parMethode).length > 0 && ` (${Object.entries(a.parMethode).map(([m, n]) => `${m} : ${n}`).join(", ")})`} ; {a.couplesARetirer}{" "}
              couple(s) ôté(s), {a.couplesGardes} gardé(s) ; {a.validesGardes} lien(s) validé(s) gardé(s). Rien n'est encore écrit.
            </p>
            <div className="flex flex-wrap items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="raison-retrait">Raison</Label>
                <Input id="raison-retrait" className="w-80 max-w-full" value={raison} onChange={ev => setRaison(ev.target.value)} />
              </div>
              <Button
                variant="destructive"
                disabled={appliquer.isPending || a.liens === 0 || !raison.trim()}
                onClick={() => appliquer.mutate({ ...cible, raison: raison.trim() })}
              >
                {appliquer.isPending && <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden />}
                Retirer {a.liens} lien(s)
              </Button>
            </div>
          </div>
        )}
        {appliquer.data && (
          <p className="text-sm">
            Retrait fait (lot {appliquer.data.lotId}) : {appliquer.data.liensRetires} lien(s) retiré(s), {appliquer.data.couplesRetires} couple(s) ôté(s),{" "}
            {appliquer.data.couplesGardes} gardé(s).
          </p>
        )}
      </CardContent>
    </Card>
  );
}

export default function LitteratureControle() {
  const recherche = useSearch();
  const lot = Number(new URLSearchParams(recherche).get("lot"));
  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <EnTeteLitterature titre="Contrôle par échantillon et retrait">
          <p>
            Les méthodes A, B, C et E posent des liens seules, d'après la mesure du 12.12 sur 30 lignes chacune. Ici, Ted vérifie dans la durée que la
            justesse reste au-dessus de 90 %, décide des propositions, et retire un lot s'il le faut.
          </p>
        </EnTeteLitterature>
        <Justesse />
        <Echantillon />
        <Liens lotInitial={Number.isInteger(lot) && lot > 0 ? lot : null} />
        <Retrait />
      </div>
    </div>
  );
}
