/**
 * Le menu d'administration (lot E, étape 4).
 *
 * Dix entrées : les lignes « admin » de sort « menu » de
 * `docs/plan-du-site.tsv`, à leur adresse canonique, avec le titre du plan,
 * dans l'ordre du plan. La page `/admin` les affiche en tête
 * (`client/src/pages/Admin.tsx`) ; `server/administration.test.ts` compare
 * cette liste au plan.
 *
 * Ce n'est pas une coquille d'administration : celle-ci relève du lot D.
 */
export type AdminMenuItem = { href: string; label: string };

export const ADMIN_MENU: AdminMenuItem[] = [
  { href: "/admin", label: "Tableau de bord" },
  { href: "/admin/classification-review", label: "File de révision IA" },
  { href: "/admin/completude", label: "Complétude" },
  { href: "/admin/data-quality", label: "Qualité des données" },
  { href: "/admin/services", label: "État des services" },
  { href: "/admin/validation", label: "Validation des contributions" },
  { href: "/admin/enrichissements", label: "Enrichissements" },
  { href: "/admin/imports", label: "Imports et exports" },
  { href: "/admin/liaisons", label: "Liaisons" },
  { href: "/admin/sourcing", label: "Sourcing" },
];
