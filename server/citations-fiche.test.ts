/** Lot D2a : chaque table qui peut citer une molécule ou une plante a un nom en clair. Sans base. */
import { describe, expect, it } from "vitest";
import carte from "../deploy/nettoyage/references.json";
import { NOMS_DES_TABLES } from "../shared/nomsDesTables";
import { identifiantsDuTexte, phraseDuRefus } from "./db/citationsFiche";
// @ts-expect-error — script .mjs sans déclarations de types
import { identifiantsDuTexte as duNettoyage } from "../deploy/nettoyage/commun.mjs";

describe("lot D2a : ce qui cite une fiche", () => {
  it("les noms en clair couvrent la carte des références, ni plus, ni moins", () => {
    const attendues = new Set(
      (carte.references as Array<{ table: string; cible?: string; types?: Record<string, string> }>)
        .filter(r => [r.cible, ...Object.values(r.types ?? {})].some(t => t === "molecules" || t === "plants"))
        .map(r => r.table)
    );
    expect(Object.keys(NOMS_DES_TABLES).sort()).toEqual([...attendues].sort());
    expect(new Set(Object.values(NOMS_DES_TABLES)).size).toBe(attendues.size);
  });
  it("une liste en texte se lit comme dans deploy/nettoyage", () => {
    for (const v of [null, "", "[1, 23]", "1, 23;4", "[\"12\"]", "[{\"id\": 5}]", [7, 8], "texte libre", "{}", "[[3]]", 9]) expect(identifiantsDuTexte(v), String(v)).toEqual(duNettoyage(v));
  });
  it("la phrase du refus dit le compte et la liste", () => {
    const une = { citations: [{ table: "plant_molecules", nom: "Composition des plantes", lignes: 1 }], journaux: [], total: 1 };
    expect(phraseDuRefus("molecules", une)).toMatch(/^Suppression refusée : 1 ligne désigne encore cette molécule \(Composition des plantes : 1\)\./);
  });
});
