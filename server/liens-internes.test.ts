/**
 * Liens internes (lot E0).
 *
 * Chaque adresse écrite en dur dans le menu, les visites guidées et la page
 * Sourcing doit mener à une route déclarée dans client/src/App.tsx — et, si
 * cette route redirige, la redirection doit elle aussi aboutir à une page.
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
import { declaredRoutes, hardCodedAddresses, resolveAddress } from "./test-support/client-routes";

const client = path.resolve(import.meta.dirname, "..", "client", "src");
const read = (relative: string) => fs.readFileSync(path.join(client, relative), "utf8");

const routes = declaredRoutes(read("App.tsx"));

/** Fichiers surveillés, et le nombre minimal d'adresses qu'on doit y lire. */
const SOURCES = [
  { file: "config/navigationConfig.ts", atLeast: 100 }, // menu
  { file: "config/guidedTours.ts", atLeast: 20 }, // visites guidées
  { file: "contexts/GuidedNavigationContext.tsx", atLeast: 30 }, // visites guidées
  { file: "pages/Sourcing.tsx", atLeast: 5 }, // régions de sourcing
  { file: "pages/MatierePremierePage.tsx", atLeast: 3 }, // lien « Terroir lié » du 29.11
] as const;

describe("lecture de App.tsx", () => {
  it("les routes sont lues, redirections comprises", () => {
    expect(routes.length).toBeGreaterThan(400);
    expect(routes.find(route => route.path === "/")).toBeDefined();
    expect(routes.find(route => route.path === "/gammes")?.redirectTo).toBe("/gammes-hub");
    // Une route en commentaire n'est pas une route.
    expect(routes.find(route => route.path === "/galerie-botaniques")).toBeUndefined();
  });

  it("une adresse se suit jusqu'à sa page : paramètres, requête, redirection", () => {
    expect(resolveAddress("/plantes/12", routes)).toMatchObject({ ok: true, route: { path: "/plantes/:id" } });
    expect(resolveAddress("/molecules?search=linalol", routes)).toMatchObject({ ok: true, route: { path: "/molecules" } });
    expect(resolveAddress("/gammes", routes)).toMatchObject({ ok: true, route: { path: "/gammes-hub" }, via: ["/gammes-hub"] });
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
