/**
 * Les pages de rubrique et le bloc de l'accueil (lot E, étape 6).
 *
 * Une page de rubrique liste les lignes de sort « menu » et « rubrique » de
 * sa rubrique, telles que le plan les donne. Le client ne lit pas le tableur :
 * `pnpm rubriques` (tools/rubriques.ts) en tire
 * `client/src/config/rubriques.json`, et un seul composant, servi à
 * `/rubriques/:nom`, lit ce fichier. Ce test veille sur le fichier, la route
 * et les deux composants ; le garde-fou (server/standalone-garde-fou.test.ts)
 * ouvre les sept pages dans Chromium et compare ce qu'elles listent au plan.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { RUBRIQUES_PATH, rubriquesAttendues, slugDeRubrique } from "../tools/rubriques";
import { firstRouteFor, routesDuSite } from "./test-support/client-routes";
import { RUBRIQUES_PUBLIQUES, lirePlan } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const existe = (fichier: string) => fs.existsSync(path.join(root, fichier));
const lire = (fichier: string) => (existe(fichier) ? fs.readFileSync(path.join(root, fichier), "utf8") : "(fichier absent)");

const { lignes } = lirePlan(lire("docs/plan-du-site.tsv"));
const attendues = rubriquesAttendues(root);

describe("client/src/config/rubriques.json, tiré du plan", () => {
  it("sept rubriques, dans l'ordre du plan, chacune avec son adresse", () => {
    expect(attendues.erreurs).toEqual([]);
    expect(attendues.rubriques.map(({ nom }) => nom)).toEqual([...RUBRIQUES_PUBLIQUES]);
    expect(attendues.rubriques.map(({ slug }) => slug)).toEqual([
      "decouvrir",
      "plantes-et-terroirs",
      "molecules",
      "matieres-et-formules",
      "traditions-et-patrimoine",
      "relations",
      "projet-et-sources",
    ]);
    expect(slugDeRubrique("Découvrir")).toBe("decouvrir");
  });

  it("chaque rubrique liste ses lignes « menu » et « rubrique », et elles seules", () => {
    for (const rubrique of attendues.rubriques) {
      const duPlan = lignes
        .filter(ligne => ligne.rubrique === rubrique.nom && (ligne.sort === "menu" || ligne.sort === "rubrique"))
        .map(ligne => ({ adresse: ligne.adresseCanonique, titre: ligne.titre, niveau: ligne.niveau, sort: ligne.sort }));
      expect(rubrique.pages, rubrique.nom).toEqual(duPlan);
    }
    // Une ligne hors du menu, redirigée ou d'administration n'est listée nulle part.
    const listees = new Set(attendues.rubriques.flatMap(({ pages }) => pages.map(page => page.adresse)));
    expect(lignes.filter(ligne => ligne.sort !== "menu" && ligne.sort !== "rubrique" && ligne.sort !== "rediriger" && listees.has(ligne.adresseCanonique)).map(ligne => ligne.route)).toEqual([]);
  });

  it("aucune adresse listée ne porte de paramètre : chacune peut être un lien", () => {
    expect(attendues.rubriques.flatMap(({ pages }) => pages).filter(page => page.adresse.includes(":")).map(page => page.adresse)).toEqual([]);
  });

  it("le fichier versionné est celui que « pnpm rubriques » produit à partir du plan", () => {
    expect(lire(RUBRIQUES_PATH)).toBe(attendues.texte);
  });
});

describe("la page de rubrique", () => {
  const routes = routesDuSite(root);

  it("un seul composant, servi à /rubriques/:nom", () => {
    const servies = routes.filter(route => route.path.startsWith("/rubriques"));
    expect(servies.map(route => ({ adresse: route.path, composant: route.component }))).toEqual([{ adresse: "/rubriques/:nom", composant: "Rubrique" }]);
    for (const { slug } of attendues.rubriques) {
      expect(firstRouteFor(`/rubriques/${slug}`, routes)?.component, slug).toBe("Rubrique");
    }
  });

  it("il lit le fichier tiré du plan et le menu, sans liste ni compte écrits à la main", () => {
    const source = lire("client/src/pages/Rubrique.tsx");
    expect(source).toContain("@/config/rubriques.json");
    expect(source).toContain("@/config/navigationConfig");
    // Aucune adresse de page n'y est écrite : elles viennent toutes du fichier.
    expect(source.match(/["'`]\/(?!rubriques\/|["'`])[a-z][^"'`]*["'`]/g) ?? []).toEqual([]);
    // Aucun nombre à deux chiffres ou plus hors des classes de mise en forme : la page compte ce qu'elle liste.
    const sansClasses = source.replace(/className=(?:"[^"]*"|\{[^}]*\})/g, "").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
    expect(sansClasses.match(/\b\d{2,}\b/g) ?? []).toEqual([]);
  });
});

describe("l'accueil", () => {
  it("porte un bloc de liens vers les pages de rubrique, tiré du menu", () => {
    const bloc = lire("client/src/components/BlocRubriques.tsx");
    expect(bloc).toContain("NAV_GROUPS");
    expect(bloc).toMatch(/href=\{groupe\.href\}/);
    expect(lire("client/src/pages/Home.tsx")).toMatch(/<BlocRubriques\s*\/>/);
  });
});

// Garde-fou 9 du brief : le menu est dans les scripts du site. Si le service worker les servait
// depuis son cache, un visiteur garderait l'ancien menu après un déploiement.
describe("le service worker", () => {
  it("prend d'abord le réseau pour une page, un script ou une feuille de style : en ligne, il ne sert pas un ancien menu", () => {
    const source = lire("client/public/sw.js");
    const debut = source.indexOf("request.mode === 'navigate' ||");
    expect(debut).toBeGreaterThan(-1);
    const strategie = source.slice(debut, source.indexOf("isCacheValid(cachedResponse)", debut));
    expect(strategie).toContain("url.pathname.endsWith('.js')");
    const reseau = strategie.indexOf("fetch(request)");
    const cache = strategie.indexOf("caches.match(request)");
    expect(reseau).toBeGreaterThan(-1);
    expect(cache).toBeGreaterThan(reseau);
    // Le cache ne sert qu'en secours, dans le « catch » de l'appel au réseau.
    expect(strategie.slice(reseau, cache)).toContain(".catch(");
  });
});
