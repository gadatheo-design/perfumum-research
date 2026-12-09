import React, { createContext, useContext, useState, useCallback } from "react";

interface BreadcrumbSegment {
  label: string;
  path: string;
  dropdown?: Array<{ label: string; path: string }>;
}

/**
 * Lot E, étape 1 bis (06.12.2026) — un seul fil d'Ariane par page.
 *
 * L'en-tête du site affiche un fil d'Ariane ; beaucoup de pages en ajoutaient
 * un second (`<Breadcrumbs />`, ou `<DynamicBreadcrumb />` posé dans la page).
 * La règle : celui de l'en-tête. Exception : sur une fiche, quand le fil de
 * la page porte le nom de l'objet et que l'en-tête ne l'a pas, c'est celui de
 * la page qui reste et l'en-tête masque le sien.
 *
 * Deux compteurs le permettent, sans que les pages changent :
 *   - `entetes` : nombre d'en-têtes du site montés. Tant qu'il vaut zéro
 *     (page sans en-tête), le fil d'une page s'affiche comme avant ;
 *   - `filsDePage` : nombre de fils de page qui portent un nom propre. Tant
 *     qu'il dépasse zéro, l'en-tête n'affiche pas le sien.
 */
type Compteur = "entetes" | "filsDePage";

interface BreadcrumbContextValue {
  segments: BreadcrumbSegment[] | null;
  setSegments: (segments: BreadcrumbSegment[] | null) => void;
  entetes: number;
  filsDePage: number;
  declarer: (compteur: Compteur, delta: 1 | -1) => void;
}

const BreadcrumbContext = createContext<BreadcrumbContextValue>({
  segments: null,
  setSegments: () => {},
  entetes: 0,
  filsDePage: 0,
  declarer: () => {},
});

export function BreadcrumbProvider({ children }: { children: React.ReactNode }) {
  const [segments, setSegmentsState] = useState<BreadcrumbSegment[] | null>(null);
  const [compteurs, setCompteurs] = useState({ entetes: 0, filsDePage: 0 });

  const setSegments = useCallback((segs: BreadcrumbSegment[] | null) => {
    setSegmentsState(segs);
  }, []);

  const declarer = useCallback((compteur: Compteur, delta: 1 | -1) => {
    setCompteurs(avant => ({ ...avant, [compteur]: Math.max(0, avant[compteur] + delta) }));
  }, []);

  return (
    <BreadcrumbContext.Provider value={{ segments, setSegments, ...compteurs, declarer }}>
      {children}
    </BreadcrumbContext.Provider>
  );
}

/** Se déclare tant que le composant est monté et que `actif` est vrai. Avant l'affichage, pour ne rien faire clignoter. */
function useDeclaration(compteur: Compteur, actif: boolean) {
  const { declarer } = useBreadcrumb();
  React.useLayoutEffect(() => {
    if (!actif) return;
    declarer(compteur, 1);
    return () => declarer(compteur, -1);
  }, [compteur, actif, declarer]);
}

/** Appelé par l'en-tête du site : son fil d'Ariane est à l'écran. */
export function useEnteteDuSite() {
  useDeclaration("entetes", true);
}

/** Appelé par le fil d'Ariane d'une page quand il porte un nom que l'en-tête n'a pas. */
export function useFilDePage(actif: boolean) {
  useDeclaration("filsDePage", actif);
}

export function useBreadcrumb() {
  return useContext(BreadcrumbContext);
}

/**
 * Hook utilitaire pour définir les segments du breadcrumb depuis une page de détail.
 * Appeler dans un useEffect après le chargement des données.
 */
export function useBreadcrumbSegments(segments: BreadcrumbSegment[] | null, deps: React.DependencyList) {
  const { setSegments } = useBreadcrumb();
  React.useEffect(() => {
    if (segments) {
      setSegments(segments);
    }
    return () => {
      // Réinitialiser quand on quitte la page
      setSegments(null);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
