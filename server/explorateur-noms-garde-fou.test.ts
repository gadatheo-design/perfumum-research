/**
 * Lot X1, parcours 2 : les quatre étapes de la consigne du 27.12, dans Chromium, sur le site construit et
 * le jeu inventé de server/test-support/x1-noms.ts. Quatre sites : l'un sans la variable ; les autres avec un
 * jeu local écrit dans un dossier temporaire, chargé seulement en lecture seule et derrière la porte d'accès.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `X1_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { AUCUN_MOT_NI_FICHE, TITRE_DU_JEU_LOCAL } from "../shared/formes";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { ARABE, GENRE, HAN, HAN_ABSENT, HAN_PRIVE, P2, RAISON, SECRET, ecrireLeJeuLocal, formesPrivees, installerLesNoms, nomP2, retirerLesNoms } from "./test-support/x1-noms";

const QUESTION = "D'où vient ce nom, & quand ?";
const jeu = ecrireLeJeuLocal();
let site: StandaloneSite;
let essai: StandaloneSite;
/** La variable est posée, mais il manque la lecture seule, ou la porte d'accès. */
let sansLectureSeule: StandaloneSite;
let sansPorte: StandaloneSite;
let navigateur: Browser | undefined;
let adresses = 0;

async function contexte(s: StandaloneSite, cookie: string | null, largeur = 1280): Promise<BrowserContext> {
  const c = await navigateur!.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    acceptDownloads: true,
    ...(process.env.X1_CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${++adresses}` },
  });
  for (const paire of [cookie, s.accesCookie]) {
    if (!paire) continue;
    const [name, ...value] = paire.split("=");
    await c.addCookies([{ name, value: value.join("="), url: s.baseUrl }]);
  }
  await c.route("**/*", route => (new URL(route.request().url()).origin === s.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  return c;
}
const erreursDe = (page: Page) => {
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|PubChem est injoignable/.test(m.text()) && erreurs.push(m.text()));
  return erreurs;
};
const attendre = (page: Page, centre: string) => page.locator(`[data-explorateur="${centre}"] [data-comptes-de-l-explorateur]`).waitFor({ timeout: 20_000 });
const requete = (page: Page) => new URL(page.url()).searchParams;
async function capture(page: Page, quoi: string, nom: string) {
  if (!process.env.X1_CAPTURES) return;
  await page.waitForLoadState("networkidle");
  await page.waitForTimeout(800);
  await page.locator(quoi).first().screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours2-${nom}.png`), style: "header, [data-fil-ariane-entete] { opacity: 0 !important }" });
}
async function chercher(page: Page, graphie: string) {
  await page.locator("[data-graphie-cherchee]").fill(graphie);
  await page.locator("[data-chercher-une-graphie] button[type=submit]").click();
  await expect.poll(() => requete(page).get("q")).toBe(graphie);
  await page.locator("[data-resultats] [role=status]").filter({ hasText: graphie }).waitFor({ timeout: 20_000 });
}
const groupes = (page: Page) => page.locator("[data-groupe-de-resultats]").evaluateAll(x => x.map(e => e.getAttribute("data-groupe-de-resultats")));
/** Le sens de lecture que Chromium donne à la graphie, d'après `dir="auto"`. */
const sens = (page: Page, graphie: string) =>
  page.locator("[data-graphie]").filter({ hasText: graphie }).first().evaluate(e => ({ dir: e.getAttribute("dir"), sens: getComputedStyle(e).direction, texte: e.textContent }));

beforeAll(async () => {
  await installerLesNoms();
  if (process.env.X1_CAPTURES) fs.mkdirSync(process.env.X1_CAPTURES, { recursive: true });
  const [variable, seule, porte] = [{ JEU_LOCAL_PRIVE: jeu.chemin }, { SITE_LECTURE_SEULE: "1" }, { SITE_ACCESS_PASSWORD: "mot-de-passe-invente" }];
  [site, essai, sansLectureSeule, sansPorte] = await Promise.all([{}, { ...variable, ...seule, ...porte }, { ...variable, ...porte }, { ...variable, ...seule }].map(v => startStandaloneSite(v as Record<string, string>)));
  navigateur = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await retirerLesNoms();
  for (const s of [essai, sansLectureSeule, sansPorte]) await s?.stop();
  await site?.stop();
  jeu.retirer();
}, 60_000);

describe("lot X1, parcours 2", () => {
  for (const role of ["visiteur", "administrateur"] as const)
    it(`${role} : du dossier à une graphie, et retour`, async () => {
      const c = await contexte(site, role === "visiteur" ? null : site.adminCookie);
      const page = await c.newPage();
      const erreurs = erreursDe(page);
      const s = page.locator("[data-explorateur]");
      try {
        // Étape 1 : le dossier et la question.
        await page.goto(`${site.baseUrl}/plantes/${P2.A}`, { waitUntil: "domcontentloaded" });
        await s.waitFor({ timeout: 20_000 });
        await s.scrollIntoViewIfNeeded();
        await attendre(page, `plante:${P2.A}`);
        await s.locator('[data-rendu="dossier"]').click();
        const d = s.locator("[data-dossier]");
        await d.waitFor();
        expect(await d.locator("[data-niveau]").evaluateAll(x => x.map(e => e.getAttribute("data-niveau")))).toEqual(["fiche", "taxon", "préparations", "molécules", "articles", "énoncés", "noms"]);
        expect(await d.locator("[data-nature]").innerText()).toBe("matière");
        expect(await d.locator('[data-niveau="taxon"]').innerText()).toContain(nomP2.espece);
        expect(await d.locator('[data-niveau="taxon"]').innerText()).toContain(RAISON);
        expect((await d.locator('[data-niveau="préparations"] [data-sous-liste]').evaluateAll(x => x.map(e => e.getAttribute("data-sous-liste")))).sort()).toEqual(["huile essentielle", "teinture"]);
        expect(await d.locator('[data-niveau="molécules"] [data-trace-du-taxon]').getAttribute("data-trace-du-taxon")).toBe("1");
        expect(await d.innerText()).not.toContain(SECRET);
        await s.locator("[data-ma-question]").fill(QUESTION);
        await expect.poll(() => requete(page).get("question")).toBe(QUESTION);
        await capture(page, "[data-explorateur]", `1-dossier-${role}`);

        // La liste et le dossier : la même adresse, hors « rendu ».
        const duDossier = page.url();
        const sansRendu = (u: string) => {
          const x = new URL(u);
          x.searchParams.delete("rendu");
          return x.href;
        };
        const totaux = await d.locator("[data-groupe-du-dossier]").evaluateAll(x => x.map(e => [e.getAttribute("data-groupe-du-dossier"), e.getAttribute("data-total")]));
        await s.locator('[data-rendu="liste"]').click();
        await d.waitFor({ state: "detached" });
        expect(sansRendu(page.url())).toBe(sansRendu(duDossier));
        for (const [cle, total] of totaux.filter(([cle]) => role === "visiteur" || cle !== "porte_sur:entrant:énoncé")) expect(await s.locator(`[data-categorie="${cle}"]`).innerText(), cle!).toContain(`(${total}`);
        await page.goBack();
        await d.waitFor();
        expect(page.url()).toBe(duDossier);

        // Étape 2 : chaque forme dit son écriture, sa langue, sa source, son statut ; le passage s'ouvre en volet.
        const noms = d.locator('[data-niveau="noms"]');
        const han = noms.locator(`[data-forme="${HAN}"]`);
        expect(await noms.locator(`[data-colonne="plants.latin_name"] [data-langue]`).innerText()).toBe("latin scientifique");
        expect([await han.locator("[data-ecriture]").innerText(), await han.locator("[data-langue]").innerText(), await han.locator("[data-statut]").innerText()]).toEqual(["han", "non renseignée", "relevée"]);
        await capture(page, '[data-niveau="noms"]', `2-noms-${role}`);
        await han.locator("[data-voir-le-passage]").click();
        const carte = page.locator("[data-carte]");
        await carte.waitFor();
        expect(await carte.innerText()).toContain(HAN);
        await carte.locator(`[data-branche="plante:${P2.ESPECE}"]`).click();
        await page.waitForURL(u => u.pathname === `/plantes/${P2.ESPECE}` || u.searchParams.get("centre") === `plante:${P2.ESPECE}`);
        await page.goBack();
        await attendre(page, `plante:${P2.A}`);
        await expect.poll(() => page.url()).toBe(duDossier);

        // Étape 3 : chercher cette graphie, ouvrir un résultat, revenir.
        await noms.locator(`[data-forme="${HAN}"] [data-chercher-cette-graphie]`).click();
        await page.locator(`[data-resultat="énoncé:${P2.PUBLIC}"]`).waitFor({ timeout: 20_000 });
        expect(new URL(page.url()).pathname).toBe("/explorer");
        expect([requete(page).get("q"), requete(page).get("question")]).toEqual([HAN, QUESTION]);
        expect(await groupes(page)).toEqual(["énoncés"]);
        expect(await page.locator("[data-resultat] [data-trouvee]").evaluateAll(x => x.map(e => e.getAttribute("data-trouvee")))).toEqual(["enonces.sujet"]);
        expect(await page.locator("[data-resultats]").innerText()).not.toContain(SECRET);
        const recherche = page.url();
        await page.locator(`[data-ouvrir="énoncé:${P2.PUBLIC}"]`).click();
        await attendre(page, `énoncé:${P2.PUBLIC}`);
        expect(await s.locator("[data-ma-question]").inputValue()).toBe(QUESTION);
        await page.goBack();
        await expect.poll(() => page.url()).toBe(recherche);
        await page.goBack();
        await attendre(page, `plante:${P2.A}`);
        await d.waitFor();
        expect(page.url()).toBe(duDossier);
        expect(await s.locator("[data-ma-question]").inputValue()).toBe(QUESTION);

        // Le fil garde le détour, puis la matière, la recherche, l'énoncé ; revenir par lui rend la même vue.
        await page.goto(`${site.baseUrl}/lire-une-figure`, { waitUntil: "domcontentloaded" });
        await page.locator("[data-fil-sur-la-page] [data-ouvrir-le-fil]").click();
        const fil = page.locator("[data-fil-d-enquete]");
        await fil.waitFor();
        expect(await fil.locator("[data-etape]").evaluateAll(x => x.map(e => e.getAttribute("data-etape")))).toEqual([`plante:${P2.A}`, `énoncé:${P2.PUBLIC}`, `plante:${P2.ESPECE}`, `plante:${P2.A}`, `recherche:${HAN}`, `énoncé:${P2.PUBLIC}`]);
        const [md] = await Promise.all([page.waitForEvent("download"), fil.locator('[data-exporter-le-fil="md"]').click()]);
        const texte = fs.readFileSync((await md.path())!, "utf8");
        expect(texte).toContain("Ma question : ");
        expect(texte).toContain(HAN);
        await fil.locator('[data-revenir="3"]').click();
        await attendre(page, `plante:${P2.A}`);
        await d.waitFor();
        expect(page.url()).toBe(duDossier);
        expect(await page.locator("[data-jeu-local-prive]").count()).toBe(0);
        expect(erreurs).toEqual([]);
      } finally {
        await c.close();
      }
    }, 180_000);

  it("de l'autre extrémité : un nom latin, une graphie han, une graphie arabe, une absence", async () => {
    const c = await contexte(site, null);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site.baseUrl}/explorer`, { waitUntil: "domcontentloaded" });
      await chercher(page, GENRE);
      expect(await groupes(page)).toEqual(["matières", "taxons", "préparations"]);
      expect(await page.locator(`[data-resultat="plante:${P2.MASQUEE}"]`).count()).toBe(0);
      await capture(page, "[data-chercher-une-graphie]", "4-latin");
      const recherche = page.url();
      await page.locator(`[data-ouvrir="plante:${P2.A}"]`).click();
      await attendre(page, `plante:${P2.A}`);
      await page.locator("[data-dossier]").waitFor();
      expect([requete(page).get("centre"), requete(page).get("rendu")]).toEqual([`plante:${P2.A}`, "dossier"]);
      await page.goBack();
      await expect.poll(() => page.url()).toBe(recherche);

      await chercher(page, ARABE);
      expect(await sens(page, ARABE)).toEqual({ dir: "auto", sens: "rtl", texte: ARABE });
      expect(await page.locator("[data-graphie-cherchee]").evaluate(e => getComputedStyle(e).direction)).toBe("rtl");
      expect(await groupes(page)).toEqual(["énoncés"]);
      await capture(page, "[data-chercher-une-graphie]", "4-arabe");

      await chercher(page, HAN_ABSENT);
      expect(await page.locator("[data-aucune-fiche]").innerText()).toBe(AUCUN_MOT_NI_FICHE);
      expect(await page.locator("[data-resultat], [data-jeu-local-prive]").count()).toBe(0);
      await page.reload({ waitUntil: "domcontentloaded" });
      await page.locator("[data-aucune-fiche]").waitFor({ timeout: 20_000 });
      expect(await page.locator("[data-graphie-cherchee]").inputValue()).toBe(HAN_ABSENT);
      await capture(page, "[data-chercher-une-graphie]", "4-absence");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("avec le jeu local : un bloc à part, une ligne par langue, aucune fiche à sa place, rien dans un export", async () => {
    const c = await contexte(essai, null);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${essai.baseUrl}/explorer?q=${encodeURIComponent(HAN_PRIVE)}`, { waitUntil: "domcontentloaded" });
      const bloc = page.locator("[data-jeu-local-prive]");
      await bloc.waitFor({ timeout: 20_000 });
      expect(await page.locator("[data-bandeau-lecture-seule]").innerText()).toContain("jeu local privé");
      expect(await page.locator("[data-aucune-fiche]").innerText()).toBe(AUCUN_MOT_NI_FICHE);
      expect(await page.locator("[data-resultat]").count()).toBe(0);
      expect(await bloc.locator("h4").innerText()).toBe(TITRE_DU_JEU_LOCAL);
      expect(await bloc.locator("[data-forme-privee] [data-langue]").allInnerTexts()).toEqual(["chinois classique", "japonais"]);
      expect(await bloc.locator("[data-forme-privee] [data-statut]").allInnerTexts()).toEqual(["proposée", "établie"]);
      await capture(page, "[data-chercher-une-graphie]", "4-jeu-local");
      await chercher(page, formesPrivees[2].graphie);
      expect((await sens(page, formesPrivees[2].graphie)).sens).toBe("rtl");

      await page.goto(`${essai.baseUrl}/explorer?centre=plante:${P2.A}&rendu=dossier`, { waitUntil: "domcontentloaded" });
      await bloc.waitFor({ timeout: 20_000 });
      expect(await page.locator('[data-niveau="noms"] [data-forme]').count()).toBe(6);
      const [json] = await Promise.all([page.waitForEvent("download"), page.locator('[data-exporter="json"]').click()]);
      expect(fs.readFileSync((await json.path())!, "utf8")).not.toContain(HAN_PRIVE);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("la variable sans les deux marques du site d'essai : aucun bloc privé, aucune mention au bandeau, une ligne au journal", async () => {
    for (const [s, manque, bandeaux] of [[sansLectureSeule, "SITE_LECTURE_SEULE=1", 0], [sansPorte, "SITE_ACCESS_PASSWORD", 1]] as const) {
      const c = await contexte(s, null);
      const page = await c.newPage();
      const erreurs = erreursDe(page);
      try {
        await page.goto(`${s.baseUrl}/explorer?q=${encodeURIComponent(HAN_PRIVE)}`, { waitUntil: "domcontentloaded" });
        await page.locator("[data-aucune-fiche]").waitFor({ timeout: 20_000 });
        expect(await page.locator("[data-jeu-local-prive]").count(), manque).toBe(0);
        await page.goto(`${s.baseUrl}/explorer?centre=plante:${P2.A}&rendu=dossier`, { waitUntil: "domcontentloaded" });
        await page.locator('[data-niveau="noms"] [data-forme]').first().waitFor({ timeout: 20_000 });
        expect(await page.locator("[data-jeu-local-prive]").count(), manque).toBe(0);
        const bandeau = page.locator("[data-bandeau-lecture-seule]");
        expect(await bandeau.count(), manque).toBe(bandeaux);
        if (bandeaux) expect(await bandeau.innerText()).not.toContain("jeu local");
        const journal = s.output().split("\n").filter(l => l.includes("jeu local privé"));
        expect(journal, manque).toHaveLength(1);
        expect(journal[0]).toContain(`il manque ${manque} ;`);
        expect(erreurs).toEqual([]);
      } finally {
        await c.close();
      }
    }
  }, 120_000);

  it("à 390 px, ni le dossier ni la recherche ne font défiler la page de côté", async () => {
    const c = await contexte(site, null, 390);
    const page = await c.newPage();
    try {
      for (const [adresse, quoi] of [[`/explorer?centre=plante:${P2.A}&rendu=dossier`, "[data-dossier]"], [`/explorer?q=${GENRE}`, "[data-resultats]"]]) {
        await page.goto(`${site.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
        await page.locator(quoi).waitFor({ timeout: 20_000 });
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), adresse).toBeLessThanOrEqual(0);
        await capture(page, "main", `390-${quoi.replace(/\W/g, "")}`);
      }
    } finally {
      await c.close();
    }
  }, 90_000);
});
