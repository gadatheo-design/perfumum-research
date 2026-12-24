/**
 * Lot L3, étape 4 : la section « Littérature » d'une fiche plante, molécule ou axe.
 *
 * - « Rapporté dans » (méthode A, LOTUS) : le couple plante–molécule et l'article de la référence ;
 * - « Articles repérés automatiquement » (méthodes B et C) : l'article mentionne l'entité ;
 *   chaque lien dit « repéré automatiquement · mentionne · méthode · date » ;
 * - « Suggestions » (méthode E), sur un axe.
 *
 * Une donnée calculée, pas une donnée validée (règle 8) : chaque ligne le dit. Une phrase au plus
 * par extrait ; le résumé seulement quand l'article est sous licence libre. 20 liens par page.
 */
import { useState } from "react";
import { Link } from "wouter";
import { ApportsDesArticles } from "@/components/ApportsDesArticles";
import { BookOpen, ExternalLink } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

type TypeEntite = "plante" | "molecule" | "axe";
type Section = "reperes" | "rapporte" | "suggestions";

const TITRE_SECTION: Record<Section, string> = {
  rapporte: "Rapporté dans",
  reperes: "Articles repérés automatiquement",
  suggestions: "Suggestions",
};

const PRESENTATION: Record<Section, string> = {
  rapporte:
    "Présence d'une molécule dans la plante, rapportée par un article. Source : LOTUS, par Wikidata ; le lien est posé automatiquement.",
  reperes:
    "Articles dont le titre, le résumé ou un passage annoté nomme cette fiche. Un article qui la nomme la mentionne : il ne démontre rien à lui seul.",
  suggestions:
    "Articles proposés par une recherche sémantique sur la description de l'axe. Une suggestion, pas un lien établi.",
};

const METHODE: Record<string, string> = {
  A: "LOTUS (Wikidata)",
  B: "OpenAlex, phrase exacte",
  C: "Europe PMC, passage annoté",
  E: "OpenAlex, recherche sémantique",
};

const dateFr = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("fr-FR", { timeZone: "UTC" });
};

const lienFiche = (type: "plante" | "molecule", id: number) => (type === "plante" ? `/plantes/${id}` : `/molecules/${id}`);

function Partie({ type, id, section }: { type: TypeEntite; id: number; section: Section }) {
  const [page, setPage] = useState(1);
  const { data, isLoading } = trpc.litterature.parEntite.useQuery(
    { type, id, section, page },
    { enabled: id > 0, placeholderData: precedent => precedent, staleTime: 5 * 60_000 }
  );
  const pages = data ? Math.max(1, Math.ceil(data.total / data.parPage)) : 1;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          {TITRE_SECTION[section]}
          {data && data.total > 0 && <Badge variant="secondary">{data.total}</Badge>}
        </CardTitle>
        <CardDescription>{PRESENTATION[section]}</CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {data && data.liens.length === 0 && <p className="text-sm text-muted-foreground">Aucun article pour l'instant.</p>}
        {data?.liens.map(l => (
          <div key={l.id} className="rounded-md border p-3 space-y-1.5" data-lien-litterature={l.methode}>
            {l.autre && (
              <p className="text-sm">
                <Link href={lienFiche(l.autre.type, l.autre.id)} className="font-medium text-primary hover:underline">
                  {l.autre.nom || `${l.autre.type === "plante" ? "Plante" : "Molécule"} ${l.autre.id}`}
                </Link>
                <span className="text-muted-foreground"> — rapporté dans :</span>
              </p>
            )}
            <p className="text-sm font-medium leading-snug">
              {/* Lot R1 : le titre mène à la page de l'article ; le lien DOI (ou la source) reste plus bas. */}
              <Link href={`/articles/${l.reference.ficheId}`} className="hover:underline">
                {l.reference.titre || "Sans titre"}
              </Link>
            </p>
            <p className="text-xs text-muted-foreground">
              {[l.reference.auteurs, l.reference.annee, l.reference.revue].filter(Boolean).join(" · ")}
            </p>
            {l.extrait && (
              <blockquote className="border-l-2 pl-3 text-sm italic text-muted-foreground">
                {l.extrait}
                {l.position && <span className="not-italic text-xs"> ({l.position})</span>}
              </blockquote>
            )}
            {l.resume && (
              <details className="text-sm">
                <summary className="cursor-pointer text-xs text-muted-foreground">Résumé (licence {l.licence})</summary>
                <p className="mt-1 whitespace-pre-line">{l.resume}</p>
              </details>
            )}
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
              <Badge variant="outline" className="text-xs">
                {l.statut === "validé" ? "validé" : "repéré automatiquement"}
              </Badge>
              <span>
                {l.relation} · {METHODE[l.methode] ?? l.methode} · {dateFr(l.date)}
              </span>
              {l.referenceWikidata && (
                <a
                  href={`https://www.wikidata.org/wiki/${l.referenceWikidata}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 hover:underline"
                >
                  <ExternalLink className="h-3 w-3" /> Wikidata {l.referenceWikidata}
                </a>
              )}
              {l.reference.doi && (
                <a href={`https://doi.org/${l.reference.doi}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  <ExternalLink className="h-3 w-3" /> DOI {l.reference.doi}
                </a>
              )}
              {!l.reference.doi && l.reference.url && (
                <a href={l.reference.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:underline">
                  <ExternalLink className="h-3 w-3" /> Source
                </a>
              )}
            </div>
          </div>
        ))}
        {pages > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              Précédents
            </Button>
            <span className="text-xs text-muted-foreground">
              Page {page} sur {pages}
            </span>
            <Button variant="outline" size="sm" disabled={page >= pages} onClick={() => setPage(p => p + 1)}>
              Suivants
            </Button>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function LitteratureSection({ type, id }: { type: TypeEntite; id: number }) {
  const sections: Section[] = type === "axe" ? ["suggestions", "reperes"] : ["rapporte", "reperes"];
  return (
    <section className="space-y-4" aria-labelledby="litterature-titre">
      <h2 id="litterature-titre" className="flex items-center gap-2 text-xl font-semibold">
        <BookOpen className="h-5 w-5" /> Littérature
      </h2>
      {/* Lot R1 : une première partie, « Ce que les articles apportent » ; les parties existantes restent dessous. */}
      {type !== "axe" && <ApportsDesArticles type={type} id={id} />}
      {sections.map(s => (
        <Partie key={s} type={type} id={id} section={s} />
      ))}
    </section>
  );
}

export default LitteratureSection;
