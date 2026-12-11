/**
 * MegaMenuOptimized.tsx — Refonte 11 avril 2026
 * Implémentation custom (sans Radix NavigationMenu) pour garantir
 * un fond opaque et un positionnement correct du panneau dropdown.
 *
 * Lot E, étape 6 (09.12.2026) : sept groupes, un par rubrique. Le titre du
 * groupe, en tête de son panneau, mène à la page de la rubrique ; le panneau
 * se décale pour rester dans la fenêtre, quel que soit le groupe ouvert.
 */
import React, { useState, useCallback, useRef } from "react";
import { Link, useLocation } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  NAV_GROUPS,
  NavGroup,
  NavSection,
  NavItem,
} from "@/config/navigationConfig";
import {
  Database, Leaf, Compass, BarChart3, Zap, FlaskConical,
  Microscope, BookOpen, Archive, Globe, Info, FileText,
  Brain, Flame, Layers, TestTube, BarChart2, Atom,
  MapPin, TreePine,
} from "lucide-react";

// ── Résolution des icônes ─────────────────────────────────────────────────────
const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  Database, Leaf, Compass, BarChart3, Zap, FlaskConical,
  Microscope, BookOpen, Archive, Globe, Info, FileText,
  Brain, Flame, Layers, TestTube, BarChart2, Atom,
  MapPin, TreePine,
};
function resolveIcon(name: string): React.ReactNode {
  const Icon = ICON_MAP[name];
  return Icon ? <Icon className="h-3.5 w-3.5" /> : null;
}

// ── Badge coloré ──────────────────────────────────────────────────────────────
function NavBadge({ badge }: { badge: string }) {
  if (!badge) return null;
  const isHub = badge === "HUB";
  const isAdmin = badge === "ADMIN";
  const isNew = badge === "NEW";
  return (
    <span
      className={cn(
        "inline-flex items-center px-1.5 py-0.5 rounded text-[9px] font-bold tracking-wide leading-none shrink-0",
        isHub && "bg-primary/15 text-primary border border-primary/20",
        isAdmin && "bg-destructive/15 text-destructive border border-destructive/20",
        isNew && "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20",
        !isHub && !isAdmin && !isNew && "bg-muted text-muted-foreground border border-border/40",
      )}
    >
      {badge}
    </span>
  );
}

// ── Item de menu ──────────────────────────────────────────────────────────────
function MenuItem({ item, isActive, onClick }: { item: NavItem; isActive: boolean; onClick?: () => void }) {
  return (
    <Link href={item.href} onClick={onClick} data-entree-de-menu className="w-full">
      <div
        className={cn(
          "flex w-full items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-sm cursor-pointer",
          "transition-all duration-100 hover:translate-x-0.5",
          isActive
            ? "bg-primary/10 text-primary font-medium"
            : "text-muted-foreground hover:text-foreground hover:bg-muted/60",
        )}
      >
        <span className="leading-snug">{item.label}</span>
        <div className="flex items-center gap-1 shrink-0">
          {item.badge && <NavBadge badge={item.badge} />}
          {isActive && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
        </div>
      </div>
    </Link>
  );
}

// ── Section du panneau ────────────────────────────────────────────────────────
function MenuSection({ section, currentPath, onNavigate }: { section: NavSection; currentPath: string; onNavigate: () => void }) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground/70">{resolveIcon(section.icon)}</span>
          <span className="text-xs font-semibold text-foreground/70 uppercase tracking-wider">{section.title}</span>
        </div>
        {section.viewAllHref && (
          <Link href={section.viewAllHref} onClick={onNavigate}>
            <span className="text-[10px] text-primary/70 hover:text-primary flex items-center gap-0.5 transition-colors cursor-pointer">
              Tout voir <ArrowRight className="h-2.5 w-2.5" />
            </span>
          </Link>
        )}
      </div>
      <div className="space-y-0.5">
        {(section.items ?? []).map((item) => (
          <MenuItem key={item.href} item={item} isActive={currentPath === item.href} onClick={onNavigate} />
        ))}
      </div>
    </div>
  );
}

// ── Panneau d'un groupe ───────────────────────────────────────────────────────
function GroupPanel({ group, currentPath, onNavigate }: { group: NavGroup; currentPath: string; onNavigate: () => void }) {
  const sectionCount = group.sections.length;
  const gridCols =
    sectionCount <= 2 ? "grid-cols-2" :
    sectionCount === 3 ? "grid-cols-3" :
    "grid-cols-4";

  return (
    <div>
      {/* En-tête du panneau : le titre du groupe mène à la page de la rubrique. */}
      <div className="px-5 pt-4 pb-3 border-b border-border/40 flex items-start gap-4">
        <div className="flex-1 min-w-0">
          <Link href={group.href} onClick={onNavigate} data-titre-de-groupe>
            <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-foreground hover:text-primary transition-colors cursor-pointer">
              {group.trigger}
              <ArrowRight className="h-3.5 w-3.5" />
            </span>
          </Link>
          <p className="mt-1 text-xs text-muted-foreground leading-snug">{group.description}</p>
        </div>
        {group.featured && (
          <Link href={group.featured.href} onClick={onNavigate}>
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-lg bg-muted/60 hover:bg-muted border border-border/60 transition-colors cursor-pointer">
              <span className="text-xs font-medium text-muted-foreground whitespace-nowrap">{group.featured.label}</span>
              <ArrowRight className="h-3 w-3 text-muted-foreground" />
            </div>
          </Link>
        )}
      </div>
      {/* Grille des sections */}
      <div className={cn("grid gap-x-6 gap-y-4 p-5", gridCols)}>
        {group.sections.map((section, idx) => (
          <MenuSection key={idx} section={section} currentPath={currentPath} onNavigate={onNavigate} />
        ))}
      </div>
    </div>
  );
}

// ── Composant principal ───────────────────────────────────────────────────────
export function MegaNav() {
  const [location] = useLocation();
  const [openGroup, setOpenGroup] = useState<string | null>(null);
  // Décalage horizontal du panneau ouvert, pour qu'il reste dans la fenêtre.
  const [decalage, setDecalage] = useState(0);
  const closeTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const openMenu = useCallback((trigger: string, ancre?: HTMLElement | null, largeur = 0) => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    if (ancre) {
      const MARGE = 16;
      const gauche = ancre.getBoundingClientRect().left;
      const depassement = gauche + largeur - (document.documentElement.clientWidth - MARGE);
      setDecalage(depassement > 0 ? -Math.min(depassement, gauche - MARGE) : 0);
    }
    setOpenGroup(trigger);
  }, []);

  const scheduleClose = useCallback(() => {
    closeTimer.current = setTimeout(() => setOpenGroup(null), 120);
  }, []);

  const cancelClose = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
  }, []);

  const closeNow = useCallback(() => {
    if (closeTimer.current) clearTimeout(closeTimer.current);
    setOpenGroup(null);
  }, []);

  return (
    <nav aria-label="Menu principal" className="hidden lg:flex items-center gap-0 relative">
      {NAV_GROUPS.map((group) => {
        const hasActive = group.sections.some((s) =>
          (s.items ?? []).some((item) => item.href === location)
        );
        const isOpen = openGroup === group.trigger;
        const panelWidth = group.sections.length <= 2 ? 480 : group.sections.length === 3 ? 680 : 880;

        return (
          <div
            key={group.trigger}
            className="relative"
            onMouseEnter={(event) => openMenu(group.trigger, event.currentTarget, panelWidth)}
            onMouseLeave={scheduleClose}
          >
            {/* Trigger */}
            <button
              className={cn(
                // mobile-touch.css donne à tout bouton 20 px de marge intérieure : sept titres n'y tiennent pas.
                "h-9 px-2! min-w-0! text-[13px] font-medium rounded-md transition-colors flex items-center gap-1 whitespace-nowrap",
                "bg-transparent hover:bg-muted/60",
                isOpen && "bg-muted/60",
                hasActive ? "text-primary font-semibold" : "text-foreground/80 hover:text-foreground",
              )}
              // La barre affiche le titre court (lot E, étape 7) ; le bouton garde le titre complet pour nom,
              // et le panneau l'affiche en tête.
              aria-label={group.trigger}
              aria-expanded={isOpen}
              onClick={(event) => isOpen ? closeNow() : openMenu(group.trigger, event.currentTarget.parentElement, panelWidth)}
            >
              <span>{group.court}</span>
              {hasActive && <span className="w-1.5 h-1.5 rounded-full bg-primary" />}
            </button>

            {/* Panneau dropdown */}
            <AnimatePresence>
              {isOpen && (
                <motion.div
                  initial={{ opacity: 0, y: -8, scale: 0.97 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -6, scale: 0.97 }}
                  transition={{ duration: 0.15, ease: "easeOut" }}
                  data-panneau-de-groupe={group.trigger}
                  style={{ left: decalage, width: panelWidth }}
                  className={cn(
                    "absolute top-full mt-1 z-[9999]",
                    "rounded-xl overflow-hidden mega-menu-panel",
                  )}
                  onMouseEnter={cancelClose}
                  onMouseLeave={scheduleClose}
                >
                  <GroupPanel
                    group={group}
                    currentPath={location}
                    onNavigate={closeNow}
                  />
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        );
      })}
    </nav>
  );
}

// ── Exports de compatibilité (Header.tsx importe encore ces symboles) ─────────
export interface MegaMenuSection {
  id: string;
  title: string;
  icon?: React.ReactNode;
  items: Array<{ id: string; label: string; href: string; badge?: string }>;
}
export interface MegaMenuOptimizedProps {
  sections: MegaMenuSection[];
  trigger: string;
  activeHref?: string;
}
/** @deprecated Utiliser MegaNav directement */
export function MegaMenuOptimizedNav(_props: MegaMenuOptimizedProps) {
  return null;
}
