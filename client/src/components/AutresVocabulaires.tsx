/**
 * Essai SKOS : « Autres vocabulaires », dans l'explorateur d'une molécule et sous la recherche d'une graphie.
 * Le chemin suivi (chaque concept choisi) vit dans l'adresse (`voc=`). Trois sortes de liens restent
 * séparées : déclaré par la source, envisagé par PERFUMUM, porté par un énoncé. Rien n'est écrit.
 *
 * Le volet n'existe que si le bandeau du site d'essai annonce des vocabulaires ouverts : ailleurs, il ne
 * s'affiche pas et ne demande rien au serveur.
 */
import { useState, type ReactNode } from "react";
import { BookOpen, ExternalLink, Loader2, Undo2 } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { Button } from "@/components/ui/button";
import { Graphie } from "@/components/LesNoms";
import type { SpecRelations } from "@shared/dessin";
import {
  DIRE_LA_REGLE,
  DIRE_LE_VERBE,
  LANGUE_DE_LECTURE,
  MARQUE_DES_VOCABULAIRES,
  PHRASE_DE_LA_GRAPHIE,
  PHRASE_DE_PORTEE,
  avancer,
  type ConceptCourt,
  type FicheConcept,
  type FicheLocale,
  type Identite,
  type LienDeclare,
  type Passage,
  type Provenance,
  type RapprochementMontre,
  type Repartition,
} from "@shared/vocabulaires";

const OPTIONS = { retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false } as const;
const vocabulairesOuverts = () => !!document.querySelector<HTMLMetaElement>('meta[name="perfumum-lecture-seule"]')?.content.includes(MARQUE_DES_VOCABULAIRES);
const NOM_DE_LANGUE = new Intl.DisplayNames(["fr"], { type: "language" });
const direLaLangue = (l: string | null) => (l ? (NOM_DE_LANGUE.of(l) ?? l) : "langue non déclarée");

type OuvrirUneFiche = (o: { type: "molécule"; id: number; nom: string; adresse: string }, chemin: string[]) => void;
type Enonces = SpecRelations["groupes"][number];

interface ProprietesCommunes {
  chemin: string[];
  changer: (chemin: string[]) => void;
  ouvrir: OuvrirUneFiche;
}

export function AutresVocabulaires(p: ProprietesCommunes & { fiche: { id: number; nom: string }; enonces: Enonces | null; ouvrirLEnonce: (o: Enonces["marques"][number], retour: HTMLElement | null) => void }) {
  return vocabulairesOuverts() ? <DUneMolecule {...p} /> : null;
}
export function AutresVocabulairesDUnMot(p: ProprietesCommunes & { q: string }) {
  return vocabulairesOuverts() ? <DUnMot {...p} /> : null;
}

function Cadre({ children }: { children: ReactNode }) {
  return (
    <section className="rounded-md border p-3 md:p-4 space-y-4" aria-labelledby="autres-vocabulaires-titre" data-autres-vocabulaires>
      <div>
        <h3 id="autres-vocabulaires-titre" className="text-base md:text-base font-semibold flex items-center gap-2">
          <BookOpen className="h-4 w-4" aria-hidden="true" /> Autres vocabulaires
        </h3>
        <p className="text-xs text-muted-foreground">Des classements faits ailleurs, lus dans une copie locale. {PHRASE_DE_PORTEE}</p>
      </div>
      {children}
    </section>
  );
}
const Attente = () => (
  <p className="text-sm text-muted-foreground flex items-center gap-2">
    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Lecture…
  </p>
);
const Titre = ({ children }: { children: ReactNode }) => <h4 className="text-sm md:text-sm font-semibold">{children}</h4>;

function DUneMolecule({ fiche, chemin, changer, ouvrir, enonces, ouvrirLEnonce }: Parameters<typeof AutresVocabulaires>[0]) {
  const { data, error } = trpc.vocabulaires.molecule.useQuery({ id: fiche.id }, OPTIONS);
  if (error) return <Cadre><p className="text-sm text-muted-foreground">Les vocabulaires externes ne s'ouvrent pas ; la fiche et ses sources restent là.</p></Cadre>;
  if (!data) return <Cadre><Attente /></Cadre>;
  const arrivee = chemin.length > 1 ? data.departs.find(d => d.concept.ref === chemin[chemin.length - 1]) : undefined;
  return (
    <Cadre>
      <div className="space-y-2 text-sm" data-identite-de-la-fiche>
        <Titre>Cette fiche dans ces vocabulaires</Titre>
        <p className="text-xs text-muted-foreground">
          Fiche locale {data.fiche.id} : CAS {data.fiche.cas ?? "non renseigné"}, Wikidata {data.fiche.qid ?? "non renseigné"}, InChIKey {data.fiche.inchi ?? "non renseignée"}.
        </p>
        {!data.departs.length && <p data-aucun-depart>Aucun odorant de la copie locale ne porte ces identifiants ni ce nom. La fiche reste telle quelle.</p>}
        {data.departs.map(({ concept, identite }) => (
          <div key={concept.uri} className={`rounded-md border p-2 space-y-1 ${identite.etat === "vérifiée" ? "" : "border-dashed"}`} data-depart={concept.ref} data-etat-de-l-identite={identite.etat}>
            <p>
              <NomDuConcept concept={concept} /> · <EtatDeLIdentite identite={identite} />
            </p>
            {identite.etat === "nom seulement" && <p className="text-xs">Référence temporaire : seul le nom concorde. À confirmer par un identifiant avant d'en dire davantage.</p>}
            {identite.etat === "contredite" ? (
              <p className="text-xs">Un identifiant contredit l'autre : ce concept n'est pas un point de départ pour cette fiche.</p>
            ) : (
              chemin[0] !== concept.ref && (
                <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => changer([concept.ref])} data-partir-de={concept.ref}>
                  Lire ses classements
                </Button>
              )
            )}
          </div>
        ))}
        {data.jumelles.length > 0 && (
          <p className="text-xs" data-fiches-jumelles>
            {data.jumelles.length > 1 ? "D'autres fiches portent" : "Une autre fiche porte"} le même identifiant : {data.jumelles.map(j => `${j.nom} (fiche ${j.id})`).join(", ")}. Rien n'est réuni ici.
          </p>
        )}
      </div>
      {arrivee && (
        <p className="rounded-md border border-dashed p-2 text-sm" role="status" data-arrivee>
          Vous êtes arrivé ici par un classement externe : le lien suivi associe un descripteur et un odorant. Il ne dit pas que les deux molécules se trouvent dans la même matière.
        </p>
      )}
      {chemin.length > 0 && <Lecteur {...{ chemin, changer, ouvrir }} ficheOuverte={fiche.id} />}
      <div className="space-y-1 text-sm" data-liens-des-enonces>
        <Titre>Porté par un énoncé</Titre>
        {enonces?.marques.length ? (
          <ul className="flex flex-wrap gap-2">
            {enonces.marques.slice(0, 12).map(m => (
              <li key={m.cle}>
                <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={e => ouvrirLEnonce(m, e.currentTarget)}>
                  {m.nom}
                </Button>
              </li>
            ))}
            {enonces.total > 12 && <li className="text-xs text-muted-foreground self-center">12 sur {enonces.total}, les autres dans la liste ci-dessus</li>}
          </ul>
        ) : (
          <p className="text-xs text-muted-foreground">Aucun énoncé affiché pour cette fiche dans la vue en cours. Seul un énoncé, avec sa source, porte une relation scientifique.</p>
        )}
      </div>
    </Cadre>
  );
}

function DUnMot({ q, chemin, changer, ouvrir }: Parameters<typeof AutresVocabulairesDUnMot>[0]) {
  const { data, error } = trpc.vocabulaires.chercher.useQuery({ q }, OPTIONS);
  const [toutes, setToutes] = useState(false);
  if (error) return <Cadre><p className="text-sm text-muted-foreground">Les vocabulaires externes ne s'ouvrent pas ; les résultats de PERFUMUM, plus haut, n'en dépendent pas.</p></Cadre>;
  if (!data) return <Cadre><Attente /></Cadre>;
  const total = data.regles.reduce((n, r) => n + r.total, 0);
  return (
    <Cadre>
      <div className="space-y-3" data-dans-les-vocabulaires={total}>
        <p className="text-sm">
          <Graphie className="font-semibold">{q}</Graphie> : {total === 0 ? <span data-aucune-forme>aucune correspondance de forme dans {data.vocabulaires.length} vocabulaires. La graphie, ses fiches et leurs sources restent dans PERFUMUM.</span> : `${total} concept${total > 1 ? "s" : ""}, toutes langues confondues. ${PHRASE_DE_LA_GRAPHIE}`}
        </p>
        {data.translitterations.length > 0 && <p className="text-xs text-muted-foreground">Translittérations essayées : {data.translitterations.map(t => `${t.texte} (${t.source})`).join(", ")}.</p>}
        {data.regles.map(r => (
          <div key={r.regle} className="space-y-1" data-regle={r.regle}>
            <Titre>
              {r.regle} <span className="font-normal text-muted-foreground">({r.total})</span>
            </Titre>
            <p className="text-xs text-muted-foreground">{DIRE_LA_REGLE[r.regle]}</p>
            <ul className="divide-y text-sm">
              {r.concepts.slice(0, toutes ? undefined : 20).map(c => (
                <li key={c.uri} className="flex flex-wrap items-center gap-2 py-1" data-concept-trouve={c.ref}>
                  <span className="min-w-0">
                    <Graphie className="font-medium">{c.libelleTrouve.texte}</Graphie>{" "}
                    <span className="text-xs text-muted-foreground">
                      {direLaLangue(c.libelleTrouve.langue)}, libellé {c.libelleTrouve.sorte} · {c.nature} · {c.vocabulaire}
                    </span>
                  </span>
                  <Button type="button" size="sm" variant="ghost" className="ml-auto h-7 text-xs" aria-label={`Lire le concept ${c.libelleTrouve.texte}, ${c.vocabulaire}`} data-lire-le-concept={c.ref} onClick={() => changer([c.ref])}>
                    lire le concept
                  </Button>
                </li>
              ))}
            </ul>
            {r.total > 20 && !toutes && (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setToutes(true)}>
                Afficher la suite (20 sur {r.total})
              </Button>
            )}
          </div>
        ))}
        <Rapprochements liste={data.rapprochements} lire={ref => changer([ref])} />
      </div>
      {chemin.length > 0 && <Lecteur {...{ chemin, changer, ouvrir }} />}
    </Cadre>
  );
}

// ——— Lire un concept, garder un mot ———

function Lecteur({ chemin, changer, ouvrir, ficheOuverte }: ProprietesCommunes & { ficheOuverte?: number }) {
  const ref = chemin[chemin.length - 1];
  const { data, error } = trpc.vocabulaires.concept.useQuery({ chemin }, OPTIONS);
  const direLEtape = (i: number) => {
    const c = data?.etapes[i];
    return c ? `${c.libelle?.texte ?? c.ref}${c.parents.length ? ` (${c.parents.join(", ")})` : ""}` : chemin[i];
  };
  const premier = chemin.length > 2 ? chemin.slice(0, 2) : null;
  const aller = (r: string) => changer(avancer(chemin, r));
  return (
    <div className="space-y-4 border-t pt-3" data-lecteur-de-concept={ref}>
      <nav aria-label="Chemin suivi dans les vocabulaires" className="flex flex-wrap items-center gap-1 text-xs">
        <span className="text-muted-foreground">Chemin :</span>
        {chemin.map((r, i) => (
          <Button key={i} type="button" size="sm" variant={i === chemin.length - 1 ? "secondary" : "ghost"} className="h-7 text-xs" aria-current={i === chemin.length - 1 ? "step" : undefined} data-etape-du-chemin={r} onClick={() => i < chemin.length - 1 && changer(chemin.slice(0, i + 1))}>
            {i + 1}. {direLEtape(i)}
          </Button>
        ))}
        {premier && (
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => changer(premier)} data-premier-choix>
            <Undo2 className="h-3 w-3 mr-1" aria-hidden="true" /> revenir au premier choix
          </Button>
        )}
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => changer([])} data-fermer-le-chemin>
          fermer
        </Button>
      </nav>
      {error && <p className="text-sm" data-non-resolu>Ce concept n'est dans aucun fichier ouvert.</p>}
      {!data && !error && <Attente />}
      {data && (
        <>
          <LeConcept concept={data.concept} />
          {data.passage?.mot && <CeQuiChange passage={data.passage} />}
          <LiensDeclares {...{ concept: data.concept, fiches: data.fiches, aller, ficheOuverte }} ouvrir={(f, voisin) => ouvrir({ type: "molécule", id: f.id, nom: f.nom, adresse: f.adresse }, avancer(chemin, voisin))} />
          <Rapprochements liste={data.rapprochements} toujours />
          <MemeMot concept={data.concept} aller={aller} />
        </>
      )}
    </div>
  );
}

function NomDuConcept({ concept: c }: { concept: ConceptCourt }) {
  return (
    <>
      <Graphie className="font-medium">{c.libelle?.texte ?? c.ref}</Graphie>{" "}
      <span className="text-xs text-muted-foreground">
        {c.parents.length > 0 && `dans ${c.parents.join(", ")} · `}
        {c.nature} · {c.vocabulaire}
        {c.libelle?.repli && <span data-repli> · libellé en {direLaLangue(c.libelle.langue)}, faute de {direLaLangue(LANGUE_DE_LECTURE)}</span>}
      </span>
    </>
  );
}
function EtatDeLIdentite({ identite }: { identite: Identite }) {
  return (
    <span className="text-xs">
      identité <strong>{identite.etat === "nom seulement" ? "non vérifiée" : identite.etat}</strong> (
      {identite.preuves.map(p => `${p.propriete} : ${p.accord === null ? `non comparable (fiche ${p.fiche ?? "vide"}, source ${p.source ?? "vide"})` : p.accord ? `${p.source}, identique` : `fiche ${p.fiche}, source ${p.source}`}`).join(" ; ")})
    </span>
  );
}
function OuCestEcrit({ provenance: p, children }: { provenance: Provenance; children?: ReactNode }) {
  return (
    <a href={p.adresse} target="_blank" rel="noopener noreferrer" className="text-xs text-primary hover:underline inline-flex items-center gap-1" data-source-du-lien={`${p.fichier}#L${p.ligne}`}>
      {children ?? `${p.fichier}, ligne ${p.ligne}`} <ExternalLink className="h-3 w-3" aria-hidden="true" />
    </a>
  );
}

function LeConcept({ concept: c }: { concept: FicheConcept }) {
  return (
    <div className="space-y-2 text-sm" data-concept={c.uri}>
      <p className="text-base">
        <NomDuConcept concept={c} />
      </p>
      <dl className="grid grid-cols-1 sm:grid-cols-[9rem_1fr] gap-x-3 gap-y-1 text-xs [&_dt]:text-muted-foreground [&_dd]:min-w-0 [&_dd]:break-words">
        <dt>Identifiant complet</dt>
        <dd className="font-mono" data-uri>{c.uri}</dd>
        <dt>Classement</dt>
        <dd>{c.schema ?? "non déclaré"}, révision {c.revision.slice(0, 7)}</dd>
        <dt>Définition</dt>
        <dd data-definition>{c.definitions.length ? c.definitions.map(d => `${d.texte} (${direLaLangue(d.langue)})`).join(" · ") : "aucune dans le fichier"}</dd>
        <dt>Libellés</dt>
        <dd data-libelles>
          {c.libelles.map((l, i) => (
            <span key={i}>
              {i > 0 && " · "}
              <Graphie>{l.texte}</Graphie> ({direLaLangue(l.langue)}{l.sorte === "alternatif" && ", alternatif"})
            </span>
          ))}
        </dd>
        <dt>Source</dt>
        <dd><OuCestEcrit provenance={c.source} /></dd>
        <dt>Droits</dt>
        <dd>{c.droits}</dd>
      </dl>
      {c.memeNumero.length > 0 && (
        <p className="text-xs" data-meme-numero>
          Le même numéro final désigne ailleurs autre chose : {c.memeNumero.map(m => `${m.libelle?.texte ?? m.uri} (${m.nature})`).join(", ")}. Seul l'identifiant complet désigne ce concept.
        </p>
      )}
    </div>
  );
}

function CeQuiChange({ passage: p }: { passage: Passage }) {
  const ligne = (titre: string, r: Repartition<string>, quoi: string) => (
    <div data-repartition={quoi}>
      <p className="text-xs text-muted-foreground">{titre}</p>
      <ul className="text-xs">
        {(["conserves", "apparus", "quittes"] as const).map(k => (
          <li key={k} data-voisins={k}>
            <span className="font-medium">{{ conserves: "conservés", apparus: "apparus", quittes: "quittés" }[k]} :</span> {r[k].join(", ") || "aucun"}
          </li>
        ))}
      </ul>
    </div>
  );
  const nom = (c: ConceptCourt) => c.libelle?.texte ?? c.ref;
  return (
    <div className="rounded-md border p-2 space-y-2 text-sm" role="status" data-passage={`${p.de.ref}>${p.vers.ref}`}>
      <p>
        Le mot <strong data-mot-garde>{p.mot}</strong> est gardé ; le concept change : de {p.de.parents.join(", ") || p.de.vocabulaire} à {p.vers.parents.join(", ") || p.vers.vocabulaire}.
      </p>
      {ligne("Voisins déclarés par la source, comparés par leur identifiant", { conserves: p.voisins.conserves.map(nom), apparus: p.voisins.apparus.map(nom), quittes: p.voisins.quittes.map(nom) }, "voisins")}
      {ligne("Autres descripteurs de ces voisins, comparés par leur mot : calculé (D), un mot conservé peut désigner deux concepts", p.mots, "mots")}
    </div>
  );
}

const ORDRE = ["skos:broader", "skos:narrower", "skos:related", "skos:member", "owl:sameAs", "skos:exactMatch", "skos:closeMatch"];
const TITRE_DU_GROUPE = (l: LienDeclare) => (l.verbe === "skos:broader" ? (l.sens === "sortant" ? "Parents" : "Concepts rangés dessous") : l.verbe === "skos:narrower" ? (l.sens === "sortant" ? "Concepts rangés dessous" : "Parents") : l.verbe === "skos:related" ? "Voisins" : l.verbe === "skos:member" ? "Collections" : "Renvois vers d'autres références");

function LiensDeclares({ concept, fiches, aller, ouvrir, ficheOuverte }: { concept: FicheConcept; fiches: Record<string, FicheLocale[]>; aller: (ref: string) => void; ouvrir: (f: FicheLocale, voisin: string) => void; ficheOuverte?: number }) {
  const [tous, setTous] = useState(false);
  const ranges = [...concept.liens].sort((a, b) => ORDRE.indexOf(a.verbe) - ORDRE.indexOf(b.verbe));
  const groupes = [...new Set(ranges.map(TITRE_DU_GROUPE))].map(titre => ({ titre, liens: ranges.filter(l => TITRE_DU_GROUPE(l) === titre) }));
  const nom = concept.libelle?.texte ?? concept.ref;
  return (
    <div className="space-y-3" data-liens-declares>
      <Titre>Déclaré par la source</Titre>
      {!groupes.length && <p className="text-xs text-muted-foreground">Aucun lien.</p>}
      {groupes.map(g => (
        <div key={g.titre}>
          <p className="text-xs font-medium">
            {g.titre} ({g.liens.length})
          </p>
          <ul className="divide-y text-sm">
            {g.liens.slice(0, tous ? undefined : 12).map(l => {
              const cible = l.concept?.libelle?.texte ?? l.uri;
              const [de, vers] = l.sens === "sortant" ? [nom, cible] : [cible, nom];
              return (
                <li key={`${l.verbe}${l.sens}${l.uri}`} className={`py-1.5 space-y-1 ${l.suspension ? "opacity-80" : ""}`} data-lien={l.concept?.ref ?? l.uri} data-sens={l.sens}>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    {l.concept ? <span className="min-w-0"><NomDuConcept concept={l.concept} /></span> : <span className="min-w-0 break-all" data-cible-non-resolue>{l.uri} <span className="text-xs text-muted-foreground">(non résolu : ce n'est pas un concept des fichiers ouverts)</span></span>}
                    {l.concept && (
                      <Button type="button" size="sm" variant="ghost" className="ml-auto h-7 text-xs" aria-label={`Lire ${cible}`} data-aller={l.concept.ref} onClick={() => aller(l.concept!.ref)}>
                        lire
                      </Button>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Écrit : « {de} » {DIRE_LE_VERBE[l.verbe] ?? l.verbe} « {vers} » <span className="font-mono">({l.verbe})</span>
                    {l.sens === "entrant" && <span data-lu-a-rebours>, lu ici à rebours</span>} · <OuCestEcrit provenance={l.provenance} />
                    {l.aussi && <> · aussi écrit dans l'autre sens, <OuCestEcrit provenance={l.aussi} /></>}
                  </p>
                  {l.suspension && (
                    <p className="text-xs rounded border border-dashed p-1.5" data-lien-suspendu>
                      Rattachement suspendu : {l.suspension.motif} ({l.suspension.auteur}, {l.suspension.date})
                    </p>
                  )}
                  {(fiches[l.uri] ?? []).map(f => (
                    <div key={f.id} className="flex flex-wrap items-center gap-2 text-xs" data-fiche-locale={f.id} data-etat-de-l-identite={f.identite.etat}>
                      <span className="min-w-0">
                        Fiche PERFUMUM {f.id}, « {f.nom} » : <EtatDeLIdentite identite={f.identite} />
                      </span>
                      {f.id === ficheOuverte ? (
                        <span className="text-muted-foreground">la fiche ouverte</span>
                      ) : f.identite.etat === "vérifiée" ? (
                        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" data-ouvrir-la-fiche={f.id} onClick={() => ouvrir(f, l.concept!.ref)}>
                          ouvrir la fiche
                        </Button>
                      ) : (
                        <span>non ouverte : un identifiant contredit l'autre</span>
                      )}
                    </div>
                  ))}
                  {fiches[l.uri]?.length === 0 && <p className="text-xs" data-sans-fiche-locale>Aucune fiche de PERFUMUM ne porte les identifiants de cet odorant.</p>}
                </li>
              );
            })}
          </ul>
          {!tous && g.liens.length > 12 && (
            <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setTous(true)}>
              Afficher la suite (12 sur {g.liens.length})
            </Button>
          )}
        </div>
      ))}
    </div>
  );
}

/** Le même mot dans les autres classements, côte à côte : trois identifiants ne deviennent pas un. */
function MemeMot({ concept, aller }: { concept: FicheConcept; aller: (ref: string) => void }) {
  if (!concept.memeMot.length) return null;
  const ici = { ...concept, definition: concept.definitions[0]?.texte ?? null };
  return (
    <div className="space-y-2" data-meme-mot>
      <Titre>Le même mot, ailleurs</Titre>
      <p className="text-xs text-muted-foreground">{PHRASE_DE_LA_GRAPHIE}</p>
      <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {[ici, ...concept.memeMot].map((c, i) => (
          <li key={c.uri} className={`rounded-md border p-2 space-y-1 text-xs min-w-0 ${i === 0 ? "bg-muted/50" : ""}`} data-comparee={c.ref}>
            <p className="text-sm font-medium"><Graphie>{c.libelle?.texte ?? c.ref}</Graphie></p>
            <p>{c.nature}{c.parents.length > 0 && `, dans ${c.parents.join(", ")}`}</p>
            <p className="text-muted-foreground">{c.vocabulaire}</p>
            <p className="font-mono break-all">{c.uri}</p>
            <p>{c.definition ?? "Aucune définition dans le fichier."}</p>
            {i === 0 ? <p className="text-muted-foreground">le concept ouvert</p> : (
              <Button type="button" size="sm" variant="outline" className="h-7 text-xs" data-garder-le-mot={c.ref} onClick={() => aller(c.ref)}>
                garder le mot, passer ici
              </Button>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Ce que PERFUMUM envisage : à part, avec son sens et sa portée, et masquable. Une mention sans cible reste. */
function Rapprochements({ liste, lire, toujours = false }: { liste: RapprochementMontre[]; lire?: (ref: string) => void; toujours?: boolean }) {
  const [masques, setMasques] = useState(false);
  if (!liste.length && !toujours) return null;
  return (
    <div className="space-y-2" data-rapprochements>
      <div className="flex flex-wrap items-center gap-2">
        <Titre>Envisagé par PERFUMUM</Titre>
        {liste.length > 0 && (
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-pressed={masques} onClick={() => setMasques(!masques)} data-masquer-les-propositions>
            {masques ? `montrer (${liste.length})` : "masquer"}
          </Button>
        )}
      </div>
      {!liste.length && <p className="text-xs text-muted-foreground">Aucun rapprochement.</p>}
      {!masques && liste.map(r => (
        <div key={r.id} className="rounded-md border border-dashed p-2 text-xs space-y-1" data-rapprochement={r.id} data-statut={r.statut}>
          <p className="text-sm">
            <Graphie className="font-medium">{r.emploi.graphie}</Graphie>{" "}
            <span className="text-xs text-muted-foreground">({r.emploi.langue ?? "langue inconnue"})</span>{" "}
            {r.cible ? <>· {r.lien}, {r.sens} · {r.concept ? <NomDuConcept concept={r.concept} /> : <span className="break-all">{r.cible} (non résolu)</span>}</> : <span data-mention-sans-cible>· mention gardée, sans cible</span>}
          </p>
          <p><strong>{r.statut}</strong>, {r.auteur}, {r.date}{r.revision && `, révision ${r.revision.slice(0, 7)}`}. Motif : {r.motif}</p>
          <p>Portée : {r.portee}</p>
          {r.inconnu && <p data-inconnu>Reste inconnu : {r.inconnu}</p>}
          {r.emploi.source && <p className="text-muted-foreground">Source de l'emploi : {r.emploi.source}</p>}
          {r.concept && lire && <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => lire(r.concept!.ref)}>lire le concept</Button>}
        </div>
      ))}
    </div>
  );
}
