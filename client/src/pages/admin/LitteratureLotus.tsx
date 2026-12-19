/**
 * Administration — méthode A en masse (lot L3, étape 2).
 *
 * 1. Lire LOTUS : Wikidata plante par plante, en file lente (une requête toutes les deux
 *    secondes). La lecture reprend où elle s'est arrêtée.
 * 2. L'aperçu d'une lecture : comptes, exemples et coût ; il n'écrit rien.
 * 3. Appliquer : les métadonnées des articles par OpenAlex (lots de 100 DOI), les fiches qui
 *    manquent, les couples plante–molécule qui manquent (étiquetés LOTUS), et les liens
 *    « rapporte la présence ». Le journal du lot dit tout ce qui est écrit.
 *
 * Une plante dont Wikidata n'a pas répondu reste « en erreur » (14.12) : la liste dit la sorte de
 * chaque erreur ; « Reprendre » (lecture pas finie) et « Relire les plantes en erreur » (lecture
 * finie) les relisent.
 *
 * Lot N2 : l'aperçu dit les couples nouveaux par fiche cible et les QID sautés (une fiche par
 * taxon) ; « Abandonner » ferme une lecture pas finie ; « Appliquer » attend une lecture finie.
 *
 * Lot L4 : une lecture lit chaque QID une fois, par pages ; « Lire les QID jamais lus » et « Lire ces
 * fiches » lancent une lecture limitée, après avoir montré la liste (rien n'est lancé sans elle).
 */
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { AlertTriangle, Eye, ListChecks, Loader2, Play, RotateCw, Search, X, XCircle } from "lucide-react";
import { SORTES_D_ERREUR_LOTUS } from "@shared/lectureLotus";
import { useState } from "react";
import { EnTeteLitterature, Erreur, JournalDuLot, dateHeure, usd } from "./litterature/commun";

const LIBELLES: Record<string, string> = {
  plantes_lues: "Plantes lues",
  plantes_en_erreur: "Plantes en erreur",
  enonces_lus: "Énoncés lus",
  enonces_rapproches: "Énoncés rapprochés d'une molécule de la base",
  enonces_sans_reference: "Énoncés sans référence",
  references_sans_doi_ni_fiche: "Références sans DOI ni fiche",
  couples: "Couples plante–molécule",
  couples_existants: "… déjà dans la base",
  couples_a_creer: "… à créer",
  references: "Références (articles)",
  fiches_existantes: "… déjà fiches de la bibliographie",
  fiches_l3_reprises: "… dont fiches l3- d'une application d'avant, reprises par leur DOI",
  dois_a_lire: "DOI à lire dans OpenAlex",
  liens_nouveaux_au_plus: "Liens nouveaux (au plus)",
  liens_deja_la: "Liens déjà là",
};

function PlantesEnErreur({ lotId }: { lotId: number }) {
  const liste = trpc.litterature.lotus.plantesEnErreur.useQuery({ lotId }, { retry: false });
  if (liste.isLoading) return <Loader2 className="h-4 w-4 animate-spin" aria-label="Chargement" />;
  if (liste.error) return <Erreur erreur={liste.error} />;
  const plantes = liste.data ?? [];
  if (plantes.length === 0) return <p className="text-sm text-muted-foreground">Aucune plante en erreur dans la lecture {lotId}.</p>;
  return (
    <div className="space-y-2">
      <p className="text-sm font-medium">
        Lecture {lotId} : {plantes.length} plante{plantes.length > 1 ? "s" : ""} en erreur
      </p>
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plante</TableHead>
              <TableHead>Wikidata</TableHead>
              <TableHead>Sorte</TableHead>
              <TableHead>Message</TableHead>
              <TableHead>Lue le</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {plantes.map(p => (
              <TableRow key={p.plantId}>
                <TableCell>
                  {p.nom || "—"} <span className="text-xs text-muted-foreground">({p.plantId})</span>
                </TableCell>
                <TableCell className="text-xs">{p.qid}</TableCell>
                <TableCell>
                  <Badge variant="outline" title={SORTES_D_ERREUR_LOTUS[p.sorte]}>
                    {p.sorte}
                  </Badge>
                  <div className="text-xs text-muted-foreground mt-1">{SORTES_D_ERREUR_LOTUS[p.sorte]}</div>
                </TableCell>
                <TableCell className="text-xs max-w-md break-words">{p.erreur}</TableCell>
                <TableCell className="text-xs">{p.luLe ? dateHeure(p.luLe) : "—"}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}

/** Les identifiants tapés : séparés par des virgules ou des espaces. */
function identifiants(saisie: string): number[] {
  return [...new Set(saisie.split(/[\s,;]+/).map(Number).filter(n => Number.isInteger(n) && n > 0))].slice(0, 5000);
}

type SourceDeLaListe = { sorte: "jamais-lus" } | { sorte: "choisies"; ids: number[] };

/**
 * Lot L4 : une lecture limitée. La liste (fiches, QID, fiche qui lira chaque QID, cible, clé E, QID
 * sautés) est montrée d'abord ; la lecture ne part que du bouton sous la liste.
 */
function LectureLimitee({ occupe, onLancee }: { occupe: boolean; onLancee: () => void }) {
  const [source, setSource] = useState<SourceDeLaListe | null>(null);
  const [saisie, setSaisie] = useState("");
  const [tout, setTout] = useState(false);
  const jamais = trpc.litterature.lotus.qidJamaisLus.useQuery(undefined, { enabled: source?.sorte === "jamais-lus", retry: false });
  const idsChoisis = source?.sorte === "choisies" ? source.ids : [];
  const choisies = trpc.litterature.lotus.listeDesFiches.useQuery({ plantes: idsChoisis }, { enabled: idsChoisis.length > 0, retry: false });
  const lancer = trpc.litterature.lotus.lancerLecture.useMutation({
    onSuccess: () => {
      setSource(null);
      onLancee();
    },
  });
  const requete = source?.sorte === "jamais-lus" ? jamais : source?.sorte === "choisies" ? choisies : null;
  const liste = requete?.data;
  const groupes = liste ? (tout ? liste.groupes : liste.groupes.slice(0, 50)) : [];
  const nomDe = (f: { id: number; nom: string; cle: string | null }) => (
    <>
      {f.nom || "—"}{" "}
      <span className="text-xs text-muted-foreground">
        ({f.id}
        {f.cle ? `, ${f.cle}` : ""})
      </span>
    </>
  );

  return (
    <div className="space-y-3 rounded-md border p-3" data-lotus="lecture-limitee">
      <p className="text-sm font-medium">Lecture limitée</p>
      <p className="text-sm text-muted-foreground">
        Chaque QID n'est lu qu'une fois, sur sa fiche cible (fichier des cibles) ou sinon sur la plus petite fiche ; les autres fiches du QID le
        disent (« même QID que la fiche N »). Un QID à cible vide n'est pas lu.
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <Button variant="outline" onClick={() => setSource({ sorte: "jamais-lus" })} disabled={occupe}>
          <ListChecks className="h-4 w-4 mr-2" aria-hidden /> Lire les QID jamais lus
        </Button>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            className="w-72"
            value={saisie}
            onChange={e => setSaisie(e.target.value)}
            placeholder="Lire ces fiches : 3000002, 3030045…"
            aria-label="Identifiants des fiches à lire, séparés par des virgules ou des espaces"
          />
          <Button variant="outline" onClick={() => setSource({ sorte: "choisies", ids: identifiants(saisie) })} disabled={occupe || identifiants(saisie).length === 0}>
            <Search className="h-4 w-4 mr-2" aria-hidden /> Voir la liste
          </Button>
        </div>
      </div>
      {requete?.isLoading && <Loader2 className="h-4 w-4 animate-spin" aria-label="Chargement" />}
      <Erreur erreur={requete?.error ?? lancer.error} />
      {liste && (
        <div className="space-y-2" data-lotus="liste-avant-lecture">
          <p className="text-sm">
            {source?.sorte === "jamais-lus" ? "QID jamais lus avec succès" : "Fiches choisies"} :{" "}
            <span className="font-semibold">{liste.fiches}</span> fiches, <span className="font-semibold">{liste.qids}</span> QID ;{" "}
            {liste.aLire} fiches à lire, {liste.sautees} sautées (fichier des cibles).
          </p>
          {liste.sansQid.length > 0 && (
            <p className="text-sm text-muted-foreground">
              Sans QID, non lues : {liste.sansQid.map(f => `${f.nom || "—"} (${f.id})`).join(", ")}.
            </p>
          )}
          {liste.inconnues.length > 0 && <p className="text-sm text-muted-foreground">Identifiants inconnus : {liste.inconnues.join(", ")}.</p>}
          {liste.groupes.length > 0 && (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>QID</TableHead>
                    <TableHead>Fiches</TableHead>
                    <TableHead>Lu sur</TableHead>
                    <TableHead>Cible (fichier des cibles)</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {groupes.map(g => (
                    <TableRow key={g.qid}>
                      <TableCell className="font-mono text-xs">{g.qid}</TableCell>
                      <TableCell className="text-sm">
                        <ul>
                          {g.fiches.map(f => (
                            <li key={f.id}>{nomDe(f)}</li>
                          ))}
                        </ul>
                      </TableCell>
                      <TableCell className="text-sm">
                        {g.saute !== null ? (
                          <Badge variant="outline" title={g.saute}>
                            sauté
                          </Badge>
                        ) : (
                          g.lecteur
                        )}
                        {g.saute !== null && <div className="text-xs text-muted-foreground">{g.saute}</div>}
                      </TableCell>
                      <TableCell className="text-sm">{g.cible ? nomDe(g.cible) : "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
          {liste.groupes.length > 50 && (
            <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setTout(!tout)}>
              {tout ? "Moins" : `Les ${liste.groupes.length} QID`}
            </Button>
          )}
          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => lancer.mutate({ plantes: liste.plantes, motif: source?.sorte === "jamais-lus" ? "jamais-lus" : "choisies" })}
              disabled={occupe || lancer.isPending || liste.plantes.length === 0}
            >
              {lancer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
              Lancer la lecture de ces {liste.plantes.length} fiches
            </Button>
            <Button variant="ghost" onClick={() => setSource(null)}>
              <X className="h-4 w-4 mr-2" aria-hidden /> Fermer
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

/** Lot N2, chiffres de production (16.12) : ce que l'application ne posera pas, en couples, et pourquoi. */
function Ecarts({ e }: { e: { couplesLus: number; sansReference: number; qidSautes: number; regroupes: number; niDoiNiFiche: number; selonOpenAlex: number; plantesTronquees: number; limiteParPlante: number } }) {
  const lignes: Array<[string, number]> = [
    ["Couples lus (sur la fiche lue)", e.couplesLus],
    ["Écartés : aucune référence", e.sansReference],
    ["Écartés : QID sauté (fichier des cibles)", e.qidSautes],
    ["Écartés : ni DOI ni fiche d'article", e.niDoiNiFiche],
    ["Réunis sur la fiche du taxon (pas une perte)", e.regroupes],
    ["À risque : ne tiennent qu'à des DOI à lire dans OpenAlex", e.selonOpenAlex],
    [`Plantes lues au plafond (${e.limiteParPlante} énoncés) : liste peut-être incomplète`, e.plantesTronquees],
  ];
  return (
    <div className="space-y-1">
      <p className="text-sm font-medium">Ce que l'application écarte ou réunit, et pourquoi</p>
      <ul className="text-sm space-y-0.5">
        {lignes.map(([libelle, n]) => (
          <li key={libelle}>
            {libelle} : <span className="font-semibold">{n}</span>
          </li>
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">
        Un DOI inconnu d'OpenAlex ne donne pas de fiche : l'application compte ces couples (« couples sans aucune fiche d'article ») dans son journal.
      </p>
    </div>
  );
}

/** Lot N2 : LOTUS n'écrit que sur une fiche par taxon (deploy/nettoyage/n2/n2-lotus-cibles.tsv). */
function ParTaxon({ taxons }: { taxons: { couplesParCible: Array<{ plantId: number; nom: string; cle: string | null; couplesNouveaux: number }>; qidSautes: Array<{ qid: string; regle: string; fichesLues: number[]; enonces: number }>; total: number } }) {
  const [tout, setTout] = useState(false);
  const cibles = tout ? taxons.couplesParCible : taxons.couplesParCible.slice(0, 15);
  return (
    <div className="space-y-2 rounded-md border p-3 text-sm" data-lotus="par-taxon">
      <p className="font-medium">
        Une fiche par taxon : {taxons.total} couples nouveaux sur {taxons.couplesParCible.length} fiches cibles ; {taxons.qidSautes.length} QID sautés.
      </p>
      <p className="text-muted-foreground">
        Les énoncés d'un identifiant Wikidata ne vont qu'à sa fiche cible ; aucune autre fiche qui porte cet identifiant ne reçoit de couple.
      </p>
      {cibles.length > 0 && (
        <ul className="list-disc pl-5">
          {cibles.map(c => (
            <li key={c.plantId}>
              {c.nom || "—"} <span className="text-xs text-muted-foreground">({c.plantId}{c.cle ? `, ${c.cle}` : ""})</span> : {c.couplesNouveaux} couples nouveaux
            </li>
          ))}
        </ul>
      )}
      {taxons.couplesParCible.length > 15 && (
        <Button size="sm" variant="link" className="h-auto p-0" onClick={() => setTout(!tout)}>
          {tout ? "Moins" : `Les ${taxons.couplesParCible.length} fiches cibles`}
        </Button>
      )}
      {taxons.qidSautes.length > 0 && (
        <div>
          <p className="font-medium">QID sautés</p>
          <ul className="list-disc pl-5">
            {taxons.qidSautes.map(q => (
              <li key={q.qid}>
                <span className="font-mono">{q.qid}</span> ({q.enonces} énoncés, fiches lues : {q.fichesLues.join(", ")}) : {q.regle}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

function Apercu({ lectureLotId, onApplique }: { lectureLotId: number; onApplique: (lotId: number) => void }) {
  const apercu = trpc.litterature.lotus.apercu.useQuery({ lotId: lectureLotId }, { retry: false });
  const appliquer = trpc.litterature.lotus.appliquer.useMutation({ onSuccess: r => onApplique(r.lotId) });
  const a = apercu.data;
  return (
    <Card data-lotus="apercu">
      <CardHeader>
        <CardTitle className="text-lg">Aperçu de la lecture {lectureLotId}</CardTitle>
        <CardDescription>
          L'aperçu n'écrit rien. Les couples créés et les liens posés seront automatiques, étiquetés « LOTUS (Wikidata) » ; un couple qui existe
          déjà n'est pas modifié, sa référence est portée par le lien.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {apercu.isLoading && <Loader2 className="h-5 w-5 animate-spin" aria-label="Chargement" />}
        <Erreur erreur={apercu.error} />
        {a && (
          <>
            <p className="text-sm">
              Lecture « {a.etatLecture} » ; méthode A en mode <Badge variant="outline">{a.mode}</Badge>. {a.appelsOpenAlexEstimes} appels à OpenAlex
              estimés, coût estimé {usd(a.coutEstimeUsd)}.
            </p>
            <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(a.comptes).map(([cle, n]) => (
                <div key={cle} className="rounded-md border p-2 text-sm">
                  <div className="text-muted-foreground">{LIBELLES[cle] ?? cle}</div>
                  <div className="text-lg font-semibold">{n}</div>
                </div>
              ))}
            </div>
            <ParTaxon taxons={a.taxons} />
            <Ecarts e={a.ecarts} />
            {a.exemples.length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Plante</TableHead>
                      <TableHead>Molécule</TableHead>
                      <TableHead>Référence</TableHead>
                      <TableHead>Ce qui sera fait</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {a.exemples.map((e, i) => (
                      <TableRow key={i}>
                        <TableCell className="text-xs">{e.plante}</TableCell>
                        <TableCell className="text-xs">{e.molecule}</TableCell>
                        <TableCell className="text-xs">
                          {e.titre || "—"}
                          {e.annee ? ` (${e.annee})` : ""}
                          {e.doi && <span className="block font-mono">{e.doi}</span>}
                        </TableCell>
                        <TableCell className="text-xs">{e.action}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => appliquer.mutate({ lotId: lectureLotId })} disabled={appliquer.isPending || a.etatLecture !== "fini"}>
                {appliquer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
                Appliquer
              </Button>
            </div>
            <Erreur erreur={appliquer.error} />
          </>
        )}
      </CardContent>
    </Card>
  );
}

export default function LitteratureLotus() {
  const utils = trpc.useUtils();
  const lectures = trpc.litterature.lotus.lectures.useQuery(undefined, { refetchInterval: 5000, retry: false });
  const lots = trpc.litterature.lots.liste.useQuery({ page: 1 }, { refetchInterval: 5000, retry: false });
  const lancer = trpc.litterature.lotus.lancerLecture.useMutation({ onSuccess: () => utils.litterature.lotus.lectures.invalidate() });
  const reprendre = trpc.litterature.lotus.reprendreLecture.useMutation({ onSuccess: () => utils.litterature.lotus.lectures.invalidate() });
  const abandonner = trpc.litterature.lotus.abandonner.useMutation({ onSuccess: () => utils.litterature.lotus.lectures.invalidate() });
  const relire = trpc.litterature.lotus.relireErreurs.useMutation({
    onSuccess: () => {
      utils.litterature.lotus.lectures.invalidate();
      utils.litterature.lotus.plantesEnErreur.invalidate();
    },
  });
  const [erreursDe, setErreursDe] = useState<number | null>(null);
  const [apercuDe, setApercuDe] = useState<number | null>(null);
  const [journalDe, setJournalDe] = useState<number | null>(null);
  const applications = (lots.data?.lots ?? []).filter(l => l.nature === "lotus-application");

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <EnTeteLitterature titre="Méthode A en masse : LOTUS">
          <p>
            Pour chaque plante qui a un identifiant Wikidata, LOTUS dit quelles molécules y ont été trouvées, et dans quel article. Mesure du 12.12 :
            30 justes sur 30. Les couples rapprochés de la base deviennent des liens automatiques « rapporte la présence », avec leur référence.
          </p>
          <p>Trois temps : lire (sans rien écrire dans la base du site), lire l'aperçu, appliquer.</p>
        </EnTeteLitterature>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Lire LOTUS</CardTitle>
            <CardDescription>
              Une requête à Wikidata toutes les deux secondes, par pages de 500 lignes : environ 40 minutes pour 1 000 plantes. La lecture tourne sur
              le serveur ; elle reprend où elle s'est arrêtée.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              <Button onClick={() => lancer.mutate({})} disabled={lancer.isPending}>
                {lancer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
                Lancer une lecture
              </Button>
            </div>
            <LectureLimitee occupe={(lectures.data ?? []).some(l => l.tourne)} onLancee={() => utils.litterature.lotus.lectures.invalidate()} />
            <Erreur erreur={lancer.error ?? reprendre.error ?? abandonner.error ?? relire.error ?? lectures.error} />
            {(lectures.data ?? []).length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Lecture</TableHead>
                      <TableHead>État</TableHead>
                      <TableHead>Plantes lues</TableHead>
                      <TableHead>Début</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {lectures.data!.map(l => (
                      <TableRow key={l.id}>
                        <TableCell>{l.id}</TableCell>
                        <TableCell>
                          <Badge variant="outline">{l.etat}</Badge>
                          {l.avancement && l.tourne && (
                            <div className="mt-1 w-40">
                              <Progress value={l.avancement.total ? (100 * l.avancement.fait) / l.avancement.total : 0} />
                              <span className="text-xs text-muted-foreground">
                                {l.avancement.fait} / {l.avancement.total}
                              </span>
                            </div>
                          )}
                        </TableCell>
                        <TableCell>
                          {l.lues} lues, {l.erreurs} en erreur
                          {Number(l.comptes?.plantes_sautees ?? 0) > 0 && `, ${Number(l.comptes?.plantes_sautees)} sautées`}
                          {l.erreurs > 0 && (
                            <Button size="sm" variant="link" className="h-auto p-0 ml-2" onClick={() => setErreursDe(erreursDe === l.id ? null : l.id)}>
                              {erreursDe === l.id ? "masquer" : "voir"}
                            </Button>
                          )}
                        </TableCell>
                        <TableCell className="text-xs">{dateHeure(l.creeLe)}</TableCell>
                        <TableCell>
                          <div className="flex flex-wrap gap-2">
                            <Button size="sm" variant="outline" onClick={() => setApercuDe(l.id)}>
                              <Eye className="h-4 w-4 mr-1" aria-hidden /> Aperçu
                            </Button>
                            {l.actions.reprendre && (
                              <Button size="sm" variant="outline" onClick={() => reprendre.mutate({ lotId: l.id })} disabled={reprendre.isPending}>
                                <RotateCw className="h-4 w-4 mr-1" aria-hidden /> Reprendre
                              </Button>
                            )}
                            {l.actions.abandonner && (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => {
                                  if (window.confirm(`Abandonner la lecture ${l.id} ? Elle ne se reprendra plus et ne pourra pas être appliquée.`)) abandonner.mutate({ lotId: l.id });
                                }}
                                disabled={abandonner.isPending}
                              >
                                <XCircle className="h-4 w-4 mr-1" aria-hidden /> Abandonner
                              </Button>
                            )}
                            {l.actions.relireErreurs && (
                              <Button size="sm" variant="outline" onClick={() => relire.mutate({ lotId: l.id })} disabled={relire.isPending}>
                                <AlertTriangle className="h-4 w-4 mr-1" aria-hidden /> Relire les plantes en erreur
                              </Button>
                            )}
                          </div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            )}
            {erreursDe !== null && <PlantesEnErreur lotId={erreursDe} />}
          </CardContent>
        </Card>

        {apercuDe !== null && <Apercu key={apercuDe} lectureLotId={apercuDe} onApplique={setJournalDe} />}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">3. Applications et journaux</CardTitle>
            <CardDescription>Chaque application est un lot ; son journal dit chaque fiche, chaque couple et chaque lien écrits.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {applications.length === 0 && <p className="text-sm text-muted-foreground">Aucune application.</p>}
            {applications.map(l => (
              <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-2 text-sm">
                <span>
                  Lot {l.id} · {l.etat} · {l.liens} liens · {usd(l.coutUsd)} · {dateHeure(l.creeLe)}
                  {l.avancement && ` · ${l.avancement.message ?? ""}`}
                </span>
                <Button size="sm" variant="outline" onClick={() => setJournalDe(l.id)}>
                  Journal
                </Button>
              </div>
            ))}
            {journalDe !== null && <JournalDuLot key={journalDe} lotId={journalDe} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
