/**
 * Poids des pages de liste au premier affichage (lot P).
 *
 * Sur la base de test à l'échelle et le site construit en mode autonome,
 * chaque page de liste est ouverte dans Chromium, sans session : les données
 * que l'API lui envoie avant qu'on touche à rien pèsent moins de 500 Ko,
 * une fois décompressées (server/test-support/poids-des-pages.ts).
 *
 * Préalables : TEST_DB_ECHELLE=reelle pnpm test:db:load, pnpm build:standalone,
 * Chromium. Sur la base ordinaire, le test est passé, sauf si
 * POIDS_EXIGER_ECHELLE=1 (intégration continue).
 *
 * Lancement : pnpm test:poids
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeAllPools } from "./db/mysqlPool";
import { PAGES_LOURDES_CONNUES } from "./test-support/depassements-connus";
import { weighPages, type PageWeight } from "./test-support/poids-des-pages";
import {
  kilobytes,
  moleculeCount,
  PAGE_DATA_TARGET_BYTES,
  SCALE_MIN_MOLECULES,
} from "./test-support/poids-des-reponses";

/** Pages de liste du brief : moins de 500 Ko de données au premier affichage. */
const PAGES_DE_LISTE = [
  "/molecules",
  "/plantes",
  "/recettes",
  "/conservation",
  "/parcours-olfactif",
];

let molecules = 0;
let pages: PageWeight[] = [];

beforeAll(async () => {
  molecules = await moleculeCount();
  if (molecules >= SCALE_MIN_MOLECULES)
    pages = await weighPages(PAGES_DE_LISTE);
}, 900_000);

afterAll(async () => {
  await closeAllPools().catch(() => undefined);
});

describe("poids des pages de liste, base à l'échelle", () => {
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

  for (const route of PAGES_DE_LISTE) {
    it(`${route} charge moins de 500 Ko de données au premier affichage`, ctx => {
      if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
      const page = pages.find(candidate => candidate.route === route)!;
      console.log(
        `[poids] ${route} : ${page.reponses} réponses, ${kilobytes(page.octets)} (${kilobytes(page.transferes)} transférés), ` +
          `la plus lourde : ${page.lourde} ${kilobytes(page.octetsLourde)}`
      );
      expect(page.defaut, `${route} : ${page.defaut}`).toBeUndefined();
      // Une page qui n'appelle plus l'API ne prouve rien : elle doit avoir chargé quelque chose.
      expect(
        page.reponses,
        `${route} n'a rien demandé à l'API`
      ).toBeGreaterThan(0);
      const message = `${route} charge ${kilobytes(page.octets)}, dont ${page.lourde} ${kilobytes(page.octetsLourde)}`;
      if (route in PAGES_LOURDES_CONNUES) {
        // Dépassement connu : il doit encore dépasser, sinon l'entrée est à retirer.
        expect(
          page.octets,
          `${message} : à retirer de PAGES_LOURDES_CONNUES (server/test-support/depassements-connus.ts)`
        ).toBeGreaterThanOrEqual(PAGE_DATA_TARGET_BYTES);
        return;
      }
      expect(page.octets, message).toBeLessThan(PAGE_DATA_TARGET_BYTES);
    });
  }
});
