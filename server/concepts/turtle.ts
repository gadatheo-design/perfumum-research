/** Lot V1 : le vocabulaire en SKOS, écrit en Turtle. Une fonction pure : mêmes concepts, même date, même fichier. */
import { LICENCE_DU_VOCABULAIRE, URI_DU_SCHEMA, uriDuConcept, type ConceptDuVocabulaire, type TypeDAlignement } from "../../shared/concepts";

const texte = (t: string, langue: string | null = "fr") => {
  const s = t.replace(/[\\"]/g, "\\$&").replace(/\n/g, "\\n").replace(/\r/g, "\\r").replace(/\t/g, "\\t").replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, "");
  return `"${s}"${langue ? `@${langue}` : ""}`;
};
// Une adresse externe ne ferme jamais son chevron.
const iri = (u: string) => `<${u.replace(/[\u0000-\u0020<>"{}|^`\\]/g, encodeURIComponent)}>`;
const bloc = (sujet: string, proprietes: Array<[string, string]>) => `${iri(sujet)} ${proprietes.map(([p, o]) => `${p} ${o}`).join(" ;\n    ")} .`;

const LIBELLES = { "préféré": "skos:prefLabel", synonyme: "skos:altLabel", "caché": "skos:hiddenLabel" } as const;
const ALIGNEMENTS: Record<TypeDAlignement, string> = { alignement_exact: "skos:exactMatch", alignement_proche: "skos:closeMatch", alignement_plus_large: "skos:broadMatch" };

export function ecrireTurtle(tous: ConceptDuVocabulaire[], le: string): string {
  // Un brouillon n'est pas public ; un retiré garde son adresse, avec la mention.
  const concepts = tous.filter(c => c.statut !== "brouillon").sort((a, b) => (a.cle < b.cle ? -1 : 1));
  const publies = new Set(concepts.filter(c => c.statut === "publié").map(c => c.cle));
  const versPublie = (c: ConceptDuVocabulaire, type: string) => c.liens.filter(l => l.type === type && l.cle && publies.has(l.cle));
  const tetes = concepts.filter(c => publies.has(c.cle) && !versPublie(c, "plus_large").length);

  const blocs = concepts.map(c => {
    const p: Array<[string, string]> = [["a", "skos:Concept"], ["skos:inScheme", iri(URI_DU_SCHEMA)]];
    for (const l of c.libelles) p.push([LIBELLES[l.genre], texte(l.forme, l.langue)]);
    if (c.definition) p.push(["skos:definition", texte(c.definition)]);
    if (c.note) p.push(["skos:scopeNote", texte(c.note)]);
    if (c.definitionSource) p.push(["dct:source", texte(`PERFUMUM, ${c.definitionSource}`, null)]);
    if (c.statut === "retiré") {
      p.push(["owl:deprecated", "true"]);
      if (c.remplacePar && publies.has(c.remplacePar)) p.push(["dct:isReplacedBy", iri(uriDuConcept(c.remplacePar))]);
    } else {
      if (tetes.includes(c)) p.push(["skos:topConceptOf", iri(URI_DU_SCHEMA)]);
      for (const l of versPublie(c, "plus_large")) p.push(["skos:broader", iri(uriDuConcept(l.cle!))]);
      for (const l of versPublie(c, "associé")) p.push(["skos:related", iri(uriDuConcept(l.cle!))]);
      for (const l of c.liens) if (l.uri && l.type in ALIGNEMENTS) p.push([ALIGNEMENTS[l.type as TypeDAlignement], iri(l.uri)]);
    }
    return bloc(uriDuConcept(c.cle), p);
  });

  return [
    "@prefix skos: <http://www.w3.org/2004/02/skos/core#> .",
    "@prefix dct: <http://purl.org/dc/terms/> .",
    "@prefix owl: <http://www.w3.org/2002/07/owl#> .",
    "@prefix xsd: <http://www.w3.org/2001/XMLSchema#> .",
    "",
    bloc(URI_DU_SCHEMA, [
      ["a", "skos:ConceptScheme"],
      ["dct:title", texte("Vocabulaire PERFUMUM")],
      ["dct:creator", texte("PERFUMUM", null)],
      ["dct:license", iri(LICENCE_DU_VOCABULAIRE.url)],
      ["dct:modified", `"${le.slice(0, 10)}"^^xsd:date`],
      ...tetes.map((c): [string, string] => ["skos:hasTopConcept", iri(uriDuConcept(c.cle))]),
    ]),
    ...blocs,
    "",
  ].join("\n\n");
}
