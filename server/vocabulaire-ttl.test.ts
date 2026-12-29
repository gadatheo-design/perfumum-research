/** Lot V1 : le fichier SKOS, relu par un lecteur de Turtle (n3, dépendance de développement). Sans base. */
import { describe, expect, it } from "vitest";
// @ts-ignore : n3 n'a pas de types ici, il ne sert qu'aux tests et à l'outil des propositions.
import { Parser } from "n3";
import { ecrireTurtle } from "./concepts/turtle";
import { URI_DU_SCHEMA, uriDuConcept, type ConceptDuVocabulaire } from "../shared/concepts";

const SKOS = "http://www.w3.org/2004/02/skos/core#";
const concept = (cle: string, reste: Partial<ConceptDuVocabulaire> = {}): ConceptDuVocabulaire => ({
  id: 1, cle, statut: "publié", definition: null, definitionSource: null, note: null, categorie: null, remplacePar: null,
  libelles: [{ forme: cle, langue: "fr", genre: "préféré", source: null }], liens: [], origines: [], ...reste,
});
const lire = (cs: ConceptDuVocabulaire[]) => new Parser({ format: "text/turtle" }).parse(ecrireTurtle(cs, "2026-12-29T10:00:00.000Z")) as Array<{ subject: any; predicate: any; object: any }>;
const objets = (q: ReturnType<typeof lire>, s: string, p: string) => q.filter(x => x.subject.value === s && x.predicate.value === p).map(x => x.object);

describe("le fichier SKOS", () => {
  const piege = 'Une « définition » avec "guillemets", \\ barre\net retour\tà la ligne';
  const q = lire([
    concept("zorbalage", {
      definition: piege,
      definitionSource: "glossary:1",
      libelles: [
        { forme: "Zorbalage", langue: "fr", genre: "préféré", source: null },
        { forme: "Zorbaling", langue: "en", genre: "préféré", source: null },
        { forme: "sorbal", langue: null, genre: "synonyme", source: null },
        { forme: "zorbalaje", langue: "fr", genre: "caché", source: null },
      ],
      liens: [
        { type: "plus_large", cle: "mirvane", uri: null },
        { type: "associé", cle: "tolque", uri: null },
        { type: "plus_large", cle: "brouillonne", uri: null },
        { type: "alignement_proche", cle: null, uri: "http://data.odeuropa.eu/vocabulary/olfactory-objects/267" },
      ],
    }),
    concept("mirvane"),
    concept("tolque"),
    concept("vieux", { statut: "retiré", remplacePar: "mirvane" }),
    concept("brouillonne", { statut: "brouillon" }),
  ]);
  const z = uriDuConcept("zorbalage");

  it("le schéma porte sa licence, sa date et ses têtes", () => {
    expect(objets(q, URI_DU_SCHEMA, "http://purl.org/dc/terms/license")[0].value).toBe("https://creativecommons.org/licenses/by/4.0/");
    expect(objets(q, URI_DU_SCHEMA, "http://purl.org/dc/terms/modified")[0].value).toBe("2026-12-29");
    expect(objets(q, URI_DU_SCHEMA, `${SKOS}hasTopConcept`).map(o => o.value).sort()).toEqual([uriDuConcept("mirvane"), uriDuConcept("tolque")]);
  });
  it("les textes reviennent caractère pour caractère, avec leur langue ; une langue inconnue n'en reçoit pas", () => {
    expect(objets(q, z, `${SKOS}definition`)[0]).toMatchObject({ value: piege, language: "fr" });
    expect(objets(q, z, `${SKOS}prefLabel`).map(o => [o.value, o.language])).toEqual([["Zorbalage", "fr"], ["Zorbaling", "en"]]);
    expect(objets(q, z, `${SKOS}altLabel`).map(o => [o.value, o.language])).toEqual([["sorbal", ""]]);
    expect(objets(q, z, `${SKOS}hiddenLabel`)[0].value).toBe("zorbalaje");
  });
  it("liens : plus large, associé, alignement ; rien ne mène à un brouillon, qui n'est pas dans le fichier", () => {
    expect(objets(q, z, `${SKOS}broader`).map(o => o.value)).toEqual([uriDuConcept("mirvane")]);
    expect(objets(q, z, `${SKOS}related`).map(o => o.value)).toEqual([uriDuConcept("tolque")]);
    expect(objets(q, z, `${SKOS}closeMatch`)[0].value).toContain("odeuropa.eu");
    expect(JSON.stringify(q)).not.toContain("brouillonne");
  });
  it("un concept retiré garde son adresse, marqué, avec son remplaçant", () => {
    expect(objets(q, uriDuConcept("vieux"), "http://www.w3.org/2002/07/owl#deprecated")[0].value).toBe("true");
    expect(objets(q, uriDuConcept("vieux"), "http://purl.org/dc/terms/isReplacedBy")[0].value).toBe(uriDuConcept("mirvane"));
  });
});
