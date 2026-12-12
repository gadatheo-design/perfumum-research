/**
 * Administration — Pilote de la littérature reliée (lot L, étape 2).
 *
 * Pour une plante, une molécule ou un axe, cinq méthodes cherchent des articles et des phrases
 * qui les relient, et rendent des candidats à relire :
 *   A. LOTUS par Wikidata (les énoncés « trouvé dans » et leur référence) ;
 *   B. OpenAlex, et les phrases exactes du titre et du résumé qui nomment l'entité ;
 *   C. les annotations d'Europe PMC (composés chimiques et organismes) ;
 *   D. les liens déjà en base, et le DOI de chaque fiche contrôlé dans OpenAlex ;
 *   E. pour un axe, la recherche sémantique d'OpenAlex (des suggestions).
 * À part, « Contrôler tous les DOI » relit les DOI de toutes les fiches.
 *
 * Le pilote n'écrit rien : les candidats s'affichent et se téléchargent en TSV. Depuis le lot L3,
 * « Enregistrer les candidats » les écrit, selon les décisions de Ted (12.12) : A, B, C et E
 * deviennent des liens automatiques ; les autres entités nommées dans une phrase ou reconnues dans
 * un passage, et C sur un axe (non mesuré), restent des propositions ; D ne change rien.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Progress } from "@/components/ui/progress";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { isSourceUnavailableError } from "@/hooks/useServices";
import { trpc } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import { Download, FileSearch, Loader2, Play, Search } from "lucide-react";
import { useMemo, useState, type FormEvent } from "react";
import { Link } from "wouter";
import type { AppRouter } from "../../../../server/routers";

type Sorties = inferRouterOutputs<AppRouter>["bibliographyPilot"];
type Resultat = Sorties["lancer"];
type Candidat = Resultat["candidats"][number];
type Controle = Sorties["controlerLesDoi"];
type TypeEntite = "plante" | "molecule" | "axe";
type EntiteChoisie = Sorties["chercher"][number];

const TYPES: { value: TypeEntite; label: string }[] = [
  { value: "plante", label: "Plante" },
  { value: "molecule", label: "Molécule" },
  { value: "axe", label: "Axe de recherche" },
];

const METHODES = ["A", "B", "C", "D", "E"] as const;

/** Les candidats affichés dans la page ; le fichier TSV les porte tous. */
const CANDIDATS_AFFICHES = 300;
const LIGNES_DE_CONTROLE_AFFICHEES = 200;

const ETAT_CLASSE: Record<string, string> = {
  faite: "bg-green-500/10 text-green-700 border-green-500/30 dark:text-green-400",
  "sans objet": "bg-muted text-muted-foreground border-border",
  interrompue: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400",
  "source injoignable": "bg-red-500/10 text-red-700 border-red-500/30 dark:text-red-400",
  "non lancée": "bg-muted text-muted-foreground border-border",
};

/** D'où vient un candidat (règle 8) : un lien déjà en base, ou ce qu'une source externe propose. */
function provenance(candidat: Candidat): { label: string; classe: string } {
  if (candidat.methode === "D") return { label: "déjà en base", classe: "bg-blue-500/10 text-blue-700 border-blue-500/30 dark:text-blue-400" };
  if (candidat.methode === "E") return { label: "suggestion, à relire", classe: "bg-purple-500/10 text-purple-700 border-purple-500/30 dark:text-purple-400" };
  return { label: "source externe, à relire", classe: "bg-amber-500/10 text-amber-700 border-amber-500/30 dark:text-amber-400" };
}

function identifiantDePassage(): string {
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function telecharger(contenu: string, nom: string) {
  const blob = new Blob([contenu], { type: "text/tab-separated-values;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const lien = document.createElement("a");
  lien.href = url;
  lien.download = nom;
  document.body.appendChild(lien);
  lien.click();
  lien.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

const usd = (n: number) => `${n.toFixed(4)} $`;
const secondes = (ms: number) => `${(ms / 1000).toFixed(1)} s`;
const jour = (date: string) => date.slice(0, 19).replace(/[:T]/g, "-");

function MessageDErreur({ erreur }: { erreur: unknown }) {
  if (!erreur) return null;
  const message = erreur instanceof Error ? erreur.message : "Erreur inconnue.";
  return (
    <p role="alert" className="text-sm text-destructive mt-3" data-source-injoignable={isSourceUnavailableError(erreur) ? "oui" : undefined}>
      {isSourceUnavailableError(erreur) ? `Source injoignable : ${message}` : message}
    </p>
  );
}

function Lien({ doi, openalexId }: { doi: string; openalexId: string }) {
  if (doi) {
    return (
      <a className="underline break-all" href={`https://doi.org/${doi}`} target="_blank" rel="noreferrer">
        {doi}
      </a>
    );
  }
  if (openalexId) {
    return (
      <a className="underline break-all" href={openalexId} target="_blank" rel="noreferrer">
        {openalexId.replace("https://openalex.org/", "")}
      </a>
    );
  }
  return <span className="text-muted-foreground">—</span>;
}

/** Lot L3 : « Enregistrer les candidats » de l'entité, selon les décisions de Ted. */
function EnregistrerLesCandidats({ type, id }: { type: TypeEntite; id: number }) {
  const enregistrer = trpc.litterature.candidats.enregistrer.useMutation({ retry: false });
  const r = enregistrer.data;
  return (
    <div className="rounded-md border p-3 space-y-2" data-pilote="enregistrer">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground max-w-3xl">
          Enregistrer : A, B, C et E deviennent des liens <strong>automatiques</strong>, affichés sur la fiche et étiquetés comme tels.
          Les autres entités nommées dans une phrase ou reconnues dans un passage, et C sur un axe, restent <strong>proposées</strong>.
          Un lien qui existe déjà n'est pas refait.
        </p>
        <Button onClick={() => enregistrer.mutate({ type, id })} disabled={enregistrer.isPending || !(id > 0)}>
          {enregistrer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
          Enregistrer les candidats
        </Button>
      </div>
      {enregistrer.error && <p className="text-sm text-red-700 dark:text-red-400">{enregistrer.error.message}</p>}
      {r && (
        <p className="text-sm" data-lot={r.lotId}>
          Lot {r.lotId} : {Number(r.comptes.liens_automatiques ?? 0)} liens automatiques, {Number(r.comptes.liens_proposes ?? 0)} proposés,{" "}
          {Number(r.comptes.liens_deja_la ?? 0)} déjà là ; {Number(r.comptes.fiches_creees ?? 0)} fiches créées, {Number(r.comptes.couples_crees ?? 0)} couples
          plante–molécule créés. Coût {usd(r.coutUsd)}.{" "}
          <Link className="underline" href={`/admin/bibliographie/controle?lot=${r.lotId}`}>
            Voir les liens du lot
          </Link>
        </p>
      )}
    </div>
  );
}

function Resultats({ resultat }: { resultat: Resultat }) {
  const [filtre, setFiltre] = useState<string>("tous");
  const visibles = useMemo(
    () => (filtre === "tous" ? resultat.candidats : resultat.candidats.filter(c => c.methode === filtre)),
    [filtre, resultat]
  );
  const nomDuFichier = `pilote-${resultat.entite.type}-${resultat.entite.id}-${jour(resultat.date)}.tsv`;

  return (
    <Card data-pilote="resultat">
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <CardTitle className="text-lg">
              {resultat.candidats.length} candidats pour « {resultat.entite.nom} »
            </CardTitle>
            <CardDescription>
              {resultat.appelsOpenAlex} appels à OpenAlex (au plus {resultat.maxAppelsOpenAlex}), coût {usd(resultat.coutOpenAlexUsd)} ;
              durée {secondes(resultat.dureeMs)} (au plus {secondes(resultat.dureeMaxMs)}). Candidats à relire : le pilote n'écrit rien en base.
            </CardDescription>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={() => telecharger(resultat.tsv, nomDuFichier)}>
              <Download className="h-4 w-4 mr-2" aria-hidden />
              Télécharger les candidats (TSV)
            </Button>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        <EnregistrerLesCandidats type={resultat.entite.type} id={resultat.entite.id} />
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Méthode</TableHead>
              <TableHead>État</TableHead>
              <TableHead className="text-right">Candidats</TableHead>
              <TableHead>Bilan</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {resultat.methodes.map(m => (
              <TableRow key={m.methode} data-pilote-methode={m.methode} data-etat={m.etat} data-candidats={m.candidats}>
                <TableCell className="font-medium whitespace-normal">
                  {m.methode}. {m.titre}
                </TableCell>
                <TableCell>
                  <Badge variant="outline" className={ETAT_CLASSE[m.etat] ?? ""}>
                    {m.etat}
                  </Badge>
                </TableCell>
                <TableCell className="text-right">{m.candidats}</TableCell>
                <TableCell className="text-sm text-muted-foreground whitespace-normal min-w-[16rem]">{m.note}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Filtrer par méthode">
          {["tous", ...METHODES].map(m => (
            <Button key={m} size="sm" variant={filtre === m ? "default" : "outline"} onClick={() => setFiltre(m)} aria-pressed={filtre === m}>
              {m === "tous" ? `Toutes (${resultat.candidats.length})` : `${m} (${resultat.candidats.filter(c => c.methode === m).length})`}
            </Button>
          ))}
        </div>

        {visibles.length > CANDIDATS_AFFICHES && (
          <p className="text-sm text-muted-foreground">
            {CANDIDATS_AFFICHES} premiers candidats affichés sur {visibles.length} ; le fichier TSV les porte tous.
          </p>
        )}

        {visibles.length === 0 ? (
          <p className="text-sm text-muted-foreground">Aucun candidat.</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Méthode</TableHead>
                  <TableHead>Provenance</TableHead>
                  <TableHead>Article</TableHead>
                  <TableHead>Extrait</TableHead>
                  <TableHead>Autres entités</TableHead>
                  <TableHead>Lien en base</TableHead>
                  <TableHead>Détail</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibles.slice(0, CANDIDATS_AFFICHES).map((c, index) => {
                  const p = provenance(c);
                  return (
                    <TableRow key={index} data-pilote="candidat" className="align-top">
                      <TableCell className="font-medium">{c.methode}</TableCell>
                      <TableCell>
                        <Badge variant="outline" className={p.classe}>
                          {p.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="min-w-[16rem] text-sm whitespace-normal">
                        <div className="font-medium">{c.titre || "—"}</div>
                        <div className="text-muted-foreground">
                          {[c.annee, c.revue].filter(Boolean).join(" · ")}
                          {c.pmid ? ` · PMID ${c.pmid}` : ""}
                          {c.acces_ouvert === "oui" ? " · accès ouvert" : ""}
                        </div>
                        <Lien doi={c.doi} openalexId={c.openalex_id} />
                      </TableCell>
                      <TableCell className="min-w-[16rem] text-sm whitespace-normal">
                        {c.extrait ? (
                          <>
                            <span className="text-muted-foreground">{c.position === "titre" ? "Titre : " : c.position === "resume" ? "Résumé : " : c.position ? `${c.position} : ` : ""}</span>« {c.extrait} »
                          </>
                        ) : (
                          <span className="text-muted-foreground">—</span>
                        )}
                      </TableCell>
                      <TableCell className="text-sm whitespace-normal min-w-[10rem]">{c.autres_entites || "—"}</TableCell>
                      <TableCell className="text-sm whitespace-normal min-w-[10rem]">{c.lien_en_base}</TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-normal min-w-[14rem]">{c.detail_source}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

function ControleDesDoi() {
  const controle = trpc.bibliographyPilot.controlerLesDoi.useMutation({ retry: false });
  const resultat: Controle | undefined = controle.data;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">Contrôler tous les DOI</CardTitle>
        <CardDescription>
          Lit auprès d'OpenAlex, par lots de cent, tous les DOI des fiches de la bibliographie, et relève les titres ou les années
          qui ne concordent pas, les DOI inconnus, et les DOI portés par plusieurs fiches. Rien n'est corrigé.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => controle.mutate({})} disabled={controle.isPending}>
            {controle.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <FileSearch className="h-4 w-4 mr-2" aria-hidden />}
            Contrôler tous les DOI
          </Button>
          {resultat && (
            <Button variant="outline" onClick={() => telecharger(resultat.tsv, `controle-doi-${jour(resultat.date)}.tsv`)}>
              <Download className="h-4 w-4 mr-2" aria-hidden />
              Télécharger le contrôle (TSV)
            </Button>
          )}
        </div>
        <MessageDErreur erreur={controle.error} />
        {resultat && (
          <div className="space-y-3" data-pilote="controle" data-fiches={resultat.fiches}>
            <p className="text-sm">
              {resultat.fiches} fiches portent un DOI ({resultat.doiDistincts} DOI distincts) ; {resultat.doiControles} contrôlés,{" "}
              {resultat.concordants} fiches concordantes. Désaccords de titre : {resultat.comptes.titre} ; d'année : {resultat.comptes.annee} ;
              DOI introuvables : {resultat.comptes.introuvable} ; fiches dont le DOI est porté par une autre : {resultat.comptes.doi_en_double} ;
              DOI illisibles : {resultat.comptes.doi_illisible}. {resultat.appelsOpenAlex} appels, coût {usd(resultat.coutOpenAlexUsd)},
              durée {secondes(resultat.dureeMs)}.
            </p>
            {resultat.note && <p className="text-sm text-amber-700 dark:text-amber-400">{resultat.note}</p>}
            {resultat.lignes.length > 0 && (
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Problème</TableHead>
                      <TableHead>DOI</TableHead>
                      <TableHead>Fiche</TableHead>
                      <TableHead>Titre de la fiche</TableHead>
                      <TableHead>Titre dans OpenAlex</TableHead>
                      <TableHead>Années</TableHead>
                      <TableHead>Autres fiches</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {resultat.lignes.slice(0, LIGNES_DE_CONTROLE_AFFICHEES).map((l, index) => (
                      <TableRow key={index} className="align-top text-sm [&>td]:whitespace-normal">
                        <TableCell>{l.probleme}</TableCell>
                        <TableCell className="break-all">{l.doi}</TableCell>
                        <TableCell>{l.fiche_id}</TableCell>
                        <TableCell>{l.titre_fiche}</TableCell>
                        <TableCell>{l.titre_openalex}</TableCell>
                        <TableCell>
                          {l.annee_fiche || "—"} / {l.annee_openalex || "—"}
                        </TableCell>
                        <TableCell>{l.autres_fiches}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
                {resultat.lignes.length > LIGNES_DE_CONTROLE_AFFICHEES && (
                  <p className="text-sm text-muted-foreground mt-2">
                    {LIGNES_DE_CONTROLE_AFFICHEES} premières lignes affichées sur {resultat.lignes.length} ; le fichier TSV les porte toutes.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export default function BibliographiePilote() {
  const [type, setType] = useState<TypeEntite>("plante");
  const [saisie, setSaisie] = useState("");
  const [recherche, setRecherche] = useState<{ type: TypeEntite; saisie: string } | null>(null);
  const [choisie, setChoisie] = useState<EntiteChoisie | null>(null);
  const [maxAppels, setMaxAppels] = useState("20");
  const [passageId, setPassageId] = useState<string | null>(null);

  const trouvees = trpc.bibliographyPilot.chercher.useQuery(recherche ?? { type: "plante", saisie: "-" }, {
    enabled: recherche !== null,
    retry: false,
    refetchOnWindowFocus: false,
  });
  const lancer = trpc.bibliographyPilot.lancer.useMutation({ retry: false });
  const progression = trpc.bibliographyPilot.progression.useQuery(
    { passageId: passageId ?? "passage-0000" },
    { enabled: passageId !== null && lancer.isPending, refetchInterval: 1000, retry: false, refetchOnWindowFocus: false }
  );

  const chercher = (event: FormEvent) => {
    event.preventDefault();
    const texte = saisie.trim();
    if (!texte) return;
    setChoisie(null);
    setRecherche({ type, saisie: texte });
  };

  const demarrer = () => {
    if (!choisie) return;
    const id = identifiantDePassage();
    setPassageId(id);
    const max = Number(maxAppels);
    lancer.mutate({
      type: choisie.type,
      id: choisie.id,
      passageId: id,
      maxAppelsOpenAlex: Number.isInteger(max) && max >= 0 && max <= 50 ? max : undefined,
    });
  };

  const etape = progression.data;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs customItems={[{ label: "Administration", path: "/admin" }, { label: "Pilote de la littérature reliée" }]} />

        <div>
          <div className="flex items-center gap-3 mb-2">
            <FileSearch className="h-8 w-8 text-primary" aria-hidden />
            <h1 className="text-3xl font-bold">Pilote de la littérature reliée</h1>
          </div>
          <p className="text-muted-foreground">
            Pour une plante, une molécule ou un axe, cherche des articles et des phrases qui les relient : LOTUS par Wikidata (A),
            OpenAlex et phrases exactes (B), annotations d'Europe PMC (C), liens déjà en base et contrôle de leur DOI (D), recherche
            sémantique pour un axe (E). Les candidats viennent de sources externes et sont à relire : rien n'est écrit en base. Un
            passage dure au plus une minute ; un second passage dans les 24 heures sort du cache.
          </p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Entité</CardTitle>
            <CardDescription>Par son nom ou son identifiant (pour une molécule, aussi le numéro CAS ; pour un axe, son code).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={chercher} className="flex flex-wrap items-end gap-3">
              <div className="space-y-1">
                <Label htmlFor="pilote-type">Type</Label>
                <Select value={type} onValueChange={valeur => setType(valeur as TypeEntite)}>
                  <SelectTrigger id="pilote-type" className="w-48">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TYPES.map(t => (
                      <SelectItem key={t.value} value={t.value}>
                        {t.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1 grow min-w-[12rem]">
                <Label htmlFor="pilote-saisie">Nom ou identifiant</Label>
                <Input id="pilote-saisie" data-pilote="saisie" value={saisie} onChange={e => setSaisie(e.target.value)} maxLength={200} />
              </div>
              <Button type="submit" variant="outline" disabled={!saisie.trim()}>
                <Search className="h-4 w-4 mr-2" aria-hidden />
                Chercher
              </Button>
            </form>

            {trouvees.isFetching && (
              <p className="flex items-center gap-2 text-sm text-muted-foreground">
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> Recherche…
              </p>
            )}
            <MessageDErreur erreur={trouvees.error} />
            {recherche && trouvees.data && trouvees.data.length === 0 && <p className="text-sm text-muted-foreground">Aucune entité trouvée.</p>}
            {trouvees.data && trouvees.data.length > 0 && (
              <ul className="flex flex-wrap gap-2" aria-label="Entités trouvées">
                {trouvees.data.map(e => (
                  <li key={`${e.type}-${e.id}`}>
                    <Button
                      size="sm"
                      variant={choisie?.type === e.type && choisie.id === e.id ? "default" : "outline"}
                      data-pilote="entite"
                      data-entite-id={e.id}
                      aria-pressed={choisie?.type === e.type && choisie.id === e.id}
                      onClick={() => setChoisie(e)}
                    >
                      {e.nom} <span className="ml-1 text-xs opacity-70">n° {e.id}{e.detail ? ` · ${e.detail}` : ""}</span>
                    </Button>
                  </li>
                ))}
              </ul>
            )}

            <div className="flex flex-wrap items-end gap-3 border-t pt-4">
              <div className="space-y-1">
                <Label htmlFor="pilote-max">Appels OpenAlex au plus</Label>
                <Input id="pilote-max" type="number" min={0} max={50} className="w-32" value={maxAppels} onChange={e => setMaxAppels(e.target.value)} />
              </div>
              <Button onClick={demarrer} disabled={!choisie || lancer.isPending}>
                {lancer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" aria-hidden /> : <Play className="h-4 w-4 mr-2" aria-hidden />}
                Lancer
              </Button>
              <span className="text-sm text-muted-foreground">
                {choisie ? `Entité choisie : ${choisie.nom} (${choisie.type} n° ${choisie.id})` : "Choisir d'abord une entité."}
              </span>
            </div>

            {lancer.isPending && (
              <div className="space-y-2" aria-live="polite" data-pilote="progression">
                <Progress value={((etape?.faites.length ?? 0) / METHODES.length) * 100} />
                <p className="text-sm text-muted-foreground">
                  {etape
                    ? `${etape.message} — méthodes faites : ${etape.faites.join(", ") || "aucune"} ; ${etape.candidats} candidats ; ${etape.appelsOpenAlex} appels à OpenAlex ; ${secondes(etape.ecouleMs)}.`
                    : "Démarrage du passage…"}
                </p>
              </div>
            )}
            <MessageDErreur erreur={lancer.error} />
          </CardContent>
        </Card>

        {lancer.data && !lancer.isPending && <Resultats resultat={lancer.data} />}

        <ControleDesDoi />
      </div>
    </div>
  );
}
