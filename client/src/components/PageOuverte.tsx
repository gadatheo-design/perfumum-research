import type { ReactNode } from "react";

/**
 * Enveloppe des huit pages publiques qui rendaient `DashboardLayout`
 * (lot E, étape 2, 06.12.2026).
 *
 * `DashboardLayout` est le gabarit de l'espace de travail : sans session, il
 * affiche « Sign in to continue » à la place de la page. Ces huit pages ne
 * lisent que des procédures publiques ; elles s'ouvrent maintenant à tous.
 * L'en-tête et le pied de page du site viennent de leur route (`LazyRoute`
 * dans App.tsx) ; cette enveloppe ne garde que la marge que le gabarit
 * mettait autour du contenu. Le contenu des pages ne change pas.
 *
 * Pages : /cigarettes-historiques, /transformations-moleculaires,
 * /composes-perique, /tabacs-naturels, /tabacs-originaux, /genes-tps,
 * /parcours-olfactif, /parcours-olfactif/:code (étape 5 : /parcours/:code y mène).
 */
export function PageOuverte({ children }: { children: ReactNode }) {
  return <div className="container py-4">{children}</div>;
}
