/**
 * Lot N3d, C9 : n3-defauts.mjs reconnaît un point d'ébullition généré en refaisant le calcul de
 * `estimatePropertiesFromProfile` (server/db/scientific-data.ts, bouton « Enrichir » de /admin) :
 * le dictionnaire, cherché par le nom, puis une base tirée du profil olfactif et un écart tiré du
 * nom. La copie du script doit rendre la même valeur que la fonction du serveur.
 */
import { describe, expect, it } from "vitest";
import { estimatePropertiesFromProfile } from "./db/scientific-data";
// @ts-expect-error — script .mjs sans déclarations de types
import { BASES_PROFIL, estimerPointEbullition, variationDuNom } from "../deploy/nettoyage/n3-defauts.mjs";

const NOMS = ["Linalyl acetate", "Iso E Super", "géosmine", "2-méthoxy-3-isobutylpyrazine", "Humulène", "Vétivérol", "α-Ionone", "Cis-3-hexénol", "Muscone", "Ambroxan", "x", "Ébène d'essai"];
const PROFILS = [null, "", "boisé, sec", "floral rosé", "citron vert", "frais, mentholé", "vanillé sucré", "épicé clou", "terre humide, mousse", "musc poudré", "ambre", "cuir"];

describe("lot N3d, C9 : le calcul du point d'ébullition généré", () => {
  it("rend la valeur de estimatePropertiesFromProfile, nom et profil croisés", () => {
    for (const nom of NOMS) for (const profil of PROFILS) {
      expect({ nom, profil, v: estimerPointEbullition(nom, profil).valeur }).toEqual({ nom, profil, v: estimatePropertiesFromProfile(nom, profil).boilingPoint });
    }
  });

  it("dit d'où vient la valeur : le dictionnaire (et quelle clé) ou le profil", () => {
    expect(estimerPointEbullition("géosmine", null)).toMatchObject({ voie: "dictionnaire", cle: "géosmine", valeur: 270 });
    expect(estimerPointEbullition("2-méthoxy-3-isobutylpyrazine", null)).toMatchObject({ voie: "dictionnaire", cle: "pyrazine", valeur: 115 });
    expect(estimerPointEbullition("Muscone", "boisé")).toMatchObject({ voie: "profil", base: 260 });
    expect(estimerPointEbullition("Muscone", null)).toMatchObject({ voie: "profil", base: 200 });
  });

  it("l'écart tiré du nom va de −20 à +19 ; neuf bases de profil", () => {
    for (const nom of NOMS) expect(variationDuNom(nom)).toBeGreaterThanOrEqual(-20), expect(variationDuNom(nom)).toBeLessThanOrEqual(19);
    expect([...BASES_PROFIL].sort((a: number, b: number) => a - b)).toEqual([176, 200, 212, 220, 245, 250, 260, 270, 310]);
  });
});
