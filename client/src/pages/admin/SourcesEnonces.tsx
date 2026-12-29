/**
 * Administration — Énoncés du corpus de Ted (lot L2, étape 3).
 *
 * Filtres par statut, type de relation, document et Entrée. On change un
 * statut (Canonique, À vérifier, Rejetée) avec une date et une justification ;
 * la valeur d'avant est archivée. « Candidate » ne se donne pas ici : c'est le
 * statut de ce qu'une méthode propose.
 *
 * Lot S1 : le bilan des énoncés ; pour un énoncé, le publier ou le masquer, le relier et le délier.
 *
 * Lot I1 : la règle de publication s'applique à un import, après sa liste ; filtres par état de
 * publication, par import, par nature du lien.
 */
import { AdministrerEnonce, BadgePublicationEnonce } from "@/components/AdministrerEnonce";
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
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
  ["natureDuLien", "Nature du lien"],
  ["portee", "Portée"],
  ["niveauPreuve", "Niveau de preuve"],
  ["confiance", "Confiance"],
  ["referenceVerifiee", "Référence vérifiée"],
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
    onSuccess: () => Promise.all([utils.sourcesTed.enonces.invalidate(), utils.enonces.invalidate(), utils.relations.invalidate()]),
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

        <AdministrerEnonce id={d.id} />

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
            <span className="text-xs text-muted-foreground">
              La valeur d'avant est archivée. Un énoncé rejeté quitte le site public ; un énoncé masqué par décision le reste.
            </span>
          </div>
          {changer.isSuccess && <p className="text-sm text-emerald-700">Statut enregistré.</p>}
          {changer.error && <p className="text-sm text-destructive">{changer.error.message}</p>}
        </section>
      </CardContent>
    </Card>
  );
}

const pluriel = (n: number, mot = "énoncé") => `${n} ${mot}${n > 1 ? "s" : ""}`;

/** Lot S1 : où en sont les énoncés. */
function Bilan() {
  const bilan = trpc.sourcesTed.enonces.bilan.useQuery();
  const b = bilan.data;
  return (
    <Card data-bilan-enonces>
      <CardHeader>
        <CardTitle className="text-lg">Bilan{b ? ` : ${b.total} énoncés, ${b.publics} publics` : ""}</CardTitle>
        <CardDescription>Les liens comptés sont les ponts acceptés et les appuis ; une proposition ne compte pas.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {bilan.error && <p className="text-destructive">{bilan.error.message}</p>}
        {b && (
          <>
            <div className="flex flex-wrap gap-x-6 gap-y-2">
              {b.parStatut.map(s => (
                <span key={s.statut} className="inline-flex flex-wrap items-center gap-2">
                  <BadgeStatutEnonce statut={s.statut} />
                  {s.publics} public{s.publics > 1 ? "s" : ""}, {s.masques} non public{s.masques > 1 ? "s" : ""}
                </span>
              ))}
            </div>
            <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2">
              <li>Reliés à une plante ou à une molécule : {b.relies.plantesOuMolecules}</li>
              <li>Reliés à un axe ou à un thème : {b.relies.axesOuThemes}</li>
              <li>Appuyés sur une notice : {b.relies.notices}</li>
              <li>Sans aucun lien (ni pont, ni notice, ni document) : {b.sansLien}</li>
              <li>Justifications d'un seul caractère : {b.justificationsCourtes}</li>
            </ul>
          </>
        )}
      </CardContent>
    </Card>
  );
}

/**
 * Lot I1 : la règle de publication, un import à la fois. La table d'abord ; « Voir la liste » montre
 * les énoncés en attente de l'import ; le bouton qui publie est sous cette liste, et demande confirmation.
 */
function RegleDePublication() {
  const utils = trpc.useUtils();
  const [importId, setImportId] = useState<number | null>(null);
  const [confirmer, setConfirmer] = useState(false);
  const table = trpc.sourcesTed.enonces.apercuRegle.useQuery();
  const liste = trpc.sourcesTed.enonces.apercuRegle.useQuery({ importId: importId ?? 1 }, { enabled: importId !== null });
  const appliquer = trpc.sourcesTed.enonces.appliquerRegle.useMutation({
    onSuccess: () => Promise.all([utils.sourcesTed.enonces.invalidate(), utils.enonces.invalidate(), utils.relations.invalidate()]),
    onError: () => utils.sourcesTed.enonces.apercuRegle.invalidate(),
    onSettled: () => setConfirmer(false),
  });
  const choisir = (id: number | null) => {
    setImportId(id);
    setConfirmer(false);
    appliquer.reset();
  };
  const choisi = importId !== null && liste.data?.choisi?.importId === importId ? liste.data.choisi : null;
  return (
    <Card data-regle-de-publication>
      <CardHeader>
        <CardTitle className="text-lg">Publier les énoncés en attente, import par import</CardTitle>
        <CardDescription>
          En attente : ni public, ni rejeté, ni masqué par décision. L'import d'un énoncé est le dernier qui l'a écrit. La règle ne
          publie que les énoncés en attente de l'import choisi.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4 text-sm">
        {table.error && <p className="text-destructive">{table.error.message}</p>}
        {table.data?.imports.length === 0 && <p className="text-muted-foreground">Aucun énoncé.</p>}
        {!!table.data?.imports.length && (
          <div className="max-h-80 overflow-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Import</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Origine du paquet</TableHead>
                  <TableHead className="text-right">Énoncés</TableHead>
                  <TableHead className="text-right">Publics</TableHead>
                  <TableHead className="text-right">En attente</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {table.data.imports.map(i => (
                  <TableRow
                    key={i.importId ?? "aucun"}
                    data-import={i.importId ?? "aucun"}
                    data-en-attente={i.enAttente}
                    className={i.importId !== null && i.importId === importId ? "bg-muted" : ""}
                  >
                    <TableCell>{i.importId === null ? "sans import" : `n° ${i.importId}`}</TableCell>
                    <TableCell>{i.date ? new Date(i.date).toLocaleDateString("fr-FR") : "—"}</TableCell>
                    <TableCell className="whitespace-normal">{i.origine ?? "—"}</TableCell>
                    <TableCell className="text-right font-mono">{i.enonces}</TableCell>
                    <TableCell className="text-right font-mono">{i.publics}</TableCell>
                    <TableCell className="text-right font-mono">{i.enAttente}</TableCell>
                    <TableCell>
                      {i.importId === null
                        ? i.enAttente > 0 && <span className="text-xs text-muted-foreground">à publier un par un</span>
                        : i.enAttente > 0 && (
                            <Button size="sm" variant="outline" onClick={() => choisir(i.importId)}>
                              Voir la liste
                            </Button>
                          )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {importId !== null && !choisi && liste.isLoading && <Loader2 className="h-5 w-5 animate-spin" />}
        {importId !== null && liste.error && <p className="text-destructive">{liste.error.message}</p>}
        {choisi && choisi.total > 0 && (
          <section className="space-y-3 rounded-md border p-3" data-liste-de-l-import={choisi.importId}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="mb-0 text-base md:text-base font-medium">
                Import n° {choisi.importId} : {pluriel(choisi.total)} en attente ({choisi.parStatut.map(s => `${s.valeur} ${s.n}`).join(", ")})
              </h3>
              <Button size="sm" variant="ghost" onClick={() => choisir(null)}>
                Fermer la liste
              </Button>
            </div>
            <ul className="max-h-96 overflow-auto divide-y rounded-md border">
              {choisi.enonces.map(e => (
                <li key={e.id} className="p-2" data-cle-en-attente={e.cle}>
                  <span className="flex flex-wrap items-center gap-2">
                    <BadgeStatutEnonce statut={e.statut} />
                    <span className="font-mono text-xs text-muted-foreground">{e.cle}</span>
                  </span>
                  <span className="mt-1 block break-words">{e.affirmation}</span>
                </li>
              ))}
            </ul>
            <div className="flex flex-wrap items-center gap-3">
              {!confirmer ? (
                <Button size="sm" variant="outline" onClick={() => setConfirmer(true)}>
                  {choisi.total > 1 ? `Publier ces ${choisi.total} énoncés` : "Publier cet énoncé"}
                </Button>
              ) : (
                <>
                  <Button
                    size="sm"
                    disabled={appliquer.isPending || liste.isFetching}
                    onClick={() => appliquer.mutate({ importId: choisi.importId, attendu: choisi.total })}
                  >
                    {appliquer.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {choisi.total > 1 ? `Oui, publier les ${choisi.total} énoncés` : "Oui, publier l'énoncé"} de l'import n° {choisi.importId}
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirmer(false)}>
                    Annuler
                  </Button>
                </>
              )}
            </div>
          </section>
        )}
        {appliquer.data && appliquer.variables && (
          <p className="text-emerald-700" role="status">
            {appliquer.data.publies > 1 ? `${appliquer.data.publies} énoncés publiés` : `${appliquer.data.publies} énoncé publié`} (import n°{" "}
            {appliquer.variables.importId}).
          </p>
        )}
        {appliquer.error && <p className="text-destructive">{appliquer.error.message}</p>}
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
  const [publication, setPublication] = useState("");
  const [importe, setImporte] = useState("");
  const [nature, setNature] = useState("");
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
    publication: (publication || undefined) as "publics" | "masques" | "en_attente" | undefined,
    importId: importe === "aucun" ? "aucun" : Number(importe) || undefined,
    natureDuLien: nature || undefined,
    q: q.trim() || undefined,
    limite: TAILLE_PAGE,
    decalage: page * TAILLE_PAGE,
  });
  const documentFiltre = trpc.sourcesTed.documents.lire.useQuery({ id: documentId ?? 0 }, { enabled: !!documentId });
  const entreeFiltre = trpc.sourcesTed.entrees.fiche.useQuery({ id: entreeId ?? 0 }, { enabled: !!entreeId });
  useEffect(() => setPage(0), [statut, typeRelation, documentId, entreeId, publication, importe, nature, q]);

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

        <Bilan />
        <RegleDePublication />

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
              <Filtre
                id="f-publication"
                titre="Site public"
                valeur={publication}
                onChange={setPublication}
                options={[]}
                extra={[
                  { valeur: "publics", libelle: "publics" },
                  { valeur: "en_attente", libelle: "en attente" },
                  { valeur: "masques", libelle: "masqués ou rejetés" },
                ]}
              />
              <Filtre
                id="f-import"
                titre="Import"
                valeur={importe}
                onChange={setImporte}
                options={[]}
                extra={(filtres.data?.imports ?? []).map(i => ({
                  valeur: i.importId === null ? "aucun" : String(i.importId),
                  libelle: `${i.importId === null ? "sans import" : `n° ${i.importId}${i.origine ? ` · ${i.origine.slice(0, 60)}` : ""}`} (${i.n})`,
                }))}
              />
              <Filtre
                id="f-nature"
                titre="Nature du lien"
                valeur={nature}
                onChange={setNature}
                options={filtres.data?.naturesDuLien ?? []}
                extra={[{ valeur: "aucune", libelle: "non renseignée" }]}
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
                        <BadgePublicationEnonce publique={e.publique} publiePar={e.publiePar} statut={e.statut} />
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
