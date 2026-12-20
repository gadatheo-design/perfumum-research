/**
 * Lot N4a, 1.4 d : transformation_recipe_impacts (les mêmes transformations données en masse aux
 * recettes, sans source) est vidée par n4-transformations.mjs. La page d'une recette, et l'onglet
 * « Impacts recettes » des transformations, montrent à la place une liste calculée : les
 * transformations (molecular_transformations, pyrolysis_transformations) dont la molécule source
 * est une molécule de la recette. Lien « déduit » (D) : jamais enregistré, toujours dit calculé.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";

const ID = 9_747_000;
const RECETTE = ID + 1;
const AUTRE_RECETTE = ID + 2;
const M = (n: number) => ID + 10 + n;
const MT = ID + 100;
const MT_AILLEURS = ID + 101;
const PY = ID + 200;
const J = "n4calc";

const publique = () => appRouter.createCaller(createPublicContext()) as any;
const admin = () =>
  appRouter.createCaller({
    ...createPublicContext(),
    user: { id: 1, openId: "n4-calc-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
  }) as any;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

async function nettoyer() {
  await sql("DELETE FROM transformation_recipe_impacts WHERE recette_id IN (?, ?)", [RECETTE, AUTRE_RECETTE]);
  await sql("DELETE FROM molecules_recettes WHERE recette_id IN (?, ?)", [RECETTE, AUTRE_RECETTE]);
  await sql("DELETE FROM molecular_transformations WHERE id IN (?, ?)", [MT, MT_AILLEURS]);
  await sql("DELETE FROM pyrolysis_transformations WHERE id = ?", [PY]);
  await sql("DELETE FROM recettes WHERE id IN (?, ?)", [RECETTE, AUTRE_RECETTE]);
  await sql("DELETE FROM molecules WHERE id BETWEEN ? AND ?", [M(0), M(9)]);
}

describe("lot N4a : les transformations d'une recette sont calculées, jamais lues d'une table d'impacts", () => {
  beforeAll(async () => {
    await nettoyer();
    for (const [n, nom] of [[1, "Linalol"], [2, "Oxyde de linalol"], [3, "Limonène"], [4, "Benzène"], [5, "Vanilline"]] as const) {
      await sql("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(n), `${nom} ${J}`]);
    }
    await sql("INSERT INTO recettes (id, name, category) VALUES (?, ?, 'tabac'), (?, ?, 'tabac')", [RECETTE, `Recette ${J}`, AUTRE_RECETTE, `Autre ${J}`]);
    // La recette contient le linalol et le limonène ; l'autre, la vanilline.
    await sql("INSERT INTO molecules_recettes (recette_id, molecule_id) VALUES (?, ?), (?, ?), (?, ?)", [RECETTE, M(1), RECETTE, M(3), AUTRE_RECETTE, M(5)]);
    await sql(
      `INSERT INTO molecular_transformations (id, source_molecule_id, source_molecule_name, product_molecule_id, product_molecule_name, transformation_type, temperature_optimal)
       VALUES (?, ?, 'linalol écrit', ?, 'oxyde écrit', 'oxidation', 120), (?, ?, 'vanilline', NULL, 'gaïacol', 'pyrolysis', NULL)`,
      [MT, M(1), M(2), MT_AILLEURS, M(5)]
    );
    await sql(
      "INSERT INTO pyrolysis_transformations (id, source_molecule, product_molecule, source_molecule_id, product_molecule_id, temperature_range, mechanism) VALUES (?, 'limonène', 'benzène', ?, ?, '600-800', 'aromatisation')",
      [PY, M(3), M(4)]
    );
    // Un impact posé en masse, vers une transformation sans rapport avec la recette : jamais lu.
    await sql("INSERT INTO transformation_recipe_impacts (transformation_id, recette_id, impact_type, impact_description) VALUES (?, ?, 'major', ?)", [
      MT_AILLEURS, RECETTE, `impact en masse ${J}`,
    ]);
  });

  afterAll(nettoyer);

  it("la page d'une recette reçoit les transformations de ses molécules, dites calculées", async () => {
    const r = await publique().research.getTransformationsAffectingRecipe(RECETTE);
    expect(r.success).toBe(true);
    expect(r.provenance).toBe("D");
    expect(r.calcule).toBe(true);
    const vues = r.transformations.map((t: any) => [t.table_origine, Number(t.transformation_id)]);
    expect(vues).toEqual([
      ["pyrolysis_transformations", PY],
      ["molecular_transformations", MT],
    ]);
    const oxydation = r.transformations.find((t: any) => Number(t.transformation_id) === MT);
    expect(oxydation).toMatchObject({ source_molecule_name: `Linalol ${J}`, product_molecule_name: `Oxyde de linalol ${J}`, transformation_type: "oxidation" });
    expect(JSON.stringify(r)).not.toContain("impact en masse");
    expect(r.transformations.every((t: any) => t.impact_type === undefined)).toBe(true);
  });

  it("l'onglet « Impacts recettes » liste les mêmes couples, par page, calculés", async () => {
    const page = await publique().research.getTransformationRecipeImpacts({ limit: 200 });
    expect(page.calcule).toBe(true);
    const miennes = page.impacts.filter((i: any) => [RECETTE, AUTRE_RECETTE].includes(Number(i.recette_id)));
    expect(miennes.map((i: any) => [Number(i.recette_id), i.table_origine, Number(i.transformation_id)]).sort()).toEqual(
      [
        [AUTRE_RECETTE, "molecular_transformations", MT_AILLEURS],
        [RECETTE, "molecular_transformations", MT],
        [RECETTE, "pyrolysis_transformations", PY],
      ].sort()
    );
    expect(JSON.stringify(page)).not.toContain("impact en masse");
    const parTransformation = await publique().research.getTransformationRecipeImpacts({ transformationId: MT_AILLEURS });
    expect(parTransformation.impacts.map((i: any) => Number(i.recette_id))).toEqual([AUTRE_RECETTE]);
    expect((await publique().research.getTransformationRecipeImpacts({ impactType: "major" })).total).toBe(0);

    const recettes = await publique().research.getRecipesAffectedByTransformation(MT_AILLEURS);
    expect(recettes.recipes.map((r: any) => Number(r.id))).toEqual([AUTRE_RECETTE]);
    const stats = await publique().research.getTransformationImpactStats();
    expect(stats.calcule).toBe(true);
    expect(stats.stats.impactCounts).toEqual([]);
  });

  it("plus aucune écriture d'impact", async () => {
    await expect(
      admin().research.createTransformationRecipeImpact({ transformationId: MT, recetteId: RECETTE, impactType: "major" })
    ).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    await expect(admin().research.deleteTransformationRecipeImpact({ id: 1 })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
    const [{ n }] = await sql("SELECT COUNT(*) AS n FROM transformation_recipe_impacts WHERE recette_id = ?", [RECETTE]);
    expect(Number(n)).toBe(1);
  });
});
