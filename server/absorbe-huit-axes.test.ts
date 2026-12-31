/**
 * Lot D2a, point 5 : une seule échelle ABSORBE, les huit axes de la table `absorbe_profiles`.
 *
 * Avant le lot, la page lisait `terre` là où le profil dit `terreux` : « Terreux » y valait toujours 0.
 * L'export PDF listait huit autres mots. La liste vit dans shared/absorbe.ts, et là seulement.
 */
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { getTableColumns } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { absorbeProfiles } from "../drizzle/schema";
import { AXES_ABSORBE, valeurAbsorbe } from "../shared/absorbe";

const lire = (f: string) => readFileSync(join(process.cwd(), f), "utf8");
const HUIT = ["animalite", "boise", "soufre", "oxyde", "resineux", "balsamique", "epice", "terreux"];

describe("lot D2a : les huit axes de l'échelle ABSORBE", () => {
  it("huit axes, dans l'ordre retenu par Ted, chacun une colonne de absorbe_profiles", () => {
    expect(AXES_ABSORBE.map(a => a.cle)).toEqual(HUIT);
    const colonnes = Object.keys(getTableColumns(absorbeProfiles));
    for (const a of AXES_ABSORBE) expect(colonnes, a.nom).toContain(a.cle);
  });

  it("« Terreux » se lit dans le profil ; un profil absent n'est pas un 0", () => {
    const c4 = { animalite: 1, boise: 2, soufre: 3, oxyde: 4, resineux: 5, balsamique: 6, epice: 7, terreux: 9 };
    expect(AXES_ABSORBE.map(a => valeurAbsorbe(c4, a.cle))).toEqual([1, 2, 3, 4, 5, 6, 7, 9]);
    expect(valeurAbsorbe(undefined, "terreux")).toBeNull();
  });

  it("la page et l'export lisent cette liste, sans en écrire une autre", () => {
    const page = lire("client/src/pages/AbsorbeScale.tsx");
    expect(page).toContain("AXES_ABSORBE");
    expect(page).not.toMatch(/key:\s*"terre"/);
    const pdf = lire("client/src/lib/pdfExport.ts");
    expect(pdf).toContain("AXES_ABSORBE");
    expect(pdf).not.toContain("Fantôme");
  });
});
