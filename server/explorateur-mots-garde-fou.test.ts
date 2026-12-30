/**
 * Lot X1, parcours 3 : le chemin d'essai du brief du 29.12, dans Chromium, sur le site construit et les lignes
 * inventées de server/test-support/x1-mots.ts ; au clavier pour la recherche, à 1440 et 380 px. Puis le site
 * sans le corpus.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `X1_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { AUCUNE_FICHE } from "../shared/formes";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { P3, installerLesMots, nomP3, retirerLesMots } from "./test-support/x1-mots";

const QUESTION = "Que désigne ce mot, & où ?";
let site: StandaloneSite;
let sansCorpus: StandaloneSite;
let navigateur: Browser | undefined;
let adresses = 0;
let dossier = "";

async function ouvrir(s: StandaloneSite, largeur: number): Promise<{ c: BrowserContext; page: Page; erreurs: string[] }> {
  const c = await navigateur!.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    acceptDownloads: true,
    ...(process.env.X1_CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${++adresses}` },
  });
  await c.route("**/*", r => (new URL(r.request().url()).origin === s.baseUrl || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort("blockedbyclient")));
  const page = await c.newPage();
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|PubChem est injoignable/.test(m.text()) && erreurs.push(m.text()));
  return { c, page, erreurs };
}
const requete = (page: Page) => new URL(page.url()).searchParams;
const resultats = (page: Page, q: string) => page.locator("[data-resultats] [role=status]").filter({ hasText: q }).waitFor({ timeout: 20_000 });
const dossierDe = (page: Page, id: number) => page.locator(`[data-explorateur="plante:${id}"] [data-comptes-de-l-explorateur]`).waitFor({ timeout: 20_000 });
const attributs = (page: Page, quoi: string, nom: string) => page.locator(quoi).evaluateAll((x, n) => x.map(e => e.getAttribute(n)), nom);
const deborde = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
async function etapes(page: Page): Promise<Array<string | null>> {
  await page.locator("[data-ouvrir-le-fil]").first().click();
  await page.locator("[data-fil-d-enquete]").waitFor();
  const l = await attributs(page, "[data-etape]", "data-etape");
  await page.keyboard.press("Escape");
  await page.locator("[data-fil-d-enquete]").waitFor({ state: "detached" });
  return l;
}
async function capture(page: Page, quoi: string, nom: string) {
  if (!process.env.X1_CAPTURES) return;
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(600);
  await page.locator(quoi).first().screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours3-${nom}.png`), style: "header, [data-fil-ariane-entete], nav { transition: none !important; opacity: 0 !important }" });
}

beforeAll(async () => {
  await installerLesMots();
  if (process.env.X1_CAPTURES) fs.mkdirSync(process.env.X1_CAPTURES, { recursive: true });
  dossier = fs.mkdtempSync(path.join(os.tmpdir(), "sans-corpus-"));
  [site, sansCorpus, navigateur] = await Promise.all([startStandaloneSite(), startStandaloneSite({}, dossier), chromium.launch()]);
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await retirerLesMots();
  await sansCorpus?.stop();
  await site?.stop();
  if (dossier) fs.rmSync(dossier, { recursive: true, force: true });
}, 60_000);

describe.each([1440, 380])("le chemin d'essai, à %i px", largeur => {
  it("recherche, mot, plante ; retour ; fiche du mot ; export", async () => {
    const { c, page, erreurs } = await ouvrir(site, largeur);
    try {
      // 1. Au clavier, avec des espaces de bord et une question.
      await page.goto(`${site.baseUrl}/explorer?question=${encodeURIComponent(QUESTION)}`, { waitUntil: "domcontentloaded" });
      const champ = page.locator("[data-graphie-cherchee]");
      await champ.waitFor({ timeout: 20_000 });
      await champ.focus();
      await page.keyboard.insertText("  حرمل ");
      await page.keyboard.press("Enter");
      await resultats(page, "حرمل");
      expect([requete(page).get("q"), requete(page).get("question"), await champ.inputValue()]).toEqual(["حرمل", QUESTION, "حرمل"]);
      expect(await page.locator("[data-total-des-resultats]").innerText()).toBe("1 mot du corpus ; 0 résultat dans la base");
      const mot = page.locator('[data-mot-trouve="harmal"]');
      expect(await mot.locator("[data-graphie], [lang^=ar]").first().evaluate(e => getComputedStyle(e).direction)).toBe("rtl");
      expect(await mot.locator("[data-ouvrir-la-fiche]").innerText()).toBe("ouvrir Peganum harmala, espèce");
      expect(await mot.locator("[data-chose]").nth(1).innerText()).toMatch(/Rhazya stricta[\s\S]*pas de fiche sur le site/);
      expect(await page.locator("[data-autres-mots]").getAttribute("data-autres-mots")).toBe("9");
      expect(await deborde(page)).toBeLessThanOrEqual(0);
      await capture(page, "[data-chercher-une-graphie]", `1-harmal-${largeur}`);

      // 2. La fiche, par le mot : trois étapes.
      await mot.locator("[data-ouvrir-la-fiche]").focus();
      await page.keyboard.press("Enter");
      await dossierDe(page, P3.PEGANUM);
      expect([requete(page).get("rendu"), requete(page).get("question")]).toEqual(["dossier", QUESTION]);
      const noms = page.locator('[data-niveau="noms"]');
      await noms.locator("[data-mots-des-noms]").waitFor();
      expect(await noms.locator("[data-voie-des-mots=fiche] summary").innerText()).toContain("10 mots");
      expect(await noms.locator("[data-voie-des-mots=fiche] li").count()).toBe(10);
      // Avant les formes de la base.
      expect(await noms.evaluate(n => !!(n.querySelector("[data-mots-des-noms]")!.compareDocumentPosition(n.querySelector("[data-forme]")!) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
      expect(await deborde(page)).toBeLessThanOrEqual(0);
      await capture(page, '[data-niveau="noms"]', `2-noms-${largeur}`);
      expect(await etapes(page)).toEqual(["recherche:حرمل", "mot:harmal", `plante:${P3.PEGANUM}`]);
      await page.goBack();
      await resultats(page, "حرمل");
      expect([requete(page).get("q"), requete(page).get("question")]).toEqual(["حرمل", QUESTION]);

      // 3. Un nom court.
      await champ.fill("oud");
      await champ.press("Enter");
      await resultats(page, "oud");
      expect(await page.locator("[data-mot-trouve]").first().innerText()).toContain("عُود");
      expect(await page.locator('[data-mot-trouve="ud"] [data-issue-de]').innerText()).toContain("issue de la fiche Aquilaria (matière)");
      const matieres = page.locator('[data-resultats] > [data-groupe-de-resultats="matières"]');
      expect(await matieres.innerText()).toContain("Oud de Papouasie");
      const long = page.locator("[data-dans-un-mot-plus-long]");
      const loudon = long.locator(`[data-resultat="plante:${P3.LOUDON}"]`);
      expect(await loudon.isVisible()).toBe(false);
      await capture(page, "[data-chercher-une-graphie]", `3-oud-${largeur}`);
      await long.locator("summary").focus();
      await page.keyboard.press("Enter");
      await expect.poll(() => loudon.isVisible()).toBe(true);

      // 4. Deux mots, aucune fiche ; la fiche du mot, et retour.
      await champ.fill("熏籠");
      await champ.press("Enter");
      await resultats(page, "熏籠");
      expect(await attributs(page, "[data-mot-trouve]", "data-mot-trouve")).toEqual(["xunlong", "hunrong"]);
      expect(await page.locator("[data-ouvrir-la-fiche]").count()).toBe(0);
      await capture(page, "[data-chercher-une-graphie]", `4-xunlong-${largeur}`);
      await page.locator('[data-fiche-du-mot="xunlong"]').click();
      await page.locator('[data-epingler="mot:xunlong"]').waitFor({ timeout: 20_000 });
      expect([new URL(page.url()).pathname, requete(page).get("question")]).toEqual(["/mots/xunlong", QUESTION]);
      expect(await page.locator("[data-ouvrir-le-dossier]").count()).toBe(0);
      expect(await page.locator("[data-ma-question]").inputValue()).toBe(QUESTION);
      await page.locator('[data-epingler="mot:xunlong"]').click();
      expect((await etapes(page)).slice(-2)).toEqual(["recherche:熏籠", "mot:xunlong"]);
      expect(await deborde(page)).toBeLessThanOrEqual(0);
      await capture(page, "main", `4-fiche-du-mot-${largeur}`);
      await page.goBack();
      await resultats(page, "熏籠");

      // 6. L'export porte les mots, avec leur adresse.
      await page.locator("[data-ouvrir-le-fil]").first().click();
      await capture(page, "[data-fil-d-enquete]", `6-fil-${largeur}`);
      const [telecharge] = await Promise.all([page.waitForEvent("download"), page.locator('[data-exporter-le-fil="md"]').click()]);
      const md = fs.readFileSync((await telecharge.path())!, "utf8");
      expect(md).toMatch(/\]\(\/mots\/harmal[^)]*\) — mot/);
      expect(md.match(/\]\(\/mots\/xunlong[^)]*\) — mot/g)!.length).toBeGreaterThanOrEqual(2);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("l'arbre n'a aucun mot, sa matière en a dix, dits à part", async () => {
    const { c, page, erreurs } = await ouvrir(site, largeur);
    try {
      await page.goto(`${site.baseUrl}/plantes/${P3.BOSWELLIA}?rendu=dossier`, { waitUntil: "domcontentloaded" });
      const s = page.locator("[data-explorateur]");
      await s.waitFor({ timeout: 20_000 });
      await s.scrollIntoViewIfNeeded();
      await dossierDe(page, P3.BOSWELLIA);
      const noms = page.locator('[data-niveau="noms"]');
      await noms.locator("[data-mots-des-noms]").waitFor();
      expect(await attributs(page, "[data-voie-des-mots]", "data-voie-des-mots")).toEqual(["rattachement"]);
      expect(await noms.locator("[data-voie-des-mots] summary").innerText()).toBe("sur la matière Oliban (Encens) : 10 mots");
      await capture(page, '[data-niveau="noms"]', `5-boswellia-${largeur}`);
      // Un mot de la liste : sa fiche, une étape du fil ; puis le dossier de ce qu'il désigne.
      await noms.locator("[data-mots-de] a").first().click();
      await page.locator("[data-ouvrir-le-dossier]").first().waitFor({ timeout: 20_000 });
      await page.locator(`[data-ouvrir-le-dossier="${P3.OLIBAN}"]`).click();
      await dossierDe(page, P3.OLIBAN);
      const fil = await etapes(page);
      expect([fil[0], fil[1]!.startsWith("mot:"), fil[2]]).toEqual([`plante:${P3.BOSWELLIA}`, true, `plante:${P3.OLIBAN}`]);
      // Une graphie du corpus se cherche depuis la fiche.
      await page.locator("[data-chercher-ce-mot]").first().click();
      await page.locator("[data-mots-du-corpus]").waitFor({ timeout: 20_000 });
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 60_000);
});

describe("autour", () => {
  it("la fiche d'un mot ouverte seule ne démarre pas de fil et ne demande pas de question", async () => {
    const { c, page } = await ouvrir(site, 1440);
    try {
      await page.goto(`${site.baseUrl}/mots/harmal`, { waitUntil: "domcontentloaded" });
      await page.locator('[data-epingler="mot:harmal"]').waitFor({ timeout: 20_000 });
      expect(await page.locator(`[data-ouvrir-le-dossier="${P3.PEGANUM}"]`).getAttribute("href")).toBe(`/explorer?centre=plante:${P3.PEGANUM}&rendu=dossier`);
      expect(await page.locator("[data-ma-question]").count()).toBe(0);
      expect(await etapes(page)).toEqual([]);
    } finally {
      await c.close();
    }
  }, 60_000);

  it("la page d'une préparation montre ses noms dans d'autres langues", async () => {
    const { c, page } = await ouvrir(site, 1440);
    try {
      await page.goto(`${site.baseUrl}/matieres-premieres/${P3.OUD}`, { waitUntil: "domcontentloaded" });
      const bloc = page.locator('[data-section="noms-dans-d-autres-langues"]');
      await bloc.waitFor({ timeout: 20_000 });
      expect(await bloc.locator('a[href^="/mots/"]').count()).toBe(10);
      await capture(page, '[data-section="noms-dans-d-autres-langues"]', "preparation");
    } finally {
      await c.close();
    }
  }, 60_000);

  it("sans le corpus, la recherche et le dossier répondent comme avant", async () => {
    const { c, page, erreurs } = await ouvrir(sansCorpus, 1440);
    try {
      await page.goto(`${sansCorpus.baseUrl}/explorer?q=${encodeURIComponent("حرمل")}`, { waitUntil: "domcontentloaded" });
      await resultats(page, "حرمل");
      expect(await page.locator("[data-aucune-fiche]").innerText()).toBe(AUCUNE_FICHE);
      expect(await page.locator("[data-mots-du-corpus], [data-autres-mots]").count()).toBe(0);
      await page.goto(`${sansCorpus.baseUrl}/explorer?q=${nomP3.oud.slice(0, 3)}`, { waitUntil: "domcontentloaded" });
      await resultats(page, "Oud");
      expect(await page.locator("[data-total-des-resultats]").innerText()).toMatch(/^\d+ résultats dans la base/);
      await page.goto(`${sansCorpus.baseUrl}/explorer?centre=plante:${P3.PEGANUM}&rendu=dossier`, { waitUntil: "domcontentloaded" });
      await dossierDe(page, P3.PEGANUM);
      expect(await page.locator("[data-mots-des-noms]").count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 60_000);
});
