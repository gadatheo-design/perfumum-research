/**
 * Le fil d'Ariane de l'en-tête suit le plan du site (lot E, étape 7, point d).
 *
 * Jusqu'ici, `DynamicBreadcrumb.tsx` portait une table écrite à la main :
 * les parents de l'ancien menu, des libellés anglais, des motifs pour des
 * adresses disparues. Elle est maintenant tirée du tableur, comme
 * `redirections.json` et `rubriques.json` :
 *
 *   - `client/src/config/filAriane.json` est ce que `tools/fil-ariane.ts`
 *     produit à partir de `docs/plan-du-site.tsv`, et rien d'autre ;
 *   - le parent d'une page publique est la page de sa rubrique ; celui
 *     d'une page d'administration, le tableau de bord ;
 *   - le libellé d'une page est son titre dans le plan ;
 *   - le composant ne porte plus aucune table : ni adresse, ni libellé.
 *
 * Les fiches dont le fil porte le nom de l'objet ne sont pas concernées :
 * c'est le fil de la page qui s'y affiche (contexts/BreadcrumbContext.tsx),
 * et le garde-fou les ouvre.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { FIL_ARIANE_PATH, filArianeAttendu, pageDeRubrique } from "../tools/fil-ariane";
import { hardCodedAddresses } from "./test-support/client-routes";
import { EXCEPTIONS } from "./test-support/liens-rediriges";
import { adresseDExemple } from "./test-support/pages-gardees";
import { RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN, estGardee, estRedirigee, lirePlan } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
const attendu = filArianeAttendu(root);
const fichier = path.join(root, FIL_ARIANE_PATH);
const composant = fs.readFileSync(path.join(root, "client", "src", "components", "DynamicBreadcrumb.tsx"), "utf8");

type Segment = { label: string; path: string };
/** La fonction du client qui construit le fil d'une adresse. Chemin calculé : elle arrive avec le correctif. */
async function chaineDuFil(adresse: string): Promise<Segment[]> {
  const module = ["..", "client", "src", "lib", "filAriane"].join("/");
  const { chaineDuFil: construire } = (await import(/* @vite-ignore */ module)) as { chaineDuFil: (adresse: string) => Segment[] };
  return construire(adresse);
}

describe("lot E, étape 7 : la table du fil d'Ariane est tirée du plan", () => {
  it("le plan donne une table sans erreur : chaque page gardée, plus les sept pages de rubrique", () => {
    expect(attendu.erreurs).toEqual([]);
    expect(attendu.pages).toHaveLength(lignes.filter(estGardee).length + RUBRIQUES_PUBLIQUES.length);
    // Aucune adresse redirigée n'entre dans la table.
    const redirigees = new Set(lignes.filter(estRedirigee).map(ligne => ligne.route));
    const gardees = new Set(lignes.filter(estGardee).map(ligne => ligne.adresseCanonique));
    expect(attendu.pages.filter(page => redirigees.has(page.adresse) && !gardees.has(page.adresse))).toEqual([]);
  });

  it("le fichier versionné est celui que l'outil produit (pnpm fil-ariane)", () => {
    expect(fs.existsSync(fichier), `${FIL_ARIANE_PATH} n'existe pas : lancer « pnpm fil-ariane »`).toBe(true);
    expect(fs.readFileSync(fichier, "utf8")).toBe(attendu.texte);
  });

  it("chaque libellé est le titre du plan, chaque parent la page de la rubrique", () => {
    const parAdresse = new Map(attendu.pages.map(page => [page.adresse, page]));
    for (const ligne of lignes.filter(estGardee)) {
      const page = parAdresse.get(ligne.adresseCanonique);
      const parent =
        ligne.adresseCanonique === "/" || ligne.adresseCanonique === "/admin" ? undefined : ligne.rubrique === RUBRIQUE_ADMIN ? "/admin" : pageDeRubrique(ligne.rubrique);
      expect(page, ligne.adresseCanonique).toEqual(parent === undefined ? { adresse: ligne.adresseCanonique, titre: ligne.titre } : { adresse: ligne.adresseCanonique, titre: ligne.titre, parent });
    }
    for (const nom of RUBRIQUES_PUBLIQUES) expect(parAdresse.get(pageDeRubrique(nom))).toEqual({ adresse: pageDeRubrique(nom), titre: nom });
  });
});

describe("lot E, étape 7 : le fil d'Ariane de l'en-tête", () => {
  it("une page publique : sa rubrique, puis son titre", async () => {
    const publiques = lignes.filter(ligne => estGardee(ligne) && ligne.rubrique !== RUBRIQUE_ADMIN && ligne.adresseCanonique !== "/");
    expect(publiques.length).toBeGreaterThan(250);
    for (const ligne of publiques) {
      const adresse = adresseDExemple(ligne.adresseCanonique);
      expect(await chaineDuFil(adresse), adresse).toEqual([
        { label: ligne.rubrique, path: pageDeRubrique(ligne.rubrique) },
        { label: ligne.titre, path: adresse },
      ]);
    }
  });

  it("une page d'administration : le tableau de bord, puis son titre", async () => {
    const tableauDeBord = lignes.find(ligne => estGardee(ligne) && ligne.adresseCanonique === "/admin");
    expect(tableauDeBord).toBeDefined();
    const admin = lignes.filter(ligne => estGardee(ligne) && ligne.rubrique === RUBRIQUE_ADMIN && ligne.adresseCanonique !== "/admin");
    expect(admin.length).toBeGreaterThan(100);
    for (const ligne of admin) {
      const adresse = adresseDExemple(ligne.adresseCanonique);
      expect(await chaineDuFil(adresse), adresse).toEqual([
        { label: tableauDeBord?.titre, path: "/admin" },
        { label: ligne.titre, path: adresse },
      ]);
    }
    expect(await chaineDuFil("/admin")).toEqual([{ label: tableauDeBord?.titre, path: "/admin" }]);
  });

  it("une page de rubrique : son nom ; l'accueil et une adresse que le plan ne garde pas : rien", async () => {
    for (const nom of RUBRIQUES_PUBLIQUES) expect(await chaineDuFil(pageDeRubrique(nom))).toEqual([{ label: nom, path: pageDeRubrique(nom) }]);
    expect(await chaineDuFil("/")).toEqual([]);
    // Ni libellé fabriqué à partir de l'adresse (« Ghost Variety »), ni fil pour une adresse redirigée.
    expect(await chaineDuFil("/cette-page-n-existe-pas")).toEqual([]);
    expect(await chaineDuFil("/ghost-variety/1")).toEqual([]);
    expect(await chaineDuFil("/rubriques/inconnue")).toEqual([]);
  });

  it("une adresse fixe l'emporte sur une adresse à paramètre", async () => {
    // /plantes/par-molecule est une page ; /plantes/:id, une fiche.
    const page = lignes.find(ligne => ligne.adresseCanonique === "/plantes/par-molecule" && estGardee(ligne));
    expect(page).toBeDefined();
    expect((await chaineDuFil("/plantes/par-molecule")).at(-1)).toEqual({ label: page?.titre, path: "/plantes/par-molecule" });
  });

  it("le composant ne porte plus de table : ni adresse, ni motif, ni libellé écrits à la main", () => {
    // Le seul lien écrit dans le composant est celui de l'accueil.
    expect([...new Set(hardCodedAddresses("DynamicBreadcrumb.tsx", composant).map(({ address }) => address))]).toEqual(["/"]);
    expect(composant).not.toMatch(/routeConfig|dynamicRoutePatterns|getLabel/);
    expect(composant).toMatch(/from "@\/lib\/filAriane"/);
    // La table du fil n'est plus une exception du test des liens redirigés.
    expect(EXCEPTIONS.filter(exception => exception.fichier.endsWith("DynamicBreadcrumb.tsx"))).toEqual([]);
  });
});
