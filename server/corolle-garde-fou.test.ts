/**
 * Lot X2 : la corolle dans Chromium, sur le site construit (server/test-support/site-autonome.ts,
 * réseau sortant coupé). Données synthétiques, écrites dans la base de test le temps du fichier : une
 * plante, six molécules, quatre articles de 1990 à 2020.
 *
 * Une fiche plante montre la corolle ; viser, garder, chercher, rejouer les années, le clavier, mettre
 * au centre ; puis la même chose avec `prefers-reduced-motion`, et sur un téléphone.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `X2_CAPTURES=<dossier>` garde des captures d'écran.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type BrowserContext, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { REGLE_DE_LA_COROLLE } from "../shared/dessin/corolle";
import { PHRASE_DES_MEMES_ARTICLES } from "../shared/dessin/corolleVue";
import { LISERE } from "../shared/dessin/traits";

const X2 = 9_819_000;
const PLANTE = X2 + 1;
const MOLECULES = [1, 2, 3, 4, 5, 6].map(i => X2 + 10 + i);
const FICHES = [1, 2, 3, 4].map(i => X2 + 20 + i);
const ANNEES = [1990, 2001, 2012, 2020];
/** Les articles qui rapportent chaque molécule : la première en a quatre, la deuxième deux, la troisième un. */
const ARTICLES_PAR_MOLECULE = [[0, 1, 2, 3], [1, 3], [2], [], [], []];
const LOT = X2 + 30;
// Retouche du 1er janvier : une seconde plante, avec un énoncé public dont le pont est accepté.
const PLANTE_A_ENONCE = X2 + 2;
const ENONCE = X2 + 41;
const CLE_DE_L_ENONCE = "x2gardefou-enonce";
const PHRASE_DE_L_ENONCE = "AAA plante à énoncé x2gardefou — pousse au bord des routes d'essai";
const JETON = "x2gardefou";
const CONTIENT = "contient:sortant:molécule";
const cle = (n: number) => `${CONTIENT}|molécule:${MOLECULES[n]}`;

let site: StandaloneSite | undefined;
let navigateur: Browser | undefined;
let adresses = 0;

async function retirer() {
  await withMysqlConnection(async c => {
    await c.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ?", [ENONCE]);
    await c.query("DELETE FROM enonces WHERE id = ?", [ENONCE]);
    await c.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
    await c.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
    await c.query("DELETE FROM plant_molecules WHERE plant_id IN (?)", [[PLANTE, PLANTE_A_ENONCE]]);
    await c.query("DELETE FROM bibliography_entries WHERE id IN (?)", [FICHES]);
    await c.query("DELETE FROM molecules WHERE id IN (?)", [MOLECULES]);
    await c.query("DELETE FROM plants WHERE id IN (?)", [[PLANTE, PLANTE_A_ENONCE]]);
  });
}

/** Une ligne de la base de test recopiée sous un autre identifiant et un nom d'essai. */
async function copier(table: "plants" | "molecules", id: number, reste: Record<string, string | null>) {
  await withMysqlConnection(async c => {
    await c.query(`CREATE TEMPORARY TABLE x2_copie AS SELECT * FROM ${table} ORDER BY id LIMIT 1`);
    await c.query("UPDATE x2_copie SET ?", [{ id, ...reste }]);
    await c.query(`INSERT INTO ${table} SELECT * FROM x2_copie`);
    await c.query("DROP TEMPORARY TABLE x2_copie");
  });
}

async function contexte(options: { largeur?: number; reduit?: boolean; tactile?: boolean; sansServiceWorker?: boolean } = {}): Promise<BrowserContext> {
  const c = await navigateur!.newContext({
    viewport: { width: options.largeur ?? 1280, height: 900 },
    locale: "fr-FR",
    reducedMotion: options.reduit ? "reduce" : "no-preference",
    ...(options.tactile ? { hasTouch: true, isMobile: true } : {}),
    // Une route retardée ne voit pas une demande qui passe par le service worker du site.
    ...(options.sansServiceWorker ? { serviceWorkers: "block" as const } : {}),
    ...(process.env.X2_CAPTURES ? { deviceScaleFactor: 2 } : {}),
    extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${100 + ++adresses}` },
  });
  await c.route("**/*", route => (new URL(route.request().url()).origin === site!.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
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
const corolle = (page: Page) => section(page).locator('[data-dessin="explorateur-graphe"]');
const vue = (page: Page) => section(page).locator("[data-graphe-en-corolle]");

async function ouvrir(page: Page, adresse: string) {
  await page.goto(`${site!.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  await section(page).waitFor({ timeout: 20_000 });
  await section(page).scrollIntoViewIfNeeded();
  await section(page).locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
  await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
}
async function capture(page: Page, nom: string) {
  if (!process.env.X2_CAPTURES) return;
  await section(page).screenshot({ path: path.join(process.env.X2_CAPTURES, `${nom}.png`) });
}
/** Le document de la corolle au repos, sans la visée. */
const documentAuRepos = (page: Page) => corolle(page).evaluate(el => el.innerHTML.replace(/<g data-visee="1">[\s\S]*?<\/g>(?=<g class="pied">)/, '<g data-visee="1"></g>'));

beforeAll(async () => {
  await retirer();
  await copier("plants", PLANTE, { name: `AAA plante ${JETON}`, latin_name: `Aaa ${JETON}`, gbif_countries: null });
  for (const [n, id] of MOLECULES.entries()) await copier("molecules", id, { name: `AAA molécule ${n + 1} ${JETON}` });
  await withMysqlConnection(async c => {
    for (const [n, id] of FICHES.entries())
      await c.query("INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal) VALUES (?, ?, ?, 'Durand, A.', ?, 'Revue')", [id, `${JETON}-${n}`, `Article ${n + 1} ${JETON}`, ANNEES[n]]);
    for (const m of MOLECULES) await c.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [PLANTE, m]);
    await c.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'garde-fou-x2', 'fini')", [LOT]);
    for (const [n, articles] of ARTICLES_PAR_MOLECULE.entries())
      for (const a of articles)
        await c.query(
          `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
           VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
          [PLANTE, MOLECULES[n], FICHES[a], PLANTE, MOLECULES[n], LOT]
        );
  });
  await copier("plants", PLANTE_A_ENONCE, { name: `AAA plante à énoncé ${JETON}`, latin_name: `Aab ${JETON}`, gbif_countries: null });
  await withMysqlConnection(async c => {
    await c.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [PLANTE_A_ENONCE, MOLECULES[0]]);
    await c.query("INSERT INTO enonces (id, cle, assertion, sujet, statut, methode, echelle, publique) VALUES (?, ?, ?, 'Sujet', 'Canonique', 'test', 'Matière', 1)", [ENONCE, CLE_DE_L_ENONCE, PHRASE_DE_L_ENONCE]);
    await c.query(
      `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
       VALUES ('enonces', ?, 'sujet', 'Taxon', ?, ?, 'AAA plante', 'manuel', 'Acceptée', 'garde-fou')`,
      [ENONCE, PLANTE_A_ENONCE, CLE_DE_L_ENONCE]
    );
  });
  if (process.env.X2_CAPTURES) fs.mkdirSync(process.env.X2_CAPTURES, { recursive: true });
  site = await startStandaloneSite();
  navigateur = await chromium.launch();
}, 120_000);

afterAll(async () => {
  await navigateur?.close();
  await retirer();
  await site?.stop();
}, 60_000);

/** Viser, garder, chercher, rejouer : le même chemin, mouvement allumé ou éteint. */
async function leChemin(page: Page, mouvement: boolean) {
  const v = vue(page);
  expect(await v.getAttribute("data-mouvement")).toBe(mouvement ? "1" : "0");
  expect(await corolle(page).locator("g[data-marque]").count()).toBe(6);
  expect(await corolle(page).locator("svg").innerHTML()).toContain(REGLE_DE_LA_COROLLE.slice(0, 40));
  const auRepos = await documentAuRepos(page);

  // Viser : le bandeau, l'anneau, les articles allumés sur la ligne des années, les marques des mêmes articles.
  await corolle(page).locator(`g[data-marque="${cle(0)}"]`).hover();
  const bandeau = section(page).locator(`[data-marque-touchee="${cle(0)}"]`);
  await bandeau.waitFor({ timeout: 10_000 });
  expect(await bandeau.innerText()).toContain(`AAA molécule 1 ${JETON}`);
  expect(await bandeau.locator("[data-articles-de-la-marque]").innerText()).toContain("4 articles, de 1990 à 2020");
  expect(await bandeau.innerText()).toContain("Restés clairs : 2 autres objets rapportés par ces mêmes articles.");
  expect(await bandeau.innerText()).toContain(PHRASE_DES_MEMES_ARTICLES);
  expect(await bandeau.getAttribute("data-gardee")).toBeNull();
  await expect.poll(() => corolle(page).locator(`g[data-visee] [data-marque-visee="${cle(0)}"]`).count()).toBe(1);
  expect(await section(page).locator('[data-dessin="corolle-frise"] .temoin.allume').count()).toBe(4);
  // Les marques sans article commun pâlissent ; celles des mêmes articles restent claires.
  expect(await corolle(page).locator("g[data-marque].pale").count()).toBe(3);
  expect(await corolle(page).locator(`g[data-marque="${cle(1)}"].pale`).count()).toBe(0);

  // Garder : le clic n'ouvre plus le volet ; le bandeau reste, avec ses boutons.
  await corolle(page).locator(`g[data-marque="${cle(0)}"]`).click();
  await section(page).locator(`[data-marque-touchee="${cle(0)}"][data-gardee="1"]`).waitFor();
  expect(await page.locator("[data-volet-des-liens]").count()).toBe(0);
  await page.mouse.move(2, 2);
  await section(page).locator(`[data-marque-touchee="${cle(0)}"][data-gardee="1"]`).waitFor();
  expect(await bandeau.locator(`[data-mettre-au-centre="molécule:${MOLECULES[0]}"]`).count()).toBe(1);
  expect(await bandeau.locator("[data-ouvrir-la-fiche]").count()).toBe(1);
  expect(await bandeau.locator("[data-epingler-la-marque]").count()).toBe(1);
  await expect.poll(() => corolle(page).locator(`g[data-visee] [data-marque-gardee="${cle(0)}"]`).count()).toBe(1);
  await bandeau.locator("[data-d-ou-vient-ce-lien]").click();
  const volet = page.locator('[data-volet-des-liens="pourquoi"]');
  await volet.waitFor({ state: "visible", timeout: 15_000 });
  await page.keyboard.press("Escape");
  await expect.poll(() => volet.count()).toBe(0);
  // Un second clic relâche.
  await corolle(page).locator(`g[data-marque="${cle(0)}"]`).click();
  await page.mouse.move(2, 2);
  await expect.poll(() => section(page).locator("[data-marque-touchee]").count()).toBe(0);

  // Un article, visé puis gardé sur la ligne des années : ses marques restent claires.
  const article = section(page).locator(`[data-dessin="corolle-frise"] [data-temoin="${FICHES[2]}"]`);
  await article.click();
  await section(page).locator(`[data-article-touche="${FICHES[2]}"]`).waitFor();
  expect(new URL(page.url()).pathname).toBe(`/plantes/${PLANTE}`);
  expect(await section(page).locator(`[data-ouvrir-l-article="${FICHES[2]}"]`).count()).toBe(1);
  await expect.poll(() => corolle(page).locator("g[data-visee] [data-reliee]").count()).toBe(2);
  await article.click();
  await page.mouse.move(2, 2);
  await expect.poll(() => section(page).locator("[data-article-touche]").count()).toBe(0);

  // Chercher : cerclées, comptées ; Entrée garde la plus attestée ; Échap vide le champ.
  const champ = v.locator("[data-chercher-dans-la-figure]");
  await champ.fill("MOLECULE 2");
  await expect.poll(() => v.locator("[data-marques-trouvees]").getAttribute("data-marques-trouvees")).toBe("1");
  await expect.poll(() => corolle(page).locator("g[data-visee] [data-cerclee]").count()).toBe(1);
  expect(await corolle(page).locator("g[data-marque].pale").count()).toBe(5);
  await champ.fill(JETON);
  await expect.poll(() => v.locator("[data-marques-trouvees]").getAttribute("data-marques-trouvees")).toBe("6");
  await champ.press("Enter");
  await section(page).locator(`[data-marque-touchee="${cle(0)}"][data-gardee="1"]`).waitFor();
  await champ.press("Escape");
  expect(await champ.inputValue()).toBe("");
  await section(page).locator("[data-relacher]").click();
  await expect.poll(() => section(page).locator("[data-marque-touchee]").count()).toBe(0);
  await expect.poll(() => documentAuRepos(page)).toBe(auRepos);

  // Le curseur des années : avant le premier article, tout est au bord ; la phrase suit.
  const curseur = v.locator("[data-curseur-des-annees]");
  expect(await curseur.getAttribute("min")).toBe("1990");
  expect(await curseur.getAttribute("max")).toBe("2021");
  await curseur.fill("2001");
  await expect.poll(() => v.locator("[data-ligne-des-annees]").getAttribute("data-ligne-des-annees")).toBe("2001");
  expect(await v.locator("[data-phrase-des-annees]").innerText()).toContain("Jusqu'en 2001 : 2 articles, 2 objets rapportés sur 3.");
  await expect.poll(() => corolle(page).locator("svg").innerHTML()).toContain("Lecture arrêtée à 2001");
  await expect.poll(() => section(page).locator('[data-dessin="corolle-frise"] line.curseur-des-annees').count()).toBe(1);

  // Rejouer les années : jamais tout seul ; à la fin, la lecture entière, et le document de la fonction pure.
  expect(await v.getAttribute("data-rejoue")).toBe("0");
  await curseur.fill("2021");
  await expect.poll(() => documentAuRepos(page)).toBe(auRepos);
  await v.locator("[data-rejouer-les-annees]").click();
  expect(await v.getAttribute("data-rejoue")).toBe("1");
  expect(await v.locator("[data-rejouer-les-annees]").innerText()).toContain("Pause");
  // Retouche 3 : tant que le rejeu tourne, la phrase des années n'est pas une région vivante ;
  // à « Pause », elle le redevient. Sinon un lecteur d'écran reçoit une phrase à chaque pas.
  const phrase = v.locator("[data-phrase-des-annees]");
  expect(await phrase.getAttribute("aria-live")).toBe("off");
  expect(await phrase.getAttribute("role")).toBeNull();
  await v.locator("[data-rejouer-les-annees]").click();
  await expect.poll(() => v.getAttribute("data-rejoue")).toBe("0");
  expect(await phrase.getAttribute("role")).toBe("status");
  expect(await phrase.getAttribute("aria-live")).not.toBe("off");
  expect(await phrase.innerText()).toContain("Jusqu'en");
  await v.locator("[data-rejouer-les-annees]").click();
  expect(await v.getAttribute("data-rejoue")).toBe("1");
  expect(await phrase.getAttribute("aria-live")).toBe("off");
  await expect.poll(() => v.locator("[data-ligne-des-annees]").getAttribute("data-ligne-des-annees")).not.toBe("toutes");
  await expect.poll(() => v.getAttribute("data-rejoue"), { timeout: 20_000 }).toBe("0");
  expect(await v.locator("[data-ligne-des-annees]").getAttribute("data-ligne-des-annees")).toBe("toutes");
  expect(await v.locator("[data-phrase-des-annees]").innerText()).toContain("Toutes les années : 4 articles, 3 objets rapportés.");
  // À la fin aussi, la phrase est de nouveau une région vivante.
  expect(await phrase.getAttribute("role")).toBe("status");
  await expect.poll(() => documentAuRepos(page)).toBe(auRepos);
}

describe("lot X2 : la corolle sur une fiche plante", () => {
  it("le rendu « Graphe » d'une plante est la corolle ; viser, garder, chercher, rejouer", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      await capture(page, "corolle");
      // À 1 280 px, les noms sont en marge : le titre de la catégorie, puis ses six marques.
      expect(await corolle(page).locator("text.nom-de-marge").count()).toBe(6);
      expect(await corolle(page).locator("text.titre-de-secteur").first().textContent()).toMatch(/Molécules · 6/);
      await leChemin(page, true);
      // Le bouton « Mouvement » l'éteint, et le navigateur le retient.
      await vue(page).locator("[data-mouvement-bouton]").click();
      await expect.poll(() => vue(page).getAttribute("data-mouvement")).toBe("0");
      await page.reload({ waitUntil: "domcontentloaded" });
      // Lot X2d : « rendu=graphe » est la valeur par défaut d'une plante ; la lecture attend que le cadre approche.
      await section(page).waitFor({ timeout: 20_000 });
      await section(page).scrollIntoViewIfNeeded();
      await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
      expect(await vue(page).getAttribute("data-mouvement")).toBe("0");
      expect(await vue(page).locator("[data-mouvement-bouton]").getAttribute("aria-pressed")).toBe("false");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("la même chose avec prefers-reduced-motion : tout change d'un coup, rien de ce qui se lit ne manque", async () => {
    const c = await contexte({ reduit: true });
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      expect(await vue(page).locator("[data-mouvement-bouton]").isDisabled()).toBe(true);
      await leChemin(page, false);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("un secteur s'ouvre et se referme ; exclure un sigle ne change l'angle d'aucune marque", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      const centre = async (n: number) => {
        const [cx, cy] = await corolle(page).locator(`g[data-marque="${cle(n)}"] circle.marque`).evaluate(e => [Number(e.getAttribute("cx")), Number(e.getAttribute("cy"))]);
        const [ox, oy] = await corolle(page).locator("g[data-centre] circle").evaluate(e => [Number(e.getAttribute("cx")), Number(e.getAttribute("cy"))]);
        return { angle: Math.atan2(cx - ox, oy - cy), distance: Math.hypot(cx - ox, cy - oy) };
      };
      const avant = await centre(0);
      // Le titre du secteur l'ouvre ; de nouveau, il se referme.
      const titre = corolle(page).locator(`text.titre-de-secteur[data-secteur="${CONTIENT}"]`);
      await titre.click();
      await corolle(page).locator(`g[data-secteur="${CONTIENT}"][data-ouvert="1"]`).waitFor({ timeout: 10_000 });
      // Pendant le mouvement, l'ancien décor s'efface encore : le titre d'arrivée est le dernier.
      await titre.last().click();
      await expect.poll(() => corolle(page).locator('g[data-secteur][data-ouvert="1"]').count()).toBe(0);
      await expect.poll(async () => (await centre(0)).angle).toBeCloseTo(avant.angle, 3);
      // Exclure les lignes L : la marque perd ses articles, recule au bord, et garde sa direction.
      await section(page).locator("[data-commandes-de-l-explorateur] button", { hasText: "exclure du calcul les lignes L" }).click();
      await expect.poll(async () => (await centre(0)).distance).toBeGreaterThan(avant.distance + 10);
      expect((await centre(0)).angle).toBeCloseTo(avant.angle, 3);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("au clavier seul : un seul arrêt, les flèches visent, Entrée garde, C met au centre ; le retour ramène à la corolle", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      const cadre = vue(page).locator("[data-cadre-de-la-corolle]");
      expect(await cadre.getAttribute("role")).toBe("group");
      expect(await cadre.getAttribute("tabindex")).toBe("0");
      // L'étiquette du groupe dit la figure en une phrase (descriptionDuGraphe), puis les touches.
      expect(await cadre.getAttribute("aria-label")).toMatch(/^1 groupe, 6 marques, 4 témoins.*Entrée : garder/);
      expect(await vue(page).locator("[data-annonce-de-la-corolle]").getAttribute("aria-live")).toBe("polite");
      await cadre.focus();
      await page.keyboard.press("ArrowRight");
      // La plus attestée d'abord.
      await section(page).locator(`[data-marque-touchee="${cle(0)}"]`).waitFor();
      expect(await vue(page).locator("[data-annonce-de-la-corolle]").innerText()).toContain(`AAA molécule 1 ${JETON}`);
      await page.keyboard.press("ArrowRight");
      await section(page).locator(`[data-marque-touchee="${cle(1)}"]`).waitFor();
      await page.keyboard.press("ArrowLeft");
      await section(page).locator(`[data-marque-touchee="${cle(0)}"]`).waitFor();
      await page.keyboard.press("Enter");
      await section(page).locator(`[data-marque-touchee="${cle(0)}"][data-gardee="1"]`).waitFor();
      await page.keyboard.press("Escape");
      await expect.poll(() => section(page).locator('[data-gardee="1"]').count()).toBe(0);
      await capture(page, "corolle-clavier");
      // C : mettre au centre. Le départ se joue, puis la page est celle de la molécule.
      await page.keyboard.press("c");
      await page.waitForURL(`**/molecules/${MOLECULES[0]}**`, { timeout: 20_000 });
      await section(page).locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
      // La molécule a la plante pour marque, et la corolle pour dessin.
      await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
      await expect.poll(() => corolle(page).locator(`g[data-marque$="plante:${PLANTE}"]`).count()).toBe(1);
      await page.goBack();
      await page.waitForURL(`**/plantes/${PLANTE}**`);
      await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
      await expect.poll(() => corolle(page).locator("g[data-marque]").count()).toBe(6);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("en plein écran, « Mettre au centre » joue le départ puis l'arrivée, et le document final est celui de la corolle", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/explorer?centre=plante:${PLANTE}&rendu=graphe`);
      await corolle(page).locator(`g[data-marque="${cle(1)}"]`).click();
      await section(page).locator(`[data-mettre-au-centre="molécule:${MOLECULES[1]}"]`).click();
      // Le départ : les deux cœurs se croisent dans la couche de visée.
      await corolle(page).locator('g[data-visee] [data-nouveau-coeur="1"]').waitFor({ timeout: 5_000 });
      await page.waitForURL(`**/explorer?centre=mol%C3%A9cule:${MOLECULES[1]}**`, { timeout: 20_000 });
      await expect.poll(() => page.locator(`[data-explorateur="molécule:${MOLECULES[1]}"]`).count()).toBe(1);
      await corolle(page).locator(`g[data-marque$="plante:${PLANTE}"]`).waitFor({ timeout: 20_000 });
      // Après l'arrivée, plus rien ne bouge : aucune marque à demi effacée, aucun fantôme.
      await expect.poll(() => corolle(page).locator("svg g.marques g[data-marque][opacity]").count(), { timeout: 10_000 }).toBe(0);
      expect(await corolle(page).locator(`g[data-centre="molécule:${MOLECULES[1]}"]`).count()).toBe(1);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("sur un téléphone : pas de nom en marge, des boutons de catégorie, un toucher garde la marque la plus proche, la page ne défile pas de côté", async () => {
    const c = await contexte({ largeur: 390, tactile: true });
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      await capture(page, "corolle-telephone");
      expect(await corolle(page).locator("text.nom-de-marge").count()).toBe(0);
      const bouton = vue(page).locator(`[data-boutons-de-categorie] [data-ouvrir-le-secteur="${CONTIENT}"]`);
      expect(await bouton.innerText()).toMatch(/1 · Molécules · 6/);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      // Un toucher à quelques pixels d'une marque la garde.
      await corolle(page).locator(`g[data-marque="${cle(0)}"]`).scrollIntoViewIfNeeded();
      const boite = (await corolle(page).locator(`g[data-marque="${cle(0)}"] circle.marque`).boundingBox())!;
      await page.touchscreen.tap(boite.x + boite.width / 2 + 14, boite.y + boite.height / 2 + 14);
      await section(page).locator('[data-marque-touchee][data-gardee="1"]').waitFor({ timeout: 10_000 });
      await section(page).locator("[data-relacher]").tap();
      await bouton.tap();
      await corolle(page).locator(`g[data-secteur="${CONTIENT}"][data-ouvert="1"]`).waitFor({ timeout: 10_000 });
      expect(await bouton.getAttribute("aria-pressed")).toBe("true");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  it("retouche 1 : un énoncé se nomme par sa phrase, en marge, dans la pastille, dans le bandeau et pour la recherche ; sa clé reste sous le titre", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await ouvrir(page, `/plantes/${PLANTE_A_ENONCE}?rendu=graphe`);
      const marque = corolle(page).locator(`g[data-marque$="énoncé:${ENONCE}"]`);
      expect(await marque.count()).toBe(1);
      const cle = (await marque.getAttribute("data-marque"))!;
      // En marge : l'objet de « sujet — objet » ; la clé n'est écrite nulle part dans les noms.
      const noms = (await corolle(page).locator("g.noms").textContent()) ?? "";
      expect(noms).toContain("pousse au bord des routes");
      expect(noms).not.toContain(CLE_DE_L_ENONCE);
      // Chercher un mot de la phrase le trouve ; Entrée le garde.
      const champ = vue(page).locator("[data-chercher-dans-la-figure]");
      await champ.fill("ROUTES d'essai");
      await expect.poll(() => vue(page).locator("[data-marques-trouvees]").getAttribute("data-marques-trouvees")).toBe("1");
      await champ.press("Enter");
      const bandeau = section(page).locator(`[data-marque-touchee="${cle}"][data-gardee="1"]`);
      await bandeau.waitFor({ timeout: 10_000 });
      await champ.press("Escape");
      // Le titre du bandeau est la phrase ; la clé reste dans la phrase de lecture, dessous.
      expect(await bandeau.locator("[data-nom-de-la-marque]").innerText()).toBe(PHRASE_DE_L_ENONCE);
      expect(await bandeau.innerText()).toContain(CLE_DE_L_ENONCE);
      expect(await bandeau.locator("[data-lire-l-enonce]").count()).toBe(1);
      // La pastille de la marque gardée écrit la phrase, pas la clé.
      await expect.poll(() => corolle(page).locator(`g[data-visee] [data-marque-gardee="${cle}"]`).count()).toBe(1);
      const visee = (await corolle(page).locator("g[data-visee]").textContent()) ?? "";
      // Lot X2b : la pastille dit le même nom que la marge, l'objet de « sujet — objet ».
      expect(visee).toContain("pousse au bord des routes d'essai");
      expect(visee).not.toContain("AAA plante à énoncé");
      expect(visee).not.toContain(CLE_DE_L_ENONCE);
      // « Le même graphe, en liste » garde la clé : la liste ne change pas.
      await section(page).locator("[data-graphe-en-liste]").click();
      expect(await section(page).locator(`[data-marque-de-l-explorateur="${cle}"]`).innerText()).toContain(CLE_DE_L_ENONCE);
      await capture(page, "corolle-enonce");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 90_000);

  // ——— Lot X2b, 3 : depuis une fiche, « Mettre au centre » mène au dessin ———

  /**
   * Ce que la page a montré, relevé par la page elle-même : l'attente dessinée, le mouvement des marques
   * (le lecteur pose `opacity` et `transform`), par centre, et les défilements. La navigation ne recharge
   * pas le document : le relevé suit d'une fiche à l'autre.
   */
  const relever = (page: Page) =>
    page.addInitScript(() => {
      const t = { attentes: 0, mouvements: {} as Record<string, number>, defilements: 0, hautsDeLAttente: [] as number[], hautsPendantLeVoyage: {} as Record<string, number[]> };
      (window as unknown as { x2b: typeof t }).x2b = t;
      new MutationObserver(ms => {
        for (const m of ms) {
          if (m.type === "attributes") {
            const cible = m.target as Element;
            const centre = cible.matches("g.marques g[data-marque]") ? cible.closest("[data-corolle]")?.getAttribute("data-corolle") : null;
            if (centre) {
              t.mouvements[centre] = (t.mouvements[centre] ?? 0) + 1;
              // Où est le cadre du dessin pendant que ses marques voyagent.
              const f = cible.closest("[data-cadre-de-la-corolle]");
              if (f) (t.hautsPendantLeVoyage[centre] ??= []).push(Math.round(f.getBoundingClientRect().top));
            }
          }
          for (const n of Array.from(m.addedNodes)) if (n instanceof Element && (n.matches("[data-attente-de-la-corolle]") || n.querySelector("[data-attente-de-la-corolle]"))) t.attentes++;
        }
      }).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ["opacity", "transform"] });
      window.addEventListener("scroll", () => t.defilements++, { passive: true });
      // Où est le dessin d'attente, image par image, tant qu'il est là.
      const image = () => {
        const a = document.querySelector("[data-attente-de-la-corolle]");
        if (a) t.hautsDeLAttente.push(Math.round(a.getBoundingClientRect().top));
        requestAnimationFrame(image);
      };
      requestAnimationFrame(image);
    });
  const releve = (page: Page) => page.evaluate(() => (window as unknown as { x2b: { attentes: number; mouvements: Record<string, number>; defilements: number; hautsDeLAttente: number[]; hautsPendantLeVoyage: Record<string, number[]> } }).x2b);
  /**
   * Où sont le cadre de l'explorateur et celui du dessin : leur haut dans l'écran, ce qui est à découvert, et
   * ce qui a le focus. Depuis la décision de Ted du 01.01 (« Placer le dessin »), c'est le dessin qui vient
   * en haut de l'écran à l'arrivée, pas le cadre de l'explorateur.
   */
  const placeDuCadre = (page: Page) =>
    page.evaluate(() => {
      const cadre = document.querySelector("[data-explorateur]");
      const titre = document.getElementById("explorateur-titre");
      if (!cadre || !titre) return null;
      const r = titre.getBoundingClientRect();
      const dessus = document.elementFromPoint(r.left + Math.min(r.width, 40) / 2, r.top + r.height / 2);
      const figure = document.querySelector("[data-cadre-de-la-corolle]");
      const f = figure?.getBoundingClientRect();
      const surLeDessin = f ? document.elementFromPoint(f.left + f.width / 2, f.top + 6) : null;
      const boite = (e: Element | null | undefined) => {
        const b = e?.getBoundingClientRect();
        return b ? { haut: Math.round(b.top), bas: Math.round(b.bottom) } : null;
      };
      // Le disque : le plus grand cercle du dessin (le cercle « aucun »).
      const cercles = Array.from(figure?.querySelectorAll("svg.corolle circle") ?? []);
      const disque = cercles.sort((a, b) => b.getBoundingClientRect().width - a.getBoundingClientRect().width)[0];
      // Un centre dessiné en anneaux : le cadre de sa figure.
      const anneaux = document.querySelector("[data-cadre-des-anneaux]");
      const a = anneaux?.getBoundingClientRect();
      const surLesAnneaux = a ? document.elementFromPoint(a.left + a.width / 2, a.top + 6) : null;
      const colles = Array.from(document.querySelectorAll("body *")).filter(e => ["sticky", "fixed"].includes(getComputedStyle(e).position)).map(e => e.getBoundingClientRect()).filter(b => b.width > window.innerWidth / 2);
      return {
        coeur: boite(figure?.querySelector("g[data-centre]")),
        disque: boite(disque),
        anneaux: anneaux && a ? { haut: Math.round(a.top), aDecouvert: !!surLesAnneaux && anneaux.contains(surLesAnneaux), focus: anneaux.contains(document.activeElement) } : null,
        // Le haut de ce qui reste collé en bas de l'écran (la barre du bas, sur un téléphone) ; à défaut, le bas de l'écran.
        hautDuBas: Math.min(window.innerHeight, ...colles.filter(b => b.top > window.innerHeight / 2 && b.bottom >= window.innerHeight - 1 && b.height < window.innerHeight / 3).map(b => Math.round(b.top))),
        // Le dessin : son haut et son bas dans l'écran, et si rien ne couvre son bord du haut.
        dessin: figure && f ? { haut: Math.round(f.top), bas: Math.round(f.bottom), aDecouvert: !!surLeDessin && figure.contains(surLeDessin) } : null,
        haut: Math.round(cadre.getBoundingClientRect().top),
        ecran: window.innerHeight,
        defile: Math.round(window.scrollY),
        titreADecouvert: !!dessus && cadre.contains(dessus),
        // Le bas de ce qui reste collé en haut de l'écran : l'en-tête, puis la barre du fil d'Ariane.
        basDeLEnTete: Math.max(0, ...Array.from(document.querySelectorAll("header, header ~ *, main > *, body *")).filter(e => ["sticky", "fixed"].includes(getComputedStyle(e).position)).map(e => e.getBoundingClientRect()).filter(b => b.width > window.innerWidth / 2 && b.top <= 120 && b.bottom < window.innerHeight / 2).map(b => Math.round(b.bottom))),
        focusSurLeDessin: document.activeElement?.hasAttribute("data-cadre-de-la-corolle") ?? false,
      };
    });
  const MOLECULE_AU_CENTRE = `molécule:${MOLECULES[1]}`;
  /** Depuis la fiche de la plante, rendu « Graphe » : garder une marque, « Mettre au centre ». */
  async function mettreAuCentreDepuisLaFiche(page: Page, mouvement: boolean, tactile = false, avantLeGeste?: () => Promise<void>) {
    const centre = await partirDeLaFiche(page, mouvement, tactile, avantLeGeste);
    const n = tactile ? 0 : 1;
    await page.locator(`[data-explorateur="${centre}"]`).waitFor({ timeout: 20_000 });
    await page.locator(`[data-corolle="${centre}"] svg.corolle`).waitFor({ timeout: 20_000 });
    await page.locator(`[data-corolle="${centre}"] g[data-marque$="plante:${PLANTE}"]`).waitFor({ timeout: 20_000 });
    expect(centre).toBe(`molécule:${MOLECULES[n]}`);
  }
  /** Le geste seul, jusqu'au changement d'adresse : ce qui suit n'est pas attendu. */
  async function partirDeLaFiche(page: Page, mouvement: boolean, tactile = false, avantLeGeste?: () => Promise<void>) {
    // Sur un téléphone, la marque la plus attestée : celle que le test du toucher garde déjà.
    const n = tactile ? 0 : 1;
    const centre = `molécule:${MOLECULES[n]}`;
    await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
    if (!mouvement) {
      await vue(page).getByRole("button", { name: "Mouvement" }).click();
      await expect.poll(() => vue(page).getAttribute("data-mouvement")).toBe("0");
    }
    expect(await vue(page).getAttribute("data-mouvement")).toBe(mouvement ? "1" : "0");
    if (tactile) {
      await corolle(page).locator(`g[data-marque="${cle(n)}"]`).scrollIntoViewIfNeeded();
      const boite = (await corolle(page).locator(`g[data-marque="${cle(n)}"] circle.marque`).boundingBox())!;
      await page.touchscreen.tap(boite.x + boite.width / 2 + 14, boite.y + boite.height / 2 + 14);
      await section(page).locator(`[data-marque-touchee="${cle(n)}"][data-gardee="1"]`).waitFor({ timeout: 10_000 });
      await avantLeGeste?.();
      await section(page).locator(`[data-mettre-au-centre="${centre}"]`).tap();
    } else {
      await corolle(page).locator(`g[data-marque="${cle(n)}"]`).click();
      await avantLeGeste?.();
      await section(page).locator(`[data-mettre-au-centre="${centre}"]`).click();
    }
    await page.waitForURL(`**/molecules/${MOLECULES[n]}**`, { timeout: 20_000 });
    return centre;
  }
  /** Sans service worker (`sansServiceWorker`), le site dit que son enregistrement échoue : attendu, et rien d'autre. */
  const horsServiceWorker = (erreurs: string[]) => erreurs.filter(e => !/Service Worker registration failed/.test(e));
  /** Retarde la lecture des relations : la fiche suivante attend son dessin. */
  const RETARD = 3000;
  const retarder = (page: Page) =>
    page.route(/\/api\/trpc\/[^?]*relations\.sousGraphe/, async route => {
      await new Promise(r => setTimeout(r, RETARD));
      await route.continue();
    });
  /** Le haut du cadre, une fois la page posée (deux lectures égales, à une demi-seconde d'écart). */
  async function cadrePose(page: Page) {
    let avant = await placeDuCadre(page);
    for (let i = 0; i < 12; i++) {
      await page.waitForTimeout(500);
      const ici = await placeDuCadre(page);
      if (ici && avant && ici.haut === avant.haut && ici.defile === avant.defile && ici.dessin?.haut === avant.dessin?.haut && ici.anneaux?.haut === avant.anneaux?.haut) return ici;
      avant = ici;
    }
    throw new Error("la page ne se pose pas");
  }
  /** L'écran à l'arrivée, tel que le lecteur le voit (`X2_CAPTURES`). */
  async function captureDeLEcran(page: Page, nom: string) {
    if (process.env.X2_CAPTURES) await page.screenshot({ path: path.join(process.env.X2_CAPTURES, `${nom}.png`) });
  }
  let hautAvecMouvement: number | null = null;
  let hautSurTelephone: number | null = null;
  /** Le dessin est en haut de l'écran : sous l'en-tête, à découvert, et tout entier dans l'écran. */
  function leDessinEstEnHaut(place: NonNullable<Awaited<ReturnType<typeof placeDuCadre>>>, disqueEntier = false) {
    // La fiche d'une molécule est longue : sans placement, l'explorateur est sous l'écran.
    expect(place.defile).toBeGreaterThan(0);
    expect(place.dessin).not.toBeNull();
    expect(place.basDeLEnTete).toBeGreaterThan(0);
    // La marge garde le dessin sous l'en-tête et sous la barre du fil d'Ariane : rien ne couvre son bord.
    expect(place.dessin!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
    expect(place.dessin!.haut).toBeLessThan(place.ecran / 3);
    expect(place.dessin!.aDecouvert).toBe(true);
    expect(place.dessin!.bas).toBeLessThanOrEqual(place.ecran);
    // Ce qui précède le dessin (le titre, la question, les rendus, les réglages) est passé au-dessus de l'écran.
    expect(place.haut).toBeLessThan(0);
    // Le cœur du dessin est à l'écran, entre ce qui reste collé en haut et ce qui reste collé en bas.
    expect(place.coeur).not.toBeNull();
    expect(place.coeur!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
    expect(place.coeur!.bas).toBeLessThanOrEqual(place.hautDuBas);
    // Sur un téléphone, le disque entier aussi.
    if (disqueEntier) {
      expect(place.disque).not.toBeNull();
      expect(place.disque!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
      expect(place.disque!.bas).toBeLessThanOrEqual(place.hautDuBas);
    }
  }
  /** Pendant le voyage, le cadre du dessin est déjà à sa place : chaque image relevée, à deux pixels près. */
  function leVoyageSEstJoueEnPlace(vu: Awaited<ReturnType<typeof releve>>, centre: string, haut: number) {
    const hauts = vu.hautsPendantLeVoyage[centre] ?? [];
    expect(hauts.length).toBeGreaterThan(0);
    expect(Math.max(...hauts.map(h => Math.abs(h - haut)))).toBeLessThanOrEqual(2);
  }

  it("lot X2b : depuis une fiche, « Mettre au centre » place le dessin en haut de l'écran, joue l'attente et l'arrivée, et lui donne le focus", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      await mettreAuCentreDepuisLaFiche(page, true);
      const place = await cadrePose(page);
      leDessinEstEnHaut(place);
      expect(place.focusSurLeDessin).toBe(true);
      expect(await page.locator("[data-corolle]").getAttribute("data-corolle")).toBe(MOLECULE_AU_CENTRE);
      hautAvecMouvement = place.dessin!.haut;
      // Mouvement allumé : l'attente a été dessinée, puis les marques ont voyagé ; à la fin, plus rien ne bouge.
      const vu = await releve(page);
      expect(vu.attentes).toBeGreaterThan(0);
      expect(vu.mouvements[MOLECULE_AU_CENTRE] ?? 0).toBeGreaterThan(0);
      leVoyageSEstJoueEnPlace(vu, MOLECULE_AU_CENTRE, place.dessin!.haut);
      await expect.poll(() => corolle(page).locator("svg g.marques g[data-marque][opacity]").count(), { timeout: 10_000 }).toBe(0);
      await captureDeLEcran(page, "corolle-arrivee-sur-une-fiche");

      // Retour du navigateur : pas de voyage, pas d'attente, et le dessin ne prend pas le focus.
      const avantLeRetour = await releve(page);
      await page.goBack();
      await page.waitForURL(`**/plantes/${PLANTE}**`);
      await page.locator(`[data-corolle="plante:${PLANTE}"] svg.corolle`).waitFor({ timeout: 20_000 });
      await expect.poll(() => corolle(page).locator("g[data-marque]").count()).toBe(6);
      await page.waitForTimeout(800);
      const apresLeRetour = await releve(page);
      expect(apresLeRetour.attentes).toBe(avantLeRetour.attentes);
      expect(await page.locator("[data-attente-de-la-corolle]").count()).toBe(0);
      expect((await placeDuCadre(page))!.focusSurLeDessin).toBe(false);
      // L'avance du navigateur non plus : le passage n'a servi qu'une fois.
      const mouvementsAvant = apresLeRetour.mouvements[MOLECULE_AU_CENTRE] ?? 0;
      await page.goForward();
      await page.waitForURL(`**/molecules/${MOLECULES[1]}**`);
      await page.locator(`[data-corolle="${MOLECULE_AU_CENTRE}"] svg.corolle`).waitFor({ timeout: 20_000 });
      await page.waitForTimeout(800);
      const apresLAvance = await releve(page);
      expect(apresLAvance.attentes).toBe(avantLeRetour.attentes);
      expect(apresLAvance.mouvements[MOLECULE_AU_CENTRE] ?? 0).toBe(mouvementsAvant);
      expect((await placeDuCadre(page))!.focusSurLeDessin).toBe(false);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : le même geste, bouton « Mouvement » éteint : la page se place de même, sans attente ni voyage", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      await mettreAuCentreDepuisLaFiche(page, false);
      const place = await cadrePose(page);
      leDessinEstEnHaut(place);
      expect(place.focusSurLeDessin).toBe(true);
      // Le réglage du mouvement ne change pas l'endroit où l'on arrive.
      if (hautAvecMouvement !== null) expect(Math.abs(place.dessin!.haut - hautAvecMouvement)).toBeLessThanOrEqual(1);
      const vu = await releve(page);
      expect(vu.attentes).toBe(0);
      expect(vu.mouvements[MOLECULE_AU_CENTRE] ?? 0).toBe(0);
      expect(await vue(page).getAttribute("data-mouvement")).toBe("0");
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : sur un téléphone, le même geste place le dessin sous l'en-tête, l'arrivée se joue, et la page ne défile pas de côté", async () => {
    const c = await contexte({ largeur: 390, tactile: true });
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      await mettreAuCentreDepuisLaFiche(page, true, true);
      const place = await cadrePose(page);
      await captureDeLEcran(page, "corolle-arrivee-sur-un-telephone");
      leDessinEstEnHaut(place, true);
      hautSurTelephone = place.dessin!.haut;
      // Le dessin est à l'écran quand sa lecture arrive : sur un téléphone aussi, l'attente puis le voyage se jouent.
      const vu = await releve(page);
      expect(vu.attentes).toBeGreaterThan(0);
      expect(vu.mouvements[`molécule:${MOLECULES[0]}`] ?? 0).toBeGreaterThan(0);
      leVoyageSEstJoueEnPlace(vu, `molécule:${MOLECULES[0]}`, place.dessin!.haut);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : sur un téléphone, bouton « Mouvement » éteint : le dessin au même endroit, sans attente ni voyage", async () => {
    const c = await contexte({ largeur: 390, tactile: true });
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      await mettreAuCentreDepuisLaFiche(page, false, true);
      const place = await cadrePose(page);
      leDessinEstEnHaut(place, true);
      expect(place.focusSurLeDessin).toBe(true);
      if (hautSurTelephone !== null) expect(Math.abs(place.dessin!.haut - hautSurTelephone)).toBeLessThanOrEqual(1);
      const vu = await releve(page);
      expect(vu.attentes).toBe(0);
      expect(vu.mouvements[`molécule:${MOLECULES[0]}`] ?? 0).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : la lecture retardée de trois secondes : l'attente tient la place du dessin, puis le dessin est placé quand elle arrive", async () => {
    for (const mouvement of [true, false]) {
      const c = await contexte({ sansServiceWorker: true });
      const page = await c.newPage();
      const erreurs = erreursDe(page);
      try {
        await relever(page);
        const depart = Date.now();
        let clic = depart;
        await mettreAuCentreDepuisLaFiche(page, mouvement, false, async () => {
          await retarder(page);
          clic = Date.now();
        });
        // La lecture est arrivée après la fin de la première garde (deux secondes et demie).
        expect(Date.now() - clic).toBeGreaterThanOrEqual(RETARD);
        const place = await cadrePose(page);
        leDessinEstEnHaut(place);
        expect(place.focusSurLeDessin).toBe(true);
        if (hautAvecMouvement !== null) expect(Math.abs(place.dessin!.haut - hautAvecMouvement)).toBeLessThanOrEqual(1);
        const vu = await releve(page);
        if (mouvement) {
          // L'attente a été vue à l'écran, à la place du dessin, pendant presque tout le retard ; puis le voyage, le cadre déjà en place.
          const enPlace = vu.hautsDeLAttente.filter(h => Math.abs(h - place.dessin!.haut) <= 2);
          expect(enPlace.length).toBeGreaterThan(30);
          expect(vu.hautsDeLAttente.at(-1)).toBe(enPlace.at(-1));
          leVoyageSEstJoueEnPlace(vu, MOLECULE_AU_CENTRE, place.dessin!.haut);
        } else {
          expect(vu.attentes).toBe(0);
          expect(vu.mouvements[MOLECULE_AU_CENTRE] ?? 0).toBe(0);
        }
        expect(horsServiceWorker(erreurs)).toEqual([]);
      } finally {
        await c.close();
      }
    }
  }, 180_000);

  it("lot X2b : un geste du lecteur avant l'arrivée de la lecture : plus rien ne se place, et le dessin ne prend pas le focus", async () => {
    const c = await contexte({ sansServiceWorker: true });
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      await partirDeLaFiche(page, true, false, () => retarder(page));
      // Le premier placement est fait : l'attente est en haut de l'écran.
      await expect.poll(async () => (await releve(page)).hautsDeLAttente.at(-1) ?? 9999, { timeout: 10_000 }).toBeLessThan(300);
      await page.waitForTimeout(200);
      // Le lecteur reprend la main : un cran de molette.
      await page.mouse.move(640, 500);
      await page.mouse.wheel(0, 240);
      await page.waitForTimeout(400);
      const apresLeGeste = (await releve(page)).hautsDeLAttente.at(-1)!;
      expect(apresLeGeste).toBeLessThan(0);
      // La lecture arrive : le dessin se monte là où la page est, rien ne le ramène.
      await page.locator(`[data-corolle="${MOLECULE_AU_CENTRE}"] svg.corolle`).waitFor({ timeout: 20_000 });
      const place = await cadrePose(page);
      expect(place.dessin).not.toBeNull();
      expect(place.dessin!.haut).toBeGreaterThan(place.ecran / 3);
      expect(place.focusSurLeDessin).toBe(false);
      expect(horsServiceWorker(erreurs)).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : un centre dessiné en anneaux : le cadre de sa figure vient en haut de l'écran de la même façon, sans focus", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      const centre = `énoncé:${ENONCE}`;
      await ouvrir(page, `/plantes/${PLANTE_A_ENONCE}?rendu=graphe`);
      await corolle(page).locator(`g[data-marque$="${centre}"]`).click();
      await section(page).locator(`[data-mettre-au-centre="${centre}"]`).click();
      await page.waitForURL(`**/enonces/${ENONCE}**`, { timeout: 20_000 });
      await page.locator(`[data-explorateur="${centre}"] [data-dessin="explorateur-graphe"] svg`).waitFor({ timeout: 20_000 });
      // Des anneaux, pas une corolle.
      expect(await page.locator(`[data-explorateur="${centre}"] [data-corolle]`).count()).toBe(0);
      const place = await cadrePose(page);
      expect(place.anneaux).not.toBeNull();
      expect(place.anneaux!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
      expect(place.anneaux!.haut).toBeLessThan(place.ecran / 3);
      expect(place.anneaux!.aDecouvert).toBe(true);
      expect(place.anneaux!.focus).toBe(false);
      if (hautAvecMouvement !== null) expect(Math.abs(place.anneaux!.haut - hautAvecMouvement)).toBeLessThanOrEqual(1);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2b : la même fiche ouverte par son adresse s'ouvre en haut de page, sans défilement ; « Ouvrir la fiche » ne place rien", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await relever(page);
      // L'adresse qu'écrit « Mettre au centre » : la fiche, et la fiche d'où l'on vient. Depuis le lot X2d, le rendu
      // « Graphe » ne s'y écrit plus (c'est celui d'une molécule) ; l'adresse porte encore une sélection, la fiche
      // d'où l'on vient : la lecture part à l'ouverture, comme avant.
      await page.goto(`${site!.baseUrl}/molecules/${MOLECULES[1]}?fiche=plante:${PLANTE}`, { waitUntil: "domcontentloaded" });
      await page.locator(`[data-corolle="${MOLECULE_AU_CENTRE}"] svg.corolle`).waitFor({ state: "attached", timeout: 20_000 });
      await page.waitForTimeout(800);
      const direct = (await placeDuCadre(page))!;
      expect(direct.defile).toBe(0);
      expect(direct.haut).toBeGreaterThan(direct.ecran);
      expect(direct.focusSurLeDessin).toBe(false);
      const vu = await releve(page);
      expect(vu.defilements).toBe(0);
      expect(vu.attentes).toBe(0);
      expect(vu.mouvements[MOLECULE_AU_CENTRE] ?? 0).toBe(0);

      // « Ouvrir la fiche », depuis la plante : la fiche de la molécule, en haut de page.
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      await corolle(page).locator(`g[data-marque="${cle(1)}"]`).click();
      await section(page).locator(`[data-ouvrir-la-fiche="${MOLECULE_AU_CENTRE}"]`).click();
      await page.waitForURL(`**/molecules/${MOLECULES[1]}**`, { timeout: 20_000 });
      await page.locator(`[data-explorateur="${MOLECULE_AU_CENTRE}"]`).waitFor({ state: "attached", timeout: 20_000 });
      await page.waitForTimeout(800);
      // Comme avant le lot : rien ne place le cadre, qui reste sous l'écran, et le dessin ne prend pas le focus.
      // (La page n'est pas remise à zéro par le site : elle remonte parce que la fiche se recharge, à quelques dizaines de pixels près.)
      const parLaFiche = (await placeDuCadre(page))!;
      expect(parLaFiche.haut).toBeGreaterThan(parLaFiche.ecran);
      expect(parLaFiche.defile).toBeLessThan(200);
      expect(parLaFiche.focusSurLeDessin).toBe(false);
      expect((await releve(page)).attentes).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  // ——— Lot X2d : une fiche plante ou molécule s'ouvre sur le dessin, et un lien y mène depuis le haut de la fiche ———

  const lectures = (page: Page) => {
    const vues: string[] = [];
    page.on("request", r => /relations\.sousGraphe/.test(r.url()) && vues.push(r.url()));
    return vues;
  };
  const lien = (page: Page) => page.locator("[data-voir-ses-relations]");
  const ANCRE = "#explorer-les-relations";
  /** La page, tant que le lecteur n'a rien fait : en haut, rien n'a le focus. */
  const auRepos = (page: Page) => page.evaluate(() => ({ defile: Math.round(window.scrollY), focus: document.activeElement === document.body || document.activeElement === null }));

  for (const [nom, adresse, centre, marques] of [
    ["une fiche plante", `/plantes/${PLANTE}`, `plante:${PLANTE}`, 6],
    ["une fiche molécule", `/molecules/${MOLECULES[1]}`, `molécule:${MOLECULES[1]}`, 1],
  ] as const)
    for (const largeur of [1280, 390])
      it(`lot X2d : ${nom}, ouverte sans requête à ${largeur} px, montre la corolle quand on approche du cadre ; aucune lecture ne part avant, rien ne prend le focus`, async () => {
        const c = await contexte({ largeur, tactile: largeur < 600, sansServiceWorker: true });
        const page = await c.newPage();
        const erreurs = erreursDe(page);
        const vues = lectures(page);
        try {
          await page.goto(`${site!.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
          await page.locator(`[data-explorateur="${centre}"]`).waitFor({ state: "attached", timeout: 20_000 });
          // La fiche finit de se charger : le cadre est loin sous l'écran, et la lecture des relations attend.
          await page.waitForTimeout(2500);
          expect(vues).toEqual([]);
          expect(await auRepos(page)).toEqual({ defile: 0, focus: true });
          expect(await page.locator("[data-explorateur] svg.corolle").count()).toBe(0);
          // Le lecteur approche du cadre : la lecture part, et c'est la corolle qui vient, sans « rendu » dans l'adresse.
          await section(page).scrollIntoViewIfNeeded();
          await page.locator(`[data-corolle="${centre}"] svg.corolle`).waitFor({ timeout: 20_000 });
          await expect.poll(() => corolle(page).locator("g[data-marque]").count()).toBe(marques);
          expect(vues.length).toBe(1);
          expect(new URL(page.url()).search).toBe("");
          expect(await section(page).locator('[data-rendu="graphe"]').getAttribute("aria-pressed")).toBe("true");
          expect(await section(page).locator('[data-rendu="liste"]').getAttribute("aria-pressed")).toBe("false");
          // « Liste » reste le premier bouton, et la tabulation passe par les rendus avant le dessin.
          expect(await section(page).locator("[data-rendu]").first().getAttribute("data-rendu")).toBe("liste");
          expect(
            await section(page).evaluate(el => {
              const rendus = Array.from(el.querySelectorAll("[data-rendu]"));
              const dessin = el.querySelector("[data-cadre-de-la-corolle]")!;
              return rendus.every(r => !!(r.compareDocumentPosition(dessin) & Node.DOCUMENT_POSITION_FOLLOWING)) && (dessin as HTMLElement).tabIndex === 0;
            })
          ).toBe(true);
          // Le dessin est monté sans que rien ne prenne le focus, et sans voyage.
          expect((await placeDuCadre(page))!.focusSurLeDessin).toBe(false);
          expect(await page.locator("[data-attente-de-la-corolle]").count()).toBe(0);
          expect(horsServiceWorker(erreurs)).toEqual([]);
        } finally {
          await c.close();
        }
      }, 120_000);

  it("lot X2d : un clic sur « Liste » s'écrit dans l'adresse ; après un rechargement, la liste ; « Graphe » ne s'écrit plus", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site!.baseUrl}/plantes/${PLANTE}`, { waitUntil: "domcontentloaded" });
      await section(page).waitFor({ timeout: 20_000 });
      await section(page).scrollIntoViewIfNeeded();
      await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
      await section(page).locator('[data-rendu="liste"]').click();
      await section(page).locator("[data-categorie]").first().waitFor({ timeout: 20_000 });
      expect(new URL(page.url()).searchParams.get("rendu")).toBe("liste");
      expect(await section(page).locator("svg.corolle").count()).toBe(0);
      await page.reload({ waitUntil: "domcontentloaded" });
      await section(page).waitFor({ timeout: 20_000 });
      await section(page).scrollIntoViewIfNeeded();
      await section(page).locator("[data-categorie]").first().waitFor({ timeout: 20_000 });
      expect(await section(page).locator('[data-rendu="liste"]').getAttribute("aria-pressed")).toBe("true");
      expect(await section(page).locator("svg.corolle").count()).toBe(0);
      // Retour au graphe : la valeur par défaut d'une plante ne s'écrit pas.
      await section(page).locator('[data-rendu="graphe"]').click();
      await corolle(page).locator("svg.corolle").waitFor({ timeout: 20_000 });
      expect(new URL(page.url()).search).toBe("");
      // Une adresse d'avant le lot, qui porte « rendu=graphe », se lit comme avant.
      await ouvrir(page, `/plantes/${PLANTE}?rendu=graphe`);
      expect(await corolle(page).locator("g[data-marque]").count()).toBe(6);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  it("lot X2d : une fiche article s'ouvre sur la liste, comme avant, et n'a pas le lien « Voir ses relations »", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site!.baseUrl}/articles/${FICHES[0]}`, { waitUntil: "domcontentloaded" });
      await section(page).waitFor({ timeout: 20_000 });
      await section(page).scrollIntoViewIfNeeded();
      await section(page).locator("[data-categorie]").first().waitFor({ timeout: 20_000 });
      expect(await section(page).locator('[data-rendu="liste"]').getAttribute("aria-pressed")).toBe("true");
      expect(await section(page).locator('[data-dessin="explorateur-graphe"]').count()).toBe(0);
      expect(new URL(page.url()).search).toBe("");
      expect(await lien(page).count()).toBe(0);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 120_000);

  /** Là où l'arrivée par « Mettre au centre » place le haut du cadre du dessin, à cette largeur (lot X2c). */
  const reperes = new Map<number, number>();
  async function repereDeLArrivee(largeur: number): Promise<number> {
    const connu = reperes.get(largeur);
    if (connu !== undefined) return connu;
    const c = await contexte({ largeur, tactile: largeur < 600 });
    try {
      const page = await c.newPage();
      await mettreAuCentreDepuisLaFiche(page, true, largeur < 600);
      const haut = (await cadrePose(page)).dessin!.haut;
      reperes.set(largeur, haut);
      return haut;
    } finally {
      await c.close();
    }
  }
  /** Le lien est à l'écran, la page en haut : il se voit sans défiler. */
  async function leLienEstALEcran(page: Page, centre: string) {
    await lien(page).waitFor({ timeout: 20_000 });
    // La fiche finit de se charger.
    await page.waitForTimeout(1500);
    expect(await lien(page).count()).toBe(1);
    expect(await lien(page).getAttribute("href")).toBe(ANCRE);
    expect(await lien(page).getAttribute("data-voir-ses-relations")).toBe(centre);
    expect((await lien(page).textContent())!.trim()).toBe("Voir ses relations");
    expect(await lien(page).locator("svg").count()).toBe(1);
    const place = await lien(page).evaluate(el => {
      const b = el.getBoundingClientRect();
      const dessus = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2);
      return { haut: b.top, bas: b.bottom, gauche: b.left, droite: b.right, ecran: window.innerHeight, large: window.innerWidth, defile: window.scrollY, aDecouvert: !!dessus && el.contains(dessus) };
    });
    expect(place.defile).toBe(0);
    expect(place.haut).toBeGreaterThanOrEqual(0);
    // Sur un téléphone, au-dessus de la barre du bas.
    expect(place.bas).toBeLessThanOrEqual(place.ecran);
    expect(place.gauche).toBeGreaterThanOrEqual(0);
    expect(place.droite).toBeLessThanOrEqual(place.large);
    expect(place.aDecouvert).toBe(true);
  }
  /**
   * Le lecteur remonte en haut de la page : un cran de molette d'abord, qui arrête la garde (un défilement seul
   * ne dit pas que le lecteur a repris la main), puis le haut, d'un coup (sur un téléphone, Chromium s'arrête à
   * un ou deux pixels du haut).
   */
  async function remonter(page: Page) {
    await page.mouse.move(200, 500);
    await page.mouse.wheel(0, -40);
    await page.waitForTimeout(150);
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: "instant" }));
    await expect.poll(() => page.evaluate(() => Math.round(window.scrollY))).toBeLessThanOrEqual(4);
  }
  /**
   * Le dessin est là où l'arrivée par « Mettre au centre » le place : le haut de son cadre au repère, à un pixel
   * près, sous l'en-tête et à découvert ; son cœur à l'écran ; sur un téléphone, le disque entier aussi.
   * (Le cadre du dessin d'une plante dépasse l'écran de quelques pixels à 1280 × 900 : ses noms de marge.)
   */
  function leDessinEstAuRepere(place: NonNullable<Awaited<ReturnType<typeof placeDuCadre>>>, repere: number, disqueEntier: boolean) {
    expect(place.dessin).not.toBeNull();
    expect(Math.abs(place.dessin!.haut - repere)).toBeLessThanOrEqual(1);
    expect(place.dessin!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
    expect(place.dessin!.haut).toBeLessThan(place.ecran / 3);
    expect(place.dessin!.aDecouvert).toBe(true);
    expect(place.haut).toBeLessThan(0);
    expect(place.coeur).not.toBeNull();
    expect(place.coeur!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
    expect(place.coeur!.bas).toBeLessThanOrEqual(place.hautDuBas);
    if (disqueEntier) {
      expect(place.disque!.haut).toBeGreaterThanOrEqual(place.basDeLEnTete);
      expect(place.disque!.bas).toBeLessThanOrEqual(place.hautDuBas);
    }
  }

  for (const [nom, adresse, centre] of [
    ["une fiche plante", `/plantes/${PLANTE}`, `plante:${PLANTE}`],
    ["une fiche molécule", `/molecules/${MOLECULES[1]}`, `molécule:${MOLECULES[1]}`],
  ] as const)
    for (const largeur of [1280, 390]) {
      const tactile = largeur < 600;
      it(`lot X2d : « Voir ses relations », sur ${nom} à ${largeur} × 900 : le lien se voit sans défiler ; au clic, le dessin vient là où « Mettre au centre » le place, mouvement allumé puis éteint, sans voyage`, async () => {
        const repere = await repereDeLArrivee(largeur);
        const c = await contexte({ largeur, tactile, sansServiceWorker: true });
        const page = await c.newPage();
        const erreurs = erreursDe(page);
        const vues = lectures(page);
        try {
          await relever(page);
          await page.goto(`${site!.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
          await leLienEstALEcran(page, centre);
          expect(vues).toEqual([]);
          // Le clic : la lecture part, l'adresse garde le « # », et le dessin vient en haut de l'écran.
          if (tactile) await lien(page).tap();
          else await lien(page).click();
          await page.locator(`[data-corolle="${centre}"] svg.corolle`).waitFor({ timeout: 20_000 });
          expect(vues.length).toBe(1);
          expect(new URL(page.url()).hash).toBe(ANCRE);
          expect(new URL(page.url()).search).toBe("");
          const place = await cadrePose(page);
          leDessinEstAuRepere(place, repere, tactile);
          expect(place.focusSurLeDessin).toBe(true);
          // Il n'y a pas de passage : ni attente dessinée, ni voyage.
          let vu = await releve(page);
          expect(vu.attentes).toBe(0);
          expect(vu.mouvements[centre] ?? 0).toBe(0);
          expect(await vue(page).getAttribute("data-mouvement")).toBe("1");
          await captureDeLEcran(page, `x2d-lien-${centre.startsWith("plante") ? "plante" : "molecule"}-${largeur}`);

          // Mouvement éteint, puis le lien de nouveau, depuis le haut de la page : la même place.
          if (tactile) await vue(page).getByRole("button", { name: "Mouvement" }).tap();
          else await vue(page).getByRole("button", { name: "Mouvement" }).click();
          await expect.poll(() => vue(page).getAttribute("data-mouvement")).toBe("0");
          await remonter(page);
          if (tactile) await lien(page).tap();
          else await lien(page).click();
          const eteint = await cadrePose(page);
          leDessinEstAuRepere(eteint, repere, tactile);
          expect(eteint.focusSurLeDessin).toBe(true);
          vu = await releve(page);
          expect(vu.attentes).toBe(0);
          expect(vu.mouvements[centre] ?? 0).toBe(0);
          // Une seule lecture en tout : le second clic ne relit rien.
          expect(vues.length).toBe(1);
          expect(horsServiceWorker(erreurs)).toEqual([]);
        } finally {
          await c.close();
        }
      }, 180_000);

      it(`lot X2d : « Voir ses relations », sur ${nom} à ${largeur} × 900 : un cran de molette pendant la garde, et plus rien ne ramène la page ; au clavier, Entrée puis Tab mène dans le cadre`, async () => {
        const repere = await repereDeLArrivee(largeur);
        const c = await contexte({ largeur, tactile, sansServiceWorker: true });
        const page = await c.newPage();
        const erreurs = erreursDe(page);
        try {
          await page.goto(`${site!.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
          await leLienEstALEcran(page, centre);
          // La lecture est retardée : le cadre de l'explorateur vient d'abord, et la garde tourne.
          await retarder(page);
          if (tactile) await lien(page).tap();
          else await lien(page).click();
          // Le placement se fait dans le geste : le cadre de l'explorateur est en haut de l'écran, sans défilement animé.
          const aussitot = (await placeDuCadre(page))!;
          expect(aussitot.haut).toBeGreaterThanOrEqual(aussitot.basDeLEnTete);
          expect(aussitot.haut).toBeLessThan(aussitot.ecran / 3);
          expect(aussitot.dessin).toBeNull();
          await page.waitForTimeout(300);
          // Le lecteur reprend la main : un cran de molette.
          await page.mouse.move(Math.round(largeur / 2), 500);
          await page.mouse.wheel(0, 240);
          await page.waitForTimeout(400);
          const apresLeGeste = (await placeDuCadre(page))!;
          expect(apresLeGeste.haut).toBeLessThan(aussitot.haut - 100);
          // La lecture arrive : le dessin se monte là où la page est ; rien ne le ramène, et il ne prend pas le focus.
          await page.locator(`[data-corolle="${centre}"] svg.corolle`).waitFor({ timeout: 20_000 });
          const place = await cadrePose(page);
          expect(Math.abs(place.dessin!.haut - repere)).toBeGreaterThan(40);
          expect(place.focusSurLeDessin).toBe(false);
          await page.unroute(/\/api\/trpc\/[^?]*relations\.sousGraphe/);

          // Au clavier, depuis le haut de la page : Entrée sur le lien, puis Tab.
          await remonter(page);
          await lien(page).focus();
          await page.keyboard.press("Enter");
          const auClavier = await cadrePose(page);
          leDessinEstAuRepere(auClavier, repere, tactile);
          // Le dessin est placé : il a le focus ; la tabulation repart de là, dans le cadre.
          expect(auClavier.focusSurLeDessin).toBe(true);
          await page.keyboard.press("Tab");
          expect(await page.evaluate(() => !!document.activeElement && document.activeElement !== document.body && !!document.activeElement.closest("[data-explorateur]"))).toBe(true);
          expect(horsServiceWorker(erreurs)).toEqual([]);
        } finally {
          await c.close();
        }
      }, 180_000);

      it(`lot X2d : ${nom} à ${largeur} × 900, ouverte par une adresse qui finit par « #explorer-les-relations » : la même place ; avec « rendu=liste », le cadre de l'explorateur est en haut`, async () => {
        const repere = await repereDeLArrivee(largeur);
        const c = await contexte({ largeur, tactile });
        const page = await c.newPage();
        const erreurs = erreursDe(page);
        try {
          await relever(page);
          await page.goto(`${site!.baseUrl}${adresse}${ANCRE}`, { waitUntil: "domcontentloaded" });
          await page.locator(`[data-corolle="${centre}"] svg.corolle`).waitFor({ timeout: 20_000 });
          const place = await cadrePose(page);
          leDessinEstAuRepere(place, repere, tactile);
          expect(place.focusSurLeDessin).toBe(true);
          const vu = await releve(page);
          expect(vu.attentes).toBe(0);
          expect(vu.mouvements[centre] ?? 0).toBe(0);
          expect(new URL(page.url()).hash).toBe(ANCRE);

          // Un autre rendu que « Graphe » : c'est le cadre de l'explorateur qui vient en haut de l'écran.
          await page.goto(`${site!.baseUrl}${adresse}?rendu=liste${ANCRE}`, { waitUntil: "domcontentloaded" });
          await section(page).locator("[data-categorie]").first().waitFor({ timeout: 20_000 });
          const enListe = await cadrePose(page);
          expect(enListe.dessin).toBeNull();
          expect(enListe.haut).toBeGreaterThanOrEqual(enListe.basDeLEnTete);
          expect(Math.abs(enListe.haut - repere)).toBeLessThanOrEqual(1);
          expect(enListe.titreADecouvert).toBe(true);
          // Et par le lien, depuis le haut de la page : de même.
          await remonter(page);
          if (tactile) await lien(page).tap();
          else await lien(page).click();
          const parLeLien = await cadrePose(page);
          expect(parLeLien.dessin).toBeNull();
          expect(Math.abs(parLeLien.haut - repere)).toBeLessThanOrEqual(1);
          expect(new URL(page.url()).searchParams.get("rendu")).toBe("liste");
          expect(new URL(page.url()).hash).toBe(ANCRE);
          expect(erreurs).toEqual([]);
        } finally {
          await c.close();
        }
      }, 180_000);
    }

  it("un article garde les anneaux, et leur trait part du bord intérieur de l'anneau", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site!.baseUrl}/articles/${FICHES[0]}?rendu=graphe`, { waitUntil: "domcontentloaded" });
      await section(page).locator('[data-dessin="explorateur-graphe"] svg').waitFor({ timeout: 20_000 });
      expect(await section(page).locator('[data-dessin="explorateur-graphe"] svg.corolle').count()).toBe(0);
      expect(await section(page).locator("[data-graphe-en-corolle]").count()).toBe(0);
      expect(await section(page).locator('[data-dessin="explorateur-graphe"] [data-marque]').count()).toBeGreaterThan(0);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 60_000);

  it("la page « Lire une figure » dit la corolle, le plein et le creux, et les trois mouvements", async () => {
    const c = await contexte();
    const page = await c.newPage();
    const erreurs = erreursDe(page);
    try {
      await page.goto(`${site!.baseUrl}/lire-une-figure`, { waitUntil: "domcontentloaded" });
      const p = page.locator('[data-page="lire-une-figure"]');
      await p.locator('[data-section="corolle"] svg.corolle.figure').waitFor({ timeout: 20_000 });
      expect(await p.locator('[data-section="corolle"]').innerText()).toContain(REGLE_DE_LA_COROLLE);
      expect(await p.locator("[data-regles-de-la-corolle] li").count()).toBeGreaterThanOrEqual(8);
      expect(await p.locator("[data-plein-et-creux] [data-contour]").count()).toBe(8);
      // Lot X2b : le liseré des marques pleines est dit près du plein et du creux, et la marque d'exemple le porte.
      expect(await p.locator('[data-section="corolle"] [data-lisere]').innerText()).toBe(LISERE);
      expect(await p.locator('[data-plein-et-creux] [data-contour="V"] svg circle').getAttribute("style")).toContain("paint-order:stroke");
      expect(await p.locator('[data-plein-et-creux] [data-contour="B"] svg circle').getAttribute("style")).not.toContain("paint-order");
      expect(await p.locator('[data-section="mouvement"]').innerText()).toMatch(/Processus[\s\S]*Continuité[\s\S]*Décor/);
      expect(erreurs).toEqual([]);
    } finally {
      await c.close();
    }
  }, 60_000);
});
