/**
 * Lot V1 : la page d'un concept (/glossaire/:cle). Sa définition et d'où elle vient, ses autres noms, sa
 * place parmi les autres, ses équivalents chez Odeuropa. Un brouillon, un concept retiré et une clé inconnue
 * donnent la même réponse. En-tête, pied de page et fil d'Ariane sont ceux du site (WithLayout).
 */
import type { ReactNode } from "react";
import { Link, useParams } from "wouter";
import { LienOdeuropa } from "@/components/DansOdeuropa";
import { SigleProvenance } from "@/components/SigleProvenance";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBreadcrumbSegments } from "@/contexts/BreadcrumbContext";
import { nomDeCategorie } from "@/lib/categoriesDuGlossaire";
import { trpc } from "@/lib/trpc";
import { ADRESSE_EXPORT_VOCABULAIRE, LICENCE_DU_VOCABULAIRE, NOMS_DES_ALIGNEMENTS, adresseDuConcept, nomDeLaLangue } from "@shared/concepts";

const NOMS_DES_GLOSSAIRES: Record<string, string> = {
  glossary: "glossaire du site",
  glossary_terms: "glossaire olfactif",
  perfumum_glossary: "glossaire PERFUMUM",
};
const direLOrigine = (ref: string) => {
  const [table, id] = ref.split(":");
  return `${NOMS_DES_GLOSSAIRES[table] ?? table}, ligne ${id}`;
};

function Section({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <section className="space-y-2">
      <h2 className="mt-0 mb-0 text-xl font-bold">{titre}</h2>
      {children}
    </section>
  );
}

function Voisins({ titre, concepts }: { titre: string; concepts: Array<{ cle: string; terme: string }> }) {
  if (!concepts.length) return null;
  return (
    <Section titre={titre}>
      <ul className="flex flex-wrap gap-x-4 gap-y-2">
        {concepts.map(c => (
          <li key={c.cle}>
            <Link href={adresseDuConcept(c.cle)} className="text-primary underline underline-offset-4">
              {c.terme}
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}

export default function ConceptPage() {
  const { cle = "" } = useParams<{ cle: string }>();
  const { data: c, isLoading, isError, refetch } = trpc.glossary.concept.useQuery({ cle }, { enabled: cle.length > 0 && cle.length <= 100 });
  useBreadcrumbSegments(
    c
      ? [
          { label: "Découvrir", path: "/rubriques/decouvrir" },
          { label: "Glossaire", path: "/glossaire" },
          { label: c.terme, path: adresseDuConcept(c.cle) },
        ]
      : null,
    [c?.cle]
  );

  if (isLoading) return <p className="container py-16 text-muted-foreground" role="status">Chargement…</p>;
  if (isError || !c) {
    return (
      <div className="container max-w-3xl space-y-4 py-16" {...(isError ? {} : { "data-concept-introuvable": "" })}>
        <h1 className="mt-0 mb-0 text-3xl font-bold">{isError ? "Le glossaire ne répond pas" : "Concept introuvable"}</h1>
        <p className="text-muted-foreground">{isError ? "La page n'a pas pu être lue." : "Aucun concept publié ne porte cette adresse."}</p>
        <div className="flex flex-wrap gap-2">
          {isError && <Button onClick={() => refetch()}>Réessayer</Button>}
          <Button asChild variant="outline">
            <Link href="/glossaire">Retour au glossaire</Link>
          </Button>
        </div>
      </div>
    );
  }

  const autresNoms = c.libelles.filter(l => l.forme !== c.terme);
  return (
    <article className="container max-w-3xl space-y-8 py-8 break-words" data-concept={c.cle}>
      <header className="space-y-3">
        <h1 className="mt-0 mb-0 text-4xl font-bold">{c.terme}</h1>
        {c.categorie && <Badge variant="outline">{nomDeCategorie(c.categorie)}</Badge>}
        {c.definition ? <p className="text-lg leading-relaxed">{c.definition}</p> : <p className="text-muted-foreground">Définition non renseignée.</p>}
        {c.definition && c.definitionSource && <p className="text-sm text-muted-foreground">Définition : {direLOrigine(c.definitionSource)}.</p>}
        {c.note && (
          <p className="border-l-2 border-primary/40 pl-3">
            <strong>Emploi.</strong> {c.note}
          </p>
        )}
      </header>

      {autresNoms.length > 0 && (
        <Section titre="Autres noms">
          <ul className="space-y-1">
            {autresNoms.map(l => (
              <li key={`${l.forme} ${l.langue}`}>
                <span lang={l.langue ?? undefined} dir="auto">{l.forme}</span> <span className="text-sm text-muted-foreground">({nomDeLaLangue(l.langue)})</span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      <Voisins titre="Notion plus large" concepts={c.plusLarges} />
      <Voisins titre="Notions plus précises" concepts={c.plusPrecis} />
      <Voisins titre="Notions associées" concepts={c.associes} />

      {c.alignements.length > 0 && (
        <Section titre="Chez Odeuropa">
          <ul className="space-y-2">
            {c.alignements.map(a => (
              <li key={`${a.type} ${a.uri}`} className="flex flex-wrap items-center gap-2">
                <span>{NOMS_DES_ALIGNEMENTS[a.type]} :</span>
                <LienOdeuropa uri={a.uri} />
                <SigleProvenance provenance={a.provenance} avecStatut />
              </li>
            ))}
          </ul>
        </Section>
      )}

      <footer className="space-y-1 border-t pt-4 text-sm text-muted-foreground">
        {c.origines.length > 0 && <p>Origine : {c.origines.map(o => direLOrigine(`${o.table}:${o.id}`)).join(" ; ")}.</p>}
        <p>
          Vocabulaire de PERFUMUM sous licence{" "}
          <a href={LICENCE_DU_VOCABULAIRE.page} target="_blank" rel="noopener noreferrer license" className="underline underline-offset-2">
            {LICENCE_DU_VOCABULAIRE.nom}
          </a>
          .{" "}
          <a href={ADRESSE_EXPORT_VOCABULAIRE} download className="underline underline-offset-2">
            Télécharger en SKOS (Turtle)
          </a>
        </p>
      </footer>
    </article>
  );
}
