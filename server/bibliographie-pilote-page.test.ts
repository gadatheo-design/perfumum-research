/**
 * La page du pilote de la littérature reliée (lot L, étape 2), sans navigateur.
 *
 * Elle est servie à /admin/bibliographie/pilote, sous la garde de l'administration, inscrite
 * au plan du site, et le tableau de bord /admin y mène. Elle appelle les quatre procédures du pilote,
 * suit la progression d'un passage, dit quand une source est injoignable sans relancer l'appel,
 * propose les candidats et le contrôle des DOI en TSV, et dit d'où vient chaque candidat.
 * Le garde-fou (server/standalone-garde-fou.test.ts) l'ouvre dans Chromium, et
 * server/garde-admin.test.ts vérifie qu'elle se ferme sans session et à un compte ordinaire.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { isAdminAddress } from "@shared/adminAddress";
import { firstRouteFor, routesDuSite } from "./test-support/client-routes";
import { lirePlan } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const ADRESSE = "/admin/bibliographie/pilote";
const FICHIER = path.join(root, "client", "src", "pages", "admin", "BibliographiePilote.tsx");
const lire = () => fs.readFileSync(FICHIER, "utf8");

describe("la page du pilote", () => {
  it("est servie à son adresse, sous la garde de l'administration, par BibliographiePilote", () => {
    expect(isAdminAddress(ADRESSE)).toBe(true);
    const route = firstRouteFor(ADRESSE, routesDuSite(root));
    expect(route?.path).toBe(ADRESSE);
    expect(route?.redirectTo).toBeUndefined();
    const app = fs.readFileSync(path.join(root, "client", "src", "App.tsx"), "utf8");
    expect(app).toMatch(/<Route path="\/admin\/bibliographie\/pilote" component=\{BibliographiePilote\} \/>/);
    expect(app).toMatch(/const BibliographiePilote = React\.lazy\(\(\) => import\(['"]\.\/pages\/admin\/BibliographiePilote['"]\)\)/);
  });

  // Le menu d'administration a déjà ses dix entrées, le plus que le tableur admet par rubrique :
  // la page est une ligne « rubrique », et le tableau de bord /admin la donne dans sa section
  // « Bibliographie & Liaisons ».
  it("a sa ligne au plan du site, et le tableau de bord /admin y mène", () => {
    const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
    const ligne = lignes.find(l => l.route === ADRESSE);
    expect(ligne).toMatchObject({ rubrique: "admin", adresseCanonique: ADRESSE, sort: "rubrique", titre: "Pilote de la littérature reliée" });
    const tableauDeBord = fs.readFileSync(path.join(root, "client", "src", "pages", "Admin.tsx"), "utf8");
    expect(tableauDeBord).toMatch(/category: "Bibliographie & Liaisons", title: "Pilote de la littérature reliée",[^\n]*href: "\/admin\/bibliographie\/pilote"/);
  });

  it("appelle les quatre procédures du pilote et suit la progression", () => {
    const page = lire();
    for (const appel of [
      "trpc.bibliographyPilot.chercher.useQuery",
      "trpc.bibliographyPilot.lancer.useMutation",
      "trpc.bibliographyPilot.progression.useQuery",
      "trpc.bibliographyPilot.controlerLesDoi.useMutation",
    ]) {
      expect(page, appel).toContain(appel);
    }
    expect(page).toMatch(/refetchInterval/);
  });

  it("dit qu'une source est injoignable, sans relancer l'appel", () => {
    const page = lire();
    expect(page).toContain("isSourceUnavailableError");
    expect(page).toMatch(/retry: false/);
  });

  it("propose les candidats et le contrôle des DOI en TSV, et dit d'où vient chaque candidat", () => {
    const page = lire();
    expect(page).toContain("Télécharger les candidats (TSV)");
    expect(page).toContain("Télécharger le contrôle (TSV)");
    expect(page).toContain("text/tab-separated-values");
    // Règle 8 : donnée déjà en base, ou candidat d'une source externe, à relire.
    expect(page).toMatch(/déjà en base/);
    expect(page).toMatch(/à relire/);
    expect(page).toMatch(/suggestion/);
    // Aucune entrée vide dans une liste déroulante (Radix la refuse).
    expect(page).not.toMatch(/<SelectItem value="">/);
  });
});
