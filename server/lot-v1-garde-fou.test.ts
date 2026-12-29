/**
 * Lot V1 : /glossaire et /glossaire/:cle dans Chromium, sur le site construit, d'abord sans concept
 * publié (le glossaire d'avant), puis avec. Concepts inventés, retirés à la fin. Lancé par
 * `pnpm test:standalone`. `V1_CAPTURES=<dossier>` garde des captures.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const CAPTURES = process.env.V1_CAPTURES;
let site: StandaloneSite;
let navigateur: Browser;
let adresses = 0;
const vider = () =>
  withMysqlConnection(async c => {
    for (const t of ["concept_liens", "concept_libelles", "concept_origines", "concepts"]) await c.query(`DELETE FROM ${t}`);
  });

async function ouvrir(adresse: string, attendre: string, largeur = 1440) {
  const contexte = await navigateur.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    serviceWorkers: "block",
    reducedMotion: "reduce",
    ...(CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.101.${++adresses}` },
  });
  await contexte.route("**/*", r => (new URL(r.request().url()).origin === site.baseUrl || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort("blockedbyclient")));
  const page = await contexte.newPage();
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|Service Worker registration failed/.test(m.text()) && erreurs.push(m.text()));
  await page.goto(`${site.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  await page.locator(attendre).first().waitFor({ timeout: 20_000 });
  return { page, erreurs, fermer: () => contexte.close() };
}
const debordement = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const capture = async (page: Page, nom: string) => {
  if (!CAPTURES) return;
  // La page entre en fondu.
  await page.waitForTimeout(1000);
  await page.screenshot({ path: path.join(CAPTURES, `${nom}.png`), fullPage: true });
};

beforeAll(async () => {
  if (CAPTURES) fs.mkdirSync(CAPTURES, { recursive: true });
  await vider();
  [site, navigateur] = await Promise.all([startStandaloneSite(), chromium.launch()]);
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  // Avant l'arrêt du site, qui ferme les connexions.
  await vider();
  await site?.stop();
}, 60_000);

describe("sans concept publié", () => {
  it("/glossaire montre le glossaire d'avant ; ses filtres viennent des termes, aucun n'est vide", async () => {
    const { page, erreurs, fermer } = await ouvrir("/glossaire", "[data-terme]");
    try {
      expect(await page.locator("[data-terme]").count()).toBeGreaterThan(0);
      expect(await page.locator("[data-terme] a[href^='/glossaire/']").count()).toBe(0);
      expect(await page.getByText("Concepts PERFUMUM", { exact: true }).count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });
  it("une clé inconnue : « introuvable », avec un retour au glossaire", async () => {
    const { page, erreurs, fermer } = await ouvrir("/glossaire/inconnu", "[data-concept-introuvable]");
    try {
      expect(await page.locator("main a[href='/glossaire']").count()).toBeGreaterThan(0);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });
});

describe("avec des concepts publiés", () => {
  beforeAll(() =>
    withMysqlConnection(async c => {
      await c.query("INSERT INTO concepts (id, cle, definition, definition_source, note, categorie, statut) VALUES ?", [[
        [1, "zorbalage", "Action de zorbaler.", "glossary:1", "Se dit des mirvanes seules.", "technique", "publié"],
        [2, "mirvane", "Famille des mirvanes.", "glossary:2", null, "concept", "publié"],
        [3, "tolque", "En attente.", "glossary_terms:1", null, "général", "brouillon"],
      ]]);
      await c.query("INSERT INTO concept_libelles (concept_id, forme, langue, genre, source) VALUES ?", [[
        [1, "Zorbalage", "fr", "préféré", "glossary:1"], [1, "Zorbaling", "en", "préféré", null], [1, "ambrillon", "fr", "synonyme", null], [1, "sorbal", null, "synonyme", null],
        [2, "Mirvane", "fr", "préféré", null], [3, "Tolque", "fr", "préféré", null],
      ]]);
      await c.query("INSERT INTO concept_liens (concept_id, type, cible_concept_id, cible_uri, provenance, origine) VALUES ?", [[
        [1, "plus_large", 2, null, "V", "v1-ecrire"], [1, "associé", 3, null, "V", "v1-ecrire"],
        [1, "alignement_proche", null, "http://data.odeuropa.eu/vocabulary/olfactory-objects/267", "V", "v1-odeuropa"],
      ]]);
      await c.query("INSERT INTO concept_origines (concept_id, table_nom, ligne_id, empreinte) VALUES (1, 'glossary', 1, 'x')");
    })
  );

  it.each([390, 1440])("%i px : la liste mène à la page d'un concept, sans défilement de côté ni erreur", async largeur => {
    const { page, erreurs, fermer } = await ouvrir("/glossaire", "[data-terme]", largeur);
    try {
      expect(await page.locator("[data-terme]").count()).toBe(2);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      await capture(page, `glossaire-${largeur}`);
      await page.getByPlaceholder("Rechercher un terme").fill("ambrillon");
      await expect.poll(() => page.locator("[data-terme]").count()).toBe(1);
      await page.locator("[data-terme] a[href='/glossaire/zorbalage']").first().click();
      await page.locator("[data-concept='zorbalage']").waitFor();
      const texte = await page.locator("[data-concept]").innerText();
      for (const attendu of ["Zorbalage", "Action de zorbaler.", "Se dit des mirvanes seules.", "ambrillon", "langue non renseignée", "Mirvane", "Odeuropa", "CC BY 4.0"]) expect(texte).toContain(attendu);
      expect(texte).not.toContain("Tolque");
      expect(await page.locator("a[href='https://vocab.odeuropa.eu/olfactory-objects/en/page/267']").count()).toBe(1);
      expect(await page.locator("a[href='/exports/vocabulaire.ttl']").count()).toBe(1);
      expect(await page.locator("h1").count()).toBe(1);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      await capture(page, `concept-${largeur}`);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });
  it("un brouillon est introuvable", async () => {
    const { page, fermer } = await ouvrir("/glossaire/tolque", "[data-concept-introuvable]");
    expect(await page.locator("main").innerText()).not.toContain("En attente.");
    await fermer();
  });
});
