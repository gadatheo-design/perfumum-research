/**
 * Lot X1 : l'explorateur, le fil d'enquête et le site d'essai en lecture seule, dans Chromium, sur le site
 * construit (server/test-support/site-autonome.ts, réseau sortant coupé). Données synthétiques, écrites
 * dans la base de test le temps du fichier : une plante, deux molécules, deux articles, un énoncé non
 * public dont le pont est accepté.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `X1_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { P1, installerLeParcours, nomDe, retirerLeParcours } from "./test-support/x1-parcours";
import { ABSENCE_D_UN_COUPLE, PHRASE_DE_LA_COMPARAISON } from "../shared/phrases";
import { ARABE, ART, AX1, ESP, M, RES, installerLesNoms, retirerLesNoms } from "./test-support/x1-noms";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { BANDEAU_LECTURE_SEULE, MENTION_DU_JEU_LOCAL, MESSAGE_LECTURE_SEULE } from "./_core/lectureSeule";
import { FORMAT_DE_L_ENQUETE } from "../shared/enquete";
import { lireExportDExploration } from "../shared/exploration";

const X1 = 9_817_000;
const PLANTE = X1 + 1;
const MOLECULES = [X1 + 11, X1 + 12];
const FICHES = [X1 + 21, X1 + 22];
const LOT = X1 + 30;
const ENONCE = X1 + 41;
const JETON = "x1gardefou";
const CONTIENT = "contient:sortant:molécule";

let site: StandaloneSite | undefined;
/** Le même site, en lecture seule ; arrêté à la fin seulement : arrêter un site ferme les connexions à la base du test. */
let essai: StandaloneSite | undefined;
/** Le site au jeu local privé, arrêté à la fin lui aussi. */
const sitesPrives: StandaloneSite[] = [];
let navigateur: Browser | undefined;
let visiteur: BrowserContext | undefined;
let adresses = 0;

async function retirer() {
  await withMysqlConnection(async c => {
    await c.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ?", [ENONCE]);
    await c.query("DELETE FROM enonces WHERE id = ?", [ENONCE]);
    await c.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
    await c.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
    await c.query("DELETE FROM plant_molecules WHERE plant_id = ?", [PLANTE]);
    await c.query("DELETE FROM bibliography_entries WHERE id IN (?)", [FICHES]);
    await c.query("DELETE FROM molecules WHERE id IN (?)", [MOLECULES]);
    await c.query("DELETE FROM plants WHERE id = ?", [PLANTE]);
  });
}

/** Une ligne de la base de test recopiée sous un autre identifiant et un nom d'essai. */
async function copier(table: "plants" | "molecules", id: number, reste: Record<string, string | null>) {
  await withMysqlConnection(async c => {
    await c.query(`CREATE TEMPORARY TABLE x1_copie AS SELECT * FROM ${table} ORDER BY id LIMIT 1`);
    await c.query("UPDATE x1_copie SET ?", [{ id, ...reste }]);
    await c.query(`INSERT INTO ${table} SELECT * FROM x1_copie`);
    await c.query("DROP TEMPORARY TABLE x1_copie");
  });
}

async function contexte(s: StandaloneSite, cookie: string | null, largeur = 1280): Promise<BrowserContext> {
  const c = await navigateur!.newContext({
    viewport: { width: largeur, height: 900 },
    locale: "fr-FR",
    acceptDownloads: true,
    ...(process.env.X1_CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${++adresses}` },
  });
  if (cookie) {
    const [name, ...value] = cookie.split("=");
    await c.addCookies([{ name, value: value.join("="), url: s.baseUrl }]);
  }
  await c.route("**/*", route => (new URL(route.request().url()).origin === s.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  return c;
}

// Le réseau du serveur est coupé : la fiche molécule dit que PubChem est injoignable (EXPECTED_ERRORS du garde-fou).
const erreursDe = (page: Page) => {
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|PubChem est injoignable/.test(m.text()) && erreurs.push(m.text()));
  return erreurs;
};
const section = (page: Page) => page.locator("[data-explorateur]");
const empreinte = (page: Page) => section(page).locator("[data-empreinte]").innerText();

async function ouvrir(page: Page, adresse: string, s = site!) {
  await page.goto(`${s.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  await section(page).waitFor({ timeout: 20_000 });
  await section(page).scrollIntoViewIfNeeded();
  await section(page).locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
}
async function capture(page: Page, nom: string) {
  if (!process.env.X1_CAPTURES) return;
  await section(page).screenshot({ path: path.join(process.env.X1_CAPTURES, `${nom}.png`) });
}

beforeAll(async () => {
  await retirer();
  await installerLeParcours();
  await installerLesNoms();
  await copier("plants", PLANTE, { name: `AAA plante ${JETON}`, latin_name: `Aaa ${JETON}`, gbif_countries: null });
  for (const [n, id] of MOLECULES.entries()) await copier("molecules", id, { name: `AAA molécule ${n + 1} ${JETON}` });
  await withMysqlConnection(async c => {
    for (const [n, id] of FICHES.entries())
      await c.query("INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', ?, 'Revue')", [id, `${JETON}-${n}`, `Article ${n + 1} ${JETON}`, 2010 + 8 * n]);
    for (const m of MOLECULES) await c.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [PLANTE, m]);
    await c.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'garde-fou-x1', 'fini')", [LOT]);
    for (const f of FICHES)
      await c.query(
        `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
         VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
        [PLANTE, MOLECULES[0], f, PLANTE, MOLECULES[0], LOT]
      );
    await c.query("INSERT INTO enonces (id, cle, assertion, sujet, statut, methode, echelle, publique) VALUES (?, ?, ?, 'Sujet', 'Canonique', 'test', 'Matière', 0)", [ENONCE, `${JETON}-e`, `Affirmation ${JETON}`]);
    await c.query(
      `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
       VALUES ('enonces', ?, 'sujet', 'Taxon', ?, ?, 'AAA plante', 'manuel', 'Acceptée', 'garde-fou')`,
      [ENONCE, PLANTE, `${JETON}-e`]
    );
  });
  if (process.env.X1_CAPTURES) fs.mkdirSync(process.env.X1_CAPTURES, { recursive: true });
  site = await startStandaloneSite();
  navigateur = await chromium.launch();
  visiteur = await contexte(site, null);
}, 120_000);

afterAll(async () => {
  await navigateur?.close();
  await retirer();
  await retirerLeParcours();
  await retirerLesNoms();
  for (const s of sitesPrives) await s.stop();
  await essai?.stop();
  await site?.stop();
}, 60_000);

describe("lot X1 : l'explorateur sur une fiche plante", () => {
  it("liste, graphe, frise, portrait : la même lecture, et chaque rendu est un pas de l'historique", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}`);
      const s = section(page);
      expect(new URL(page.url()).search).toBe("");
      expect(await s.locator(`[data-categorie="${CONTIENT}"] [data-marque-de-l-explorateur]`).count()).toBe(2);
      const avant = await empreinte(page);
      await capture(page, "plante-liste");
      await s.locator('[data-rendu="graphe"]').click();
      await s.locator('[data-dessin="explorateur-graphe"] svg').waitFor();
      expect(await s.locator('[data-dessin="explorateur-graphe"] [data-marque]').count()).toBe(2);
      expect(await empreinte(page)).toBe(avant);
      await capture(page, "plante-graphe");
      await s.locator('[data-rendu="frise"]').click();
      await expect.poll(() => s.locator('[data-dessin="explorateur-frise"] [data-temoin]').count()).toBe(2);
      await capture(page, "plante-frise");
      await s.locator('[data-rendu="portrait"]').click();
      await s.locator('[data-dessin="figure"] svg').waitFor();
      await capture(page, "plante-portrait");
      await page.goBack();
      await s.locator('[data-dessin="explorateur-frise"]').waitFor();
      await page.goBack();
      await s.locator('[data-dessin="explorateur-graphe"]').waitFor();
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("une catégorie décochée et un témoin exclu réécrivent l'adresse ; recharger rend la même vue ; réafficher la rétablit", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      const s = section(page);
      const depart = await empreinte(page);
      await s.locator("[data-liste-des-temoins] summary").click();
      await s.locator(`[data-exclure-temoin="${FICHES[0]}"]`).click();
      await expect.poll(() => new URL(page.url()).searchParams.get("ex")).toContain(`t${FICHES[0]}`);
      await s.locator("[data-apres-retrait]").waitFor();
      await s.locator("[data-reafficher]").click();
      await expect.poll(() => s.locator("[data-message-de-l-explorateur]").innerText()).toContain("empreinte identique");
      expect(await empreinte(page)).toBe(depart);
      await s.locator(`[data-exclure-temoin="${FICHES[0]}"]`).click();

      const pastille = s.locator(`[data-pastille="${CONTIENT}"]`);
      expect(await pastille.getAttribute("aria-pressed")).toBe("true");
      await pastille.click();
      await expect.poll(() => new URL(page.url()).searchParams.has("cat")).toBe(true);
      await expect.poll(() => s.locator(`[data-dessin="explorateur-graphe"] [data-marque^="${CONTIENT}"]`).count()).toBe(0);
      const [adresse, vue] = [page.url(), await empreinte(page)];
      await page.reload({ waitUntil: "domcontentloaded" });
      await s.locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
      expect(page.url()).toBe(adresse);
      expect(await empreinte(page)).toBe(vue);
      expect(await pastille.getAttribute("aria-pressed")).toBe("false");
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("« ouvrir » une molécule puis « retour » rend la vue de départ ; le fil montre deux étapes et s'exporte", async () => {
    const c = await contexte(site!, null);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?sig=L,B&prof=2&dev=${CONTIENT}%3Econtient:entrant:plante`);
      const s = section(page);
      const [adresse, vue] = [page.url(), await empreinte(page)];
      await s.locator(`[data-ouvrir="molécule:${MOLECULES[0]}"]`).first().click();
      await page.waitForURL(`**/molecules/${MOLECULES[0]}?**`);
      expect(new URL(page.url()).searchParams.get("sig")).toBe("L,B");
      await page.locator(`[data-explorateur="molécule:${MOLECULES[0]}"] [data-comptes-de-l-explorateur]`).waitFor({ timeout: 20_000 });
      await capture(page, "molecule-liste");
      await page.goBack();
      await page.locator(`[data-explorateur="plante:${PLANTE}"] [data-comptes-de-l-explorateur]`).waitFor({ timeout: 20_000 });
      expect(page.url()).toBe(adresse);
      expect(await empreinte(page)).toBe(vue);

      await s.locator(`[data-epingler="molécule:${MOLECULES[1]}"]`).first().click();
      await expect.poll(() => new URL(page.url()).searchParams.get("ep")).toBe(`molécule:${MOLECULES[1]}`);
      await s.locator("[data-ouvrir-le-fil]").click();
      const fil = page.locator("[data-fil-d-enquete]");
      await fil.waitFor();
      expect(await fil.locator("[data-etape]").evaluateAll(e => e.map(x => x.getAttribute("data-etape")))).toEqual([`plante:${PLANTE}`, `molécule:${MOLECULES[0]}`]);
      expect(await fil.locator("[data-epingle]").count()).toBe(1);
      const [json] = await Promise.all([page.waitForEvent("download"), fil.locator('[data-exporter-le-fil="json"]').click()]);
      expect(JSON.parse(fs.readFileSync((await json.path())!, "utf8"))).toMatchObject({ format: FORMAT_DE_L_ENQUETE, etapes: [{ id: PLANTE }, { id: MOLECULES[0] }] });
      const [md] = await Promise.all([page.waitForEvent("download"), fil.locator('[data-exporter-le-fil="md"]').click()]);
      expect(fs.readFileSync((await md.path())!, "utf8").split("\n").filter(l => /^\d+\. /.test(l))).toHaveLength(2);
      await fil.locator('[data-revenir="1"]').click();
      await page.waitForURL(`**/molecules/${MOLECULES[0]}?**`);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("les exports : la planche SVG et le JSON (spécification et sélection)", async () => {
    const page = await visiteur!.newPage();
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      const s = section(page);
      const [svg] = await Promise.all([page.waitForEvent("download"), s.locator('[data-commandes-de-l-explorateur] [data-exporter="svg"]').click()]);
      expect(fs.readFileSync((await svg.path())!, "utf8")).not.toContain("var(");
      const [json] = await Promise.all([page.waitForEvent("download"), s.locator('[data-commandes-de-l-explorateur] [data-exporter="json"]').click()]);
      expect(lireExportDExploration(fs.readFileSync((await json.path())!, "utf8"))).toMatchObject({ spec: { figure: "relations", centre: { id: PLANTE } }, selection: { rendu: "graphe" } });
    } finally {
      await page.close();
    }
  }, 60_000);

  it("une marque du graphe ouvre « Pourquoi ce lien ? », Échap le ferme", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      await section(page).locator(`[data-dessin="explorateur-graphe"] [data-marque="${CONTIENT}|molécule:${MOLECULES[0]}"]`).dispatchEvent("click");
      const volet = page.locator('[data-volet-des-liens="pourquoi"]');
      await volet.waitFor({ state: "visible", timeout: 15_000 });
      await page.keyboard.press("Escape");
      await expect.poll(() => volet.count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 60_000);

  it("l'énoncé non public n'apparaît qu'à l'administration", async () => {
    const admin = await contexte(site!, site!.adminCookie);
    const page = await visiteur!.newPage();
    const deLAdmin = await admin.newPage();
    try {
      await ouvrir(page, `/plantes/${PLANTE}`);
      expect(await section(page).locator(`[data-marque-de-l-explorateur$="énoncé:${ENONCE}"]`).count()).toBe(0);
      await ouvrir(deLAdmin, `/plantes/${PLANTE}`);
      await section(deLAdmin).locator(`[data-marque-de-l-explorateur$="énoncé:${ENONCE}"]`).waitFor({ timeout: 15_000 });
      expect(await section(deLAdmin).locator('[data-sigle="P"]').count()).toBe(1);
      expect(await section(page).locator('[data-sigle="P"]').count()).toBe(0);
    } finally {
      await page.close();
      await admin.close();
    }
  }, 90_000);
});

describe("lot X1 : les autres pages", () => {
  it("/explorer : le centre nommé en tête, un seul en-tête, le fil d'Ariane du plan ; sans centre, la page dit par où entrer", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/explorer?centre=plante:${PLANTE}&rendu=graphe`);
      expect(await page.locator("[data-centre-de-l-explorateur]").innerText()).toContain(`AAA plante ${JETON}`);
      expect((await page.locator("[data-fil-ariane-entete]").first().innerText()).replace(/\s+/g, " ")).toMatch(/Projet et sources.*Explorateur de relations/);
      expect(await page.locator("footer").count()).toBe(1);
      await section(page).locator('[data-rendu="liste"]').click();
      await expect.poll(() => new URL(page.url()).searchParams.get("centre")).toBe(`plante:${PLANTE}`);
      await page.goBack();
      await section(page).locator('[data-dessin="explorateur-graphe"] svg').waitFor();
      await capture(page, "explorer");
      await page.goto(`${site!.baseUrl}/explorer`, { waitUntil: "domcontentloaded" });
      await page.getByText("L'explorateur part d'un objet.").waitFor({ timeout: 15_000 });
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("article et énoncé : la section est là, sans erreur", async () => {
    const admin = await contexte(site!, site!.adminCookie);
    const page = await admin.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/articles/${FICHES[0]}`);
      expect(await section(page).locator('[data-categorie="rapporte:sortant:plante"] [data-marque-de-l-explorateur]').count()).toBe(1);
      await capture(page, "article-liste");
      await ouvrir(page, `/explorer?centre=${encodeURIComponent("énoncé")}:${ENONCE}`);
      expect(await section(page).locator("[data-marque-de-l-explorateur]").count()).toBeGreaterThan(0);
      expect(erreurs).toEqual([]);
    } finally {
      await admin.close();
    }
  }, 90_000);

  it("à 390 px, l'explorateur ne fait pas défiler la page de côté", async () => {
    const telephone = await contexte(site!, null, 390);
    const page = await telephone.newPage();
    try {
      for (const rendu of ["liste", "graphe", "frise"]) {
        await ouvrir(page, `/explorer?centre=plante:${PLANTE}&rendu=${rendu}&prof=2&dev=${CONTIENT}%3Econtient:entrant:plante`);
        expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth), rendu).toBeLessThanOrEqual(0);
        await capture(page, `telephone-${rendu}`);
      }
    } finally {
      await telephone.close();
    }
  }, 90_000);
});

describe("lot X1 : le site d'essai en lecture seule", () => {
  it("sans la variable, aucun bandeau", async () => {
    const page = await visiteur!.newPage();
    try {
      await ouvrir(page, `/plantes/${PLANTE}`);
      expect(await page.locator("[data-bandeau-lecture-seule]").count()).toBe(0);
      expect(await (await fetch(site!.baseUrl)).text()).not.toContain("perfumum-lecture-seule");
    } finally {
      await page.close();
    }
  }, 60_000);

  it("avec SITE_LECTURE_SEULE=1 : le bandeau sur chaque page, une mutation d'administrateur refusée, la base inchangée", async () => {
    const connexions = () => withMysqlConnection(async c => ((await c.query("SELECT id, role, lastSignedIn FROM users ORDER BY id")) as unknown as [unknown[]])[0]);
    essai = await startStandaloneSite({ SITE_LECTURE_SEULE: "1" });
    const avant = await connexions();
    const c = await contexte(essai, essai.adminCookie);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    for (const adresse of ["/", `/plantes/${PLANTE}`, "/admin"]) {
      await page.goto(`${essai.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
      await page.locator("[data-bandeau-lecture-seule]").waitFor({ timeout: 20_000 });
      expect(await page.locator("[data-bandeau-lecture-seule]").innerText()).toBe(BANDEAU_LECTURE_SEULE);
    }
    await ouvrir(page, `/plantes/${PLANTE}`, essai);
    if (process.env.X1_CAPTURES) {
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.screenshot({ path: path.join(process.env.X1_CAPTURES, "bandeau.png") });
    }
    const r = await fetch(`${essai.baseUrl}/api/trpc/plants.delete`, { method: "POST", headers: { "content-type": "application/json", cookie: essai.adminCookie }, body: JSON.stringify({ json: { id: PLANTE } }) });
    expect(r.status).toBe(403);
    expect(await r.text()).toContain(MESSAGE_LECTURE_SEULE);
    expect(erreurs).toEqual([]);
    expect(await connexions()).toEqual(avant);
  }, 120_000);
});

describe("lot X1, suite : le dossier, les noms, la question, les axes", () => {
  const QUESTION = "Qui nomme cette résine ?";

  it("le dossier : par niveau, les mêmes comptes que la liste, rien d'additionné avec le taxon", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${RES}`);
      const s = section(page);
      const avant = await empreinte(page);
      const enListe = await s.locator(`[data-categorie="${CONTIENT}"] [data-marque-de-l-explorateur]`).count();
      expect(enListe).toBe(4);
      await s.locator('[data-rendu="dossier"]').click();
      const d = s.locator("[data-dossier]");
      await d.waitFor();
      expect(new URL(page.url()).searchParams.get("rendu")).toBe("dossier");
      expect(await empreinte(page)).toBe(avant);
      expect(await d.locator('[data-niveau="fiche"]').innerText()).toMatch(/matière.*resine_brute/s);
      expect(await d.locator('[data-niveau="taxon"]').innerText()).toContain("Zorbal des collines");
      expect(await d.locator('[data-preparations="huile_essentielle"]').innerText()).toContain("Huile de zorbal");
      const molecules = d.locator('[data-niveau="molecules"]');
      expect(await molecules.innerText()).toContain("4 molécules sur cette fiche");
      expect(await molecules.innerText()).toContain("3 des 4 molécules chargées ont aussi une ligne sur le taxon");
      const lotus = molecules.locator('[data-source-de-ligne^="LOTUS"]');
      await lotus.locator("summary").click();
      expect(await lotus.locator("[data-marque-de-l-explorateur]").count()).toBe(3);
      expect(await molecules.locator("[data-source-de-ligne]").count()).toBe(2);
      // Éteinte à l'ouverture ; sa pastille l'allume.
      expect(await d.locator('[data-niveau="equivalentes"]').count()).toBe(0);
      await s.locator('[data-pastille="fiches_equivalentes"]').click();
      await d.locator('[data-niveau="equivalentes"]').waitFor();
      expect(await d.locator('[data-niveau="equivalentes"]').innerText()).toMatch(/Zorbal du soir.*synonym/is);
      expect(await d.locator('[data-niveau="equivalentes"]').innerText()).not.toContain("Zorbal caché");
      await capture(page, "dossier");
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("la question suit dans l'adresse, survit à « ouvrir » puis « retour », et s'exporte avec le fil", async () => {
    const c = await contexte(site!, null);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${RES}`);
      const s = section(page);
      await s.locator("[data-ma-question]").fill(QUESTION);
      await expect.poll(() => new URL(page.url()).searchParams.get("q")).toBe(QUESTION);
      await s.locator(`[data-ouvrir="molécule:${M(1)}"]`).click();
      await page.waitForURL(`**/molecules/${M(1)}**`);
      await section(page).locator("[data-ma-question]").waitFor({ timeout: 20_000 });
      expect(await section(page).locator("[data-ma-question]").inputValue()).toBe(QUESTION);
      await page.goBack();
      await page.waitForURL(`**/plantes/${RES}**`);
      await section(page).locator("[data-ma-question]").waitFor({ timeout: 20_000 });
      expect(await section(page).locator("[data-ma-question]").inputValue()).toBe(QUESTION);
      await section(page).locator("[data-ouvrir-le-fil]").click();
      const fil = page.locator("[data-fil-d-enquete]");
      expect(await fil.locator("[data-question-de-l-etape]").count()).toBe(2);
      const attendu = page.waitForEvent("download");
      await fil.locator('[data-exporter-le-fil="md"]').click();
      expect(fs.readFileSync((await (await attendu).path())!, "utf8")).toContain(`question : ${QUESTION}`);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("ouvrir un axe mène à sa page ; le fil, présent sur elle, rend la vue de départ et la question", async () => {
    const c = await contexte(site!, null);
    const page = await c.newPage();
    try {
      await ouvrir(page, `/articles/${ART}?q=${encodeURIComponent(QUESTION)}&rendu=graphe`);
      const s = section(page);
      expect(await s.locator('[data-dessin="explorateur-graphe"] [data-voie]').count()).toBeGreaterThan(0);
      await s.locator("[data-graphe-en-liste]").click();
      const axe = s.locator(`[data-ouvrir="axe:${AX1}"]`);
      await axe.waitFor();
      expect(await s.locator(`[data-marque-de-l-explorateur$="axe:${AX1}"]`).innerText()).toMatch(/voie : direct/);
      await axe.click();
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

  it("/explorer par une graphie : intacte, de droite à gauche, dans l'adresse ; rien d'inventé quand rien ne la porte", async () => {
    const page = await visiteur!.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site!.baseUrl}/explorer`, { waitUntil: "domcontentloaded" });
      const zone = page.locator("[data-chercher-une-graphie]");
      await zone.locator("input").fill(ARABE);
      await zone.locator('button[type="submit"]').click();
      const r = zone.locator("[data-resultats-de-graphie]");
      await r.waitFor({ timeout: 20_000 });
      expect(new URL(page.url()).searchParams.get("graphie")).toBe(ARABE);
      const graphie = r.locator("[data-graphie]").first();
      expect(await graphie.innerText()).toBe(ARABE);
      expect(await graphie.evaluate(e => getComputedStyle(e).direction)).toBe("rtl");
      expect(await r.innerText()).toContain("écriture arabe, détectée");
      expect(await r.locator(`[data-resultat="plante:${RES}"]`).count()).toBe(1);
      expect(await page.locator("[data-jeu-local-prive]").count()).toBe(0);
      if (process.env.X1_CAPTURES) await page.screenshot({ path: path.join(process.env.X1_CAPTURES, "graphie.png") });
      await r.locator(`[data-resultat="plante:${RES}"] a`).click();
      await section(page).locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
      expect(new URL(page.url()).searchParams.get("centre")).toBe(`plante:${RES}`);
      await page.goto(`${site!.baseUrl}/explorer?graphie=${encodeURIComponent("沉香")}`, { waitUntil: "domcontentloaded" });
      await page.getByText("aucune fiche ne porte cette graphie").waitFor({ timeout: 20_000 });
      expect(await page.locator("[data-resultat]").count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await page.close();
    }
  }, 90_000);

  it("deux épingles de types différents se comparent depuis le fil", async () => {
    const c = await contexte(site!, null);
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${RES}`);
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
      expect(await p.locator('[data-relation-comparee="plante"], [data-relation-comparee="molécule"]').count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("le jeu local privé, sur le site d'essai seulement : un bloc à part, hors des comptes, des adresses et des exports ordinaires", async () => {
    const dossier = fs.mkdtempSync(path.join(os.tmpdir(), "perfumum-jeu-"));
    const fichier = path.join(dossier, "essai.json");
    const forme = { graphie: "ζορβαλον", ecriture: "grecque", langue: "langue inventée", translitteration: "zorbalon", sens: null, traduction: null, source: { type: "liste inventée", reference: "ligne 1", lieu: null, periode: null }, cible: { type: "plante", id: RES }, statut: "de travail" };
    fs.writeFileSync(fichier, JSON.stringify({ format: "perfumum-formes/1", formes: [forme] }));
    const prive = await startStandaloneSite({ SITE_LECTURE_SEULE: "1", JEU_LOCAL_PRIVE: fichier });
    const c = await contexte(prive, null);
    const page = await c.newPage();
    try {
      await ouvrir(page, `/plantes/${RES}`, prive);
      expect(await page.locator("[data-bandeau-lecture-seule]").innerText()).toContain(MENTION_DU_JEU_LOCAL);
      const s = section(page);
      expect(await s.locator("[data-jeu-local-prive]").innerText()).toContain(forme.graphie);
      expect(await s.locator("[data-jeu-local-prive] a").count()).toBe(0);
      await s.locator('[data-categorie="noms"] summary').click();
      expect(await s.locator("[data-formes-relevees]").innerText()).not.toContain(forme.graphie);
      const exporter = async (quoi: string) => {
        const attendu = page.waitForEvent("download");
        await s.locator(`[data-exporter="${quoi}"]`).click();
        const f = await attendu;
        return { nom: f.suggestedFilename(), texte: fs.readFileSync((await f.path())!, "utf8") };
      };
      expect((await exporter("json")).texte).not.toContain(forme.graphie);
      const essaiPrive = await exporter("essai-prive");
      expect(essaiPrive.nom).toMatch(/^essai-prive-/);
      expect(essaiPrive.texte).toContain(forme.graphie);
      expect(JSON.parse(essaiPrive.texte).mention).toMatch(/essai privé/);
      await capture(page, "jeu-prive");
      await page.goto(`${prive.baseUrl}/explorer?graphie=${encodeURIComponent(forme.graphie)}`, { waitUntil: "domcontentloaded" });
      await page.locator("[data-jeu-local-prive]").waitFor({ timeout: 20_000 });
      expect(await page.locator("[data-resultats-de-graphie]").getAttribute("data-resultats-de-graphie")).toBe("0");
      // Le même fichier, sans les variables : rien.
      const ailleurs = await visiteur!.newPage();
      await ouvrir(ailleurs, `/plantes/${RES}`);
      expect(await ailleurs.locator("[data-jeu-local-prive]").count()).toBe(0);
      await ailleurs.close();
    } finally {
      await c.close();
      sitesPrives.push(prive);
      fs.rmSync(dossier, { recursive: true });
    }
  }, 120_000);
});

/**
 * Le parcours 1 (consigne du 25.12) : je bifurque, je reviens, je retrouve ma sélection. Les quatre étapes,
 * en visiteur puis en administrateur, sur le jeu d'essai de server/test-support/x1-parcours.ts.
 */
describe("lot X1, parcours 1", () => {
  const chercherB = async (page: Page, nom: string, id: number) => {
    await page.locator("[data-choisir-une-fiche] input").fill(nom);
    await page.locator(`[data-fiche-proposee="${id}"]`).click();
  };
  const attendre = (page: Page, centre: string) => page.locator(`[data-explorateur="${centre}"] [data-comptes-de-l-explorateur]`).waitFor({ timeout: 20_000 });
  const etat = (page: Page, cote: "a" | "b") => page.locator(`[data-suivi] [data-etat="${cote}"]`);
  const lecture = async (page: Page) => ({ adresse: page.url(), empreinte: await empreinte(page), rapport: await page.locator("[data-rapport]").innerText(), a: await etat(page, "a").innerText(), b: await etat(page, "b").innerText() });

  for (const role of ["visiteur", "administrateur"] as const)
    it(`${role} : les quatre étapes`, async () => {
      const admin = role === "administrateur";
      const c = await contexte(site!, admin ? site!.adminCookie : null);
      const page = await c.newPage();
      const erreurs = erreursDe(page);
      const s = section(page);
      const photo = async (nom: string) => {
        if (!process.env.X1_CAPTURES) return;
        await page.waitForLoadState("networkidle");
        await page.waitForTimeout(800); // la transition de page finit : elle remonte la page une fois
        await s.screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours1-${nom}-${role}.png`), style: "header, [data-fil-ariane-entete] { transition: none !important; opacity: 0 !important }" });
      };
      try {
        // 1. La plante : une phrase par lien ; liste, graphe, retour.
        await ouvrir(page, `/plantes/${P1.A}`);
        expect(await s.locator('[data-sigle="P"]').count()).toBe(admin ? 1 : 0);
        if (admin) await s.locator('[data-sigle="P"]').check();
        await expect.poll(() => s.locator(`[data-categorie="${CONTIENT}"] [data-marque-de-l-explorateur]`).count()).toBe(admin ? 5 : 4);
        const phrases = await s.locator("[data-phrase]").allInnerTexts();
        expect(phrases).toHaveLength(await s.locator("[data-marque-de-l-explorateur]").count());
        expect(phrases).toContain(`${nomDe.a} — contient — ${nomDe.suivie}, d'après LOTUS (L)`);
        const [listeAdresse, listeEmpreinte] = [page.url(), await empreinte(page)];
        await s.locator('[data-rendu="graphe"]').click();
        await s.locator('[data-dessin="explorateur-graphe"] svg').waitFor();
        expect(await empreinte(page)).toBe(listeEmpreinte);
        await photo("1-graphe");
        await s.locator('[data-rendu="liste"]').click();
        await s.locator("[data-liste-de-l-explorateur]").waitFor();
        expect(page.url()).toBe(listeAdresse);
        await photo("1-liste");
        if (admin) await s.locator('[data-sigle="P"]').uncheck();

        // 2. Comparer, suivre une molécule, remplacer b : elle reste.
        await s.locator("[data-comparer-avec]").click();
        await chercherB(page, nomDe.b1, P1.B1);
        await expect.poll(() => page.locator("[data-rapport]").innerText()).toBe("2 sur 5 distincts (4 + 3 − 2)");
        expect(await page.locator("[data-phrase-de-la-comparaison]").innerText()).toBe(PHRASE_DE_LA_COMPARAISON);
        await s.locator(`[data-categorie="${CONTIENT}"] [data-suivre="molécule:${P1.SUIVIE}"]`).click();
        await expect.poll(() => etat(page, "b").getAttribute("data-present")).toBe("true");
        await page.locator("[data-remplacer-b]").click();
        await chercherB(page, nomDe.b2, P1.B2);
        await expect.poll(() => etat(page, "b").innerText()).toContain(ABSENCE_D_UN_COUPLE);
        expect(await etat(page, "a").innerText()).toContain("LOTUS (L)");
        expect(await page.locator("[data-ce-qui-a-change]").innerText()).toContain(`b a changé : ${P1.B1} → ${P1.B2}`);
        expect(await page.locator('[data-difference="sortis"]').innerText()).toContain(nomDe.suivie);
        await photo("2-comparer");
        const paire = await lecture(page);
        expect(new URL(paire.adresse).searchParams.get("cmp")).toBe(`plante:${P1.A}|plante:${P1.B2}`);
        expect(new URL(paire.adresse).searchParams.get("suivi")).toBe(`molécule:${P1.SUIVIE}`);

        // 3. L'énoncé, sa branche vers le lieu-période, l'autre énoncé : le lecteur choisit.
        await s.locator(`[data-marque-de-l-explorateur$="énoncé:${P1.A_VERIFIER}"] button`).first().click();
        const carte = page.locator('[data-volet-des-liens="carte"]');
        const branche = carte.locator(`[data-branche="lieu-période:${P1.LIEU}"]`);
        await branche.waitFor({ timeout: 15_000 });
        expect(await carte.locator("[data-statut-de-l-enonce]").innerText()).toBe("À vérifier");
        if (process.env.X1_CAPTURES) await carte.screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours1-3-carte-${role}.png`) });
        await branche.click();
        await attendre(page, `lieu-période:${P1.LIEU}`);
        expect(decodeURI(page.url())).toContain(`/explorer?centre=lieu-période:${P1.LIEU}`);
        expect(await page.locator("[data-centre-de-l-explorateur]").innerText()).toContain("sans page");
        expect(await s.locator(`[data-marque-de-l-explorateur]`).count()).toBe(admin ? 3 : 2);
        expect(await page.locator("main, body").first().innerText()).not.toContain(nomDe.suivie);
        await photo("3-lieu-periode");
        await s.locator(`[data-marque-de-l-explorateur$="énoncé:${P1.CANDIDAT}"] button`).first().click();
        await carte.locator(`[data-branche="plante:${P1.B2}"]`).waitFor({ timeout: 15_000 });
        expect(await carte.locator("[data-type-de-la-fiche]").allInnerTexts()).toContain("fiche plante de nature matière, type « oleoresine »");
        expect(await carte.locator('[data-decision="proposée"]').count()).toBe(admin ? 1 : 0);
        if (process.env.X1_CAPTURES) await carte.screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours1-3-candidat-${role}.png`) });
        await page.keyboard.press("Escape");
        await page.goBack();
        await attendre(page, `plante:${P1.A}`);
        await expect.poll(async () => JSON.stringify(await lecture(page))).toBe(JSON.stringify(paire));

        // 4. La molécule suivie, ouverte depuis la comparaison ; la notice de l'espèce ; retour.
        await page.locator("[data-ouvrir-le-suivi]").click();
        await attendre(page, `molécule:${P1.SUIVIE}`);
        expect(new URL(page.url()).searchParams.get("cmp")).toBe(`plante:${P1.A}|plante:${P1.B2}`);
        expect(await s.locator("[data-couple-sans-notice]").innerText()).toBe(`Notices reliées au couple matière ${nomDe.a} (${P1.A}) – ${nomDe.suivie} : ${ABSENCE_D_UN_COUPLE}.`);
        const notice = s.locator('[data-categorie="notices_d_un_autre_couple"]');
        expect(await notice.innerText()).toContain("changement de niveau");
        expect(await notice.innerText()).toContain(`espèce ${nomDe.espece} (${P1.ESPECE}) – ${nomDe.suivie}`);
        await photo("4-molecule");
        const molecule = page.url();
        await notice.locator(`[data-ouvrir="article:${P1.NOTICE}"]`).click();
        await attendre(page, `article:${P1.NOTICE}`);
        await page.goBack();
        await attendre(page, `molécule:${P1.SUIVIE}`);
        expect(page.url()).toBe(molecule);
        await page.goBack();
        await attendre(page, `plante:${P1.A}`);
        await expect.poll(async () => JSON.stringify(await lecture(page))).toBe(JSON.stringify(paire));

        // Le fil, sur une page sans explorateur : chaque étape, et la vue retrouvée depuis lui.
        await page.goto(`${site!.baseUrl}/lire-une-figure`, { waitUntil: "domcontentloaded" });
        await page.locator("[data-fil-sur-la-page] [data-ouvrir-le-fil]").click();
        const fil = page.locator("[data-fil-d-enquete]");
        await fil.waitFor();
        expect(await fil.locator("[data-etape]").evaluateAll(e => e.map(x => x.getAttribute("data-etape")))).toEqual([
          `plante:${P1.A}`, `énoncé:${P1.A_VERIFIER}`, `lieu-période:${P1.LIEU}`, `plante:${P1.A}`, `molécule:${P1.SUIVIE}`, `article:${P1.NOTICE}`,
        ]);
        if (process.env.X1_CAPTURES) await fil.screenshot({ path: path.join(process.env.X1_CAPTURES, `parcours1-4-fil-${role}.png`) });
        const [json] = await Promise.all([page.waitForEvent("download"), fil.locator('[data-exporter-le-fil="json"]').click()]);
        const exporte = JSON.parse(fs.readFileSync((await json.path())!, "utf8"));
        expect(exporte.format).toBe(FORMAT_DE_L_ENQUETE);
        expect(JSON.stringify(exporte)).not.toMatch(/"prive"|"adressePublique"/);
        await fil.locator('[data-revenir="3"]').click();
        await attendre(page, `plante:${P1.A}`);
        await expect.poll(async () => JSON.stringify(await lecture(page))).toBe(JSON.stringify(paire));
        expect(await page.locator("[data-donnees-changees]").count()).toBe(0);
        expect(erreurs).toEqual([]);
      } finally {
        await c.close();
      }
    }, 180_000);

  it("l'administration : l'énoncé non public ouvert est marqué dans le fil, et l'export public le laisse", async () => {
    const c = await contexte(site!, site!.adminCookie);
    const page = await c.newPage();
    try {
      await ouvrir(page, `/explorer?centre=lieu-période:${P1.LIEU}`);
      await section(page).locator(`[data-ouvrir="énoncé:${P1.CACHE}"]`).click();
      await attendre(page, `énoncé:${P1.CACHE}`);
      await page.locator("[data-ouvrir-le-fil]").first().click();
      const fil = page.locator("[data-fil-d-enquete]");
      expect(await fil.locator(`[data-etape="énoncé:${P1.CACHE}"]`).innerText()).toContain("non public");
      const lire = async (quoi: string) => {
        const [f] = await Promise.all([page.waitForEvent("download"), fil.locator(`[data-exporter-le-fil="${quoi}"]`).click()]);
        return fs.readFileSync((await f.path())!, "utf8");
      };
      expect(await lire("json")).not.toContain(String(P1.CACHE));
      expect(await lire("md")).not.toContain(String(P1.CACHE));
      expect(await lire("complet")).toContain("export complet (administration)");
    } finally {
      await c.close();
    }
  }, 90_000);

  it("une donnée changée entre deux visites se dit, et la sélection reste", async () => {
    const c = await contexte(site!, null);
    const page = await c.newPage();
    try {
      await ouvrir(page, `/plantes/${P1.B2}`);
      await section(page).locator(`[data-ouvrir="molécule:${P1.COMMUNE}"]`).first().click();
      await attendre(page, `molécule:${P1.COMMUNE}`);
      await withMysqlConnection(async m => void (await m.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [P1.B2, P1.SEULE])));
      await page.goto(`${site!.baseUrl}/plantes/${P1.B2}`, { waitUntil: "domcontentloaded" });
      await section(page).scrollIntoViewIfNeeded();
      await page.locator("[data-donnees-changees]").waitFor({ timeout: 20_000 });
    } finally {
      await withMysqlConnection(async m => void (await m.query("DELETE FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [P1.B2, P1.SEULE])));
      await c.close();
    }
  }, 90_000);
});
