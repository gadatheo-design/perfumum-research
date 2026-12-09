/**
 * Après la connexion, on ne quitte pas le site (lot D0, correctif du 09.12).
 *
 * `/connexion?next=…` (`/login` jusqu'à l'étape 5 du lot E) ramène le visiteur à la page qu'il demandait. Le paramètre
 * vient de l'adresse : n'importe qui peut l'écrire dans un lien. Il ne doit
 * donc mener qu'à un chemin du même site ; tout le reste ramène à l'accueil.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { safeNextPath } from "@shared/safeNextPath";

const SITE = "https://perfumum.exemple.test";

/** Où le navigateur irait vraiment, depuis une page du site. */
function destination(next: string | null): URL {
  return new URL(safeNextPath(next), `${SITE}/connexion`);
}

describe("paramètre next de la page de connexion", () => {
  it("garde un chemin du même site, avec sa requête et son ancre", () => {
    for (const next of [
      "/admin",
      "/admin/molecules/3?tab=liens",
      "/inventory-dashboard",
      "/recherche?q=rose%20de%20mai&page=2",
      "/plantes/12#echantillons",
      "/admin/import?source=https://exemple.test/fichier.csv",
    ]) {
      expect(safeNextPath(next), next).toBe(next);
      expect(destination(next).origin, next).toBe(SITE);
    }
  });

  it("ramène à l'accueil quand le paramètre est absent ou vide", () => {
    expect(safeNextPath(null)).toBe("/");
    expect(safeNextPath(undefined)).toBe("/");
    expect(safeNextPath("")).toBe("/");
  });

  it("refuse une adresse absolue", () => {
    for (const next of [
      "https://exemple.test/",
      "http://exemple.test/admin",
      "HTTPS://exemple.test",
      "javascript:alert(1)",
      "data:text/html,<p>x</p>",
      "mailto:quelquun@exemple.test",
      "exemple.test/admin",
      "admin",
    ]) {
      expect(safeNextPath(next), next).toBe("/");
    }
  });

  it("refuse « // » : une adresse sans protocole mène à un autre site", () => {
    for (const next of ["//exemple.test", "//exemple.test/admin", "///exemple.test", "//", "/admin//exemple.test/../.."]) {
      expect(destination(next).origin, next).toBe(SITE);
    }
    expect(safeNextPath("//exemple.test")).toBe("/");
    expect(safeNextPath("///exemple.test")).toBe("/");
  });

  it("refuse « /\\ » : le navigateur lit la barre inverse comme une barre", () => {
    for (const next of ["/\\exemple.test", "/\\/exemple.test", "\\\\exemple.test", "/admin\\..\\..\\\\exemple.test", "/\\"]) {
      expect(safeNextPath(next), JSON.stringify(next)).toBe("/");
    }
  });

  it("refuse les caractères que le navigateur retire avant de lire l'adresse", () => {
    // Tabulations et retours à la ligne sont ôtés : « /\t/exemple.test » devient « //exemple.test ».
    for (const next of ["/\t/exemple.test", "/\n/exemple.test", "/\r/exemple.test", " //exemple.test", "/admin\u0000", "\t/admin"]) {
      expect(safeNextPath(next), JSON.stringify(next)).toBe("/");
    }
  });

  it("refuse une adresse encodée qui redeviendrait « // » une fois décodée par la page", () => {
    // URLSearchParams a déjà décodé le paramètre une fois ; la fonction ne décode pas une seconde fois.
    expect(safeNextPath("/%2F%2Fexemple.test")).toBe("/%2F%2Fexemple.test");
    expect(destination("/%2F%2Fexemple.test").origin).toBe(SITE);
  });

  it("la page de connexion passe par cette fonction, et par elle seule", () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, "..", "client", "src", "pages", "Login.tsx"), "utf8");
    expect(source).toContain("safeNextPath(");
    // Aucune autre affectation de l'adresse à partir du paramètre.
    const assignments = source.match(/window\.location\.(href\s*=|assign\(|replace\()[^;\n]*/g) ?? [];
    expect(assignments.length).toBeGreaterThan(0);
    for (const assignment of assignments) expect(assignment).toContain("safeNextPath(");
  });
});
