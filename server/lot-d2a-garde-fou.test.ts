/**
 * Lot D2a, dans Chromium, sur le site construit, à 380 et 1440 px : le chemin d'essai du brief. Les
 * fiches sont inventées ; le script des valeurs calculées ne vise qu'elles (`--entre`).
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 * `D2A_CAPTURES=<dossier>` garde une image de chaque étape.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import path from "node:path";
import type { PoolConnection } from "mysql2/promise";
import { chromium, type Browser, type Page } from "playwright-core";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner } from "./test-support/nettoyageLignes";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
// @ts-expect-error — script .mjs sans déclarations de types
import { executer, volatiliteCalculee, intensiteCalculee } from "../deploy/nettoyage/d2-valeurs-calculees.mjs";

const ID = 9_761_000;
const ENTRE: [number, number] = [ID, ID + 99];
const [ETHANOL, SUCROSE, HEPTANONE, CITEE, EN_FILE] = [ID + 1, ID + 2, ID + 3, ID + 4, ID + 5];
const PLANTE = ID + 11;
const PROTOTYPE = ID + 21;
const NOMS = { [ETHANOL]: "D2A ethanol", [SUCROSE]: "D2A sucrose", [HEPTANONE]: "D2A 2-heptanone", [CITEE]: "D2A linalol", [EN_FILE]: "D2A géraniol" } as Record<number, string>;
const LARGEURS = [380, 1440];
const captures = process.env.D2A_CAPTURES;

let site: StandaloneSite;
let navigateur: Browser | undefined;
let visites = 0;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  await conn.query("DELETE FROM plant_molecules WHERE molecule_id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM absorbe_profiles WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM litterature_file WHERE entite_id BETWEEN ? AND ?", ENTRE);
  for (const t of ["prototypes", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
  await conn.query("DELETE FROM archive_valeurs WHERE origine = 'administration-D2a' AND ligne_id BETWEEN ? AND ?", ENTRE);
  await conn.query("SET FOREIGN_KEY_CHECKS = 1");
}

async function visiter(adresse: string, largeur: number, cookie: string | null, etape: string, faire: (page: Page) => Promise<void>) {
  const c = await navigateur!.newContext({ viewport: { width: largeur, height: 900 }, deviceScaleFactor: captures ? 2 : 1, locale: "fr-FR", extraHTTPHeaders: { "x-forwarded-for": `198.51.101.${++visites}` } });
  try {
    if (cookie) {
      const [name, ...value] = cookie.split("=");
      await c.addCookies([{ name, value: value.join("="), url: site.baseUrl }]);
    }
    await c.route("**/*", r => (new URL(r.request().url()).origin === site.baseUrl || /^(data|blob):/.test(r.request().url()) ? r.continue() : r.abort("blockedbyclient")));
    const page = await c.newPage();
    const erreurs: string[] = [];
    page.on("pageerror", e => erreurs.push(e.message));
    await page.goto(`${site.baseUrl}${adresse}`, { waitUntil: "domcontentloaded" });
    await faire(page);
    if (captures) await page.waitForTimeout(800);
    if (captures) await page.screenshot({ path: path.join(captures, `${etape}-${largeur}.png`) });
    expect(erreurs, adresse).toEqual([]);
  } finally {
    await c.close();
  }
}
const texte = (page: Page) => page.locator("body").innerText();
/** La masse, dans l'onglet « Données scientifiques » d'une fiche. */
async function lireLaMasse(page: Page) {
  const onglet = page.getByRole("tab", { name: "Données scientifiques" });
  await onglet.click({ timeout: 20_000 });
  const panneau = page.getByRole("tabpanel");
  await panneau.getByText(/g\/mol/).first().scrollIntoViewIfNeeded({ timeout: 20_000 });
  return panneau.innerText();
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const vide = { chemicalFormula: null, formula: null, exact_mass: null, molecularWeight: null, boilingPoint: null, complexity: null, olfactiveProfile: null, chemicalFamily: null, chemical_class: null };
    for (const [id, nom] of Object.entries(NOMS)) {
      await cloner(conn, "molecules", { ...vide, id: Number(id), name: nom, family: "essai", volatility: volatiliteCalculee({ nom, profil: null, pe: null }), intensity: intensiteCalculee({ nom, profil: null, famille: "essai" }) });
    }
    await cloner(conn, "plants", { id: PLANTE, name: "D2A lavande" });
    await cloner(conn, "plant_molecules", { plant_id: PLANTE, molecule_id: CITEE });
    // Lot N5a : une molécule que seule la file de lecture désigne.
    await conn.query("INSERT INTO litterature_file (id, entite_type, entite_id, rang, origine, etat) VALUES (?, 'molecule', ?, 1, 'essai', 'en attente')", [ID, EN_FILE]);
    await cloner(conn, "prototypes", { id: PROTOTYPE, code: "D2A-C4", name: "Prototype d'essai" });
    await cloner(conn, "absorbe_profiles", { id: ID, prototype_id: PROTOTYPE, terreux: 9 });
  });
  site = await startStandaloneSite();
  navigateur = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await withMysqlConnection(nettoyer);
  await site?.stop();
}, 60_000);

/** /comparaison-molecules : les deux fiches choisies dans la liste déroulante. */
async function comparer(page: Page) {
  for (const id of [ETHANOL, SUCROSE]) {
    await page.locator("[role=combobox]").first().click();
    await page.getByRole("option", { name: NOMS[id] }).click();
  }
  await page.locator("table").first().waitFor();
}

describe.each(LARGEURS)("lot D2a, chemin d'essai à %i px", largeur => {
  it("1. /admin : neuf entrées, ni « Enrichir », ni gamme", { timeout: 60_000 }, async () => {
    await visiter("/admin", largeur, site.adminCookie, "1-admin", async page => {
      await page.locator("[data-testid=menu-administration]").first().waitFor({ timeout: 20_000 });
      const t = await texte(page);
      expect(t).toContain("Suggestions de synergies");
      // « Enrichir les données taxonomiques » (Tropicos) et « phylogénétiques » restent : elles viennent d'une source.
      expect(t).not.toMatch(/Enrichir les données(?! (taxonomiques|phylogénétiques))|Volcanique|Glaciaire|Biolab|Outils Intelligence Artificielle|File de révision|Classification IA/i);
      expect(await page.locator("[data-testid=menu-administration] a").count()).toBe(9);
    });
  });

  it("2. /admin/molecules : une fiche citée ne se supprime pas, la liste dit pourquoi", { timeout: 60_000 }, async () => {
    await visiter("/admin/molecules", largeur, site.adminCookie, "2-suppression", async page => {
      await page.getByPlaceholder("Rechercher par nom, famille ou formule...").fill(NOMS[CITEE]);
      await page.locator("tr", { hasText: NOMS[CITEE] }).getByTitle("Supprimer cette molécule").click();
      const fenetre = page.getByRole("alertdialog");
      await fenetre.locator("[data-citations='1']").waitFor({ timeout: 20_000 });
      expect(await fenetre.innerText()).toContain("Composition des plantes : 1");
      expect(await fenetre.getByRole("button", { name: /Supprimer définitivement/ }).isDisabled()).toBe(true);
    });
  });

  it("2 bis. /admin/molecules : la file de lecture, dite à part, n'empêche pas la suppression (lot N5a)", { timeout: 60_000 }, async () => {
    await visiter("/admin/molecules", largeur, site.adminCookie, "2bis-file", async page => {
      await page.getByPlaceholder("Rechercher par nom, famille ou formule...").fill(NOMS[EN_FILE]);
      await page.locator("tr", { hasText: NOMS[EN_FILE] }).getByTitle("Supprimer cette molécule").click();
      const fenetre = page.getByRole("alertdialog");
      await fenetre.locator("[data-citations='0']").waitFor({ timeout: 20_000 });
      expect(await fenetre.innerText()).toContain("File de lecture : 1 ligne, retirée avec la fiche.");
      expect(await fenetre.getByRole("button", { name: /Supprimer définitivement/ }).isDisabled()).toBe(false);
    });
  });

  it("5. /admin/liaisons : « Vue d'ensemble » et « Outils »", { timeout: 60_000 }, async () => {
    await visiter("/admin/liaisons", largeur, site.adminCookie, "5-liaisons", async page => {
      await page.getByRole("tab").first().waitFor({ timeout: 20_000 });
      expect((await page.getByRole("tab").allInnerTexts()).map(t => t.trim())).toEqual(["Vue d'ensemble", "Outils"]);
    });
  });

  it("6. les pages retirées mènent à leur cible", { timeout: 90_000 }, async () => {
    for (const [de, vers] of [["/admin/sourcing/france", "/admin/sourcing"], ["/admin/sourcing/reseau", "/admin/sourcing"], ["/admin/classification-review", "/admin"], ["/admin/gestion", "/admin/services"]]) {
      await visiter(de, largeur, site.adminCookie, `6${de.replaceAll("/", "-")}`, async page => {
        await page.waitForURL(`${site.baseUrl}${vers}`, { timeout: 20_000 });
        if (vers === "/admin/services") {
          await page.locator("#cache").waitFor();
          expect(await page.locator("#cache").innerText()).toMatch(/cache/i);
        }
      });
    }
  });

  it("7. une seule échelle ABSORBE : Terreux 9/10 ; les sept registres sous leur nom", { timeout: 60_000 }, async () => {
    await visiter("/methodologie/echelle-absorbe-8-axes", largeur, null, "7-huit-axes", async page => {
      await page.getByRole("button", { name: /D2A-C4/ }).click();
      const terreux = page.locator("[data-axe=terreux]");
      await terreux.waitFor();
      await terreux.scrollIntoViewIfNeeded();
      expect(await terreux.innerText()).toMatch(/Terreux\s*9\/10/);
      expect(await page.locator("[data-axe]").count()).toBe(8);
    });
    await visiter("/methodologie/echelle-absorbe", largeur, null, "7-sept-registres", async page => {
      await page.waitForURL(`${site.baseUrl}/methodologie/sept-registres`, { timeout: 20_000 });
      await page.getByRole("heading", { level: 1, name: "Sept registres olfactifs" }).waitFor();
      expect((await page.locator("main").first().innerText()).match(/absorbe/gi)).toHaveLength(3); // deux en tête, un sous les initiales
      expect(await page.locator("[data-ancien-nom] a").getAttribute("href")).toBe("/methodologie/echelle-absorbe-8-axes");
    });
  });
});

describe("lot D2a : avant et après le script", () => {
  it("3 et 4, avant : la valeur porte « sans source », la masse fausse s'affiche", { timeout: 90_000 }, async () => {
    await withMysqlConnection(conn => conn.query("UPDATE molecules SET molecularWeight = 142, chemicalFormula = 'C7H14O', exact_mass = 114.1045 WHERE id = ?", [HEPTANONE]));
    await visiter("/comparaison-molecules", 1440, null, "3-avant", async page => {
      await comparer(page);
      expect(await texte(page)).toContain("sans source");
    });
    await visiter(`/molecules/${HEPTANONE}`, 1440, null, "4-avant", async page => expect(await lireLaMasse(page)).toMatch(/142\s*g\/mol/));
  });

  it("3 et 4, après : « non renseigné », aucun axe à 50, 114 g/mol", { timeout: 180_000 }, async () => {
    // 142 n'est pas la masse que le bouton aurait donnée à ce nom d'essai : `autresMasses` la corrige.
    await executer({ appliquer: true, entre: ENTRE, autresMasses: true });
    // Une fiche déjà lue reste en mémoire quelques minutes : le bouton « Vider », qui vit maintenant dans /admin/services.
    await visiter("/admin/services", 1440, site.adminCookie, "4-vider-le-cache", async page => {
      page.on("dialog", d => d.accept());
      const reponse = page.waitForResponse(r => r.url().includes("system.clearCache"), { timeout: 20_000 });
      await page.locator("#cache").getByRole("button", { name: /Vider/ }).click();
      expect((await reponse).ok()).toBe(true);
    });
    for (const largeur of LARGEURS) {
      await visiter("/comparaison-molecules", largeur, null, "3-apres", async page => {
        await comparer(page);
        const t = await texte(page);
        expect(t).toMatch(/non renseigné/i);
        expect(t).not.toMatch(/50\s*\/\s*100/);
        for (const id of [ETHANOL, SUCROSE]) {
          const absents = page.locator(`[data-axes-absents="${NOMS[id]}"]`);
          expect(await absents.innerText()).toMatch(/intensité, volatilité, complexité non renseignées, axes non tracés/);
        }
        await page.locator("[data-axes-absents]").first().scrollIntoViewIfNeeded();
      });
      await visiter(`/molecules/${HEPTANONE}`, largeur, null, "4-apres", async page => {
        const t = await lireLaMasse(page);
        expect(t).toMatch(/114\s*g\/mol/);
        expect(t).not.toMatch(/142/);
        expect(t).toMatch(/non renseigné/i);
      });
    }
  });
});
