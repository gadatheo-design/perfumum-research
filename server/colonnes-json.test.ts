/**
 * Une colonne de texte qui doit porter un tableau JSON (lot E, étape 7, point c).
 *
 * `storylines.cross_storyline_ids`, `leaf_economies.climatic_axis` et
 * `leaf_economies.usage` sont des colonnes de texte où l'application écrit
 * un tableau JSON. Deux pages plantaient quand la valeur n'en était pas un :
 * `StorylineDetail` (JSON.parse sans garde) et `LeafEconomyForm` (une valeur
 * illisible devenait `null`, puis `null.includes`).
 *
 * C'est une protection, pas une réparation de données : sur la copie de la
 * vraie base du 14.11, aucune valeur n'est fautive. Le garde-fou ouvre les
 * deux pages sur la base de test, où ces colonnes portent un texte quelconque.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const lire = (fichier: string) => fs.readFileSync(path.join(root, "client", "src", fichier), "utf8");

describe("lot E, étape 7 : lire un tableau dans une colonne JSON, quoi qu'elle porte", () => {
  it("safeJsonArray rend toujours un tableau", async () => {
    // Chemin calculé : la fonction arrive avec le correctif, et la vérification des types ne doit pas l'attendre.
    const module = ["..", "client", "src", "lib", "utils"].join("/");
    const { safeJsonArray } = (await import(/* @vite-ignore */ module)) as { safeJsonArray?: (valeur: unknown) => unknown[] };
    expect(typeof safeJsonArray, "safeJsonArray n'existe pas encore dans client/src/lib/utils.ts").toBe("function");
    const lu = (valeur: unknown) => (safeJsonArray as (valeur: unknown) => unknown[])(valeur);

    // Ce que la vraie base porte : NULL, ou une liste JSON.
    expect(lu(null)).toEqual([]);
    expect(lu(undefined)).toEqual([]);
    expect(lu("[2,5]")).toEqual([2, 5]);
    expect(lu('["vent","pluie"]')).toEqual(["vent", "pluie"]);
    // Une colonne JSON arrive déjà décodée.
    expect(lu(["vent"])).toEqual(["vent"]);
    // Ce qui n'est pas un tableau JSON ne fait plus planter : un tableau vide.
    expect(lu("")).toEqual([]);
    expect(lu("cross_storyline_ids-1")).toEqual([]);
    expect(lu('"vent"')).toEqual([]);
    expect(lu('{"axe":"vent"}')).toEqual([]);
    expect(lu("12")).toEqual([]);
    expect(lu(12)).toEqual([]);
    expect(lu({ axe: "vent" })).toEqual([]);
  });

  it("StorylineDetail lit cross_storyline_ids sans JSON.parse nu", () => {
    const source = lire("pages/StorylineDetail.tsx");
    expect(source).not.toMatch(/JSON\.parse\(\s*s\.cross_storyline_ids/);
    expect(source).toMatch(/safeJsonArray<number>\(s\.cross_storyline_ids\)/);
  });

  it("LeafEconomyForm lit climaticAxis et usage avec un tableau par défaut", () => {
    const source = lire("pages/LeafEconomyForm.tsx");
    expect(source).toMatch(/safeJsonArray<string>\(existingSample\??\.climaticAxis\)/);
    expect(source).toMatch(/safeJsonArray<string>\(existingSample\??\.usage\)/);
    // Plus de valeur par défaut `null` pour une liste que le formulaire parcourt.
    expect(source).not.toMatch(/safeJsonParse\(existingSample\??\.(climaticAxis|usage), null\)/);
  });
});
