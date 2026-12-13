/**
 * Ordre alphabétique naturel (lot P, étape 4), sans base.
 *
 * La base range par codes de caractères : « Benzaldéhyde » avant
 * « acétone », « Éthanol » après « zingérone », « α-pinène » après « z ».
 * L'ordre naturel ne regarde ni la casse ni les accents, lit les nombres
 * comme des nombres et classe une lettre grecque à son nom.
 */
import { describe, expect, it } from "vitest";
import { compareThreatened } from "../shared/cataloguePlantes";
import { compareRecettes } from "../shared/catalogueRecettes";
import { cleNaturelle, comparerNaturel } from "../shared/ordreNaturel";
import { COLLATION_NATURELLE, cleNaturelleSql } from "./db/ordreNaturel";

const NOMS = ["zingérone", "Éthanol", "α-Pinène", "Benzaldéhyde", "acétone", "C10-aldéhyde", "C2-aldéhyde", "β-Caryophyllène", "éthyl vanilline"];
const ATTENDU = ["acétone", "α-Pinène", "Benzaldéhyde", "β-Caryophyllène", "C2-aldéhyde", "C10-aldéhyde", "Éthanol", "éthyl vanilline", "zingérone"];

describe("ordre alphabétique naturel", () => {
  it("ne regarde ni la casse ni les accents, lit les nombres, classe α à « alpha »", () => {
    expect([...NOMS].sort(comparerNaturel)).toEqual(ATTENDU);
  });

  it("l'ordre de la base (codes de caractères) n'est pas celui-là", () => {
    const binaire = [...NOMS].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    expect(binaire).not.toEqual(ATTENDU);
    expect(binaire.at(-1)).toBe("β-Caryophyllène");
  });

  it("une valeur absente se classe en tête, sans erreur", () => {
    expect(["b", null, "a"].sort(comparerNaturel)).toEqual([null, "a", "b"]);
    expect(cleNaturelle(null)).toBe("");
  });

  it("le tri par nom des recettes suit l'ordre naturel, dans les deux sens", () => {
    const recettes = NOMS.map((name, index) => ({ id: index + 1, name }) as Parameters<ReturnType<typeof compareRecettes>>[0]);
    expect([...recettes].sort(compareRecettes("name-asc")).map(recette => recette.name)).toEqual(ATTENDU);
    expect([...recettes].sort(compareRecettes("name-desc")).map(recette => recette.name)).toEqual([...ATTENDU].reverse());
  });

  it("à statut égal, les espèces menacées suivent l'ordre naturel", () => {
    const plants = NOMS.map((name, index) => ({ id: index + 1, name, conservationStatus: "EN" }) as Parameters<typeof compareThreatened>[0]);
    expect([...plants].sort(compareThreatened).map(plant => plant.name)).toEqual(ATTENDU);
  });

  it("dans une requête : lettres grecques remplacées, puis collation sans casse ni accents", () => {
    expect(COLLATION_NATURELLE).toBe("utf8mb4_unicode_ci");
    const key = cleNaturelleSql("name");
    expect(key).toContain("REPLACE(");
    expect(key).toContain("'α', 'alpha'");
    expect(key.endsWith("COLLATE utf8mb4_unicode_ci")).toBe(true);
    // Sur la colonne aussi : TiDB 8.5.0 oublie la collation écrite seulement à la fin
    // quand la colonne triée est dans la sélection et que la requête porte un LIMIT.
    expect(key).toContain("REPLACE(name COLLATE utf8mb4_unicode_ci, ");
  });
});
