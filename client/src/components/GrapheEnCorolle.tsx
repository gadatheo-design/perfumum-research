/**
 * Lot X2 : le rendu « Graphe » d'une fiche plante ou molécule, en corolle. Tout ce qui est ici est un
 * état de la vue, hors de l'adresse et hors de l'export : la marque visée ou gardée, l'article visé
 * ou gardé, le secteur ouvert, la recherche dans la figure, l'année du curseur, le mouvement.
 *
 * Le dessin vient de shared/dessin/ (corolle, frise, visée) ; cette page ne demande rien au serveur.
 */
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Pause, Play } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CorolleAnimee, classer, type PoigneeDeLaCorolle } from "@/components/CorolleAnimee";
import { DessinSvg, pluriel } from "@/components/DessinSvg";
import { SigleProvenance } from "@/components/SigleProvenance";
import { retenirLArrivee, retenirLePassage } from "@/lib/passage";
import {
  AGE_MAX_D_UN_PASSAGE,
  DUREES,
  REJOUER,
  anneesDuCurseur,
  chercherDansLaCorolle,
  dessinerFrise,
  dessinerLAttente,
  dessinerLaVisee,
  figureDeLaCorolle,
  imageDeDepart,
  marqueDeLAncienCentre,
  marqueLaPlusProche,
  marqueVoisine,
  marquesDUnArticle,
  marquesDesMemesArticles,
  nomDeLaMarque,
  pasDeRejeu,
  passageDepuis,
  phraseDesAnnees,
  phraseDesArticles,
  phraseDesMemesArticles,
  pointDuPassage,
  type EtatDeLecture,
  type Marque,
  type Passage,
  type SpecRelations,
} from "@shared/dessin";
import { PHRASE_DES_CATEGORIES_VIDES } from "@shared/phrases";

/** La plus grande largeur que la page donne à la corolle. */
export const LARGEUR_DE_LA_COROLLE_DANS_LA_PAGE = 960;

export interface ActionsDeLaCorolle {
  dOuVientElle(cle: string, retour: HTMLElement | null): void;
  lireLEnonce(m: Marque, retour: HTMLElement | null): void;
  /** De quoi mettre cet objet au centre ; null s'il ne peut pas l'être. */
  mettreAuCentre(m: Marque): (() => void) | null;
  /** De quoi ouvrir sa fiche ; null s'il n'en a pas. */
  ouvrirLaFiche(m: Marque): (() => void) | null;
  estEpingle(m: Marque): boolean;
  epingler(m: Marque): void;
  ouvrirLArticle(adresse: string): void;
  montrerLaListe(cle: string): void;
}

interface Proprietes {
  spec: SpecRelations;
  etat: EtatDeLecture;
  largeur: number;
  /** La figure en mots : l'étiquette du dessin, pour qui ne le voit pas. */
  description: string;
  /** Le passage qui a mené ici, s'il y en a un. */
  passage: Passage | null;
  /** Lot X2c : appelé chaque fois que le dessin est monté, avant que son arrivée ne se décide. */
  auMontage?: () => void;
  actions: ActionsDeLaCorolle;
}

const CLE_DU_MOUVEMENT = "perfumum.corolle.mouvement";

/** Le mouvement : voulu (bouton, retenu dans le navigateur) et permis (le système ne demande pas de le réduire). */
function useMouvement() {
  const [voulu, setVoulu] = useState(() => {
    try {
      return window.localStorage.getItem(CLE_DU_MOUVEMENT) !== "0";
    } catch {
      return true;
    }
  });
  const [reduit, setReduit] = useState(() => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!m) return;
    const suivre = () => setReduit(m.matches);
    m.addEventListener("change", suivre);
    return () => m.removeEventListener("change", suivre);
  }, []);
  const basculer = () =>
    setVoulu(v => {
      try {
        window.localStorage.setItem(CLE_DU_MOUVEMENT, v ? "0" : "1");
      } catch {
        // Sans stockage, le choix vaut pour cette page.
      }
      return !v;
    });
  return { voulu, reduit, mouvement: voulu && !reduit, basculer };
}

const cleDe = (e: EventTarget | null, attribut: string): string | null => (e instanceof Element ? (e.closest(`[${attribut}]`)?.getAttribute(attribut) ?? null) : null);

export function GrapheEnCorolle({ spec, etat, largeur, description, passage, actions, auMontage }: Proprietes) {
  const poignee = useRef<PoigneeDeLaCorolle | null>(null);
  const cadre = useRef<HTMLDivElement | null>(null);
  const frise = useRef<HTMLDivElement | null>(null);
  const pointeur = useRef("mouse");
  const { voulu, reduit, mouvement, basculer } = useMouvement();

  const [ouvert, setOuvert] = useState<string | null>(null);
  const [jusque, setJusque] = useState<number | null>(null);
  const [visee, setVisee] = useState<string | null>(null);
  const [gardee, setGardee] = useState<string | null>(null);
  const [articleVise, setArticleVise] = useState<number | null>(null);
  const [articleGarde, setArticleGarde] = useState<number | null>(null);
  const [cherche, setCherche] = useState("");
  const [loges, setLoges] = useState(false);
  const [rejoue, setRejoue] = useState(false);
  // L'arrivée d'un changement de centre : le temps du voyage, puis plus rien.
  const [arrivee, setArrivee] = useState<Passage | null>(() => (passage && Date.now() - passage.heure < AGE_MAX_D_UN_PASSAGE ? passage : null));
  useEffect(() => {
    if (!arrivee) return;
    const id = window.setTimeout(() => setArrivee(null), DUREES.centre + 80);
    return () => window.clearTimeout(id);
  }, [arrivee]);

  const { svg, scene, lecture } = useMemo(() => figureDeLaCorolle(spec, largeur, etat, { ouvert, jusque }), [spec, largeur, etat, ouvert, jusque]);
  const laFrise = useMemo(() => (spec.temoins.length ? dessinerFrise(spec, scene.geometrie.largeur, etat, { jusque }) : null), [spec, scene.geometrie.largeur, etat, jusque]);
  const annees = useMemo(() => anneesDuCurseur(spec), [spec]);
  const places = useMemo(() => new Map(scene.marques.map(p => [p.cle, p])), [scene]);
  const marques = useMemo(() => new Map(lecture.groupes.flatMap(g => g.marques.map(m => [m.marque.cle, { m, g }] as const))), [lecture]);
  const temoins = useMemo(() => new Map(spec.temoins.map(t => [t.id, t])), [spec]);

  // La durée du mouvement dit ce qui a changé : l'année, un secteur ou une page, ou la lecture.
  const chargees = spec.groupes.reduce((t, g) => t + g.marques.length, 0);
  const avant = useRef({ jusque, ouvert, chargees });
  const duree = avant.current.jusque !== jusque ? DUREES.annee : avant.current.ouvert !== ouvert || avant.current.chargees !== chargees ? DUREES.secteur : DUREES.lecture;
  useEffect(() => {
    avant.current = { jusque, ouvert, chargees };
  });

  // ——— Ce qui est visé, gardé, cherché ———

  const viseeIci = visee !== null && places.has(visee) ? visee : null;
  const gardeeIci = gardee !== null && places.has(gardee) ? gardee : null;
  const marqueCible = viseeIci ?? (articleVise === null ? gardeeIci : null);
  const articleCible = viseeIci !== null ? null : (articleVise ?? (gardeeIci === null ? articleGarde : null));
  const trouvees = useMemo(() => chercherDansLaCorolle(scene, cherche), [scene, cherche]);
  const enRecherche = cherche.trim() !== "";
  const memes = useMemo(() => (marqueCible ? marquesDesMemesArticles(lecture, marqueCible) : []), [lecture, marqueCible]);
  const reliees = useMemo(() => (articleCible !== null ? marquesDUnArticle(lecture, articleCible) : []), [lecture, articleCible]);
  const clairs = useMemo<ReadonlySet<string> | null>(() => {
    if (marqueCible) return new Set([marqueCible, ...memes, ...(gardeeIci ? [gardeeIci] : [])]);
    if (articleCible !== null) return new Set(reliees);
    return enRecherche ? new Set(trouvees) : null;
  }, [marqueCible, memes, gardeeIci, articleCible, reliees, enRecherche, trouvees]);
  const laVisee = useMemo(() => dessinerLaVisee(scene, { visee: viseeIci, gardee: gardeeIci, reliees, cerclees: enRecherche ? trouvees : [] }), [scene, viseeIci, gardeeIci, reliees, enRecherche, trouvees]);

  // Les articles de la marque visée, ou l'article visé, s'allument sur la ligne des années.
  const allumes = useMemo<ReadonlySet<number> | null>(() => {
    if (marqueCible) return new Set(marques.get(marqueCible)?.m.temoins ?? []);
    return articleCible !== null ? new Set([articleCible]) : null;
  }, [marqueCible, articleCible, marques]);
  useLayoutEffect(() => {
    for (const e of Array.from(frise.current?.querySelectorAll("[data-temoin]") ?? [])) {
      const id = Number(e.getAttribute("data-temoin"));
      classer(e, "allume", allumes !== null && allumes.has(id));
      classer(e, "pale", allumes !== null && !allumes.has(id));
    }
  }, [laFrise, allumes]);

  const garder = (cle: string, basculerLaGarde = true) => {
    setGardee(g => (basculerLaGarde && g === cle ? null : cle));
    setArticleGarde(null);
  };
  function auCentre(cle: string) {
    const m = marques.get(cle)?.m.marque;
    const aller = m ? actions.mettreAuCentre(m) : null;
    if (!aller) return;
    // Mouvement éteint : la page navigue tout de suite. Elle ne retient que le centre visé (lot X2b), pour
    // arriver au même endroit de la fiche suivante : ni attente dessinée, ni voyage.
    const depart = mouvement && poignee.current && places.has(cle) ? passageDepuis(scene, cle, Date.now()) : null;
    if (!depart || !poignee.current) {
      retenirLArrivee({ type: m!.type, id: m!.id });
      return aller();
    }
    retenirLePassage(depart);
    setVisee(null);
    poignee.current.partir(cle, DUREES.centre, aller);
  }

  // ——— Le pointeur, le toucher, le clavier ———

  function surLeDessin(e: React.MouseEvent<HTMLDivElement>) {
    let marque = cleDe(e.target, "data-marque");
    const svgMonte = poignee.current?.element()?.querySelector("svg");
    if (!marque && pointeur.current === "touch" && svgMonte) {
      // Pas de survol au doigt : un toucher garde la marque la plus proche, à 24 px près.
      const r = svgMonte.getBoundingClientRect();
      const echelle = r.width ? scene.geometrie.largeur / r.width : 1;
      marque = marqueLaPlusProche(scene, (e.clientX - r.left) * echelle, (e.clientY - r.top) * echelle, 24)?.cle ?? null;
    }
    if (marque) return garder(marque);
    const autres = cleDe(e.target, "data-autres");
    if (autres) return actions.montrerLaListe(autres);
    if (cleDe(e.target, "data-loges-vides") !== null) return setLoges(x => !x);
    const secteur = cleDe(e.target, "data-secteur");
    if (secteur) setOuvert(o => (o === secteur ? null : secteur));
  }
  function auClavier(e: React.KeyboardEvent<HTMLDivElement>) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const depuis = viseeIci ?? gardeeIci;
    switch (e.key) {
      case "ArrowRight":
      case "ArrowLeft":
        setVisee(marqueVoisine(scene, depuis, { pas: e.key === "ArrowRight" ? 1 : -1 }));
        break;
      case "ArrowDown":
      case "ArrowUp":
        setVisee(marqueVoisine(scene, depuis, { secteur: e.key === "ArrowDown" ? 1 : -1 }));
        break;
      case "Enter":
      case " ":
        if (!depuis) return;
        garder(depuis);
        break;
      case "c":
      case "C":
        if (!depuis) return;
        auCentre(depuis);
        break;
      case "Escape":
        // Relâcher, puis refermer.
        if (gardeeIci) setGardee(null);
        else if (articleGarde !== null) setArticleGarde(null);
        else if (ouvert) setOuvert(null);
        else if (loges) setLoges(false);
        else if (viseeIci) setVisee(null);
        else return;
        break;
      default:
        return;
    }
    e.preventDefault();
  }
  function surLaFrise(e: React.MouseEvent<HTMLDivElement>) {
    const t = cleDe(e.target, "data-temoin");
    if (t === null) return;
    // Sur cette frise-là, un clic garde l'article au lieu d'ouvrir sa page.
    const id = Number(t);
    setArticleGarde(a => (a === id ? null : id));
    setGardee(null);
  }

  // ——— La ligne des années ———

  useEffect(() => {
    if (!rejoue || !annees) return;
    const pas = pasDeRejeu(annees.debut, annees.fin, mouvement);
    const id = window.setInterval(() => setJusque(j => (j === null || j >= annees.fin ? null : Math.min(annees.fin, j + pas))), mouvement ? REJOUER.pas : REJOUER.pasSansMouvement);
    // Il s'arrête quand l'onglet est caché.
    const cache = () => document.hidden && setRejoue(false);
    document.addEventListener("visibilitychange", cache);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", cache);
    };
  }, [rejoue, annees, mouvement]);
  // À la fin, la lecture entière.
  useEffect(() => {
    if (rejoue && jusque === null) setRejoue(false);
  }, [rejoue, jusque]);
  // Après un rejeu, la phrase du moment s'annonce une fois : son texte est reposé quand la région est de nouveau vivante.
  const [annonceDesAnnees, setAnnonceDesAnnees] = useState(0);
  const rejouait = useRef(false);
  useEffect(() => {
    const avant = rejouait.current;
    rejouait.current = rejoue;
    if (rejoue || !avant) return;
    const id = window.setTimeout(() => setAnnonceDesAnnees(k => k + 1), 60);
    return () => window.clearTimeout(id);
  }, [rejoue]);
  function rejouer() {
    if (!annees) return;
    if (rejoue) return setRejoue(false);
    if (jusque === null || jusque >= annees.fin) setJusque(annees.debut);
    setRejoue(true);
  }

  // ——— Le bandeau ———

  const cible = marqueCible ? marques.get(marqueCible) : undefined;
  const article = articleCible !== null ? temoins.get(articleCible) : undefined;
  const anneesDeLaCible = cible ? cible.m.temoins.map(t => temoins.get(t)?.annee ?? null) : [];
  const annonce = cible
    ? `${nomDeLaMarque(cible.m.marque)}, ${cible.g.groupe.libelle}. ${cible.m.marque.phrase ?? ""} ${phraseDesArticles(anneesDeLaCible)}.`
    : article
      ? `${article.titre}${article.annee ? `, ${article.annee}` : ""} : ${pluriel(reliees.length, "objet rapporté", "objets rapportés")}.`
      : "";
  const retour = () => cadre.current;
  const etroit = scene.geometrie.etroit;
  const auCentreDeLaCible = cible && marqueCible === gardeeIci ? actions.mettreAuCentre(cible.m.marque) : null;
  const ficheDeLaCible = cible && marqueCible === gardeeIci ? actions.ouvrirLaFiche(cible.m.marque) : null;

  return (
    <div className="mx-auto w-full space-y-3" data-graphe-en-corolle data-mouvement={mouvement ? "1" : "0"} data-rejoue={rejoue ? "1" : "0"}>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          type="search"
          value={cherche}
          onChange={e => setCherche(e.target.value)}
          onKeyDown={e => {
            if (e.key === "Enter" && trouvees.length) garder(trouvees[0], false);
            if (e.key === "Escape") setCherche("");
          }}
          placeholder="Chercher dans la figure"
          aria-label="Chercher dans la figure"
          className="h-8 w-56 max-w-full text-sm"
          data-chercher-dans-la-figure
        />
        <span className="text-xs text-muted-foreground" role="status" data-marques-trouvees={enRecherche ? trouvees.length : undefined}>
          {enRecherche && (trouvees.length ? `${pluriel(trouvees.length, "marque cerclée", "marques cerclées")} ; Entrée garde la plus attestée.` : "Aucune marque ne porte ce texte dans cette figure.")}
        </span>
        <span className="flex-1" />
        <Button type="button" size="sm" variant={voulu && !reduit ? "default" : "outline"} className="h-8" aria-pressed={mouvement} disabled={reduit} onClick={basculer} title={reduit ? "Votre système demande de réduire les animations." : undefined} data-mouvement-bouton>
          Mouvement
        </Button>
      </div>

      {etroit && (scene.secteurs.length > 0 || scene.vides) && (
        <div className="flex flex-wrap gap-1.5" data-boutons-de-categorie>
          {scene.secteurs.map(s => (
            <Button key={s.cle} type="button" size="sm" variant={ouvert === s.cle ? "default" : "outline"} className="h-8 text-xs" aria-pressed={ouvert === s.cle} onClick={() => setOuvert(o => (o === s.cle ? null : s.cle))} data-ouvrir-le-secteur={s.cle}>
              {s.numero} · {s.court} · {s.total.toLocaleString("fr-FR")}
            </Button>
          ))}
          {scene.vides && (
            <Button type="button" size="sm" variant={loges ? "default" : "outline"} className="h-8 text-xs" aria-pressed={loges} onClick={() => setLoges(x => !x)}>
              Vides · {scene.vides.loges.length}
            </Button>
          )}
        </div>
      )}

      <div
        ref={cadre}
        tabIndex={0}
        role="group"
        aria-label={`${description}. Flèches gauche et droite : une marque après l'autre ; haut et bas : une catégorie ; Entrée : garder ; C : mettre au centre ; Échap : relâcher.`}
        className="scroll-mt-32 rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring [&_svg]:mx-auto [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-full"
        onPointerDown={e => {
          pointeur.current = e.pointerType;
        }}
        onPointerMove={e => {
          if (e.pointerType === "touch") return;
          const cle = cleDe(e.target, "data-marque");
          if (cle !== visee) setVisee(cle);
        }}
        onPointerLeave={() => setVisee(null)}
        onClick={surLeDessin}
        onKeyDown={auClavier}
        data-cadre-de-la-corolle
      >
        <CorolleAnimee
          ref={poignee}
          svg={svg}
          scene={scene}
          mouvement={mouvement}
          duree={duree}
          depart={arrivee && mouvement ? imageDeDepart(scene, arrivee) : null}
          fantome={arrivee && mouvement && !marqueDeLAncienCentre(scene, arrivee) ? pointDuPassage(scene.geometrie, arrivee) : null}
          auMontage={auMontage}
          visee={laVisee}
          clairs={clairs}
          etiquette="explorateur-graphe"
        />
      </div>
      <p className="sr-only" aria-live="polite" data-annonce-de-la-corolle>
        {annonce}
      </p>

      {loges && scene.vides && (
        <div className="rounded-md border border-dashed p-3 text-sm" data-loges-vides-ouvertes>
          <p className="font-medium">{pluriel(scene.vides.loges.length, "catégorie vide", "catégories vides")}</p>
          <ul className="mt-1 list-disc pl-5 text-xs text-muted-foreground">
            {scene.vides.loges.map(l => (
              <li key={l.cle}>
                {l.libelle}
                {l.absence ? ` : ${l.absence}` : ""}
              </li>
            ))}
          </ul>
          <p className="mt-2 text-xs text-muted-foreground">{PHRASE_DES_CATEGORIES_VIDES}</p>
        </div>
      )}

      <div className="min-h-[4.25rem] rounded-md border p-2 text-sm" {...(cible ? { "data-marque-touchee": cible.m.marque.cle } : article ? { "data-article-touche": article.id } : {})} data-gardee={cible && marqueCible === gardeeIci ? "1" : undefined}>
        {cible ? (
          <div className="flex flex-wrap items-center gap-2">
            <SigleProvenance provenance={cible.m.sigle ?? cible.m.marque.sigle} />
            <span className="font-medium" data-nom-de-la-marque>{nomDeLaMarque(cible.m.marque)}</span>
            <span className="text-xs text-muted-foreground">{cible.g.groupe.libelle}</span>
            {marqueCible === gardeeIci && (
              <span className="ml-auto flex flex-wrap gap-1">
                {cible.m.marque.type === "énoncé" ? (
                  <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => actions.lireLEnonce(cible.m.marque, retour())} data-lire-l-enonce>
                    Lire l'énoncé
                  </Button>
                ) : (
                  <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => actions.dOuVientElle(cible.m.marque.cle, retour())} data-d-ou-vient-ce-lien>
                    D'où vient ce lien ?
                  </Button>
                )}
                {auCentreDeLaCible && (
                  <Button type="button" size="sm" variant="outline" className="h-8 text-xs" onClick={() => auCentre(cible.m.marque.cle)} data-mettre-au-centre={`${cible.m.marque.type}:${cible.m.marque.id}`}>
                    Mettre au centre
                  </Button>
                )}
                {ficheDeLaCible && (
                  <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={ficheDeLaCible} data-ouvrir-la-fiche={`${cible.m.marque.type}:${cible.m.marque.id}`}>
                    Ouvrir la fiche
                  </Button>
                )}
                {(auCentreDeLaCible || ficheDeLaCible) && (
                  <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" aria-pressed={actions.estEpingle(cible.m.marque)} onClick={() => actions.epingler(cible.m.marque)} data-epingler-la-marque>
                    {actions.estEpingle(cible.m.marque) ? "Retirer l'épingle" : "Épingler"}
                  </Button>
                )}
                <Button type="button" size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setGardee(null)} data-relacher>
                  Relâcher
                </Button>
              </span>
            )}
            {cible.m.marque.phrase && <span className="basis-full text-xs text-muted-foreground">{cible.m.marque.phrase}</span>}
            <span className="basis-full text-xs text-muted-foreground" data-articles-de-la-marque>
              {cible.m.appui ? phraseDesArticles(anneesDeLaCible) : "sans appui dans cette lecture : au bord"}
              {cible.m.temoins.length > 0 && ` · ${phraseDesMemesArticles(memes.length)}`}
            </span>
          </div>
        ) : article ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-medium">{article.titre}</span>
            <span className="text-xs text-muted-foreground">
              {[article.revue, article.annee ?? "sans date"].filter(Boolean).join(", ")}
            </span>
            <Button type="button" size="sm" variant="outline" className="ml-auto h-8 text-xs" onClick={() => actions.ouvrirLArticle(article.adresse)} data-ouvrir-l-article={article.id}>
              Ouvrir l'article
            </Button>
            <span className="basis-full text-xs text-muted-foreground">
              Restés clairs : {pluriel(reliees.length, "objet que cet article rapporte", "objets que cet article rapporte")}, reliés au cœur par un trait.
            </span>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">Visez une marque pour lire son lien ; un clic, un toucher ou Entrée la garde. Un clic sur le fond d'une catégorie l'ouvre.</p>
        )}
      </div>

      {laFrise && (
        <div className="space-y-2" data-ligne-des-annees={jusque ?? "toutes"}>
          <div ref={frise} className="[&_[data-temoin]]:cursor-pointer [&_svg]:mx-auto [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-full" onClick={surLaFrise} onPointerMove={e => e.pointerType !== "touch" && setArticleVise(a => { const t = cleDe(e.target, "data-temoin"); const id = t === null ? null : Number(t); return a === id ? a : id; })} onPointerLeave={() => setArticleVise(null)}>
            <DessinSvg svg={laFrise} etiquette="corolle-frise" />
          </div>
          {annees && (
            <div className="flex flex-wrap items-center gap-2">
              <Button type="button" size="sm" variant="outline" className="h-8" onClick={rejouer} data-rejouer-les-annees>
                {rejoue ? <Pause className="h-3.5 w-3.5 mr-1" aria-hidden="true" /> : <Play className="h-3.5 w-3.5 mr-1" aria-hidden="true" />}
                {rejoue ? "Pause" : "Rejouer les années"}
              </Button>
              <input
                type="range"
                min={annees.debut}
                max={annees.fin + 1}
                step={1}
                value={jusque ?? annees.fin + 1}
                onChange={e => {
                  const v = Number(e.target.value);
                  setRejoue(false);
                  setJusque(v > annees.fin ? null : v);
                }}
                aria-label="Les années"
                aria-valuetext={jusque === null ? "toutes les années" : `jusqu'en ${jusque}`}
                className="h-8 min-w-40 flex-1 accent-primary"
                data-curseur-des-annees
              />
              <span className="w-28 text-right text-xs tabular-nums text-muted-foreground">{jusque === null ? "toutes les années" : `jusqu'en ${jusque}`}</span>
            </div>
          )}
          {/* Tant que le rejeu tourne, la phrase n'est pas une région vivante : un lecteur d'écran en recevrait une
              à chaque pas. À « Pause » ou à la fin, elle le redevient, puis son texte est reposé : il s'annonce une fois. */}
          <p className="text-xs text-muted-foreground" {...(rejoue ? { "aria-live": "off" as const } : { role: "status" })} data-phrase-des-annees>
            <span key={annonceDesAnnees}>{phraseDesAnnees(spec, etat, jusque)}</span>
          </p>
        </div>
      )}
    </div>
  );
}

/** En attendant la lecture d'un centre où l'on arrive : le cœur, et le point d'où l'on vient. */
export function AttenteDeLaCorolle({ passage, largeur }: { passage: Passage; largeur: number }) {
  return (
    <div className="mx-auto w-full scroll-mt-32 [&_svg]:mx-auto [&_svg]:block [&_svg]:h-auto [&_svg]:max-w-full" data-attente-de-la-corolle>
      <DessinSvg svg={dessinerLAttente(Math.min(largeur, LARGEUR_DE_LA_COROLLE_DANS_LA_PAGE), passage)} etiquette="corolle-attente" />
    </div>
  );
}
