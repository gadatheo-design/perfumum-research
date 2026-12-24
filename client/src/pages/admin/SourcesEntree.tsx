/**
 * Administration — Fiche d'une Entrée (lot L2, étape 3).
 *
 * Une fiche de la bibliographie (bibliography_entries), ce que le paquet de
 * Ted en dit (entrees_notion), ses documents de travail et ses énoncés.
 * La fiche n'est jamais réécrite par l'import ni par cette page. Seule sa
 * publication change (lot L2, suite) : une fiche créée par l'import reste
 * masquée jusqu'à « Publier la fiche » ; la ligne d'entrees_notion est
 * archivée avant, la date et l'auteur sont notés.
 */
import { Breadcrumbs } from "@/components/Breadcrumbs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { trpc } from "@/lib/trpc";
import { BookOpen, Loader2 } from "lucide-react";
import { Link, useParams } from "wouter";
import { BadgeOrigineDocument, BadgeStatutEnonce, BadgeVisibilite, STATUT_DOCUMENT_LIBELLE } from "./sources/commun";

function Ligne({ titre, valeur }: { titre: string; valeur: React.ReactNode }) {
  if (valeur == null || valeur === "") return null;
  return (
    <>
      <dt className="text-muted-foreground">{titre}</dt>
      <dd className="break-words">{valeur}</dd>
    </>
  );
}

export default function SourcesEntree() {
  const params = useParams<{ id: string }>();
  const id = /^\d+$/.test(params.id ?? "") ? Number(params.id) : 0;
  const fiche = trpc.sourcesTed.entrees.fiche.useQuery({ id }, { enabled: id > 0 });
  const f = fiche.data;
  const utils = trpc.useUtils();
  const publier = trpc.sourcesTed.entrees.publier.useMutation({ onSuccess: () => utils.sourcesTed.entrees.invalidate() });

  return (
    <div className="min-h-screen bg-background p-4 md:p-8">
      <div className="container max-w-5xl space-y-6">
        <Breadcrumbs
          customItems={[
            { label: "Administration", path: "/admin" },
            { label: "Fiches créées par l'import", path: "/admin/sources/fiches" },
            { label: "Fiche d'une Entrée" },
          ]}
        />
        <div className="flex flex-wrap items-center gap-3">
          <BookOpen className="h-8 w-8 text-primary" />
          <h1 className="text-3xl font-bold">{f ? f.fiche.titre : "Fiche d'une Entrée"}</h1>
          {/* Lot R1 : la page publique de l'article (une fiche masquée n'y est visible que de l'administration). */}
          {id > 0 && (
            <Link href={`/articles/${id}`} className="text-sm text-primary hover:underline">
              Voir la page publique
            </Link>
          )}
        </div>

        {id <= 0 ? (
          <p className="text-muted-foreground">Adresse invalide.</p>
        ) : fiche.isLoading ? (
          <Loader2 className="h-6 w-6 animate-spin" />
        ) : !f ? (
          <p className="text-muted-foreground">Aucune fiche n° {id}.</p>
        ) : (
          <>
            <Card>
              <CardHeader>
                <CardTitle className="text-lg">La fiche de la bibliographie</CardTitle>
                <CardDescription className="flex flex-wrap gap-2">
                  {f.notion?.creeeParImport ? (
                    <>
                      <Badge variant="secondary">importée · {f.notion.methode}</Badge>
                      <BadgeVisibilite masquee={f.notion.masquee} />
                    </>
                  ) : (
                    <Badge variant="outline">déjà sur le site{f.notion ? ` · reliée par ${f.notion.rapprocheePar ?? "le paquet"}` : ""}</Badge>
                  )}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
                  <Ligne titre="Clé" valeur={<span className="font-mono">{f.fiche.entryKey}</span>} />
                  <Ligne titre="Type" valeur={f.fiche.type} />
                  <Ligne titre="Auteurs" valeur={f.fiche.auteurs} />
                  <Ligne titre="Année" valeur={f.fiche.annee} />
                  <Ligne titre="Revue ou éditeur" valeur={f.fiche.revue} />
                  <Ligne titre="DOI" valeur={f.fiche.doi && <span className="font-mono">{f.fiche.doi}</span>} />
                  <Ligne
                    titre="Adresse"
                    valeur={
                      f.fiche.url && /^https?:\/\//.test(f.fiche.url) ? (
                        <a href={f.fiche.url} target="_blank" rel="noreferrer noopener" className="text-primary hover:underline break-all">
                          {f.fiche.url}
                        </a>
                      ) : (
                        f.fiche.url
                      )
                    }
                  />
                </dl>
                {f.notion?.creeeParImport && (
                  <div className="mt-4 space-y-2 border-t pt-4">
                    <p className="text-sm text-muted-foreground">
                      {f.notion.masquee
                        ? "Masquée : cette fiche n'apparaît dans aucune page publique, aucun compte, aucun export, tant qu'elle n'est pas publiée."
                        : "Publiée : elle apparaît sur le site comme toute autre fiche."}
                      {f.notion.publieeLe
                        ? ` Dernier changement le ${new Date(f.notion.publieeLe).toLocaleString("fr-FR")}${f.notion.publieePar ? ` (compte ${f.notion.publieePar})` : ""}.`
                        : ""}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant={f.notion.masquee ? "default" : "outline"}
                        disabled={publier.isPending}
                        onClick={() => publier.mutate({ id: f.fiche.id, publique: f.notion!.masquee })}
                      >
                        {publier.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        {f.notion.masquee ? "Publier la fiche" : "Masquer la fiche"}
                      </Button>
                    </div>
                    {publier.error && <p className="text-sm text-destructive">{publier.error.message}</p>}
                  </div>
                )}
              </CardContent>
            </Card>

            {f.notion && (
              <Card>
                <CardHeader>
                  <CardTitle className="text-lg">Ce que dit le paquet de Ted</CardTitle>
                  <CardDescription>Valeurs importées de Notion, gardées à part ; la fiche ci-dessus n'est pas réécrite.</CardDescription>
                </CardHeader>
                <CardContent>
                  <dl className="grid gap-x-4 gap-y-1 text-sm sm:grid-cols-[10rem_1fr]">
                    <Ligne titre="Clé du paquet" valeur={<span className="font-mono">{f.notion.clePaquet}</span>} />
                    <Ligne titre="Titre" valeur={f.notion.titre} />
                    <Ligne titre="Auteurs" valeur={f.notion.auteurs} />
                    <Ligne titre="Année" valeur={f.notion.annee} />
                    <Ligne titre="DOI" valeur={f.notion.doi} />
                    <Ligne titre="État du DOI" valeur={f.notion.statutDoi} />
                    <Ligne titre="Titre OpenAlex" valeur={f.notion.titreOpenalex} />
                    <Ligne titre="Année OpenAlex" valeur={f.notion.anneeOpenalex} />
                    <Ligne titre="À regarder" valeur={f.notion.aRegarder} />
                    <Ligne titre="Origine" valeur={f.notion.origine} />
                  </dl>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Documents de travail ({f.documents.length})</CardTitle>
              </CardHeader>
              <CardContent>
                {f.documents.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {f.documents.map(d => (
                      <li key={d.id} className="flex flex-wrap items-center gap-2">
                        <Link href={`/admin/sources/documents?id=${d.id}`} className="text-primary hover:underline">
                          {d.titre}
                        </Link>
                        <span className="text-muted-foreground">{[d.type, d.nature].filter(Boolean).join(" · ")}</span>
                        <Badge variant="outline">{STATUT_DOCUMENT_LIBELLE[d.statut] ?? d.statut}</Badge>
                        <BadgeOrigineDocument origine={d.origine} />
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Énoncés ({f.enonces.length})</CardTitle>
                {f.enonces.length > 0 && (
                  <CardDescription>
                    <Link href={`/admin/sources/enonces?entree=${f.fiche.id}`} className="text-primary hover:underline">
                      Les relire
                    </Link>
                  </CardDescription>
                )}
              </CardHeader>
              <CardContent>
                {f.enonces.length === 0 ? (
                  <p className="text-sm text-muted-foreground">Aucun.</p>
                ) : (
                  <ul className="space-y-2 text-sm">
                    {f.enonces.map(e => (
                      <li key={e.id} className="flex flex-wrap items-start gap-2">
                        <BadgeStatutEnonce statut={e.statut} />
                        <Link href={`/admin/sources/enonces?entree=${f.fiche.id}&id=${e.id}`} className="font-mono text-xs text-primary hover:underline">
                          {e.cle}
                        </Link>
                        <span>{e.assertion}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </div>
  );
}
