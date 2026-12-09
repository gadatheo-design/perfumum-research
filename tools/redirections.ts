/**
 * La table des redirections du site, produite à partir du plan (lot E, étape 3).
 *
 *   pnpm redirections              écrit client/src/config/redirections.json
 *   pnpm redirections --verifier   n'écrit rien ; code 1 si le fichier versionné n'est pas à jour
 *
 * Deux sources, lues sans rien lancer :
 *
 *   - `docs/plan-du-site.tsv` dit quelles adresses ne font plus que mener à
 *     une page : les lignes « rediriger » et « retirer », et l'ancienne
 *     adresse d'une page renommée ;
 *   - `client/src/App.tsx` dit à quelle adresse chaque page est servie
 *     aujourd'hui.
 *
 * La cible d'une redirection est l'adresse où la page est servie
 * aujourd'hui : son adresse canonique si App.tsx l'y sert déjà, son adresse
 * actuelle sinon. Une redirection mène donc toujours à une page en un seul
 * saut. Quand une page change d'adresse (étapes 4 et 5), on déplace sa route
 * dans App.tsx et on relance ce script : l'ancienne adresse entre dans la
 * table, et les redirections qui visaient cette page suivent.
 *
 * La table a deux groupes, parce que le routeur retient la première route
 * qui correspond :
 *
 *   - `fixes` : adresses sans paramètre, déroulées en tête du routeur. Une
 *     route à paramètre d'une page (`/x/:id`) ne peut pas les masquer ;
 *   - `aParametre` : déroulées à la fin. Elles ne masquent aucune route fixe
 *     (`/plants/:id` ne prend pas `/plants/new`).
 *
 * Le fichier produit ne se modifie pas à la main : `server/plan-du-site.test.ts`
 * le compare à ce que ce script produit.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { APP_PATH, TABLE_PATH, declaredRoutes, type DeclaredRoute, type RedirectTable, type TableEntry } from "../server/test-support/client-routes";
import { estGardee, estRedirigee, estRenommee, lirePlan, motif, ongletDe, type LignePlan } from "../server/test-support/plan-du-site";

export const PLAN_PATH = path.join("docs", "plan-du-site.tsv");

const LISEZ_MOI =
  "Table des redirections du site. Fichier produit par « pnpm redirections » à partir de docs/plan-du-site.tsv et de client/src/App.tsx : ne pas le modifier à la main (tools/redirections.ts).";

const nomsDesParametres = (adresse: string) =>
  adresse
    .split("/")
    .filter(segment => segment.startsWith(":"))
    .map(segment => segment.slice(1));

/** Donne à la cible les noms de paramètres de l'adresse de départ, dans l'ordre : `/a/:slug` → `/b/:id` devient `/b/:slug`. */
function aligner(de: string, vers: string): string {
  const noms = nomsDesParametres(de);
  let rang = 0;
  return vers
    .split("/")
    .map(segment => (segment.startsWith(":") ? `:${noms[rang++]}` : segment))
    .join("/");
}

/**
 * Construit la table. `routesDeApp` : les routes écrites dans App.tsx, sans
 * la table (`declaredRoutes(source)`). Les erreurs disent ce qui empêche de
 * produire une table juste ; le script refuse alors d'écrire.
 */
export function construireTable(lignes: LignePlan[], routesDeApp: DeclaredRoute[]): { table: RedirectTable; erreurs: string[] } {
  const pages = new Map<string, DeclaredRoute>();
  for (const route of routesDeApp) {
    // La première déclaration d'un motif est la seule qui serve.
    if (route.redirectTo === undefined && !pages.has(motif(route.path))) pages.set(motif(route.path), route);
  }
  const pageServieA = (adresse: string) => pages.get(motif(adresse));
  const parAdresseCanonique = new Map(lignes.filter(estGardee).map(ligne => [ligne.adresseCanonique, ligne]));

  const erreurs: string[] = [];
  const entrees: TableEntry[] = [];

  const ajouter = (ligne: LignePlan, destination: string, onglet?: string) => {
    const encoreServie = pageServieA(ligne.route);
    if (encoreServie) {
      erreurs.push(
        `${ligne.route} (ligne ${ligne.ligne} du plan) doit rediriger vers ${destination}, mais App.tsx y affiche encore ${encoreServie.component ?? "une page"} (ligne ${encoreServie.line}) : retirer cette route`
      );
      return;
    }
    if (nomsDesParametres(destination).length > nomsDesParametres(ligne.route).length) {
      erreurs.push(`${ligne.route} (ligne ${ligne.ligne} du plan) : la cible ${destination} demande plus de paramètres que l'adresse n'en donne`);
      return;
    }
    entrees.push({ de: ligne.route, vers: aligner(ligne.route, destination) + (onglet ? `?tab=${onglet}` : "") });
  };

  for (const ligne of lignes) {
    if (estRedirigee(ligne)) {
      const gardee = parAdresseCanonique.get(ligne.cible);
      if (!gardee) {
        erreurs.push(`${ligne.route} (ligne ${ligne.ligne} du plan) : la cible ${ligne.cible} n'est l'adresse canonique d'aucune page gardée`);
        continue;
      }
      // Où la page est-elle servie aujourd'hui ?
      const destination = pageServieA(gardee.adresseCanonique) ? gardee.adresseCanonique : pageServieA(gardee.route) ? gardee.route : undefined;
      if (destination === undefined) {
        erreurs.push(
          `${ligne.route} (ligne ${ligne.ligne} du plan) : App.tsx ne sert la page cible ni à ${gardee.adresseCanonique} ni à ${gardee.route}`
        );
        continue;
      }
      ajouter(ligne, destination, ongletDe(ligne.remarque));
    } else if (estRenommee(ligne) && pageServieA(ligne.adresseCanonique)) {
      // La page est passée à son adresse canonique : l'ancienne adresse y mène.
      ajouter(ligne, ligne.adresseCanonique);
    }
  }

  const parAdresse = (a: TableEntry, b: TableEntry) => (a.de < b.de ? -1 : a.de > b.de ? 1 : 0);
  const aUnParametre = (entree: TableEntry) => nomsDesParametres(entree.de).length > 0;
  return {
    table: {
      fixes: entrees.filter(entree => !aUnParametre(entree)).sort(parAdresse),
      aParametre: entrees.filter(aUnParametre).sort(parAdresse),
    },
    erreurs,
  };
}

/** Le texte du fichier versionné : une redirection par ligne, pour des différences lisibles. */
export function ecrireTable(table: RedirectTable): string {
  const groupe = (entrees: TableEntry[]) =>
    entrees.length === 0 ? "[]" : `[\n${entrees.map(entree => `    ${JSON.stringify(entree)}`).join(",\n")}\n  ]`;
  return `{\n  "_lisezMoi": ${JSON.stringify(LISEZ_MOI)},\n  "fixes": ${groupe(table.fixes)},\n  "aParametre": ${groupe(table.aParametre)}\n}\n`;
}

/** La table que le dépôt devrait porter, d'après le plan et App.tsx. */
export function tableAttendue(root: string): { table: RedirectTable; erreurs: string[]; texte: string } {
  const { lignes } = lirePlan(fs.readFileSync(path.join(root, PLAN_PATH), "utf8"));
  const resultat = construireTable(lignes, declaredRoutes(fs.readFileSync(path.join(root, APP_PATH), "utf8")));
  return { ...resultat, texte: ecrireTable(resultat.table) };
}

function main(): number {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const verifier = process.argv.includes("--verifier");
  const { table, erreurs, texte } = tableAttendue(root);
  if (erreurs.length > 0) {
    console.error(`La table des redirections ne peut pas être produite :\n${erreurs.map(erreur => `  - ${erreur}`).join("\n")}`);
    return 1;
  }
  const fichier = path.join(root, TABLE_PATH);
  const actuel = fs.existsSync(fichier) ? fs.readFileSync(fichier, "utf8") : "";
  const compte = `${table.fixes.length + table.aParametre.length} redirections (${table.fixes.length} fixes, ${table.aParametre.length} à paramètre)`;
  if (actuel === texte) {
    console.log(`${TABLE_PATH} est à jour : ${compte}.`);
    return 0;
  }
  if (verifier) {
    console.error(`${TABLE_PATH} n'est pas à jour : relancer « pnpm redirections ».`);
    return 1;
  }
  fs.writeFileSync(fichier, texte);
  console.log(`${TABLE_PATH} écrit : ${compte}.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
