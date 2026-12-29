/** Lot X1, parcours 1 : la comparaison en données (shared/comparer.ts) et la phrase de lecture (shared/phrases.ts). */
import { describe, expect, it } from "vitest";
import { listeDeTextes, nomLatinSansAuteur } from "../shared/nomsLatins";
// @ts-expect-error — module JavaScript, sans types
import { nomSansAuteur } from "../deploy/nettoyage/n3b-commun.mjs";
import { CATEGORIES } from "../shared/categories";
import { comparer, type CoteLu, type EntreeDeComparaison } from "../shared/comparer";
import { ABSENCE_D_UN_COUPLE, phraseDeLecture, verbeDeLaCategorie } from "../shared/phrases";

const cote = (id: number, objets: number[], source = "essai"): CoteLu => ({
  fiche: { type: "plante", id, nom: `Fiche ${id}`, nature: "matière", adresse: `/plantes/${id}` },
  objets: objets.map(o => ({ id: o, nom: `Objet ${o}`, adresse: null, sigle: "B", sources: [{ table: "t", sigle: "B", source, texte: source }] })),
});
const suite = (de: number, a: number) => Array.from({ length: a - de + 1 }, (_, i) => de + i);
const entree = (plus: Partial<EntreeDeComparaison>): EntreeDeComparaison => ({ instantane: "2026-12-25T00:00:00Z", relation: "molécule", sigles: ["V", "L", "B", "H"], a: cote(1, []), b: cote(2, []), suivi: null, ...plus });

describe("comparer", () => {
  it("compte tout, sans plafond : 3 000 objets contre 2 500, 500 en commun", () => {
    const c = comparer(entree({ a: cote(1, suite(1, 3000)), b: cote(2, suite(2501, 5000)) }));
    expect([c.a.total, c.b.total, c.communs.length, c.union]).toEqual([3000, 2500, 500, 5000]);
    expect(c.rapport).toBe("500 sur 5000 distincts (3000 + 2500 − 500)");
  });
  it("rien des deux côtés : un compte à zéro, pas une erreur ni une valeur « incomplète »", () => {
    expect(comparer(entree({}))).toMatchObject({ communs: [], union: 0, rapport: "0 sur 0 distincts (0 + 0 − 0)", difference: null });
  });
  it("la différence dit de quel côté la ligne manque, avec la seule formule admise", () => {
    const avant = { a: cote(1, [10, 11, 12]), b: cote(2, [10, 11]), relation: "molécule" as const, sigles: ["V", "L", "B", "H"] as const };
    const c = comparer(entree({ a: avant.a, b: cote(3, [11, 12]), avant }));
    expect(c.difference).toMatchObject({ pourquoi: ["b a changé : 2 → 3"], comparable: true, communs: { avant: 2, apres: 2 }, union: { avant: 3, apres: 3 } });
    expect(c.difference!.sortis).toEqual([{ id: 10, nom: "Objet 10", raison: `Fiche 3 : ${ABSENCE_D_UN_COUPLE}` }]);
    expect(c.difference!.entres).toEqual([{ id: 12, nom: "Objet 12", raison: `une ligne de chaque côté ; avant, Fiche 2 : ${ABSENCE_D_UN_COUPLE}` }]);
  });
  it("la relation changée : les identifiants ne se comparent plus ; rien de changé : pas de différence", () => {
    const avant = { a: cote(1, [10]), b: cote(2, [10]), relation: "article" as const, sigles: ["V", "L", "B", "H"] as const };
    expect(comparer(entree({ a: cote(1, [10]), b: cote(2, []), avant })).difference).toMatchObject({ comparable: false, entres: [], sortis: [] });
    expect(comparer(entree({ a: avant.a, b: avant.b, avant: { ...avant, relation: "molécule" } })).difference).toBeNull();
  });
});

describe("la phrase de lecture", () => {
  it("sujet, relation, objet, d'après une source ; calculée, par sa règle", () => {
    expect(phraseDeLecture({ sujet: "Résine", relation: "contient", objet: "Terpène", sources: [{ sigle: "L", texte: "LOTUS" }] })).toBe("Résine — contient — Terpène, d'après LOTUS (L)");
    expect(phraseDeLecture({ sujet: "Résine", relation: "contient", objet: "Terpène", sources: [{ sigle: "P", texte: "un pont proposé" }] })).toContain("(P, non établi)");
    expect(phraseDeLecture({ sujet: "A", relation: "nomme", objet: "B", regle: "Le nom est dans le texte." })).toBe("A — nomme — B, calculé par la règle « Le nom est dans le texte » (D, non établi)");
  });
  it("sans source ni règle, aucune phrase", () => {
    expect(phraseDeLecture({ sujet: "A", relation: "contient", objet: "B" })).toBeNull();
    expect(phraseDeLecture({ sujet: "A", relation: "contient", objet: "B", sources: [{ sigle: "B", texte: " " }] })).toBeNull();
  });
  it("chaque catégorie qui porte des marques a son verbe", () => {
    const sansVerbe = Object.values(CATEGORIES).flat().map(c => c.cle).filter(c => !verbeDeLaCategorie(c));
    // L'odeur décrite et les noms sont des listes, pas des marques.
    expect([...new Set(sansVerbe)]).toEqual(["odeur_decrite", "noms"]);
  });
});

it("le nom latin sans auteur se lit comme au nettoyage, et ne corrige aucune orthographe", () => {
  for (const n of ["Zorbalia fictiva (L.) Aut.", "Zorbalia fictiva", "Zorbalia fictiva subsp. minor (Aut. ex B.) C.", "Zorbalia fictiva Aut. & Bot."]) expect(nomLatinSansAuteur(n), n).toBe(nomSansAuteur(n));
  expect(nomLatinSansAuteur("Zorbalia x fictiva")).toBe("Zorbalia × fictiva");
  for (const n of ["Zorbalia", "Zorbalia sp.", "Zorbalia Aut.", "", null, "résine de zorbalia"]) expect(nomLatinSansAuteur(n), String(n)).toBeNull();
  expect(nomLatinSansAuteur("Zorbalia carterii")).not.toBe(nomLatinSansAuteur("Zorbalia carteri"));
  expect(listeDeTextes('["a","a"," b "]')).toEqual(["a", "b"]);
  expect(listeDeTextes(null)).toEqual([]);
});
