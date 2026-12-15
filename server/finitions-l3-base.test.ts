/**
 * Finitions du lot L3 (15.12), petites corrections, sur la base de test :
 * - plants.getEndangered rend une page, avec le total (2,33 Mo au facteur 10 des couples) ;
 * - tabacs.getWithMolecules répondait 500 pour un identifiant qui n'est pas un tabac : la
 *   réponse est vide (null). Il lisait aussi la première ligne comme la liste des lignes
 *   (db.execute rend [lignes, champs]) : un tabac existant rendait null.
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { sql } from "./test-support/litterature/base";

const p = () => appRouter.createCaller(createPublicContext()) as any;

describe("plants.getEndangered : une page, avec le total", () => {
  it("rend une page de 48 plantes au plus, le total et la suite", async () => {
    const page = await p().plants.getEndangered();
    expect(page).toMatchObject({ limit: 48, offset: 0 });
    expect(page.items.length).toBeLessThanOrEqual(48);
    expect(page.total).toBe(page.items.length < 48 ? page.items.length : page.total);
  });

  it("feuillette sans trou ni doublon, dans l'ordre des statuts", async () => {
    const tout = await p().plants.getEndangered({ limit: 200 });
    const ids: number[] = [];
    for (let offset = 0; offset < tout.total; offset++) {
      const page = await p().plants.getEndangered({ limit: 1, offset });
      expect(page.total).toBe(tout.total);
      ids.push(...page.items.map((x: { id: number }) => x.id));
      expect(page.nextOffset).toBe(offset + 1 < tout.total ? offset + 1 : null);
    }
    expect(ids).toEqual(tout.items.map((x: { id: number }) => x.id));
  });

  it("refuse plus de 200 plantes par page ; une liste de statuts vide rend une page vide", async () => {
    await expect(p().plants.getEndangered({ limit: 201 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    expect(await p().plants.getEndangered({ status: [] })).toMatchObject({ items: [], total: 0, nextOffset: null });
  });
});

describe("tabacs.getWithMolecules", () => {
  it("un identifiant qui n'est pas un tabac : une réponse vide, pas une erreur 500", async () => {
    const [{ m }] = await sql("SELECT COALESCE(MAX(id), 0) + 1000 AS m FROM tabacs");
    await expect(p().tabacs.getWithMolecules(Number(m))).resolves.toBeNull();
  });

  it("un tabac : sa fiche et ses molécules", async () => {
    const [tabac] = await sql("SELECT id, name FROM tabacs ORDER BY id LIMIT 1");
    const r = await p().tabacs.getWithMolecules(Number(tabac.id));
    expect(r).toMatchObject({ id: Number(tabac.id), name: tabac.name });
    expect(Array.isArray(r.molecules)).toBe(true);
    // La page n'en lit que les molécules : la note interne du tabac n'y est pas (champ sensible).
    expect(r).not.toHaveProperty("internal_notes");
  });
});
