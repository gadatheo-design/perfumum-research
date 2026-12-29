/**
 * Le menu du site contre le plan (lot E, étape 6).
 *
 * `client/src/config/navigationConfig.ts` porte sept groupes, un par
 * rubrique publique de `docs/plan-du-site.tsv`. Chaque entrée est une ligne
 * publique de sort « menu », sous son adresse canonique et son titre, et
 * chaque ligne « menu » y figure. Dans un groupe, les sections suivent le
 * niveau de lecture ; dans une section, les entrées suivent l'ordre du brief
 * (docs/BRIEF-LOT-E-2026-12-06.md, étape 6), recopié ici.
 *
 * Une entrée n'est pas dans le plan public : « Administration », seule porte
 * vers /admin (server/administration.test.ts). Elle est écrite à part.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import * as config from "../client/src/config/navigationConfig";
import { slugDeRubrique } from "../tools/rubriques";
import { RUBRIQUES_PUBLIQUES, estGardee, lirePlan } from "./test-support/plan-du-site";

type Entree = { href: string; label: string; badge?: string };
type Section = { title: string; icon: string; items?: Entree[] };
type Groupe = { trigger: string; court?: string; description: string; href?: string; featured?: Entree; sections: Section[] };

const root = path.resolve(import.meta.dirname, "..");
const lire = (fichier: string) => fs.readFileSync(path.join(root, fichier), "utf8");

const groupes = config.NAV_GROUPS as Groupe[];
const porteDAdministration = (config as { ADMIN_ENTRY?: Entree }).ADMIN_ENTRY;

const { lignes } = lirePlan(lire("docs/plan-du-site.tsv"));
const auMenu = lignes.filter(ligne => estGardee(ligne) && ligne.sort === "menu" && (RUBRIQUES_PUBLIQUES as readonly string[]).includes(ligne.rubrique));
const parAdresse = new Map(auMenu.map(ligne => [ligne.adresseCanonique, ligne]));

/** Le niveau de lecture de la ligne, et le titre de la section qui le porte, dans l'ordre du menu. */
const SECTIONS = [
  { niveau: "découverte", titre: "Découvrir" },
  { niveau: "approfondissement", titre: "Approfondir" },
  { niveau: "données", titre: "Données" },
  { niveau: "sources", titre: "Sources" },
] as const;

/** Les entrées de chaque rubrique, dans l'ordre du brief (étape 6, tableau « Le menu »). */
const ORDRE_DU_BRIEF: Record<(typeof RUBRIQUES_PUBLIQUES)[number], string[]> = {
  "Découvrir": ["/fils-narratifs", "/explorer-par-odeur", "/galerie-olfactive", "/atlas", "/parcours-olfactif", "/parfums", "/glossaire"],
  "Plantes et terroirs": [
    "/plantes", "/carte-plantes-gps", "/tabacotheque", "/landraces-cannabis", "/phylogenetique",
    "/arbre-genealogique", "/chronologie-botanique", "/herbier-des-disparus", "/conservation", "/plantes/par-molecule",
  ],
  "Molécules": [
    "/molecules", "/familles", "/familles-chimiques", "/muscs", "/chemotypes",
    "/synergies", "/voies-biosynthetiques", "/recherche-percepts", "/structures", "/hub-analyse",
  ],
  "Matières et formules": [
    "/matieres-premieres", "/matieres-premieres-rares", "/resines-encens", "/extraction-procedes", "/recettes",
    "/gammes", "/prototypes", "/recettes-finales", "/outils", "/ifra",
  ],
  "Traditions et patrimoine": [
    "/traditions-olfactives", "/mots", "/odeurs-situees", "/archives-olfactives", "/osmotheque", "/molecules-disparues",
    "/cigarettes-historiques", "/archives-terrain", "/carte-europeana", "/patrimoine-et-conservation",
  ],
  "Relations": [
    "/recherche", "/visualisations", "/comparateur", "/graphe-plante-molecule", "/graphe-terroir-plante-molecule",
    "/graphe-molecules-recettes", "/reseau-liaisons", "/flux-recettes", "/correlations", "/statistiques",
  ],
  "Projet et sources": [
    "/a-propos", "/manifeste", "/contribuer", "/methodologie/absorbe", "/methodes-analytiques",
    "/axes-recherche", "/programmes-recherche", "/protocoles", "/affirmations-et-preuves", "/bibliographie",
  ],
};

/** La phrase d'introduction de chaque rubrique (brief, étape 6, tableau « Les pages de rubrique »). */
const PHRASES_DU_BRIEF: Record<(typeof RUBRIQUES_PUBLIQUES)[number], string> = {
  "Découvrir": "Entrer dans PERFUMUM par un récit, une sensation, une image, un lieu ou un parfum connu.",
  "Plantes et terroirs": "Les plantes aromatiques, leurs variétés, leurs terroirs et leur conservation.",
  "Molécules": "Les molécules odorantes : catalogue, familles, synergies, biosynthèse et analyses.",
  "Matières et formules": "Ce qu'on tire des plantes et ce qu'on en compose : matières premières, extraction, recettes, accords et gammes.",
  "Traditions et patrimoine": "Les usages, les archives et ce qui a disparu ou menace de disparaître.",
  "Relations": "Chercher, comparer, relier et mesurer à travers les plantes, les molécules, les matières et les recettes.",
  "Projet et sources": "Le projet, sa méthode, la recherche en cours et les sources.",
};

const entreesDe = (groupe: Groupe) => groupe.sections.flatMap(section => section.items ?? []);

describe("le brief et le plan disent la même chose", () => {
  it("le tableau du brief reprend les 67 lignes « menu » du plan, rubrique par rubrique", () => {
    expect(auMenu).toHaveLength(67);
    for (const rubrique of RUBRIQUES_PUBLIQUES) {
      const duPlan = auMenu.filter(ligne => ligne.rubrique === rubrique).map(ligne => ligne.adresseCanonique);
      expect([...ORDRE_DU_BRIEF[rubrique]].sort(), rubrique).toEqual(duPlan.sort());
    }
  });
});

describe("navigationConfig.ts : sept groupes, un par rubrique", () => {
  it("garde les trois exports que lisent l'en-tête et les menus mobiles", () => {
    expect(Array.isArray(config.NAV_GROUPS)).toBe(true);
    expect(typeof config.getGroupSections).toBe("function");
    expect(typeof config.getAllNavItems).toBe("function");
    expect(config.getGroupSections("Molécules")).toBe(groupes.find(groupe => groupe.trigger === "Molécules")?.sections);
    expect(config.getAllNavItems()).toHaveLength(groupes.flatMap(entreesDe).length);
  });

  it("les sept rubriques publiques, dans l'ordre du plan", () => {
    expect(groupes.map(groupe => groupe.trigger)).toEqual([...RUBRIQUES_PUBLIQUES]);
  });

  it("le titre de chaque groupe mène à sa page de rubrique", () => {
    expect(groupes.map(groupe => groupe.href)).toEqual(RUBRIQUES_PUBLIQUES.map(nom => `/rubriques/${slugDeRubrique(nom)}`));
  });

  it("chaque groupe porte la phrase d'introduction de sa rubrique", () => {
    expect(Object.fromEntries(groupes.map(groupe => [groupe.trigger, groupe.description]))).toEqual(PHRASES_DU_BRIEF);
  });

  it("chaque adresse du menu est l'adresse canonique d'une ligne publique de sort « menu », dans sa rubrique", () => {
    const defauts: string[] = [];
    for (const groupe of groupes) {
      for (const entree of entreesDe(groupe)) {
        const ligne = parAdresse.get(entree.href);
        if (!ligne) defauts.push(`${groupe.trigger} : ${entree.href} n'est pas une ligne « menu » du plan`);
        else if (ligne.rubrique !== groupe.trigger) defauts.push(`${entree.href} est au groupe « ${groupe.trigger} », le plan dit « ${ligne.rubrique} »`);
      }
    }
    expect(defauts).toEqual([]);
  });

  it("et inversement : chaque ligne « menu » du plan est au menu, une fois", () => {
    const adresses = groupes.flatMap(entreesDe).map(entree => entree.href);
    expect([...adresses].sort()).toEqual(auMenu.map(ligne => ligne.adresseCanonique).sort());
  });

  it("le libellé d'une entrée est le titre du plan", () => {
    const ecarts = groupes
      .flatMap(entreesDe)
      .filter(entree => parAdresse.has(entree.href) && parAdresse.get(entree.href)?.titre !== entree.label)
      .map(entree => `${entree.href} : « ${entree.label} », le plan dit « ${parAdresse.get(entree.href)?.titre} »`);
    expect(ecarts).toEqual([]);
  });

  it("dans un groupe, les sections suivent le niveau de lecture : Découvrir, Approfondir, Données, Sources", () => {
    for (const groupe of groupes) {
      const attendues = SECTIONS.filter(({ niveau }) => ORDRE_DU_BRIEF[groupe.trigger as keyof typeof ORDRE_DU_BRIEF]?.some(adresse => parAdresse.get(adresse)?.niveau === niveau));
      expect(groupe.sections.map(section => section.title), groupe.trigger).toEqual(attendues.map(({ titre }) => titre));
    }
  });

  it("dans une section, les entrées sont celles de ce niveau, dans l'ordre du brief", () => {
    for (const groupe of groupes) {
      for (const section of groupe.sections) {
        const niveau = SECTIONS.find(({ titre }) => titre === section.title)?.niveau;
        const attendues = (ORDRE_DU_BRIEF[groupe.trigger as keyof typeof ORDRE_DU_BRIEF] ?? []).filter(adresse => parAdresse.get(adresse)?.niveau === niveau);
        expect((section.items ?? []).map(entree => entree.href), `${groupe.trigger}, ${section.title}`).toEqual(attendues);
      }
    }
  });

  it("aucune étiquette HUB, NEW ou ADMIN sur une entrée des sept groupes", () => {
    expect(groupes.flatMap(entreesDe).filter(entree => entree.badge !== undefined).map(entree => entree.href)).toEqual([]);
  });
});

describe("la porte de l'administration", () => {
  it("« Administration » mène à /admin et s'écrit à part, hors des sept groupes", () => {
    expect(porteDAdministration).toEqual({ href: "/admin", label: "Administration", badge: "ADMIN" });
    expect(groupes.flatMap(entreesDe).filter(entree => entree.href.startsWith("/admin")).map(entree => entree.href)).toEqual([]);
  });

  it("l'en-tête l'affiche dans le panneau du dernier groupe, et nulle part ailleurs", () => {
    const misesEnAvant = groupes.filter(groupe => groupe.featured !== undefined);
    expect(misesEnAvant.map(groupe => groupe.trigger)).toEqual(["Projet et sources"]);
    expect(misesEnAvant[0]?.featured).toBe(porteDAdministration);
  });

  it("le menu mobile l'affiche aussi", () => {
    expect(lire("client/src/components/MobileMenu.tsx")).toContain("ADMIN_ENTRY");
  });
});

describe("les lecteurs du menu", () => {
  it("l'en-tête lit navigationConfig, par MegaMenuOptimized", () => {
    expect(lire("client/src/components/layout/Header.tsx")).toContain("navigationConfig");
    expect(lire("client/src/components/MegaMenuOptimized.tsx")).toContain("NAV_GROUPS");
  });

  it("le menu mobile lit navigationConfig, sans liste écrite à part", () => {
    const menuMobile = lire("client/src/components/MobileMenu.tsx");
    expect(menuMobile).toContain("NAV_GROUPS");
    expect(menuMobile).not.toContain("mobileMenuSections: MenuSection[]");
  });

  it("dans l'en-tête et dans le menu mobile, le titre d'un groupe est un lien vers sa page de rubrique", () => {
    expect(lire("client/src/components/MegaMenuOptimized.tsx")).toMatch(/href=\{group\.href\}/);
    expect(lire("client/src/components/MobileMenu.tsx")).toMatch(/href=\{section\.groupHref\}/);
  });
});

/**
 * Lot E, étape 7 : le menu de l'en-tête s'affiche dès 1024 px. Sept titres
 * complets n'y tiennent pas : la barre porte un titre court, le panneau garde
 * le titre complet. Le garde-fou le mesure dans Chromium, à 1024 et à 1280 px.
 */
describe("l'en-tête dès 1024 px : un titre court dans la barre", () => {
  const TITRES_COURTS = ["Découvrir", "Plantes", "Molécules", "Matières", "Traditions", "Relations", "Projet"];
  const megaMenu = lire("client/src/components/MegaMenuOptimized.tsx");
  const entete = lire("client/src/components/layout/Header.tsx");

  it("chaque groupe a son titre court, qui commence son titre complet", () => {
    expect(groupes.map(groupe => groupe.court)).toEqual(TITRES_COURTS);
    for (const groupe of groupes) expect(groupe.trigger.startsWith(groupe.court ?? "\u0000"), groupe.trigger).toBe(true);
  });

  it("la barre affiche le titre court ; le bouton se nomme du titre complet, que le panneau affiche en tête", () => {
    expect(megaMenu).toMatch(/<span>\{group\.court\}<\/span>/);
    expect(megaMenu).toMatch(/aria-label=\{group\.trigger\}/);
    expect(megaMenu).toMatch(/data-titre-de-groupe>[\s\S]{0,240}\{group\.trigger\}/);
  });

  it("le menu s'affiche à partir de « lg » (1024 px), et le menu mobile se cache au même seuil", () => {
    expect(megaMenu).toMatch(/aria-label="Menu principal" className="hidden lg:flex/);
    // Plus aucun seuil à 1280 px dans l'en-tête : le bouton du menu mobile et la recherche réduite se cachent à 1024 px.
    expect(megaMenu).not.toMatch(/\bxl:/);
    expect(entete).not.toMatch(/\bxl:/);
    expect(entete).toMatch(/aria-label="Ouvrir le menu"/);
    expect(lire("client/src/components/MobileBottomNav.tsx")).toMatch(/className="lg:hidden fixed bottom-0/);
  });

  it("ailleurs, le titre complet reste : menu mobile, bloc de l'accueil, pages de rubrique", () => {
    expect(lire("client/src/components/MobileMenu.tsx")).not.toMatch(/\.court\b/);
    expect(lire("client/src/components/BlocRubriques.tsx")).not.toMatch(/\.court\b/);
  });
});
