/**
 * Lot M1 : la fiche d'un mot (/mots/:cle).
 *
 * La forme d'origine, seule ; puis sa translittération et sa langue, la prudence s'il y en a une, les
 * sens, les autres graphies, les passages, les liens, ce que le nom ouvre, les sources. Un mot peut ne
 * désigner aucune fiche du site. Un champ vide du corpus ne s'affiche pas. L'en-tête, le pied de page
 * et le fil d'Ariane sont ceux du site (WithLayout). La page ne fait que lire.
 *
 * Lot X1, parcours 3 : elle est une étape du fil d'enquête, s'épingle, et ouvre le dossier de chaque fiche
 * plante que le mot peut désigner. Ouverte seule, elle ne démarre pas un fil.
 */
import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useParams, useSearch } from "wouter";
import { Languages, Pin, PinOff, TriangleAlert } from "lucide-react";
import { BoutonDuFil } from "@/components/FilDEnquete";
import { MaQuestion } from "@/components/MaQuestion";
import { DefinitionDOrigine, Graphie, LicenceDuCorpus, LienDuMot } from "@/components/MotDOrigine";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useBreadcrumbSegments } from "@/contexts/BreadcrumbContext";
import { isSourceUnavailableError } from "@/hooks/useServices";
import { changerLEnquete, lireLEnquete, useEnquete } from "@/lib/enquete";
import { trpc } from "@/lib/trpc";
import { desepingler, empiler, epingler, estEpingle, memeObjet, suivre, type ObjetDeLEnquete } from "@shared/enquete";
import { adresseDUnMot, adresseDeLaSelection, lireQuestion, selectionParDefaut } from "@shared/exploration";
import { NON_RELU, STATUTS_DE_LIEN, direLaLecture, direLaTraduction, nomDeLaFacette, nomDuGroupe, type ChoseDesignee, type FicheDuMot, type MesureDuMot } from "@shared/lexique";

const jour = (iso: string) => iso.split("-").reverse().join(".");
const nombre = (n: number) => n.toLocaleString("fr-FR");

function Section({ nom, titre, children }: { nom: string; titre: string; children: ReactNode }) {
  return (
    <section className="space-y-3" data-section-du-mot={nom}>
      <h2 className="mt-0 mb-0 text-xl md:text-2xl font-bold">{titre}</h2>
      <ul className="space-y-3">{children}</ul>
    </section>
  );
}
const Ligne = ({ children, ...reste }: { children: ReactNode } & Record<`data-${string}`, string>) => (
  <li className="space-y-1 rounded-md border p-3 break-words" {...reste}>
    {children}
  </li>
);

/** Le nom court d'une source, l'endroit, comment elle a été lue ; il mène à la référence, plus bas. */
function Citation({ mot, id, lieu }: { mot: FicheDuMot; id: string; lieu?: string | null }) {
  const s = mot.sources.find(x => x.id === id);
  if (!s) return null;
  return (
    <p className="text-sm text-muted-foreground" dir="ltr">
      <a href={`#source-${id}`} className="underline underline-offset-2">
        {s.court}
      </a>
      {lieu && <>, {lieu}</>} · {direLaLecture(s.lecture)}
    </p>
  );
}

function Designe({ chose }: { chose: ChoseDesignee }) {
  return (
    <p className="text-sm">
      Désigne :{" "}
      {chose.adresse ? (
        <Link href={chose.adresse} className="text-primary underline underline-offset-2">
          {chose.nom}
        </Link>
      ) : (
        chose.nom
      )}{" "}
      <span className="text-muted-foreground">({chose.classe})</span>
      {chose.gbif && (
        <>
          {" · "}
          <a href={`https://www.gbif.org/species/${chose.gbif}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            GBIF
          </a>
        </>
      )}
      {chose.qid && (
        <>
          {" · "}
          <a href={`https://www.wikidata.org/wiki/${chose.qid}`} target="_blank" rel="noopener noreferrer" className="underline underline-offset-2">
            Wikidata
          </a>
        </>
      )}
    </p>
  );
}

/** Le nombre de travaux trouvés sous ce nom ; un compte absent du corpus ne se dit pas. */
function direLesTravaux(m: MesureDuMot): string {
  const total = m.travaux ?? m.sansNomLatin;
  if (total === null) return "";
  const morceaux = [`${nombre(total)} travaux${m.travaux === null ? " sans le nom latin" : ""}`];
  if (m.travaux !== null && m.sansNomLatin !== null) morceaux.push(`dont ${nombre(m.sansNomLatin)} sans le nom latin`);
  if (m.humaines !== null) morceaux.push(`${nombre(m.humaines)} en lettres et sciences sociales`);
  return `${morceaux.join(", ")}. `;
}

/** Le fil, l'épingle, et le dossier de chaque chose qui a une fiche plante. */
function DansLExplorateur({ mot }: { mot: FicheDuMot }) {
  useSearch();
  const [, naviguer] = useLocation();
  const enquete = useEnquete();
  const question = lireQuestion(new URLSearchParams(window.location.search).get("question"));
  const ici: ObjetDeLEnquete = { type: "mot", id: mot.cle, nom: mot.forme, adresse: adresseDUnMot(mot.cle, question) };
  // Le champ paraît si le lecteur arrive avec sa question, ou par le fil ; ouverte seule, la page n'en demande pas.
  const [avecQuestion] = useState(() => question !== null || lireLEnquete().etapes.slice(-1).some(e => memeObjet(e, ici)));
  useEffect(() => changerLEnquete(e => suivre(e, ici, [])), [ici.adresse]); // eslint-disable-line react-hooks/exhaustive-deps
  const epingle = estEpingle(enquete, ici);
  const dossiers = [...new Map(mot.sens.flatMap(s => (s.designe?.plante ? [[s.designe.plante, s.designe.nom] as const] : [])))];
  const vers = (id: number) => adresseDeLaSelection({ ...selectionParDefaut({ type: "plante", id }), rendu: "dossier", question }, true);
  const ouvrirLeDossier = (e: React.MouseEvent, id: number, nom: string) => {
    if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const heure = new Date().toISOString();
    changerLEnquete(x => empiler(x, { ...ici, heure, sigles: [] }, { type: "plante", id, nom, adresse: vers(id), heure, sigles: [] }));
    naviguer(vers(id));
  };
  return (
    <div className="space-y-2" data-dans-l-explorateur>
      <div className="flex flex-wrap items-center gap-2">
        <BoutonDuFil />
        <Button type="button" size="sm" variant="ghost" className="h-8" aria-pressed={epingle} data-epingler={`mot:${mot.cle}`} onClick={() => changerLEnquete(e => (epingle ? desepingler(e, ici) : epingler(e, ici)))}>
          {epingle ? <PinOff className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="mr-1 h-3.5 w-3.5" aria-hidden="true" />}
          {epingle ? "retirer l'épingle" : "épingler ce mot"}
        </Button>
      </div>
      {dossiers.length > 0 && (
        <ul className="space-y-1 text-sm">
          {dossiers.map(([id, nom]) => (
            <li key={id}>
              Peut désigner {nom} :{" "}
              <Link href={vers(id)} onClick={(e: React.MouseEvent) => ouvrirLeDossier(e, id, nom)} className="text-primary underline underline-offset-2" aria-label={`Ouvrir le dossier de la fiche : ${nom}`} data-ouvrir-le-dossier={id}>
                ouvrir son dossier
              </Link>
            </li>
          ))}
        </ul>
      )}
      {avecQuestion && <MaQuestion question={question} changer={q => naviguer(adresseDUnMot(mot.cle, q), { replace: true })} />}
    </div>
  );
}

function Fiche({ mot }: { mot: FicheDuMot }) {
  const { relecture } = mot;
  return (
    <article className="container max-w-4xl space-y-8 py-8" data-page="mot" data-cle={mot.cle}>
      <header className="space-y-4">
        <p className="inline-block rounded-md border border-amber-600/50 bg-amber-500/10 px-3 py-1 text-sm font-medium" data-relecture>
          {relecture.etat === NON_RELU ? "Non relu par un spécialiste" : [relecture.etat, relecture.par, relecture.le && jour(relecture.le)].filter(Boolean).join(" · ")}
        </p>
        <h1 className="mt-0 mb-0 text-5xl md:text-7xl font-normal leading-tight tracking-normal break-words">
          <Graphie texte={mot.forme} langue={mot.langue.code} ecriture={mot.ecriture} />
        </h1>
        <p className="text-lg">
          {mot.translitteration && (
            <>
              <strong>{mot.translitteration}</strong> ·{" "}
            </>
          )}
          {mot.langue.nom}
        </p>
        <p className="text-sm text-muted-foreground">
          {nomDuGroupe(mot.groupe)} · {mot.facettes.length > 1 ? "réunit " : ""}
          {mot.facettes.map(nomDeLaFacette).join(", ")}
        </p>
        <DansLExplorateur mot={mot} />
        {mot.note && <p>{mot.note}</p>}
        {mot.prudence && (
          <p className="flex gap-2 rounded-md border border-red-700/50 bg-red-500/10 p-3" role="note" data-prudence>
            <TriangleAlert className="mt-1 h-5 w-5 shrink-0 text-red-700 dark:text-red-400" aria-hidden="true" />
            <span className="min-w-0 break-words">
              <strong>Prudence.</strong> {mot.prudence}
            </span>
          </p>
        )}
      </header>

      <Section nom="sens" titre="Sens">
        {mot.sens.map((s, i) => (
          <Ligne key={i}>
            <p>{s.definition}</p>
            {s.original && (
              <p data-definition-originale>
                <DefinitionDOrigine texte={s.original} />
                {s.originalExtrait && <span className="text-sm text-muted-foreground"> extrait</span>}
              </p>
            )}
            <p className="flex flex-wrap gap-1">
              {s.facettes.map(f => (
                <Badge key={f} variant="secondary">
                  {nomDeLaFacette(f)}
                </Badge>
              ))}
            </p>
            {s.designe && <Designe chose={s.designe} />}
            <Citation mot={mot} id={s.source} lieu={s.lieu} />
          </Ligne>
        ))}
      </Section>

      {mot.formes.length > 0 && (
        <Section nom="graphies" titre="Autres graphies et autres noms">
          {mot.formes.map((f, i) => (
            <Ligne key={i}>
              <p>
                <Graphie texte={f.graphie} langue={mot.langue.code} ecriture={f.ecriture} className="text-xl" /> <span className="text-sm text-muted-foreground">{f.type}</span>
              </p>
              <Citation mot={mot} id={f.source} />
            </Ligne>
          ))}
        </Section>
      )}

      {mot.passages.length > 0 && (
        <Section nom="passages" titre="Passages">
          {mot.passages.map((p, i) => (
            <Ligne key={i}>
              <blockquote className="border-l-2 pl-3 text-lg">
                <Graphie texte={p.texte} langue={p.langue} />
              </blockquote>
              {p.traduction && <p>{p.traduction}</p>}
              {(p.traduction || p.traductionPar) && (
                <p className="text-sm text-muted-foreground" data-traduction>
                  {direLaTraduction(p.traductionPar ?? "")}
                </p>
              )}
              <Citation mot={mot} id={p.source} lieu={p.reference} />
            </Ligne>
          ))}
        </Section>
      )}

      {mot.liens.length > 0 && (
        <Section nom="liens" titre="Liens">
          {mot.liens.map((l, i) => {
            const autre =
              "mot" in l.autre ? (
                <LienDuMot mot={l.autre.mot} />
              ) : (
                <span>
                  <bdi className="text-lg">{l.autre.forme}</bdi>
                  {l.autre.precision && <span className="text-sm text-muted-foreground"> {l.autre.precision}</span>}
                </span>
              );
            return (
              <Ligne key={i} data-lien={l.sens} data-statut={l.statut}>
                <p>
                  {l.sens === "sortant" ? (
                    <>
                      {l.type} {autre}
                    </>
                  ) : (
                    <>
                      {autre} : {l.type} ce mot
                    </>
                  )}
                </p>
                <p className="text-sm">
                  <strong>{l.statut}</strong> : {STATUTS_DE_LIEN[l.statut]}
                </p>
                {l.note && <p className="text-sm">{l.note}</p>}
                <Citation mot={mot} id={l.source} />
              </Ligne>
            );
          })}
        </Section>
      )}

      {mot.memesChoses.length > 0 && (
        <section className="space-y-3" data-section-du-mot="memes-choses">
          <h2 className="mt-0 mb-0 text-xl md:text-2xl font-bold">Mots qui désignent la même chose, au moins une fois</h2>
          <ul className="flex flex-wrap gap-x-6 gap-y-2">
            {mot.memesChoses.map(m => (
              <li key={m.cle}>
                <LienDuMot mot={m} />
              </li>
            ))}
          </ul>
        </section>
      )}

      {mot.mesures.length > 0 && (
        <Section nom="mesures" titre="Ce que ce nom ouvre">
          {mot.mesures.map((m, i) => (
            <Ligne key={i}>
              <p>
                {direLesTravaux(m)}On y trouve : {m.contenu}.
              </p>
              {m.homonymes && <p className="text-sm">Attention, même nom pour autre chose : {m.homonymes}.</p>}
              <p className="text-sm text-muted-foreground">
                Recherche <bdi className="font-mono">{m.recherche}</bdi>, relevée le {jour(m.date)}. Un ordre de grandeur.
              </p>
              <Citation mot={mot} id={m.source} />
            </Ligne>
          ))}
        </Section>
      )}

      <Section nom="sources" titre="Sources">
        {mot.sources.map(s => (
          <li key={s.id} id={`source-${s.id}`} className="scroll-mt-24 space-y-1 break-words text-sm" data-source={s.id} dir="ltr">
            <p>
              {s.url ? (
                <a href={s.url} target="_blank" rel="noopener noreferrer" className="text-primary underline underline-offset-2">
                  {s.reference}
                </a>
              ) : (
                s.reference
              )}
            </p>
            <p className="text-muted-foreground">
              {s.genre} · {direLaLecture(s.lecture)} · Licence : {s.licence}
            </p>
          </li>
        ))}
      </Section>

      <p>
        <Link href="/mots" className="text-primary underline underline-offset-2">
          Tous les mots
        </Link>
      </p>
      <LicenceDuCorpus licence={mot.licence} />
    </article>
  );
}

export default function MotPage() {
  const { cle } = useParams<{ cle: string }>();
  const { data: mot, error, isLoading } = trpc.lexique.lire.useQuery({ cle }, { retry: false, staleTime: 5 * 60_000 });
  useBreadcrumbSegments(
    mot
      ? [
          { label: "Traditions et patrimoine", path: "/rubriques/traditions-et-patrimoine" },
          { label: "Les mots de l'odeur", path: "/mots" },
          { label: mot.translitteration ?? mot.forme, path: `/mots/${mot.cle}` },
        ]
      : null,
    [mot?.cle]
  );
  if (mot) return <Fiche key={mot.cle} mot={mot} />;
  if (isLoading) return <div className="container py-12 text-muted-foreground">Chargement…</div>;
  const indisponible = isSourceUnavailableError(error);
  return (
    <div className="container py-12 text-center" data-mot-absent>
      <Languages className="mx-auto mb-4 h-12 w-12 text-muted-foreground" aria-hidden="true" />
      <h1 className="mt-0 mb-2 text-xl md:text-2xl font-semibold">{indisponible ? "Le corpus des mots est indisponible" : error?.data?.code === "NOT_FOUND" ? "Mot introuvable" : "Ce mot ne peut pas être lu pour le moment"}</h1>
      <p className="mb-4 text-muted-foreground">{indisponible ? "Le reste du site fonctionne." : "Il n'est peut-être pas dans le corpus."}</p>
      <Link href="/mots">
        <Button variant="outline">Tous les mots</Button>
      </Link>
    </div>
  );
}
