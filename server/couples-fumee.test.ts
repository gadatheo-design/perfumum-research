/**
 * Lot N3d, C8 : un couple « la plante contient » venu d'une source sur la pyrolyse dit ce qu'on
 * trouve dans la fumée de la plante, pas dans la plante. Il porte le rôle « fumée »
 * (plant_molecules.role, migration du lot), et les pages qui affichent une composition le
 * montrent à part : un libellé à lui (« Dans sa fumée, selon la source »), après les autres
 * couples (couplesParPages les range ainsi), sous un intertitre.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { LIBELLE_FUMEE, ROLE_FUMEE, estDansLaFumee, libelleDuRole, premierDansLaFumee } from "../shared/roleDuCouple";

/** Les pages qui affichent les couples d'une plante ou d'une molécule, avec leur rôle. */
const PAGES = ["PlantDetail.tsx", "MoleculeDetail.tsx", "CarteTerroirsRecherche.tsx", "VarietyDetail.tsx", "TabacDetail.tsx"];
const lire = (f: string) => fs.readFileSync(path.resolve(process.cwd(), "client/src/pages", f), "utf8");

describe("lot N3d, C8 : le rôle « fumée »", () => {
  it("se reconnaît et se nomme à part", () => {
    expect(ROLE_FUMEE).toBe("fumée");
    expect(estDansLaFumee("fumée")).toBe(true);
    expect(estDansLaFumee("majeur")).toBe(false);
    expect(estDansLaFumee(null)).toBe(false);
    expect(LIBELLE_FUMEE).toBe("Dans sa fumée, selon la source");
    expect(libelleDuRole("fumée")).toBe(LIBELLE_FUMEE);
    expect(libelleDuRole("majeur")).toBe("Majeur");
    expect(libelleDuRole("secondaire")).toBe("Secondaire");
    expect(libelleDuRole("trace")).toBe("Trace");
    expect(libelleDuRole("variable")).toBe("Variable");
    expect(libelleDuRole(null)).toBeNull();
  });

  it("le premier couple « fumée » d'une liste rangée : là où l'intertitre se place", () => {
    expect(premierDansLaFumee([{ role: "majeur" }, { role: null }, { role: "fumée" }, { role: "fumée" }])).toBe(2);
    expect(premierDansLaFumee([{ role: "majeur" }])).toBe(-1);
    expect(premierDansLaFumee(undefined)).toBe(-1);
  });

  for (const page of PAGES) {
    it(`${page} montre le rôle par RoleDuCouple, et les couples « fumée » sous leur intertitre`, () => {
      const s = lire(page);
      expect(s).toMatch(/<RoleDuCouple\b/);
      expect(s).toMatch(/<IntertitreFumee\b/);
      // Plus aucun rôle de couple affiché brut dans un badge, ni traduit à la main.
      expect(s).not.toMatch(/<Badge[^>]*>\s*\{(pm|mol|source)\.role\}/);
      expect(s).not.toMatch(/\.role === ['"]majeur['"] \?/);
    });
  }

  it("couplesParPages range les couples « fumée » après les autres", () => {
    const s = fs.readFileSync(path.resolve(process.cwd(), "server/db/couplesParPages.ts"), "utf8");
    expect(s).toMatch(/const ordreDesCouples = \[ordreFumee,/);
  });
});
