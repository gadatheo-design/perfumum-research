/**
 * Liens internes (lot E0).
 *
 * Chaque adresse écrite en dur dans le menu, les visites guidées, la page
 * Sourcing et les cartes du hub des outils doit mener à une route déclarée
 * dans client/src/App.tsx — et, si cette route redirige, la redirection doit
 * elle aussi aboutir à une page. Les redirections sont vérifiées une à une :
 * leur cible existe et n'est pas une autre redirection. Depuis l'étape 3 du
 * lot E, elles viennent toutes de la table
 * `client/src/config/redirections.json`, que ce test lit avec App.tsx.
 *
 * Le 29.11.2026, quatorze adresses de ces fichiers ne menaient nulle part
 * (docs/RAPPORT-LOT-E0.md). Pour retirer une entrée sans la perdre, la mettre
 * en commentaire avec la date : les commentaires ne sont pas lus.
 *
 * Test sans base ni navigateur : il lit le code source
 * (server/test-support/client-routes.ts).
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { declaredRoutes, firstRouteFor, hardCodedAddresses, resolveAddress, routesDuSite } from "./test-support/client-routes";

const client = path.resolve(import.meta.dirname, "..", "client", "src");
const read = (relative: string) => fs.readFileSync(path.join(client, relative), "utf8");

/** Les routes de App.tsx et celles de la table des redirections, dans l'ordre du routeur. */
const routes = routesDuSite(path.resolve(import.meta.dirname, ".."));

/** Fichiers surveillés, et le nombre minimal d'adresses qu'on doit y lire. */
const SOURCES = [
  { file: "config/navigationConfig.ts", atLeast: 70 }, // menu : 66 entrées, sept pages de rubrique, la porte de l'administration (étape 6)
  { file: "config/guidedTours.ts", atLeast: 20 }, // visites guidées
  { file: "contexts/GuidedNavigationContext.tsx", atLeast: 30 }, // visites guidées
  { file: "pages/Sourcing.tsx", atLeast: 5 }, // régions de sourcing
  { file: "pages/MatierePremierePage.tsx", atLeast: 3 }, // lien « Terroir lié » du 29.11
  // Cartes du hub des outils (ajout du 06.12).
  { file: "components/content/OutilsOverviewContent.tsx", atLeast: 10 },
  { file: "components/content/CalculateurContent.tsx", atLeast: 4 },
  { file: "components/content/FormulationContent.tsx", atLeast: 4 },
] as const;

/** Les trois fichiers qui portent les cartes du hub des outils, servi à /outils depuis l'étape 3 du lot E. */
const TOOLS_HUB = "/outils";
const TOOLS_HUB_CARDS = SOURCES.filter(source => source.file.startsWith("components/content/"));

describe("lecture de App.tsx et de la table des redirections", () => {
  it("les routes sont lues, redirections comprises", () => {
    expect(routes.length).toBeGreaterThan(400);
    expect(routes.find(route => route.path === "/")).toBeDefined();
    // Lot E, étape 3 : la page des gammes est servie à /gammes, et /gammes-hub y redirige, par la table.
    expect(routes.find(route => route.path === "/gammes")).toMatchObject({ component: "GammesHub", redirectTo: undefined });
    expect(routes.find(route => route.path === "/gammes-hub")).toMatchObject({ redirectTo: "/gammes", fromTable: true });
    // Une route en commentaire n'est pas une route. (L'exemple était /galerie-botaniques, en commentaire
    // dans App.tsx jusqu'au lot E, qui a rétabli sa route.)
    const exemple = declaredRoutes(
      'const R = () => (<Switch>{/* <Route path="/en-commentaire" component={A} /> */}<Route path="/servie" component={B} /></Switch>);'
    );
    expect(exemple.map(route => route.path)).toEqual(["/servie"]);
  });

  it("une adresse se suit jusqu'à sa page : paramètres, requête, redirection", () => {
    expect(resolveAddress("/plantes/12", routes)).toMatchObject({ ok: true, route: { path: "/plantes/:id" } });
    expect(resolveAddress("/molecules?search=linalol", routes)).toMatchObject({ ok: true, route: { path: "/molecules" } });
    expect(resolveAddress("/gammes-hub", routes)).toMatchObject({ ok: true, route: { path: "/gammes" }, via: ["/gammes"] });
    expect(resolveAddress("/plants/12?vue=carte", routes)).toMatchObject({ ok: true, route: { path: "/plantes/:id" }, via: ["/plantes/:id"] });
    expect(resolveAddress("/cette-page-n-existe-pas", routes)).toMatchObject({ ok: false, reason: "aucune route" });
  });
});

describe("chaque adresse écrite en dur mène à une route déclarée dans App.tsx", () => {
  it.each(SOURCES)("$file", ({ file, atLeast }) => {
    const addresses = hardCodedAddresses(file, read(file));
    // Garde contre un test qui passerait à vide (fichier déplacé, format changé).
    expect(addresses.length).toBeGreaterThanOrEqual(atLeast);

    const dead = new Map<string, string>();
    for (const { address, line } of addresses) {
      const resolution = resolveAddress(address, routes);
      if (!resolution.ok && !dead.has(address)) dead.set(address, `${address} (ligne ${line}) : ${resolution.reason}`);
    }
    expect([...dead.values()]).toEqual([]);
  });
});

/**
 * Ajout du 06.12.2026. Deux redirections menaient à /recettes-hub, qui n'a
 * pas de route ; quatre outils redirigeaient vers le hub des outils, dont les
 * cartes renvoient à ces mêmes adresses.
 */
describe("redirections du site", () => {
  it("la cible de chaque redirection est une route déclarée, qui n'est pas elle-même une redirection", () => {
    const redirects = routes.filter(route => route.redirectTo !== undefined);
    // Garde contre un test qui passerait à vide : les 84 lignes « rediriger » du plan et la ligne « retirer ».
    expect(redirects.length).toBeGreaterThanOrEqual(85);

    const broken: string[] = [];
    for (const route of redirects) {
      const target = route.redirectTo as string;
      // Une cible à paramètre (`/plantes/:id`) reçoit une valeur.
      const landing = firstRouteFor(target.replace(/:[A-Za-z]+/g, "valeur"), routes);
      const where = `${route.path} → ${target} (ligne ${route.line})`;
      if (!landing) broken.push(`${where} : aucune route`);
      else if (landing.path === "/404") broken.push(`${where} : route de la page introuvable`);
      else if (landing.redirectTo !== undefined) broken.push(`${where} : la cible redirige à son tour vers ${landing.redirectTo}`);
    }
    expect(broken).toEqual([]);
  });

  it("une carte du hub des outils ne ramène pas au hub", () => {
    const loops: string[] = [];
    for (const { file } of TOOLS_HUB_CARDS) {
      for (const { address, line } of hardCodedAddresses(file, read(file))) {
        const resolution = resolveAddress(address, routes);
        if (resolution.ok && resolution.via.length > 0 && resolution.route.path === TOOLS_HUB) {
          loops.push(`${file} : ${address} (ligne ${line}) revient à ${resolution.via.join(" → ")}`);
        }
      }
    }
    expect(loops).toEqual([]);
  });
});
