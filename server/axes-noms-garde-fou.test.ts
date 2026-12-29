/**
 * Le nom des axes vient de research_axes : le réseau, l'infobulle, la matrice (/reseau-axes) et le sélecteur
 * (/bibliographie) disent ce que la base dit, pour AX4 (que les deux pages nommaient autrement) comme pour AX11
 * (qu'elles ne nommaient pas). Deux axes inventés le temps du test ; une ligne existante n'est jamais touchée.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 */
import fs from "node:fs";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { couleurAxe } from "../shared/couleursAxes";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const AXES = [
  { code: "AX4", nom: "Axe quatre, d'après la base", description: "Description inventée du quatrième axe." },
  { code: "AX11", nom: "Axe onze, d'après la base", description: "Description inventée du onzième axe." },
];
const CODES = AXES.map(a => a.code);
let site: StandaloneSite;
let navigateur: Browser | undefined;
let nombre = 0;
let inseres = false;

async function ouvrir(chemin: string): Promise<Page> {
  const page = await navigateur!.newPage({ viewport: { width: 1280, height: 1000 }, locale: "fr-FR" });
  await page.route("**/*", r => (new URL(r.request().url()).origin === site.baseUrl || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort("blockedbyclient")));
  await page.goto(`${site.baseUrl}${chemin}`, { waitUntil: "networkidle" });
  return page;
}

beforeAll(async () => {
  await withMysqlConnection(async c => {
    const [deja] = await c.query("SELECT axis_code FROM research_axes WHERE axis_code IN (?)", [CODES]);
    if ((deja as unknown[]).length) throw new Error("Base de test : AX4 ou AX11 déjà présents. La recharger : pnpm test:db:load.");
    await c.query("INSERT INTO research_axes (code, axis_code, short_name, emoji, color, name, description) VALUES ?", [AXES.map(a => [a.code, a.code, "essai", "•", "#000", a.nom, a.description])]);
    inseres = true;
    const [[n]] = (await c.query("SELECT COUNT(*) n FROM research_axes")) as any;
    nombre = Number(n.n);
  });
  [site, navigateur] = await Promise.all([startStandaloneSite(), chromium.launch()]);
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  if (inseres) await withMysqlConnection(c => c.query("DELETE FROM research_axes WHERE axis_code IN (?)", [CODES]));
  await site?.stop();
}, 60_000);

describe("le nom des axes", () => {
  it("réseau : le nombre réel, l'infobulle, l'axe choisi, la matrice", async () => {
    const page = await ouvrir("/reseau-axes");
    try {
      await page.getByText(`les ${nombre} axes de recherche`).waitFor({ timeout: 20_000 });
      for (const a of AXES) {
        const noeud = page.locator(`g[data-axe="${a.code}"]`);
        expect(await noeud.getAttribute("aria-label")).toBe(`${a.code} : ${a.nom}`);
        expect(await noeud.locator("circle").nth(1).getAttribute("fill")).toBe(couleurAxe(a.code));
        await noeud.hover();
        const bulle = page.locator(`[data-infobulle-de-l-axe="${a.code}"]`);
        await bulle.waitFor();
        expect(await bulle.innerText()).toContain(a.nom);
        expect(await bulle.innerText()).toContain(a.description);
        await noeud.click();
        await page.getByText(`— ${a.nom}`).waitFor();
      }
      await page.getByRole("tab", { name: "Matrice" }).click();
      for (const a of AXES) expect(await page.locator(`[data-ligne-de-l-axe="${a.code}"]`).innerText()).toContain(a.nom);
      expect(await page.locator("[data-ligne-de-l-axe]").count()).toBe(nombre);
    } finally {
      await page.close();
    }
  }, 60_000);

  it("bibliographie : le sélecteur, puis l'axe choisi", async () => {
    const page = await ouvrir("/bibliographie");
    try {
      for (const a of AXES) {
        // « Parcourir » porte le sélecteur.
        if (!(await page.getByRole("combobox").filter({ hasText: /axe|AX\d/i }).count())) await page.getByRole("tab", { name: /Parcourir/ }).click();
        await page.getByRole("combobox").filter({ hasText: /axe|AX\d/i }).first().click();
        await page.getByRole("option", { name: `${a.code} - ${a.nom}` }).click();
        expect(await page.locator(`[data-axe-choisi="${a.code}"]`).innerText()).toContain(`${a.code}: ${a.nom}`);
      }
    } finally {
      await page.close();
    }
  }, 60_000);

  it("aucune des deux pages n'écrit un nom d'axe", () => {
    for (const f of ["ReseauAxes", "BibliographiePage"]) {
      const source = fs.readFileSync(`client/src/pages/${f}.tsx`, "utf8");
      expect(source).not.toMatch(/axisConfig|'AX\d|"AX\d|Biotechnologies de conservation|6 axes/);
    }
  });
});
