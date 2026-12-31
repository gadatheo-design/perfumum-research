/**
 * Le plan du site, rejoué contre le code (lot E, étape 0).
 *
 * `docs/plan-du-site.tsv` dit, pour chacune des 488 adresses du site, ce
 * qu'elle devient : gardée à son adresse, servie à une nouvelle adresse, ou
 * redirigée vers une page gardée. Ce test vérifie deux choses.
 *
 *   1. Les règles du tableur lui-même : colonnes, rubriques, unicité des
 *      adresses canoniques, cibles des redirections.
 *   2. La conformité du code : pour chaque ligne, la première route du site
 *      qui correspond à l'adresse fait-elle ce que la ligne demande ? Les
 *      routes sont celles de `client/src/App.tsx` et, depuis l'étape 3,
 *      celles de la table des redirections
 *      (`client/src/config/redirections.json`), dans l'ordre où le routeur
 *      les essaie.
 *   3. La table des redirections : elle est celle que `pnpm redirections`
 *      produit à partir du tableur, et aucune redirection ne s'écrit
 *      ailleurs.
 *
 * Les lignes qui ne sont pas encore conformes figurent dans
 * `docs/plan-du-site-ecarts.txt`, avec le constat du jour. Le test échoue si
 * une ligne en écart n'y figure pas, si une ligne conforme y figure encore,
 * ou si le constat a changé. La liste ne fait que diminuer : elle est vide à
 * la fin du lot E.
 *
 * Après un changement d'adresse, mettre la liste à jour :
 *
 *   PLAN_DU_SITE_ECARTS=ecrire pnpm exec vitest run server/plan-du-site.test.ts
 *
 * Cette commande retire les lignes devenues conformes et rafraîchit les
 * constats ; elle refuse d'ajouter une adresse à la liste.
 *
 * Test sans base ni navigateur : il lit le code source.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { APP_PATH, TABLE_PATH, declaredRoutes, firstRouteFor, readRedirectTable, routesDuSite, tableGroupsUsed } from "./test-support/client-routes";
import { tableAttendue } from "../tools/redirections";
import {
  COLONNES,
  NIVEAUX,
  RUBRIQUE_ADMIN,
  RUBRIQUES_PUBLIQUES,
  SORTS_GARDES,
  SORTS_REDIRIGES,
  declareesDeuxFois,
  ecartDe,
  ecrireEcarts,
  estGardee,
  estRedirigee,
  estRenommee,
  lireEcarts,
  lirePlan,
  masquees,
  motif,
  ongletDe,
  parametres,
} from "./test-support/plan-du-site";
import { PAGES_ADMIN_COMPTEES, PAGES_HORS_REGLE, adresseDExemple, defautDe, pagesGardees } from "./test-support/pages-gardees";

const root = path.resolve(import.meta.dirname, "..");
const planPath = path.join(root, "docs", "plan-du-site.tsv");
const ecartsPath = path.join(root, "docs", "plan-du-site-ecarts.txt");

const plan = lirePlan(fs.readFileSync(planPath, "utf8"));
const { lignes } = plan;
const appSource = fs.readFileSync(path.join(root, APP_PATH), "utf8");
/** Toutes les routes du site, table des redirections comprise, dans l'ordre du routeur. */
const routes = routesDuSite(root);
/** Les seules routes écrites dans App.tsx. */
const routesDeApp = declaredRoutes(appSource);
const table = readRedirectTable(root);

const gardees = lignes.filter(estGardee);
const redirigees = lignes.filter(estRedirigee);
const parRoute = new Map(lignes.map(ligne => [ligne.route, ligne]));
const parAdresseCanonique = new Map(gardees.map(ligne => [ligne.adresseCanonique, ligne]));

/** Les lignes fautives, lisibles dans le message d'échec. */
const ou = (fautives: typeof lignes, dire: (ligne: (typeof lignes)[number]) => string = ligne => ligne.route) =>
  fautives.map(ligne => `ligne ${ligne.ligne} : ${dire(ligne)}`);

describe("docs/plan-du-site.tsv : les règles du tableur", () => {
  // 481 lignes au lot E ; le lot L (11.12) ajoute /admin/bibliographie/pilote, le lot L2 (11.12) les cinq pages des sources de Ted, puis la liste des fiches créées par l'import ; le lot L3 (12.12) les trois pages des liens de littérature (méthode A en masse, file, contrôle) ; le lot R1 (21.12) la page d'un article, /articles/:id ; le lot R4 (24.12) « Lire une figure », /lire-une-figure ; le lot S1 (24.12) les énoncés du projet, /enonces, et la fiche d'un énoncé, /enonces/:id ; le lot M1 (29.12) les mots de l'odeur, /mots, et la fiche d'un mot, /mots/:cle ; le lot D2a (30.12) sept adresses sous /admin (six pages de sourcing, « Gestion du projet ») que leurs lignes ne donnaient qu'en adresse canonique, et qui redirigent à leur tour.
  it("506 lignes, neuf colonnes", () => {
    expect(plan.entete).toEqual([...COLONNES]);
    expect(lignes.length).toBe(506);
    expect(plan.largeurs.filter(largeur => largeur !== COLONNES.length)).toEqual([]);
  });

  it("chaque adresse commence par « / » et n'apparaît qu'une fois", () => {
    expect(ou(lignes.filter(ligne => !/^\/($|[^/\s])/.test(ligne.route) || /\s/.test(ligne.route)))).toEqual([]);
    expect(ou(lignes.filter(ligne => parRoute.get(ligne.route) !== ligne))).toEqual([]);
    // Deux lignes pour un même motif (`/x/:id` et `/x/:slug`) se disputeraient la même route.
    const motifs = new Map<string, string>();
    const doubles: string[] = [];
    for (const ligne of lignes) {
      const deja = motifs.get(motif(ligne.route));
      if (deja) doubles.push(`${ligne.route} et ${deja}`);
      else motifs.set(motif(ligne.route), ligne.route);
    }
    expect(doubles).toEqual([]);
  });

  it("sept rubriques publiques, et « admin »", () => {
    const connues = new Set<string>([...RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN]);
    expect(ou(lignes.filter(ligne => !connues.has(ligne.rubrique)), ligne => `${ligne.route} : « ${ligne.rubrique} »`)).toEqual([]);
    expect([...new Set(lignes.map(ligne => ligne.rubrique))].sort()).toEqual([...connues].sort());
  });

  it("sort, niveau et « à trancher » prennent une valeur connue", () => {
    const sorts = new Set<string>([...SORTS_GARDES, ...SORTS_REDIRIGES]);
    expect(ou(lignes.filter(ligne => !sorts.has(ligne.sort)), ligne => `${ligne.route} : sort « ${ligne.sort} »`)).toEqual([]);
    expect(ou(lignes.filter(ligne => !(NIVEAUX as readonly string[]).includes(ligne.niveau)), ligne => `${ligne.route} : niveau « ${ligne.niveau} »`)).toEqual([]);
    expect(ou(lignes.filter(ligne => ligne.aTrancher !== "oui" && ligne.aTrancher !== "non"))).toEqual([]);
    // « outil » est le niveau de l'administration, et d'elle seule.
    expect(ou(lignes.filter(ligne => (ligne.niveau === "outil") !== (ligne.rubrique === RUBRIQUE_ADMIN)))).toEqual([]);
    expect(ou(lignes.filter(ligne => ligne.titre.trim() === ""))).toEqual([]);
  });

  it("36 lignes attendent une décision", () => {
    expect(lignes.filter(ligne => ligne.aTrancher === "oui").length).toBe(36);
  });

  it("« admin » si et seulement si l'adresse canonique commence par /admin", () => {
    const sousAdmin = (adresse: string) => adresse === "/admin" || adresse.startsWith("/admin/");
    expect(ou(lignes.filter(ligne => (ligne.rubrique === RUBRIQUE_ADMIN) !== sousAdmin(ligne.adresseCanonique)))).toEqual([]);
  });

  it("dix entrées de menu au plus par rubrique : 67 au menu public, 9 au menu d'administration", () => {
    const auMenu = (rubrique: string) => lignes.filter(ligne => ligne.sort === "menu" && ligne.rubrique === rubrique).length;
    const comptes = Object.fromEntries([...RUBRIQUES_PUBLIQUES, RUBRIQUE_ADMIN].map(rubrique => [rubrique, auMenu(rubrique)]));
    expect(Object.entries(comptes).filter(([, compte]) => compte < 1 || compte > 10)).toEqual([]);
    expect(RUBRIQUES_PUBLIQUES.reduce((somme, rubrique) => somme + (comptes[rubrique] ?? 0), 0)).toBe(67);
    expect(comptes[RUBRIQUE_ADMIN]).toBe(9);
  });

  it("les adresses canoniques des pages gardées sont uniques", () => {
    expect(ou(gardees.filter(ligne => parAdresseCanonique.get(ligne.adresseCanonique) !== ligne), ligne => `${ligne.route} → ${ligne.adresseCanonique}`)).toEqual([]);
    expect(ou(gardees.filter(ligne => ligne.cible !== ""), ligne => `${ligne.route} : une page gardée n'a pas de cible`)).toEqual([]);
  });

  it("une page renommée prend une adresse libre, avec les mêmes paramètres", () => {
    const renommees = gardees.filter(estRenommee);
    // L'adresse canonique n'est pas l'adresse actuelle d'une autre ligne : elle serait prise.
    expect(ou(renommees.filter(ligne => parRoute.has(ligne.adresseCanonique)), ligne => `${ligne.route} → ${ligne.adresseCanonique}`)).toEqual([]);
    expect(ou(renommees.filter(ligne => parametres(ligne.route) !== parametres(ligne.adresseCanonique)), ligne => `${ligne.route} → ${ligne.adresseCanonique}`)).toEqual([]);
  });

  it("chaque cible est l'adresse canonique d'une page gardée, jamais une adresse redirigée", () => {
    expect(ou(redirigees.filter(ligne => !parAdresseCanonique.has(ligne.cible)), ligne => `${ligne.route} → ${ligne.cible}`)).toEqual([]);
    // Une adresse redirigée : celle d'une ligne « rediriger » ou « retirer », ou l'ancienne adresse d'une page renommée.
    const quittees = new Set(lignes.filter(ligne => estRedirigee(ligne) || estRenommee(ligne)).map(ligne => ligne.route));
    expect(ou(redirigees.filter(ligne => quittees.has(ligne.cible)), ligne => `${ligne.route} → ${ligne.cible}`)).toEqual([]);
    // La cible reçoit les paramètres de l'adresse : elle n'en demande pas d'autres.
    expect(ou(redirigees.filter(ligne => parametres(ligne.cible) > parametres(ligne.route)), ligne => `${ligne.route} → ${ligne.cible}`)).toEqual([]);
  });

  it("une ligne redirigée répète l'adresse, la rubrique, le titre et le niveau de sa cible", () => {
    const differentes = redirigees.filter(ligne => {
      const cible = parAdresseCanonique.get(ligne.cible);
      return (
        !cible ||
        ligne.adresseCanonique !== ligne.cible ||
        ligne.rubrique !== cible.rubrique ||
        ligne.titre !== cible.titre ||
        ligne.niveau !== cible.niveau
      );
    });
    expect(ou(differentes)).toEqual([]);
  });

  it("84 redirections et vingt retraits ; neuf redirections ouvrent un onglet", () => {
    expect(lignes.filter(ligne => ligne.sort === "rediriger").length).toBe(84);
    expect(lignes.filter(ligne => ligne.sort === "retirer").length).toBe(20);
    const onglets = redirigees.map(ligne => ongletDe(ligne.remarque)).filter((onglet): onglet is string => onglet !== undefined);
    expect(onglets.sort()).toEqual(["accords", "bio-lab", "formules", "glaciaire", "mossi", "petrichor", "terroirs", "varietes", "volcanique"]);
  });
});

describe("les pages gardées que le garde-fou ouvre (étape 1 bis)", () => {
  const pages = pagesGardees(lignes);

  it("une adresse à ouvrir par ligne gardée, sans paramètre restant", () => {
    expect(pages.length).toBe(gardees.length);
    expect(pages.filter(page => page.adresse.includes(":")).map(page => page.route)).toEqual([]);
    expect(adresseDExemple("/plantes/:id")).toBe("/plantes/1");
    expect(adresseDExemple("/storyline/:slug")).toBe("/storyline/slug-1");
  });

  it("chaque exception désigne une page publique gardée, et dit pourquoi", () => {
    for (const [route, exception] of Object.entries(PAGES_HORS_REGLE)) {
      const ligne = parRoute.get(route);
      expect(ligne && estGardee(ligne) && ligne.rubrique !== RUBRIQUE_ADMIN, route).toBe(true);
      expect(exception.raison.length, route).toBeGreaterThan(20);
    }
  });

  it("chaque page d'administration comptée comme une page publique est une page gardée de la rubrique admin", () => {
    expect(PAGES_ADMIN_COMPTEES.size).toBeGreaterThan(0);
    for (const route of PAGES_ADMIN_COMPTEES) {
      const ligne = parRoute.get(route);
      expect(ligne && estGardee(ligne) && ligne.rubrique === RUBRIQUE_ADMIN, route).toBe(true);
      expect(defautDe({ route, adresse: route, rubrique: RUBRIQUE_ADMIN, admin: true }, { entetes: 0, pieds: 0, filsAriane: 0 }), route).not.toBeNull();
      expect(defautDe({ route, adresse: route, rubrique: RUBRIQUE_ADMIN, admin: true }, { entetes: 1, pieds: 1, filsAriane: 1 }), route).toBeNull();
    }
  });

  it("une page publique : un en-tête et un pied de page ; d'administration : pas de double ; partout, un fil d'Ariane au plus", () => {
    const publique = { route: "/x", adresse: "/x", rubrique: "Molécules", admin: false };
    const admin = { route: "/admin/x", adresse: "/admin/x", rubrique: RUBRIQUE_ADMIN, admin: true };
    expect(defautDe(publique, { entetes: 1, pieds: 1, filsAriane: 1 })).toBeNull();
    expect(defautDe(publique, { entetes: 2, pieds: 2, filsAriane: 1 })).toBe("2 en-tête(s) au lieu de 1, 2 pied(s) de page au lieu de 1");
    expect(defautDe(publique, { entetes: 0, pieds: 0, filsAriane: 0 })).not.toBeNull();
    expect(defautDe(publique, { entetes: 1, pieds: 1, filsAriane: 2 })).toBe("2 fils d'Ariane");
    expect(defautDe(admin, { entetes: 0, pieds: 0, filsAriane: 0 })).toBeNull();
    expect(defautDe(admin, { entetes: 2, pieds: 1, filsAriane: 0 })).toBe("2 en-têtes");
    expect(defautDe({ ...publique, exception: { raison: "état vide sans pied de page", attendu: { entetes: 1, pieds: 0 } } }, { entetes: 1, pieds: 0, filsAriane: 1 })).toBeNull();
  });
});

describe("le code, ligne par ligne, contre le plan", () => {
  it("les routes du site sont lues, avec leur composant", () => {
    expect(routes.length).toBeGreaterThan(400);
    expect(routes.find(route => route.path === "/molecules")?.component).toBe("Molecules");
    expect(routes.find(route => route.path === "/conservation")?.component).toBe("Conservation");
    expect(routes.find(route => route.path === "/accords")).toMatchObject({ redirectTo: "/recettes?tab=accords", component: undefined });
    // Toute route affiche une page ou redirige.
    expect(routes.filter(route => route.component === undefined && route.redirectTo === undefined).map(route => route.path)).toEqual([]);
  });

  // Étape 6 : la page de rubrique n'est pas une ligne du plan, elle en est l'affichage
  // (un composant, servi à /rubriques/:nom, qui liste les lignes d'une rubrique).
  it("chaque route du site a sa ligne dans le plan, sauf la page de rubrique, qui l'affiche", () => {
    const prevues = new Set<string>([motif("/rubriques/:nom")]);
    for (const ligne of lignes) {
      prevues.add(motif(ligne.route));
      // Une page gardée peut déjà être servie à son adresse canonique.
      if (estGardee(ligne)) prevues.add(motif(ligne.adresseCanonique));
    }
    expect(routes.filter(route => !prevues.has(motif(route.path))).map(route => `${route.path} (ligne ${route.line} de App.tsx)`)).toEqual([]);
  });

  // Étape 3. Le 06.12.2026, douze redirections étaient écrites à la main dans
  // App.tsx, et 75 adresses à rediriger y affichaient encore une page.
  it("aucune redirection ne s'écrit dans App.tsx : elles viennent toutes de la table", () => {
    expect(routesDeApp.filter(route => route.redirectTo !== undefined).map(route => `${route.path} (ligne ${route.line})`)).toEqual([]);
    // App.tsx déroule la table en deux fois : les adresses fixes d'abord, les adresses à paramètre ensuite.
    expect(tableGroupsUsed(appSource)).toEqual(["fixes", "aParametre"]);
    // Les adresses fixes passent avant toute page, les adresses à paramètre après toutes les pages.
    const rangs = routes.map((route, rang) => ({ route, rang }));
    const pages = rangs.filter(({ route }) => !route.fromTable && route.path !== "/404").map(({ rang }) => rang);
    const fixes = rangs.filter(({ route }) => route.fromTable && parametres(route.path) === 0).map(({ rang }) => rang);
    const aParametre = rangs.filter(({ route }) => route.fromTable && parametres(route.path) > 0).map(({ rang }) => rang);
    expect(fixes.length).toBe(table.fixes.length);
    expect(aParametre.length).toBe(table.aParametre.length);
    expect(Math.max(...fixes)).toBeLessThan(Math.min(...pages));
    expect(Math.min(...aParametre)).toBeGreaterThan(Math.max(...pages));
  });

  it("la table des redirections est celle que « pnpm redirections » produit à partir du plan", () => {
    const attendue = tableAttendue(root);
    expect(attendue.erreurs).toEqual([]);
    const fichier = path.join(root, TABLE_PATH);
    expect(fs.existsSync(fichier) ? fs.readFileSync(fichier, "utf8") : "(fichier absent)").toBe(attendue.texte);
    // Les 84 lignes « rediriger » et les vingt lignes « retirer » y sont toutes.
    const dansLaTable = new Set([...table.fixes, ...table.aParametre].map(entree => entree.de));
    expect(ou(redirigees.filter(ligne => !dansLaTable.has(ligne.route)))).toEqual([]);
  });

  it("une redirection mène en un seul saut à une page, avec les paramètres que l'adresse lui donne", () => {
    const fautives: string[] = [];
    for (const { de, vers } of [...table.fixes, ...table.aParametre]) {
      const arrivee = firstRouteFor(vers.replace(/:[A-Za-z]+/g, "valeur"), routes);
      if (!arrivee) fautives.push(`${de} → ${vers} : aucune route`);
      else if (arrivee.redirectTo !== undefined) fautives.push(`${de} → ${vers} : la cible redirige à son tour vers ${arrivee.redirectTo}`);
      else if (arrivee.path === "/404") fautives.push(`${de} → ${vers} : page introuvable`);
      const donnes = new Set(de.split("/").filter(segment => segment.startsWith(":")));
      const demandes = (vers.split("?")[0] ?? "").split("/").filter(segment => segment.startsWith(":"));
      if (demandes.some(segment => !donnes.has(segment))) fautives.push(`${de} → ${vers} : paramètre que l'adresse ne donne pas`);
    }
    expect(fautives).toEqual([]);
  });

  // Étape 1. Le routeur retient la première route qui correspond : une
  // seconde déclaration de la même adresse ne sert jamais, et laisse croire
  // qu'un composant est atteint. Le 06.12.2026, huit adresses étaient
  // déclarées deux fois et une route fixe était masquée.
  it("aucune adresse n'est déclarée deux fois dans App.tsx", () => {
    expect(declareesDeuxFois(routes)).toEqual([]);
  });

  it("aucune route fixe n'est masquée par une route à paramètre déclarée avant elle", () => {
    expect(masquees(routes)).toEqual([]);
  });

  it("chaque ligne est conforme, ou figure dans docs/plan-du-site-ecarts.txt avec son constat", () => {
    const constates = new Map<string, string>();
    for (const ligne of lignes) {
      const ecart = ecartDe(ligne, routes);
      if (ecart !== null) constates.set(ligne.route, ecart);
    }

    const texte = fs.existsSync(ecartsPath) ? fs.readFileSync(ecartsPath, "utf8") : "";
    const versionnes = lireEcarts(texte);
    const nouveaux = [...constates.keys()].filter(route => !versionnes.has(route));

    if (process.env.PLAN_DU_SITE_ECARTS === "ecrire") {
      // La liste ne fait que diminuer : on n'y ajoute rien, sauf à sa création.
      if (versionnes.size > 0) expect(nouveaux).toEqual([]);
      const enTete = texte
        .split(/\r?\n/)
        .filter(row => row.startsWith("#"))
        .join("\n");
      fs.writeFileSync(ecartsPath, ecrireEcarts(enTete, constates));
      return;
    }

    expect({
      "en écart, absentes de la liste": nouveaux.map(route => `${route} : ${constates.get(route)}`),
      "conformes, encore dans la liste": [...versionnes.keys()].filter(route => !constates.has(route)),
      "constat changé (relancer avec PLAN_DU_SITE_ECARTS=ecrire)": [...constates]
        .filter(([route, constat]) => versionnes.has(route) && versionnes.get(route) !== constat)
        .map(([route, constat]) => `${route} : ${constat}`),
    }).toEqual({
      "en écart, absentes de la liste": [],
      "conformes, encore dans la liste": [],
      "constat changé (relancer avec PLAN_DU_SITE_ECARTS=ecrire)": [],
    });
    // Une adresse de la liste est une adresse du plan.
    expect([...versionnes.keys()].filter(route => !parRoute.has(route))).toEqual([]);
  });
});
