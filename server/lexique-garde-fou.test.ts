/**
 * Lot M1 : /mots, /mots/:cle et le bloc d'une fiche plante, dans Chromium, sur le site construit
 * (server/test-support/site-autonome.ts, réseau sortant coupé). Puis le même site lancé d'un dossier
 * sans corpus. La plante 2280002 est écrite dans la base de test le temps du fichier.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `M1_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const PEGANUM = 2280002;
const LARGEURS = [380, 768, 1440];
/** La licence écrite dans le corpus : les pages la montrent telle quelle. */
const LICENCE = JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, "..", "research/mots/mots.json"), "utf8")).licence as Record<string, string>;
const CAPTURES = process.env.M1_CAPTURES;

let site: StandaloneSite;
let sansCorpus: StandaloneSite;
let navigateur: Browser;
let dossier: string;
let adresses = 0;
/** Une ligne 2280002 déjà en base n'est ni changée ni retirée. */
let ajoutee = false;

async function ouvrir(adresse: string, { largeur = 1440, s = site, attendre = "[data-page]" } = {}) {
  const contexte: BrowserContext = await navigateur.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    // À la première visite, le service worker recharge la page (client/src/main.tsx) : un clic déjà fait serait perdu.
    serviceWorkers: "block",
    // La page défile en douceur (index.css) : une case visée bouge encore, le clic recommence, parfois sans fin.
    reducedMotion: "reduce",
    ...(CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${++adresses}` },
  });
  await contexte.route("**/*", route => (new URL(route.request().url()).origin === s.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  const page = await contexte.newPage();
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|^\[PWA\] Service Worker registration failed/.test(m.text()) && erreurs.push(m.text()));
  await page.goto(`${s.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  await page.locator(attendre).first().waitFor({ timeout: 20_000 });
  return { page, erreurs, fermer: () => contexte.close() };
}
const debordement = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
/** L'écran, la page entière, ou un élément. */
async function capture(page: Page, nom: string, cible?: string) {
  if (!CAPTURES) return;
  const fichier = path.join(CAPTURES, `${nom}.png`);
  await (cible && cible !== "page" ? page.locator(cible).screenshot({ path: fichier }) : page.screenshot({ path: fichier, fullPage: cible === "page" }));
}
const raisons = (page: Page) => page.locator("[data-raison]").evaluateAll(g => g.map(x => [x.getAttribute("data-raison"), [...x.querySelectorAll("[data-mot]")].map(m => m.getAttribute("data-mot"))]));

beforeAll(async () => {
  if (CAPTURES) fs.mkdirSync(CAPTURES, { recursive: true });
  ajoutee = await withMysqlConnection(async conn => {
    const [deja] = await conn.query("SELECT id FROM plants WHERE id = ?", [PEGANUM]);
    if ((deja as unknown[]).length) return false;
    await conn.query("CREATE TEMPORARY TABLE m1_copie AS SELECT * FROM plants ORDER BY id LIMIT 1");
    await conn.query("UPDATE m1_copie SET ?", [{ id: PEGANUM, name: "Peganum harmala", latin_name: "Peganum harmala L.", gbif_countries: null }]);
    await conn.query("INSERT INTO plants SELECT * FROM m1_copie");
    await conn.query("DROP TEMPORARY TABLE m1_copie");
    return true;
  });
  dossier = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-sans-corpus-"));
  [site, sansCorpus, navigateur] = await Promise.all([startStandaloneSite(), startStandaloneSite({}, dossier), chromium.launch()]);
}, 120_000);

afterAll(async () => {
  await navigateur?.close();
  if (ajoutee) await withMysqlConnection(conn => conn.query("DELETE FROM plants WHERE id = ?", [PEGANUM]));
  await sansCorpus?.stop();
  await site?.stop();
  if (dossier) fs.rmSync(dossier, { recursive: true, force: true });
}, 60_000);

describe("/mots", () => {
  it.each(LARGEURS)("%i px : la liste et la grille, sans défilement de côté ni erreur", async largeur => {
    const { page, erreurs, fermer } = await ouvrir("/mots", { largeur, attendre: "[data-paquet]" });
    try {
      expect(await page.locator("[data-paquet] [data-mot]").count()).toBe(69);
      expect(await page.locator("[data-paquet]").count()).toBe(7);
      expect(await page.locator("[data-avertissement]").innerText()).toContain("Aucun spécialiste n'a encore relu");
      const licence = page.locator("[data-licence]");
      expect(await licence.locator("a[rel~='license']").getAttribute("href")).toBe(LICENCE.url);
      for (const texte of [LICENCE.nom, LICENCE.couvre, LICENCE.ne_couvre_pas, LICENCE.citer]) expect(await licence.innerText()).toContain(texte);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      await capture(page, `mots-${largeur}`);
      await page.getByRole("button", { name: "Par langue" }).click();
      expect(await page.locator("[data-paquet]").count()).toBe(24);
      await page.getByRole("tab", { name: "Ce qu'un mot réunit" }).click();
      await page.locator("[data-ligne='xun']").waitFor();
      await page.getByRole("button", { name: "xūn, fumée", exact: true }).click();
      await page.locator("[data-sens-de-la-case]", { hasText: "fumée, vapeur" }).waitFor();
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      // La grille défile de côté sous la colonne des mots : une case ne couvre jamais un mot.
      const couverts = await page.locator("[data-grille] table").evaluate(table => {
        const region = table.parentElement!;
        return [0, 20, 40, 60].flatMap(x => {
          region.scrollLeft = x;
          return [...table.querySelectorAll("tbody th")]
            .map(th => ({ th, r: th.getBoundingClientRect() }))
            .filter(({ r }) => r.top > 200 && r.bottom < window.innerHeight - 100)
            .filter(({ th, r }) => !th.contains(document.elementFromPoint(r.right - 3, r.top + r.height / 2)))
            .map(({ th }) => `${x} ${th.textContent}`);
        });
      });
      expect(couverts).toEqual([]);
      await page.locator("[data-grille] table").evaluate(table => (table.parentElement!.scrollLeft = 0));
      await capture(page, `mots-grille-${largeur}`);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });

  it("au menu du téléphone (380 px) : « Les mots de l'odeur » suit « Traditions olfactives », sans déborder, et mène à la page", async () => {
    const { page, erreurs, fermer } = await ouvrir("/glossaire", { largeur: 380, attendre: "[data-onglet='menu']" });
    try {
      await page.locator("[data-onglet='menu']").click();
      const menu = page.getByRole("dialog", { name: "Menu de navigation" });
      await menu.getByRole("button", { name: "Déplier Traditions et patrimoine" }).click();
      const entree = menu.getByRole("link", { name: "Les mots de l'odeur", exact: true });
      await entree.waitFor();
      const adressesDuMenu = await menu.locator("a").evaluateAll(liens => liens.map(lien => lien.getAttribute("href")));
      expect(adressesDuMenu[adressesDuMenu.indexOf("/traditions-olfactives") + 1]).toBe("/mots");
      // Le panneau entre en glissant : sa place se lit une fois arrêté.
      const horsDeLEcran = () => menu.evaluate(panneau => [panneau, ...panneau.querySelectorAll("nav a, nav button")].filter(e => e.getBoundingClientRect().left < 0 || e.getBoundingClientRect().right > window.innerWidth + 1).length);
      await expect.poll(horsDeLEcran, { timeout: 5_000 }).toBe(0);
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      await entree.click();
      await page.locator("[data-paquet]").first().waitFor();
      expect(new URL(page.url()).pathname).toBe("/mots");
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });

  it("au clavier : chercher, ouvrir le résultat, revenir à la recherche", async () => {
    const { page, erreurs, fermer } = await ouvrir("/mots", { attendre: "#mots-q" });
    try {
      await page.locator("#mots-q").focus();
      await page.keyboard.type("oud");
      await page.locator("[data-raison='autre graphie ou autre nom']").waitFor();
      expect(await raisons(page)).toMatchObject([
        ["autre graphie ou autre nom", ["ud"]],
        ["autre langue, même chose désignée", expect.arrayContaining(["chenxiang", "gaharu"])],
      ]);
      expect(new URL(page.url()).searchParams.get("q")).toBe("oud");
      await capture(page, "mots-recherche-oud");
      for (let i = 0; i < 20 && !(await page.evaluate(() => document.activeElement?.getAttribute("href") === "/mots/ud")); i++) await page.keyboard.press("Tab");
      await page.keyboard.press("Enter");
      await page.locator("[data-cle='ud']").waitFor();
      await page.goBack();
      await page.locator("[data-raison='autre graphie ou autre nom']").waitFor();
      expect(await page.locator("#mots-q").inputValue()).toBe("oud");
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });

  it("du HTML dans l'adresse reste du texte", async () => {
    const html = "<img src=x onerror=alert(1)>";
    const { page, erreurs, fermer } = await ouvrir(`/mots?q=${encodeURIComponent(html)}`, { attendre: "[data-resultats='0']" });
    try {
      expect(await page.locator("#mots-q").inputValue()).toBe(html);
      expect(await page.locator("img[src='x']").count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });
});

describe("/mots/:cle", () => {
  it.each(LARGEURS)("薰 à %i px : la forme d'abord, la définition d'origine, les liens dits en toutes lettres", async largeur => {
    const { page, erreurs, fermer } = await ouvrir("/mots/xun", { largeur, attendre: "[data-cle='xun']" });
    try {
      expect(await page.locator("h1").allInnerTexts()).toEqual(["薰"]);
      expect(await page.locator("h1 [data-graphie]").getAttribute("lang")).toBe("zh-Hant");
      expect(await page.locator("[data-relecture]").innerText()).toBe("Non relu par un spécialiste");
      expect(await page.locator("[data-section-du-mot='sens'] > ul > li").count()).toBe(8);
      expect(await page.locator("[data-definition-originale]").count()).toBe(7);
      const licence = page.locator("[data-licence] a[rel~='license']");
      expect([await licence.innerText(), await licence.getAttribute("href")]).toEqual([LICENCE.nom, LICENCE.url]);
      // Une seule des sept n'est qu'un extrait : la première.
      expect((await page.locator("[data-definition-originale]").allInnerTexts()).map(t => t.endsWith(" extrait"))).toEqual([true, false, false, false, false, false, false]);
      const rapprochements = await page.locator("[data-statut='rapprochement']").allInnerTexts();
      expect(rapprochements).toHaveLength(2);
      for (const r of rapprochements) expect(r).toContain("rapprochement : proposé ici, aucune parenté affirmée");
      expect(await debordement(page)).toBeLessThanOrEqual(0);
      await capture(page, `xun-${largeur}`, "page");
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  });

  it("حَرْمَل : la prudence avant les sens ; l'arabe est isolé, la page reste de gauche à droite", async () => {
    for (const largeur of [380, 1440]) {
      const { page, erreurs, fermer } = await ouvrir("/mots/harmal", { largeur, attendre: "[data-cle='harmal']" });
      try {
        const mot = page.locator("h1 [data-graphie]");
        expect([await mot.getAttribute("dir"), await mot.getAttribute("lang")]).toEqual(["rtl", "ar-Arab"]);
        expect(await page.evaluate(() => [getComputedStyle(document.documentElement).direction, getComputedStyle(document.querySelector("[data-page='mot']")!).direction, getComputedStyle(document.querySelector("h1")!).direction])).toEqual(["ltr", "ltr", "ltr"]);
        const haut = async (s: string) => (await page.locator(s).first().boundingBox())!.y;
        expect(await haut("[data-prudence]")).toBeLessThan(await haut("[data-section-du-mot='sens']"));
        // Le mot arabe reste à gauche de sa langue, sur la même ligne.
        const lien = page.locator("[data-section-du-mot='memes-choses'] [data-mot='esfand']");
        const [arabe, langue] = [(await lien.locator("[data-graphie]").boundingBox())!, (await lien.locator(":scope > span").last().boundingBox())!];
        expect(arabe.x + arabe.width).toBeLessThanOrEqual(langue.x + 1);
        expect(Math.abs(arabe.y + arabe.height / 2 - (langue.y + langue.height / 2))).toBeLessThan(12);
        expect(await debordement(page)).toBeLessThanOrEqual(0);
        await capture(page, `harmal-${largeur}`, "page");
        expect(erreurs).toEqual([]);
      } finally {
        await fermer();
      }
    }
  });

  it("un mot sans fiche au site s'affiche ; un passage traduit se dit à relire ; un mot inconnu se dit introuvable", async () => {
    const { page, fermer } = await ouvrir("/mots/xunxi", { attendre: "[data-cle='xunxi']" });
    try {
      expect(await page.locator("[data-traduction]").allInnerTexts()).toEqual(["traduction proposée, à relire", "traduction de D. T. Suzuki, 1900", "traduction proposée, à relire"]);
      expect(await page.locator("[data-page='mot'] a[href^='/plantes/']").count()).toBe(0);
      await page.goto(`${site.baseUrl}/mots/licorne`);
      await page.getByRole("heading", { name: "Mot introuvable" }).waitFor();
    } finally {
      await fermer();
    }
  });
});

describe("la fiche d'une plante", () => {
  it("Peganum harmala : dix noms, et حَرْمَل désigne aussi autre chose", async () => {
    for (const largeur of [380, 1440]) {
      const { page, erreurs, fermer } = await ouvrir(`/plantes/${PEGANUM}`, { largeur, attendre: "[data-section='noms-dans-d-autres-langues']" });
      try {
        const bloc = page.locator("[data-section='noms-dans-d-autres-langues']");
        expect(await bloc.locator("[data-mot]").count()).toBe(10);
        expect(await bloc.locator("[data-mot='harmal'] [data-designe-aussi]").innerText()).toContain("Désigne aussi autre chose : Rhazya stricta.");
        await capture(page, `plante-2280002-${largeur}`, "[data-section='noms-dans-d-autres-langues']");
        await bloc.locator("a[href='/mots/harmal']").click();
        await page.locator("[data-cle='harmal']").waitFor();
        expect(erreurs).toEqual([]);
      } finally {
        await fermer();
      }
    }
  });

  it("une plante sans mot ne montre rien", async () => {
    const { page, fermer } = await ouvrir("/plantes/1", { attendre: "[data-explorateur]" });
    try {
      await page.waitForLoadState("networkidle");
      expect(await page.locator("[data-section='noms-dans-d-autres-langues']").count()).toBe(0);
    } finally {
      await fermer();
    }
  });
});

describe("sans le corpus", () => {
  it("le site démarre, le journal le dit, /mots et une fiche le disent", async () => {
    expect(sansCorpus.output()).toContain("corpus des mots indisponible");
    const { page, fermer } = await ouvrir("/mots", { s: sansCorpus, attendre: "[data-corpus-indisponible]" });
    try {
      expect(await page.locator("[data-corpus-indisponible]").innerText()).toContain("Le corpus des mots est indisponible");
      await page.goto(`${sansCorpus.baseUrl}/mots/xun`);
      await page.getByRole("heading", { name: "Le corpus des mots est indisponible" }).waitFor();
      await page.goto(`${sansCorpus.baseUrl}/plantes/${PEGANUM}`);
      await page.locator("[data-explorateur]").waitFor();
      expect(await page.locator("[data-section='noms-dans-d-autres-langues']").count()).toBe(0);
    } finally {
      await fermer();
    }
  });
});

describe("le poids", () => {
  it("les deux pages sont à la demande ; aucun morceau du client ne porte le corpus", () => {
    const morceaux = path.resolve(import.meta.dirname, "..", "dist/public/assets");
    const js = fs.readdirSync(morceaux).filter(f => f.endsWith(".js"));
    expect(js.some(f => /^Mots-/.test(f)) && js.some(f => /^MotPage-/.test(f))).toBe(true);
    // Un sens du corpus, qui n'est écrit nulle part ailleurs.
    expect(js.filter(f => fs.readFileSync(path.join(morceaux, f), "utf8").includes("reflet de l'arabe lubān"))).toEqual([]);
  });
});
