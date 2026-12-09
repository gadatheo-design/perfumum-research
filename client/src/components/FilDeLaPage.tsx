import type { ReactNode } from "react";
import { useBreadcrumb, useFilDePage } from "@/contexts/BreadcrumbContext";

interface FilDeLaPageProps {
  /**
   * Vrai sur une fiche dont le fil d'Ariane nomme l'objet (« Accueil › Variétés
   * fantômes › Rose de mai ») alors que celui de l'en-tête ne le fait pas : ce
   * fil reste, et l'en-tête masque le sien.
   */
  porteUnNom?: boolean;
  className?: string;
  children: ReactNode;
}

/**
 * Enveloppe d'un fil d'Ariane écrit à la main dans une page (lot E, étape 1 bis,
 * 06.12.2026).
 *
 * Un seul fil d'Ariane par page : celui de l'en-tête du site. Le fil qu'une
 * page écrit elle-même ne s'affiche donc que si la page n'a pas l'en-tête du
 * site, ou s'il porte le nom de l'objet (`porteUnNom`). Rien n'est retiré de
 * la page : son fil reste dans son code, tel qu'il était.
 *
 * Même règle que `Breadcrumbs` ; voir contexts/BreadcrumbContext.tsx.
 */
export function FilDeLaPage({ porteUnNom = false, className, children }: FilDeLaPageProps) {
  const { entetes, segments: nomsDonnesALEntete } = useBreadcrumb();
  const reste = porteUnNom && !nomsDonnesALEntete;
  useFilDePage(entetes > 0 && reste);
  if (entetes > 0 && !reste) return null;
  return <div className={className}>{children}</div>;
}
