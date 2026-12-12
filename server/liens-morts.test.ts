/**
 * Les liens morts relevés à l'étape 5 du lot E (étape 7, point b).
 *
 * Sept liens du site ne menaient nulle part, et une page ne lisait pas sa
 * sélection :
 *
 *   - `/terp-profiles/<id>` (quatre fois), `/tobacco-landraces/<id>`,
 *     `/ghost-variety/edit/<id>` : aucune route ne les sert ;
 *   - `ColombieLine` construisait `/recette/colombie-<n>`, qui tombe sur la
 *     fiche recette générale ; la fiche Colombie attend une clé
 *     (« colombie-i ») à `/gammes/colombie/recette/:id` ;
 *   - la page servie à `/comparaison-molecules-simple` cherchait `?ids=…`
 *     dans l'adresse de wouter, qui ne porte pas la requête.
 *
 * Ce test lit le client, sans base ni navigateur. Le garde-fou
 * (server/standalone-garde-fou.test.ts) ouvre ensuite la comparaison avec
 * une sélection et clique une recette de la gamme Colombie.
 *
 * Il ne dit rien des autres adresses sans page que le client écrit encore :
 * elles sont relevées dans docs/RAPPORT-LOT-E.md, étape 7.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { hardCodedAddresses, resolveAddress, routesDuSite } from "./test-support/client-routes";

const root = path.resolve(import.meta.dirname, "..");
const client = path.join(root, "client", "src");
const routes = routesDuSite(root);
const lire = (fichier: string) => fs.readFileSync(path.join(client, fichier), "utf8");

function fichiersDe(dossier: string): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersDe(chemin);
    return /\.tsx?$/.test(entree.name) && !/\.test\.tsx?$/.test(entree.name) ? [chemin] : [];
  });
}

/** Les adresses relevées à l'étape 5, qu'aucune route ne sert. */
const ADRESSES_MORTES = [/^\/terp-profiles\/(?!compare$)/, /^\/tobacco-landraces\//, /^\/ghost-variety\/edit\//, /^\/recette\/colombie-/];

describe("lot E, étape 7 : les liens morts relevés à l'étape 5", () => {
  it("plus aucune adresse du client ne vise une fiche qui n'existe pas", () => {
    const defauts: string[] = [];
    for (const fichier of fichiersDe(client)) {
      for (const { address, line } of hardCodedAddresses(fichier, fs.readFileSync(fichier, "utf8"))) {
        if (ADRESSES_MORTES.some(motif => motif.test(address))) defauts.push(`${path.relative(root, fichier)}:${line} ${address}`);
      }
    }
    expect(defauts).toEqual([]);
  });

  it("le comparateur de landraces mène à la fiche du landrace de tabac, par son nom", () => {
    const adresses = hardCodedAddresses("pages/LandraceComparator.tsx", lire("pages/LandraceComparator.tsx")).map(({ address }) => address);
    const fiche = adresses.find(adresse => adresse.startsWith("/landraces-tabac/"));
    expect(fiche, "aucun lien vers /landraces-tabac/<nom>").toBeDefined();
    expect(resolveAddress(fiche as string, routes)).toMatchObject({ ok: true, route: { path: "/landraces-tabac/:name" }, via: [] });
    // La fiche lit un nom, pas un numéro : le lien passe le nom, encodé.
    expect(lire("pages/LandraceComparator.tsx")).toContain("/landraces-tabac/${encodeURIComponent(landrace.name)}");
  });

  it.each(["pages/RecettesTL.tsx", "pages/RecetteDetail.tsx", "pages/RechercheGlobale.tsx"])(
    "%s : un profil terpénique mène à la liste des profils, la seule page qui les montre",
    fichier => {
      const adresses = hardCodedAddresses(fichier, lire(fichier)).map(({ address }) => address);
      expect(adresses).toContain("/san-andres/profils-terpeniques");
      expect(resolveAddress("/san-andres/profils-terpeniques", routes)).toMatchObject({ ok: true, via: [] });
    }
  );

  it("la liste des profils terpéniques ne propose plus une fiche qui n'existe pas", () => {
    const source = lire("pages/TerpProfiles.tsx");
    const adresses = hardCodedAddresses("pages/TerpProfiles.tsx", source).map(({ address }) => address);
    expect(adresses.filter(adresse => !resolveAddress(adresse, routes).ok)).toEqual([]);
  });

  it("la fiche d'une variété disparue ne propose plus une modification qui n'a pas de page", () => {
    const source = lire("pages/GhostVarietyDetail.tsx");
    const adresses = hardCodedAddresses("pages/GhostVarietyDetail.tsx", source).map(({ address }) => address);
    expect(adresses.filter(adresse => /\/(edit|modifier)\//.test(adresse) && !resolveAddress(adresse, routes).ok)).toEqual([]);
  });

  it("la comparaison simple lit sa sélection dans la requête, pas dans l'adresse de wouter", () => {
    const source = lire("pages/Compare.tsx");
    // `useLocation()` de wouter rend le chemin seul : `location.split("?")[1]` est toujours vide.
    expect(source).not.toMatch(/location\.split\(\s*['"]\?['"]\s*\)/);
    expect(source).toMatch(/useSearch\(\)/);
  });

  it("gamme Colombie : chaque recette de la liste mène à sa fiche, par sa clé", async () => {
    const liste = lire("pages/ColombieLine.tsx");
    const fiches = lire("pages/RecetteColombie.tsx");

    // Les huit recettes de la liste : numéro et nom.
    const recettes = [...liste.slice(liste.indexOf("const recipes = [")).matchAll(/id: (\d+),\s*name: '([^']+)'/g)].map(([, id, nom]) => ({ id: Number(id), nom }));
    expect(recettes).toHaveLength(8);
    // Les huit fiches : clé, numéro et nom.
    const parCle = new Map([...fiches.matchAll(/'(colombie-[a-z]+)': \{\s*id: (\d+),\s*name: '([^']+)'/g)].map(([, cle, id, nom]) => [cle, { id: Number(id), nom }]));
    expect(parCle.size).toBe(8);

    // Chemin calculé : le module arrive avec le correctif, et la vérification des types ne doit pas l'attendre.
    const module = ["..", "client", "src", "lib", "colombie"].join("/");
    const { cleDeRecetteColombie } = (await import(/* @vite-ignore */ module)) as { cleDeRecetteColombie: (nom: string) => string };
    for (const recette of recettes) {
      const cle = cleDeRecetteColombie(recette.nom);
      expect(parCle.get(cle), `${recette.nom} → ${cle}`).toEqual(recette);
    }

    const adresses = hardCodedAddresses("pages/ColombieLine.tsx", liste).map(({ address }) => address);
    const fiche = adresses.find(adresse => adresse.startsWith("/gammes/colombie/recette/"));
    expect(fiche, "aucun lien vers /gammes/colombie/recette/<clé>").toBeDefined();
    expect(resolveAddress(fiche as string, routes)).toMatchObject({ ok: true, route: { path: "/gammes/colombie/recette/:id" } });
    expect(liste).toContain("cleDeRecetteColombie(recipe.name)");
  });
});
