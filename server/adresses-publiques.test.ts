/**
 * Les adresses publiques renommées (lot E, étape 5).
 *
 * 69 pages publiques gardées changent d'adresse (docs/plan-du-site.tsv,
 * `adresse_canonique` différente de `route`). L'étape les traite rubrique par
 * rubrique, dans l'ordre du brief. Pour chaque rubrique faite, ce test
 * vérifie, sans base ni navigateur, que :
 *
 *   - chaque page est servie à son adresse canonique, et son ancienne adresse
 *     y mène en un saut ;
 *   - dans tout le code du client, aucune adresse écrite en dur ne vise
 *     encore l'ancienne adresse (tools/repointer-liens.ts n'a plus rien à
 *     réécrire, ni rien à signaler) ;
 *   - une page qui lit sa propre adresse (`useRoute`) lit la nouvelle ;
 *   - la barre de navigation mobile allume le bon onglet. Depuis l'étape 7,
 *     elle a quatre onglets (Accueil, Découvrir, Rechercher, Menu) et ne
 *     reconnaît plus une page au début de son adresse : « Découvrir »
 *     s'allume sur les pages que le tableur range dans cette rubrique.
 *
 * Une rubrique s'ajoute à `RUBRIQUES_RENOMMEES` avant son renommage : le test
 * échoue, le renommage le rend vert (règle 9 de CLAUDE.md). Le garde-fou
 * (server/standalone-garde-fou.test.ts) ouvre ensuite chaque page à sa
 * nouvelle adresse dans Chromium.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { repointer } from "../tools/repointer-liens";
import { firstRouteFor, routesDuSite } from "./test-support/client-routes";
import { adresseDExemple } from "./test-support/pages-gardees";
import { estGardee, estRenommee, lirePlan, motif, RUBRIQUES_PUBLIQUES } from "./test-support/plan-du-site";

/** Les rubriques faites, dans l'ordre du brief (Découvrir, Traditions et patrimoine, Molécules, Relations, Projet et sources, Matières et formules, Plantes et terroirs). */
export const RUBRIQUES_RENOMMEES: string[] = ["Découvrir", "Traditions et patrimoine", "Molécules", "Relations", "Projet et sources", "Matières et formules", "Plantes et terroirs"];

/** Le nombre d'adresses renommées par rubrique, tel que le brief le donne. */
const ATTENDU: Record<string, number> = {
  Découvrir: 5,
  "Traditions et patrimoine": 5,
  Molécules: 8,
  Relations: 10,
  "Projet et sources": 12, // onze au lot E, et « Sept registres olfactifs » au lot D2a
  "Matières et formules": 13,
  "Plantes et terroirs": 17,
};

const root = path.resolve(import.meta.dirname, "..");
const client = path.join(root, "client", "src");
const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
const routes = routesDuSite(root);

const renommeesDe = (rubrique: string) => lignes.filter(ligne => estGardee(ligne) && estRenommee(ligne) && ligne.rubrique === rubrique);

function fichiersDe(dossier: string): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersDe(chemin);
    return /\.tsx?$/.test(entree.name) ? [chemin] : [];
  });
}

/** La barre mobile : ses onglets et la règle qui en allume un (`client/src/lib/barreMobile.ts`). */
type BarreMobile = {
  ONGLETS_MOBILES: readonly { cle: string; libelle: string; adresse?: string }[];
  ongletAllume(adresse: string): string | null;
};
// Chemin calculé : le module naît avec le correctif, et « pnpm check » ne doit pas le chercher avant.
const barreMobile = (): Promise<BarreMobile> => import(/* @vite-ignore */ ["..", "client", "src", "lib", "barreMobile"].join("/"));

describe("lot E, étape 5 : le plan", () => {
  it("70 adresses publiques renommées, réparties comme le brief le dit (69, et une au lot D2a)", () => {
    expect(Object.keys(ATTENDU).sort()).toEqual([...RUBRIQUES_PUBLIQUES].sort());
    for (const rubrique of RUBRIQUES_PUBLIQUES) expect(renommeesDe(rubrique), rubrique).toHaveLength(ATTENDU[rubrique] ?? -1);
    expect(RUBRIQUES_PUBLIQUES.reduce((total, rubrique) => total + renommeesDe(rubrique).length, 0)).toBe(70);
  });

  it("les rubriques faites sont des rubriques publiques, chacune une fois", () => {
    expect(RUBRIQUES_RENOMMEES.filter(rubrique => !RUBRIQUES_PUBLIQUES.includes(rubrique))).toEqual([]);
    expect(new Set(RUBRIQUES_RENOMMEES).size).toBe(RUBRIQUES_RENOMMEES.length);
  });
});

/**
 * `/recettes/:slug` servait les fiches de cigarillos, et dix-neuf liens du client lui donnaient un
 * identifiant de recette : ils ouvraient une fiche de cigarillo introuvable. L'adresse redirige vers
 * `/recettes-cigarillos/:slug` et ne doit pas être réutilisée (brief, étape 5) : une fiche recette
 * s'écrit `/recette/<id>`, une fiche de cigarillo `/recettes-cigarillos/<slug>`.
 */
describe("lot E, étape 5 : /recettes/:slug n'est pas réutilisée", () => {
  it("aucune adresse /recettes/<…> n'est écrite en dur dans le client", () => {
    const defauts: string[] = [];
    for (const fichier of fichiersDe(client)) {
      if (path.basename(fichier) === "App.tsx" || /\.test\.tsx?$/.test(fichier)) continue;
      fs.readFileSync(fichier, "utf8")
        .split("\n")
        .forEach((texte, rang) => {
          if (/["'`]\/recettes\/[^"'`]/.test(texte)) defauts.push(`${path.relative(root, fichier)}:${rang + 1} ${texte.trim().slice(0, 100)}`);
        });
    }
    expect(defauts).toEqual([]);
  });
});

describe.each(RUBRIQUES_RENOMMEES)("lot E, étape 5 : les adresses de « %s »", rubrique => {
  const pages = renommeesDe(rubrique);

  it("chaque page est servie à son adresse canonique, et son ancienne adresse y mène en un saut", () => {
    const defauts: string[] = [];
    for (const ligne of pages) {
      const page = firstRouteFor(ligne.adresseCanonique, routes);
      if (!page || motif(page.path) !== motif(ligne.adresseCanonique) || page.redirectTo !== undefined) {
        defauts.push(`${ligne.adresseCanonique} n'affiche pas de page (${ligne.titre}, servie à ${ligne.route})`);
        continue;
      }
      const ancienne = firstRouteFor(ligne.route, routes);
      if (!ancienne || motif(ancienne.path) !== motif(ligne.route) || ancienne.redirectTo === undefined || motif(ancienne.redirectTo) !== motif(ligne.adresseCanonique)) {
        defauts.push(`${ligne.route} ne redirige pas vers ${ligne.adresseCanonique}`);
      }
    }
    expect(defauts).toEqual([]);
  });

  it("dans tout le client, aucune adresse écrite en dur ne vise l'ancienne adresse d'une de ces pages", () => {
    const { remplacements, laisses } = repointer(root, rubrique);
    expect(remplacements.map(({ fichier, ligne, avant, apres }) => `${fichier}:${ligne} ${avant} → ${apres}`)).toEqual([]);
    expect(laisses.map(({ fichier, ligne, texte }) => `${fichier}:${ligne} ${texte}`)).toEqual([]);
  });

  it("aucune page ne lit encore son ancienne adresse (useRoute)", () => {
    const anciennes = new Map(pages.map(ligne => [motif(ligne.route), ligne]));
    const defauts: string[] = [];
    for (const fichier of fichiersDe(client)) {
      const source = fs.readFileSync(fichier, "utf8");
      for (const [, adresse] of source.matchAll(/useRoute\(\s*["'`]([^"'`]+)["'`]/g)) {
        const ligne = anciennes.get(motif(adresse ?? ""));
        if (ligne) defauts.push(`${path.relative(root, fichier)} lit ${adresse}, la page est servie à ${ligne.adresseCanonique}`);
      }
    }
    expect(defauts).toEqual([]);
  });
});

/**
 * Lot E, étape 7 : la barre du bas, sur téléphone. Elle reconnaissait ses cinq
 * onglets au début de l'adresse ; chaque page renommée devait donc « allumer
 * encore un onglet ». Elle a maintenant quatre onglets et suit le tableur.
 */
describe("lot E, étape 7 : la barre mobile", () => {
  it("quatre onglets, Accueil · Découvrir · Rechercher · Menu", async () => {
    const { ONGLETS_MOBILES } = await barreMobile();
    expect(ONGLETS_MOBILES.map(({ cle, libelle, adresse }) => ({ cle, libelle, adresse }))).toEqual([
      { cle: "accueil", libelle: "Accueil", adresse: "/" },
      { cle: "decouvrir", libelle: "Découvrir", adresse: "/rubriques/decouvrir" },
      // Ces deux onglets ne mènent nulle part : ils ouvrent la recherche globale et le menu mobile.
      { cle: "rechercher", libelle: "Rechercher", adresse: undefined },
      { cle: "menu", libelle: "Menu", adresse: undefined },
    ]);
  });

  it("« Découvrir » s'allume sur les pages de sa rubrique, d'après le tableur, et sur elles seules", async () => {
    const { ongletAllume } = await barreMobile();
    const gardees = lignes.filter(estGardee);
    expect(gardees.filter(ligne => ligne.rubrique === "Découvrir").length).toBeGreaterThan(10);
    const defauts = gardees.flatMap(ligne => {
      const adresse = adresseDExemple(ligne.adresseCanonique);
      const attendu = adresse === "/" ? "accueil" : ligne.rubrique === "Découvrir" ? "decouvrir" : null;
      const vu = ongletAllume(adresse);
      return vu === attendu ? [] : [`${adresse} (${ligne.rubrique}) allume « ${vu} », attendu « ${attendu} »`];
    });
    expect(defauts).toEqual([]);

    // La page de la rubrique elle-même, et pas celle d'une autre.
    expect(ongletAllume("/rubriques/decouvrir")).toBe("decouvrir");
    expect(ongletAllume("/rubriques/molecules")).toBeNull();
    // La requête et l'ancre ne comptent pas ; une adresse que le plan ne garde pas n'allume rien.
    expect(ongletAllume("/glossaire?q=musc#m")).toBe("decouvrir");
    expect(ongletAllume("/?visite=1")).toBe("accueil");
    expect(ongletAllume("/adresse-inconnue")).toBeNull();
    expect(ongletAllume("/storylines")).toBeNull();
  });

  it("le composant suit cette règle, sans motif d'adresse écrit à la main", () => {
    const source = fs.readFileSync(path.join(client, "components", "MobileBottomNav.tsx"), "utf8");
    expect(source).not.toMatch(/activePattern/);
    expect(source).toMatch(/ONGLETS_MOBILES/);
    expect(source).toMatch(/ongletAllume\(/);
    // « Rechercher » ouvre la recherche globale telle qu'elle est ; « Menu », le menu mobile des sept rubriques.
    expect(source).toMatch(/open-global-search/);
    expect(source).toMatch(/<MobileMenu\b/);
  });
});
