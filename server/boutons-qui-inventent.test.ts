/**
 * Lot D2a, point 1 : les boutons qui écrivaient une valeur ou un lien sans source sont retirés, et rien
 * dans server/ n'écrit en base ce qu'a choisi `Math.random()`. Sans base : le code est lu.
 */
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import * as db from "./db";
import { allProcedures } from "./test-support/appel-procedures";

const RETIREES = [
  "admin.enrichMoleculeData",
  "recettes.enrichGamme",
  "linkingCoverage.previewAutoLink",
  "linkingCoverage.executeAutoLink",
  "linkingCoverage.previewPlantMoleculeAutoLink",
  "linkingCoverage.executePlantMoleculeAutoLink",
];
const FONCTIONS = ["enrichMoleculeData", "estimatePropertiesFromProfile", "enrichGammeAssociations", "autoLinkMoleculeRecettes", "autoLinkPlantMolecules"];

/**
 * `Math.random()` qui n'est pas un nom de fichier ou une clé (`.toString(36)`), avec ce qu'il choisit.
 * Relevé au rapport, non corrigé : la liste ne fait que diminuer.
 */
const RELEVES: Record<string, string> = {
  "server/enrich.ts": "enrichOrphanRecipes choisit et ÉCRIT des molécules, mais aucun routeur ne le monte",
  "server/routers/analytics.ts": "n'écrit rien : des vues « simulées » dans une réponse",
  "server/routers/p5data.ts": "n'écrit rien : temps de rétention et intensités de pics estimés dans une réponse",
  "server/utils/sparql.ts": "n'écrit rien : le délai entre deux essais",
};

function fichiers(dossier: string): string[] {
  return readdirSync(join(process.cwd(), dossier), { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? (e.name === "test-support" ? [] : fichiers(`${dossier}/${e.name}`)) : /\.ts$/.test(e.name) && !/\.(test|cas)\.ts$/.test(e.name) ? [`${dossier}/${e.name}`] : []
  );
}

describe("lot D2a : ce qui inventait n'existe plus", () => {
  it("aucune des six procédures n'est appelable, ni leurs fonctions", () => {
    const connues = new Set(allProcedures().map(p => p.name));
    expect(RETIREES.filter(p => connues.has(p))).toEqual([]);
    expect(connues.has("linkingCoverage.getStats")).toBe(true);
    expect(FONCTIONS.filter(f => f in db)).toEqual([]);
  });

  it("`Math.random()` : un nom ou une clé, ou un cas relevé", () => {
    const autres = fichiers("server").filter(f =>
      readFileSync(join(process.cwd(), f), "utf8").split("\n").some(l => /Math\.random\(\)(?!\.toString\(36\))/.test(l))
    );
    expect(autres.sort()).toEqual(Object.keys(RELEVES).sort());
  });

  it("le relevé dit vrai : enrich.ts n'est importé nulle part, les autres n'écrivent pas", () => {
    expect(fichiers("server").filter(f => /from\s+["'][^"']*\/enrich["']/.test(readFileSync(join(process.cwd(), f), "utf8")))).toEqual([]);
    for (const f of Object.keys(RELEVES).filter(f => f !== "server/enrich.ts"))
      expect(readFileSync(join(process.cwd(), f), "utf8"), f).not.toMatch(/\.(insert|update)\(|INSERT INTO|\bUPDATE \w+ SET/);
  });
});
