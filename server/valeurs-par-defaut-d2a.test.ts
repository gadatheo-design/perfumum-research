/**
 * Lot D2a, point 2 : une volatilité, une intensité, une complexité ou une masse absente n'est ni 50, ni 0.
 *
 * Avant le lot, la page de comparaison traçait 50 pour toute valeur absente, et `p5data` rendait une
 * masse de 0. Le code de l'écran est lu : aucun de ces champs n'y reçoit de valeur de remplacement.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const RACINE = process.cwd();
function fichiers(dossier: string): string[] {
  return readdirSync(join(RACINE, dossier), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === "node_modules" ? [] : fichiers(`${dossier}/${e.name}`)) : /\.(ts|tsx)$/.test(e.name) && !/\.(test|cas)\.ts$/.test(e.name) ? [`${dossier}/${e.name}`] : []
  );
}

/** Une propriété physique d'une molécule, puis une valeur de remplacement chiffrée. */
const REMPLACEE = /\b(volatility|molecularWeight|molecular_weight|mol(?:ecule)?\d?\??\.(?:intensity|complexity|volatility))\s*(?:\|\||\?\?)\s*\d/;
/** Hors de tout écran et de toute route : relevé au rapport, non corrigé. */
const EXCEPTIONS = new Set(["server/enrich.ts"]);

describe("lot D2a : aucune valeur par défaut à la place d'une propriété absente", () => {
  it("ni 50, ni 0 dans le client et le serveur", () => {
    const trouves = [...fichiers("client/src"), ...fichiers("server")]
      .filter(f => !EXCEPTIONS.has(f))
      .flatMap(f => readFileSync(join(RACINE, f), "utf8").split("\n").flatMap((l, i) => (REMPLACEE.test(l) ? [`${f}:${i + 1} ${l.trim()}`] : [])));
    expect(trouves).toEqual([]);
  });
});
