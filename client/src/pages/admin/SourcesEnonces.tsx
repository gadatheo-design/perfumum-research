/**
 * Administration — Énoncés du corpus de Ted (lot L2, étape 3).
 *
 * Filtres par statut, type de relation, document et Entrée. On change un
 * statut (Canonique, À vérifier, Rejetée) avec une date et une justification ;
 * la valeur d'avant est archivée. « Candidate » ne se donne pas ici : c'est le
 * statut de ce qu'une méthode propose.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { trpc } from "@/lib/trpc";
import { Loader2, ScrollText, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Link, useSearch } from "wouter";
import {
  BadgeProvenanceEnonce,
  BadgeStatutEnonce,
  dateDuJour,
  Filtre,
  nombreDeLaRequete,
  TAILLE_PAGE,
} from "./sources/commun";

const STATUTS_VALIDATION = ["Canonique", "À vérifier", "Rejetée"] as const;
type StatutValidation = (typeof STATUTS_VALIDATION)[number];

const CHAMPS: Array<[string, string]> = [
  ["sujet", "Sujet"],
  ["predicat", "Prédicat"],
  ["objet", "Objet"],
  ["typeRelation", "Type de relation"],
  ["niveauPreuve", "Niveau de preuve"],
  ["confiance", "Confiance"],
  ["sourcesTexte", "Sources"],
  ["mecanisme", "Mécanisme"],
  ["conditions", "Conditions"],
  ["typeTransformation", "Type de transformation"],
  ["entreeAvantTransformation", "Entrée avant transformation"],
  ["entreeApresTransformation", "Entrée après transformation"],
  ["produitsEmissions", "Produits ou émissions"],
  ["effetOlfactif", "Effet olfactif"],
  ["echelle", "Échelle"],
  ["reversibilite", "Réversibilité"],
  ["processusCentral", "Processus central"],
  ["sujetSurLeSite", "Sujet sur le site"],
  ["objetSurLeSite", "Objet sur le site"],
  ["extrait", "Extrait exact"],
];

function Detail({ id }: { id: number }) {
  const utils = trpc.useUtils();
  const e = trpc.sourcesTed.enonces.lire.useQuery({ id });
  const changer = trpc.sourcesTed.enonces.changerStatut.useMutation({
    onSuccess: () => utils.sourcesTed.enonces.invalidate(),
  });
  const [statut, setStatut] = useState<StatutValidation>("Canonique");
  const [date, setDate] = useState(dateDuJour());
  const [justification, setJustification] = useState("");

  useEffect(() => {
    setJustification("");
    setDate(dateDuJour());
    changer.reset();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  if (e.isLoading) return <Loader2 className="h-5 w-5 animate-spin" />;
  if (!e.data) return <p className="text-sm text-muted-foreground">Énoncé introuvable.</p>;
  const d = e.data as typeof e.data & Record<string, unknown>;

  return (
    <Card data-enonce={d.cle}>
      <CardHeader>
        <CardDescription className="flex flex-wrap items-center gap-2">
          <span className="font-mono">{d.cle}</span>
          <BadgeStatutEnonce statut={d.statut} />
          <BadgeProvenanceEnonce methode={d.methode} valide={!!d.statutModifieLe} />
        </CardDescription>
        <CardTitle className="text-lg leading-snug">{d.assertion}</CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[12rem_1fr]">
          {CHAMPS.filter(([k]) => d[k] != null && d[k] !== "").map(([k, l]) => (
            <div key={k} className="contents">
              <dt className="text-muted-foreground">{l}</dt>
              <dd className="break-words whitespace-pre-line">{String(d[k])}</dd>
            </div>
          ))}
          {d.etiquettes.length > 0 && (
            <>
              <dt className="text-muted-foreground">Étiquettes</dt>
              <dd className="flex flex-wrap gap-1">
                {d.etiquettes.map(t => (
                  <Badge key={t} variant="outline">
                    {t}
                  </Badge>
                ))}
              </dd>
            </>
          )}
          {(["sujet", "objet"] as const).map(c =>
            d[`${c}RefId`] != null ? (
              <div key={c} className="contents">
                <dt className="text-muted-foreground">{c === "sujet" ? "Sujet rapproché" : "Objet rapproché"}</dt>
                <dd>
                  {String(d[`${c}Type`] ?? "")} n° {String(d[`${c}RefId`])}{" "}
                  <Badge variant="outline" className="border-emerald-400 text-emerald-800">
                    validé
                  </Badge>
                </dd>
              </div>
            ) : null
          )}
          <dt className="text-muted-foreground">Vérification</dt>
          <dd>
            {d.dateVerification ?? d.dateVerificationTexte ?? "—"}
            {d.justification ? ` — ${d.justification}` : ""}
          </dd>
        </dl>

        <section className="space-y-1 text-sm">
          <h3 className="font-medium">Documents ({d.documents.length})</h3>
          <ul className="space-y-1">
            {d.documents.map(doc => (
              <li key={doc.id}>
                <Link href={`/admin/sources/documents?id=${doc.id}`} className="text-primary hover:underline">
                  {doc.titre}
                </Link>
              </li>
            ))}
          </ul>
          <h3 className="font-medium pt-2">Entrées ({d.entrees.length})</h3>
          <ul className="space-y-1">
            {d.entrees.map(x => (
              <li key={x.id}>
                <Link href={`/admin/sources/entrees/${x.id}`} className="text-primary hover:underline">
                  {x.cle ? `${x.cle} · ` : ""}
                  {x.titre}
                </Link>
                {x.annee ? ` (${x.annee})` : ""}
              </li>
            ))}
          </ul>
        </section>

        <section className="space-y-3 rounded-md border p-3">
          <h3 className="font-medium">Changer le statut</h3>
          <div className="flex flex-wrap items-end gap-3">
            <div className="space-y-1 min-w-[10rem]">
              <Label htmlFor="e-statut">Nouveau statut</Label>
              <Select value={statut} onValueChange={v => setStatut(v as StatutValidation)}>
                <SelectTrigger id="e-statut">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {STATUTS_VALIDATION.map(s => (
                    <SelectItem key={s} value={s}>
                      {s}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="e-date">Date de vérification</Label>
              <Input id="e-date" type="date" value={date} onChange={ev => setDate(ev.target.value)} />
            </div>
          </div>
          <div className="space-y-1">
            <Label htmlFor="e-justification">Justification</Label>
            <Textarea
              id="e-justification"
              value={justification}
              maxLength={5000}
              onChange={ev => setJustification(ev.target.value)}
              placeholder="Ce qui a été relu, et où."
            />
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Button
              disabled={!justification.trim() || !/^\d{4}-\d{2}-\d{2}$/.test(date) || changer.isPending}
              onClick={() => changer.mutate({ id: d.id, statut, date, justification: justification.trim() })}
            >
              {changer.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Enregistrer le statut
            </Button>
            <span className="text-xs text-muted-foreground">La valeur d'avant est archivée.</span>
          </div>
          {changer.isSuccess && <p className="text-sm text-emerald-700">Statut enregistré.</p>}
          {changer.error && <p className="text-sm text-destructive">{changer.error.message}</p>}
        </section>
      </CardContent>
    </Card>
  );
}

export default function SourcesEnonces() {
  const search = useSearch();
  const [statut, setStatut] = useState("");
  const [typeRelation, setTypeRelation] = useState("");
  const [documentId, setDocumentId] = useState<number | null>(() => nombreDeLaRequete(search, "document"));
  const [entreeId, setEntreeId] = useState<number | null>(() => nombreDeLaRequete(search, "entree"));
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [choisi, setChoisi] = useState<number | null>(() => nombreDeLaRequete(search, "id"));

  useEffect(() => {
    setDocumentId(nombreDeLaRequete(search, "document"));
    setEntreeId(nombreDeLaRequete(search, "entree"));
  }, [search]);

  const filtres = trpc.sourcesTed.enonces.filtres.useQuery();
  const liste = trpc.sourcesTed.enonces.liste.useQuery({
    statut: statut || undefined,
    typeRelation: typeRelation || undefined,
    documentId: documentId ?? undefined,
    entreeId: entreeId ?? undefined,
    q: q.trim() || undefined,
    limite: TAILLE_PAGE,
    decalage: page * TAILLE_PAGE,
  });
  const documentFiltre = trpc.sourcesTed.documents.lire.useQuery({ id: documentId ?? 0 }, { enabled: !!documentId });
  const entreeFiltre = trpc.sourcesTed.entrees.fiche.useQuery({ id: entreeId ?? 0 }, { enabled: !!entreeId });
  useEffect(() => setPage(0), [statut, typeRelation, documentId, entreeId, q]);

  const total = liste.data?.total ?? 0;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs
          customItems={[
            { label: "Administration", path: "/admin" },
            { label: "Import des sources de Ted", path: "/admin/sources/import" },
            { label: "Énoncés" },
          ]}
        />
        <div>
          <div className="flex items-center gap-3 mb-2">
            <ScrollText className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Énoncés du corpus de Ted</h1>
          </div>
          <p className="text-muted-foreground">
            Le corpus canonique d'assertions. Les statuts du paquet sont gardés tels quels ; un statut changé ici (Canonique, À
            vérifier, Rejetée) porte une date et une justification, et un réimport ne l'efface pas.
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <Link href="/admin/sources/documents" className="text-primary hover:underline">
              Les documents
            </Link>
            <Link href="/admin/sources/rapprochements" className="text-primary hover:underline">
              Les rapprochements proposés
            </Link>
            <Link href="/admin/sources/import" className="text-primary hover:underline">
              L'import
            </Link>
          </div>
        </div>

        <Card>
          <CardContent className="pt-6 space-y-3">
            <div className="flex flex-wrap items-end gap-3">
              <Filtre id="f-statut" titre="Statut" valeur={statut} onChange={setStatut} options={filtres.data?.statuts ?? []} />
              <Filtre
                id="f-type"
                titre="Type de relation"
                valeur={typeRelation}
                onChange={setTypeRelation}
                options={filtres.data?.typesRelation ?? []}
                extra={[{ valeur: "aucun", libelle: "sans type" }]}
              />
              <div className="space-y-1 min-w-[12rem] flex-1">
                <Label htmlFor="f-q">Chercher</Label>
                <Input id="f-q" value={q} onChange={e => setQ(e.target.value)} placeholder="clé, assertion, sujet, objet" />
              </div>
            </div>
            {(documentId || entreeId) && (
              <div className="flex flex-wrap gap-2">
                {documentId && (
                  <Badge variant="secondary" className="gap-1">
                    Document : {documentFiltre.data?.titre ?? `n° ${documentId}`}
                    <button type="button" aria-label="Retirer le filtre du document" onClick={() => setDocumentId(null)}>
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
                {entreeId && (
                  <Badge variant="secondary" className="gap-1">
                    Entrée : {entreeFiltre.data?.fiche.titre ?? `n° ${entreeId}`}
                    <button type="button" aria-label="Retirer le filtre de l'Entrée" onClick={() => setEntreeId(null)}>
                      <X className="h-3 w-3" />
                    </button>
                  </Badge>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
          <Card className="min-w-0">
            <CardHeader>
              <CardTitle className="text-lg">{liste.isLoading ? "…" : `${total} énoncé${total > 1 ? "s" : ""}`}</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <ul className="max-h-[70vh] overflow-auto divide-y rounded-md border">
                {liste.data?.lignes.map(e => (
                  <li key={e.id} data-cle={e.cle}>
                    <button
                      type="button"
                      className={`w-full p-3 text-left text-sm hover:bg-muted ${choisi === e.id ? "bg-muted" : ""}`}
                      onClick={() => setChoisi(e.id)}
                    >
                      <span className="flex flex-wrap items-center gap-2">
                        <BadgeStatutEnonce statut={e.statut} />
                        <span className="font-mono text-xs text-muted-foreground">{e.cle}</span>
                      </span>
                      <span className="mt-1 block">{e.assertion}</span>
                      {e.typeRelation && <span className="mt-1 block text-xs text-muted-foreground">{e.typeRelation}</span>}
                    </button>
                  </li>
                ))}
              </ul>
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
            {choisi ? <Detail id={choisi} /> : <p className="text-sm text-muted-foreground">Choisir un énoncé pour le lire.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
