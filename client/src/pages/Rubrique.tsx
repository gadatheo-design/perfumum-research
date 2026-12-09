/**
 * La page d'une rubrique : `/rubriques/<nom>` (lot E, étape 6).
 *
 * Un seul composant pour les sept rubriques. Il liste les pages que le plan du
 * site range dans la rubrique (lignes de sort « menu » et « rubrique » de
 * `docs/plan-du-site.tsv`), groupées par niveau de lecture, sous leur titre.
 *
 * Deux sources, aucune liste écrite ici :
 *   - `rubriques.json`, tiré du tableur par « pnpm rubriques » : les pages ;
 *   - `navigationConfig.ts` : la phrase d'introduction, et l'ordre des entrées du menu.
 *
 * Dans un niveau, les entrées du menu viennent d'abord, dans l'ordre du menu ;
 * les autres pages suivent, par ordre alphabétique de titre. Les comptes
 * affichés sont ceux de la liste.
 */
import { Link, useParams } from "wouter";
import { ArrowRight } from "lucide-react";
import { BlocRubriques } from "@/components/BlocRubriques";
import { NAV_GROUPS, NIVEAUX_DE_LECTURE, type NiveauDeLecture } from "@/config/navigationConfig";
import donnees from "@/config/rubriques.json";

type Page = { adresse: string; titre: string; niveau: string; sort: string };

const NIVEAUX = Object.keys(NIVEAUX_DE_LECTURE) as NiveauDeLecture[];

const pluriel = (nombre: number, mot: string) => `${nombre} ${mot}${nombre > 1 ? "s" : ""}`;

export default function Rubrique() {
  const { nom } = useParams<{ nom: string }>();
  const rubrique = donnees.rubriques.find(candidate => candidate.slug === nom);
  const groupe = NAV_GROUPS.find(candidate => candidate.trigger === rubrique?.nom);

  if (!rubrique) {
    return (
      <div className="container py-12" data-rubrique-introuvable>
        <h1 className="mt-0 mb-3 text-4xl md:text-5xl">Rubrique introuvable</h1>
        <p className="mb-8 max-w-2xl text-muted-foreground">
          Aucune rubrique ne porte ce nom. PERFUMUM en compte {donnees.rubriques.length} :
        </p>
        <BlocRubriques />
      </div>
    );
  }

  // Le rang d'une page dans le menu : les entrées du menu d'abord, dans leur ordre.
  const rangAuMenu = new Map(
    (groupe?.sections ?? []).flatMap(section => section.items ?? []).map((entree, rang) => [entree.href, rang] as const)
  );
  const ordonner = (pages: Page[]) =>
    [...pages].sort((a, b) => {
      const rangA = rangAuMenu.get(a.adresse);
      const rangB = rangAuMenu.get(b.adresse);
      if (rangA !== undefined && rangB !== undefined) return rangA - rangB;
      if (rangA !== undefined) return -1;
      if (rangB !== undefined) return 1;
      return a.titre.localeCompare(b.titre, "fr");
    });
  const niveaux = NIVEAUX.map(niveau => ({
    niveau,
    titre: NIVEAUX_DE_LECTURE[niveau].titre,
    pages: ordonner(rubrique.pages.filter(page => page.niveau === niveau)),
  })).filter(({ pages }) => pages.length > 0);

  return (
    <div className="container py-10 md:py-12" data-rubrique={rubrique.slug}>
      <div className="mb-10 max-w-3xl">
        <p className="mb-2 text-xs font-medium uppercase tracking-[0.2em] text-muted-foreground">Rubrique</p>
        <h1 className="mt-0 mb-3 text-4xl md:text-5xl">{rubrique.nom}</h1>
        {groupe && (
          <p className="text-base text-muted-foreground md:text-lg" data-introduction-de-rubrique>
            {groupe.description}
          </p>
        )}
        <p className="mt-3 text-sm text-muted-foreground">
          {pluriel(rubrique.pages.length, "page")}, dont {rangAuMenu.size} au menu.
        </p>
      </div>

      <div className="space-y-10">
        {niveaux.map(({ niveau, titre, pages }) => (
          <section key={niveau} data-niveau={niveau} aria-labelledby={`niveau-${niveau}`}>
            <div className="mb-4 flex items-baseline gap-3 border-b border-border/60 pb-2">
              <h2 id={`niveau-${niveau}`} className="m-0 text-xl md:text-xl font-bold">
                {titre}
              </h2>
              <span className="text-xs text-muted-foreground">{pluriel(pages.length, "page")}</span>
            </div>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
              {pages.map(page => {
                const auMenu = rangAuMenu.has(page.adresse);
                return (
                  <li key={page.adresse}>
                    <Link
                      href={page.adresse}
                      data-page-de-rubrique
                      className={
                        auMenu
                          ? "group flex h-full w-full items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 transition-colors hover:border-primary/50 hover:bg-primary/5"
                          : "group flex h-full w-full items-center justify-between gap-3 rounded-lg border border-border/40 px-4 py-3 transition-colors hover:border-border hover:bg-muted/50"
                      }
                    >
                      <span data-titre className={auMenu ? "text-sm font-medium text-foreground" : "text-sm text-foreground/80"}>
                        {page.titre}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  );
}
