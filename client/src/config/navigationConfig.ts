/**
 * navigationConfig.ts — le menu du site, seule source pour l'en-tête et les menus mobiles.
 *
 * Réécrit le 09.12.2026 (lot E, étape 6) d'après `docs/plan-du-site.tsv` :
 *
 *   - sept groupes, un par rubrique publique, dans l'ordre du plan ;
 *   - une entrée par ligne publique de sort « menu » : son adresse canonique, et son titre pour libellé ;
 *   - dans un groupe, une section par niveau de lecture (Découvrir, Approfondir, Données, Sources) ;
 *   - dans une section, l'ordre du brief (docs/BRIEF-LOT-E-2026-12-06.md, étape 6) ;
 *   - le titre d'un groupe mène à sa page de rubrique (`href`), qui liste aussi les pages hors du menu.
 *
 * `server/navigationConfig.test.ts` compare ce fichier au tableur, dans les deux sens : pour ajouter,
 * retirer ou renommer une entrée, modifier d'abord le tableur. Le menu d'avant (quatre groupes : Atelier,
 * Atlas, Bibliothèque, Projet) se relit dans l'historique du dépôt ; ses pages sont toujours servies.
 */

export interface NavItem {
  href: string;
  label: string;
  badge?: string;
  description?: string;
}
export interface NavSection {
  title: string;
  icon: string;
  href?: string;
  viewAllHref?: string;
  items?: NavItem[];
}
export interface NavGroup {
  /** Le nom de la rubrique, tel que le plan l'écrit. */
  trigger: string;
  /**
   * Le titre court, pour la barre de l'en-tête seulement : sept titres complets n'y tiennent pas à 1024 px
   * (lot E, étape 7). Partout ailleurs — panneau du groupe, menu mobile, accueil, page de rubrique — le titre complet.
   */
  court: string;
  /** La page de la rubrique : `/rubriques/<nom>`. */
  href: string;
  icon: string;
  /** La phrase d'introduction de la rubrique (brief, étape 6). */
  description: string;
  featured?: NavItem;
  sections: NavSection[];
}

/** Les niveaux de lecture du plan, dans l'ordre du menu et des pages de rubrique. */
export const NIVEAUX_DE_LECTURE = {
  "découverte": { titre: "Découvrir", icon: "Compass" },
  "approfondissement": { titre: "Approfondir", icon: "BookOpen" },
  "données": { titre: "Données", icon: "Database" },
  "sources": { titre: "Sources", icon: "FileText" },
} as const;

export type NiveauDeLecture = keyof typeof NIVEAUX_DE_LECTURE;

/**
 * La seule porte vers l'administration depuis le menu public. Ce n'est pas une ligne publique du plan :
 * elle s'écrit à part, hors des sept groupes (`server/administration.test.ts` veille à ce qu'elle reste).
 */
export const ADMIN_ENTRY: NavItem = { href: "/admin", label: "Administration", badge: "ADMIN" };

export const NAV_GROUPS: NavGroup[] = [
  {
    trigger: "Découvrir",
    court: "Découvrir",
    href: "/rubriques/decouvrir",
    icon: "Compass",
    description: "Entrer dans PERFUMUM par un récit, une sensation, une image, un lieu ou un parfum connu.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/fils-narratifs", label: "Fils narratifs" },
          { href: "/explorer-par-odeur", label: "Explorer par odeur" },
          { href: "/galerie-olfactive", label: "Galerie olfactive" },
          { href: "/atlas", label: "Atlas olfactif" },
          { href: "/parcours-olfactif", label: "Parcours olfactifs" },
          { href: "/parfums", label: "Parfums emblématiques" },
          { href: "/glossaire", label: "Glossaire" },
        ],
      },
    ],
  },
  {
    trigger: "Plantes et terroirs",
    court: "Plantes",
    href: "/rubriques/plantes-et-terroirs",
    icon: "Leaf",
    description: "Les plantes aromatiques, leurs variétés, leurs terroirs et leur conservation.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/plantes", label: "Atlas des plantes" },
          { href: "/carte-plantes-gps", label: "Carte des plantes" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/tabacotheque", label: "Tabacothèque" },
          { href: "/landraces-cannabis", label: "Landraces de cannabis" },
          { href: "/phylogenetique", label: "Classification phylogénétique" },
          { href: "/arbre-genealogique", label: "Arbre généalogique des variétés" },
          { href: "/chronologie-botanique", label: "Chronologie botanique" },
          { href: "/herbier-des-disparus", label: "Herbier des disparus" },
          { href: "/conservation", label: "Conservation" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/plantes/par-molecule", label: "Plantes par molécule" },
        ],
      },
    ],
  },
  {
    trigger: "Molécules",
    court: "Molécules",
    href: "/rubriques/molecules",
    icon: "Atom",
    description: "Les molécules odorantes : catalogue, familles, synergies, biosynthèse et analyses.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/molecules", label: "Atlas des molécules" },
          { href: "/familles", label: "Familles olfactives" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/familles-chimiques", label: "Familles chimiques" },
          { href: "/muscs", label: "Muscs, guide comparatif" },
          { href: "/chemotypes", label: "Chémotypes" },
          { href: "/synergies", label: "Synergies moléculaires" },
          { href: "/voies-biosynthetiques", label: "Voies de biosynthèse" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/recherche-percepts", label: "Recherche par percept" },
          { href: "/structures", label: "Structures moléculaires" },
          { href: "/hub-analyse", label: "Analyses GC-MS" },
        ],
      },
    ],
  },
  {
    trigger: "Matières et formules",
    court: "Matières",
    href: "/rubriques/matieres-et-formules",
    icon: "FlaskConical",
    description: "Ce qu'on tire des plantes et ce qu'on en compose : matières premières, extraction, recettes, accords et gammes.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/matieres-premieres", label: "Matières premières" },
          { href: "/matieres-premieres-rares", label: "Matières premières rares" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/resines-encens", label: "Résines et encens" },
          { href: "/extraction-procedes", label: "Procédés d'extraction" },
          { href: "/recettes", label: "Recettes, accords et formules" },
          { href: "/gammes", label: "Gammes olfactives" },
          { href: "/prototypes", label: "Prototypes C1–C4" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/recettes-finales", label: "Recettes finales" },
          { href: "/outils", label: "Outils et calculateurs" },
          { href: "/ifra", label: "Réglementation IFRA" },
        ],
      },
    ],
  },
  {
    trigger: "Traditions et patrimoine",
    court: "Traditions",
    href: "/rubriques/traditions-et-patrimoine",
    icon: "Archive",
    description: "Les usages, les archives et ce qui a disparu ou menace de disparaître.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/traditions-olfactives", label: "Traditions olfactives" },
          { href: "/mots", label: "Les mots de l'odeur" },
          { href: "/odeurs-situees", label: "Odeurs situées" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/archives-olfactives", label: "Archives olfactives" },
          { href: "/osmotheque", label: "Osmothèque" },
          { href: "/molecules-disparues", label: "Molécules disparues et interdites" },
          { href: "/cigarettes-historiques", label: "Cigarettes historiques" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/archives-terrain", label: "Archives de terrain" },
          { href: "/carte-europeana", label: "Carte Europeana" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["sources"].titre,
        icon: NIVEAUX_DE_LECTURE["sources"].icon,
        items: [
          { href: "/patrimoine-et-conservation", label: "Patrimoine et conservation" },
        ],
      },
    ],
  },
  {
    trigger: "Relations",
    court: "Relations",
    href: "/rubriques/relations",
    icon: "BarChart3",
    description: "Chercher, comparer, relier et mesurer à travers les plantes, les molécules, les matières et les recettes.",
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/recherche", label: "Recherche" },
          { href: "/visualisations", label: "Visualisations" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/comparateur", label: "Comparateur" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/graphe-plante-molecule", label: "Graphe plante–molécule" },
          { href: "/graphe-terroir-plante-molecule", label: "Graphe terroir–plante–molécule" },
          { href: "/graphe-molecules-recettes", label: "Graphe molécules–recettes" },
          { href: "/reseau-liaisons", label: "Réseau de liaisons" },
          { href: "/flux-recettes", label: "Flux des recettes" },
          { href: "/correlations", label: "Corrélations moléculaires" },
          { href: "/statistiques", label: "Statistiques olfactives" },
        ],
      },
    ],
  },
  {
    trigger: "Projet et sources",
    court: "Projet",
    href: "/rubriques/projet-et-sources",
    icon: "Info",
    description: "Le projet, sa méthode, la recherche en cours et les sources.",
    // Seule porte vers l'administration : affichée dans le panneau de ce groupe, à côté de son titre.
    featured: ADMIN_ENTRY,
    sections: [
      {
        title: NIVEAUX_DE_LECTURE["découverte"].titre,
        icon: NIVEAUX_DE_LECTURE["découverte"].icon,
        items: [
          { href: "/a-propos", label: "À propos" },
          { href: "/manifeste", label: "Manifeste" },
          { href: "/contribuer", label: "Contribuer" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["approfondissement"].titre,
        icon: NIVEAUX_DE_LECTURE["approfondissement"].icon,
        items: [
          { href: "/methodologie/absorbe", label: "Méthode ABSORBE" },
          { href: "/methodes-analytiques", label: "Méthodes analytiques" },
          { href: "/axes-recherche", label: "Axes de recherche" },
          { href: "/programmes-recherche", label: "Programmes de recherche" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["données"].titre,
        icon: NIVEAUX_DE_LECTURE["données"].icon,
        items: [
          { href: "/protocoles", label: "Protocoles techniques" },
        ],
      },
      {
        title: NIVEAUX_DE_LECTURE["sources"].titre,
        icon: NIVEAUX_DE_LECTURE["sources"].icon,
        items: [
          { href: "/affirmations-et-preuves", label: "Affirmations et preuves" },
          { href: "/bibliographie", label: "Bibliographie" },
        ],
      },
    ],
  },
];

export function getGroupSections(trigger: string): NavSection[] {
  return NAV_GROUPS.find((g) => g.trigger === trigger)?.sections ?? [];
}

export function getAllNavItems(): (NavItem & { section: string; group: string })[] {
  return NAV_GROUPS.flatMap((group) =>
    group.sections.flatMap((section) =>
      (section.items ?? []).map((item) => ({
        ...item,
        section: section.title,
        group: group.trigger,
      }))
    )
  );
}
