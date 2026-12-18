/**
 * Profil de la base « à l'échelle » (lot P, suite du 12.12).
 *
 * Le profil donnait 300 lignes à toute table qu'il ne nommait pas, et des
 * lignes courtes : une procédure qui rend une table lourde en entier passait
 * le test des 2 Mo sur la base synthétique, puis le dépassait en production.
 * Cowork a relevé, sur la copie de la vraie base du 14.11.2026, le nombre de
 * lignes et la taille moyenne d'une ligne (toutes les colonnes, en JSON) des
 * tables de plus de 300 lignes. Ce sont des comptes, sans aucun contenu.
 *
 * Ce test vérifie que le profil les porte, et que le chargeur sait allonger
 * une ligne synthétique jusqu'à la taille moyenne réelle.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allongerLigne, tailleJson } from "../deploy/test-db/taille-des-lignes.mjs";

const profil = JSON.parse(
  readFileSync(path.resolve(import.meta.dirname, "..", "deploy", "test-db", "echelle-reelle.json"), "utf8")
);

/**
 * Relevé de Cowork, 12.12.2026 : lignes réelles et octets par ligne (JSON).
 * Lot L4 (18.12) : plant_molecules et bibliography_entries suivent le relevé de Cowork
 * du 18.12.2026, après l'application LOTUS 120001 ; leurs octets par ligne restent ceux du 12.12.
 */
const RELEVE: Record<string, [number, number | null]> = {
  pyrfume_olfactory_descriptors: [49011, 211],
  plant_molecules: [41751, 357],
  bibliography_entity_links: [11151, 209],
  molecules: [7473, 3185],
  transformation_recipe_impacts: [7458, 447],
  pyrfume_molecule_mapping: [7373, 275],
  molecules_recettes: [4326, 240],
  plants: [3782, 2432],
  olfactive_emissions: [1967, 636],
  molecule_analytical_methods: [1906, 320],
  plant_terroirs: [1758, 296],
  bibliography_entries: [6706, 1049],
  pyrfume_embeddings: [1042, 1083],
  citations: [741, 366],
  analytics_events: [714, 282],
  tps_molecule_links: [682, 164],
  raw_materials: [631, 2505],
  bibliography_cross_citations: [622, 350],
  recettes: [492, 1101],
  recette_molecules: [406, 133],
  tps_genes: [307, 355],
  terroirs: [93, null],
  accords: [32, null],
  molecule_recettes: [0, null],
};

/** Les tables dont le compte vient du relevé du 18.12 (lot L4), après l'application LOTUS 120001. */
const RELEVE_APRES_LOTUS = ["plant_molecules", "bibliography_entries"];

describe("profil de la base à l'échelle", () => {
  it("dit d'où viennent ses comptes", () => {
    expect(profil.origine).toContain("14.11.2026");
    expect(profil.origine).toContain("12.12.2026");
    expect(profil.origine).toMatch(/comptes seulement/);
  });

  it.each(Object.entries(RELEVE))("%s : le nombre de lignes relevé", (table, [lignes]) => {
    expect(profil.tables[table]).toBe(lignes);
  });

  it("ne porte plus d'anticipation : le relevé du 18.12 les remplace (lot L4)", () => {
    expect(profil.anticipations ?? {}).toEqual({});
  });

  it("dit que plant_molecules et bibliography_entries viennent du relevé du 18.12, après LOTUS 120001", () => {
    expect(profil.origine).toContain("18.12.2026");
    expect(profil.origine).toContain("120001");
    for (const table of RELEVE_APRES_LOTUS) expect(profil.origine).toContain(table);
  });

  it.each(Object.entries(RELEVE).filter(([, [, octets]]) => octets !== null))(
    "%s : la taille moyenne d'une ligne relevée",
    (table, [, octets]) => {
      expect(profil.octetsParLigne[table]).toBe(octets);
    }
  );

  it("ne donne pas plus de lignes qu'elle n'en a à une table hors du relevé", () => {
    // Le relevé couvre toutes les tables de plus de 300 lignes.
    expect(profil.autres).toBeLessThanOrEqual(300);
  });
});

const colonnes = [
  { c: "id", type: "int", len: null },
  { c: "name", type: "varchar", len: 255 },
  { c: "description", type: "text", len: 65535 },
  { c: "notes", type: "varchar", len: 500 },
  { c: "code", type: "varchar", len: 20 },
  { c: "data", type: "json", len: null },
];
const valeurs = () => [7, "name-7", "description-7", "notes-7", "code-7", "[]"];

describe("allonger une ligne synthétique", () => {
  it("atteint la taille visée, à 2 % près", () => {
    const ligne = allongerLigne(colonnes, valeurs(), 3000);
    const taille = tailleJson(colonnes, ligne);
    expect(taille).toBeGreaterThanOrEqual(3000);
    expect(taille).toBeLessThanOrEqual(3060);
  });

  it("n'allonge que les textes libres : ni le nom, ni le code, ni l'identifiant, ni le JSON", () => {
    const ligne = allongerLigne(colonnes, valeurs(), 3000);
    expect(ligne[0]).toBe(7);
    expect(ligne[1]).toBe("name-7");
    expect(ligne[4]).toBe("code-7");
    expect(ligne[5]).toBe("[]");
    expect(String(ligne[2]).startsWith("description-7")).toBe(true);
    expect(String(ligne[3]).startsWith("notes-7")).toBe(true);
  });

  it("respecte la longueur déclarée d'une colonne", () => {
    const ligne = allongerLigne(colonnes, valeurs(), 100_000);
    expect(String(ligne[3]).length).toBeLessThanOrEqual(500);
  });

  it("ne touche pas une ligne déjà assez longue", () => {
    expect(allongerLigne(colonnes, valeurs(), 50)).toEqual(valeurs());
  });

  it("remplit un vecteur de nombres quand il n'y a pas de texte libre", () => {
    const vecteurs = [
      { c: "id", type: "int", len: null },
      { c: "embedding_type", type: "enum", len: null },
      { c: "embedding_vector", type: "json", len: null },
      { c: "metadata", type: "json", len: null },
    ];
    const ligne = allongerLigne(vecteurs, [1, "morgan", "[]", "[]"], 1083);
    expect(tailleJson(vecteurs, ligne)).toBeGreaterThanOrEqual(1070);
    expect(tailleJson(vecteurs, ligne)).toBeLessThanOrEqual(1083);
    const lu = JSON.parse(String(ligne[2]));
    expect(Array.isArray(lu) && lu.every((x: unknown) => typeof x === "number")).toBe(true);
    expect(ligne[3]).toBe("[]");
  });

  it("n'allonge pas une étiquette rangée en texte : famille, classe, profil olfactif, origine", () => {
    // Sur la vraie base, ces colonnes ont peu de valeurs distinctes : les pages
    // en tirent leurs listes de filtres. Allongées, chaque ligne de la base
    // synthétique y apporterait sa propre valeur longue.
    const etiquettes = [
      { c: "id", type: "int", len: null },
      { c: "family", type: "text", len: null },
      { c: "chemicalFamily", type: "text", len: null },
      { c: "olfactiveProfile", type: "text", len: null },
      { c: "sourceOrigin", type: "text", len: null },
      { c: "genus", type: "varchar", len: 100 },
      { c: "order_name", type: "varchar", len: 100 },
      { c: "class", type: "varchar", len: 100 },
      { c: "notes", type: "text", len: null },
    ];
    const depart = [7, "family-7", "chemicalFamily-7", "olfactiveProfile-7", "sourceOrigin-7", "genus-7", "order_name-7", "class-7", "notes-7"];
    const ligne = allongerLigne(etiquettes, depart, 2000);
    expect(ligne.slice(0, 8)).toEqual(depart.slice(0, 8));
    expect(tailleJson(etiquettes, ligne)).toBeGreaterThanOrEqual(2000);
  });

  it("laisse une colonne écartée telle quelle", () => {
    const ligne = allongerLigne(colonnes, valeurs(), 3000, { ecartees: new Set(["description"]) });
    expect(ligne[2]).toBe("description-7");
    expect(String(ligne[3]).length).toBeGreaterThan(400);
  });
});
