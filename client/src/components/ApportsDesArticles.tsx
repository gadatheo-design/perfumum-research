/**
 * Lot R1, partie 4 : « Ce que les articles apportent », première partie de l'onglet
 * « Littérature » des fiches plante et molécule (pas des axes). Les parties existantes restent
 * dessous, inchangées.
 *
 * Les articles, rangés par ce qu'ils apportent à la fiche (litterature.apports, 20 par page) :
 * d'abord ceux qui rapportent ses couples (méthode A, L ou V), puis ceux qui en traitent (V ou
 * B), enfin, à part, « Hérités, à vérifier » (H). Pour l'administration, en premier, les articles
 * atteints par les notes de Ted (sourcesTed.enonces.parFiche, appelée seulement pour une session
 * d'administrateur) ; chaque énoncé ouvre sa carte.
 */
import { useState } from "react";
import { Link } from "wouter";
import { Layers } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SigleProvenance } from "@/components/SigleProvenance";
import { BoutonCarteEnonce } from "@/components/CarteEnonce";
import type { BlocDApport } from "@shared/apports";

const TITRE_DU_BLOC: Record<BlocDApport, string> = {
  apporte: "Ils rapportent ses couples plante–molécule",
  traite: "Ils en traitent",
  herite: "Hérités, à vérifier",
};

function NotesDeTed({ type, id }: { type: "plante" | "molecule"; id: number }) {
  const admin = useAuth().user?.role === "admin";
  const { data } = trpc.sourcesTed.enonces.parFiche.useQuery({ type, id }, { enabled: admin, retry: false, staleTime: 60_000 });
  if (!admin || !data || data.articles.length === 0) return null;
  return (
    <section className="space-y-2 rounded-md border border-dashed p-3" data-bloc-apports="notes-de-ted">
      <h3 className="text-sm font-semibold">Par les notes de Ted (administration)</h3>
      <ul className="space-y-2">
        {data.articles.map(a => (
          <li key={a.id} className="text-sm space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <Link href={a.adresse} className="font-medium text-primary hover:underline">
                {a.titre || "Sans titre"}
              </Link>
              {a.annee && <span className="text-xs text-muted-foreground">{a.annee}</span>}
              {a.masquee && <Badge variant="secondary">masquée</Badge>}
            </div>
            <ul className="flex flex-wrap gap-x-3 gap-y-1">
              {a.enonces.map(e => (
                <li key={e.id} className="flex items-center gap-1 text-xs">
                  <SigleProvenance provenance={e.sigle} />
                  <BoutonCarteEnonce id={e.id} className="font-mono text-primary hover:underline">
                    {e.cle}
                  </BoutonCarteEnonce>
                  <span className="text-muted-foreground">
                    {[e.statut, e.echelle].filter(Boolean).join(" · ")}
                  </span>
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ApportsDesArticles({ type, id }: { type: "plante" | "molecule"; id: number }) {
  const [page, setPage] = useState(1);
  const { data, isLoading, error } = trpc.litterature.apports.useQuery({ type, id, page }, { enabled: id > 0, retry: false, staleTime: 5 * 60_000 });
  const pages = data ? Math.max(1, Math.ceil(data.total / data.parPage)) : 1;
  const nomDesAutres = type === "plante" ? "molécule" : "plante";

  // Les articles de la page, en blocs consécutifs.
  const blocs: Array<{ bloc: BlocDApport; articles: NonNullable<typeof data>["articles"] }> = [];
  for (const a of data?.articles ?? []) {
    const dernier = blocs[blocs.length - 1];
    if (dernier && dernier.bloc === a.bloc) dernier.articles.push(a);
    else blocs.push({ bloc: a.bloc, articles: [a] });
  }

  return (
    <Card data-section="apports-des-articles">
      <CardHeader>
        <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
          <Layers className="h-5 w-5" aria-hidden="true" />
          Ce que les articles apportent
          {data && data.total > 0 && <Badge variant="secondary">{data.total}</Badge>}
        </CardTitle>
        <CardDescription>Les articles, rangés par ce qu'ils apportent à cette fiche.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <NotesDeTed type={type} id={id} />
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {error && <p className="text-sm text-muted-foreground">Cette partie ne peut pas être lue.</p>}
        {data && data.total === 0 && <p className="text-sm text-muted-foreground">Aucun article ne rapporte ni ne traite cette fiche pour l'instant.</p>}
        {blocs.map((b, i) => (
          <section
            key={`${b.bloc}-${i}`}
            className={b.bloc === "herite" ? "space-y-2 rounded-md border border-dashed p-3" : "space-y-2"}
            data-bloc-apports={b.bloc}
          >
            <h3 className="text-sm font-semibold">
              {TITRE_DU_BLOC[b.bloc]} <span className="font-normal text-muted-foreground">({data?.comptes[b.bloc]})</span>
            </h3>
            <ul className="space-y-3">
              {b.articles.map(a => (
                <li key={a.id} className="rounded-md border p-3 space-y-1.5 text-sm" data-article-apport={a.id}>
                  <Link href={a.adresse} className="font-medium leading-snug text-primary hover:underline">
                    {a.titre || "Sans titre"}
                  </Link>
                  <p className="text-xs text-muted-foreground">{[a.auteurs, a.annee, a.revue].filter(Boolean).join(" · ")}</p>
                  {a.rapporte && (
                    <p className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
                      <SigleProvenance provenance={a.rapporte.sigle} />
                      <span>
                        rapporte {a.rapporte.nombre} {nomDesAutres}
                        {a.rapporte.nombre > 1 ? "s" : ""} :
                      </span>
                      {a.rapporte.entites.map((e, k) => (
                        <span key={e.id}>
                          <Link href={e.adresse} className="hover:underline">
                            {e.nom}
                          </Link>
                          {k < a.rapporte!.entites.length - 1 ? "," : ""}
                        </span>
                      ))}
                      {a.rapporte.autres > 0 && (
                        <Link href={a.rapporte.adresseSuite} className="text-primary hover:underline">
                          et {a.rapporte.autres} autre{a.rapporte.autres > 1 ? "s" : ""}
                        </Link>
                      )}
                    </p>
                  )}
                  {a.traite && (
                    <p className="flex flex-wrap items-center gap-1.5">
                      <SigleProvenance provenance={a.traite.sigle} avecStatut />
                      <span>en traite</span>
                    </p>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
        {pages > 1 && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>
              Précédents
            </Button>
            <span className="text-xs text-muted-foreground">
              page {page} sur {pages}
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

export default ApportsDesArticles;
