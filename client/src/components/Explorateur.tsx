/**
 * Lot X1 : « Explorer les relations », sur les fiches plante, molécule, article et énoncé, et en plein
 * écran (/explorer).
 *
 * L'adresse de la page est la seule source de la sélection (shared/exploration.ts) : chaque réglage la
 * réécrit (replaceState), un changement de rendu ou de centre y ajoute un pas (pushState) ; la charger
 * rend la même vue. Une seule spécification (relations.sousGraphe) et une seule lecture (shared/dessin/)
 * servent la liste, le graphe, la frise et le portrait : ils comptent pareil.
 *
 * La requête part quand la section approche de l'écran, ou tout de suite si l'adresse porte une
 * sélection : une fiche ouverte pour autre chose ne la paie pas. Aucune écriture.
 *
 * Lot X2d : sur une fiche plante ou molécule, la vue s'ouvre sur le graphe (`renduParDefaut`), et le lien
 * « Voir ses relations », en haut de la fiche, y mène (client/src/lib/versLesRelations.ts).
 */
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useSearch } from "wouter";
import { keepPreviousData, useIsFetching, useQueryClient } from "@tanstack/react-query";
import { Download, Eye, EyeOff, Loader2, Maximize2, Pin, PinOff, RotateCcw, Scale, Undo2, Waypoints } from "lucide-react";
import { trpc } from "@/lib/trpc";
import { useAuth } from "@/_core/hooks/useAuth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DessinSvg, pluriel, telecharger, useLargeur, variablesResolues } from "@/components/DessinSvg";
import { BoutonDuFil } from "@/components/FilDEnquete";
import { DossierDeLaPlante } from "@/components/DossierDeLaPlante";
import { AttenteDeLaCorolle, GrapheEnCorolle, LARGEUR_DE_LA_COROLLE_DANS_LA_PAGE, type ActionsDeLaCorolle } from "@/components/GrapheEnCorolle";
import { JeuLocalPrive, LesNoms, type ActionsDesNoms } from "@/components/LesNoms";
import { ListeDesTemoins } from "@/components/ListeDesTemoins";
import { MaQuestion } from "@/components/MaQuestion";
import { ChoisirUneEpingle, ChoisirUneFiche, PanneauComparer } from "@/components/PanneauComparer";
import { Portrait } from "@/components/PortraitCinqEchelles";
import { SigleProvenance } from "@/components/SigleProvenance";
import { changerLEnquete, ecouterLesEpingles, lireLEnquete, useEnquete } from "@/lib/enquete";
import { IMAGES_D_ATTENTE, cibleDeLArrivee, placerALArrivee, type Placement } from "@/lib/arriveeSurLaFiche";
import { arriveeAccueillie, arriveeVers, oublierLePassage } from "@/lib/passage";
import { ANCRE_DES_RELATIONS, adresseVersLesRelations, declarerLeCadre } from "@/lib/versLesRelations";
import { fermerLesVolets, ouvrirCarte, ouvrirOrigine, ouvrirPourquoi } from "@/lib/voletsDesLiens";
import { CLES_DES_CATEGORIES, GROUPE_DES_NOMS } from "@shared/categories";
import {
  MARQUES_DE_RELATION_MAX,
  PHRASE_DU_RETRAIT,
  ajouterUnePage,
  appliquer,
  apresRetraitDesRelations,
  corolleConvient,
  descriptionDuGraphe,
  dessinerFrise,
  dessinerGraphe,
  dessinerLeGraphe,
  direLaVoie,
  empreinteAfficheeDe,
  estAtteintEtabli,
  exporterSvg,
  geometrieDeLaCorolle,
  lireRelations,
  portraitDesRelations,
  reafficher,
  sigleEnToutesLettres,
  toutReafficher,
  type ApresRetraitDesRelations,
  type Commande,
  type EtatDeLecture,
  type GroupeDeRelationsLu,
  type MarqueLue,
  type Passage,
  type SpecRelations,
  type TypeDeCentre,
} from "@shared/dessin";
import { empiler, epingler, estEpingle, etapeChangee, suivre, type ObjetDeLEnquete } from "@shared/enquete";
import {
  RELATIONS_A_SUIVRE,
  SIGLES_DE_L_ADMINISTRATION,
  SIGLES_PAR_DEFAUT,
  adresseDUnMot,
  adresseDeLaRecherche,
  adresseDeLaSelection,
  basculerCategorie,
  dateValide,
  demandeDeLaSelection,
  ecrireSelection,
  estUnCentre,
  exporterExploration,
  lireSelection,
  nomDuFichierDExploration,
  renduParDefaut,
  relationsComparables,
  rendusDe,
  selectionDArrivee,
  typeDeLaCle,
  type Comparaison,
  type Lecteur,
  type Reference,
  type Rendu,
  type Selection,
} from "@shared/exploration";
import { rogner } from "@shared/formes";
import { adresseDUnObjet, adresseOuvrable, libelleDUnObjet, niveauDUnePlante } from "@shared/objets";
import { PHRASE_DES_CATEGORIES_VIDES } from "@shared/phrases";
import { STATUT_DE_PROVENANCE, type Provenance } from "@shared/provenance";
import { libelleDuGroupe, type Sens } from "@shared/relations";

const NOM_DU_RENDU: Record<Rendu, string> = { liste: "Liste", dossier: "Dossier", graphe: "Graphe", frise: "Frise", portrait: "Portrait" };
/** Marques montrées d'abord dans chaque catégorie de la liste. */
const PREMIERES = 12;
/** Une catégorie vide : hachurée, comme dans la figure. */
const HACHURES = "bg-[repeating-linear-gradient(45deg,transparent_0_4px,var(--border)_4px_5px)]";

interface Ouvrable {
  type: string;
  id: number | string;
  nom: string;
  adresse: string | null;
  /** Administration : l'objet n'est pas public ; il n'entre dans aucune adresse. */
  prive?: boolean;
  /** La fiche ouverte elle-même : elle s'épingle, elle ne s'ouvre pas. */
  ouverte?: true;
}

/** La sélection lue dans l'adresse, et de quoi la réécrire. L'historique des commandes reste dans la page. */
function useSelection(centre: Selection["centre"], pleinEcran: boolean, lecteur: Lecteur) {
  useSearch(); // la page se relit quand l'adresse change (réglage, retour, avance)
  const requete = window.location.search;
  const [pas, setPas] = useState<{ requete: string; historique: EtatDeLecture["historique"] }>({ requete, historique: [] });
  const { type, id } = centre;
  const selection = useMemo(() => {
    const s = lireSelection(requete, { type, id });
    if (pas.requete === requete) s.lecture.historique = pas.historique;
    return s;
  }, [requete, type, id, pas]);
  const changer = useCallback(
    (s: Selection, nouveauPas = false) => {
      const q = ecrireSelection(s, window.location.search, lecteur);
      const complete = pleinEcran ? `centre=${type}:${id}${q ? `&${q}` : ""}` : q;
      const adresse = `${window.location.pathname}${complete ? `?${complete}` : ""}${window.location.hash}`;
      window.history[nouveauPas ? "pushState" : "replaceState"](window.history.state, "", adresse);
      setPas({ requete: window.location.search, historique: s.lecture.historique });
    },
    [pleinEcran, type, id, lecteur]
  );
  return { selection, changer };
}

/**
 * Vrai dès que l'élément approche de l'écran.
 *
 * Lot X2d : une fiche qui se charge est courte. Relevé à 1280 × 900 : le cadre d'une fiche plante est
 * d'abord à 731 px du haut, à l'écran, puis le portrait et les mots le repoussent vers 2 000 px ; la
 * lecture partait donc à l'ouverture. L'approche ne compte que si le lecteur a fait défiler la page, ou
 * si la page ne lit plus rien : elle a alors sa hauteur. Ce second cas se vérifie deux images plus tard,
 * sur la place réelle du cadre : la réponse qui fait grandir la page est aussi celle qui finit ses lectures,
 * et l'observateur ne l'a pas encore dit.
 *
 * `verifier` : vrai pour une fiche plante ou molécule. Les fiches d'un article et d'un énoncé sont hors du
 * lot : elles gardent la règle d'avant, l'approche seule.
 */
const MARGE_D_APPROCHE = 300;
function useApproche(ref: React.RefObject<HTMLElement | null>, deja: boolean, verifier: boolean): boolean {
  const [vu, setVu] = useState(deja);
  const [pres, setPres] = useState(false);
  const [defile, setDefile] = useState(false);
  const lectures = useIsFetching();
  const client = useQueryClient();
  useEffect(() => {
    if (vu || !ref.current) return;
    const obs = new IntersectionObserver(e => setPres(e[e.length - 1].isIntersecting), { rootMargin: `${MARGE_D_APPROCHE}px` });
    obs.observe(ref.current);
    return () => obs.disconnect();
  }, [vu, ref]);
  useEffect(() => {
    if (vu || defile) return;
    const auDefilement = () => setDefile(true);
    window.addEventListener("scroll", auDefilement, { passive: true, once: true });
    return () => window.removeEventListener("scroll", auDefilement);
  }, [vu, defile]);
  useEffect(() => {
    if (vu || !pres) return;
    if (defile || !verifier) return setVu(true);
    if (lectures > 0) return;
    let image = requestAnimationFrame(() => {
      image = requestAnimationFrame(() => {
        const b = ref.current?.getBoundingClientRect();
        if (b && b.top < window.innerHeight + MARGE_D_APPROCHE && b.bottom > -MARGE_D_APPROCHE && client.isFetching() === 0) setVu(true);
      });
    });
    return () => cancelAnimationFrame(image);
  }, [vu, pres, defile, verifier, lectures, client, ref]);
  return vu || deja;
}

export function Explorateur({ type, id, pleinEcran = false }: { type: TypeDeCentre; id: number; pleinEcran?: boolean }) {
  if (!Number.isSafeInteger(id) || id <= 0) return null;
  return <Section key={`${type}:${id}`} type={type} id={id} pleinEcran={pleinEcran} />;
}

function Section({ type, id, pleinEcran }: { type: TypeDeCentre; id: number; pleinEcran: boolean }) {
  const { user } = useAuth();
  const admin = user?.role === "admin";
  const cadre = useRef<HTMLElement | null>(null);
  const centre = useMemo(() => ({ type, id }), [type, id]);
  // Lot X2 : le passage qui a mené à ce centre, s'il y en a un ; il ne sert qu'une fois.
  // Lot X2b : ce qui est retenu d'un « Mettre au centre », mouvement éteint compris (alors sans passage).
  const [arrivee] = useState(() => arriveeVers({ type, id }));
  const passage: Passage | null = arrivee?.passage ?? null;
  // Sur une fiche, ce geste mène au dessin : il vient en haut de l'écran (l'attente d'abord, ou le cadre, tant
  // que la lecture n'est pas arrivée) et prend le focus.
  // Le plein écran ne change pas, ni ce qui n'arrive pas par « Mettre au centre ».
  const aPlacer = arrivee !== null && !pleinEcran;
  // Lot X2d : le lien « Voir ses relations », ou une adresse de fiche qui finit par « #explorer-les-relations »,
  // mène au dessin de la même façon, sans passage : ni attente dessinée, ni voyage.
  const [parLAdresse] = useState(() => !pleinEcran && arrivee === null && adresseVersLesRelations());
  const [appels, setAppels] = useState(parLAdresse ? 1 : 0);
  const [place, setPlace] = useState(!aPlacer);
  const geste = useRef(false);
  const accueilli = useRef(false);
  const placement = useRef<Placement | null>(null);
  /** Place ce qui doit venir en haut de l'écran (le dessin ; à défaut l'attente, ou le cadre), puis le garde. */
  const lancerLePlacement = useCallback((images: number) => {
    placement.current?.arreter();
    geste.current = false;
    accueilli.current = false;
    placement.current = placerALArrivee(
      () => cibleDeLArrivee(cadre.current),
      {
        place: () => setPlace(true),
        geste: () => {
          geste.current = true;
          oublierLePassage();
        },
      },
      images
    );
  }, []);
  useEffect(() => {
    // En plein écran, ou pour un autre centre : ce qui était retenu a servi, ou ne servira pas.
    // Sur une fiche, il est gardé jusqu'à ce que le dessin soit là : une fiche qui finit de se charger peut
    // monter sa section deux fois (relevé sur la fiche d'une molécule).
    if (!aPlacer) oublierLePassage();
    if (aPlacer || parLAdresse) lancerLePlacement(IMAGES_D_ATTENTE);
    return () => {
      placement.current?.arreter();
      placement.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  /** Le lien « Voir ses relations » : l'adresse prend l'ancre, la lecture part, la page se place dans le geste. */
  const venir = useCallback(() => {
    const ancre = `#${ANCRE_DES_RELATIONS}`;
    if (window.location.hash !== ancre) window.history.pushState(window.history.state, "", `${window.location.pathname}${window.location.search}${ancre}`);
    setAppels(n => n + 1);
    // La tabulation repart du cadre, pas du haut de la page ; le dessin prendra le focus quand il sera placé.
    cadre.current?.focus({ preventScroll: true });
    lancerLePlacement(0);
  }, [lancerLePlacement]);
  // Le dessin se place dès qu'il est monté, avant de décider si son arrivée se joue.
  const replacer = useCallback(() => placement.current?.replacer(), []);
  // L'arrivée ne se joue que si le dessin est à l'écran : avec un voyage à jouer, la vue attend le premier
  // placement (deux images). Sans voyage, rien n'attend.
  const pret = place || !passage;
  const largeurDuCadre = useLargeur(cadre);
  // Ce qui n'est pas public, d'après la dernière lecture : le codec refuse de l'écrire dans une adresse.
  const [nonPublics, setNonPublics] = useState<ReadonlySet<string>>(() => new Set());
  const lecteur = useMemo<Lecteur>(() => ({ admin, nonPublics }), [admin, nonPublics]);
  const { selection, changer } = useSelection(centre, pleinEcran, lecteur);
  // La lecture part tout de suite en plein écran, quand l'adresse porte une sélection, à l'arrivée par
  // « Mettre au centre », et quand le lien « Voir ses relations » ou l'ancre de l'adresse y mènent.
  const proche = useApproche(cadre, pleinEcran || ecrireSelection(selection) !== "" || arrivee !== null || appels > 0, renduParDefaut(type) === "graphe");
  const demande = useMemo(() => demandeDeLaSelection(selection), [selection]);
  const cleDeLaDemande = JSON.stringify([demande, admin]);
  const lue = trpc.relations.sousGraphe.useQuery(demande, { enabled: proche, retry: false, staleTime: 5 * 60_000, refetchOnWindowFocus: false, placeholderData: keepPreviousData });

  // Les pages suivantes d'une catégorie, pour cette demande seulement.
  const utils = trpc.useUtils();
  const [suites, setSuites] = useState<{ demande: string; pages: Array<{ cle: string; page: SpecRelations }> }>({ demande: "", pages: [] });
  const spec = useMemo(() => {
    const s = lue.data as SpecRelations | undefined;
    if (!s) return null;
    return suites.demande === cleDeLaDemande && !lue.isPlaceholderData ? suites.pages.reduce((r, p) => ajouterUnePage(r, p.page, p.cle), s) : s;
  }, [lue.data, lue.isPlaceholderData, suites, cleDeLaDemande]);
  useEffect(() => {
    if (!admin || !spec) return;
    const prives = [spec.centre, ...spec.groupes.flatMap(g => g.marques)].filter(x => x.prive).map(x => `${x.type}:${x.id}`);
    setNonPublics(n => (prives.every(x => n.has(x)) ? n : new Set([...n, ...prives])));
  }, [admin, spec]);
  // Lot X2b : à l'arrivée sur une fiche, le cadre du dessin reçoit le focus, une fois, sans faire défiler ;
  // pas si le lecteur a déjà repris la main.
  // Lot X2d : de même quand le lien « Voir ses relations » y mène, à chaque appel.
  useEffect(() => {
    if (!(aPlacer || appels > 0) || accueilli.current || !spec || !place) return;
    accueilli.current = true;
    if (geste.current) return;
    cadre.current?.querySelector<HTMLElement>("[data-cadre-de-la-corolle]")?.focus({ preventScroll: true });
    // L'attente et le voyage ont servi ; le centre visé reste retenu, si la fiche remonte sa section.
    if (arrivee) arriveeAccueillie();
  }, [arrivee, aPlacer, spec, place, appels]);
  // Les épingles changées dans le tiroir du fil suivent dans l'adresse.
  useEffect(() => ecouterLesEpingles(e => changer({ ...selection, epingles: e.epingles.map(x => ({ type: x.type, id: x.id })) })), [changer, selection]);
  const chargerLaSuite = async (cle: string, offset: number) => {
    const page = (await utils.relations.sousGraphe.fetch({ ...demande, categories: [cle], profondeur: 1, developper: null, limite: MARQUES_DE_RELATION_MAX, offset })) as SpecRelations;
    setSuites(x => {
      const pages = x.demande === cleDeLaDemande ? x.pages : [];
      return pages.some(p => p.cle === cle && p.page.groupes.find(g => g.cle === cle)?.offset === offset) ? x : { demande: cleDeLaDemande, pages: [...pages, { cle, page }] };
    });
  };

  // Une fiche masquée pour un visiteur : rien, comme les autres sections.
  const absent = lue.error?.data?.code === "NOT_FOUND";
  // Lot X2d : sur une fiche, le cadre se déclare ; le lien « Voir ses relations » ne paraît que s'il est là.
  useLayoutEffect(() => (pleinEcran || absent ? undefined : declarerLeCadre(`${type}:${id}`, venir)), [pleinEcran, absent, type, id, venir]);
  // Lot X2d : pendant la lecture, le cadre garde la hauteur que prendra la corolle. Mesuré : sans cela, ce que lit
  // un lecteur arrêté juste sous le cadre descend de toute la hauteur du dessin quand il arrive.
  const hauteurDuDessin = selection.rendu === "graphe" && selection.profondeur === 1 && renduParDefaut(type) === "graphe" ? Math.round(geometrieDeLaCorolle(Math.max(200, Math.min(largeurDuCadre - 48, LARGEUR_DE_LA_COROLLE_DANS_LA_PAGE))).hauteur) : null;
  // Lot X2d : quand la vue arrive, le cadre grandit. Un lecteur qui en a passé le début et en voit la fin lit ce
  // qui suit : mesuré, ce texte descendait de plus de mille pixels, avec la liste comme avec le dessin. La page
  // défile d'autant, d'un coup : ce qu'il lit ne bouge pas. Rien de tel quand le cadre vient d'être placé, ni sur
  // la fiche d'un article ou d'un énoncé, qui sont hors du lot.
  const vueMontee = !lue.error && spec !== null && pret;
  const hauteurAvant = useRef<number | null>(null);
  const dejaMontee = useRef(false);
  useLayoutEffect(() => {
    const b = cadre.current?.getBoundingClientRect();
    if (!b) return;
    const avant = hauteurAvant.current;
    hauteurAvant.current = b.height;
    if (!vueMontee || dejaMontee.current) return;
    dejaMontee.current = true;
    const grandi = avant === null ? 0 : b.height - avant;
    const basAvant = b.bottom - grandi;
    if (renduParDefaut(type) !== "graphe") return;
    if (grandi > 0 && !placement.current && b.top < 0 && basAvant > 0 && basAvant < window.innerHeight) window.scrollBy({ top: grandi, behavior: "instant" });
  });
  if (absent) return pleinEcran ? <p className="text-muted-foreground">Cet objet n'existe pas, ou n'est pas public.</p> : null;
  return (
    <section ref={cadre} id={ANCRE_DES_RELATIONS} tabIndex={-1} className="rounded-lg border bg-card p-4 md:p-6 my-6 space-y-4 scroll-mt-32 outline-none" aria-labelledby="explorateur-titre" data-explorateur={`${type}:${id}`}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 id="explorateur-titre" className="text-lg font-semibold flex items-center gap-2">
            <Waypoints className="h-5 w-5" aria-hidden="true" /> Explorer les relations
          </h2>
          <p className="text-sm text-muted-foreground">Choisissez ce que vous regardez et sous quelle forme. L'adresse de la page garde votre vue.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <BoutonDuFil />
          {!pleinEcran && (
            <Link href={adresseDeLaSelection(selection, true, lecteur)} className="text-sm text-primary hover:underline inline-flex items-center gap-1" data-plein-ecran>
              <Maximize2 className="h-3.5 w-3.5" aria-hidden="true" /> Plein écran
            </Link>
          )}
        </div>
      </div>
      {lue.error ? (
        <p className="text-sm text-muted-foreground">Les relations ne peuvent pas être lues pour l'instant.</p>
      ) : vueMontee && spec ? (
        <Vue spec={spec} selection={selection} changer={changer} lecteur={lecteur} pleinEcran={pleinEcran} attente={lue.isPlaceholderData} empreinte={lue.isPlaceholderData ? undefined : (lue.data as SpecRelations | undefined)?.empreinte} chargerLaSuite={chargerLaSuite} passage={passage} auMontageDuDessin={replacer} />
      ) : passage && selection.rendu === "graphe" ? (
        <AttenteDeLaCorolle passage={passage} largeur={largeurDuCadre - 48} />
      ) : (
        <div {...(hauteurDuDessin ? { style: { minHeight: hauteurDuDessin }, "data-place-du-dessin": hauteurDuDessin } : {})}>
          <p className="text-sm text-muted-foreground flex items-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> Lecture des relations…
          </p>
        </div>
      )}
    </section>
  );
}

interface ProprietesDeLaVue {
  spec: SpecRelations;
  selection: Selection;
  changer: (s: Selection, nouveauPas?: boolean) => void;
  lecteur: Lecteur;
  pleinEcran: boolean;
  attente: boolean;
  /** L'empreinte des lignes servies pour cette demande ; absente tant qu'elle se lit. */
  empreinte: string | undefined;
  chargerLaSuite: (cle: string, offset: number) => Promise<void>;
  /** Lot X2 : le passage qui a mené à ce centre. */
  passage?: Passage | null;
  /** Lot X2c : à l'arrivée sur une fiche, ce qui place le dessin en haut de l'écran dès qu'il est monté. */
  auMontageDuDessin?: () => void;
}

function Vue({ spec, selection, changer, lecteur, pleinEcran, attente, empreinte, chargerLaSuite, passage = null, auMontageDuDessin }: ProprietesDeLaVue) {
  const { admin } = lecteur;
  const [, naviguer] = useLocation();
  const enquete = useEnquete();
  const zone = useRef<HTMLDivElement | null>(null);
  const liste = useRef<HTMLDivElement | null>(null);
  const largeur = useLargeur(zone);
  const [retrait, setRetrait] = useState<ApresRetraitDesRelations | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [touchee, setTouchee] = useState<string | null>(null);
  const [depliees, setDepliees] = useState<Record<string, number>>({});
  const [enListe, setEnListe] = useState(false);

  const etat = selection.lecture;
  const lecture = useMemo(() => lireRelations(spec, etat), [spec, etat]);
  const marques = useMemo(() => new Map(lecture.groupes.flatMap(g => g.marques.map(m => [m.marque.cle, { m, g }] as const))), [lecture]);
  const temoins = useMemo(() => new Map(spec.temoins.map(t => [t.id, t])), [spec]);
  const portrait = useMemo(() => (selection.rendu === "portrait" ? portraitDesRelations(spec) : null), [selection.rendu, spec]);
  // Lot X2 : la corolle pour une plante ou une molécule sans second saut ; les anneaux sinon.
  const enCorolle = selection.rendu === "graphe" && corolleConvient(spec);
  // Lot X2c : à l'arrivée sur une fiche, un centre dessiné en anneaux se place comme la corolle, quand sa figure
  // est montée. La corolle se place elle-même (`auMontage`), avant de décider si son arrivée se joue.
  const enAnneaux = selection.rendu === "graphe" && !enCorolle;
  useLayoutEffect(() => {
    if (enAnneaux) auMontageDuDessin?.();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const dessin = useMemo(() => {
    if (enCorolle) return null;
    if (selection.rendu === "graphe") return dessinerGraphe(spec, { nom: "figure", largeur: Math.min(largeur, pleinEcran ? 960 : 720) }, etat);
    if (selection.rendu === "frise") return dessinerFrise(spec, Math.min(largeur, 720), etat);
    return null;
  }, [selection.rendu, spec, etat, largeur, pleinEcran, enCorolle]);

  const sigles = useMemo(() => (Object.keys(lecture.parSigle) as Provenance[]).sort(), [lecture]);
  const ici: ObjetDeLEnquete = {
    type: spec.centre.type,
    id: spec.centre.id,
    nom: spec.centre.nom,
    adresse: adresseDeLaSelection(selection, pleinEcran, lecteur),
    ...(spec.centre.prive ? { prive: true } : {}),
    ...(admin ? { adressePublique: adressePublique(selection) } : {}),
  };
  /** La même vue, telle qu'un visiteur peut en recevoir l'adresse. */
  function adressePublique(s: Selection) {
    return adresseDeLaSelection(s, pleinEcran, { ...lecteur, admin: false });
  }
  // L'étape en cours du fil suit les réglages de la vue ; les épingles d'une adresse partagée rejoignent le tiroir.
  const cleDesSigles = sigles.join();
  useEffect(() => changerLEnquete(e => suivre(e, ici, sigles, empreinte)), [ici.adresse, ici.nom, ici.prive, ici.adressePublique, cleDesSigles, empreinte]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    for (const x of selection.epingles) {
      // L'adresse d'un axe porte son code, que l'épingle d'une adresse n'a pas.
      const adresse = x.type === "axe" ? null : adresseDUnObjet(x.type, x.id);
      if (adresse) changerLEnquete(e => epingler(e, { ...x, nom: `${libelleDUnObjet(x.type)} ${x.id}`, adresse }));
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const changee = attente ? null : etapeChangee(enquete, ici.adresse, empreinte);

  // ——— Les commandes de lecture ———

  const lire = (lectureSuivante: EtatDeLecture, s = selection) => changer({ ...s, lecture: lectureSuivante });
  function commander(commande: Commande) {
    const suivant = appliquer(spec, etat, commande);
    if (suivant === etat) return;
    lire(suivant);
    if (commande.action === "exclure" || commande.action === "reinclure") {
      setRetrait(apresRetraitDesRelations(spec, lecture, lireRelations(spec, suivant)));
      setMessage(null);
    } else setMessage(commande.action === "masquer" ? "Masqué : aucun compte ne change." : "Démasqué.");
  }
  function annuler() {
    const r = reafficher(spec, etat);
    if (r.identique === null) return;
    lire(r.etat);
    setRetrait(null);
    setMessage(`Lecture précédente rétablie : empreinte ${r.identique ? "identique" : "différente"} (${empreinteAfficheeDe(spec, r.etat)}).`);
  }
  function toutAnnuler() {
    const premier = toutReafficher(spec);
    lire(premier);
    setRetrait(null);
    setMessage(`Première lecture rétablie (empreinte ${empreinteAfficheeDe(spec, premier)}).`);
  }
  const touche = [...etat.masques.marques, ...etat.masques.groupes, ...etat.masques.temoins, ...etat.exclus.temoins, ...etat.exclus.sigles].length > 0 || spec.regles.couchesCalculees.some(c => !etat.exclus.couches.includes(c));

  // ——— Ouvrir, épingler, d'où vient-elle ———

  /** La vue de l'objet ouvert : même sélection, autant que son type le permet ; sinon sa page. */
  const arrivee = (o: Ouvrable, depuis = selection): Selection | null =>
    estUnCentre(o.type) && typeof o.id === "number" && adresseOuvrable(o.type, o.id) ? selectionDArrivee(depuis, { type: o.type, id: o.id }, CLES_DES_CATEGORIES) : null;
  /** L'objet tel que le fil le garde, ou null s'il n'ouvre rien. */
  function etapeVers(o: Ouvrable, depuis = selection): ObjetDeLEnquete | null {
    const s = arrivee(o, depuis);
    const adresse = s ? adresseDeLaSelection(s, pleinEcran, lecteur) : o.adresse;
    if (!adresse) return null;
    return { type: o.type, id: o.id, nom: o.nom, adresse, ...(o.prive ? { prive: true } : {}), ...(admin && s ? { adressePublique: adressePublique(s) } : {}) };
  }
  const etapeIci = (heure: string) => {
    const d = lireLEnquete().etapes.at(-1);
    const deja = d?.type === ici.type && d.id === ici.id ? d : null;
    return { ...ici, heure: deja?.heure ?? heure, sigles, ...(deja?.empreinte && deja.adresse === ici.adresse ? { empreinte: deja.empreinte } : empreinte ? { empreinte } : {}) };
  };
  /** Ouvre un objet, en passant au besoin par un autre (une branche passe par son énoncé) : chacun est une étape. */
  function ouvrir(o: Ouvrable, par?: Ouvrable) {
    const heure = new Date().toISOString();
    const passage = par ? etapeVers(par) : null;
    const but = etapeVers(o, (par && arrivee(par)) ?? selection);
    if (!but) return;
    const depart = etapeIci(heure);
    changerLEnquete(e => {
      if (!passage) return empiler(e, depart, { ...but, heure, sigles: [] });
      const etape = { ...passage, heure, sigles: [] };
      return empiler(empiler(e, depart, etape), etape, { ...but, heure, sigles: [] });
    });
    fermerLesVolets();
    naviguer(but.adresse);
  }
  /** La carte d'un énoncé, en volet ; ses ponts sont des branches. */
  function ouvrirLEnonce(x: Ouvrable, retour: HTMLElement | null) {
    ouvrirCarte({
      id: Number(x.id),
      // Une branche ouverte par l'administration est tenue pour non publique jusqu'à ce que sa vue dise le contraire.
      surBranche: branche => (branche ? ouvrir({ ...branche, ...(admin ? { prive: true } : {}) }, x) : ouvrir(x)),
      retour,
    });
  }
  /** Vers ce qui n'est pas un centre : la vue quittée, puis l'arrivée, dans le fil. */
  function quitterVers(o: ObjetDeLEnquete) {
    const heure = new Date().toISOString();
    const depart = etapeIci(heure);
    changerLEnquete(e => empiler(e, depart, { ...o, heure, sigles: [] }));
    fermerLesVolets();
    naviguer(o.adresse);
  }
  /** Chercher une graphie, sans ses espaces de bord. La question suit. */
  function chercherLaGraphie(graphie: string) {
    const q = rogner(graphie);
    quitterVers({ type: "recherche", id: q, nom: q, adresse: adresseDeLaRecherche(q, selection.question) });
  }
  const noms: ActionsDesNoms = {
    voirLePassage: (o, retour) => (o.type === "énoncé" ? ouvrirLEnonce(o, retour) : o.type === spec.centre.type && o.id === spec.centre.id && o.adresse ? naviguer(o.adresse) : ouvrir(o)),
    surCettePage: o => !pleinEcran && o.type === spec.centre.type && o.id === spec.centre.id,
    chercher: chercherLaGraphie,
    ouvrirLeMot: m => quitterVers({ type: "mot", id: m.cle, nom: m.forme, adresse: adresseDUnMot(m.cle, selection.question) }),
    adresseDuMot: cle => adresseDUnMot(cle, selection.question),
  };
  function basculerEpingle(o: Ouvrable) {
    const garde = o.type === ici.type && o.id === ici.id ? ici : etapeVers(o);
    if (!garde) return;
    changerLEnquete(e => (estEpingle(e, o) ? { ...e, epingles: e.epingles.filter(x => !(x.type === o.type && String(x.id) === String(o.id))) } : epingler(e, garde)));
    changer({ ...selection, epingles: lireLEnquete().epingles.map(x => ({ type: x.type, id: x.id })) });
  }
  function dOuVientElle(cle: string, retour: HTMLElement | null) {
    const trouve = marques.get(cle);
    if (!trouve) return;
    const { m, g } = trouve;
    const x = m.marque;
    setTouchee(cle);
    if (x.dansLaVue) return ouvrirPourquoi({ a: { type: spec.centre.type, id: spec.centre.id }, b: { type: x.type, id: Number(x.id) }, contexte: { groupe: g.groupe.libelle, objet: x.nom }, retour });
    ouvrirOrigine({
      contexte: { fiche: spec.centre.nom, groupe: g.groupe.libelle, regle: g.groupe.regle },
      marque: { type: x.type, nom: x.nom, adresse: x.adresse, sigle: x.sigle, details: x.details, origine: x.origine },
      lignes: m.lignes.map(l => {
        const t = l.temoin !== null ? temoins.get(l.temoin) : undefined;
        return { table: l.table, ligne: l.ligne, provenance: l.provenance, temoin: t ? { id: t.id, titre: t.titre, annee: t.annee, adresse: t.adresse } : null };
      }),
      retour,
    });
  }
  function montrerLaListe(cle: string) {
    setEnListe(true);
    setDepliees(d => ({ ...d, [cle]: Infinity }));
    requestAnimationFrame(() => requestAnimationFrame(() => [...(liste.current?.querySelectorAll("[data-categorie]") ?? [])].find(x => x.getAttribute("data-categorie") === cle)?.scrollIntoView({ block: "nearest" })));
  }
  function surLeDessin(e: React.MouseEvent<HTMLDivElement>) {
    const cible = e.target as Element;
    const lireAttribut = (nom: string) => cible.closest(`[${nom}]`)?.getAttribute(nom) ?? null;
    const temoin = lireAttribut("data-adresse");
    if (temoin) return naviguer(temoin);
    const marque = lireAttribut("data-marque");
    if (marque) {
      const x = marques.get(marque)?.m.marque;
      if (x?.type !== "énoncé") return dOuVientElle(marque, zone.current);
      setTouchee(marque);
      return ouvrirLEnonce(x, zone.current);
    }
    const second = lireAttribut("data-second");
    if (second) return montrerLaListe("second");
    const groupe = lireAttribut("data-autres") ?? lireAttribut("data-groupe-du-graphe");
    if (groupe) montrerLaListe(groupe);
  }

  const exporterLaPlanche = () => telecharger(nomDuFichierDExploration(spec, "svg"), "image/svg+xml", exporterSvg(dessinerLeGraphe(spec, "planche", etat), variablesResolues()));
  const exporterLeJson = () => telecharger(nomDuFichierDExploration(spec, "json"), "application/json", exporterExploration(spec, selection));

  // ——— Comparer ———

  const { comparaison } = selection;
  const [choixDeB, setChoixDeB] = useState(false);
  const comparer = (c: Comparaison | null, nouveauPas = false) => changer({ ...selection, comparaison: c }, nouveauPas);
  const suivable = (o: Ouvrable): o is Ouvrable & Reference => comparaison !== null && !o.prive && (relationsComparables(comparaison.a.type, comparaison.b.type) as string[]).includes(o.type) && typeof o.id === "number";
  const estSuivi = (o: Ouvrable) => comparaison?.suivi?.type === o.type && comparaison.suivi.id === o.id;
  const estPlante = spec.centre.type === "plante";
  const reference: Reference = { type: spec.centre.type, id: spec.centre.id };
  const deLaPaire = comparaison !== null && [comparaison.a, comparaison.b].some(x => x.type === reference.type && x.id === reference.id);
  const comparable = relationsComparables(reference.type, reference.type).length > 0 && !spec.centre.prive;
  const choisirB = (b: Reference) => {
    setChoixDeB(false);
    comparer({ a: reference, b, relation: relationsComparables(reference.type, b.type)[0], suivi: null }, true);
  };

  const boutons = (o: Ouvrable) => (
    <>
      {suivable(o) && (
        <Button type="button" size="sm" variant={estSuivi(o) ? "default" : "ghost"} className="h-7 text-xs" aria-pressed={estSuivi(o)} aria-label={`Suivre ${o.nom}`} data-suivre={`${o.type}:${o.id}`} onClick={() => comparer({ ...comparaison!, suivi: estSuivi(o) ? null : { type: o.type, id: o.id } })}>
          {estSuivi(o) ? "suivi" : "suivre"}
        </Button>
      )}
      <BoutonsDUnObjet objet={o} epingle={estEpingle(enquete, o)} ouvrir={ouvrir} epingler={basculerEpingle} />
    </>
  );
  const laListe = <ListeDesRelations {...{ lecture: lecture.groupes, spec, depliees, setDepliees, commander, dOuVientElle, ouvrirLEnonce, chargerLaSuite, boutons, noms }} reference={liste} seule={cle => changer({ ...selection, categories: [cle] })} />;
  const choisie = touchee && !enCorolle ? marques.get(touchee) : undefined;
  const corolle: ActionsDeLaCorolle = {
    dOuVientElle,
    lireLEnonce: ouvrirLEnonce,
    mettreAuCentre: m => (arrivee(m) ? () => ouvrir(m) : null),
    ouvrirLaFiche: m => (m.adresse ? () => quitterVers({ type: m.type, id: m.id, nom: m.nom, adresse: m.adresse!, ...(m.prive ? { prive: true } : {}) }) : null),
    estEpingle: m => estEpingle(enquete, m),
    epingler: basculerEpingle,
    ouvrirLArticle: naviguer,
    montrerLaListe,
  };
  const masquees = lecture.masquees;

  return (
    <div className={`space-y-4 ${attente ? "opacity-60" : ""}`} aria-busy={attente}>
      {changee && (
        <p className="rounded-md border border-dashed p-2 text-sm" role="status" data-donnees-changees>
          Les données de cette vue ont changé depuis le {new Date(changee.heure).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" })}, quand vous l'avez vue. La sélection est la même ; ce qui s'affiche est l'état d'aujourd'hui.
        </p>
      )}
      <MaQuestion question={selection.question} changer={question => changer({ ...selection, question })} />
      <Reglages {...{ spec, selection, changer, admin, commander }} />

      {comparaison ? (
        <PanneauComparer comparaison={comparaison} sigles={selection.sigles} depuis={selection.depuis} autreFiche={comparable && !deLaPaire && relationsComparables(reference.type, comparaison.b.type).length ? reference : null} changer={comparer} ouvrir={ouvrir} />
      ) : (
        comparable && (
          <div className="space-y-2">
            <Button type="button" size="sm" variant="outline" className="h-8" aria-expanded={choixDeB} onClick={() => setChoixDeB(!choixDeB)} data-comparer-avec>
              <Scale className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Comparer avec une autre fiche
            </Button>
            {choixDeB && estPlante && <ChoisirUneFiche sauf={[spec.centre.id]} choisir={id => choisirB({ type: "plante", id })} />}
            {choixDeB && <ChoisirUneEpingle avec={reference} sauf={[reference]} choisir={choisirB} />}
          </div>
        )
      )}

      <p className="text-xs text-muted-foreground" data-comptes-de-l-explorateur>
        {descriptionDuGraphe(lecture)}
        {lecture.sansAppui > 0 && ` · ${pluriel(lecture.sansAppui, "marque")} sans appui dans cette lecture`}
        {masquees > 0 && ` · ${pluriel(masquees, "masquée")}, ${masquees > 1 ? "comptées" : "comptée"}`} · empreinte <span data-empreinte>{empreinteAfficheeDe(spec, etat)}</span>
      </p>

      <div ref={zone} tabIndex={-1} className="outline-none">
        {selection.rendu === "liste" && laListe}
        {selection.rendu === "dossier" && (
          <DossierDeLaPlante spec={spec} groupes={lecture.groupes} admin={admin} noms={noms} chargerLaSuite={chargerLaSuite} ligne={m => <LigneDeMarque key={m.marque.cle} m={m} {...{ commander, dOuVientElle, ouvrirLEnonce, boutons }} />} versLaListe={() => changer({ ...selection, rendu: "liste" }, true)} />
        )}
        {dessin && (
          <div
            {...(selection.rendu === "graphe" ? { "data-cadre-des-anneaux": "" } : {})}
            className={`mx-auto w-full scroll-mt-32 ${selection.rendu === "graphe" && pleinEcran ? "max-w-[960px]" : "max-w-[720px]"} [&_[data-marque]]:cursor-pointer [&_[data-autres]]:cursor-pointer [&_[data-second]]:cursor-pointer [&_[data-groupe-du-graphe]]:cursor-pointer [&_[data-temoin]]:cursor-pointer`}
            onClick={surLeDessin}
          >
            <DessinSvg svg={dessin} etiquette={`explorateur-${selection.rendu}`} />
          </div>
        )}
        {enCorolle && <GrapheEnCorolle spec={spec} etat={etat} largeur={Math.min(largeur, LARGEUR_DE_LA_COROLLE_DANS_LA_PAGE)} description={descriptionDuGraphe(lecture)} passage={passage} actions={corolle} auMontage={auMontageDuDessin} />}
        {portrait && <Portrait spec={portrait} admin={admin} lie={{ etat, changer: lire }} />}
      </div>

      {selection.rendu === "graphe" && choisie && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border p-2 text-sm" data-marque-touchee={choisie.m.marque.cle}>
          <SigleProvenance provenance={choisie.m.sigle ?? choisie.m.marque.sigle} />
          <span className="font-medium">{choisie.m.marque.nom}</span>
          <span className="text-xs text-muted-foreground">{choisie.g.groupe.libelle}</span>
          {choisie.m.marque.phrase && <span className="basis-full text-xs text-muted-foreground">{choisie.m.marque.phrase}</span>}
          <span className="ml-auto flex flex-wrap gap-1">{boutons(choisie.m.marque)}</span>
        </div>
      )}
      {selection.rendu === "graphe" && (
        <details open={enListe} onToggle={e => setEnListe(e.currentTarget.open)} className="text-sm">
          <summary className="cursor-pointer" data-graphe-en-liste>
            Le même graphe, en liste
          </summary>
          {enListe && <div className="mt-3">{laListe}</div>}
        </details>
      )}

      {selection.rendu !== "portrait" && (
        <>
          <ListeDesTemoins temoins={lecture.temoins} commander={commander} />
          <div className="space-y-2" data-commandes-de-l-explorateur>
            <div className="flex flex-wrap items-center gap-2">
              {spec.lignes.length > 0 &&
                ([...new Set(spec.lignes.map(l => l.provenance))].filter(s => s !== "D").sort() as Provenance[]).map(s => {
                  const exclu = etat.exclus.sigles.includes(s);
                  return (
                    <Button key={s} type="button" size="sm" variant={exclu ? "default" : "outline"} className="h-8 text-xs" onClick={() => commander({ action: exclu ? "reinclure" : "exclure", cible: { genre: "sigle", sigle: s } })}>
                      {exclu ? "réinclure" : "exclure du calcul"} les lignes {s}
                    </Button>
                  );
                })}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={annuler} disabled={!etat.historique.length} data-reafficher>
                <Undo2 className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Réafficher
              </Button>
              <Button type="button" size="sm" variant="ghost" className="h-8" onClick={toutAnnuler} disabled={!touche}>
                <RotateCcw className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> Tout réafficher
              </Button>
              <span className="flex-1" />
              {boutons({ ...spec.centre, adresse: null, ouverte: true })}
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={exporterLaPlanche} data-exporter="svg">
                <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> SVG
              </Button>
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={exporterLeJson} data-exporter="json">
                <Download className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> JSON
              </Button>
            </div>
            {message && (
              <p className="text-sm" role="status" data-message-de-l-explorateur>
                {message}
              </p>
            )}
          </div>
          {retrait && <ApresRetraitEnClair retrait={retrait} />}
        </>
      )}

      {(spec.regles.plafonds.length > 0 || spec.regles.sansDate.length > 0) && (
        <p className="text-xs text-muted-foreground">
          {spec.regles.plafonds.join(" ")}
          {spec.regles.sansDate.length > 0 && ` Tables sans date, gardées entières : ${spec.regles.sansDate.join(", ")}.`}
        </p>
      )}
    </div>
  );
}

function BoutonsDUnObjet({ objet, epingle, ouvrir, epingler: basculer }: { objet: Ouvrable; epingle: boolean; ouvrir: (o: Ouvrable) => void; epingler: (o: Ouvrable) => void }) {
  // Un lieu-période n'a pas de page, mais une vue dans l'explorateur ; la fiche ouverte (sans adresse ici) s'épingle seulement.
  const ouvrable = objet.adresse !== null || (objet.type === "lieu-période" && !objet.ouverte);
  const centre = !ouvrable && estUnCentre(objet.type);
  if (!ouvrable && !centre) return null;
  return (
    <>
      {ouvrable && (
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`Ouvrir ${objet.nom}`} data-ouvrir={`${objet.type}:${objet.id}`} onClick={() => ouvrir(objet)}>
          ouvrir
        </Button>
      )}
      <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-pressed={epingle} aria-label={`${epingle ? "Retirer l'épingle" : "Épingler"} ${objet.nom}`} data-epingler={`${objet.type}:${objet.id}`} onClick={() => basculer(objet)}>
        {epingle ? <PinOff className="h-3.5 w-3.5" aria-hidden="true" /> : <Pin className="h-3.5 w-3.5" aria-hidden="true" />}
        {centre && <span className="ml-1">{epingle ? "épinglée" : "épingler cette fiche"}</span>}
      </Button>
    </>
  );
}

// ——— La sélection ———

function Reglages({ spec, selection, changer, admin, commander }: Pick<ProprietesDeLaVue, "spec" | "selection" | "changer"> & { admin: boolean; commander: (c: Commande) => void }) {
  const cles = spec.groupes.map(g => g.cle);
  // Vide, une catégorie dit sa lacune (« aucun terroir ») ; si plusieurs ont la même phrase, leur nom les distingue.
  const nomDeLaPastille = (g: SpecRelations["groupes"][number], total: number) => (total || !g.absence || spec.groupes.some(x => x !== g && x.absence === g.absence) ? g.libelle : g.absence);
  const rendus = rendusDe(selection.centre.type);
  const sigles = [...SIGLES_PAR_DEFAUT, ...(admin ? SIGLES_DE_L_ADMINISTRATION : [])];

  /** Une couche calculée : sa pastille l'allume et l'éteint. */
  const couche = (cle: string) => {
    const eteinte = selection.lecture.exclus.couches.includes(cle);
    if (eteinte && selection.categories.length && !selection.categories.includes(cle)) {
      const couches = selection.lecture.exclus.couches.filter(c => c !== cle);
      return changer({ ...selection, categories: [...selection.categories, cle], lecture: { ...selection.lecture, exclus: { ...selection.lecture.exclus, couches } } });
    }
    commander({ action: eteinte ? "reinclure" : "exclure", cible: { genre: "couche", cle } });
  };

  // Les catégories dont les marques se développent, et les relations à suivre depuis leur type.
  const aSuivre = spec.groupes.flatMap(g => {
    const type = g.marques[0]?.type ?? typeDeLaCle(g.cle);
    return g.genre === "marques" && !g.calculee && g.total > 0 && RELATIONS_A_SUIVRE[type] ? RELATIONS_A_SUIVRE[type].map(relation => ({ categorie: g.cle, relation, libelle: `${g.libelle} › ${enClair(relation)}` })) : [];
  });
  const valeur = selection.developper ? `${selection.developper.categorie}>${selection.developper.relation}` : "";
  const profondeur = (p: 1 | 2) => {
    const premiere = selection.developper ?? (aSuivre[0] ? { categorie: aSuivre[0].categorie, relation: aSuivre[0].relation } : null);
    changer({ ...selection, profondeur: p, developper: p === 2 ? premiere : null });
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label="La forme de la vue">
        {rendus.map(r => (
          <Button key={r} type="button" size="sm" variant={selection.rendu === r ? "default" : "outline"} className="h-8" aria-pressed={selection.rendu === r} data-rendu={r} onClick={() => selection.rendu !== r && changer({ ...selection, rendu: r }, true)}>
            {NOM_DU_RENDU[r]}
          </Button>
        ))}
      </div>

      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Les catégories de relations">
        {spec.groupes.map(g => {
          const total = g.genre === "liste" ? (g.liste?.total ?? 0) : g.total;
          const allumee = g.calculee ? g.choisi && !selection.lecture.exclus.couches.includes(g.cle) : g.choisi;
          return (
            <button
              key={g.cle}
              type="button"
              aria-pressed={allumee}
              title={total ? g.regle : g.absence || g.libelle}
              data-pastille={g.cle}
              onClick={() => (g.calculee ? couche(g.cle) : changer(basculerCategorie(selection, cles, g.cle)))}
              className={`rounded-full border px-2.5 py-1 text-xs text-left ${total ? "" : HACHURES} ${g.calculee ? "border-dashed" : ""} ${allumee ? "border-primary text-foreground" : "text-muted-foreground opacity-60"}`}
            >
              <span className="bg-card rounded px-0.5">
                {nomDeLaPastille(g, total)} · {total}
                {g.calculee && " · calculé"}
              </span>
            </button>
          );
        })}
        {selection.categories.length > 0 && (
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => changer({ ...selection, categories: [] })} data-toutes-les-categories>
            toutes les catégories
          </Button>
        )}
      </div>
      {spec.groupes.some(g => !(g.genre === "liste" ? g.liste?.total : g.total)) && <p className="text-xs text-muted-foreground">{PHRASE_DES_CATEGORIES_VIDES}</p>}

      <div className="flex flex-wrap items-end gap-x-6 gap-y-3 text-sm">
        <fieldset className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <legend className="text-xs text-muted-foreground mb-1">D'où viennent les liens</legend>
          {sigles.map(s => (
            <label key={s} className="inline-flex items-center gap-1 text-xs" title={sigleEnToutesLettres(s)}>
              <input type="checkbox" checked={selection.sigles.includes(s)} data-sigle={s} onChange={e => changer({ ...selection, sigles: e.target.checked ? [...selection.sigles, s] : selection.sigles.filter(x => x !== s) })} />
              <span className="font-mono font-semibold">{s}</span> {STATUT_DE_PROVENANCE[s]}
            </label>
          ))}
        </fieldset>
        <label className="text-xs text-muted-foreground flex flex-col gap-1">
          Depuis le
          <Input type="date" className="h-8 w-40" value={selection.depuis ?? ""} data-depuis onChange={e => (e.target.value === "" || dateValide(e.target.value)) && changer({ ...selection, depuis: e.target.value || null })} />
        </label>
        <div className={`flex flex-col gap-1 min-w-0 max-w-full ${selection.centre.type === "lieu-période" ? "hidden" : ""}`}>
          <span className="text-xs text-muted-foreground">Sauts</span>
          <div className="flex flex-wrap items-center gap-2">
            {([1, 2] as const).map(p => (
              <Button key={p} type="button" size="sm" variant={selection.profondeur === p ? "default" : "outline"} className="h-8" aria-pressed={selection.profondeur === p} data-profondeur={p} disabled={p === 2 && !aSuivre.length} onClick={() => profondeur(p)}>
                {p === 1 ? "un" : "deux"}
              </Button>
            ))}
            {selection.profondeur === 2 && (
              <select
                aria-label="La relation à suivre au second saut"
                className="h-8 rounded-md border bg-background px-2 text-xs max-w-full"
                value={valeur}
                data-a-suivre
                onChange={e => {
                  const [categorie, relation] = e.target.value.split(">");
                  changer({ ...selection, developper: { categorie, relation } });
                }}
              >
                {!aSuivre.some(x => `${x.categorie}>${x.relation}` === valeur) && <option value={valeur}>Choisir une relation à suivre</option>}
                {aSuivre.map(x => (
                  <option key={`${x.categorie}>${x.relation}`} value={`${x.categorie}>${x.relation}`}>
                    {x.libelle}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

const enClair = (cle: string) => {
  const [relation, sens] = cle.split(":");
  return libelleDuGroupe(relation, sens as Sens, typeDeLaCle(cle));
};

// ——— La liste ———

interface ProprietesDeLaListe {
  lecture: GroupeDeRelationsLu[];
  spec: SpecRelations;
  depliees: Record<string, number>;
  setDepliees: React.Dispatch<React.SetStateAction<Record<string, number>>>;
  commander: (c: Commande) => void;
  dOuVientElle: (cle: string, retour: HTMLElement | null) => void;
  ouvrirLEnonce: (x: Ouvrable, retour: HTMLElement | null) => void;
  chargerLaSuite: (cle: string, offset: number) => Promise<void>;
  boutons: (o: Ouvrable) => React.ReactNode;
  noms: ActionsDesNoms;
  seule: (cle: string) => void;
  reference: React.RefObject<HTMLDivElement | null>;
}

function ListeDesRelations(p: ProprietesDeLaListe) {
  const montres = p.lecture.filter(g => g.groupe.choisi && g.dessine);
  return (
    <div ref={p.reference} className="space-y-5" data-liste-de-l-explorateur>
      {montres.filter(g => g.groupe.genre === "marques" && g.groupe.total > 0).map(g => <Categorie key={g.groupe.cle} g={g} {...p} />)}
      {/* Le couple dont on vient n'a pas de notice : la page le dit, avec le nom du couple. */}
      {montres.filter(g => g.groupe.cle === "notices_du_couple" && !g.groupe.total).map(({ groupe }) => (
        <p key={groupe.cle} className="text-sm" data-couple-sans-notice>
          <span className="font-semibold">{groupe.libelle}</span> : {groupe.absence}.
        </p>
      ))}
      {montres.filter(g => g.groupe.genre === "liste" && g.groupe.liste && g.groupe.liste.total > 0).map(({ groupe }) => (
        <details key={groupe.cle} className="text-sm" data-categorie={groupe.cle}>
          <summary className="cursor-pointer">
            {groupe.libelle} : {groupe.liste!.phrase}
          </summary>
          {groupe.cle === GROUPE_DES_NOMS ? (
            <LesNoms formes={groupe.formes ?? []} total={groupe.liste!.total} mots={groupe.mots} {...p.noms} />
          ) : (
            <ul className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs">
              {groupe.liste!.elements.map(e => (
                <li key={String(e.id)}>{e.adresse ? <Link href={e.adresse} className="text-primary hover:underline">{e.nom}</Link> : e.nom}</li>
              ))}
            </ul>
          )}
        </details>
      ))}
      <JeuLocalPrive formes={p.spec.jeuLocal} />
      {!montres.some(g => g.groupe.total > 0) && <p className="text-sm text-muted-foreground">Aucune marque dans cette sélection.</p>}
      {p.spec.second && <SecondSaut {...p} />}
    </div>
  );
}

function Categorie({ g, depliees, setDepliees, commander, dOuVientElle, ouvrirLEnonce, chargerLaSuite, boutons, seule }: ProprietesDeLaListe & { g: GroupeDeRelationsLu }) {
  const [enCours, setEnCours] = useState(false);
  const { cle, libelle, total, nextOffset, calculee, regle } = g.groupe;
  const montrees = g.marques.slice(0, depliees[cle] ?? PREMIERES);
  const suite = async () => {
    setDepliees(d => ({ ...d, [cle]: Infinity }));
    if (montrees.length < g.marques.length || nextOffset === null) return;
    setEnCours(true);
    try {
      await chargerLaSuite(cle, nextOffset);
    } finally {
      setEnCours(false);
    }
  };
  return (
    <section className="space-y-1.5" data-categorie={cle}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-sm font-semibold" title={regle}>
          {libelle}{" "}
          <span className="font-normal text-muted-foreground">
            ({g.groupe.plafonne && "au moins "}
            {total}
            {calculee ? ", calculé, non établi" : ""}
            {g.sansAppui > 0 && `, dont ${g.sansAppui} sans appui`})
          </span>
        </h3>
        <span className="flex flex-wrap gap-1">
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => seule(cle)}>
            elle seule
          </Button>
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" onClick={() => commander({ action: g.masque ? "demasquer" : "masquer", cible: { genre: "groupe", cle } })}>
            {g.masque ? "démasquer" : "masquer"}
          </Button>
        </span>
      </div>
      <ul className="divide-y text-sm">
        {montrees.map(m => (
          <LigneDeMarque key={m.marque.cle} m={m} {...{ commander, dOuVientElle, ouvrirLEnonce, boutons }} />
        ))}
      </ul>
      {(montrees.length < g.marques.length || nextOffset !== null) && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted-foreground">
            {montrees.length} affichées sur {total}
          </span>
          <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={suite} disabled={enCours} data-suite={cle}>
            {enCours && <Loader2 className="h-3.5 w-3.5 mr-1 animate-spin" aria-hidden="true" />} Afficher la suite
          </Button>
        </div>
      )}
    </section>
  );
}

function LigneDeMarque({ m, commander, dOuVientElle, ouvrirLEnonce, boutons }: { m: MarqueLue } & Pick<ProprietesDeLaListe, "commander" | "dOuVientElle" | "ouvrirLEnonce" | "boutons">) {
  const x = m.marque;
  const sigle = m.sigle ?? x.sigle;
  const enonce = x.type === "énoncé";
  const details = x.details.map(d => `${d.libelle} : ${d.valeur}`).join(" · ");
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-1" data-marque-de-l-explorateur={x.cle}>
      <SigleProvenance provenance={sigle} />
      <button
        type="button"
        className={`text-left text-primary hover:underline ${m.appui ? "" : "line-through"}`}
        title={`${x.nom} — ${libelleDUnObjet(x.type)} — ${sigleEnToutesLettres(sigle)} — ${pluriel(m.temoins.length, "témoin")} — ${x.origine.table} ${x.origine.ligne}`}
        onClick={e => (enonce ? ouvrirLEnonce(x, e.currentTarget) : dOuVientElle(x.cle, e.currentTarget))}
      >
        <bdi dir="auto">{x.nom}</bdi>
      </button>
      <span className="text-xs text-muted-foreground min-w-0 break-words">
        {[x.type === "plante" && x.nature !== undefined && niveauDUnePlante(x.nature), x.prive && !enonce && "non public", m.temoins.length > 0 && pluriel(m.temoins.length, "témoin"), x.aussiSurLeTaxon && "aussi sur le taxon", direLaVoie(x), !m.appui && "sans appui", m.masquee && "masquée, comptée", details].filter(Boolean).join(" · ")}
      </span>
      <span className="ml-auto flex flex-wrap gap-1">
        {enonce && (
          <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`D'où vient le lien vers ${x.nom} ?`} onClick={e => dOuVientElle(x.cle, e.currentTarget)}>
            d'où vient-il ?
          </Button>
        )}
        {boutons(x)}
        <Button type="button" size="sm" variant="ghost" className="h-7 text-xs" aria-label={`${m.masquee ? "Démasquer" : "Masquer"} ${x.nom}`} onClick={() => commander({ action: m.masquee ? "demasquer" : "masquer", cible: { genre: "marque", cle: x.cle } })}>
          {m.masquee ? <Eye className="h-3.5 w-3.5" aria-hidden="true" /> : <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />}
        </Button>
      </span>
      {x.phrase && (
        <p className="basis-full text-xs text-muted-foreground break-words" data-phrase>
          {x.phrase}
        </p>
      )}
    </li>
  );
}

function SecondSaut({ spec, depliees, setDepliees, boutons, lecture }: ProprietesDeLaListe) {
  const s = spec.second!;
  const noms = useMemo(() => new Map(lecture.flatMap(g => g.marques.map(m => [m.marque.cle, m.marque.nom] as const))), [lecture]);
  const montres = s.objets.slice(0, depliees.second ?? 40);
  return (
    <section className="space-y-1.5" data-categorie="second">
      <h3 className="text-sm font-semibold">Second saut : {s.phrase}</h3>
      <p className="text-xs text-muted-foreground">
        Un compte par objet atteint, pas un lien entre eux. Les comptes sont ceux de la base : une exclusion n'y change rien.
        {s.developpees.nombre < s.developpees.total && ` « Par » nomme les ${s.developpees.nombre} marques les plus attestées, sur ${s.developpees.total}.`}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm border-collapse">
          <thead>
            <tr className="text-left text-xs text-muted-foreground border-b">
              <th className="py-1 pr-3 font-medium">Objet atteint</th>
              <th className="py-1 pr-3 font-medium">Combien</th>
              <th className="py-1 pr-3 font-medium">Par</th>
              <th className="py-1 font-medium">
                <span className="sr-only">Ouvrir, épingler</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {montres.map(o => {
              const par = o.via.map(v => noms.get(v.cle)).filter(Boolean);
              return (
                <tr key={`${o.type}:${o.id}`} className="border-b align-top" data-atteint={`${o.type}:${o.id}`}>
                  <td className="py-1 pr-3">
                    <SigleProvenance provenance={o.sigle} /> {o.nom}
                    {!estAtteintEtabli(o) && <span className="text-xs text-muted-foreground"> · non établi</span>}
                  </td>
                  <td className="py-1 pr-3 tabular-nums">{o.n}</td>
                  <td className="py-1 pr-3 text-xs text-muted-foreground" title={par.join(", ")}>
                    {par.slice(0, 3).join(", ")}
                    {o.n > Math.min(3, par.length) && "…"}
                  </td>
                  <td className="py-1 whitespace-nowrap">{boutons(o)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {montres.length < s.objets.length ? (
        <Button type="button" size="sm" variant="outline" className="h-7 text-xs" onClick={() => setDepliees(d => ({ ...d, second: Infinity }))}>
          Afficher la suite ({montres.length} sur {s.total})
        </Button>
      ) : (
        s.total > s.objets.length && <p className="text-xs text-muted-foreground">Les {s.objets.length} premiers sur {s.total}.</p>
      )}
    </section>
  );
}

function ApresRetraitEnClair({ retrait }: { retrait: ApresRetraitDesRelations }) {
  return (
    <div className="rounded-md border p-3 space-y-2 text-sm" role="status" data-apres-retrait>
      <h3 className="text-base md:text-base font-semibold">Après retrait</h3>
      <p className="text-muted-foreground">{PHRASE_DU_RETRAIT}</p>
      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
        {retrait.groupes.map(g => (
          <li key={g.cle}>
            {g.libelle} : {g.avant} → {g.apres}
          </li>
        ))}
        {!retrait.groupes.length && <li>Aucun compte de catégorie ne change.</li>}
      </ul>
      {retrait.touchees.length > 0 && (
        <ul className="space-y-1 text-xs">
          {retrait.touchees.slice(0, 40).map(t => (
            <li key={t.marque.cle}>
              <span className="font-medium">{t.marque.nom}</span> : {t.phrase}
            </li>
          ))}
          {retrait.touchees.length > 40 && <li>Et {retrait.touchees.length - 40} autres.</li>}
        </ul>
      )}
    </div>
  );
}
