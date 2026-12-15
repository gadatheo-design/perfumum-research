/**
 * Pages de liste dans le navigateur (lot P, étape 3), base à l'échelle.
 *
 * Chaque page de liste affiche d'abord 48 cartes et le total donné par le
 * serveur ; « Afficher les suivantes » en ajoute 48 ; une recherche réduit le
 * total sans recharger la page. Aucune requête n'est refusée par le serveur,
 * aucune erreur ne s'écrit dans la console.
 *
 * Préalables : TEST_DB_ECHELLE=reelle pnpm test:db:load, pnpm build:standalone,
 * Chromium. Sur la base ordinaire, le test est passé, sauf si
 * POIDS_EXIGER_ECHELLE=1 (intégration continue).
 *
 * Lancement : pnpm test:poids
 */
import { chromium, type Browser, type Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { closeAllPools, withMysqlConnection } from "./db/mysqlPool";
import { moleculeCount, SCALE_MIN_MOLECULES } from "./test-support/poids-des-reponses";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const PAGES: {
  route: string;
  /** Adresse de la fiche vers laquelle mène une carte. */
  card: RegExp;
  /** Texte qui porte le total : « 7 473 molécules trouvées ». */
  total: RegExp;
  /** Champ de recherche de la liste. */
  search: RegExp;
}[] = [
  { route: "/molecules", card: /^\/molecules?\/\d+$/, total: /(\d+) molécules? trouvées?/, search: /Rechercher une molécule|Rechercher/i },
  { route: "/plantes", card: /^\/plante?s\/\d+$/, total: /(\d+) résultats?/, search: /Rechercher par nom/i },
  { route: "/recettes", card: /^\/recette\/\d+$/, total: /(\d+) recettes? trouvées?/, search: /Rechercher/i },
  { route: "/conservation", card: /^\/matieres-premieres\/\d+$/, total: /(\d+) espèces? affichées?/, search: /Rechercher/i },
];

let molecules = 0;
let site: StandaloneSite | undefined;
let browser: Browser | undefined;

beforeAll(async () => {
  molecules = await moleculeCount();
  if (molecules < SCALE_MIN_MOLECULES) return;
  site = await startStandaloneSite();
  // Aucune requête du navigateur ne sort de la machine.
  browser = await chromium.launch({ args: ["--no-proxy-server", "--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1"] });
}, 120_000);

afterAll(async () => {
  await browser?.close().catch(() => undefined);
  await site?.stop().catch(() => undefined);
  await closeAllPools().catch(() => undefined);
});

async function totalOf(page: Page, pattern: RegExp): Promise<number> {
  const text = await page.locator("body").innerText();
  const match = text.match(pattern);
  return match ? Number(match[1]) : NaN;
}

describe("pages de liste dans le navigateur, base à l'échelle", () => {
  it("la base de test est à l'échelle", ctx => {
    if (molecules < SCALE_MIN_MOLECULES && process.env.POIDS_EXIGER_ECHELLE !== "1") {
      console.warn(`[poids] ${molecules} molécules : base pas à l'échelle, test passé (TEST_DB_ECHELLE=reelle pnpm test:db:load).`);
      ctx.skip();
    }
    expect(molecules, "TEST_DB_ECHELLE=reelle pnpm test:db:load").toBeGreaterThanOrEqual(SCALE_MIN_MOLECULES);
  });

  // Décision de Ted (13.12) : au premier affichage, aucun curseur n'écarte de
  // molécule. Avant, la plage de concentration par défaut (0,0001 à 0,1 %)
  // cachait les molécules dont la valeur est hors de cette plage (17 sur la
  // copie du 14.11) ; le point d'ébullition et la masse molaire (0 à 500)
  // faisaient de même. Trois molécules reçoivent le temps du test une valeur
  // hors de chaque plage.
  it("/molecules : au premier affichage, le total égale le nombre de molécules de la base", { timeout: 120_000 }, async ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const horsPlage = [
      { colonne: "concentration", valeur: "5%" },
      { colonne: "boilingPoint", valeur: 640 },
      { colonne: "molecularWeight", valeur: 812 },
    ];
    const ids = await withMysqlConnection(async connection => {
      const [rows] = (await connection.query("SELECT id, concentration, boilingPoint, molecularWeight FROM molecules ORDER BY id LIMIT 3")) as unknown as [
        { id: number; concentration: string | null; boilingPoint: number | null; molecularWeight: number | null }[],
      ];
      return rows;
    });
    const context = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    try {
      await withMysqlConnection(async connection => {
        for (const [i, { colonne, valeur }] of horsPlage.entries()) {
          await connection.query(`UPDATE molecules SET \`${colonne}\` = ? WHERE id = ?`, [valeur, ids[i].id]);
        }
      });
      const page = await context.newPage();
      await page.goto(`${site!.baseUrl}/molecules`, { waitUntil: "domcontentloaded" });
      const pattern = PAGES[0].total;
      await expect.poll(() => totalOf(page, pattern), { timeout: 30_000, message: "/molecules : total au premier affichage" }).toBe(molecules);
    } finally {
      await context.close();
      await withMysqlConnection(async connection => {
        for (const row of ids) {
          await connection.query("UPDATE molecules SET concentration = ?, boilingPoint = ?, molecularWeight = ? WHERE id = ?", [
            row.concentration,
            row.boilingPoint,
            row.molecularWeight,
            row.id,
          ]);
        }
      });
    }
  });

  // Lot P, suite 2 (décision de Ted, 13.12) : la bibliographie se feuillette.
  it("/bibliographie : 48 références, puis la suite, puis une recherche", { timeout: 120_000 }, async ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const [cherchee] = await withMysqlConnection(async conn => {
      // La dernière fiche : à 7 000 fiches synthétiques (finitions L3), « title-37 » se retrouvait
      // dans 111 titres (title-370, title-3700…) et sortait des 48 premières réponses.
      const [rows] = await conn.query("SELECT title FROM bibliography_entries ORDER BY id DESC LIMIT 1");
      return rows as Array<{ title: string }>;
    });
    const context = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    const page = await context.newPage();
    const problems: string[] = [];
    page.on("pageerror", error => problems.push(`erreur de page : ${String(error).slice(0, 300)}`));
    page.on("response", response => {
      if (response.url().includes("/api/trpc/") && response.status() >= 400) {
        problems.push(`requête refusée (${response.status()}) : ${decodeURIComponent(new URL(response.url()).pathname)}`);
      }
    });
    const affichees = async () => {
      const match = (await page.locator("body").innerText()).match(/(\d+) références? affichées? sur (\d+)/);
      return match ? { vues: Number(match[1]), total: Number(match[2]) } : { vues: NaN, total: NaN };
    };
    try {
      await page.goto(`${site!.baseUrl}/bibliographie`, { waitUntil: "domcontentloaded" });
      await page.getByRole("tab", { name: /Parcourir/ }).click();
      await expect.poll(async () => (await affichees()).vues, { timeout: 30_000 }).toBe(48);
      const { total } = await affichees();
      expect(total).toBeGreaterThan(96);
      await page.getByRole("button", { name: "Afficher les suivantes" }).click();
      await expect.poll(async () => (await affichees()).vues, { timeout: 30_000 }).toBe(96);
      expect((await affichees()).total).toBe(total);
      await page.getByPlaceholder(/Rechercher par titre/).fill(cherchee.title);
      await expect.poll(async () => (await affichees()).total, { timeout: 30_000 }).toBeLessThan(total);
      await expect.poll(() => page.getByText(cherchee.title, { exact: true }).count(), { timeout: 30_000 }).toBeGreaterThan(0);
      expect(problems, problems.join("\n")).toEqual([]);
    } finally {
      await context.close();
    }
  });

  for (const { route, card, total, search } of PAGES) {
    it(`${route} : 48 cartes, puis la suite, puis une recherche`, { timeout: 120_000 }, async ctx => {
      if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
      const context = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
      const page = await context.newPage();
      const problems: string[] = [];
      page.on("pageerror", error => problems.push(`erreur de page : ${String(error).slice(0, 300)}`));
      page.on("response", response => {
        if (response.url().includes("/api/trpc/") && response.status() === 400) {
          problems.push(`requête refusée (400) : ${decodeURIComponent(new URL(response.url()).pathname)}`);
        }
      });
      try {
        await page.goto(`${site!.baseUrl}${route}`, { waitUntil: "domcontentloaded" });
        // Cartes affichées : les fiches distinctes vers lesquelles mène un lien de la page.
        const cards = {
          count: () =>
            page
              .locator("a[href]")
              .evaluateAll(links => links.map(link => link.getAttribute("href") ?? ""))
              .then(hrefs => new Set(hrefs.filter(href => card.test(href))).size),
        };
        const next = page.getByRole("button", { name: "Afficher les suivantes" });

        // Premier affichage : 48 cartes, et un total plus grand.
        await expect.poll(() => cards.count(), { timeout: 30_000, message: `${route} : cartes au premier affichage` }).toBe(48);
        const all = await totalOf(page, total);
        expect(all, `${route} : total affiché`).toBeGreaterThan(48);

        // La suite : 48 de plus, sans que le total change.
        await next.click();
        await expect.poll(() => cards.count(), { timeout: 30_000, message: `${route} : cartes après « Afficher les suivantes »` }).toBe(96);
        expect(await totalOf(page, total)).toBe(all);

        // Une recherche : le serveur filtre, le total baisse, la liste repart du début.
        await page.getByPlaceholder(search).first().fill("name-37");
        await expect.poll(() => totalOf(page, total), { timeout: 30_000, message: `${route} : total après recherche` }).toBeLessThan(all);
        const found = await totalOf(page, total);
        expect(found).toBeGreaterThan(0);
        await expect.poll(() => cards.count(), { timeout: 30_000 }).toBe(Math.min(found, 48));
        expect(problems, problems.join("\n")).toEqual([]);
      } finally {
        await context.close();
      }
    });
  }

  // Parcours olfactif : trois niveaux, chacun demandé au serveur quand on y entre.
  it("/parcours-olfactif : 48 terroirs, la suite, puis les plantes d'un terroir et les molécules d'une plante", { timeout: 120_000 }, async ctx => {
    if (molecules < SCALE_MIN_MOLECULES) ctx.skip();
    const context = await browser!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR" });
    const page = await context.newPage();
    const problems: string[] = [];
    const called = new Set<string>();
    page.on("pageerror", error => problems.push(`erreur de page : ${String(error).slice(0, 300)}`));
    page.on("response", response => {
      if (!response.url().includes("/api/trpc/")) return;
      const names = decodeURIComponent(new URL(response.url()).pathname).replace(/^.*\/api\/trpc\//, "").split(",");
      for (const name of names) called.add(name);
      if (response.status() === 400) problems.push(`requête refusée (400) : ${names.join(",")}`);
    });
    try {
      await page.goto(`${site!.baseUrl}/parcours-olfactif`, { waitUntil: "domcontentloaded" });
      const cards = page.locator('[data-parcours="carte"]');
      const next = page.getByRole("button", { name: "Afficher les suivantes" });

      await expect.poll(() => cards.count(), { timeout: 30_000, message: "terroirs au premier affichage" }).toBe(48);
      await next.click();
      // La vraie base a 93 terroirs (relevé du 12.12) : la seconde page n'est pas pleine.
      const terroirs = await withMysqlConnection(async connection => {
        const [rows] = (await connection.query("SELECT COUNT(*) AS n FROM terroirs")) as unknown as [{ n: number }[]];
        return Number(rows[0]?.n ?? 0);
      });
      await expect.poll(() => cards.count(), { timeout: 30_000, message: "terroirs après « Afficher les suivantes »" }).toBe(Math.min(96, terroirs));

      // Une recherche : le serveur filtre les terroirs.
      await page.getByPlaceholder(/Rechercher/i).first().fill("name-37");
      await expect.poll(() => cards.count(), { timeout: 30_000, message: "terroirs après recherche" }).toBe(1);
      // Recherche effacée : la liste déjà reçue revient (les deux pages chargées plus haut).
      await page.getByPlaceholder(/Rechercher/i).first().fill("");
      await expect.poll(() => cards.count(), { timeout: 30_000 }).toBeGreaterThanOrEqual(48);

      // Un terroir : ses plantes.
      await cards.first().click();
      await page.getByText(/^Plantes de /).first().waitFor({ state: "visible", timeout: 30_000 });
      await expect.poll(() => cards.count(), { timeout: 30_000, message: "plantes du terroir" }).toBeGreaterThan(0);

      // Une plante : ses molécules.
      await cards.first().click();
      await page.getByText(/^Molécules de /).first().waitFor({ state: "visible", timeout: 30_000 });
      await expect.poll(() => cards.count(), { timeout: 30_000, message: "molécules de la plante" }).toBeGreaterThan(0);

      expect(problems, problems.join("\n")).toEqual([]);
      // Aucune table entière n'a été demandée en chemin.
      const whole = [...called].filter(name =>
        /^(plants\.list|molecules\.(list|listPage|getAll)|plantMoleculeLinks\.(getAll|listPage)|plantTerroirs\.getAll|terroirs\.getAll)$/.test(name)
      );
      expect(whole, `tables entières demandées : ${whole.join(", ")}`).toEqual([]);
    } finally {
      await context.close();
    }
  });
});
