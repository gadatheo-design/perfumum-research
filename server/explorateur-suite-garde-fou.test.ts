/**
 * Lot X1, suite : dans Chromium, sur le site construit et le jeu inventé de server/test-support/x1-suite.ts,
 * les fiches peut-être équivalentes, les axes par voie nommée, et la comparaison de deux épingles.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `X1_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { PHRASE_DE_LA_COMPARAISON } from "../shared/phrases";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { ART, AX1, AX2, ESP, M, installerLaSuite, retirerLaSuite } from "./test-support/x1-suite";

const QUESTION = "Ces deux fiches, une seule plante ?";
let site: StandaloneSite;
let navigateur: Browser | undefined;
let adresses = 0;

async function contexte(): Promise<BrowserContext> {
  const c = await navigateur!.newContext({
    viewport: { width: 1280, height: 900 },
    locale: "fr-FR",
    ...(process.env.X1_CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `203.0.113.${++adresses}` },
  });
  await c.route("**/*", route => (new URL(route.request().url()).origin === site.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  return c;
}
const erreursDe = (page: Page) => {
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|PubChem est injoignable/.test(m.text()) && erreurs.push(m.text()));
  return erreurs;
};
const section = (page: Page) => page.locator("[data-explorateur]");
async function ouvrir(page: Page, adresse: string) {
  await page.goto(site.baseUrl + adresse, { waitUntil: "domcontentloaded" });
  await section(page).waitFor({ timeout: 20_000 });
  await section(page).scrollIntoViewIfNeeded();
  await section(page).locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
}
async function capture(page: Page, quoi: string, nom: string) {
  if (!process.env.X1_CAPTURES) return;
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.locator(quoi).first().screenshot({ path: path.join(process.env.X1_CAPTURES, `suite-${nom}.png`), style: "header, [data-fil-ariane-entete] { opacity: 0 !important }" });
}

beforeAll(async () => {
  await installerLaSuite();
  if (process.env.X1_CAPTURES) fs.mkdirSync(process.env.X1_CAPTURES, { recursive: true });
  site = await startStandaloneSite();
  navigateur = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await retirerLaSuite();
  await site?.stop();
}, 60_000);

describe("lot X1, suite", () => {
  it("les fiches peut-être équivalentes : éteintes à l'ouverture, allumées par leur pastille, avec leurs critères", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${ESP}?rendu=dossier`);
      const s = section(page);
      await s.locator("[data-dossier]").waitFor();
      const niveau = s.locator('[data-niveau="équivalentes"]');
      expect(await niveau.count()).toBe(0);
      await s.locator('[data-pastille="fiches_equivalentes"]').click();
      await niveau.waitFor();
      const texte = await niveau.innerText();
      expect(texte).toContain("calculé, non établi");
      expect(texte).toContain("Zorbal des sables");
      for (const critere of [/synonym/i, /QID/, /molécules/i, /témoins/i, /ce qui manque/i]) expect(texte).toMatch(critere);
      expect(texte).not.toContain("Zorbal caché");
      await capture(page, '[data-niveau="équivalentes"]', "equivalentes");
      // L'adresse garde la couche allumée.
      await page.reload({ waitUntil: "domcontentloaded" });
      await section(page).scrollIntoViewIfNeeded();
      await niveau.waitFor({ timeout: 20_000 });
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("un axe dit sa voie et ses chemins ; ouvert, le fil ramène à la vue et à la question", async () => {
    const c = await contexte();
    const page = await c.newPage();
    try {
      await ouvrir(page, `/articles/${ART}?question=${encodeURIComponent(QUESTION)}&rendu=graphe`);
      expect(await page.locator('[data-section="axes"]').innerText()).toContain("Axe AX91");
      const s = section(page);
      expect(await s.locator('[data-dessin="explorateur-graphe"] [data-voie]').count()).toBeGreaterThan(0);
      await s.locator("[data-graphe-en-liste]").click();
      const marque = (id: number) => s.locator(`[data-marque-de-l-explorateur$="axe:${id}"]`);
      await marque(AX1).waitFor();
      expect(await marque(AX1).innerText()).toMatch(/voie : direct \(lien direct ; par le thème Z1 .* ; par le thème Z2/);
      expect(await marque(AX2).innerText()).toMatch(/voie : thème \(par le thème Z3/);
      await capture(page, "[data-explorateur]", "axes");
      await s.locator(`[data-ouvrir="axe:${AX1}"]`).click();
      await page.waitForURL("**/axes-recherche/AX91**");
      const bouton = page.locator("[data-fil-sur-la-page] [data-ouvrir-le-fil]");
      await bouton.waitFor({ timeout: 20_000 });
      await bouton.click();
      expect(await page.locator("[data-fil-d-enquete] [data-etape]").count()).toBe(2);
      await page.locator('[data-revenir="0"]').click();
      await page.waitForURL(`**/articles/${ART}**`);
      await section(page).locator('[data-dessin="explorateur-graphe"] svg').waitFor({ timeout: 20_000 });
      expect(await section(page).locator("[data-ma-question]").inputValue()).toBe(QUESTION);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("deux épingles de types différents se comparent depuis le fil", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/articles/${ART}`);
      await section(page).locator(`[data-epingler="plante:${ESP}"]`).first().click();
      await section(page).locator(`[data-epingler="molécule:${M(1)}"]`).first().click();
      await section(page).locator("[data-ouvrir-le-fil]").click();
      await page.locator(`[data-choisir-l-epingle="plante:${ESP}"]`).check();
      await page.locator(`[data-choisir-l-epingle="molécule:${M(1)}"]`).check();
      await page.locator("[data-comparer-les-epingles]").click();
      const p = page.locator("[data-comparer]");
      await p.locator("[data-rapport]").waitFor({ timeout: 20_000 });
      expect(await p.locator("[data-phrase-de-la-comparaison]").innerText()).toBe(PHRASE_DE_LA_COMPARAISON);
      expect(await p.locator("[data-relation-comparee]").count()).toBeGreaterThan(0);
      // Une plante et une molécule n'ont en commun ni leurs plantes, ni leurs molécules.
      expect(await p.locator('[data-relation-comparee="plante"], [data-relation-comparee="molécule"]').count()).toBe(0);
      await capture(page, "[data-comparer]", "comparer");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);
});
