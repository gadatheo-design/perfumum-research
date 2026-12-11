/**
 * Header.tsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Les données de navigation proviennent exclusivement de :
 *   client/src/config/navigationConfig.ts
 *
 * Pour ajouter / modifier une entrée de menu, éditer UNIQUEMENT navigationConfig.ts.
 * Ce fichier ne contient que la logique d'affichage.
 * ─────────────────────────────────────────────────────────────────────────────
 */
import { Link, useLocation } from "wouter";
import {
  Menu, Sun, Moon, Search,
  Database, Leaf, Compass, BarChart3, Zap, FlaskConical,
  Microscope, BookOpen, Archive, Globe, Info, FileText,
  Brain, Flame, Layers, TestTube, Sparkles, BarChart2, Atom,
  MapPin, TreePine, Command,
} from "lucide-react";
import { MegaNav } from "@/components/MegaMenuOptimized";
import { MobileMenu } from "@/components/MobileMenu";
import { Button } from "@/components/ui/button";
import { useState, useEffect, useCallback } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useTheme } from "@/contexts/ThemeContext";
import { DynamicBreadcrumb } from "@/components/DynamicBreadcrumb";
import { useBreadcrumb, useEnteteDuSite } from "@/contexts/BreadcrumbContext";

import { cn } from "@/lib/utils";

// ── Bouton de recherche global ────────────────────────────────────────────────
function SearchButton() {
  const openSearch = useCallback(() => {
    window.dispatchEvent(new CustomEvent("open-global-search"));
  }, []);

  const isMac = typeof navigator !== "undefined" && /Mac/.test(navigator.platform);

  return (
    <button
      onClick={openSearch}
      className={cn(
        // Lot E, étape 6 : le menu a sept groupes ; le bouton se réduit à l'icône et au raccourci pour leur laisser la place.
        "hidden lg:flex items-center gap-2 px-2.5! py-1.5 rounded-lg shrink-0",
        "border border-border/60 bg-muted/40 hover:bg-muted/70",
        "text-muted-foreground hover:text-foreground",
        "transition-all duration-200 text-sm",
        "group"
      )}
      aria-label="Rechercher (Ctrl+K)"
    >
      <Search className="h-3.5 w-3.5 shrink-0 group-hover:text-primary transition-colors" />
      <span className="sr-only">Rechercher…</span>
      <kbd className="hidden sm:inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded text-[10px] font-mono bg-background border border-border/60 text-muted-foreground whitespace-nowrap">
        {isMac ? <Command className="h-2.5 w-2.5" /> : "Ctrl"} K
      </kbd>
    </button>
  );
}

// ── Logo PERFUMUM ─────────────────────────────────────────────────────────────
function PerfumumLogo() {
  const [location] = useLocation();
  const isHome = location === "/";
  return (
    <Link href="/" className="flex items-center gap-3 group shrink-0">
      {/* Monogramme P */}
      <motion.div
        className={cn(
          "relative w-8 h-8 lg:w-9 lg:h-9 rounded-lg flex items-center justify-center shrink-0",
          "bg-foreground text-background font-black text-sm lg:text-base",
          "shadow-md group-hover:shadow-lg transition-shadow duration-200"
        )}
        whileHover={{ scale: 1.05, rotate: -2 }}
        transition={{ duration: 0.2, type: "spring", stiffness: 400 }}
      >
        <span style={{ fontFamily: "'Inter', sans-serif", fontWeight: 900, letterSpacing: "-0.04em" }}>P</span>
        {/* Accent dot */}
        <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-primary border-2 border-background" />
      </motion.div>
      {/* Wordmark */}
      <div className="flex flex-col">
        <motion.span
          className="text-base lg:text-lg font-black tracking-tight uppercase leading-none"
          style={{ fontFamily: "'Inter', sans-serif", fontWeight: 900, letterSpacing: "-0.03em" }}
          whileHover={{ x: 1 }}
          transition={{ duration: 0.15 }}
        >
          PERFUMUM
        </motion.span>
        <span className="hidden md:block text-[9px] text-muted-foreground/60 tracking-[0.18em] uppercase font-medium leading-none mt-0.5 transition-opacity group-hover:opacity-100 opacity-50">
          Recherche olfactive
        </span>
      </div>
    </Link>
  );
}

// ── Header principal ──────────────────────────────────────────────────────────
export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { theme, toggleTheme } = useTheme();
  const { segments: breadcrumbSegments, filsDePage } = useBreadcrumb();
  // Lot E, étape 1 bis : un seul fil d'Ariane par page (voir contexts/BreadcrumbContext.tsx).
  useEnteteDuSite();
  const [scrolled, setScrolled] = useState(false);

  // Détection du scroll pour effet d'ombre dynamique
  useEffect(() => {
    const handleScroll = () => setScrolled(window.scrollY > 8);
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const openSearch = useCallback(() => {
    window.dispatchEvent(new CustomEvent("open-global-search"));
  }, []);

  return (
    <>
    <header
      data-site-header
      className={cn(
        "sticky top-0 z-50 w-full border-b transition-all duration-300",
        scrolled
          ? "border-border/60 bg-background/95 backdrop-blur-xl shadow-md shadow-black/5"
          : "border-border/30 bg-background/80 backdrop-blur-xl"
      )}
    >
      <div className="container flex h-14 lg:h-[68px] items-center justify-between gap-4 px-4 lg:px-6">

        {/* Logo */}
        <PerfumumLogo />

        {/* Menu de l'en-tête : sept groupes sous leur titre court, à partir de 1024 px de large (lot E, étape 7) ;
            en dessous, le menu mobile et la barre du bas. */}
        <MegaNav />

        {/* Right side: Search + Theme */}
        <div className="flex items-center gap-2 lg:gap-3">
          {/* Bouton recherche — desktop */}
          <SearchButton />

          {/* Bouton recherche — mobile (icône seule) */}
          <Button
            variant="ghost"
            size="icon"
            onClick={openSearch}
            // La classe prioritaire (« ! ») l'emporte sur toute règle tactile qui donne « display: flex » à un bouton d'icône.
            className="lg:hidden! h-9 w-9"
            aria-label="Rechercher"
          >
            <Search className="h-4.5 w-4.5" />
          </Button>

          {/* Séparateur vertical — desktop */}
          <div className="hidden lg:block w-px h-5 bg-border/60" />

          {/* Theme Toggle */}
          <Button
            variant="ghost"
            size="icon"
            onClick={toggleTheme}
            className="h-9 w-9"
            aria-label={theme === 'dark' ? 'Activer le mode clair' : 'Activer le mode sombre'}
          >
            <AnimatePresence mode="wait" initial={false}>
              {theme === 'dark' ? (
                <motion.div key="sun" initial={{ rotate: -90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: 90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Sun className="h-4.5 w-4.5" />
                </motion.div>
              ) : (
                <motion.div key="moon" initial={{ rotate: 90, opacity: 0 }} animate={{ rotate: 0, opacity: 1 }} exit={{ rotate: -90, opacity: 0 }} transition={{ duration: 0.2 }}>
                  <Moon className="h-4.5 w-4.5" />
                </motion.div>
              )}
            </AnimatePresence>
          </Button>

          {/* Menu burger — mobile */}
          <Button
            variant="ghost"
            size="icon"
            onClick={() => setMobileMenuOpen(true)}
            className="lg:hidden! h-9 w-9"
            aria-label="Ouvrir le menu"
          >
            <Menu className="h-5 w-5" />
          </Button>
        </div>
      </div>
    </header>

    {/* Breadcrumb sous le header. Masqué quand le fil de la page porte un nom que celui-ci n'a pas (lot E, étape 1 bis). */}
    {filsDePage === 0 && (
    <div className="sticky top-14 lg:top-[68px] z-40 border-b border-border/40 bg-background/95 backdrop-blur-md">
      <div className="container py-1.5 px-4 lg:px-6">
        <DynamicBreadcrumb delEntete segments={breadcrumbSegments ?? undefined} />
      </div>
    </div>
    )}

    {/* Mobile Menu */}
    <MobileMenu
      isOpen={mobileMenuOpen}
      onClose={() => setMobileMenuOpen(false)}
    />
    </>
  );
}
