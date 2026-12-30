/**
 * Lot X1, parcours 3 (partie 7.1) : la première visite ne recharge pas la page. Le service worker (/sw.js)
 * prend la main dès son installation ; ce qui est tapé pendant ce temps doit rester. Une page déjà tenue par
 * un service worker se recharge, elle, quand un autre le remplace.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

let site: StandaloneSite;
let navigateur: Browser | undefined;
beforeAll(async () => {
  [site, navigateur] = await Promise.all([startStandaloneSite(), chromium.launch()]);
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await site?.stop();
}, 60_000);

/** Une page d'un navigateur neuf, et le nombre de fois où elle a été chargée. */
async function pageNeuve() {
  const contexte = await navigateur!.newContext({ locale: "fr-FR" });
  await contexte.route("**/*", r => (new URL(r.request().url()).origin === site.baseUrl || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort("blockedbyclient")));
  const page = await contexte.newPage();
  let chargements = 0;
  page.on("load", () => chargements++);
  return { contexte, page, chargements: () => chargements };
}
const tenue = (page: Page) => page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, { timeout: 20_000 });

describe("la première visite", () => {
  it("ce qui est tapé avant l'arrivée du service worker reste ; la page n'est chargée qu'une fois", async () => {
    const { contexte, page, chargements } = await pageNeuve();
    try {
      await page.goto(`${site.baseUrl}/connexion`, { waitUntil: "domcontentloaded" });
      await page.locator("#email").fill("saisie@exemple.test");
      await tenue(page);
      await page.waitForTimeout(2_000);
      expect(chargements()).toBe(1);
      expect(await page.locator("#email").inputValue()).toBe("saisie@exemple.test");
    } finally {
      await contexte.close();
    }
  }, 60_000);

  it("sur une machine lente, le formulaire de connexion n'est pas vidé entre la saisie et le clic : next ramène à la page demandée", async () => {
    const { contexte, page } = await pageNeuve();
    try {
      // L'échec passager du 29.12 (server/garde-admin.test.ts, f4b0513) : le service worker arrivait après la saisie.
      await contexte.addInitScript(() => {
        const inscrire = navigator.serviceWorker.register.bind(navigator.serviceWorker);
        navigator.serviceWorker.register = (...a) => new Promise(f => setTimeout(f, 600)).then(() => inscrire(...a));
      });
      await page.goto(`${site.baseUrl}/connexion?next=${encodeURIComponent("/admin/services")}`, { waitUntil: "domcontentloaded" });
      await page.locator("#email").fill(site.adminEmail);
      await page.locator("#password").fill(site.adminPassword);
      await tenue(page);
      await page.waitForTimeout(1_000);
      await page.locator('button[type="submit"]').click();
      await page.waitForURL(u => u.pathname === "/admin/services", { timeout: 10_000, waitUntil: "commit" });
    } finally {
      await contexte.close();
    }
  }, 60_000);

  it("une page déjà tenue à son ouverture se recharge toujours quand le service worker change, une seule fois", async () => {
    const { contexte, page, chargements } = await pageNeuve();
    try {
      await page.goto(`${site.baseUrl}/connexion`, { waitUntil: "load" });
      await tenue(page);
      await page.waitForTimeout(2_000);
      await page.goto(`${site.baseUrl}/connexion`, { waitUntil: "load" });
      await tenue(page);
      const avant = chargements();
      await page.evaluate(() => {
        navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
        navigator.serviceWorker.dispatchEvent(new Event("controllerchange"));
      });
      await expect.poll(chargements, { timeout: 15_000 }).toBe(avant + 1);
      await page.waitForTimeout(1_000);
      expect(chargements()).toBe(avant + 1);
    } finally {
      await contexte.close();
    }
  }, 60_000);
});
