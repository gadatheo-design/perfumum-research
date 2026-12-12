import { Link, useLocation } from "wouter";
import { ChevronRight, Home } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { useEffect, useState } from "react";
import { useBreadcrumb } from "@/contexts/BreadcrumbContext";
import { chaineDuFil } from "@/lib/filAriane";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

interface BreadcrumbSegment {
  label: string;
  path: string;
  dropdown?: Array<{ label: string; path: string }>;
}

interface DynamicBreadcrumbProps {
  segments?: BreadcrumbSegment[];
  className?: string;
  /** Vrai pour le fil que l'en-tête du site affiche lui-même (lot E, étape 1 bis). */
  delEntete?: boolean;
}

// Lot E, étape 7 : la table des libellés et des parents n'est plus écrite ici. Elle est tirée du plan
// du site (docs/plan-du-site.tsv) par « pnpm fil-ariane », et lue par lib/filAriane.ts : le fil d'une
// page est Accueil › sa rubrique › son titre. Les fiches qui donnent leur propre fil, avec le nom de
// l'objet, passent par `segments` ou par le fil de la page (contexts/BreadcrumbContext.tsx).

// ─── Scroll Progress Indicator ──────────────────────────────────────────────
function ScrollProgressBar() {
  const [progress, setProgress] = useState(0);
  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      const pct = docHeight > 0 ? (scrollTop / docHeight) * 100 : 0;
      setProgress(Math.min(100, Math.max(0, pct)));
    };
    window.addEventListener("scroll", handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);
  if (progress <= 1) return null;
  return (
    <motion.div
      className="absolute bottom-0 left-0 h-[2px] bg-gradient-to-r from-violet-500 via-emerald-400 to-amber-400 origin-left pointer-events-none"
      style={{ width: `${progress}%` }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.15 }}
    />
  );
}

export function DynamicBreadcrumb({ segments, className = "", delEntete = false }: DynamicBreadcrumbProps) {
  const [location] = useLocation();
  // Lot E, étape 1 bis : un seul fil d'Ariane par page. Posé dans une page, ce composant répète celui de
  // l'en-tête : il ne s'affiche que si la page n'a pas l'en-tête du site (voir contexts/BreadcrumbContext.tsx).
  const { entetes } = useBreadcrumb();

  // Si segments n'est pas fourni, générer automatiquement depuis l'URL
  const breadcrumbSegments: BreadcrumbSegment[] = segments || chaineDuFil(location);

  if (!delEntete && entetes > 0) {
    return null;
  }

  // Ne pas afficher sur la page d'accueil
  if (location === "/" && !segments) {
    return null;
  }

  // Ne pas afficher si vide
  if (breadcrumbSegments.length === 0) {
    return null;
  }

  return (
    <nav
      aria-label={delEntete ? "Fil d'Ariane du site" : undefined}
      data-fil-ariane-entete={delEntete ? "" : undefined}
      className={`relative flex items-center gap-1.5 sm:gap-2 text-xs sm:text-sm text-muted-foreground overflow-x-auto scrollbar-hide ${className}`}
    >
      {/* Barre de progression de lecture */}
      <ScrollProgressBar />

      {/* Home */}
      <motion.div
        initial={{ opacity: 0, x: -8 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ duration: 0.3, ease: "easeOut" }}
        className="flex-shrink-0"
      >
        <Link href="/" className="hover:text-foreground transition-colors flex items-center gap-1">
          <Home className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
          <span className="hidden sm:inline">Accueil</span>
        </Link>
      </motion.div>

      <AnimatePresence mode="popLayout">
        {breadcrumbSegments.map((segment, index) => {
          const isLast = index === breadcrumbSegments.length - 1;

          return (
            <motion.div
              key={`${location}-${segment.path}`}
              initial={{ opacity: 0, x: -6 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 6 }}
              transition={{ duration: 0.25, delay: index * 0.05, ease: "easeOut" }}
              className="flex items-center gap-1.5 sm:gap-2"
            >
              <ChevronRight className="w-3 h-3 sm:w-4 sm:h-4 flex-shrink-0 text-muted-foreground/50" />
              
              {segment.dropdown && segment.dropdown.length > 0 ? (
                // Segment avec dropdown
                <DropdownMenu>
                  <DropdownMenuTrigger data-segment className="hover:text-foreground transition-colors font-medium">
                    {segment.label}
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="start">
                    {segment.dropdown.map((item) => (
                      <DropdownMenuItem key={item.path} asChild>
                        <Link href={item.path} className="w-full cursor-pointer">
                          {item.label}
                        </Link>
                      </DropdownMenuItem>
                    ))}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : isLast ? (
                // Dernier segment (actuel, non cliquable) — accent visuel
                <span data-segment className="font-semibold text-foreground">{segment.label}</span>
              ) : (
                // Segment intermédiaire cliquable
                <Link
                  href={segment.path}
                  data-segment
                  className="hover:text-foreground transition-colors font-medium hover:underline underline-offset-2"
                >
                  {segment.label}
                </Link>
              )}
            </motion.div>
          );
        })}
      </AnimatePresence>
    </nav>
  );
}

export default DynamicBreadcrumb;
