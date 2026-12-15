/**
 * Finitions du lot L3 (15.12), petites corrections, sans base :
 * - les couleurs des axes : une palette pour tous les axes (AX11 et AX12 prenaient la couleur
 *   par défaut), la même d'une page à l'autre ;
 * - .env.docker.example : l'image publiée s'appelle perfumum-research (le nom du dépôt) ;
 * - au démarrage en mode autonome, l'absence d'OAUTH_SERVER_URL est une information, pas une
 *   erreur.
 * Les corrections qui demandent une base sont dans server/finitions-l3-base.test.ts.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COULEUR_AXE_PAR_DEFAUT, couleurAxe } from "../shared/couleursAxes";
import { messageOAuthAuDemarrage } from "./_core/sdk";

const lire = (fichier: string) => readFileSync(path.resolve(import.meta.dirname, "..", fichier), "utf8");

describe("couleurs des axes", () => {
  it("AX1 à AX6 gardent leur couleur", () => {
    expect(["AX1", "AX2", "AX3", "AX4", "AX5", "AX6"].map(couleurAxe)).toEqual(["#4CAF50", "#2196F3", "#FF9800", "#9C27B0", "#00BCD4", "#795548"]);
  });

  it("AX1 à AX12 ont chacun leur couleur, aucune n'est la couleur par défaut", () => {
    const codes = Array.from({ length: 12 }, (_, i) => `AX${i + 1}`);
    const couleurs = codes.map(couleurAxe);
    expect(new Set(couleurs).size).toBe(12);
    expect(couleurs).not.toContain(COULEUR_AXE_PAR_DEFAUT);
    for (const c of couleurs) expect(c).toMatch(/^#[0-9A-F]{6}$/);
  });

  it("un axe inconnu reçoit toujours la même couleur de la palette", () => {
    expect(couleurAxe("AX27")).toBe(couleurAxe("AX27"));
    expect(couleurAxe("AX27")).not.toBe(COULEUR_AXE_PAR_DEFAUT);
    expect(couleurAxe("ax11")).toBe(couleurAxe("AX11"));
    expect(couleurAxe("")).toBe(COULEUR_AXE_PAR_DEFAUT);
    expect(couleurAxe(null)).toBe(COULEUR_AXE_PAR_DEFAUT);
  });

  it.each(["client/src/pages/BibliographiePage.tsx", "client/src/pages/ReseauAxes.tsx"])("%s lit la palette, n'écrit aucune couleur d'axe", fichier => {
    const source = lire(fichier);
    expect(source).toMatch(/couleurAxe\(/);
    for (const hex of ["#4CAF50", "#2196F3", "#FF9800", "#9C27B0", "#00BCD4", "#795548", "'#888'"]) expect(source).not.toContain(hex);
    expect(source).not.toMatch(/bgColor/);
  });
});

describe(".env.docker.example", () => {
  it("l'image publiée porte le nom du dépôt, perfumum-research", () => {
    const ligne = lire(".env.docker.example").split("\n").find(l => l.includes("ghcr.io/"));
    expect(ligne).toBe("#   APP_IMAGE=ghcr.io/gadatheo-design/perfumum-research:latest");
  });
});

describe("OAuth au démarrage", () => {
  it("en mode autonome avec la connexion locale : une ligne d'information, pas une erreur", () => {
    const m = messageOAuthAuDemarrage({ oAuthServerUrl: "", autonome: true, connexionLocale: true });
    expect(m?.niveau).toBe("info");
    expect(m?.texte).not.toMatch(/ERROR/);
    expect(m?.texte).toMatch(/connexion locale active/);
  });

  it("en mode autonome sans connexion locale : une information aussi", () => {
    expect(messageOAuthAuDemarrage({ oAuthServerUrl: "", autonome: true, connexionLocale: false })?.niveau).toBe("info");
  });

  it("en mode Manus sans OAUTH_SERVER_URL : l'erreur reste", () => {
    const m = messageOAuthAuDemarrage({ oAuthServerUrl: "", autonome: false, connexionLocale: false });
    expect(m?.niveau).toBe("error");
    expect(m?.texte).toMatch(/OAUTH_SERVER_URL is not configured/);
  });

  it("avec OAUTH_SERVER_URL : rien à signaler", () => {
    expect(messageOAuthAuDemarrage({ oAuthServerUrl: "https://oauth.example", autonome: false, connexionLocale: false })).toBeNull();
  });
});
