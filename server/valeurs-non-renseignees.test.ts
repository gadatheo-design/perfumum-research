/**
 * Lot N3d, C9 : les valeurs par défaut sont vidées (n3-defauts.mjs). Une page montre « non
 * renseigné » là où elle montrait la valeur, sans la remplacer par le défaut : point d'ébullition
 * (onglet « Données scientifiques » de la molécule), durées des notes (recette), statut IUCN de la
 * plante (« NE » vidé). Le rendu dans Chromium : `server/standalone-garde-fou.test.ts`.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { NON_RENSEIGNE, dureesDesNotes, plagesDesNotes } from "../shared/valeursRenseignees";

const lire = (f: string) => fs.readFileSync(path.resolve(process.cwd(), f), "utf8");

describe("lot N3d, C9 : une valeur vidée se dit « non renseigné »", () => {
  it("durées des notes : absentes, rien ; présentes, les plages ; une durée manquante dite", () => {
    expect(NON_RENSEIGNE).toBe("Non renseigné");
    expect(dureesDesNotes({ dureeTeteMin: null, dureeCoeurMin: null, dureeFondMin: null })).toBeNull();
    expect(dureesDesNotes({})).toBeNull();
    expect(dureesDesNotes({ dureeTeteMin: 10, dureeCoeurMin: 30, dureeFondMin: 90 })).toEqual({ tete: 10, coeur: 30, fond: 90 });
    expect(plagesDesNotes({ tete: 10, coeur: 30, fond: 90 })).toEqual({ tete: "0–10 min", coeur: "10–40 min", fond: "40 min et plus" });
    expect(plagesDesNotes(null)).toEqual({ tete: "durée non renseignée", coeur: "durée non renseignée", fond: "durée non renseignée" });
    expect(plagesDesNotes({ tete: 10, coeur: null, fond: 90 })).toEqual({ tete: "0–10 min", coeur: "durée non renseignée", fond: "durée non renseignée" });
  });

  it("la recette n'affiche plus 15 / 45 / 120 à la place d'une durée absente", () => {
    const recette = lire("client/src/pages/RecetteCBDDetail.tsx");
    expect(recette).not.toMatch(/duree(Tete|Coeur|Fond)Min \|\| (15|45|120)/);
    expect(recette).toMatch(/data-valeur="durees-notes"/);
    expect(lire("client/src/components/TimelineAromatic.tsx")).not.toMatch(/duree(Tete|Coeur|Fond)Min \|\| (15|45|120)/);
  });

  it("la molécule garde la case du point d'ébullition, « non renseigné » sans valeur", () => {
    const onglet = lire("client/src/components/molecule/MoleculeScientificTab.tsx");
    expect(onglet).not.toMatch(/\{molecule\?\.boilingPoint && \(/);
    expect(onglet).toMatch(/data-valeur="point-ebullition"/);
    expect(onglet).toMatch(/NON_RENSEIGNE/);
  });

  it("la plante garde la case du statut IUCN, « non évalué » sans valeur", () => {
    const plante = lire("client/src/pages/PlantDetail.tsx");
    expect(plante).toMatch(/data-valeur="statut-iucn"/);
  });
});
