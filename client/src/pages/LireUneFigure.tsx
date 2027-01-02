/**
 * Lot R4 : « Lire une figure » (/lire-une-figure). La grammaire des figures du site, rendue depuis
 * shared/dessin/ et shared/echelles.ts : aucun texte n'y est recopié, la page lit les mêmes
 * constantes que les figures. Le portrait d'exemple est dessiné depuis une spécification synthétique
 * embarquée (noms inventés, shared/dessin/exemple.ts).
 */
import { useEffect, useMemo, useRef, useState } from "react";
import {
  CERCLES,
  CONTOURS,
  ECHELLES,
  LES_TROIS_COMMANDES,
  LES_TROIS_MOUVEMENTS,
  LISERE,
  ORDRE_DES_TRAITS,
  PLEIN_ET_CREUX,
  REGLES_DE_LA_COROLLE,
  REGLE_DE_DISPOSITION,
  REGLE_DE_LA_COROLLE,
  REGLE_DE_LA_FRISE,
  REGLE_DE_LONGUEUR,
  REGLE_DES_NOMS,
  TRAITS,
  TRAIT_SANS_APPUI,
  VARIABLE_D_ECHELLE,
  dessinerCorolle,
  dessinerFrise,
  dessinerMarqueDeCorolle,
  dessinerMarqueSansAppui,
  dessinerPortrait,
  dessinerTeinte,
  dessinerTrait,
  dessinerTraitSansAppui,
  legendeDuTrait,
  nomDEchelle,
  sigleEnToutesLettres,
} from "@shared/dessin";
import { EXEMPLE_DE_COROLLE, EXEMPLE_DE_PORTRAIT } from "@shared/dessin/exemple";
import {
  CE_QU_UNE_MARQUE_COMPTE,
  CONVENTION,
  ECARTEES,
  HORS_CONVENTION_V1,
  LIBELLE_D_ECHELLE,
  VERSION_DE_LA_CONVENTION,
  type LigneDeConvention,
} from "@shared/echelles";

function Dessin({ svg, className }: { svg: string; className?: string }) {
  // Le SVG vient de la grammaire du site (shared/dessin/), qui échappe chaque texte.
  return <span className={className} dangerouslySetInnerHTML={{ __html: svg }} />;
}

const TITRES_DES_PARTIES: Record<string, string> = {
  témoins: "Les témoins (pas une couronne)",
  énoncés: "Les énoncés du projet, dans la couronne de leur échelle",
};

function TableDeConvention({ lignes }: { lignes: LigneDeConvention[] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm border-collapse">
        <thead>
          <tr className="text-left text-xs text-muted-foreground border-b">
            <th className="py-1.5 pr-3 font-medium">Groupe</th>
            <th className="py-1.5 pr-3 font-medium">Origine</th>
            <th className="py-1.5 pr-3 font-medium">Sigle</th>
            <th className="py-1.5 font-medium">Règle</th>
          </tr>
        </thead>
        <tbody>
          {lignes.map(l => (
            <tr key={l.cle} className="border-b align-top" data-ligne-de-convention={l.cle}>
              <td className="py-1.5 pr-3 font-medium">
                {l.libelle}
                {l.calculee && <span className="block text-xs font-normal text-muted-foreground">couche calculée, éteinte par défaut</span>}
              </td>
              <td className="py-1.5 pr-3 text-xs text-muted-foreground break-words">{l.origine}</td>
              <td className="py-1.5 pr-3 text-xs whitespace-nowrap">{l.sigle}</td>
              <td className="py-1.5 text-xs">{l.regle}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function LireUneFigure() {
  const zone = useRef<HTMLDivElement | null>(null);
  const [largeur, setLargeur] = useState(560);
  // Lot X2 : la corolle prend la largeur de la page, jusqu'à 820 px : ses noms sont en marge à partir de 600 px.
  const zoneDeLaCorolle = useRef<HTMLDivElement | null>(null);
  const [largeurDeLaCorolle, setLargeurDeLaCorolle] = useState(820);
  useEffect(() => {
    const el = zoneDeLaCorolle.current;
    if (!el) return;
    const mesurer = () => setLargeurDeLaCorolle(Math.min(820, Math.round(el.clientWidth) || 820));
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const corolle = useMemo(() => dessinerCorolle(EXEMPLE_DE_COROLLE, { nom: "figure", largeur: largeurDeLaCorolle }), [largeurDeLaCorolle]);
  const vignetteDeLaCorolle = useMemo(() => dessinerCorolle(EXEMPLE_DE_COROLLE, "vignette"), []);
  useEffect(() => {
    const el = zone.current;
    if (!el) return;
    const mesurer = () => setLargeur(Math.min(560, Math.round(el.clientWidth) || 560));
    mesurer();
    const obs = new ResizeObserver(mesurer);
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  const exemple = useMemo(() => dessinerPortrait(EXEMPLE_DE_PORTRAIT, { nom: "figure", largeur }), [largeur]);
  const frise = useMemo(() => dessinerFrise(EXEMPLE_DE_PORTRAIT, largeur), [largeur]);
  const vignette = useMemo(() => dessinerPortrait(EXEMPLE_DE_PORTRAIT, "vignette"), []);
  const parties = [...ECHELLES, "témoins", "énoncés"] as const;

  return (
    <div className="container max-w-4xl py-8 space-y-10" data-page="lire-une-figure">
      <header className="space-y-2">
        <h1 className="text-3xl font-bold">Lire une figure</h1>
        <p className="text-muted-foreground">
          Les figures du site suivent une seule grammaire : la provenance d'un lien est dans son trait, l'échelle dans sa teinte et dans sa place, et une absence a toujours une forme. Cette page la
          donne en entier ; elle est rendue depuis les mêmes règles que les figures.
        </p>
      </header>

      <section className="space-y-3" aria-labelledby="traits">
        <h2 id="traits" className="text-xl font-semibold">
          Sept traits : d'où vient un lien
        </h2>
        <p className="text-sm text-muted-foreground">Le trait dit la provenance, et rien d'autre ; un même jeu vaut pour tout le site. Un lien proposé ou calculé n'est jamais tracé comme un lien établi.</p>
        <ul className="space-y-2">
          {ORDRE_DES_TRAITS.map(s => (
            <li key={s} className="flex flex-wrap items-center gap-3 text-sm" data-trait={s}>
              <Dessin svg={dessinerTrait(s, "moléculaire")} className="shrink-0" />
              <span className="font-medium">{sigleEnToutesLettres(s)}</span>
              <span className="text-muted-foreground">
                {TRAITS[s].dessin} — {legendeDuTrait(s)}
              </span>
            </li>
          ))}
          <li className="flex flex-wrap items-center gap-3 text-sm" data-trait="sans-appui">
            <Dessin svg={dessinerTraitSansAppui()} className="shrink-0" />
            <span className="text-muted-foreground">{TRAIT_SANS_APPUI.dessin}</span>
          </li>
        </ul>
      </section>

      <section className="space-y-3" aria-labelledby="echelles">
        <h2 id="echelles" className="text-xl font-semibold">
          Cinq échelles : où se range un lien
        </h2>
        <p className="text-sm text-muted-foreground">La teinte dit l'échelle, jamais la certitude. Les teintes sont celles du thème du site, justes en thème clair comme en thème sombre.</p>
        <ul className="grid gap-2 sm:grid-cols-2">
          {ECHELLES.map(e => (
            <li key={e} className="flex items-center gap-3 text-sm" data-echelle={e}>
              <Dessin svg={dessinerTeinte(e)} className="shrink-0" />
              <span>
                <span className="font-medium">{nomDEchelle(e)}</span> <span className="text-muted-foreground">— {LIBELLE_D_ECHELLE[e]}</span>
                <span className="block text-xs text-muted-foreground">{VARIABLE_D_ECHELLE[e]}</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3" aria-labelledby="exemple">
        <h2 id="exemple" className="text-xl font-semibold">
          Un portrait d'exemple
        </h2>
        <p className="text-sm text-muted-foreground">Une plante inventée, avec des articles inventés : rien de cette figure ne vient de la base.</p>
        <div ref={zone} className="w-full max-w-[560px] space-y-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Dessin svg={vignette} /> la vignette, pour les listes : une couronne pleine a au moins une marque, une couronne hachurée n'en a aucune.
          </div>
          <Dessin svg={exemple} className="block" />
          <Dessin svg={frise} className="block" />
        </div>
      </section>

      <section className="space-y-3" aria-labelledby="corolle" data-section="corolle">
        <h2 id="corolle" className="text-xl font-semibold">
          La corolle : le graphe d'une plante ou d'une molécule
        </h2>
        <p className="text-sm">{REGLE_DE_LA_COROLLE}</p>
        {/* Lot X2d : où trouver ce dessin. */}
        <p className="text-sm text-muted-foreground" data-ou-trouver-la-corolle>
          Sur la fiche d'une plante ou d'une molécule, « Explorer les relations » s'ouvre sur ce dessin ; le lien « Voir ses relations », en haut de la fiche, y mène. La liste, la frise et les autres formes restent à un clic, et l'adresse de la page garde celle que vous choisissez.
        </p>
        <div ref={zoneDeLaCorolle} className="w-full max-w-[820px] space-y-3">
          <div className="flex items-center gap-2 text-xs text-muted-foreground">
            <Dessin svg={vignetteDeLaCorolle} /> la vignette : une part teintée par catégorie, sans marque.
          </div>
          <Dessin svg={corolle} className="block [&_svg]:h-auto [&_svg]:max-w-full" />
        </div>
        <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground" data-regles-de-la-corolle>
          {REGLES_DE_LA_COROLLE.map(r => (
            <li key={r}>{r}</li>
          ))}
        </ul>
        <p className="text-sm text-muted-foreground">Les cercles, du bord vers le centre : {CERCLES.map(c => c.nom).join(", ")}.</p>
        <h3 className="text-base font-semibold pt-2">Le plein et le creux</h3>
        <p className="text-sm text-muted-foreground">{PLEIN_ET_CREUX} Le portrait et les anneaux gardent leur règle : plein veut dire établi.</p>
        <p className="text-sm text-muted-foreground" data-lisere>
          {LISERE}
        </p>
        <ul className="space-y-2" data-plein-et-creux>
          {ORDRE_DES_TRAITS.map(s => (
            <li key={s} className="flex flex-wrap items-center gap-3 text-sm" data-contour={s}>
              <Dessin svg={dessinerMarqueDeCorolle(s, "moléculaire")} className="shrink-0" />
              <span className="font-medium">{sigleEnToutesLettres(s)}</span>
              <span className="text-muted-foreground">{CONTOURS[s].dessin}</span>
            </li>
          ))}
          <li className="flex flex-wrap items-center gap-3 text-sm" data-contour="sans-appui">
            <Dessin svg={dessinerMarqueSansAppui()} className="shrink-0" />
            <span className="text-muted-foreground">sans appui dans la lecture : au bord, plus petite, {TRAIT_SANS_APPUI.dessin}</span>
          </li>
        </ul>
        <p className="text-sm text-muted-foreground">
          Les anneaux restent le dessin du graphe d'un article, d'un énoncé ou d'un lieu-période, et dès qu'un second saut est dessiné : la corolle n'a pas encore de place pour lui, et un article n'a pas d'articles.
        </p>
      </section>

      <section className="space-y-3" aria-labelledby="mouvement" data-section="mouvement">
        <h2 id="mouvement" className="text-xl font-semibold">
          Trois mouvements, trois règles
        </h2>
        <dl className="space-y-2 text-sm">
          {LES_TROIS_MOUVEMENTS.map(m => (
            <div key={m.nom}>
              <dt className="font-medium italic">{m.nom}</dt>
              <dd className="text-muted-foreground">{m.regle}</dd>
            </div>
          ))}
        </dl>
        <p className="text-sm text-muted-foreground">Le mouvement s'éteint : par le réglage du système qui demande de réduire les animations, ou par le bouton « Mouvement » près du dessin. Éteint, tout change d'un coup, et rien de ce qui se lit ne manque.</p>
      </section>

      <section className="space-y-3" aria-labelledby="compte">
        <h2 id="compte" className="text-xl font-semibold">
          Ce qu'une marque compte
        </h2>
        <p className="text-sm">{CE_QU_UNE_MARQUE_COMPTE}</p>
        <ul className="list-disc pl-5 space-y-1 text-sm text-muted-foreground">
          <li>{REGLE_DE_DISPOSITION}</li>
          <li>{REGLE_DE_LONGUEUR}</li>
          <li>{REGLE_DES_NOMS}</li>
          <li>{REGLE_DE_LA_FRISE}</li>
        </ul>
      </section>

      <section className="space-y-3" aria-labelledby="commandes">
        <h2 id="commandes" className="text-xl font-semibold">
          Trois commandes
        </h2>
        <p className="text-sm text-muted-foreground">Elles ne changent que la page : rien n'est écrit dans la base. L'état de lecture part avec l'export JSON.</p>
        <dl className="space-y-2 text-sm">
          {LES_TROIS_COMMANDES.map(c => (
            <div key={c.nom}>
              <dt className="font-medium">
                {c.nom} <span className="font-normal text-muted-foreground">— {c.cible}</span>
              </dt>
              <dd className="text-muted-foreground">{c.effet}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-4" aria-labelledby="convention">
        <h2 id="convention" className="text-xl font-semibold">
          La convention : relation → échelle
        </h2>
        <p className="text-sm text-muted-foreground">
          Pour une fiche plante : chaque groupe d'objets reliés, son origine dans la base, sa provenance quand la table ne la porte pas, et sa règle. {VERSION_DE_LA_CONVENTION}.
        </p>
        {parties.map(p => {
          const lignes = CONVENTION.filter(l => l.echelle === p);
          if (!lignes.length) return null;
          return (
            <div key={p} className="space-y-1">
              <h3 className="text-base font-semibold">{TITRES_DES_PARTIES[p] ?? nomDEchelle(p as (typeof ECHELLES)[number])}</h3>
              <TableDeConvention lignes={lignes} />
            </div>
          );
        })}
        <details className="text-sm">
          <summary className="cursor-pointer font-medium">Ce qui n'est pas dessiné, et pourquoi</summary>
          <dl className="mt-2 space-y-1">
            {Object.entries({ ...ECARTEES, ...HORS_CONVENTION_V1 }).map(([table, raison]) => (
              <div key={table} className="grid grid-cols-1 sm:grid-cols-[14rem_1fr] gap-x-3">
                <dt className="font-mono text-xs">{table}</dt>
                <dd className="text-xs text-muted-foreground">{raison}</dd>
              </div>
            ))}
          </dl>
        </details>
      </section>
    </div>
  );
}
