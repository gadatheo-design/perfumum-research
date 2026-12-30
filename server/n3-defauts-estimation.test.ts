/**
 * Lots N3d (C9) et D2a : n3-defauts.mjs et d2-valeurs-calculees.mjs reconnaissent une valeur générée en
 * refaisant le calcul de `estimatePropertiesFromProfile` (server/db/scientific-data.ts, bouton
 * « Enrichir » de /admin) : le dictionnaire, cherché par le nom, puis une base tirée du profil
 * olfactif et un écart tiré du nom.
 *
 * Ce code est retiré au lot D2a. La copie se compare donc à une table de valeurs, relevée en
 * l'exécutant avant son retrait (server/test-support/estimation/releve-enrichir.json) : elle ne se
 * refait pas, et ne se corrige pas à la main.
 */
import { describe, expect, it } from "vitest";
import releve from "./test-support/estimation/releve-enrichir.json";
// @ts-expect-error — script .mjs sans déclarations de types
import { BASES_PROFIL, estimerPointEbullition, variationDuNom } from "../deploy/nettoyage/n3-defauts.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { intensiteCalculee, volatiliteCalculee } from "../deploy/nettoyage/d2-valeurs-calculees.mjs";

const NOMS = ["Linalyl acetate", "Iso E Super", "géosmine", "2-méthoxy-3-isobutylpyrazine", "Humulène", "Vétivérol", "α-Ionone", "Cis-3-hexénol", "Muscone", "Ambroxan", "x", "Ébène d'essai"];

describe("lot N3d, C9 : le calcul du point d'ébullition généré", () => {
  it("rend les cinq valeurs relevées, nom et profil croisés", () => {
    expect(releve.lignes.length).toBeGreaterThan(200);
    for (const [nom, profil, pe, masse, famille, volatilite, intensite] of releve.lignes) {
      const e = estimerPointEbullition(nom, profil);
      const etat = { nom, profil, famille: null, pe: null };
      expect([nom, profil, e.valeur, e.masse, e.famille, volatiliteCalculee(etat), intensiteCalculee(etat)]).toEqual([nom, profil, pe, masse, famille, volatilite, intensite]);
    }
  });

  it("la famille et le point d'ébullition de la fiche passent avant l'estimation", () => {
    for (const [nom, famille, intensite] of releve.intensites) expect([nom, famille, intensiteCalculee({ nom, profil: null, famille, pe: null })]).toEqual([nom, famille, intensite]);
    for (const [pe, volatilite] of releve.volatilites) expect([pe, volatiliteCalculee({ nom: "x", profil: null, famille: null, pe })]).toEqual([pe, volatilite]);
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
