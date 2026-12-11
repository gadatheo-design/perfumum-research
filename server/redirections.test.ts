/**
 * Les anciennes adresses des hubs « gammes » et « outils » : ce que le site
 * en fait vraiment (lot E, étape 7, point h).
 *
 * Ce fichier comparait des listes écrites dans le test à elles-mêmes : il ne
 * lisait ni `App.tsx` ni la table des redirections, et restait vert quoi que
 * fasse le site. Il affirmait `/gammes` → `/gammes-hub` et `/outils` →
 * `/outils-hub` ; c'est l'inverse depuis l'étape 3 du lot E, et `/calculateur`,
 * `/synergies` et `/visualisations` sont des pages depuis le lot E0.
 *
 * Il lit maintenant la table (`client/src/config/redirections.json`) et les
 * routes de `App.tsx`, pour les mêmes adresses. La règle générale (toute
 * redirection du plan est dans la table et mène à une page en un saut) est
 * dans `server/plan-du-site.test.ts` ; le garde-fou suit chaque redirection
 * dans Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { firstRouteFor, pathOf, readRedirectTable, resolveAddress, routesDuSite } from "./test-support/client-routes";

const root = path.resolve(import.meta.dirname, "..");
const routes = routesDuSite(root);
const table = readRedirectTable(root);
const lignes = [...table.fixes, ...table.aParametre];
const versDe = (adresse: string) => lignes.find(ligne => ligne.de === adresse)?.vers;

/** Les anciennes adresses qui redirigent, et où : chaque paire est une ligne de la table. */
const REDIRIGEES: [de: string, vers: string][] = [
  ["/gammes-hub", "/gammes"],
  ["/outils-hub", "/outils"],
  ["/gammes/petrichor", "/gammes?tab=petrichor"],
  ["/gammes/volcanique", "/gammes?tab=volcanique"],
  ["/gammes/glaciaire", "/gammes?tab=glaciaire"],
  ["/gammes/biolab", "/gammes?tab=bio-lab"],
  ["/gammes/mossi", "/gammes?tab=mossi"],
];

/** Les adresses que l'ancien test disait redirigées, ou gardées, et qui sont des pages. */
const PAGES = [
  "/gammes",
  "/outils",
  "/calculateur",
  "/synergies",
  "/visualisations",
  "/gammes/signatures",
  "/gammes/pheromones",
  "/gammes/raretes",
];

/**
 * Trois adresses de l'ancien test que le site ne connaît pas : ni route, ni
 * ligne du plan. L'onglet « Bio-Lab » s'atteint par `/gammes/biolab`, sans
 * trait d'union. Relevé dans le rapport du lot E ; le jour où l'une d'elles
 * reçoit une route, elle quitte cette liste.
 */
const SANS_ROUTE = ["/gammes/bio-lab", "/formulation", "/outils/calculateur"];

describe("anciennes adresses des hubs : la table des redirections", () => {
  it.each(REDIRIGEES)("%s redirige vers %s, en un saut, vers une page servie", (de, vers) => {
    expect(versDe(de), `${de} n'est pas dans la table`).toBe(vers);
    // App.tsx déroule la table : la première route qui répond à l'adresse est cette redirection.
    expect(firstRouteFor(de, routes)?.redirectTo).toBe(vers);
    const suite = resolveAddress(de, routes);
    expect(suite.ok, suite.ok ? "" : suite.reason).toBe(true);
    expect(suite.via).toEqual([vers]);
    if (suite.ok) expect(suite.route.path).toBe(pathOf(vers));
  });

  it.each(PAGES)("%s est une page, pas une redirection", adresse => {
    expect(versDe(adresse), `${adresse} est dans la table des redirections`).toBeUndefined();
    const suite = resolveAddress(adresse, routes);
    expect(suite.ok, suite.ok ? "" : suite.reason).toBe(true);
    expect(suite.via).toEqual([]);
    if (suite.ok) expect(suite.route.path).toBe(adresse);
  });

  it("aucune redirection ne mène à un ancien hub", () => {
    const versUnHub = lignes.filter(ligne => ["/gammes-hub", "/outils-hub"].includes(pathOf(ligne.vers)));
    expect(versUnHub).toEqual([]);
  });

  it("l'onglet d'une gamme redirigée existe dans la page des gammes", () => {
    const page = fs.readFileSync(path.join(root, "client", "src", "pages", "GammesHub.tsx"), "utf8");
    // La page lit l'onglet dans la requête (`?tab=…`), avec useSearch.
    expect(page).toMatch(/useSearch\(\)/);
    expect(page).toMatch(/searchParams\.get\("tab"\)/);
    const onglets = REDIRIGEES.map(([, vers]) => new URLSearchParams(vers.split("?")[1] ?? "").get("tab")).filter((onglet): onglet is string => onglet !== null);
    expect(onglets).toHaveLength(5);
    for (const onglet of onglets) {
      expect(page, `onglet « ${onglet} » absent de GammesHub.tsx`).toContain(`<TabsContent value="${onglet}"`);
    }
  });

  it.each(SANS_ROUTE)("%s n'a pas de route (relevé, hors périmètre)", adresse => {
    expect(versDe(adresse)).toBeUndefined();
    expect(resolveAddress(adresse, routes).ok).toBe(false);
  });
});
