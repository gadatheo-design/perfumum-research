/**
 * Les outils de travail sous /admin (lot E, étape 4).
 *
 * Le plan du site (docs/plan-du-site.tsv) range sous la rubrique « admin »
 * les pages qui servent à travailler sur les données : imports, liaisons,
 * sourcing, inventaire, formulaires. Ce test vérifie, sans base ni
 * navigateur, que :
 *
 *   - chacune est servie à son adresse sous /admin, et son ancienne adresse y
 *     mène en un saut ;
 *   - le menu public ne mène à aucune d'elles, sauf au tableau de bord
 *     (/admin), seule porte de l'administration tant que le lot D n'en a pas
 *     construit d'autre ;
 *   - la page /admin affiche en tête les onze entrées du menu
 *     d'administration (lignes « admin » de sort « menu ») ;
 *   - les pages pivots (ImportsHub, Admin, LinkingDashboard, SourcingHub) et,
 *     plus largement, tout le code du client, mènent à ces outils sans
 *     passer par une redirection.
 *
 * L'étape ne change aucun droit d'accès : rien, ici, ne porte sur les droits.
 * Le garde-fou (server/standalone-garde-fou.test.ts) ouvre les pages dans
 * Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repointer } from "../tools/repointer-liens";
import { firstRouteFor, hardCodedAddresses, resolveAddress, routesDuSite } from "./test-support/client-routes";
import { estGardee, lirePlan, motif, RUBRIQUE_ADMIN } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const client = path.join(root, "client", "src");
const read = (relative: string) => fs.readFileSync(path.join(client, relative), "utf8");

const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
const routes = routesDuSite(root);

/** Les pages gardées de la rubrique « admin ». */
const outils = lignes.filter(ligne => estGardee(ligne) && ligne.rubrique === RUBRIQUE_ADMIN);
const TABLEAU_DE_BORD = "/admin";

/** La ligne « admin » du plan dont la page est affichée à cette adresse, redirections suivies. */
function outilAffichePar(adresse: string) {
  const resolution = resolveAddress(adresse, routes);
  if (!resolution.ok) return undefined;
  const servie = motif(resolution.route.path);
  return outils.find(ligne => motif(ligne.adresseCanonique) === servie || motif(ligne.route) === servie);
}

describe("lot E, étape 4 : les outils de travail sont sous /admin", () => {
  it("le plan compte les outils attendus", () => {
    expect(outils.length).toBeGreaterThan(100);
    expect(outils.filter(ligne => ligne.route !== ligne.adresseCanonique)).toHaveLength(51);
  });

  it("chaque outil a son adresse sous /admin", () => {
    expect(outils.filter(ligne => ligne.adresseCanonique !== TABLEAU_DE_BORD && !ligne.adresseCanonique.startsWith("/admin/")).map(ligne => ligne.route)).toEqual([]);
  });

  it("chaque outil est servi à son adresse sous /admin, et son ancienne adresse y mène en un saut", () => {
    const defauts: string[] = [];
    for (const ligne of outils) {
      const page = firstRouteFor(ligne.adresseCanonique, routes);
      if (!page || motif(page.path) !== motif(ligne.adresseCanonique) || page.redirectTo !== undefined) {
        defauts.push(`${ligne.adresseCanonique} n'affiche pas de page (${ligne.titre}, servie à ${ligne.route})`);
        continue;
      }
      if (ligne.route === ligne.adresseCanonique) continue;
      const ancienne = firstRouteFor(ligne.route, routes);
      if (!ancienne || motif(ancienne.path) !== motif(ligne.route) || ancienne.redirectTo === undefined || motif(ancienne.redirectTo) !== motif(ligne.adresseCanonique)) {
        defauts.push(`${ligne.route} ne redirige pas vers ${ligne.adresseCanonique}`);
      }
    }
    expect(defauts).toEqual([]);
  });
});

describe("lot E, étape 4 : le menu public", () => {
  const menu = hardCodedAddresses("navigationConfig.ts", read("config/navigationConfig.ts"));

  it("ne mène à aucun outil d'administration, sauf au tableau de bord", () => {
    // 66 entrées, sept pages de rubrique et la porte de l'administration (étape 6).
    expect(menu.length).toBeGreaterThan(70);
    const defauts = menu
      .map(({ address, line }) => ({ address, line, outil: outilAffichePar(address) }))
      .filter(({ outil }) => outil !== undefined && outil.adresseCanonique !== TABLEAU_DE_BORD)
      .map(({ address, line, outil }) => `ligne ${line} : ${address} mène à « ${outil?.titre} » (${outil?.adresseCanonique})`);
    expect(defauts).toEqual([]);
  });

  it("garde le tableau de bord, seule porte de l'administration", () => {
    expect(menu.filter(({ address }) => address === TABLEAU_DE_BORD)).toHaveLength(1);
  });
});

describe("lot E, étape 4 : le menu d'administration, en tête de /admin", () => {
  const attendu = outils.filter(ligne => ligne.sort === "menu").map(ligne => ({ href: ligne.adresseCanonique, label: ligne.titre }));
  const fichier = path.join(client, "config", "adminMenu.ts");

  // Dix entrées au lot E ; le pilote de la littérature reliée (lot L, étape 2) est la onzième.
  it("le plan lui donne onze entrées", () => {
    expect(attendu).toHaveLength(11);
  });

  it("client/src/config/adminMenu.ts porte ces onze entrées, adresse et titre du plan, dans l'ordre du plan", async () => {
    expect(fs.existsSync(fichier), "client/src/config/adminMenu.ts n'existe pas").toBe(true);
    const { ADMIN_MENU } = (await import(/* @vite-ignore */ fichier)) as { ADMIN_MENU: { href: string; label: string }[] };
    expect(ADMIN_MENU).toEqual(attendu);
  });

  it("la page /admin l'affiche avant ses sections", () => {
    const page = read("pages/Admin.tsx");
    const menu = page.indexOf("ADMIN_MENU.map(");
    expect(menu, "Admin.tsx n'affiche pas ADMIN_MENU").toBeGreaterThan(-1);
    for (const section of ["{stats && (", "adminSections.map(", "Object.entries(advancedCategories)"]) {
      const rang = page.indexOf(section, page.indexOf("return ("));
      expect(rang, `repère « ${section} » introuvable dans Admin.tsx`).toBeGreaterThan(-1);
      expect(menu, `le menu d'administration vient après « ${section} »`).toBeLessThan(rang);
    }
  });
});

describe("lot E, étape 4 : aucun lien ne passe par une redirection pour atteindre un outil", () => {
  const PIVOTS = [
    { file: "pages/ImportsHub.tsx", atLeast: 8 },
    { file: "pages/Admin.tsx", atLeast: 60 },
    { file: "pages/LinkingDashboard.tsx", atLeast: 8 },
    { file: "pages/SourcingHub.tsx", atLeast: 3 },
  ] as const;

  it.each(PIVOTS)("page pivot $file : chaque adresse mène droit à une page", ({ file, atLeast }) => {
    const adresses = hardCodedAddresses(file, read(file));
    expect(adresses.length).toBeGreaterThanOrEqual(atLeast);
    const defauts: string[] = [];
    for (const { address, line } of adresses) {
      const route = firstRouteFor(address, routes);
      if (!route) defauts.push(`ligne ${line} : ${address} n'a pas de route`);
      else if (route.redirectTo !== undefined) defauts.push(`ligne ${line} : ${address} passe par une redirection vers ${route.redirectTo}`);
    }
    expect(defauts).toEqual([]);
  });

  it("dans tout le client, aucune adresse écrite en dur ne vise l'ancienne adresse d'un outil (tools/repointer-liens.ts)", () => {
    const { remplacements, laisses } = repointer(root, RUBRIQUE_ADMIN);
    expect(remplacements.map(({ fichier, ligne, avant, apres }) => `${fichier}:${ligne} ${avant} → ${apres}`)).toEqual([]);
    expect(laisses.map(({ fichier, ligne, texte }) => `${fichier}:${ligne} ${texte}`)).toEqual([]);
  });
});
