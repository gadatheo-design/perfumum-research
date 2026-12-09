/**
 * Quelles pages appellent quelles procédures ? (lot D0)
 *
 * Lecture statique du client, sans le lancer :
 *
 *   1. dans chaque fichier de `client/src`, les procédures appelées :
 *      `trpc.a.b.useQuery(…)`, `trpc.a.b.useMutation(…)`, `utils.a.b.fetch(…)`,
 *      `trpc.useQueries(t => [t.a.b(…)])`, et les adresses `/api/trpc/a.b`
 *      écrites en dur ;
 *   2. pour chaque route de `client/src/App.tsx`, les fichiers qu'elle affiche
 *      et tous ceux qu'ils importent, de proche en proche ;
 *   3. le rangement de chaque page : d'administration si son adresse est sous
 *      `/admin`, ou si `docs/plan-du-site.tsv` la range dans la rubrique
 *      « admin » (le lot E la déplace sous `/admin`) ; publique sinon.
 *
 * Rien n'est écrit en dur : une route ajoutée ou déplacée dans `App.tsx` est
 * prise en compte à la lecture suivante.
 *
 * Limites, dites ici pour qu'on ne s'y fie pas plus qu'il ne faut :
 *   - un composant importé mais jamais affiché compte quand même : une
 *     procédure peut paraître appelée par plus de pages qu'en réalité, jamais
 *     par moins ;
 *   - l'habillage commun (en-tête, pied de page, recherche globale…) est
 *     compté sur toutes les pages ;
 *   - une adresse `/api/trpc/routeur.${variable}` compte pour tout le routeur.
 *
 * Utilisé par server/acces-reserve.test.ts, server/champs-sensibles.test.ts et
 * tools/inventaire-procedures.ts.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import { isAdminAddress } from "../../shared/adminAddress";
import { declaredRoutes, type DeclaredRoute } from "./client-routes";

const ROOT = path.resolve(import.meta.dirname, "..", "..");
const CLIENT_SRC = path.join(ROOT, "client", "src");
const SHARED = path.join(ROOT, "shared");
const APP = path.join(CLIENT_SRC, "App.tsx");
const MAIN = path.join(CLIENT_SRC, "main.tsx");
const PLAN = path.join(ROOT, "docs", "plan-du-site.tsv");

/** Méthodes de `trpc.useUtils()` qui déclenchent un appel au serveur. */
const UTILS_FETCHING = new Set(["fetch", "prefetch", "ensureData", "fetchInfinite", "prefetchInfinite"]);
const ROUTE_TAGS = new Set(["Route", "LazyRoute", "LazyRouteRaw"]);

export type PageClass = "admin" | "publique";

export type Page = {
  /** Motif de la route, par exemple `/admin/molecules/:id`. */
  route: string;
  classe: PageClass;
  /** Pourquoi la page est rangée dans l'administration. */
  motif?: "préfixe /admin" | "rubrique admin du plan du site";
  /** Procédures appelées par la page et ce qu'elle importe (hors habillage commun). */
  procedures: Set<string>;
};

export type ClientCalls = {
  pages: Page[];
  /** Procédures appelées par l'habillage commun, donc sur toutes les pages. */
  habillage: Set<string>;
  /** Fichier (relatif à la racine du dépôt) → procédures qu'il appelle lui-même. */
  parFichier: Map<string, Set<string>>;
  /** `trpc.x.y` qui ne correspond à aucune procédure du serveur. */
  inconnues: { fichier: string; ligne: number; texte: string }[];
  /** Imports internes que la lecture n'a pas su suivre : doit rester vide. */
  importsPerdus: { fichier: string; import: string }[];
};

export type Callers = {
  pagesPubliques: string[];
  pagesAdmin: string[];
  habillage: boolean;
};

function parse(fileName: string): ts.SourceFile {
  return ts.createSourceFile(
    fileName,
    fs.readFileSync(fileName, "utf8"),
    ts.ScriptTarget.Latest,
    true,
    fileName.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS
  );
}

function clientFiles(): string[] {
  const found: string[] = [];
  const visit = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (/\.tsx?$/.test(entry.name) && !/\.(test|spec)\.tsx?$/.test(entry.name) && !entry.name.endsWith(".d.ts")) {
        found.push(full);
      }
    }
  };
  visit(CLIENT_SRC);
  return found.sort();
}

function resolveImport(from: string, specifier: string): string | "externe" | undefined {
  let base: string;
  if (specifier.startsWith("@/")) base = path.join(CLIENT_SRC, specifier.slice(2));
  else if (specifier.startsWith("@shared/")) base = path.join(SHARED, specifier.slice(8));
  else if (specifier.startsWith(".")) base = path.resolve(path.dirname(from), specifier);
  else return "externe";
  const candidates = [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts"), path.join(base, "index.tsx")];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
      // Feuilles de style, images, JSON : rien à lire.
      return /\.tsx?$/.test(candidate) ? candidate : "externe";
    }
  }
  if (/\.(css|svg|png|jpe?g|webp|json|md)(\?.*)?$/.test(specifier)) return "externe";
  return undefined;
}

type FileFacts = {
  imports: Set<string>;
  procedures: Set<string>;
};

/** Racine et segments de `trpc.a.b.useQuery` → `["a", "b", "useQuery"]`. */
function chainOf(node: ts.PropertyAccessExpression): { root: ts.Expression; segments: string[] } {
  const segments: string[] = [];
  let current: ts.Expression = node;
  while (ts.isPropertyAccessExpression(current)) {
    segments.unshift(current.name.text);
    current = current.expression;
  }
  // `(trpc as any).a.b`
  while (ts.isParenthesizedExpression(current) || ts.isAsExpression(current) || ts.isNonNullExpression(current)) {
    current = current.expression;
  }
  return { root: current, segments };
}

function scanFile(
  fileName: string,
  procedureNames: Set<string>,
  routerNames: Set<string>,
  inconnues: ClientCalls["inconnues"],
  importsPerdus: ClientCalls["importsPerdus"]
): FileFacts {
  const file = parse(fileName);
  const relative = path.relative(ROOT, fileName);
  const facts: FileFacts = { imports: new Set(), procedures: new Set() };

  const addImport = (specifier: string) => {
    const resolved = resolveImport(fileName, specifier);
    if (resolved === undefined) importsPerdus.push({ fichier: relative, import: specifier });
    else if (resolved !== "externe") facts.imports.add(resolved);
  };

  // Noms donnés à `trpc.useUtils()` et au paramètre de `trpc.useQueries(t => …)`.
  const utilsNames = new Set<string>();
  const queriesParams = new Set<string>();
  const collectNames = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer && ts.isCallExpression(node.initializer)) {
      const callee = node.initializer.expression;
      if (ts.isPropertyAccessExpression(callee) && callee.expression.getText(file) === "trpc" && /^use(Utils|Context)$/.test(callee.name.text)) {
        utilsNames.add(node.name.text);
      }
    }
    if (ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) && node.expression.name.text === "useQueries") {
      const callback = node.arguments[0];
      if (callback && (ts.isArrowFunction(callback) || ts.isFunctionExpression(callback))) {
        const parameter = callback.parameters[0];
        if (parameter && ts.isIdentifier(parameter.name)) queriesParams.add(parameter.name.text);
      }
    }
    ts.forEachChild(node, collectNames);
  };
  collectNames(file);

  const longestProcedure = (segments: string[]): { name: string; rest: string[] } | undefined => {
    for (let length = segments.length; length >= 2; length--) {
      const name = segments.slice(0, length).join(".");
      if (procedureNames.has(name)) return { name, rest: segments.slice(length) };
    }
    return undefined;
  };

  const addFromAddress = (text: string) => {
    for (const match of text.matchAll(/\/api\/trpc\/([A-Za-z0-9_.]*)/g)) {
      const target = match[1].replace(/\.$/, "");
      if (!target) continue;
      if (procedureNames.has(target)) facts.procedures.add(target);
      else if (routerNames.has(target)) {
        for (const name of procedureNames) if (name.startsWith(`${target}.`)) facts.procedures.add(name);
      }
    }
  };

  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) {
      if (!node.importClause?.isTypeOnly && ts.isStringLiteral(node.moduleSpecifier)) addImport(node.moduleSpecifier.text);
      return;
    }
    if (ts.isExportDeclaration(node)) {
      if (!node.isTypeOnly && node.moduleSpecifier && ts.isStringLiteral(node.moduleSpecifier)) addImport(node.moduleSpecifier.text);
      return;
    }
    if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
      const argument = node.arguments[0];
      if (argument && (ts.isStringLiteral(argument) || ts.isNoSubstitutionTemplateLiteral(argument))) addImport(argument.text);
    }
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) addFromAddress(node.text);
    else if (ts.isTemplateExpression(node)) {
      addFromAddress(node.head.text + node.templateSpans.map(span => span.literal.text).join(""));
    }
    if (ts.isPropertyAccessExpression(node)) {
      const parent = node.parent;
      const isInner = ts.isPropertyAccessExpression(parent) && parent.expression === node;
      if (!isInner) {
        const { root, segments } = chainOf(node);
        if (ts.isIdentifier(root)) {
          const fromTrpc = root.text === "trpc";
          const fromUtils = utilsNames.has(root.text);
          const fromQueries = queriesParams.has(root.text);
          if (fromTrpc || fromUtils || fromQueries) {
            const found = longestProcedure(segments);
            if (found) {
              if (!fromUtils || UTILS_FETCHING.has(found.rest[0] ?? "")) facts.procedures.add(found.name);
            } else if (fromTrpc && segments.length >= 2 && !/^use[A-Z]|^create|^Provider$/.test(segments[0])) {
              inconnues.push({
                fichier: relative,
                ligne: file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1,
                texte: `trpc.${segments.join(".")}`,
              });
            }
          }
        }
      }
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return facts;
}

/** Rubrique « admin » du plan du site : route → vrai. Fichier absent : aucune. */
function adminRoutesOfPlan(): Set<string> {
  if (!fs.existsSync(PLAN)) return new Set();
  const [header, ...lines] = fs.readFileSync(PLAN, "utf8").split("\n").filter(Boolean);
  const columns = header.split("\t");
  const route = columns.indexOf("route");
  const rubrique = columns.indexOf("rubrique");
  if (route < 0 || rubrique < 0) return new Set();
  return new Set(
    lines.map(line => line.split("\t")).filter(cells => cells[rubrique] === "admin").map(cells => cells[route])
  );
}

/**
 * Lit le client. `procedureNames` : toutes les procédures du serveur
 * (`a.b`, `a.b.c`), pour reconnaître la fin du chemin dans `trpc.a.b.useQuery`.
 */
export function readClientCalls(procedureNames: Iterable<string>): ClientCalls {
  const names = new Set(procedureNames);
  const routers = new Set<string>();
  for (const name of names) {
    const parts = name.split(".");
    for (let length = 1; length < parts.length; length++) routers.add(parts.slice(0, length).join("."));
  }

  const inconnues: ClientCalls["inconnues"] = [];
  const importsPerdus: ClientCalls["importsPerdus"] = [];
  const facts = new Map<string, FileFacts>();
  const factsOf = (fileName: string): FileFacts => {
    let known = facts.get(fileName);
    if (!known) {
      known = scanFile(fileName, names, routers, inconnues, importsPerdus);
      facts.set(fileName, known);
    }
    return known;
  };
  for (const fileName of clientFiles()) factsOf(fileName);

  const closure = (roots: Iterable<string>, stopAt: Set<string> = new Set()): Set<string> => {
    const seen = new Set<string>();
    const queue = [...roots];
    while (queue.length) {
      const current = queue.pop()!;
      if (seen.has(current) || stopAt.has(current)) continue;
      seen.add(current);
      for (const next of factsOf(current).imports) queue.push(next);
    }
    return seen;
  };
  const proceduresOf = (files: Iterable<string>): Set<string> => {
    const found = new Set<string>();
    for (const fileName of files) for (const name of factsOf(fileName).procedures) found.add(name);
    return found;
  };

  // ── App.tsx : nom de composant → fichier ────────────────────────────────
  const app = parse(APP);
  const componentFiles = new Map<string, string>();
  const staticImports = new Map<string, string>();
  const recordLazy = (node: ts.Node) => {
    if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) {
      let target: string | undefined;
      const find = (child: ts.Node) => {
        if (target) return;
        if (ts.isCallExpression(child) && child.expression.kind === ts.SyntaxKind.ImportKeyword) {
          const argument = child.arguments[0];
          if (argument && ts.isStringLiteral(argument)) target = argument.text;
          return;
        }
        ts.forEachChild(child, find);
      };
      find(node.initializer);
      if (target) {
        const resolved = resolveImport(APP, target);
        if (resolved && resolved !== "externe") componentFiles.set(node.name.text, resolved);
      }
    }
    ts.forEachChild(node, recordLazy);
  };
  for (const statement of app.statements) {
    if (ts.isImportDeclaration(statement) && ts.isStringLiteral(statement.moduleSpecifier) && !statement.importClause?.isTypeOnly) {
      const resolved = resolveImport(APP, statement.moduleSpecifier.text);
      if (!resolved || resolved === "externe") continue;
      const clause = statement.importClause;
      const local: string[] = [];
      if (clause?.name) local.push(clause.name.text);
      if (clause?.namedBindings && ts.isNamedImports(clause.namedBindings)) {
        for (const element of clause.namedBindings.elements) local.push(element.name.text);
      }
      for (const name of local) {
        componentFiles.set(name, resolved);
        staticImports.set(name, resolved);
      }
    } else recordLazy(statement);
  }

  // ── Routes : composants affichés par chacune ────────────────────────────
  const declared = new Map<string, DeclaredRoute>();
  for (const route of declaredRoutes(fs.readFileSync(APP, "utf8"))) {
    if (!declared.has(route.path)) declared.set(route.path, route);
  }
  const routeRoots = new Map<string, Set<string>>();
  const usedInRoutes = new Set<string>();
  const visitRoutes = (node: ts.Node) => {
    const opening = ts.isJsxSelfClosingElement(node) ? node : ts.isJsxElement(node) ? node.openingElement : undefined;
    if (opening && ROUTE_TAGS.has(opening.tagName.getText(app))) {
      const pathAttribute = opening.attributes.properties.find(
        (attribute): attribute is ts.JsxAttribute => ts.isJsxAttribute(attribute) && attribute.name.getText(app) === "path"
      );
      const value = pathAttribute?.initializer;
      const literal = value && ts.isJsxExpression(value) ? value.expression : value;
      // Sans `path` : la page introuvable, servie à toute adresse inconnue.
      const routePath = literal && (ts.isStringLiteral(literal) || ts.isNoSubstitutionTemplateLiteral(literal)) ? literal.text : "*";
      // wouter retient la première route déclarée pour un motif donné : une
      // seconde déclaration du même motif n'est jamais affichée.
      if (routeRoots.has(routePath)) return;
      const roots = new Set<string>();
      const collect = (child: ts.Node) => {
        if (ts.isIdentifier(child)) {
          const fileName = componentFiles.get(child.text);
          if (fileName) {
            roots.add(fileName);
            usedInRoutes.add(child.text);
          }
        }
        ts.forEachChild(child, collect);
      };
      collect(node);
      routeRoots.set(routePath, roots);
      return;
    }
    ts.forEachChild(node, visitRoutes);
  };
  visitRoutes(app);

  // ── Habillage commun : ce que App.tsx et main.tsx importent hors pages ──
  // L'en-tête et le pied de page en font partie : ils servent aussi hors des
  // routes (WithLayout), donc sur toutes les pages.
  const pageFiles = new Set<string>();
  for (const [name, fileName] of componentFiles) {
    if (usedInRoutes.has(name) && /[\\/]pages[\\/]/.test(fileName)) pageFiles.add(fileName);
  }
  const shellRoots = [...staticImports.values(), ...factsOf(MAIN).imports].filter(
    fileName => !pageFiles.has(fileName) && fileName !== APP
  );
  const shellFiles = closure(shellRoots, pageFiles);
  shellFiles.add(APP);
  shellFiles.add(MAIN);
  const habillage = proceduresOf(shellFiles);

  // ── Pages ────────────────────────────────────────────────────────────────
  const planAdmin = adminRoutesOfPlan();
  const pages: Page[] = [];
  for (const [routePath, roots] of routeRoots) {
    if (declared.get(routePath)?.redirectTo !== undefined) continue; // ne fait que rediriger
    const procedures = new Set<string>();
    for (const name of proceduresOf(closure(roots, shellFiles))) procedures.add(name);
    const motif = isAdminAddress(routePath)
      ? ("préfixe /admin" as const)
      : planAdmin.has(routePath)
        ? ("rubrique admin du plan du site" as const)
        : undefined;
    pages.push({ route: routePath, classe: motif ? "admin" : "publique", motif, procedures });
  }

  const parFichier = new Map<string, Set<string>>();
  for (const [fileName, known] of facts) {
    if (known.procedures.size) parFichier.set(path.relative(ROOT, fileName), known.procedures);
  }
  return { pages, habillage, parFichier, inconnues, importsPerdus };
}

/** Pour chaque procédure appelée par le client : par quelles pages. */
export function callersByProcedure(calls: ClientCalls): Map<string, Callers> {
  const result = new Map<string, Callers>();
  const entry = (name: string): Callers => {
    let known = result.get(name);
    if (!known) {
      known = { pagesPubliques: [], pagesAdmin: [], habillage: false };
      result.set(name, known);
    }
    return known;
  };
  for (const name of calls.habillage) entry(name).habillage = true;
  for (const page of calls.pages) {
    for (const name of page.procedures) {
      (page.classe === "admin" ? entry(name).pagesAdmin : entry(name).pagesPubliques).push(page.route);
    }
  }
  for (const callers of result.values()) {
    callers.pagesPubliques.sort();
    callers.pagesAdmin.sort();
  }
  return result;
}

export type CallerClass = "admin" | "publiques" | "les deux" | "aucune";

/** « admin » : appelée seulement par des pages d'administration. */
export function callerClass(callers: Callers | undefined): CallerClass {
  if (!callers) return "aucune";
  // L'habillage commun est affiché sur toutes les pages, des deux sortes.
  if (callers.habillage) return "les deux";
  const publique = callers.pagesPubliques.length > 0;
  const admin = callers.pagesAdmin.length > 0;
  if (publique && admin) return "les deux";
  if (publique) return "publiques";
  if (admin) return "admin";
  return "aucune";
}
