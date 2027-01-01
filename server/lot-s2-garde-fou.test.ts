/**
 * Lot S2, dans Chromium : la recherche ouverte par le bouton de l'en-tête, et la page /recherche-globale,
 * comparent des mots. Fiches inventées, écrites dans la base de test le temps du fichier.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `S2_CAPTURES=<dossier>` garde des captures d'écran.
 */
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner } from "./test-support/nettoyageLignes";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const BASE = 9_745_000;
const TABLES = ["molecules", "plants", "recettes"];
const CAPTURES = process.env.S2_CAPTURES;
let site: StandaloneSite;
let navigateur: Browser;

const nettoyer = () => withMysqlConnection(async conn => {
  for (const table of TABLES) await conn.query(`DELETE FROM \`${table}\` WHERE id BETWEEN ? AND ?`, [BASE, BASE + 99]);
});

beforeAll(async () => {
  await nettoyer();
  await withMysqlConnection(async conn => {
    const fiches: Array<[string, Record<string, unknown>]> = [
      ["molecules", { name: "Goudron de bouleau" }],
      ["molecules", { name: "Zorbinol", pubchem_synonyms: '["Huile d\'oud inventée"]' }],
      ["plants", { name: "Poudre de riz" }],
      ["plants", { name: "Oud de Glorbie" }],
      ["plants", { name: "Lavande glorbique" }],
      ["recettes", { name: "Goudron poudré" }],
      ["recettes", { name: "Accord d'oud" }],
    ];
    for (const [i, [table, fiche]] of fiches.entries()) await cloner(conn, table, { id: BASE + 1 + i, ...fiche });
  });
  [site, navigateur] = await Promise.all([startStandaloneSite(), chromium.launch()]);
}, 120_000);

afterAll(async () => {
  await navigateur?.close();
  await nettoyer();
  await site?.stop();
}, 60_000);

async function ouvrir(adresse: string, largeur: number) {
  const contexte = await navigateur.newContext({ viewport: { width: largeur, height: 900 }, locale: "fr-FR", serviceWorkers: "block", reducedMotion: "reduce", ...(CAPTURES ? { deviceScaleFactor: 2 } : {}) });
  await contexte.route("**/*", route => (new URL(route.request().url()).origin === site.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  const page = await contexte.newPage();
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  await page.goto(`${site.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  const resultats = () => page.locator("[data-resultat]").evaluateAll(l => l.map(x => ({ type: x.getAttribute("data-resultat"), texte: (x as HTMLElement).innerText.replace(/\s+/g, " ") })));
  const capture = (nom: string) => (CAPTURES ? page.screenshot({ path: path.join(CAPTURES, `${nom}.png`) }) : undefined);
  return { page, erreurs, resultats, capture, fermer: () => contexte.close() };
}
const AU_MILIEU = /\p{L}oud|oud(?!s?(?!\p{L}))/iu;

describe("la recherche de l'en-tête", () => {
  it.each([1440, 390])("%i px : « oud », aucun résultat ne porte « oud » au milieu d'un mot ; un synonyme se dit", async largeur => {
    const { page, erreurs, resultats, capture, fermer } = await ouvrir("/", largeur);
    try {
      await page.getByRole("button", { name: largeur > 1000 ? /rechercher/i : /^rechercher$/i }).filter({ visible: true }).first().click();
      const champ = page.getByRole("dialog").getByRole("textbox");
      await champ.fill("oud");
      await page.locator("[data-resultat]").first().waitFor({ timeout: 20_000 });
      const vus = await resultats();
      for (const nom of ["Oud de Glorbie", "Accord d'oud", "Zorbinol"]) expect(vus.some(r => r.texte.includes(nom)), nom).toBe(true);
      for (const r of vus) expect(r.texte, r.texte).not.toMatch(AU_MILIEU);
      expect(vus.find(r => r.texte.includes("Zorbinol"))!.texte).toContain("synonyme : Huile d'oud inventée");
      expect(vus.some(r => r.type === "mot")).toBe(true);
      await capture(`entete-oud-${largeur}`);

      await champ.fill("isiriq");
      await page.locator('[data-resultat="mot"] [data-graphie][lang]').filter({ hasText: "isiriq" }).first().waitFor({ timeout: 20_000 });
      await capture(`entete-isiriq-${largeur}`);
      await page.locator('[data-resultat="mot"]').first().click();
      await page.waitForURL("**/mots/isiriq");

      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  }, 90_000);
});

describe("/recherche-globale", () => {
  it.each([1440, 390])("%i px : les mêmes mots, la raison, et l'onglet « Mots »", async largeur => {
    const { page, erreurs, resultats, capture, fermer } = await ouvrir("/recherche-globale", largeur);
    try {
      const champ = page.getByPlaceholder(/Rechercher par nom/);
      await champ.fill("oud");
      await page.locator("[data-resultat]").first().waitFor({ timeout: 20_000 });
      const vus = await resultats();
      for (const r of vus) expect(r.texte, r.texte).not.toMatch(AU_MILIEU);
      expect(vus.find(r => r.texte.includes("Zorbinol"))!.texte).toContain("synonyme : Huile d'oud inventée");
      await capture(`globale-oud-${largeur}`);
      await champ.fill("حرمل");
      await page.getByRole("tab", { name: /Mots/ }).click();
      const graphie = page.locator('[data-resultat="mot"] [data-graphie]').first();
      await graphie.waitFor({ timeout: 20_000 });
      expect(await graphie.getAttribute("dir")).toBe("rtl");
      expect(await page.locator('[data-resultat="mot"] a').first().getAttribute("href")).toBe("/mots/harmal");
      await capture(`globale-harmal-${largeur}`);
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  }, 90_000);
});
