import { describe, expect, it } from "vitest";
import { validateQidsByCas, type QidCandidate } from "./wikidata-qid-validation";

const mol = (id: number, cas: string | null, qid: string | null): QidCandidate => ({
  id,
  name: `molécule ${id}`,
  cas_number: cas,
  wikidata_qid: qid,
});
const item = (qid: string) => ({ value: `http://www.wikidata.org/entity/${qid}` });

describe("validateQidsByCas", () => {
  it("classe 4 molécules en deux requêtes SPARQL", async () => {
    const queries: string[] = [];
    const results = await validateQidsByCas(
      [mol(1, "78-70-6", "Q410932"), mol(2, "5989-27-5", "Q999"), mol(3, "106-24-1", null), mol(4, "000-00-0", null)],
      async query => {
        queries.push(query);
        if (query.startsWith("SELECT ?item ?cas")) return [{ item: item("Q410932"), cas: { value: "78-70-6" } }];
        return [
          { cas: { value: "5989-27-5" }, item: item("Q278809"), label: { value: "limonène" } },
          { cas: { value: "106-24-1" }, item: item("Q410836"), label: undefined },
        ];
      }
    );
    expect(queries).toHaveLength(2);
    expect(queries[0]).toContain("wd:Q410932 wd:Q999");
    expect(queries[1]).not.toContain("78-70-6"); // déjà confirmée
    expect(results.map(r => r.status)).toEqual(["valid", "wrong_qid", "missing_qid", "not_found"]);
    expect(results[1]).toMatchObject({ suggestedQid: "Q278809", suggestedLabel: "limonène", suggestedScore: 98 });
  });

  it("ne conclut pas quand Wikidata ne répond pas", async () => {
    const results = await validateQidsByCas([mol(1, "78-70-6", "Q410932"), mol(2, "106-24-1", null)], async () => {
      throw new Error("délai dépassé");
    });
    expect(results.map(r => r.status)).toEqual(["error", "error"]);
  });

  it("n'envoie jamais un identifiant mal formé", async () => {
    const queries: string[] = [];
    const results = await validateQidsByCas([mol(1, '1" } DROP', "Q1 } x"), mol(2, "64-17-5", "Q153")], async query => {
      queries.push(query);
      return [];
    });
    expect(queries.join(" ")).not.toContain("DROP");
    expect(queries[0]).toContain("{ wd:Q153 }");
    expect(results[0].status).toBe("unverifiable");
  });

  it("regroupe par 100", async () => {
    const queries: string[] = [];
    await validateQidsByCas(
      Array.from({ length: 150 }, (_, i) => mol(i, `${1000 + i}-00-0`, null)),
      async query => {
        queries.push(query);
        return [];
      }
    );
    expect(queries).toHaveLength(2);
  });
});
