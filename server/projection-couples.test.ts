/**
 * Couples plante–molécule projetés pour la base « à l'échelle » (lot L3, 14.12).
 *
 * « Appliquer » de la méthode A en masse peut multiplier plant_molecules :
 * l'aperçu des 9 premières plantes lues en production donne 2 489 couples à
 * créer pour 833 déjà présents. Le test du poids du lot P n'a jamais pesé le
 * site au-delà des 31 484 couples du relevé du 14.11. La variable
 * TEST_DB_COUPLES_FACTEUR=K porte plant_molecules à K fois le relevé, avec
 * des couples synthétiques étiquetés « LOTUS (Wikidata) », sans pourcentage,
 * répartis comme LOTUS le ferait (deploy/test-db/projection-couples.mjs).
 *
 * Ce test vérifie les couples que le chargeur écrira, sans base.
 */
import { describe, expect, it } from "vitest";
import {
  couplesProjetes,
  facteurDesCouples,
  ligneDeCouple,
  COLONNES_COUPLES,
  MAX_COUPLES_PAR_PLANTE,
  PLANTES_AVEC_COUPLES_AU_RELEVE,
  SOURCE_LOTUS,
} from "../deploy/test-db/projection-couples.mjs";

const PLANTES = 3782;
const MOLECULES = 7473;
const RELEVE = 31484;

/** Les couples semés par le chargeur à l'échelle : plante n mod 3782, molécule n mod 7473. */
function couplesDuSemis(): Map<number, Set<number>> {
  const parPlante = new Map<number, Set<number>>();
  for (let n = 1; n <= RELEVE; n++) {
    const p = ((n - 1) % PLANTES) + 1;
    const m = ((n - 1) % MOLECULES) + 1;
    if (!parPlante.has(p)) parPlante.set(p, new Set());
    parPlante.get(p)!.add(m);
  }
  return parPlante;
}

const existants = couplesDuSemis();
const projection = (facteur: number) =>
  couplesProjetes({ facteur, couplesReleves: RELEVE, plantes: PLANTES, molecules: MOLECULES, existants });

describe("couples projetés pour la base à l'échelle", () => {
  it("la variable : absente, vide ou 1 → rien ; un nombre de 1 à 20 → ce facteur ; le reste est refusé", () => {
    expect(facteurDesCouples(undefined)).toBeNull();
    expect(facteurDesCouples("")).toBeNull();
    expect(facteurDesCouples("1")).toBeNull();
    expect(facteurDesCouples("3")).toBe(3);
    expect(facteurDesCouples("2.5")).toBe(2.5);
    expect(() => facteurDesCouples("0.5")).toThrow();
    expect(() => facteurDesCouples("50")).toThrow();
    expect(() => facteurDesCouples("trois")).toThrow();
  });

  it.each([3, 5, 10])("K = %i : plant_molecules passe à K fois le relevé, sans aucun couple en double", facteur => {
    const couples = projection(facteur);
    expect(couples.length).toBe(Math.round((facteur - 1) * RELEVE));
    const vus = new Set<string>();
    for (const [p, m] of couples) {
      const cle = `${p}:${m}`;
      expect(vus.has(cle), cle).toBe(false);
      vus.add(cle);
      expect(existants.get(p)?.has(m) ?? false, `déjà semé : ${cle}`).toBe(false);
      expect(p).toBeGreaterThanOrEqual(1);
      expect(p).toBeLessThanOrEqual(PLANTES);
      expect(m).toBeGreaterThanOrEqual(1);
      expect(m).toBeLessThanOrEqual(MOLECULES);
    }
  });

  it("les couples vont surtout aux plantes qui n'en avaient pas au relevé", () => {
    const couples = projection(5);
    const sansCouples = couples.filter(([p]) => p > PLANTES_AVEC_COUPLES_AU_RELEVE).length;
    expect(sansCouples / couples.length).toBeGreaterThanOrEqual(0.75);
  });

  it("une plante n'a pas plus de couples que LOTUS n'en lit pour elle", () => {
    const parPlante = new Map<number, number>();
    for (const [p] of projection(10)) parPlante.set(p, (parPlante.get(p) ?? 0) + 1);
    const max = Math.max(...parPlante.values());
    expect(max).toBeLessThanOrEqual(MAX_COUPLES_PAR_PLANTE);
    // Une queue lourde, comme LOTUS : quelques plantes très riches.
    expect(max).toBeGreaterThan(1000);
  });

  it("les molécules les plus fréquentes reçoivent le plus de plantes", () => {
    const parMolecule = new Map<number, number>();
    for (const [, m] of projection(5)) parMolecule.set(m, (parMolecule.get(m) ?? 0) + 1);
    const rang = [...parMolecule.entries()].sort((a, b) => b[1] - a[1]);
    // La molécule 1 est la plus fréquente ; aucune ne dépasse le nombre de plantes.
    expect(rang[0][0]).toBe(1);
    expect(rang[0][1]).toBeLessThanOrEqual(PLANTES);
    expect(rang[0][1]).toBeGreaterThan(330);
  });

  it("même entrée, mêmes couples", () => {
    expect(projection(3).slice(0, 50)).toEqual(projection(3).slice(0, 50));
  });

  it("une ligne : source « LOTUS (Wikidata) », sans pourcentage, avec une note", () => {
    const ligne = Object.fromEntries(COLONNES_COUPLES.map((c: string, i: number) => [c, ligneDeCouple(12, 34)[i]]));
    expect(ligne).toMatchObject({ plant_id: 12, molecule_id: 34, source: SOURCE_LOTUS });
    expect(SOURCE_LOTUS).toBe("LOTUS (Wikidata)");
    expect(COLONNES_COUPLES.some((c: string) => c.startsWith("percentage"))).toBe(false);
    expect(String(ligne.notes)).toMatch(/LOTUS/);
  });
});
