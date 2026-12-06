/**
 * Repointe les liens internes vers l'adresse où la page est servie (lot E, étapes 4 et 5).
 *
 *   pnpm exec tsx tools/repointer-liens.ts --rubrique admin              liste, n'écrit rien
 *   pnpm exec tsx tools/repointer-liens.ts --rubrique admin --appliquer  écrit
 *
 * Quand une page change d'adresse, l'ancienne entre dans la table des
 * redirections : tout lien continue de fonctionner. Ce script évite au site
 * de passer par sa propre redirection : il réécrit, dans `client/src`, chaque
 * adresse écrite en dur qui vise l'ancienne adresse d'une page renommée.
 *
 * Il ne touche qu'aux pages renommées de la rubrique demandée (colonne
 * `rubrique` de docs/plan-du-site.tsv), et seulement une fois leur route
 * déplacée dans App.tsx et la table refaite (`pnpm redirections`). Les
 * lignes « rediriger » du plan (`/plants/:id`, `/molecule/:id`…) ne sont pas
 * de son ressort.
 *
 * Ce qu'il réécrit : chaînes et gabarits (`/plants/${id}/edit`), requête et
 * ancre gardées. Les clés d'objet aussi : la table du fil d'Ariane
 * (DynamicBreadcrumb.tsx) est indexée par adresse. Ce qu'il laisse : App.tsx,
 * les tests, les commentaires, et tout gabarit dont une partie variable ne
 * tient pas dans un segment d'adresse — ceux-là sont listés, à reprendre à
 * la main.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { adresseRedirigee } from "../client/src/lib/redirections";
import { firstRouteFor, routesDuSite, type DeclaredRoute } from "../server/test-support/client-routes";
import { estGardee, estRenommee, lirePlan, motif } from "../server/test-support/plan-du-site";

type Remplacement = { fichier: string; ligne: number; debut: number; fin: number; avant: string; apres: string };
type Laisse = { fichier: string; ligne: number; texte: string; raison: string };

const estUneAdresse = (texte: string) => /^\/($|[A-Za-z0-9_:-])/.test(texte) && !/^\/(api|files|healthz)(\/|$)/.test(texte);

/** Sépare `/a/b?x=1#y` en chemin, requête et ancre. */
function decouper(adresse: string): { pathname: string; search: string; hash: string } {
  const diese = adresse.indexOf("#");
  const sansAncre = diese === -1 ? adresse : adresse.slice(0, diese);
  const question = sansAncre.indexOf("?");
  return {
    pathname: question === -1 ? sansAncre : sansAncre.slice(0, question),
    search: question === -1 ? "" : sansAncre.slice(question),
    hash: diese === -1 ? "" : adresse.slice(diese),
  };
}

function fichiersDe(dossier: string): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return fichiersDe(chemin);
    return /\.tsx?$/.test(entree.name) && !/\.test\.tsx?$/.test(entree.name) ? [chemin] : [];
  });
}

export function repointer(root: string, rubrique: string): { remplacements: Remplacement[]; laisses: Laisse[] } {
  const { lignes } = lirePlan(fs.readFileSync(path.join(root, "docs", "plan-du-site.tsv"), "utf8"));
  const routes = routesDuSite(root);
  /** Anciennes adresses des pages renommées de la rubrique. */
  const quittees = new Set(lignes.filter(ligne => estGardee(ligne) && estRenommee(ligne) && ligne.rubrique === rubrique).map(ligne => motif(ligne.route)));

  /** La redirection à suivre pour une adresse, si elle vise une page renommée de la rubrique. */
  const redirectionDe = (pathname: string): DeclaredRoute | undefined => {
    const route = firstRouteFor(pathname, routes);
    return route?.fromTable && route.redirectTo !== undefined && quittees.has(motif(route.path)) ? route : undefined;
  };

  const client = path.join(root, "client", "src");
  const remplacements: Remplacement[] = [];
  const laisses: Laisse[] = [];

  for (const fichier of fichiersDe(client)) {
    if (path.basename(fichier) === "App.tsx") continue;
    const source = fs.readFileSync(fichier, "utf8");
    const arbre = ts.createSourceFile(fichier, source, ts.ScriptTarget.Latest, true, fichier.endsWith("x") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const relatif = path.relative(root, fichier);
    const ligneDe = (noeud: ts.Node) => arbre.getLineAndCharacterOfPosition(noeud.getStart(arbre)).line + 1;

    const visiter = (noeud: ts.Node) => {
      if (ts.isImportDeclaration(noeud)) return;

      if ((ts.isStringLiteral(noeud) || ts.isNoSubstitutionTemplateLiteral(noeud)) && estUneAdresse(noeud.text)) {
        const morceaux = decouper(noeud.text);
        const route = redirectionDe(morceaux.pathname);
        if (route) {
          const apres = adresseRedirigee({ de: route.path, vers: route.redirectTo as string }, morceaux);
          // Le texte entre les guillemets : une adresse ne demande aucun échappement.
          remplacements.push({ fichier: relatif, ligne: ligneDe(noeud), debut: noeud.getStart(arbre) + 1, fin: noeud.getEnd() - 1, avant: noeud.text, apres });
        }
      } else if (ts.isTemplateExpression(noeud)) {
        // Chaque partie variable devient un repère, qui traverse la redirection comme un paramètre.
        const repere = (rang: number) => `@@${rang}@@`;
        const texte = noeud.head.text + noeud.templateSpans.map((span, rang) => repere(rang) + span.literal.text).join("");
        if (estUneAdresse(texte)) {
          const morceaux = decouper(texte);
          const route = redirectionDe(morceaux.pathname);
          if (route) {
            const apres = adresseRedirigee({ de: route.path, vers: route.redirectTo as string }, morceaux);
            const tousLa = noeud.templateSpans.every((_, rang) => apres.split(repere(rang)).length === 2);
            if (tousLa) {
              const rendu = noeud.templateSpans.reduce((acc, span, rang) => acc.replace(repere(rang), `\${${span.expression.getText(arbre)}}`), apres);
              remplacements.push({ fichier: relatif, ligne: ligneDe(noeud), debut: noeud.getStart(arbre) + 1, fin: noeud.getEnd() - 1, avant: source.slice(noeud.getStart(arbre) + 1, noeud.getEnd() - 1), apres: rendu });
            } else {
              laisses.push({ fichier: relatif, ligne: ligneDe(noeud), texte: noeud.getText(arbre), raison: "une partie variable ne se retrouve pas dans l'adresse d'arrivée" });
            }
          }
        }
        return;
      }
      ts.forEachChild(noeud, visiter);
    };
    visiter(arbre);
  }
  return { remplacements, laisses };
}

function main(): number {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const rang = process.argv.indexOf("--rubrique");
  const rubrique = rang === -1 ? undefined : process.argv[rang + 1];
  if (!rubrique) {
    console.error("Usage : tsx tools/repointer-liens.ts --rubrique <rubrique du plan> [--appliquer]");
    return 1;
  }
  const appliquer = process.argv.includes("--appliquer");
  const { remplacements, laisses } = repointer(root, rubrique);

  const parFichier = new Map<string, Remplacement[]>();
  for (const remplacement of remplacements) parFichier.set(remplacement.fichier, [...(parFichier.get(remplacement.fichier) ?? []), remplacement]);

  for (const [fichier, liste] of parFichier) {
    console.log(`${fichier} (${liste.length})`);
    for (const { ligne, avant, apres } of liste) console.log(`  ${ligne}: ${avant} → ${apres}`);
    if (appliquer) {
      let source = fs.readFileSync(path.join(root, fichier), "utf8");
      for (const { debut, fin, apres } of [...liste].sort((a, b) => b.debut - a.debut)) source = source.slice(0, debut) + apres + source.slice(fin);
      fs.writeFileSync(path.join(root, fichier), source);
    }
  }
  for (const { fichier, ligne, texte, raison } of laisses) console.log(`À reprendre à la main — ${fichier}:${ligne} ${texte} : ${raison}`);
  console.log(`${remplacements.length} adresses dans ${parFichier.size} fichiers${appliquer ? ", réécrites" : " (rien n'est écrit sans --appliquer)"} ; ${laisses.length} à reprendre à la main.`);
  return 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exit(main());
}
