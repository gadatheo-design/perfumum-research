/**
 * Lot I1, dans Chromium, sur le site construit : en administrateur, choisir un import, lire sa liste,
 * publier, vérifier le compte ; en visiteur, lire les trois champs sur la page d'un énoncé public et
 * ne rien lire d'un énoncé masqué. Énoncés inventés.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { appliquerImport } from "./sources/import";
import { empreinteDuTexte } from "./sources/paquet";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";

const J = "loti1chromium";
const ORIGINE = `paquet inventé ${J}`;
const cle = (n: string) => `corpus-${J}#${n}`;
const LIEN_NOTES = "https://www.notion.so/invente-0123456789";
const sql = async (requete: string, params: unknown[] = []): Promise<any[]> => withMysqlConnection(async conn => (await conn.query(requete, params))[0] as any[]);
const idDe = async (n: string) => Number((await sql("SELECT id FROM enonces WHERE cle = ?", [cle(n)]))[0].id);

async function nettoyer() {
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'enonces' AND ligne_id IN (SELECT id FROM enonces WHERE cle LIKE ?)", [cle("%")]);
  await sql("DELETE FROM enonces WHERE cle LIKE ?", [cle("%")]);
  await sql("DELETE FROM sources_import_journal WHERE import_id IN (SELECT id FROM sources_imports WHERE paquet_origine LIKE ?)", [`${ORIGINE}%`]);
  await sql("DELETE FROM sources_imports WHERE paquet_origine LIKE ?", [`${ORIGINE}%`]);
}
async function importer(nom: string, enonces: object[]) {
  const texte = JSON.stringify({ format: "perfumum-lot-notion/1", origine: `${ORIGINE} ${nom}`, enonces });
  return (await withMysqlConnection(conn => appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: 1 }))).importId;
}
const enonce = (n: string, reste: object = {}) => ({ cle: cle(n), assertion: `Affirmation ${n} ${J}`, statut: "Canonique", ...reste });

let site: StandaloneSite;
let navigateur: Browser | undefined;
let importA = 0;
let importB = 0;
let adresses = 0;

async function ouvrir(adresse: string, cookie: string | null): Promise<{ page: Page; erreurs: string[]; fermer: () => Promise<void> }> {
  const c = await navigateur!.newContext({ viewport: { width: 1280, height: 900 }, locale: "fr-FR", extraHTTPHeaders: { "x-forwarded-for": `198.51.100.${200 + ++adresses}` } });
  if (cookie) {
    const [name, ...value] = cookie.split("=");
    await c.addCookies([{ name, value: value.join("="), url: site.baseUrl }]);
  }
  await c.route("**/*", route => (new URL(route.request().url()).origin === site.baseUrl || /^(data|blob):/.test(route.request().url()) ? route.continue() : route.abort("blockedbyclient")));
  const page = await c.newPage();
  const erreurs: string[] = [];
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT/.test(m.text()) && erreurs.push(m.text()));
  await page.goto(`${site.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
  return { page, erreurs, fermer: () => c.close() };
}

beforeAll(async () => {
  await nettoyer();
  importA = await importer("A", [
    enonce("A1", { nature_du_lien: "co-mention", portee: `Une cuisson lente, voir ${LIEN_NOTES}`, reference_verifiee: "Durand 2020, tableau 3" }),
    enonce("A2"),
    enonce("A3", { statut: "À vérifier" }),
    enonce("A4", { publication: "masqué", portee: "Portée jamais montrée" }),
  ]);
  importB = await importer("B", [enonce("B1"), enonce("B2")]);
  site = await startStandaloneSite();
  navigateur = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  // Avant stop(), qui ferme aussi les connexions de ce processus.
  await nettoyer();
  await site?.stop();
}, 60_000);

describe("lot I1 : la publication par import, puis les trois champs", () => {
  it("administrateur : la table, la liste de l'import, la confirmation, le compte", async () => {
    const { page, erreurs, fermer } = await ouvrir("/admin/sources/enonces", site.adminCookie);
    try {
      const regle = page.locator("[data-regle-de-publication]");
      const ligne = (id: number) => regle.locator(`[data-import="${id}"]`);
      await ligne(importA).waitFor({ timeout: 20_000 });
      expect(await ligne(importA).getAttribute("data-en-attente")).toBe("3");
      expect(await ligne(importB).getAttribute("data-en-attente")).toBe("2");
      expect(await ligne(importA).innerText()).toContain(`${ORIGINE} A`);
      // Aucun bouton ne publie tant qu'un import n'est pas choisi.
      expect(await regle.getByRole("button", { name: /Publier/ }).count()).toBe(0);

      await ligne(importA).getByRole("button", { name: "Voir la liste" }).click();
      const liste = regle.locator(`[data-liste-de-l-import="${importA}"]`);
      await liste.waitFor();
      expect(await liste.locator("[data-cle-en-attente]").evaluateAll(x => x.map(e => e.getAttribute("data-cle-en-attente")))).toEqual(["A1", "A2", "A3"].map(cle));
      expect(await liste.innerText()).toContain(`Affirmation A2 ${J}`);

      await liste.getByRole("button", { name: "Publier ces 3 énoncés" }).click();
      expect((await sql("SELECT COUNT(*) AS n FROM enonces WHERE publique = 1 AND cle LIKE ?", [cle("%")]))[0].n).toBe(0);
      await liste.getByRole("button", { name: `Oui, publier les 3 énoncés de l'import n° ${importA}` }).click();
      await regle.getByText(`3 énoncés publiés (import n° ${importA}).`).waitFor({ timeout: 15_000 });
      await expect.poll(() => ligne(importA).getAttribute("data-en-attente")).toBe("0");
      expect(await ligne(importB).getAttribute("data-en-attente")).toBe("2");
      expect((await sql("SELECT cle FROM enonces WHERE publique = 1 AND cle LIKE ? ORDER BY cle", [cle("%")])).map(r => r.cle)).toEqual(["A1", "A2", "A3"].map(cle));

      // Les filtres de la liste, puis le détail.
      await page.locator("#f-q").fill(J);
      await page.locator("#f-publication").click();
      await page.getByRole("option", { name: "en attente" }).click();
      await expect.poll(() => page.locator("li[data-cle]").evaluateAll(x => x.map(e => e.getAttribute("data-cle")))).toEqual(["B1", "B2"].map(cle));
      expect(await page.locator('li[data-cle] [data-publication="en_attente"]').count()).toBe(2);
      await page.locator("#f-publication").click();
      await page.getByRole("option", { name: "Tous" }).click();
      await page.locator("#f-nature").click();
      await page.getByRole("option", { name: /^co-mention/ }).click();
      await expect.poll(() => page.locator("li[data-cle]").evaluateAll(x => x.map(e => e.getAttribute("data-cle")))).toEqual([cle("A1")]);
      await page.locator("li[data-cle] button").click();
      const detail = page.locator(`[data-enonce="${cle("A1")}"]`);
      await detail.waitFor();
      for (const t of ["Nature du lien", "co-mention", "Portée", "Une cuisson lente", "Référence vérifiée", "Durand 2020, tableau 3"]) expect(await detail.innerText()).toContain(t);
      expect(erreurs).toEqual([]);
    } finally {
      await fermer();
    }
  }, 90_000);

  it("visiteur : les trois champs d'un énoncé public, sans lien des notes ; rien d'un énoncé masqué", async () => {
    const lu = await ouvrir(`/enonces/${await idDe("A1")}`, null);
    try {
      await lu.page.getByText("Durand 2020, tableau 3").first().waitFor({ timeout: 20_000 });
      const texte = await lu.page.locator("main, body").first().innerText();
      for (const t of ["co-mention", "Une cuisson lente, voir [lien retiré]"]) expect(texte).toContain(t);
      expect(texte).not.toContain("notion.so");
      expect(lu.erreurs).toEqual([]);
    } finally {
      await lu.fermer();
    }
    const liste = await ouvrir("/enonces", null);
    try {
      const ligne = liste.page.locator(`[data-enonce-public="${await idDe("A1")}"]`);
      await liste.page.locator("#enonces-q").fill(J);
      await ligne.waitFor({ timeout: 20_000 });
      for (const t of ["co-mention", "Une cuisson lente", "Durand 2020"]) expect(await ligne.innerText()).toContain(t);
      await expect.poll(() => liste.page.locator("[data-enonce-public]").count()).toBe(3);
    } finally {
      await liste.fermer();
    }
    const masque = await ouvrir(`/enonces/${await idDe("A4")}`, null);
    try {
      await masque.page.waitForLoadState("networkidle");
      const texte = await masque.page.locator("body").innerText();
      expect(texte).not.toContain(`Affirmation A4 ${J}`);
      expect(texte).not.toContain("Portée jamais montrée");
    } finally {
      await masque.fermer();
    }
  }, 90_000);
});
