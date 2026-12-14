/**
 * Liens de littérature de la base « à l'échelle » (lot L3, suite du 13.12).
 *
 * litterature_liens naît d'une migration du lot L3 : elle est absente de la
 * copie de la vraie base du 14.11 et du relevé de Cowork, et le chargeur la
 * laisse vide. Sans lignes, le test des 2 Mo pèserait l'onglet « Littérature »
 * (litterature.parEntite) sur une table vide. La base à l'échelle y sème donc
 * un volume plausible, projeté et non relevé : 30 liens par plante (10 « rapporté
 * dans », méthode A ; 10 B et 10 C « repérés automatiquement »), au statut
 * automatique, avec des extraits longs et une licence libre, le cas le plus
 * lourd pour une page publique.
 *
 * Ce test vérifie les lignes que le chargeur écrira, sans base.
 */
import { describe, expect, it } from "vitest";
import {
  COLONNES,
  LIENS_PAR_PLANTE,
  liensDeLaPlante,
  ORIGINE,
} from "../deploy/test-db/projection-litterature.mjs";

const volumes = { molecules: 7473, fiches: 1687, lotId: 1 };
const enObjets = (p: number) =>
  liensDeLaPlante(p, volumes).map((valeurs: unknown[]) =>
    Object.fromEntries(COLONNES.map((colonne: string, i: number) => [colonne, valeurs[i]]))
  ) as Record<string, unknown>[];

describe("liens de littérature projetés pour la base à l'échelle", () => {
  it("dit que c'est une projection, pas un relevé", () => {
    expect(ORIGINE).toMatch(/projet/i);
    expect(ORIGINE).toContain("30 liens par plante");
  });

  it("30 liens par plante : 10 A, 10 B, 10 C", () => {
    expect(LIENS_PAR_PLANTE).toBe(30);
    const liens = enObjets(1);
    expect(liens).toHaveLength(30);
    const compte = (m: string) => liens.filter(l => l.methode === m).length;
    expect([compte("A"), compte("B"), compte("C")]).toEqual([10, 10, 10]);
  });

  it("les liens A visent le couple de la plante, les liens B et C la plante", () => {
    for (const l of enObjets(42)) {
      if (l.methode === "A") {
        expect(l).toMatchObject({ entite_type: "couple", entite_id: 42, plant_id: 42, relation: "rapporte la présence", source: "LOTUS" });
        expect(l.molecule_id).toBe(l.entite_id2);
        expect(Number(l.molecule_id)).toBeGreaterThanOrEqual(1);
        expect(Number(l.molecule_id)).toBeLessThanOrEqual(volumes.molecules);
      } else {
        expect(l).toMatchObject({ entite_type: "plante", entite_id: 42, entite_id2: 0, relation: "mentionne", plant_id: null });
      }
      expect(l.statut).toBe("automatique");
      expect(l.lot_id).toBe(1);
      expect(Number(l.bibliography_entry_id)).toBeGreaterThanOrEqual(1);
      expect(Number(l.bibliography_entry_id)).toBeLessThanOrEqual(volumes.fiches);
    }
  });

  it("le cas le plus lourd : extraits longs, licence libre", () => {
    for (const l of enObjets(1).filter(l => l.methode !== "A")) {
      expect(String(l.extrait).length).toBeGreaterThanOrEqual(1500);
      expect(l.licence).toBe("cc-by");
      expect(l.acces_ouvert).toBe(1);
    }
  });

  it("aucune clé unique en double, sur toutes les plantes", () => {
    const vues = new Set<string>();
    for (let p = 1; p <= 3782; p++) {
      for (const l of enObjets(p)) {
        const cle = [l.entite_type, l.entite_id, l.entite_id2, l.bibliography_entry_id, l.methode].join(":");
        expect(vues.has(cle), cle).toBe(false);
        vues.add(cle);
      }
    }
    expect(vues.size).toBe(3782 * 30);
  });
});
