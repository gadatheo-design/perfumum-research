/** Lot V1 : ce que l'outil des propositions rapproche, et ce qu'il laisse. Vocabulaire inventé, sans réseau. */
import path from "node:path";
import { describe, expect, it } from "vitest";
import { ECARTES, cheminsDeProposer, indexer, lireVocabulaire, proposer } from "../tools/odeuropa";
import { VOCABULAIRES_ODEUROPA } from "../deploy/glossaire/commun.mjs";

const D = VOCABULAIRES_ODEUROPA["olfactory-objects"];
const concepts = lireVocabulaire(
  `@prefix skos: <http://www.w3.org/2004/02/skos/core#> . @prefix owl: <http://www.w3.org/2002/07/owl#> . @prefix o: <${D}> .
   o:1 a skos:Concept ; skos:prefLabel "Zorbal"@fr, "Zorbale"@en ; owl:sameAs <http://www.wikidata.org/entity/Q9> .
   o:2 a skos:Concept ; skos:prefLabel "Poudre"@fr .
   o:3 a skos:Concept ; skos:prefLabel "Bâton de zorbal sec"@fr .
   o:396 a skos:Concept ; skos:prefLabel "Tolque"@fr ; owl:sameAs <http://www.wikidata.org/entity/Q8> .
   <https://ailleurs.test/1> a skos:Concept ; skos:prefLabel "Zorbal"@fr .`,
  D
);
const pour = (forme: string, langue = "fr") => proposer([{ cle: "x", terme: forme, formes: [{ forme, langue }] }], concepts).map(p => [p.uri.slice(D.length), p.regle]);

describe("les propositions", () => {
  it("le libellé entier, puis les mots entiers d'un libellé plus long", () => {
    expect(pour("zorbal")).toEqual([["1", "libellé entier"], ["3", "mots contenus dans un libellé plus long"]]);
  });
  it("ni un accent de moins, ni un morceau de mot, ni une autre langue", () => {
    expect(pour("poudré")).toEqual([]);
    expect(pour("zorb")).toEqual([]);
    expect(pour("zorbale")).toEqual([]);
    expect(pour("zorbal", "?")).toEqual([]);
  });
  it("jamais « exact » ; un rattachement en conflit porte son avertissement et n'entre pas dans l'index", () => {
    const [p] = proposer([{ cle: "x", terme: "Tolque", formes: [{ forme: "Tolque", langue: "fr" }] }], concepts);
    expect(p).toMatchObject({ propose_type: "alignement_proche", avertissement: ECARTES[`${D}396`] });
    expect(indexer(concepts)).toBe(`Q9\t${D}1`);
  });
});

describe("les fichiers de Ted", () => {
  const racine = path.resolve(import.meta.dirname, "..");
  it("par défaut, dans data/, que git ignore ; sinon, là où les options le disent", () => {
    expect(cheminsDeProposer([])).toEqual({ decisions: path.join(racine, "data/v1-decisions.tsv"), sortie: path.join(racine, "data/v1-odeuropa.tsv") });
    expect(cheminsDeProposer(["--decisions=/tmp/a.tsv", "--sortie=/tmp/b.tsv"])).toEqual({ decisions: "/tmp/a.tsv", sortie: "/tmp/b.tsv" });
  });
});
