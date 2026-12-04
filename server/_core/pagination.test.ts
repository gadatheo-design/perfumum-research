import { describe, expect, it } from "vitest";
import { z } from "zod";
import { PAGE_LIMIT_DEFAULT, PAGE_LIMIT_MAX, pageInput, sliceToPage, toPage } from "./pagination";

describe("pagination", () => {
  const schema = z.object(pageInput);

  it("applique 100 lignes par défaut et refuse plus de 1 000", () => {
    expect(schema.parse({})).toEqual({ limit: PAGE_LIMIT_DEFAULT, offset: 0 });
    expect(PAGE_LIMIT_DEFAULT).toBe(100);
    expect(schema.safeParse({ limit: PAGE_LIMIT_MAX }).success).toBe(true);
    expect(schema.safeParse({ limit: PAGE_LIMIT_MAX + 1 }).success).toBe(false);
    expect(schema.safeParse({ limit: 0 }).success).toBe(false);
    expect(schema.safeParse({ offset: -1 }).success).toBe(false);
  });

  it("annonce la page suivante tant qu'il reste des lignes", () => {
    expect(toPage([1, 2], 5, 2, 0).nextOffset).toBe(2);
    expect(toPage([5], 5, 2, 4).nextOffset).toBeNull();
    expect(toPage([], 0, 100, 0)).toEqual({ items: [], total: 0, limit: 100, offset: 0, nextOffset: null });
  });

  it("découpe une liste en mémoire", () => {
    expect(sliceToPage([1, 2, 3, 4, 5], 2, 2)).toEqual({ items: [3, 4], total: 5, limit: 2, offset: 2, nextOffset: 4 });
  });
});
