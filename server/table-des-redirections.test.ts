/**
 * L'adresse où mène une redirection (lot E, étape 3) : paramètres, chaîne de
 * requête et ancre sont gardés. Le garde-fou rejoue ces cas dans Chromium,
 * avec l'entrée d'historique (server/standalone-garde-fou.test.ts).
 *
 * Ce test vit sous server/ parce que `pnpm test` ne lance que les tests de ce
 * dossier ; il ne demande ni base ni navigateur.
 */
import { describe, expect, it } from "vitest";
import { REDIRECTIONS, adresseRedirigee } from "../client/src/lib/redirections";

const adresse = (pathname: string, search = "", hash = "") => ({ pathname, search, hash });

describe("adresseRedirigee", () => {
  it("une adresse fixe mène à sa cible", () => {
    expect(adresseRedirigee({ de: "/plants", vers: "/plantes" }, adresse("/plants"))).toBe("/plantes");
  });

  it("le paramètre de l'adresse est repris, tel qu'il est écrit", () => {
    const fiche = { de: "/plants/:id", vers: "/plantes/:id" };
    expect(adresseRedirigee(fiche, adresse("/plants/12"))).toBe("/plantes/12");
    expect(adresseRedirigee(fiche, adresse("/plants/rosa%20damascena"))).toBe("/plantes/rosa%20damascena");
    // Une barre finale ne décale pas les segments.
    expect(adresseRedirigee(fiche, adresse("/plants/12/"))).toBe("/plantes/12");
  });

  it("plusieurs paramètres vont chacun à sa place, par leur nom", () => {
    const ligne = { de: "/a/:genre/b/:espece", vers: "/c/:espece/:genre" };
    expect(adresseRedirigee(ligne, adresse("/a/nicotiana/b/rustica"))).toBe("/c/rustica/nicotiana");
  });

  it("la chaîne de requête et l'ancre sont gardées, sans réécriture", () => {
    const fiche = { de: "/molecule/:id", vers: "/molecules/:id" };
    expect(adresseRedirigee(fiche, adresse("/molecule/7", "?onglet=plantes&q=a%20b", "#sources"))).toBe("/molecules/7?onglet=plantes&q=a%20b#sources");
    expect(adresseRedirigee({ de: "/plants", vers: "/plantes" }, adresse("/plants", "", "#carte"))).toBe("/plantes#carte");
  });

  it("une redirection vers un onglet l'ajoute à la requête, et l'emporte sur un onglet déjà demandé", () => {
    const accords = { de: "/accords", vers: "/recettes?tab=accords" };
    expect(adresseRedirigee(accords, adresse("/accords"))).toBe("/recettes?tab=accords");
    expect(adresseRedirigee(accords, adresse("/accords", "?famille=boise", "#liste"))).toBe("/recettes?famille=boise&tab=accords#liste");
    expect(adresseRedirigee(accords, adresse("/accords", "?tab=formules"))).toBe("/recettes?tab=accords");
  });

  it("une page à onglets qui change d'adresse garde l'onglet demandé", () => {
    expect(adresseRedirigee({ de: "/gammes-hub", vers: "/gammes" }, adresse("/gammes-hub", "?tab=volcanique"))).toBe("/gammes?tab=volcanique");
  });
});

describe("la table", () => {
  it("deux groupes : les adresses fixes, puis les adresses à paramètre", () => {
    expect(REDIRECTIONS.fixes.length).toBeGreaterThan(50);
    expect(REDIRECTIONS.fixes.filter(ligne => ligne.de.includes("/:"))).toEqual([]);
    expect(REDIRECTIONS.aParametre.length).toBeGreaterThan(0);
    expect(REDIRECTIONS.aParametre.filter(ligne => !ligne.de.includes("/:"))).toEqual([]);
  });
});
