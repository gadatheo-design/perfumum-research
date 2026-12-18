/**
 * Administration — Import des sources de Ted (lot L2, étape 2).
 *
 * On téléverse le paquet JSON « perfumum-lot-notion/1 » préparé à partir de
 * l'export Notion de Ted. L'import se fait en deux temps :
 *   1. l'aperçu lit le paquet et la base, et n'écrit rien ;
 *   2. « Appliquer » écrit, puis affiche le journal de l'import.
 * Le paquet ne quitte pas le navigateur avant l'aperçu ; le serveur ne le
 * garde pas : seules ses données importées sont écrites en base.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { trpc } from "@/lib/trpc";
import type { inferRouterOutputs } from "@trpc/server";
import { CheckCircle, FileUp, History, Loader2, TriangleAlert, Upload } from "lucide-react";
import { useState, type ChangeEvent } from "react";
import { Link } from "wouter";
import type { AppRouter } from "../../../../server/routers";

type Sorties = inferRouterOutputs<AppRouter>["sourcesTed"];
type Apercu = Sorties["apercu"];
type Resultat = Sorties["appliquer"];

const ACTION_LIBELLE: Record<string, string> = {
  cree: "nouveau",
  remplace: "remplacé",
  inchange: "inchangé",
  ignore: "ignoré",
  relie: "relié",
  conflit: "conflit",
  echec: "échec",
  suspendu: "suspendu",
};

const PAR_LIBELLE: Record<string, string> = {
  id_sur_le_site: "identifiant du site",
  doi: "DOI",
  titre: "titre",
};

function Compte({ titre, valeurs }: { titre: string; valeurs: Array<[string, number]> }) {
  return (
    <div className="rounded-md border p-3" data-compte={titre}>
      <div className="text-sm font-medium">{titre}</div>
      <dl className="mt-1 grid grid-cols-2 gap-x-2 text-sm">
        {valeurs.map(([libelle, n]) => (
          <div key={libelle} className="contents">
            <dt className="text-muted-foreground">{libelle}</dt>
            <dd className="text-right font-mono">{n}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}

function Liste<T>({ titre, lignes, colonnes, vide }: {
  titre: string;
  lignes: T[];
  colonnes: Array<{ titre: string; rendu: (ligne: T) => React.ReactNode }>;
  vide: string;
}) {
  return (
    <section className="space-y-2">
      <h3 className="font-medium">
        {titre} <span className="text-muted-foreground font-normal">({lignes.length})</span>
      </h3>
      {lignes.length === 0 ? (
        <p className="text-sm text-muted-foreground">{vide}</p>
      ) : (
        <div className="max-h-96 overflow-auto rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                {colonnes.map(c => (
                  <TableHead key={c.titre}>{c.titre}</TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {lignes.map((ligne, i) => (
                <TableRow key={i}>
                  {colonnes.map(c => (
                    <TableCell key={c.titre} className="align-top text-sm">
                      {c.rendu(ligne)}
                    </TableCell>
                  ))}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </section>
  );
}

const CHAMPS_LUS: Array<[string, string]> = [
  ["assertion", "Assertion"],
  ["sujet", "Sujet"],
  ["predicat", "Prédicat"],
  ["objet", "Objet"],
  ["type_relation", "Type de relation"],
  ["conditions", "Conditions"],
];

const affiche = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : String(v));

/**
 * Les énoncés sous décision dont le paquet change le fond. La décision a été prise
 * sur l'ancienne lecture : on montre les deux, et l'application est refusée. Rien
 * n'est gardé en attente : un nouvel aperçu recalcule tout.
 */
function Suspensions({ suspensions }: { suspensions: Apercu["suspensions"] }) {
  if (suspensions.length === 0) return null;
  return (
    <section className="space-y-3" data-suspensions={suspensions.length}>
      <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm" role="alert">
        <div className="flex items-center gap-2 font-medium">
          <TriangleAlert className="h-4 w-4" /> Paquet suspendu : {suspensions.length} énoncé(s) sous décision changent de fond
        </div>
        <p className="mt-1">
          Une décision reste liée à ce qui a été lu. Ce paquet ne peut pas être appliqué tel quel : rien n'est écrit, et rien
          n'est mis en attente. Relire ces énoncés, puis demander un nouvel aperçu.
        </p>
      </div>
      {suspensions.map(s => (
        <div key={s.cle} className="rounded-md border p-3 space-y-2 text-sm" data-suspension={s.cle}>
          <div className="flex flex-wrap items-center gap-2">
            <code className="text-xs">{s.cle}</code>
            <Badge variant="destructive">suspendu</Badge>
            <span>
              décision : <strong>{affiche(s.decision.statut)}</strong>
              {s.decision.locale ? " (réglée sur le site)" : " (venue d'un paquet)"}
              {s.decision.justification ? ` — « ${s.decision.justification} »` : ""}
            </span>
            <span className="text-muted-foreground">motifs : {s.motifs.join(", ")}</span>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {(
              [
                ["Lecture décidée (ancienne)", s.ancienne],
                ["Lecture du paquet (nouvelle)", s.nouvelle],
              ] as const
            ).map(([titre, lecture]) => (
              <div key={titre} className="rounded border p-2">
                <div className="font-medium">{titre}</div>
                <dl className="mt-1 grid grid-cols-[auto_1fr] gap-x-2">
                  {CHAMPS_LUS.map(([cle, libelle]) => (
                    <div key={cle} className="contents">
                      <dt className="text-muted-foreground">{libelle}</dt>
                      <dd className={s.champs.includes(cle) ? "font-medium" : undefined}>{affiche(lecture[cle])}</dd>
                    </div>
                  ))}
                  <dt className="text-muted-foreground">Statut</dt>
                  <dd>{affiche(lecture.statut)}</dd>
                </dl>
              </div>
            ))}
          </div>
          <div>
            <span className="text-muted-foreground">Pièces lues : </span>
            {s.ancienne.documents.length === 0 ? "aucune" : null}
            <ul className="list-disc pl-5">
              {s.ancienne.documents.map(d => (
                <li key={d.notionId}>
                  <code className="text-xs">{d.notionId}</code>
                  {d.reserve ? <span className="text-destructive"> — réserve : {d.reserve}</span> : null}
                </li>
              ))}
            </ul>
            <span className="text-muted-foreground">Pièces citées par le paquet : </span>
            {s.nouvelle.documents.length === 0 ? "aucune" : s.nouvelle.documents.join(", ")}
          </div>
          {s.liens && (
            <p>
              Liens : {s.liens.ajoutes.length > 0 && <>ajoutés {s.liens.ajoutes.join(", ")} ; </>}
              {s.liens.absents.length > 0 && <>absents du paquet {s.liens.absents.join(", ")} ; </>}
              portée {s.liens.portee === "ajout" ? "ajout" : "incertaine (retrait, remplacement non déclaré ou paquet partiel)"}.
            </p>
          )}
          {s.pieces.map(p => (
            <details key={p.notionId}>
              <summary>Texte de la pièce {p.notionId} changé</summary>
              <div className="grid gap-2 md:grid-cols-2">
                <pre className="whitespace-pre-wrap rounded border p-2 text-xs">{affiche(p.avant)}</pre>
                <pre className="whitespace-pre-wrap rounded border p-2 text-xs">{affiche(p.apres)}</pre>
              </div>
            </details>
          ))}
        </div>
      ))}
    </section>
  );
}

function ApercuDuPaquet({ apercu }: { apercu: Apercu }) {
  const c = apercu.comptes;
  const changes = <T extends { action: string }>(lignes: T[]) => lignes.filter(l => l.action !== "inchange");
  return (
    <div className="space-y-6">
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <Compte
          titre="Entrées"
          valeurs={[
            ["dans le paquet", c.entrees.total],
            ["déjà sur le site", c.entrees.presentes],
            ["dont par DOI", c.entrees.parDoi],
            ["dont par titre", c.entrees.parTitre],
            ["dont réunies avec une fiche existante", c.entrees.parReunion ?? 0],
            ["dont par identifiant", c.entrees.parIdSite],
            ["nouvelles fiches", c.entrees.nouvelles],
          ]}
        />
        {(
          [
            ["Documents", c.documents],
            ["Énoncés", c.enonces],
            ["Termes", c.termes],
            ["Lieux-périodes", c.lieux],
          ] as const
        ).map(([titre, k]) => (
          <Compte
            key={titre}
            titre={titre}
            valeurs={[
              ["dans le paquet", k.total],
              ["nouveaux", k.nouveaux],
              ["remplacés (archivés)", k.remplaces],
              ["inchangés", k.inchanges],
              ["ignorés", k.ignores],
              ...("suspendus" in k ? ([["suspendus", k.suspendus]] as Array<[string, number]>) : []),
            ]}
          />
        ))}
        <Compte
          titre="Liens nouveaux"
          valeurs={[
            ["document ↔ Entrée", c.liens.documentEntree],
            ["énoncé ↔ document", c.liens.enonceDocument],
            ["énoncé ↔ Entrée", c.liens.enonceEntree],
          ]}
        />
      </div>

      {c.entrees.nouvelles > 0 && (
        <p className="text-sm rounded-md border border-amber-500/30 bg-amber-500/10 p-3">
          {c.entrees.nouvelles} fiche(s) nouvelle(s) s'ajouteront à la bibliographie du site, avec la méthode « Notion (Ted) » et la
          date de l'import : elles seront visibles sur la page publique de la bibliographie, comme toute fiche. Les documents de
          travail, les énoncés et les notes du paquet restent réservés à l'administration.
        </p>
      )}

      <Suspensions suspensions={apercu.suspensions} />

      <Liste
        titre="Conflits et remarques"
        lignes={apercu.conflits}
        vide="Aucun conflit."
        colonnes={[
          { titre: "Objet", rendu: l => l.objet },
          { titre: "Clé", rendu: l => <code className="text-xs">{l.cle}</code> },
          { titre: "Message", rendu: l => l.message },
        ]}
      />
      <Liste
        titre="Entrées déjà sur le site"
        lignes={apercu.entreesPresentes}
        vide="Aucune."
        colonnes={[
          { titre: "Clé", rendu: l => <code className="text-xs">{l.cle}</code> },
          { titre: "Dans le paquet", rendu: l => l.titre },
          {
            titre: "Fiche du site",
            rendu: l => `${l.ficheTitre ?? ""} (n° ${l.ficheId})`,
          },
          { titre: "Reconnue par", rendu: l => (l.par ? PAR_LIBELLE[l.par] : "—") },
        ]}
      />
      <Liste
        titre="Entrées nouvelles (fiches à créer)"
        lignes={apercu.entreesNouvelles}
        vide="Aucune."
        colonnes={[
          { titre: "Clé", rendu: l => <code className="text-xs">{l.cle}</code> },
          { titre: "Titre", rendu: l => l.titre },
          { titre: "DOI", rendu: l => l.doi ?? "—" },
          { titre: "Année", rendu: l => l.annee ?? "—" },
        ]}
      />
      <Liste
        titre="Documents nouveaux ou remplacés"
        lignes={changes(apercu.documents)}
        vide="Aucun : tous les documents du paquet sont déjà à jour."
        colonnes={[
          { titre: "Titre", rendu: l => l.titre },
          { titre: "Type", rendu: l => [l.type, l.nature].filter(Boolean).join(" · ") || "—" },
          { titre: "Action", rendu: l => <Badge variant="outline">{ACTION_LIBELLE[l.action] ?? l.action}</Badge> },
          { titre: "Champs changés", rendu: l => l.champs.join(", ") || "—" },
        ]}
      />
      <Liste
        titre="Énoncés nouveaux ou remplacés"
        lignes={changes(apercu.enonces)}
        vide="Aucun : tous les énoncés du paquet sont déjà à jour."
        colonnes={[
          { titre: "Clé", rendu: l => <code className="text-xs">{l.cle}</code> },
          { titre: "Assertion", rendu: l => l.assertion },
          { titre: "Statut", rendu: l => l.statut },
          { titre: "Action", rendu: l => <Badge variant="outline">{ACTION_LIBELLE[l.action] ?? l.action}</Badge> },
        ]}
      />
    </div>
  );
}

function Journal({ importId }: { importId: number }) {
  const journal = trpc.sourcesTed.journal.useQuery({ importId });
  if (journal.isLoading) return <Loader2 className="h-4 w-4 animate-spin" />;
  if (journal.error) return <p className="text-sm text-destructive">Journal illisible : {journal.error.message}</p>;
  const lignes = journal.data?.lignes ?? [];
  return (
    <Liste
      titre={`Journal de l'import n° ${importId}`}
      lignes={lignes}
      vide="Journal vide."
      colonnes={[
        { titre: "N°", rendu: l => l.rang },
        { titre: "Action", rendu: l => <Badge variant="outline">{ACTION_LIBELLE[l.action] ?? l.action}</Badge> },
        { titre: "Objet", rendu: l => l.objet },
        { titre: "Clé", rendu: l => (l.cle ? <code className="text-xs">{l.cle}</code> : "—") },
        { titre: "Détail", rendu: l => l.detail ?? "—" },
      ]}
    />
  );
}

export default function SourcesImport() {
  const [texte, setTexte] = useState<string | null>(null);
  const [nomFichier, setNomFichier] = useState<string | null>(null);
  const [lectureErreur, setLectureErreur] = useState<string | null>(null);
  const [resultat, setResultat] = useState<Resultat | null>(null);
  const [journalOuvert, setJournalOuvert] = useState<number | null>(null);
  const utils = trpc.useUtils();
  const imports = trpc.sourcesTed.imports.useQuery();
  const apercu = trpc.sourcesTed.apercu.useMutation();
  const appliquer = trpc.sourcesTed.appliquer.useMutation({
    onSuccess: data => {
      setResultat(data);
      setJournalOuvert(data.importId);
      void utils.sourcesTed.imports.invalidate();
    },
  });

  const choisir = async (event: ChangeEvent<HTMLInputElement>) => {
    const fichier = event.target.files?.[0];
    setResultat(null);
    apercu.reset();
    appliquer.reset();
    setLectureErreur(null);
    if (!fichier) return;
    try {
      setTexte(await fichier.text());
      setNomFichier(fichier.name);
    } catch (error) {
      setLectureErreur((error as Error).message);
      setTexte(null);
    }
  };

  const donnees = apercu.data;
  const suspendu = !!donnees && donnees.suspensions.length > 0;
  const bloque = !donnees || donnees.erreurs.length > 0 || suspendu || appliquer.isPending || !!resultat;

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-6xl space-y-6">
        <Breadcrumbs customItems={[{ label: "Administration", path: "/admin" }, { label: "Import des sources de Ted" }]} />
        <div>
          <div className="flex items-center gap-3 mb-2">
            <FileUp className="h-8 w-8 text-primary" />
            <h1 className="text-3xl font-bold">Import des sources de Ted</h1>
          </div>
          <p className="text-muted-foreground">
            Le paquet « perfumum-lot-notion/1 » tiré de l'export Notion de Ted : Entrées, documents de travail, énoncés, termes et
            lieux-périodes. L'aperçu n'écrit rien. « Appliquer » écrit dans les tables des sources ; une fiche bibliographique déjà
            présente est reliée, jamais réécrite ; une valeur remplacée est d'abord archivée ; aucun document n'est public. Une fiche
            créée par l'import reste masquée jusqu'à sa publication.
          </p>
          <div className="mt-2 flex flex-wrap gap-3 text-sm">
            <Link href="/admin/sources/documents" className="text-primary hover:underline">
              Les documents de travail
            </Link>
            <Link href="/admin/sources/enonces" className="text-primary hover:underline">
              Les énoncés
            </Link>
            <Link href="/admin/sources/rapprochements" className="text-primary hover:underline">
              Les rapprochements proposés
            </Link>
            <Link href="/admin/sources/fiches" className="text-primary hover:underline">
              Les fiches créées par l'import
            </Link>
          </div>
        </div>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">1. Le paquet</CardTitle>
            <CardDescription>Un fichier JSON. Il est lu dans le navigateur, puis envoyé pour l'aperçu.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="space-y-1">
              <Label htmlFor="paquet">Fichier du paquet</Label>
              <Input id="paquet" type="file" accept="application/json,.json" onChange={choisir} />
            </div>
            {lectureErreur && <p className="text-sm text-destructive">Fichier illisible : {lectureErreur}</p>}
            <div className="flex flex-wrap gap-2">
              <Button
                disabled={!texte || apercu.isPending}
                onClick={() => texte && apercu.mutate({ texte, nomFichier: nomFichier ?? undefined })}
              >
                {apercu.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Upload className="h-4 w-4 mr-2" />}
                Lire l'aperçu
              </Button>
            </div>
            {apercu.error && <p className="text-sm text-destructive">Aperçu impossible : {apercu.error.message}</p>}
          </CardContent>
        </Card>

        {donnees && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">2. L'aperçu (rien n'est encore écrit)</CardTitle>
              <CardDescription>
                {donnees.format ? <>Format {donnees.format}</> : "Format illisible"}
                {donnees.creeLe && <> · créé le {donnees.creeLe}</>}
                {donnees.origine && <> · {donnees.origine}</>} · empreinte <code className="text-xs">{donnees.empreinte.slice(0, 12)}…</code>
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {donnees.erreurs.length > 0 && (
                <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm" role="alert">
                  <div className="flex items-center gap-2 font-medium">
                    <TriangleAlert className="h-4 w-4" /> Le paquet ne peut pas être importé
                  </div>
                  <ul className="mt-2 list-disc pl-5">
                    {donnees.erreurs.map(e => (
                      <li key={e}>{e}</li>
                    ))}
                  </ul>
                </div>
              )}
              {donnees.avertissements.length > 0 && (
                <ul className="list-disc pl-5 text-sm text-muted-foreground">
                  {donnees.avertissements.map(a => (
                    <li key={a}>{a}</li>
                  ))}
                </ul>
              )}
              {donnees.erreurs.length === 0 && <ApercuDuPaquet apercu={donnees} />}
              <div className="flex flex-wrap items-center gap-3 border-t pt-4">
                <Button
                  disabled={bloque}
                  onClick={() =>
                    texte &&
                    appliquer.mutate({ texte, empreinte: donnees.empreinte, nomFichier: nomFichier ?? undefined })
                  }
                >
                  {appliquer.isPending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <CheckCircle className="h-4 w-4 mr-2" />}
                  Appliquer
                </Button>
                <span className="text-sm text-muted-foreground">
                  {suspendu
                    ? "Paquet suspendu : un énoncé sous décision change de fond. Nouvel aperçu exigé après relecture."
                    : "Écrit ce que montre l'aperçu, dans une seule transaction."}
                </span>
              </div>
              {appliquer.error && <p className="text-sm text-destructive">Import refusé : {appliquer.error.message}</p>}
            </CardContent>
          </Card>
        )}

        {resultat && (
          <Card>
            <CardHeader>
              <CardTitle className="text-lg">3. Import n° {resultat.importId} appliqué</CardTitle>
              <CardDescription>
                {resultat.comptes.entrees.nouvelles} fiche(s) créée(s), {resultat.comptes.documents.nouveaux} document(s) et{" "}
                {resultat.comptes.enonces.nouveaux} énoncé(s) nouveaux, {resultat.comptes.documents.remplaces + resultat.comptes.enonces.remplaces}{" "}
                remplacé(s) après archivage.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Journal importId={resultat.importId} />
            </CardContent>
          </Card>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="text-lg flex items-center gap-2">
              <History className="h-5 w-5" /> Imports précédents
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {imports.isLoading && <Loader2 className="h-4 w-4 animate-spin" />}
            {imports.error && <p className="text-sm text-destructive">Liste illisible : {imports.error.message}</p>}
            {imports.data && imports.data.length === 0 && <p className="text-sm text-muted-foreground">Aucun import.</p>}
            {imports.data && imports.data.length > 0 && (
              <ul className="divide-y text-sm">
                {imports.data.map(i => (
                  <li key={i.id} className="flex flex-wrap items-center gap-2 py-2">
                    <span className="font-mono">n° {i.id}</span>
                    <Badge variant={i.statut === "applique" ? "secondary" : "destructive"}>{i.statut}</Badge>
                    <span>{new Date(i.debut).toLocaleString("fr-FR")}</span>
                    <span className="text-muted-foreground">{i.nomFichier ?? i.paquetOrigine ?? ""}</span>
                    <Button variant="outline" size="sm" onClick={() => setJournalOuvert(journalOuvert === i.id ? null : i.id)}>
                      {journalOuvert === i.id ? "Fermer le journal" : `Journal (${i.lignesJournal})`}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
            {journalOuvert !== null && !resultat && <Journal importId={journalOuvert} />}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
