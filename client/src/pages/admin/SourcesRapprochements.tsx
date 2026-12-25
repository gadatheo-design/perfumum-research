/**
 * Administration — Rapprochements proposés pour les sources de Ted (lot L2, étape 4).
 *
 * Une méthode automatique propose, pour le sujet et l'objet de chaque énoncé,
 * une plante, une molécule, un thème, un terme ou un lieu-période. Tout sort
 * « Candidate », sans confiance. Rien n'est appliqué seul : l'énoncé ne change
 * que si on accepte, et sa valeur d'avant est archivée.
 *
 * Lot S1 : deux recherches de plus, les articles cités par le texte des sources et les axes de
 * recherche d'après les étiquettes. Un axe ou un thème se relie au contexte de l'énoncé ; un article
 * est un appui, et l'accepter crée sa notice si elle manque.
 *
 * Suite 2 (12.12) : la section « DOI par le titre » (./sources/DoiParTitre.tsx).
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import { EMPTY_SELECT_VALUE, fromSelectValue, toSelectValue } from "@/lib/selectEmptyValue";
import type { inferRouterOutputs } from "@trpc/server";
import { GitCompareArrows, Loader2, Search, TriangleAlert } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "wouter";
import type { AppRouter } from "../../../../server/routers";
import { Filtre, TAILLE_PAGE } from "./sources/commun";
import { DoiParTitre } from "./sources/DoiParTitre";

type Proposition = inferRouterOutputs<AppRouter>["sourcesTed"]["rapprochements"]["liste"]["lignes"][number];

const STATUT_COULEUR: Record<string, string> = {
  Candidate: "bg-slate-100 text-slate-800 border-slate-300",
  Acceptée: "bg-emerald-100 text-emerald-900 border-emerald-300",
  Rejetée: "bg-rose-100 text-rose-900 border-rose-300",
};

function Ligne({ p }: { p: Proposition }) {
  const utils = trpc.useUtils();
  const decider = trpc.sourcesTed.rapprochements.decider.useMutation({
    onSuccess: () => utils.sourcesTed.rapprochements.invalidate(),
  });
  const [justification, setJustification] = useState("");
  const [confiance, setConfiance] = useState("");
  const envoyer = (decision: "Acceptée" | "Rejetée") =>
    decider.mutate({
      id: p.id,
      decision,
      justification: justification.trim(),
      confiance: (confiance || null) as "Haute" | "Moyenne" | "Basse" | null,
    });

  return (
    <li className="space-y-2 p-3 text-sm" data-rapprochement={p.id}>
      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline" className={STATUT_COULEUR[p.statut] ?? ""}>
          {p.statut}
        </Badge>
        {p.methode === "manuel" ? (
          <Badge variant="secondary">relié à la main</Badge>
        ) : (
          <Badge variant="secondary" title="Proposé par une méthode automatique">
            calculé · {p.methode}
          </Badge>
        )}
        <Link href={`/admin/sources/enonces?id=${p.enonceId}`} className="font-mono text-xs text-primary hover:underline">
          {p.enonceCle}
        </Link>
        {p.typeRelation && <span className="text-xs text-muted-foreground">{p.typeRelation}</span>}
      </div>
      <p className="text-muted-foreground">{p.enonceAssertion}</p>
      <p>
        <span className="text-muted-foreground">{p.champ}</span>
        {p.champ === "sujet" || p.champ === "objet" ? ` : « ${p.valeur ?? "—"} »` : ""} →{" "}
        <strong>
          {p.cibleType} · {p.cibleLibelle ?? p.cibleCle}
        </strong>{" "}
        <span className="font-mono text-xs text-muted-foreground">({p.cibleCle})</span>
      </p>
      {p.indice && <p className="text-xs text-muted-foreground">Indice : {p.indice}</p>}
      {p.justification && (
        <p className="text-xs">
          Décision : {p.justification}
          {p.confiance ? ` (confiance ${p.confiance})` : ""}
        </p>
      )}
      <div className="flex flex-wrap items-end gap-2">
        <div className="min-w-[14rem] flex-1 space-y-1">
          <Label htmlFor={`j-${p.id}`} className="text-xs">
            Justification
          </Label>
          <Input id={`j-${p.id}`} value={justification} maxLength={5000} onChange={e => setJustification(e.target.value)} />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`c-${p.id}`} className="text-xs">
            Confiance
          </Label>
          <Select value={toSelectValue(confiance)} onValueChange={v => setConfiance(fromSelectValue(v))}>
            <SelectTrigger id={`c-${p.id}`} className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={EMPTY_SELECT_VALUE}>vide</SelectItem>
              <SelectItem value="Haute">Haute</SelectItem>
              <SelectItem value="Moyenne">Moyenne</SelectItem>
              <SelectItem value="Basse">Basse</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {p.statut !== "Acceptée" && (
          <Button size="sm" disabled={!justification.trim() || decider.isPending} onClick={() => envoyer("Acceptée")}>
            Accepter
          </Button>
        )}
        {p.statut !== "Rejetée" && (
          <Button size="sm" variant="outline" disabled={!justification.trim() || decider.isPending} onClick={() => envoyer("Rejetée")}>
            Rejeter
          </Button>
        )}
      </div>
      {decider.error && <p className="text-destructive">{decider.error.message}</p>}
    </li>
  );
}

export default function SourcesRapprochements() {
  const [statut, setStatut] = useState("Candidate");
  const [cibleType, setCibleType] = useState("");
  const [methode, setMethode] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const utils = trpc.useUtils();

  const resume = trpc.sourcesTed.rapprochements.resume.useQuery();
  const liste = trpc.sourcesTed.rapprochements.liste.useQuery({
    statut: statut || undefined,
    cibleType: cibleType || undefined,
    methode: methode || undefined,
    q: q.trim() || undefined,
    limite: TAILLE_PAGE,
    decalage: page * TAILLE_PAGE,
  });
  const proposer = trpc.sourcesTed.rapprochements.proposer.useMutation({
    onSuccess: () => utils.sourcesTed.rapprochements.invalidate(),
  });
  const proposerArticles = trpc.sourcesTed.rapprochements.proposerArticles.useMutation({
    onSuccess: () => utils.sourcesTed.rapprochements.invalidate(),
  });
  const proposerAxes = trpc.sourcesTed.rapprochements.proposerAxes.useMutation({
    onSuccess: () => utils.sourcesTed.rapprochements.invalidate(),
  });
  useEffect(() => setPage(0), [statut, cibleType, methode, q]);

  const total = liste.data?.total ?? 0;
  // Les cibles du lot S1 restent au filtre même sans proposition.
  const cibles = resume.data?.parCibleType ?? [];
  const ciblesVides = ["Article", "Axe", "Thème"].filter(c => !cibles.some(x => x.valeur === c)).map(c => ({ valeur: c, n: 0 }));
  const anciens = resume.data?.typesRelation.filter(t => t.ancien) ?? [];

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs
          customItems={[
            { label: "Administration", path: "/admin" },
            { label: "Import des sources de Ted", path: "/admin/sources/import" },
            { label: "Rapprochements proposés" },
          ]}
        />
        <div>
          <div className="flex items-center gap-3 mb-2">
            <GitCompareArrows className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Rapprochements proposés</h1>
          </div>
          <p className="text-muted-foreground">
            Pour le sujet et l'objet de chaque énoncé : une plante ou une molécule (identifiants Wikidata et PubChem d'abord, puis
            noms et synonymes), ou, pour un ancien type de relation, un thème, un terme ou un lieu-période. Tout sort « Candidate »,
            sans confiance ; rien n'est appliqué tant qu'on n'accepte pas, et la valeur d'avant est archivée. Pour une fiche
            importée sans DOI : son DOI cherché dans OpenAlex par le titre (« DOI par le titre »).
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <Link href="/admin/sources/enonces" className="text-primary hover:underline">
              Les énoncés
            </Link>
            <Link href="/admin/sources/documents" className="text-primary hover:underline">
              Les documents
            </Link>
            <Link href="/admin/sources/import" className="text-primary hover:underline">
              L'import
            </Link>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">Chercher</CardTitle>
            <CardDescription>
              Écrit seulement de nouvelles propositions « Candidate ». Une proposition déjà là, acceptée ou rejetée, n'est pas
              refaite ; un champ déjà rapproché n'est plus cherché.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button onClick={() => proposer.mutate()} disabled={proposer.isPending}>
                {proposer.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Chercher des rapprochements
              </Button>
              {proposer.data && (
                <span className="text-sm">
                  {proposer.data.champsExamines} champs examinés, {proposer.data.trouvees} rapprochements trouvés,{" "}
                  {proposer.data.nouvelles} nouveaux.
                </span>
              )}
              {proposer.error && <span className="text-sm text-destructive">{proposer.error.message}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => proposerArticles.mutate()} disabled={proposerArticles.isPending}>
                {proposerArticles.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Proposer les articles cités par les sources
              </Button>
              {proposerArticles.data && (
                <span className="text-sm">
                  {proposerArticles.data.enonces} énoncés citent {proposerArticles.data.dois} DOI et {proposerArticles.data.pmids} PMID ;{" "}
                  {proposerArticles.data.nouvelles} propositions nouvelles, dont {proposerArticles.data.versUneNotice} vers une notice déjà là.
                  {proposerArticles.data.pmidsInconnus.length > 0 && ` PMID inconnus d'OpenAlex : ${proposerArticles.data.pmidsInconnus.join(", ")}.`}
                  {proposerArticles.data.pmidsEnAttente > 0 && ` ${proposerArticles.data.pmidsEnAttente} PMID en attente : le budget du jour est atteint.`}
                </span>
              )}
              {proposerArticles.error && <span className="text-sm text-destructive">{proposerArticles.error.message}</span>}
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <Button variant="outline" onClick={() => proposerAxes.mutate()} disabled={proposerAxes.isPending}>
                {proposerAxes.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Search className="mr-2 h-4 w-4" />}
                Proposer les axes d'après les étiquettes
              </Button>
              {proposerAxes.data && (
                <span className="text-sm">
                  {proposerAxes.data.nouvelles} propositions nouvelles, {proposerAxes.data.dejaProposees} déjà là.
                  {proposerAxes.data.etiquettesSansAxe.length > 0 && ` Étiquettes sans axe : ${proposerAxes.data.etiquettesSansAxe.join(", ")}.`}
                </span>
              )}
              {proposerAxes.error && <span className="text-sm text-destructive">{proposerAxes.error.message}</span>}
            </div>
            {resume.data && (
              <div className="flex flex-wrap gap-2 text-sm">
                {resume.data.parStatut.map(s => (
                  <Badge key={s.valeur ?? ""} variant="outline" className={STATUT_COULEUR[s.valeur ?? ""] ?? ""}>
                    {s.valeur} : {s.n}
                  </Badge>
                ))}
                {resume.data.parCibleType.map(s => (
                  <Badge key={`t-${s.valeur}`} variant="secondary">
                    {s.valeur} : {s.n}
                  </Badge>
                ))}
              </div>
            )}
            {resume.data && !resume.data.rechercheDoi.disponible && (
              <p className="flex items-start gap-2 rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
                <span>
                  {resume.data.entreesSansDoi} Entrée(s) du paquet sans DOI. {resume.data.rechercheDoi.raison}
                </span>
              </p>
            )}
          </CardContent>
        </Card>

        <DoiParTitre />

        {anciens.length > 0 && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">Anciens types de relation ({anciens.length})</CardTitle>
              <CardDescription>
                Un côté « Contexte » (thème, terme et lieu mêlés dans Notion) ou hors des six types : chaque énoncé reçoit des
                propositions de thème, de terme ou de lieu-période à valider.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <div className="max-h-72 overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Type de relation</TableHead>
                      <TableHead className="text-right">Énoncés</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {anciens.map(t => (
                      <TableRow key={t.valeur ?? ""}>
                        <TableCell>{t.valeur}</TableCell>
                        <TableCell className="text-right font-mono">{t.n}</TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">{liste.isLoading ? "…" : `${total} proposition${total > 1 ? "s" : ""}`}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <Filtre id="f-statut" titre="Statut" valeur={statut} onChange={setStatut} options={resume.data?.parStatut ?? []} />
              <Filtre id="f-cible" titre="Type de cible" valeur={cibleType} onChange={setCibleType} options={[...cibles, ...ciblesVides]} />
              <Filtre id="f-methode" titre="Méthode" valeur={methode} onChange={setMethode} options={resume.data?.parMethode ?? []} tous="Toutes" />
              <div className="min-w-[12rem] flex-1 space-y-1">
                <Label htmlFor="f-q">Chercher</Label>
                <Input id="f-q" value={q} onChange={e => setQ(e.target.value)} placeholder="clé, assertion, cible" />
              </div>
            </div>
            <ul className="divide-y rounded-md border">
              {liste.data?.lignes.map(p => (
                <Ligne key={p.id} p={p} />
              ))}
              {liste.data && liste.data.lignes.length === 0 && <li className="p-3 text-sm text-muted-foreground">Aucune proposition.</li>}
            </ul>
            {total > TAILLE_PAGE && (
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                  Précédentes
                </Button>
                <span>
                  {page * TAILLE_PAGE + 1}–{Math.min(total, (page + 1) * TAILLE_PAGE)} sur {total}
                </span>
                <Button variant="outline" size="sm" disabled={(page + 1) * TAILLE_PAGE >= total} onClick={() => setPage(p => p + 1)}>
                  Suivantes
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
