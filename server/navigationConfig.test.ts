/**
 * navigationConfig.test.ts
 * Valide la cohérence et l'intégrité de la configuration de navigation partagée.
 */
import { describe, it, expect } from "vitest";
import { readFileSync } from "fs";
import { resolve } from "path";
import { getAllNavItems } from "../client/src/config/navigationConfig";

// Lire le fichier navigationConfig.ts comme texte pour valider sa structure
const configPath = resolve(__dirname, "../client/src/config/navigationConfig.ts");
const configContent = readFileSync(configPath, "utf-8");

describe("navigationConfig.ts — intégrité structurelle", () => {
  it("le fichier existe et est non vide", () => {
    expect(configContent.length).toBeGreaterThan(100);
  });

  it("exporte NAV_GROUPS", () => {
    expect(configContent).toContain("export const NAV_GROUPS");
  });

  it("exporte getGroupSections", () => {
    expect(configContent).toContain("export function getGroupSections");
  });

  it("exporte getAllNavItems", () => {
    expect(configContent).toContain("export function getAllNavItems");
  });

  it("contient les 4 triggers principaux", () => {
    const triggers = ["Atelier", "Atlas", "Bibliothèque", "Projet"];
    for (const trigger of triggers) {
      expect(configContent).toContain(`trigger: "${trigger}"`);
    }
  });

  it("contient les catalogues principaux", () => {
    const essentials = ["/molecules", "/recettes", "/terroirs"];
    for (const href of essentials) {
      expect(configContent).toContain(`"${href}"`);
    }
  });

  it("contient les sections Botanique & Patrimoine", () => {
    expect(configContent).toContain("/phylogenetique");
    expect(configContent).toContain("/genealogy");
    expect(configContent).toContain("/osmotheque");
  });

  it("contient les sections Tabac & Cannabis", () => {
    expect(configContent).toContain("/tabacs-niche");
    expect(configContent).toContain("/chemotypes");
  });

  // Lot E, étape 4 : les pages de sourcing portent des données de fournisseurs (prix, contacts) ;
  // elles sont passées sous /admin et ne sont plus au menu public (server/administration.test.ts).
  it("ne contient plus les sections Sourcing", () => {
    const adresses = getAllNavItems().map(item => item.href);
    expect(adresses.filter(href => /sourcing/.test(href))).toEqual([]);
  });

  it("contient les sections Réseaux & Graphes", () => {
    expect(configContent).toContain("/reseau-liaisons");
    expect(configContent).toContain("/correlations");
    expect(configContent).toContain("/visualisations");
  });

  it("contient ABSORBE X", () => {
    expect(configContent).toContain("/absorbe-x");
  });

  it("contient la Tabacothèque avancée", () => {
    expect(configContent).toContain("/genes-tps"); // /tps-genes jusqu'à l'étape 5 du lot E
    expect(configContent).toContain("/gcms-chromatograms");
    expect(configContent).toContain("/ms-spectra");
  });

  // Lot E, étape 4 : le tableau de complétude est au menu d'administration (client/src/config/adminMenu.ts).
  // Du côté public, seul le tableau de bord reste, dans Projet.
  it("ne garde de l'administration que le tableau de bord, dans Projet", () => {
    const admin = getAllNavItems().filter(item => item.href === "/admin" || item.href.startsWith("/admin/"));
    expect(admin.map(item => item.href)).toEqual(["/admin"]);
    expect(admin[0]?.group).toBe("Projet");
  });

  it("les URLs de méthode ABSORBE sont correctes (pas /methodologie/echelle ni /methodologie/gcms)", () => {
    // Vérifier que les anciennes URLs incorrectes ne sont pas présentes
    expect(configContent).not.toContain('href: "/methodologie/echelle"');
    expect(configContent).not.toContain('href: "/methodologie/gcms"');
    // Vérifier que les bonnes URLs sont présentes
    expect(configContent).toContain("/methodologie/echelle-absorbe");
    expect(configContent).toContain("/methodologie/gc-ms");
  });

  // /outils/export-bibliographique jusqu'à l'étape 5 du lot E.
  it("l'export bibliographique pointe vers /bibliographie/export", () => {
    expect(configContent).toContain('href: "/bibliographie/export"');
    expect(configContent).not.toContain('href: "/outils/export-bibliographique"');
    expect(configContent).not.toContain('href: "/export-bibliographique"');
  });

  // Lot E, étape 1 : l'entrée visait /traditions-olfactives, sans route, et le
  // lot E0 l'avait mise en commentaire. La page existait, à /civilisations ;
  // l'étape 5 lui donne l'adresse /traditions-olfactives.
  it("l'entrée « Traditions olfactives » mène à la page des civilisations", () => {
    const entree = getAllNavItems().find(item => /^traditions olfactives$/i.test(item.label));
    expect(entree?.href).toBe("/traditions-olfactives");
  });

  it("Header.tsx référence navigationConfig", () => {
    const headerPath = resolve(__dirname, "../client/src/components/layout/Header.tsx");
    const headerContent = readFileSync(headerPath, "utf-8");
    expect(headerContent).toContain("navigationConfig");
  });

  it("MobileMenu.tsx importe depuis navigationConfig", () => {
    const mobilePath = resolve(__dirname, "../client/src/components/MobileMenu.tsx");
    const mobileContent = readFileSync(mobilePath, "utf-8");
    expect(mobileContent).toContain("navigationConfig");
    expect(mobileContent).toContain("NAV_GROUPS");
    // Ne doit plus contenir de données hardcodées
    expect(mobileContent).not.toContain("mobileMenuSections: MenuSection[]");
  });
});
