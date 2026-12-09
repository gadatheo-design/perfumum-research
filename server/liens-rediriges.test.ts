/**
 * Aucun lien du site ne passe par une redirection (lot E, étape 7, point a).
 *
 * Le plan du site (docs/plan-du-site.tsv) redirige des adresses : les lignes
 * de sort « rediriger » et « retirer », et l'ancienne adresse de chaque page
 * renommée. Elles fonctionnent toujours, par la table des redirections
 * (client/src/config/redirections.json). Mais le site, lui, ne doit plus les
 * écrire : un lien interne mène droit à l'adresse où la page est servie.
 *
 * Ce test lit tout `client/src`, sans base ni navigateur :
 *
 *   1. aucune adresse écrite en dur (chaîne, gabarit, clé d'objet) n'est une
 *      ligne « rediriger » du plan : tools/repointer-liens.ts --rediriger
 *      n'a plus rien à réécrire, ni rien à signaler ;
 *   2. aucun début d'adresse (« /molecule/ », complété ailleurs) ne vise une
 *      telle ligne ;
 *   3. aucune adresse redirigée n'est citée dans un texte plus long ni dans
 *      un fichier JSON.
 *
 * Les exceptions sont dans `EXCEPTIONS`, chacune avec sa raison ; le test
 * échoue si l'une d'elles ne sert plus. Les pages renommées, rubrique par
 * rubrique, sont déjà gardées par server/adresses-publiques.test.ts, et les
 * outils passés sous /admin par server/administration.test.ts.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { describe, expect, it } from "vitest";
import { repointer } from "../tools/repointer-liens";
import { firstRouteFor, routesDuSite, type DeclaredRoute } from "./test-support/client-routes";
import { estRedirigee, lirePlan, motif } from "./test-support/plan-du-site";

const root = path.resolve(import.meta.dirname, "..");
const client = path.join(root, "client", "src");
const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
const routes = routesDuSite(root);
const redirigees = new Set(lignes.filter(estRedirigee).map(ligne => motif(ligne.route)));

/**
 * Ce que le test laisse passer. `adresse` absente : tout le fichier.
 * Une exception qui ne sert plus fait échouer le test.
 */
export const EXCEPTIONS: { fichier: string; adresse?: string; raison: string }[] = [
  {
    fichier: "client/src/config/redirections.json",
    raison: "la table des redirections elle-même : elle nomme chaque adresse quittée, par construction",
  },
  {
    fichier: "client/src/pages/Journal.tsx",
    adresse: "/compare-molecules-advanced",
    raison: "texte daté du journal (01.12.2025) : il dit à quelle adresse la page a été créée ce jour-là ; ce n'est pas un lien",
  },
  {
    fichier: "client/src/components/DynamicBreadcrumb.tsx",
    raison: "table du fil d'Ariane, écrite à la main : elle est refaite à partir du tableur au point d de l'étape 7, et cette exception part avec elle",
  },
];

const servies = new Set<string>();
function excusee(fichier: string, adresse: string): boolean {
  const rang = EXCEPTIONS.findIndex(exception => exception.fichier === fichier && (exception.adresse === undefined || exception.adresse === adresse));
  if (rang === -1) return false;
  servies.add(`${EXCEPTIONS[rang].fichier} ${EXCEPTIONS[rang].adresse ?? "*"}`);
  return true;
}

function fichiersDe(dossier: string, extension: RegExp): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersDe(chemin, extension);
    return extension.test(entree.name) && !/\.test\.tsx?$/.test(entree.name) ? [chemin] : [];
  });
}

/** La redirection de la table que suit une adresse, s'il y en a une. */
function redirectionDe(adresse: string): DeclaredRoute | undefined {
  const route = firstRouteFor(adresse.split(/[?#]/)[0], routes);
  return route?.fromTable && route.redirectTo !== undefined ? route : undefined;
}

const estUneAdresse = (texte: string) => /^\/($|[A-Za-z0-9_:-])/.test(texte);
/** Une adresse au milieu d'un texte : précédée d'un blanc, d'une parenthèse ou d'un guillemet, jamais d'un mot. */
const ADRESSE_CITEE = /(?<![\w/.:@$\\<{}-])\/[a-z][a-z0-9-]*(?:\/[a-z0-9:_-]+)*/g;

/** Les textes d'un fichier du client : chaînes, gabarits (parties variables remplacées par « 1 ») et texte JSX. */
function textesDe(fichier: string): { ligne: number; texte: string; jsx: boolean }[] {
  const source = fs.readFileSync(fichier, "utf8");
  const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, fichier.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const textes: { ligne: number; texte: string; jsx: boolean }[] = [];
  const ligneDe = (noeud: ts.Node) => arbre.getLineAndCharacterOfPosition(noeud.getStart(arbre)).line + 1;
  const visiter = (noeud: ts.Node) => {
    if (ts.isImportDeclaration(noeud)) return;
    if (ts.isStringLiteral(noeud) || ts.isNoSubstitutionTemplateLiteral(noeud)) textes.push({ ligne: ligneDe(noeud), texte: noeud.text, jsx: false });
    else if (ts.isJsxText(noeud)) textes.push({ ligne: ligneDe(noeud), texte: noeud.text, jsx: true });
    else if (ts.isTemplateExpression(noeud)) {
      textes.push({ ligne: ligneDe(noeud), texte: noeud.head.text + noeud.templateSpans.map(span => `1${span.literal.text}`).join(""), jsx: false });
    }
    ts.forEachChild(noeud, visiter);
  };
  visiter(arbre);
  return textes;
}

const sources = fichiersDe(client, /\.tsx?$/).filter(fichier => path.basename(fichier) !== "App.tsx");

describe("lot E, étape 7 : aucun lien du site ne passe par une redirection", () => {
  it("le plan redirige des adresses, et la table les connaît toutes", () => {
    // 85 lignes « rediriger » ou « retirer » au 09.12 ; le compte exact est tenu par server/plan-du-site.test.ts.
    expect(redirigees.size).toBeGreaterThan(50);
    const inconnues = [...redirigees].filter(adresse => !routes.some(route => route.fromTable && route.redirectTo !== undefined && motif(route.path) === adresse));
    expect(inconnues).toEqual([]);
  });

  it("dans tout le client, aucune adresse écrite en dur n'est une ligne « rediriger » du plan", () => {
    const { remplacements, laisses } = repointer(root, { rediriger: true });
    const restantes = remplacements.filter(({ fichier, avant }) => !excusee(fichier, avant));
    expect(restantes.map(({ fichier, ligne, avant, apres }) => `${fichier}:${ligne} ${avant} → ${apres}`)).toEqual([]);
    expect(laisses.filter(({ fichier, texte }) => !excusee(fichier, texte)).map(({ fichier, ligne, texte }) => `${fichier}:${ligne} ${texte}`)).toEqual([]);
  });

  it("aucun début d'adresse, complété ailleurs, ne vise une ligne « rediriger »", () => {
    const defauts: string[] = [];
    for (const fichier of sources) {
      const relatif = path.relative(root, fichier);
      for (const { ligne, texte } of textesDe(fichier)) {
        // « /molecule/ » suivi d'un identifiant : l'adresse d'une fiche.
        if (!/^\/[a-z][a-z0-9/-]*\/$/.test(texte)) continue;
        const route = redirectionDe(`${texte}1`);
        if (route && redirigees.has(motif(route.path)) && !excusee(relatif, texte)) defauts.push(`${relatif}:${ligne} ${texte}… → ${route.redirectTo}`);
      }
    }
    expect(defauts).toEqual([]);
  });

  it("aucune adresse redirigée n'est citée dans un texte du client", () => {
    const defauts: string[] = [];
    for (const fichier of sources) {
      const relatif = path.relative(root, fichier);
      for (const { ligne, texte, jsx } of textesDe(fichier)) {
        // Une chaîne qui est une adresse entière est l'affaire des tests d'adresses ; ici, les textes plus longs.
        if (!jsx && estUneAdresse(texte)) continue;
        for (const [citee] of texte.matchAll(ADRESSE_CITEE)) {
          const adresse = citee.replace(/[.,;:]+$/, "");
          const route = redirectionDe(adresse);
          if (route && !excusee(relatif, adresse)) defauts.push(`${relatif}:${ligne} ${adresse} → ${route.redirectTo}`);
        }
      }
    }
    expect(defauts).toEqual([]);
  });

  it("aucun fichier JSON du client ne porte une adresse redirigée, sauf la table", () => {
    const defauts: string[] = [];
    for (const fichier of fichiersDe(client, /\.json$/)) {
      const relatif = path.relative(root, fichier);
      const voir = (valeur: unknown): void => {
        if (typeof valeur === "string") {
          if (estUneAdresse(valeur) && redirectionDe(valeur) && !excusee(relatif, valeur)) defauts.push(`${relatif} ${valeur}`);
        } else if (Array.isArray(valeur)) valeur.forEach(voir);
        else if (valeur && typeof valeur === "object") {
          for (const [cle, contenu] of Object.entries(valeur)) {
            voir(cle);
            voir(contenu);
          }
        }
      };
      voir(JSON.parse(fs.readFileSync(fichier, "utf8")));
    }
    expect(defauts).toEqual([]);
  });

  // En dernier : les tests ci-dessus disent quelles exceptions servent.
  it("chaque exception sert encore, et dit pourquoi", () => {
    for (const exception of EXCEPTIONS) expect(exception.raison.length, exception.fichier).toBeGreaterThan(20);
    const perimees = EXCEPTIONS.map(exception => `${exception.fichier} ${exception.adresse ?? "*"}`).filter(cle => !servies.has(cle));
    expect(perimees, "exceptions qui ne servent plus").toEqual([]);
  });
});
