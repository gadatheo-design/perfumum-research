/**
 * Lot R1, partie 3 : la page d'un article (/articles/:id), une fiche de la bibliographie.
 *
 * Ce que montre la page (articles.page, lecture seule) :
 *   - la fiche : titre, auteurs, année, revue, DOI, adresse, QID ; le résumé et un extrait
 *     seulement sous licence libre (règle du lot L3) ;
 *   - « Ce qu'il apporte » : des comptes ;
 *   - la composition rapportée, groupée par plante (ancre #plante-<id>), chaque couple avec son
 *     sigle (L lu dans une source, V validé) et son bouton « pourquoi ? » ;
 *   - ses axes ;
 *   - les autres articles qui rapportent les mêmes couples, calculés (D), jamais enregistrés ;
 *   - lot S1 : les énoncés publics qui s'appuient sur lui (enonces.parObjet) ;
 *   - « Liens et provenance » (relations.voisins, type article).
 * Pour l'administration : le badge « masquée » et l'atelier (sourcesTed.entrees.passage, appelée
 * seulement pour une session d'administrateur) : article → documents → énoncés → fiches du site.
 *
 * L'en-tête, le pied de page et le fil d'Ariane sont ceux du site, une fois (WithLayout) ; la page
 * donne son fil : Accueil › Projet et sources › Bibliographie › le titre (60 caractères au plus).
 */
import { useEffect, useMemo, useState } from "react";
import { Link, useParams } from "wouter";
import { ArrowRight, BookOpen, ExternalLink, FileText, Layers, Loader2, Microscope, Network, Quote, Wrench } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { useBreadcrumbSegments } from "@/contexts/BreadcrumbContext";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { SigleProvenance } from "@/components/SigleProvenance";
import { LiensEtProvenance } from "@/components/LiensEtProvenance";
import { Explorateur } from "@/components/Explorateur";
import { BoutonPourquoi } from "@/components/PourquoiCeLien";
import { BoutonCarteEnonce } from "@/components/CarteEnonce";
import { EnoncesDeLObjet } from "@/components/EnoncesDeLObjet";
import { couperTitre, type GroupeDePlante } from "@shared/articles";

/** Le nom, au pluriel, d'un type de fiche dont l'article traite. */
const NOMS_DES_TYPES: Record<string, string> = {
  plante: "plantes",
  "molécule": "molécules",
  recette: "recettes",
  "matière": "matières premières",
  tabac: "tabacs",
  "variété": "variétés",
  terroir: "terroirs",
  "région": "régions",
  accord: "accords",
  civilisation: "civilisations",
};

/** Réunit les groupes d'une page de la composition à ceux déjà affichés (une plante peut être coupée entre deux pages). */
function reunir(avant: GroupeDePlante[], suite: GroupeDePlante[]): GroupeDePlante[] {
  const sortie = avant.map(g => ({ ...g, molecules: [...g.molecules] }));
  for (const g of suite) {
    const ex = sortie.find(x => x.plante.id === g.plante.id);
    if (ex) ex.molecules.push(...g.molecules);
    else sortie.push(g);
  }
  return sortie;
}

function Composition({ id, groupes: premiers, total, nextOffset }: { id: number; groupes: GroupeDePlante[]; total: number; nextOffset: number | null }) {
  const utils = trpc.useUtils();
  const [groupes, setGroupes] = useState(premiers);
  const [prochain, setProchain] = useState(nextOffset);
  const [enCours, setEnCours] = useState(false);
  useEffect(() => {
    setGroupes(premiers);
    setProchain(nextOffset);
  }, [premiers, nextOffset]);
  const charger = async () => {
    if (prochain === null) return;
    setEnCours(true);
    try {
      const r = await utils.articles.page.fetch({ id, offset: prochain });
      setGroupes(g => reunir(g, r.composition.groupes));
      setProchain(r.composition.nextOffset);
    } finally {
      setEnCours(false);
    }
  };
  const affiches = groupes.reduce((n, g) => n + g.molecules.length, 0);
  return (
    <div className="space-y-4">
      {groupes.map(g => (
        <section key={g.plante.id} id={g.plante.ancre} className="scroll-mt-24 rounded-md border p-3 space-y-2" data-groupe-plante={g.plante.id}>
          <h3 className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
            <Link href={g.plante.adresse} className="font-semibold text-primary hover:underline">
              {g.plante.nom}
            </Link>
            {g.plante.nomLatin && g.plante.nomLatin !== g.plante.nom && <span className="italic text-sm text-muted-foreground">{g.plante.nomLatin}</span>}
            <span className="text-xs text-muted-foreground">
              {g.total} molécule{g.total > 1 ? "s" : ""}
            </span>
          </h3>
          <ul className="flex flex-wrap gap-x-4 gap-y-1">
            {g.molecules.map(m => (
              <li key={m.id} className="flex items-center gap-1.5 text-sm" data-couple={`${g.plante.id}-${m.id}`}>
                <SigleProvenance provenance={m.sigle} />
                <Link href={m.adresse} className="hover:underline">
                  {m.nom}
                </Link>
                <BoutonPourquoi a={{ type: "plante", id: g.plante.id }} b={{ type: "molécule", id: m.id }} groupe="Composition rapportée" objet={m.nom} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      {prochain !== null && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {affiches} couples affichés sur {total}
          </span>
          <Button variant="outline" size="sm" onClick={charger} disabled={enCours}>
            {enCours && <Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />}
            Afficher la suite
          </Button>
        </div>
      )}
    </div>
  );
}

/** L'atelier (administration) : article → documents → énoncés → fiches du site. */
function Atelier({ id, titre, adresseAdmin }: { id: number; titre: string; adresseAdmin: string }) {
  const admin = useAuth().user?.role === "admin";
  const { data, isLoading, error } = trpc.sourcesTed.entrees.passage.useQuery({ id }, { enabled: admin, retry: false, staleTime: 60_000 });
  if (!admin) return null;
  const reste = new Set(data?.resteARelier ?? []);
  return (
    <Card className="mt-8 border-dashed" data-section="atelier">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-lg">
          <Wrench className="h-5 w-5" aria-hidden="true" />
          Atelier : des notes de Ted aux fiches du site
        </CardTitle>
        <CardDescription>Administration seulement. Les notes de Ted ne sont jamais publiques.</CardDescription>
      </CardHeader>
      <CardContent className="space-y-6">
        <Link href={adresseAdmin}>
          <Button variant="outline" size="sm">
            Modifier ou publier la fiche
          </Button>
        </Link>
        {isLoading && <p className="text-sm text-muted-foreground">Chargement…</p>}
        {error && <p className="text-sm text-muted-foreground">Les notes de Ted ne peuvent pas être lues.</p>}
        {data && data.enonces.length === 0 && data.documents.length === 0 && (
          <p className="text-sm text-muted-foreground">Aucun document ni énoncé des notes de Ted ne s'appuie sur cette fiche.</p>
        )}
        {data && (data.enonces.length > 0 || data.documents.length > 0) && (
          <div className="grid gap-4 lg:grid-cols-4" data-passage>
            <div className="space-y-2">
              <h3 className="text-sm font-semibold">L'article</h3>
              <p className="text-sm">{couperTitre(titre, 120)}</p>
            </div>
            <div className="space-y-2">
              <h3 className="flex items-center gap-1 text-sm font-semibold">
                <ArrowRight className="h-3.5 w-3.5 hidden lg:inline" aria-hidden="true" />
                Documents qui l'analysent ({data.documents.length})
              </h3>
              <ul className="space-y-1 text-sm">
                {data.documents.map(d => (
                  <li key={d.id}>
                    <Link href={d.adresse} className="text-primary hover:underline">
                      {d.titre}
                    </Link>{" "}
                    <span className="text-xs text-muted-foreground">{[d.type, d.statut].filter(Boolean).join(" · ")}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="flex items-center gap-1 text-sm font-semibold">
                <ArrowRight className="h-3.5 w-3.5 hidden lg:inline" aria-hidden="true" />
                Énoncés ({data.enonces.length})
              </h3>
              <ul className="space-y-2 text-sm">
                {data.enonces.map(e => (
                  <li key={e.id} className="rounded border p-2 space-y-1" data-enonce={e.id}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <BoutonCarteEnonce id={e.id} className="font-mono text-xs text-primary hover:underline">
                        {e.cle}
                      </BoutonCarteEnonce>
                      <Badge variant="outline" className="text-[11px]">
                        {e.statut}
                      </Badge>
                      {e.echelle && <span className="text-xs text-muted-foreground">{e.echelle}</span>}
                    </div>
                    <p className="text-xs leading-snug">{e.affirmation}</p>
                    <p className="text-[11px] text-muted-foreground">
                      par {e.par.map(v => (v.par === "article" ? "l'article" : `le document « ${v.titre} »`)).join(" et ")}
                    </p>
                    {e.ponts.length > 0 && (
                      <ul className="space-y-0.5">
                        {e.ponts.map((p, i) => (
                          <li key={i} className="flex flex-wrap items-center gap-1 text-xs">
                            <SigleProvenance provenance={p.sigle} />
                            <span className="text-muted-foreground">{p.champ} →</span>
                            {p.adresse ? (
                              <Link href={p.adresse} className="text-primary hover:underline">
                                {p.cibleLibelle ?? `${p.cibleType} ${p.cibleId}`}
                              </Link>
                            ) : (
                              <span>{p.cibleLibelle ?? p.cibleType}</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}
                  </li>
                ))}
              </ul>
            </div>
            <div className="space-y-2">
              <h3 className="flex items-center gap-1 text-sm font-semibold">
                <ArrowRight className="h-3.5 w-3.5 hidden lg:inline" aria-hidden="true" />
                Fiches du site ({data.fiches.length})
              </h3>
              <ul className="space-y-1 text-sm">
                {data.fiches.map(f => (
                  <li key={`${f.type}:${f.id}`} className="flex flex-wrap items-center gap-1.5">
                    <SigleProvenance provenance={f.sigle} avecStatut />
                    {f.adresse ? (
                      <Link href={f.adresse} className="text-primary hover:underline">
                        {f.libelle ?? `${f.type} ${f.id}`}
                      </Link>
                    ) : (
                      <span>{f.libelle ?? `${f.type} ${f.id}`}</span>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}
        {data && reste.size > 0 && (
          <section className="space-y-1" data-reste-a-relier>
            <h3 className="text-sm font-semibold">Ce qui reste à relier ({reste.size})</h3>
            <p className="text-xs text-muted-foreground">Les énoncés sans aucun pont accepté.</p>
            <ul className="flex flex-wrap gap-2">
              {data.enonces
                .filter(e => reste.has(e.id))
                .map(e => (
                  <li key={e.id}>
                    <BoutonCarteEnonce id={e.id} className="font-mono text-xs text-primary hover:underline">
                      {e.cle}
                    </BoutonCarteEnonce>
                  </li>
                ))}
            </ul>
          </section>
        )}
      </CardContent>
    </Card>
  );
}

export default function ArticlePage() {
  const params = useParams<{ id: string }>();
  const id = Number(params.id);
  const valide = Number.isSafeInteger(id) && id > 0;
  const { data, isLoading, error } = trpc.articles.page.useQuery({ id }, { enabled: valide, retry: false, staleTime: 60_000 });

  useBreadcrumbSegments(
    data
      ? [
          { label: "Projet et sources", path: "/rubriques/projet-et-sources" },
          { label: "Bibliographie", path: "/bibliographie" },
          { label: couperTitre(data.fiche.titre), path: `/articles/${id}` },
        ]
      : null,
    [data?.fiche.titre, id]
  );

  // Une ancre (#plante-<id>) : la page va au groupe de cette plante une fois chargée.
  useEffect(() => {
    if (!data || typeof window === "undefined" || !window.location.hash) return;
    const cible = document.getElementById(decodeURIComponent(window.location.hash.slice(1)));
    cible?.scrollIntoView({ block: "start" });
  }, [data]);

  const traite = useMemo(() => {
    const parType = new Map<string, Array<{ sigle: string; nombre: number }>>();
    for (const t of data?.apporte.traite ?? []) {
      if (!parType.has(t.type)) parType.set(t.type, []);
      parType.get(t.type)!.push({ sigle: t.sigle, nombre: t.nombre });
    }
    return [...parType.entries()];
  }, [data]);

  if (!valide || (!isLoading && (error || !data))) {
    return (
      <div className="container py-12 text-center">
        <BookOpen className="h-12 w-12 mx-auto text-muted-foreground mb-4" aria-hidden="true" />
        <h1 className="text-xl font-semibold mb-2">Article introuvable</h1>
        <p className="text-muted-foreground mb-4">Cette fiche n'existe pas, ou elle n'est pas publiée.</p>
        <Link href="/bibliographie">
          <Button variant="outline">Retour à la bibliographie</Button>
        </Link>
      </div>
    );
  }
  if (isLoading || !data) {
    return (
      <div className="container py-8">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-2/3 bg-muted rounded" />
          <div className="h-4 w-1/3 bg-muted rounded" />
          <div className="h-40 bg-muted rounded-lg" />
        </div>
      </div>
    );
  }

  const { fiche, apporte, composition, axes, autres } = data;
  return (
    <div className="container py-8 max-w-5xl" data-page="article">
      <header className="space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="secondary">{fiche.type ?? "article"}</Badge>
          {fiche.masquee && (
            <Badge variant="destructive" title="Fiche créée par l'import des sources de Ted, pas encore publiée">
              masquée
            </Badge>
          )}
        </div>
        <h1 className="text-2xl md:text-3xl font-bold leading-tight">{fiche.titre || "Sans titre"}</h1>
        {fiche.auteurs && <p className="text-muted-foreground">{fiche.auteurs}</p>}
        <p className="text-sm text-muted-foreground">{[fiche.annee, fiche.revue].filter(Boolean).join(" · ")}</p>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {fiche.doi && (
            <a href={`https://doi.org/${fiche.doi}`} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              DOI {fiche.doi} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          {fiche.adresse && (
            <a href={fiche.adresse} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-primary hover:underline">
              Lire la source <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
          {fiche.wikidataQid && /^Q\d+$/.test(fiche.wikidataQid) && (
            <a
              href={`https://www.wikidata.org/wiki/${fiche.wikidataQid}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-primary hover:underline"
            >
              Wikidata {fiche.wikidataQid} <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          )}
        </div>
      </header>

      {(fiche.resume || fiche.extrait) && (
        <Card className="mt-6">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-base">
              <Quote className="h-4 w-4" aria-hidden="true" />
              Résumé
            </CardTitle>
            <CardDescription>Texte de l'article, montré parce qu'il est publié sous licence libre ({fiche.licence}).</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            {fiche.resume && <p className="whitespace-pre-line leading-relaxed">{fiche.resume}</p>}
            {fiche.extrait && (
              <blockquote className="border-l-2 pl-3 italic text-muted-foreground">
                Extrait : {fiche.extrait}
              </blockquote>
            )}
          </CardContent>
        </Card>
      )}

      <Card className="mt-6" data-section="apports">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-lg">
            <Layers className="h-5 w-5" aria-hidden="true" />
            Ce qu'il apporte
          </CardTitle>
        </CardHeader>
        <CardContent>
          {data.aucunLien ? (
            <p className="text-sm text-muted-foreground" data-aucun-lien>
              Le site ne relie encore cette fiche à rien.
            </p>
          ) : (
            <dl className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4 text-sm">
              <div>
                <dt className="text-muted-foreground">Couples plante–molécule rapportés</dt>
                <dd className="text-lg font-semibold">
                  {apporte.couples}{" "}
                  <span className="text-sm font-normal text-muted-foreground">
                    sur {apporte.plantes} plante{apporte.plantes > 1 ? "s" : ""}
                  </span>
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Fiches dont il traite</dt>
                <dd className="space-y-0.5">
                  {traite.length === 0 && <span className="text-muted-foreground">aucune</span>}
                  {traite.map(([type, sigles]) => (
                    <div key={type} className="flex flex-wrap items-center gap-1">
                      <span>{NOMS_DES_TYPES[type] ?? type} :</span>
                      {sigles.map(s => (
                        <span key={s.sigle} className="inline-flex items-center gap-0.5">
                          {s.nombre} <SigleProvenance provenance={s.sigle} />
                        </span>
                      ))}
                    </div>
                  ))}
                </dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Axes de recherche</dt>
                <dd className="text-lg font-semibold">{apporte.axes}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Citations reliées</dt>
                <dd>
                  cite {apporte.citations.cite} · est cité par {apporte.citations.citePar}
                </dd>
              </div>
            </dl>
          )}
        </CardContent>
      </Card>

      {composition.total > 0 && (
        <Card className="mt-6" data-section="composition">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Microscope className="h-5 w-5" aria-hidden="true" />
              Composition rapportée
            </CardTitle>
            <CardDescription>
              Les couples plante–molécule que cet article rapporte, lus dans une source (L) ou validés (V), par plante : la plus documentée d'abord.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Composition id={id} groupes={composition.groupes} total={composition.total} nextOffset={composition.nextOffset} />
          </CardContent>
        </Card>
      )}

      {axes.length > 0 && (
        <Card className="mt-6" data-section="axes">
          <CardHeader className="pb-2">
            <CardTitle className="flex items-center gap-2 text-lg">
              <Network className="h-5 w-5" aria-hidden="true" />
              Axes de recherche
            </CardTitle>
          </CardHeader>
          <CardContent>
            <ul className="flex flex-wrap gap-2">
              {axes.map(a => (
                <li key={a.id}>
                  <Link href={a.adresse}>
                    <Badge variant="outline" className="cursor-pointer hover:bg-accent">
                      {a.nom}
                    </Badge>
                  </Link>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      {autres.total > 0 && (
        <Card className="mt-6" data-section="autres-articles">
          <CardHeader className="pb-2">
            <CardTitle className="flex flex-wrap items-center gap-2 text-lg">
              <FileText className="h-5 w-5" aria-hidden="true" />
              Autres articles qui rapportent les mêmes couples
              <SigleProvenance provenance={autres.provenance} avecStatut />
            </CardTitle>
            <CardDescription>
              Calculé à l'affichage, jamais enregistré : même plante et même molécule.{" "}
              {autres.total > autres.articles.length ? `Les ${autres.articles.length} premiers sur ${autres.total}.` : ""}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <ul className="space-y-2">
              {autres.articles.map(a => (
                <li key={a.id} className="text-sm" data-autre-article={a.id}>
                  <Link href={a.adresse} className="text-primary hover:underline">
                    {a.titre || "Sans titre"}
                  </Link>
                  <span className="text-xs text-muted-foreground">
                    {" "}
                    {[a.annee, a.revue].filter(Boolean).join(" · ")} — calculé : {a.communs} couple{a.communs > 1 ? "s" : ""} en commun
                  </span>
                </li>
              ))}
            </ul>
          </CardContent>
        </Card>
      )}

      <EnoncesDeLObjet type="article" id={id} />

      {/* Lot X1 : l'explorateur relationnel. */}
      <Explorateur type="article" id={id} />

      <LiensEtProvenance type="article" id={id} />

      {fiche.adresseAdmin && <Atelier id={id} titre={fiche.titre} adresseAdmin={fiche.adresseAdmin} />}
    </div>
  );
}
