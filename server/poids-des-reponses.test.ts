/**
 * Poids des réponses publiques (lot P).
 *
 * Sur la base de test à l'échelle (7 473 molécules, 3 782 plantes, 492
 * recettes : TEST_DB_ECHELLE=reelle pnpm test:db:load), aucune procédure
 * publique de lecture ne renvoie plus de 2 Mo — ni à son appel sans argument,
 * ni à la plus grosse page qu'un visiteur peut demander (la plus grande
 * `limit` que sa validation accepte).
 *
 * Sur la base de test ordinaire (trois lignes par table), la mesure ne
 * dirait rien : le test est passé, sauf si POIDS_EXIGER_ECHELLE=1
 * (intégration continue), où il échoue pour ne pas veiller dans le vide.
 *
 * Lancement : pnpm test:poids
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeAllPools } from "./db/mysqlPool";
import { REPONSES_LOURDES_CONNUES } from "./test-support/depassements-connus";
import {
  megabytes,
  moleculeCount,
  RESPONSE_LIMIT_BYTES,
  SCALE_MIN_MOLECULES,
  weighPublicQueries,
  type Weight,
} from "./test-support/poids-des-reponses";

let molecules = 0;
let weights: Weight[] = [];

beforeAll(async () => {
  molecules = await moleculeCount();
  if (molecules >= SCALE_MIN_MOLECULES) weights = await weighPublicQueries();
}, 900_000);

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

describe("poids des réponses publiques, base à l'échelle", () => {
  it("la base de test est à l'échelle", ctx => {
    if (
      molecules < SCALE_MIN_MOLECULES &&
      process.env.POIDS_EXIGER_ECHELLE !== "1"
    ) {
      console.warn(
        `[poids] ${molecules} molécules : base pas à l'échelle, test passé (TEST_DB_ECHELLE=reelle pnpm test:db:load).`
      );
      ctx.skip();
    }
    expect(
      molecules,
      "TEST_DB_ECHELLE=reelle pnpm test:db:load"
    ).toBeGreaterThanOrEqual(SCALE_MIN_MOLECULES);
  });

  it("aucune procédure publique de lecture ne renvoie plus de 2 Mo, hors dépassements connus", ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const heavy = weights
      .filter(weight => (weight.bytes ?? 0) > RESPONSE_LIMIT_BYTES)
      .sort((a, b) => (b.bytes ?? 0) - (a.bytes ?? 0));
    const known = heavy.filter(
      weight => weight.name in REPONSES_LOURDES_CONNUES
    );
    const fresh = heavy
      .filter(weight => !(weight.name in REPONSES_LOURDES_CONNUES))
      .map(
        weight =>
          `${megabytes(weight.bytes ?? 0)}  ${weight.name}  (argument : ${weight.argument}, ${weight.rows ?? "?"} lignes)`
      );
    console.log(
      `[poids] ${new Set(weights.map(weight => weight.name)).size} procédures publiques de lecture, ` +
        `${weights.filter(weight => weight.bytes !== undefined).length} réponses pesées, ${heavy.length} au-dessus de 2 Mo` +
        (known.length
          ? `, dont ${known.length} connues :\n  ${known.map(weight => `${megabytes(weight.bytes ?? 0)}  ${weight.name}  (${REPONSES_LOURDES_CONNUES[weight.name]})`).join("\n  ")}`
          : ".")
    );
    expect(
      fresh,
      `Réponses de plus de 2 Mo :\n  ${fresh.join("\n  ")}\n`
    ).toEqual([]);
  });

  it("la liste des dépassements connus ne garde aucune procédure revenue sous 2 Mo", ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const heavy = new Set(
      weights
        .filter(weight => (weight.bytes ?? 0) > RESPONSE_LIMIT_BYTES)
        .map(weight => weight.name)
    );
    const cured = Object.keys(REPONSES_LOURDES_CONNUES).filter(
      name => !heavy.has(name)
    );
    expect(
      cured,
      `À retirer de REPONSES_LOURDES_CONNUES (server/test-support/depassements-connus.ts) : ${cured.join(", ")}`
    ).toEqual([]);
  });

  it("aucune procédure ne tombe en erreur à l'échelle", ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const failed = weights
      .filter(weight => weight.outcome === "echec")
      .map(weight => `${weight.name} (${weight.argument}) : ${weight.detail}`);
    expect(failed, `Procédures en échec :\n  ${failed.join("\n  ")}\n`).toEqual(
      []
    );
  });
});
