import { describe, expect, it } from "vitest";
import { loadAllPages } from "../shared/loadAllPages";

describe("loadAllPages", () => {
  const rows = Array.from({ length: 2500 }, (_, i) => i);
  const fetchPage = (calls: number[]) => async (offset: number) => {
    calls.push(offset);
    return { items: rows.slice(offset, offset + 1000), total: rows.length };
  };

  it("réunit toutes les pages, dans l'ordre", async () => {
    const calls: number[] = [];
    expect(await loadAllPages(fetchPage(calls))).toEqual(rows);
    expect(calls).toEqual([0, 1000, 2000]);
  });

  it("ne demande qu'une page quand tout y tient", async () => {
    const calls: number[] = [];
    const all = await loadAllPages(async offset => {
      calls.push(offset);
      return { items: [1, 2], total: 2 };
    });
    expect(all).toEqual([1, 2]);
    expect(calls).toEqual([0]);
  });

  it("gère une liste vide", async () => {
    expect(await loadAllPages(async () => ({ items: [], total: 0 }))).toEqual([]);
  });
});
