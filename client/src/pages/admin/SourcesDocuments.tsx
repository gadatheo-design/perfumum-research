/**
 * Administration — Documents de travail de Ted (lot L2, étape 3).
 *
 * Analyses, résumés, synthèses, fiches… importés de Notion. On filtre par
 * type, nature, statut et origine ; on lit le texte ; on marque un document
 * « exclu » ou « intégré » et on remplit son origine (rédigé par Ted, produit
 * par une IA, mixte, inconnue). Chaque changement archive la valeur d'avant.
 * Un document de travail n'est jamais public : cette page ne le rend pas.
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
import { FileText, Loader2, Lock } from "lucide-react";
import { useEffect, useState } from "react";
import ReactMarkdown from "react-markdown";
import { Link, useSearch } from "wouter";
import {
  BadgeOrigineDocument,
  BadgeStatutEnonce,
  Filtre,
  nombreDeLaRequete,
  ORIGINE_DOCUMENT_LIBELLE,
  STATUT_DOCUMENT_LIBELLE,
  TAILLE_PAGE,
} from "./sources/commun";

function Detail({ id }: { id: number }) {
  const utils = trpc.useUtils();
  const doc = trpc.sourcesTed.documents.lire.useQuery({ id });
  const modifier = trpc.sourcesTed.documents.modifier.useMutation({
    onSuccess: () => utils.sourcesTed.documents.invalidate(),
  });
  const [statut, setStatut] = useState("");
  const [origine, setOrigine] = useState("");
  const [origineIa, setOrigineIa] = useState("");

  useEffect(() => {
    if (doc.data) {
      setStatut(doc.data.statut);
      setOrigine(doc.data.origine ?? "");
      setOrigineIa(doc.data.origineIa ?? "");
    }
  }, [doc.data]);

  if (doc.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (!doc.data) return <p className="text-sm text-muted-foreground">Document introuvable.</p>;
  const d = doc.data;
  const avecIa = origine === "ia" || origine === "mixte";
  const change =
    statut !== d.statut || (origine || null) !== d.origine || (avecIa ? origineIa.trim() || null : null) !== (avecIa ? d.origineIa : null);

  return (
    <Card data-document={d.notionId}>
      <CardHeader>
        <CardTitle className="text-lg">{d.titre}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">importé · Notion (Ted)</Badge>
          <BadgeOrigineDocument origine={d.origine} origineIa={d.origineIa} />
          <Badge variant="outline">{STATUT_DOCUMENT_LIBELLE[d.statut] ?? d.statut}</Badge>
          <Badge variant="outline" className="gap-1">
            <Lock className="h-3 w-3" /> {d.public ? "public" : "non public"}
          </Badge>
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
          <dt className="text-muted-foreground">Identifiant Notion</dt>
          <dd className="font-mono break-all">{d.notionId}</dd>
          <dt className="text-muted-foreground">Type · nature</dt>
          <dd>
            {d.type ?? "—"} · {d.nature ?? "—"}
          </dd>
          <dt className="text-muted-foreground">Rubrique</dt>
          <dd>{d.rubrique ?? "—"}</dd>
          {d.pourquoi && (
            <>
              <dt className="text-muted-foreground">Signalé</dt>
              <dd>{d.pourquoi}</dd>
            </>
          )}
          {d.indicesOrigine != null && (
            <>
              <dt className="text-muted-foreground">Indices d'origine</dt>
              <dd className="break-words">
                {Array.isArray(d.indicesOrigine) ? (d.indicesOrigine as unknown[]).map(String).join(" · ") : String(JSON.stringify(d.indicesOrigine))}
              </dd>
            </>
          )}
          <dt className="text-muted-foreground">Paquet</dt>
          <dd>{d.paquetOrigine ?? "—"}</dd>
        </dl>

        <section className="space-y-2 rounded-md border p-3">
          <h3 className="font-medium">Classer</h3>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 min-w-[10rem]">
              <Label htmlFor="doc-statut">Statut</Label>
              <Select value={statut} onValueChange={setStatut}>
                <SelectTrigger id="doc-statut">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUT_DOCUMENT_LIBELLE).map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1 min-w-[12rem]">
              <Label htmlFor="doc-origine">Origine</Label>
              <Select value={toSelectValue(origine)} onValueChange={v => setOrigine(fromSelectValue(v))}>
                <SelectTrigger id="doc-origine">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={EMPTY_SELECT_VALUE}>non renseignée</SelectItem>
                  {Object.entries(ORIGINE_DOCUMENT_LIBELLE).map(([v, l]) => (
                    <SelectItem key={v} value={v}>
                      {l}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {avecIa && (
              <div className="space-y-1 min-w-[12rem] flex-1">
                <Label htmlFor="doc-ia">Quelle IA</Label>
                <Input id="doc-ia" value={origineIa} maxLength={255} onChange={e => setOrigineIa(e.target.value)} placeholder="nom du modèle, si connu" />
              </div>
            )}
            <Button
              disabled={!change || modifier.isPending}
              onClick={() =>
                modifier.mutate({
                  id: d.id,
                  statut: statut as "a_classer" | "integre" | "exclu",
                  origine: (origine || null) as "ted" | "ia" | "mixte" | "inconnue" | null,
                  origineIa: avecIa ? origineIa.trim() || null : null,
                })
              }
            >
              {modifier.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enregistrer
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">La valeur d'avant est archivée. Le document reste non public.</p>
          {modifier.error && <p className="text-sm text-destructive">{modifier.error.message}</p>}
        </section>

        <section className="space-y-1">
          <h3 className="font-medium">Entrées ({d.entrees.length})</h3>
          {d.entrees.length === 0 ? (
            <p className="text-sm text-muted-foreground">Aucune.</p>
          ) : (
            <ul className="space-y-1 text-sm">
              {d.entrees.map(e => (
                <li key={e.id}>
                  <Link href={`/admin/sources/entrees/${e.id}`} className="text-primary hover:underline">
                    {e.cle ? `${e.cle} · ` : ""}
                    {e.titre}
                  </Link>
                  {e.annee ? ` (${e.annee})` : ""}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="space-y-1">
          <h3 className="font-medium">
            Énoncés ({d.enonces.length}){" "}
            {d.enonces.length > 0 && (
              <Link href={`/admin/sources/enonces?document=${d.id}`} className="text-sm font-normal text-primary hover:underline">
                les relire
              </Link>
            )}
          </h3>
          <ul className="space-y-1 text-sm">
            {d.enonces.map(e => (
              <li key={e.id} className="flex flex-wrap items-start gap-2">
                <BadgeStatutEnonce statut={e.statut} />
                <span className="font-mono text-xs">{e.cle}</span>
                <span>{e.assertion}</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-1">
          <h3 className="font-medium">Texte</h3>
          {d.texteMarkdown ? (
            <article className="prose prose-sm max-w-none rounded-md border p-4 max-h-[70vh] overflow-auto break-words">
              <ReactMarkdown>{d.texteMarkdown}</ReactMarkdown>
            </article>
          ) : (
            <p className="text-sm text-muted-foreground">Pas de texte.</p>
          )}
        </section>
      </CardContent>
    </Card>
  );
}

export default function SourcesDocuments() {
  const search = useSearch();
  const [type, setType] = useState("");
  const [nature, setNature] = useState("");
  const [statut, setStatut] = useState("");
  const [origine, setOrigine] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [choisi, setChoisi] = useState<number | null>(() => nombreDeLaRequete(search, "id"));

  const filtres = trpc.sourcesTed.documents.filtres.useQuery();
  const liste = trpc.sourcesTed.documents.liste.useQuery({
    type: type || undefined,
    nature: nature || undefined,
    statut: statut || undefined,
    origine: origine || undefined,
    q: q.trim() || undefined,
    limite: TAILLE_PAGE,
    decalage: page * TAILLE_PAGE,
  });
  useEffect(() => setPage(0), [type, nature, statut, origine, q]);

  const total = liste.data?.total ?? 0;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs
          customItems={[
            { label: "Administration", path: "/admin" },
            { label: "Import des sources de Ted", path: "/admin/sources/import" },
            { label: "Documents de travail" },
          ]}
        />
        <div>
          <div className="flex items-center gap-3 mb-2">
            <FileText className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Documents de travail de Ted</h1>
          </div>
          <p className="text-muted-foreground">
            Analyses, résumés, synthèses, bibliographies et fiches importés de Notion. Aucun n'est public. On les classe (à classer,
            intégré, exclu) et on dit qui les a écrits ; chaque changement archive la valeur d'avant.
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <Link href="/admin/sources/enonces" className="text-primary hover:underline">
              Les énoncés
            </Link>
            <Link href="/admin/sources/import" className="text-primary hover:underline">
              L'import
            </Link>
          </div>
        </div>

        <Card>
          <CardContent className="pt-6">
            <div className="flex flex-wrap items-end gap-3">
              <Filtre id="f-type" titre="Type" valeur={type} onChange={setType} options={filtres.data?.types ?? []} />
              <Filtre id="f-nature" titre="Nature" valeur={nature} onChange={setNature} options={filtres.data?.natures ?? []} />
              <Filtre
                id="f-statut"
                titre="Statut"
                valeur={statut}
                onChange={setStatut}
                options={filtres.data?.statuts ?? []}
                libelles={STATUT_DOCUMENT_LIBELLE}
              />
              <Filtre
                id="f-origine"
                titre="Origine"
                valeur={origine}
                onChange={setOrigine}
                options={filtres.data?.origines ?? []}
                libelles={ORIGINE_DOCUMENT_LIBELLE}
                tous="Toutes"
                extra={[{ valeur: "aucune", libelle: "non renseignée" }]}
              />
              <div className="space-y-1 min-w-[12rem] flex-1">
                <Label htmlFor="f-q">Chercher</Label>
                <Input id="f-q" value={q} onChange={e => setQ(e.target.value)} placeholder="titre, identifiant, rubrique" />
              </div>
            </div>
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="text-lg">
                {liste.isLoading ? "…" : `${total} document${total > 1 ? "s" : ""}`}
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="max-h-[70vh] overflow-auto rounded-md border">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Titre</TableHead>
                      <TableHead>Statut</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {liste.data?.lignes.map(d => (
                      <TableRow
                        key={d.id}
                        className={`cursor-pointer ${choisi === d.id ? "bg-muted" : ""}`}
                        onClick={() => setChoisi(d.id)}
                        data-notion-id={d.notionId}
                      >
                        <TableCell className="align-top">
                          <button type="button" className="text-left hover:underline" onClick={() => setChoisi(d.id)}>
                            {d.titre}
                          </button>
                          <div className="text-xs text-muted-foreground">
                            {[d.type, d.nature].filter(Boolean).join(" · ")}
                            {` · ${d.entrees} Entrée${d.entrees > 1 ? "s" : ""}, ${d.enonces} énoncé${d.enonces > 1 ? "s" : ""}`}
                          </div>
                          {d.pourquoi && <div className="text-xs text-amber-800">{d.pourquoi}</div>}
                        </TableCell>
                        <TableCell className="align-top whitespace-nowrap text-sm">
                          {STATUT_DOCUMENT_LIBELLE[d.statut] ?? d.statut}
                          <div className="text-xs text-muted-foreground">{d.origine ? ORIGINE_DOCUMENT_LIBELLE[d.origine] ?? d.origine : "origine ?"}</div>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </div>
              {total > TAILLE_PAGE && (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                    Précédents
                  </Button>
                  <span>
                    {page * TAILLE_PAGE + 1}–{Math.min(total, (page + 1) * TAILLE_PAGE)} sur {total}
                  </span>
                  <Button variant="outline" size="sm" disabled={(page + 1) * TAILLE_PAGE >= total} onClick={() => setPage(p => p + 1)}>
                    Suivants
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
          <div className="min-w-0">
            {choisi ? (
              <Detail id={choisi} />
            ) : (
              <p className="text-sm text-muted-foreground">Choisir un document pour le lire.</p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
