/**
 * Les sept rubriques du site, en sept liens (lot E, étape 6).
 *
 * Affiché sur l'accueil et sur la page d'une rubrique inconnue. Les rubriques,
 * leur phrase et leur adresse viennent du menu (`navigationConfig.ts`), lui-même
 * tenu en accord avec `docs/plan-du-site.tsv` : rien n'est écrit ici.
 */
import { Link } from "wouter";
import {
  Archive, ArrowRight, Atom, BarChart3, Compass, Database, FlaskConical, Info, Leaf,
} from "lucide-react";
import { NAV_GROUPS } from "@/config/navigationConfig";

const ICONES: Record<string, React.ComponentType<{ className?: string }>> = {
  Archive, Atom, BarChart3, Compass, FlaskConical, Info, Leaf,
};

export function BlocRubriques() {
  return (
    <nav aria-label="Les sept rubriques" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {NAV_GROUPS.map(groupe => {
        const Icone = ICONES[groupe.icon] ?? Database;
        return (
          <Link
            key={groupe.href}
            href={groupe.href}
            // mobile-touch.css rend tout lien « inline-flex » : la largeur se dit.
            className="group flex h-full w-full flex-col items-stretch! rounded-xl border border-border/60 bg-card p-4 transition-colors hover:border-primary/50 hover:bg-primary/5"
          >
            <span className="flex items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground transition-colors group-hover:bg-primary/10 group-hover:text-primary">
                <Icone className="h-4 w-4" />
              </span>
              <span data-titre className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors">
                {groupe.trigger}
              </span>
              <ArrowRight className="ml-auto h-3.5 w-3.5 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-primary" />
            </span>
            <span className="mt-2 text-xs leading-relaxed text-muted-foreground">{groupe.description}</span>
          </Link>
        );
      })}
    </nav>
  );
}

export default BlocRubriques;
