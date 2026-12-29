/**
 * Essai SKOS : le parcours du brief du 29.12 dans Chromium, sur le site construit, avec des vocabulaires et
 * des fiches inventés (server/test-support/vocabulaires-essai.ts). Deux sites : l'un sans la variable, où
 * rien ne doit paraître ni être demandé ; l'autre, un site d'essai.
 *
 * Préalables : `pnpm test:db:load`, `pnpm build:standalone`, Chromium. Lancé par `pnpm test:standalone`.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { chromium, type Browser, type Page } from "playwright-core";
import { startStandaloneSite, type StandaloneSite } from "./test-support/site-autonome";
import { DECISIONS, MENTION, SANS_CIBLE, V, ecrireLesVocabulaires, installerLesFiches, retirerLesFiches } from "./test-support/vocabulaires-essai";

const dossier = ecrireLesVocabulaires();
const QUESTION = "Qui sent la fumée ?";
let site: StandaloneSite;
let essai: StandaloneSite;
let navigateur: Browser | undefined;
let adresses = 0;

async function ouvrir(s: StandaloneSite, largeur = 1280): Promise<{ page: Page; erreurs: string[]; demandes: string[] }> {
  const c = await navigateur!.newContext({ viewport: { width: largeur, height: 900 }, locale: "fr-FR", extraHTTPHeaders: { "x-forwarded-for": `198.51.101.${++adresses}` } });
  if (s.accesCookie) {
    const [name, ...value] = s.accesCookie.split("=");
    await c.addCookies([{ name, value: value.join("="), url: s.baseUrl }]);
  }
  const [erreurs, demandes]: string[][] = [[], []];
  await c.route("**/*", route => {
    const u = new URL(route.request().url());
    if (u.pathname.includes("vocabulaires.")) demandes.push(u.pathname);
    return u.origin === s.baseUrl || /^(data|blob):/.test(u.href) ? route.continue() : route.abort("blockedbyclient");
  });
  const page = await c.newPage();
  page.on("pageerror", e => erreurs.push(e.message));
  page.on("console", m => m.type() === "error" && !/ERR_BLOCKED_BY_CLIENT|PubChem est injoignable/.test(m.text()) && erreurs.push(m.text()));
  return { page, erreurs, demandes };
}
const cle = (page: Page, k: string) => new URL(page.url()).searchParams.get(k);
const volet = (page: Page) => page.locator("[data-autres-vocabulaires]");
const lu = (page: Page, ref: string) => page.locator(`[data-lecteur-de-concept="${ref}"] [data-concept]`).waitFor({ timeout: 15_000 });

beforeAll(async () => {
  await installerLesFiches();
  const decisions = path.join(dossier.dossier, "rapprochements.json");
  fs.writeFileSync(decisions, JSON.stringify(DECISIONS));
  [site, essai] = await Promise.all([{}, { VOCABULAIRES_EXTERNES: dossier.dossier, RAPPROCHEMENTS_ESSAI: decisions, SITE_LECTURE_SEULE: "1", SITE_ACCESS_PASSWORD: "mot-de-passe-invente", LOG_LEVEL: "info" }].map(v => startStandaloneSite(v as Record<string, string>)));
  navigateur = await chromium.launch();
}, 120_000);
afterAll(async () => {
  await navigateur?.close();
  await retirerLesFiches();
  await essai?.stop();
  await site?.stop();
  dossier.retirer();
}, 60_000);

describe("essai SKOS : autres vocabulaires", () => {
  it("sans la variable : ni volet, ni requête, et l'adresse ouvre la fiche", async () => {
    const { page, erreurs, demandes } = await ouvrir(site);
    await page.goto(`${site.baseUrl}/explorer?centre=molécule:${V.DEPART}&voc=corps:38>nez:aro_voile`);
    await page.locator("[data-comptes-de-l-explorateur]").waitFor({ timeout: 20_000 });
    await page.goto(`${site.baseUrl}/explorer?q=${SANS_CIBLE}`);
    await page.locator("[data-resultats]").waitFor({ timeout: 20_000 });
    expect([await volet(page).count(), demandes, erreurs]).toEqual([0, [], []]);
  }, 60_000);

  it("le journal dit ce qui est ouvert, sans le contenu d'une décision", () => {
    expect(essai.output()).toMatch(/vocabulaires externes : 4 fichiers/);
    expect(essai.output()).toContain("E-3");
    expect(essai.output()).not.toContain(MENTION);
  });

  it("d'une fiche à l'autre par un descripteur, le mot gardé, et retour au premier choix", async () => {
    const { page, erreurs } = await ouvrir(essai);
    await page.goto(`${essai.baseUrl}/explorer?centre=molécule:${V.DEPART}&sig=V,L&question=${encodeURIComponent(QUESTION)}`);
    const v = volet(page);
    await v.locator('[data-depart="corps:38"][data-etat-de-l-identite="vérifiée"]').waitFor({ timeout: 20_000 });
    expect(await v.locator("[data-fiches-jumelles]").innerText()).toContain(`fiche ${V.JUMELLE}`);
    await v.locator('[data-partir-de="corps:38"]').click();
    await lu(page, "corps:38");

    // Le premier lien se lit à rebours : le fichier écrit descripteur vers odorant.
    const lien = v.locator('[data-lien="nez:aro_voile"]');
    expect(await lien.getAttribute("data-sens")).toBe("entrant");
    expect(await lien.innerText()).toMatch(/« voile » est associé à « fictacol »[\s\S]*skos:related[\s\S]*lu ici à rebours[\s\S]*nez\.ttl, ligne \d+[\s\S]*aussi écrit dans l'autre sens/);
    await lien.locator("[data-aller]").click();
    await lu(page, "nez:aro_voile");
    expect(await v.locator("[data-uri]").innerText()).toBe("http://essai.invalid/voc/nez/aro_voile");
    const premier = page.url();

    // Le mot gardé, de catégorie en catégorie.
    await v.locator('[data-garder-le-mot="nez:min_voile"]').click();
    await lu(page, "nez:min_voile");
    expect(await v.locator("[data-mot-garde]").innerText()).toBe("voile");
    const voisins = v.locator('[data-repartition="voisins"]');
    expect(await voisins.innerText()).toMatch(/conservés : aucun\s+apparus : p-fictol\s+quittés : fictacol, syrinfictol/);
    await v.locator('[data-garder-le-mot="nez:mai_voile"]').click();
    await lu(page, "nez:mai_voile");
    expect(await voisins.innerText()).toMatch(/apparus : syrinfictol, autrol\s+quittés : p-fictol/);
    expect([cle(page, "voc"), cle(page, "question"), cle(page, "sig")]).toEqual(["corps:38>nez:aro_voile>nez:min_voile>nez:mai_voile", QUESTION, "V,L"]);
    await page.reload();
    await lu(page, "nez:mai_voile");

    // La bifurcation : la fiche, la question et le filtre n'ont pas bougé.
    await v.locator("[data-premier-choix]").click();
    await lu(page, "nez:aro_voile");
    expect(page.url()).toBe(premier);

    // La fiche d'arrivée n'est ouverte que si son identité est vérifiée.
    const arrivee = v.locator('[data-lien="corps:39"]');
    expect(await arrivee.locator(`[data-fiche-locale="${V.CONTREDITE}"] button`).count()).toBe(0);
    await arrivee.locator(`[data-ouvrir-la-fiche="${V.ARRIVEE}"]`).click();
    await v.locator("[data-arrivee]").waitFor({ timeout: 20_000 });
    expect([cle(page, "centre"), cle(page, "voc"), cle(page, "question"), cle(page, "sig")]).toEqual([`molécule:${V.ARRIVEE}`, "corps:38>nez:aro_voile>corps:39", QUESTION, "V,L"]);
    await page.goBack();
    await lu(page, "nez:aro_voile");
    expect(page.url()).toBe(premier);
    expect(erreurs).toEqual([]);
  }, 90_000);

  it("une identité non vérifiée ou contredite se dit", async () => {
    const { page } = await ouvrir(essai);
    const etat = async (id: number) => {
      await page.goto(`${essai.baseUrl}/explorer?centre=molécule:${id}`);
      await volet(page).locator("[data-depart], [data-aucun-depart]").first().waitFor({ timeout: 20_000 });
      return volet(page).locator("[data-identite-de-la-fiche]").innerText();
    };
    expect(await etat(V.NOM_SEUL)).toContain("Référence temporaire");
    expect(await etat(V.CONTREDITE)).toMatch(/contredite[\s\S]*n'est pas un point de départ/);
    expect(await volet(page).locator("[data-partir-de]").count()).toBe(0);
    expect(await etat(V.SANS_CONCEPT)).toContain("La fiche reste telle quelle");
  }, 60_000);

  it("une graphie : la règle, le lien suspendu, la cible non résolue, le rapprochement masquable, la mention sans cible", async () => {
    const { page, erreurs } = await ouvrir(essai, 390);
    const chercher = async (q: string) => {
      await page.goto(`${essai.baseUrl}/explorer?q=${encodeURIComponent(q)}`);
      await volet(page).locator("[data-dans-les-vocabulaires]").waitFor({ timeout: 20_000 });
    };
    const v = volet(page);
    await chercher("poudról");
    expect(await v.locator("[data-regle]").getAttribute("data-regle")).toBe("forme entière, casse et accents ignorés");
    await chercher("oudil");
    await v.locator('[data-lire-le-concept="choses:396"]').click();
    await lu(page, "choses:396");
    // Seule la liste committée suspend un lien : le renvoi inventé reste montré, non résolu.
    expect(await v.locator("[data-cible-non-resolue]").innerText()).toContain("Q990001");
    expect(await v.locator("[data-repli]").first().innerText()).toMatch(/anglais, faute de français/);
    await chercher(MENTION);
    expect(await v.locator("[data-aucune-forme]").count()).toBe(1);
    expect(await v.locator('[data-rapprochement="E-1"]').innerText()).toMatch(/rapprochement fonctionnel, de l'emploi vers le concept[\s\S]*Reste inconnu : la matière brûlée/);
    await v.locator("[data-masquer-les-propositions]").click();
    expect(await v.locator("[data-rapprochement]").count()).toBe(0);
    await chercher(SANS_CIBLE);
    expect(await v.locator("[data-mention-sans-cible]").count()).toBe(1);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true);
    expect(erreurs).toEqual([]);
  }, 90_000);
});
