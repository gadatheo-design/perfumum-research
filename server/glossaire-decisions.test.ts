/**
 * Lot V1 : le fichier des décisions du vocabulaire (deploy/glossaire/), sans base. Termes inventés.
 * Une faute refuse le fichier entier : `lireDecisions` rend alors des erreurs et aucun concept.
 */
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { COLONNES, VOCABULAIRES_ODEUROPA, ecrireTsv, lireDecisions, lirePropositions, lireTsv, proposer } from "../deploy/glossaire/commun.mjs";
import { lireArguments } from "../deploy/glossaire/v1-ecrire.mjs";

type Ligne = Record<string, string>;
const ligne = (origine: string, terme: string, reste: Ligne = {}): Ligne => ({ origine, terme, empreinte: `e-${origine}`, ...reste });
const etat = (lignes: Ligne[], reste: Record<string, unknown> = {}) => ({
  lignes: new Map(lignes.map(l => [l.origine, { terme: l.terme, definition: `Définition de ${l.terme}`, categorie: "technique", empreinte: `e-${l.origine}` }])),
  concepts: [],
  liens: [],
  ...reste,
});
const garder = (origine: string, terme: string, cle: string, reste: Ligne = {}) => ligne(origine, terme, { decision: "garder", cle, ...reste });
const lire = (lignes: Ligne[], reste: Record<string, unknown> = {}) => lireDecisions(lireTsv(ecrireTsv(lignes, COLONNES)), etat(lignes, reste)) as any;
const refuse = (lignes: Ligne[], motif: RegExp, reste: Record<string, unknown> = {}) => {
  const r = lire(lignes, reste);
  expect(r.erreurs.join("\n")).toMatch(motif);
  expect(r.concepts).toEqual([]);
};

describe("le fichier se relit tel qu'il est écrit", () => {
  it("tabulations et retours à la ligne d'une cellule deviennent des espaces", () => {
    const relu = lireTsv(ecrireTsv([ligne("glossary:1", "zor\tbal\nage")], COLONNES));
    expect(relu[0]).toMatchObject({ origine: "glossary:1", terme: "zor bal age", decision: "" });
  });
  it("une colonne absente se dit", () => {
    expect(() => lireTsv("origine\tterme\nglossary:1\tzorbal")).toThrow(/decision/);
  });
});

describe("les propositions de la liste", () => {
  it("un terme présent deux fois, à la casse et aux accents près, est signalé ; la décision reste vide", () => {
    const l = proposer([
      { origine: "glossary:1", terme: "Zorbalage", categorie: "technique", definition: "a", empreinte: "x" },
      { origine: "glossary_terms:4", terme: "zorbalâge", categorie: "général", definition: "b", empreinte: "y" },
      { origine: "glossary:2", terme: "Mirvane sèche", categorie: "concept", definition: "c", empreinte: "z" },
    ]) as Ligne[];
    expect(l[0]).toMatchObject({ doubles: "glossary_terms:4", propose_decision: "garder", propose_cle: "zorbalage", decision: "", cle: "" });
    expect(l[1]).toMatchObject({ doubles: "glossary:1", propose_decision: "réunir", propose_cle: "zorbalage" });
    expect(l[2]).toMatchObject({ doubles: "", propose_decision: "garder", propose_cle: "mirvane-seche" });
  });
});

describe("ce que les décisions deviennent", () => {
  it("un terme de glossary est publié, un terme d'un autre glossaire entre en brouillon ; un statut écrit l'emporte", () => {
    const r = lire([garder("glossary:1", "Zorbalage", "zorbalage"), garder("glossary_terms:1", "Mirvane", "mirvane"), garder("glossary_terms:2", "Tolque", "tolque", { statut: "publié" })]);
    expect(r.erreurs).toEqual([]);
    expect(Object.fromEntries(r.concepts.map((c: any) => [c.cle, c.statut]))).toEqual({ zorbalage: "publié", mirvane: "brouillon", tolque: "publié" });
  });
  it("libellés : langue française par défaut, @en, @? pour une langue non renseignée ; source gardée", () => {
    const r = lire([garder("glossary:1", "Zorbalage", "zorbalage", { terme_prefere: "Zorbalage | Zorbaling@en", synonymes: "zorbalure | sorbal@?", caches: "zorbalaje" })]);
    expect(r.concepts[0].libelles).toEqual([
      { forme: "Zorbalage", langue: "fr", genre: "préféré", source: "glossary:1" },
      { forme: "Zorbaling", langue: "en", genre: "préféré", source: "glossary:1" },
      { forme: "zorbalure", langue: "fr", genre: "synonyme", source: "glossary:1" },
      { forme: "sorbal", langue: null, genre: "synonyme", source: "glossary:1" },
      { forme: "zorbalaje", langue: "fr", genre: "caché", source: "glossary:1" },
    ]);
  });
  it("réunir : un seul concept, deux origines ; le terme réuni devient un synonyme ; la définition est celle que Ted désigne", () => {
    const l = [garder("glossary:1", "Zorbalage", "zorbalage"), ligne("glossary_terms:1", "Zorbalure", { decision: "réunir", cle: "zorbalage", definition: "oui" })];
    const r = lire(l);
    expect(r.erreurs).toEqual([]);
    expect(r.concepts).toHaveLength(1);
    expect(r.concepts[0]).toMatchObject({ definition: "Définition de Zorbalure", definitionSource: "glossary_terms:1", statut: "publié" });
    expect(r.concepts[0].origines.map((o: any) => o.ref)).toEqual(["glossary:1", "glossary_terms:1"]);
    expect(r.concepts[0].libelles).toContainEqual({ forme: "Zorbalure", langue: "fr", genre: "synonyme", source: "glossary_terms:1" });
  });
  it("« associé » est gardé une fois, écrit d'un côté ou des deux", () => {
    const r = lire([garder("glossary:1", "Zorbalage", "zorbalage", { associes: "mirvane" }), garder("glossary:2", "Mirvane", "mirvane", { associes: "zorbalage" })]);
    expect(r.concepts.flatMap((c: any) => c.liens)).toEqual([{ type: "associé", cible: "zorbalage" }]);
  });
  it("sans décision hors de glossary, et « écarter » : rien n'entre, tout est compté", () => {
    const r = lire([ligne("glossary_terms:1", "Mirvane"), ligne("glossary:1", "Zorbalage", { decision: "écarter" })]);
    expect(r).toMatchObject({ erreurs: [], concepts: [], sansDecision: ["glossary_terms:1"], ecartes: ["glossary:1"] });
  });
});

describe("chaque refus", () => {
  const z = (reste: Ligne = {}) => garder("glossary:1", "Zorbalage", "zorbalage", reste);
  const m = (reste: Ligne = {}) => garder("glossary:2", "Mirvane", "mirvane", reste);
  const t = (reste: Ligne = {}) => garder("glossary:3", "Tolque", "tolque", reste);
  it("un terme de glossary sans décision", () => refuse([ligne("glossary:1", "Zorbalage")], /glossary:1.*sans décision/));
  it("un terme de glossary absent du fichier", () => {
    const l = [z()];
    const r = lireDecisions(lireTsv(ecrireTsv(l, COLONNES)), etat([...l, m()])) as any;
    expect(r.erreurs.join()).toMatch(/glossary:2.*absent du fichier/);
  });
  it("une décision inconnue", () => refuse([z({ decision: "peut-être" })], /décision inconnue/));
  it("deux préférés dans une langue", () => refuse([z({ terme_prefere: "Zorbalage | Zorbal" })], /deux termes préférés.*fr/));
  it("une forme à la fois préférée et synonyme", () => refuse([z({ synonymes: "Zorbalage" })], /à la fois/));
  it("une boucle de termes plus larges", () => refuse([z({ plus_large: "mirvane" }), m({ plus_large: "tolque" }), t({ plus_large: "zorbalage" })], /boucle/));
  it("un concept plus large que lui-même", () => refuse([z({ plus_large: "zorbalage" })], /boucle/));
  it("une boucle qui passe par la base", () =>
    refuse([z({ plus_large: "ancien" })], /boucle/, { concepts: [{ cle: "ancien" }], liens: [{ de: "ancien", type: "plus_large", vers: "zorbalage" }] }));
  it("plus large et associé, même à deux pas", () => refuse([z({ plus_large: "mirvane", associes: "tolque" }), m({ plus_large: "tolque" }), t()], /plus large.*associé/));
  it("une clé qui n'existe pas", () => refuse([z({ plus_large: "inconnu" })], /« inconnu »/));
  it("réunir avec une clé que personne ne garde", () => refuse([z(), ligne("glossary:2", "Mirvane", { decision: "réunir", cle: "perdu" })], /« perdu »/));
  it("une clé gardée deux fois", () => refuse([z(), m({ cle: "zorbalage" })], /gardée deux fois/));
  it("une clé mal écrite", () => refuse([z({ cle: "Zorbalâge" })], /clé/));
  it("une clé déjà donnée ne change plus", () => refuse([z()], /permanente/, { concepts: [{ cle: "zorbal" }], rattachements: new Map([["glossary:1", "zorbal"]]) }));
  it("une ligne d'origine changée depuis la liste", () => refuse([z({ empreinte: "vieille" })], /a changé/));
  it("une ligne d'origine disparue", () => {
    const r = lireDecisions(lireTsv(ecrireTsv([z()], COLONNES)), etat([])) as any;
    expect(r.erreurs.join()).toMatch(/n'est plus dans la base/);
  });
  it("deux définitions différentes sans choix", () => refuse([z(), ligne("glossary:2", "Mirvane", { decision: "réunir", cle: "zorbalage" })], /deux définitions/));
  it("un statut inconnu", () => refuse([z({ statut: "caché" })], /statut/));
  it("un remplaçant qui n'existe pas", () => refuse([z({ statut: "retiré", remplace_par: "inconnu" })], /« inconnu »/));
});

describe("les propositions d'Odeuropa", () => {
  const uri = `${VOCABULAIRES_ODEUROPA["olfactory-objects"]}267`;
  const entete = "cle\tterme\turi\tforme_commune\tregle\tpropose_type\tavertissement\tdecision\ttype";
  const p = (...l: string[]) => lirePropositions([entete, ...l].join("\n"), new Set(["zorbalage"])) as any;
  it("seul un « oui » entre", () => {
    const r = p(`zorbalage\tZorbalage\t${uri}\tzorbalage\tlibellé entier\talignement_proche\t\toui\t`, `zorbalage\tZorbalage\t${uri}9\tzorbalage\t\talignement_proche\t\t\t`);
    expect(r).toMatchObject({ erreurs: [], liens: [{ cle: "zorbalage", type: "alignement_proche", uri }], sansDecision: 1 });
  });
  it("un type, une clé, une adresse ou une décision hors des listes refusent le fichier", () => {
    for (const [l, motif] of [
      [`zorbalage\t\t${uri}\t\t\t\t\toui\tidentique`, /type/],
      [`inconnu\t\t${uri}\t\t\talignement_proche\t\toui\t`, /« inconnu »/],
      ["zorbalage\t\thttps://exemple.test/1\t\t\talignement_proche\t\toui\t", /adresse/],
      [`zorbalage\t\t${uri}\t\t\talignement_proche\t\tpeut-être\t`, /décision/],
    ] as const) {
      const r = p(l);
      expect(r.erreurs.join()).toMatch(motif);
      expect(r.liens).toEqual([]);
    }
  });
});

describe("une définition réécrite par Ted", () => {
  it("un texte dans la colonne definition remplace celui du glossaire ; il n'a pas de ligne d'origine", () => {
    const r = lire([garder("glossary:1", "Zorbalage", "zorbalage", { definition: "Une définition réécrite." }), ligne("glossary_terms:1", "Zorbalure", { decision: "réunir", cle: "zorbalage" })]);
    expect(r.erreurs).toEqual([]);
    expect(r.concepts[0]).toMatchObject({ definition: "Une définition réécrite.", definitionSource: null });
  });
  it("un mot seul autre que « oui » et « non » est refusé, jamais ignoré", () => {
    refuse([garder("glossary:1", "Zorbalage", "zorbalage", { definition: "ouii" })], /definition/);
  });
});

describe("le fichier se donne, il n'est jamais cherché dans le dépôt", () => {
  it.each(["v1-decisions.tsv", "v1-odeuropa.tsv"])("sans --fichier, ou vide : %s est refusé, et le message dit où le poser", nom => {
    for (const argv of [[], ["--appliquer"], ["--fichier="]]) expect(() => lireArguments(argv, nom)).toThrow(`--fichier=/etc/secrets/${nom}`);
  });
  it("un fichier absent se dit ; un fichier donné est lu", () => {
    const dossier = mkdtempSync(path.join(os.tmpdir(), "perfumum-v1-"));
    try {
      const fichier = path.join(dossier, "a.tsv");
      expect(() => lireArguments([`--fichier=${fichier}`], "v1-decisions.tsv")).toThrow(/Fichier absent/);
      writeFileSync(fichier, "zorbal");
      expect(lireArguments([`--fichier=${fichier}`, "--appliquer"], "v1-decisions.tsv")).toEqual({ appliquer: true, texte: "zorbal" });
    } finally {
      rmSync(dossier, { recursive: true, force: true });
    }
  });
});
