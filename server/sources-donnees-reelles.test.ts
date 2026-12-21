/**
 * Lot L2 : le paquet de Ted contient ses notes ; il n'entre jamais dans le
 * dépôt, qui est public. Ted le téléverse dans l'administration du site.
 *
 * - aucun fichier suivi par git, hors code et documentation, ne porte le
 *   format « perfumum-lot-notion/1 » ni une clé du corpus de Ted ;
 * - le paquet synthétique des tests n'a que des valeurs inventées (DOI du
 *   préfixe d'exemple 10.5555, identifiants « l2test-… ») ;
 * - .gitignore écarte les noms qu'un paquet téléchargé porterait.
 */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { paquetSynthetique } from "./test-support/sources/paquet-synthetique";

const racine = path.resolve(__dirname, "..");
const suivis = execFileSync("git", ["ls-files", "-z"], { cwd: racine, encoding: "utf8" }).split("\0").filter(Boolean);

/** Seuls du code et de la documentation peuvent nommer le format. */
const PERMIS = /\.(ts|tsx|mjs|md)$/;

describe("aucune donnée réelle des sources de Ted dans le dépôt", () => {
  it("aucun fichier de données ne porte le format du paquet ni une clé du corpus", () => {
    const fautifs: string[] = [];
    for (const f of suivis) {
      if (PERMIS.test(f)) continue;
      const chemin = path.join(racine, f);
      let stat: fs.Stats;
      try {
        stat = fs.statSync(chemin);
      } catch {
        continue;
      }
      if (!stat.isFile() || stat.size > 50_000_000) continue;
      const texte = fs.readFileSync(chemin).toString("latin1");
      if (texte.includes("perfumum-lot-notion") || /corpus-v0\.1#/.test(texte)) fautifs.push(f);
    }
    expect(fautifs).toEqual([]);
  });

  it("dans le code, une clé du corpus n'est qu'une clé de test", () => {
    const fautifs: string[] = [];
    for (const f of suivis.filter(f => /\.(ts|tsx|mjs)$/.test(f))) {
      const texte = fs.readFileSync(path.join(racine, f), "utf8");
      for (const m of texte.matchAll(/corpus-v0\.1#([A-Za-z0-9${}_-]*)/g)) {
        if (!/^(T\d*|\$\{[^}]*\}.*|)$/.test(m[1])) fautifs.push(`${f} : ${m[0]}`);
      }
    }
    expect(fautifs).toEqual([]);
  });

  it("le paquet synthétique n'a que des valeurs inventées", () => {
    const p = paquetSynthetique();
    for (const e of p.entrees) if (e.doi) expect(e.doi.toLowerCase()).toContain("10.5555/");
    for (const d of p.documents) expect(d.notion_id).toMatch(/^l2test-/);
    for (const e of p.enonces) expect(e.cle).toMatch(/^corpus-v0\.1#T\d+$/);
  });

  it(".gitignore écarte un paquet téléchargé", () => {
    const ignore = fs.readFileSync(path.join(racine, ".gitignore"), "utf8");
    expect(ignore).toMatch(/^\*lot-notion\*\.json$/m);
    expect(ignore).toMatch(/^paquets-ted\/$/m);
    // Lot N4d : notion/lot-n4d/paquet-n4d-2026-12-21.json, le nom du paquet de Ted.
    expect(ignore).toMatch(/^paquet-n4\*\.json$/m);
    expect(ignore).toMatch(/^notion\/lot-n4\*\/$/m);
  });
});
