import { describe, expect, it } from "vitest";
import { readJsonColumn, readJsonList } from "./jsonColumn";

describe("readJsonColumn", () => {
  it("rend telle quelle une valeur déjà décodée (colonne JSON)", () => {
    const value = { a: 1 };
    expect(readJsonColumn(value)).toBe(value);
    expect(readJsonColumn([])).toEqual([]);
    expect(readJsonColumn(0)).toBe(0);
  });

  it("décode une chaîne (colonne TEXT)", () => {
    expect(readJsonColumn('{"a":1}')).toEqual({ a: 1 });
  });

  it("donne la valeur de repli pour une valeur absente, vide ou illisible", () => {
    expect(readJsonColumn(null)).toBeNull();
    expect(readJsonColumn(undefined, {})).toEqual({});
    expect(readJsonColumn("  ")).toBeNull();
    expect(readJsonColumn("{pas du json", "repli")).toBe("repli");
  });
});

describe("readJsonList", () => {
  it("accepte une liste décodée ou en chaîne", () => {
    expect(readJsonList([1, 2])).toEqual([1, 2]);
    expect(readJsonList("[1,2]")).toEqual([1, 2]);
  });

  it("donne une liste vide pour tout le reste", () => {
    expect(readJsonList(null)).toEqual([]);
    expect(readJsonList({ a: 1 })).toEqual([]);
    expect(readJsonList('"texte"')).toEqual([]);
    expect(readJsonList("[1,")).toEqual([]);
  });
});
