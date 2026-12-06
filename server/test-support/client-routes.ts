/**
 * Lecture statique des routes et des adresses du client (lot E0).
 *
 * Deux questions, posées au code source sans le lancer :
 *
 *   - quelles routes `client/src/App.tsx` déclare-t-il, dans quel ordre, et
 *     lesquelles ne font que rediriger (`SimpleRedirect`) ?
 *   - quelles adresses internes un fichier écrit-il en dur ?
 *
 * La lecture passe par l'analyseur de TypeScript, pas par des expressions
 * régulières : une route ou une entrée de menu mise en commentaire n'est
 * donc pas comptée.
 *
 * Utilisé par server/liens-internes.test.ts.
 */
import ts from "typescript";

export type DeclaredRoute = {
  /** Motif de wouter, par exemple `/plantes/:id`. */
  path: string;
  /** Cible de `<SimpleRedirect to="…">` si la route ne fait que rediriger. */
  redirectTo?: string;
  /** Composant de page servi (lot E) ; absent pour une redirection. */
  component?: string;
  /** Vrai si la route ajoute l'en-tête et le pied de page communs (`LazyRoute` ou `WithLayout`). */
  layout: boolean;
  line: number;
};

export type HardCodedAddress = { address: string; line: number };

export type Resolution =
  | { ok: true; route: DeclaredRoute; via: string[] }
  | { ok: false; reason: string; via: string[] };

const ROUTE_TAGS = new Set(["Route", "LazyRoute", "LazyRouteRaw"]);

function parse(fileName: string, source: string): ts.SourceFile {
  return ts.createSourceFile(fileName, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
}

function lineOf(file: ts.SourceFile, node: ts.Node): number {
  return file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
}

function stringAttribute(element: ts.JsxOpeningLikeElement, name: string): string | undefined {
  for (const attribute of element.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== name || !attribute.initializer) continue;
    const value = ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : attribute.initializer;
    if (value && (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value))) return value.text;
  }
  return undefined;
}

/** Première cible `<SimpleRedirect to="…">` trouvée sous un nœud. */
function redirectTargetUnder(node: ts.Node): string | undefined {
  let found: string | undefined;
  const visit = (child: ts.Node) => {
    if (found !== undefined) return;
    if ((ts.isJsxSelfClosingElement(child) || ts.isJsxOpeningElement(child)) && child.tagName.getText() === "SimpleRedirect") {
      found = stringAttribute(child, "to");
      return;
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** Balises qui entourent la page sans être la page. */
const WRAPPERS = new Set(["WithLayout", "Suspense", "PageLoader", "SimpleRedirect"]);

/** Nom du composant de page servi par une route : `component={X}`, ou la première balise qui n'est pas un habillage. */
function pageComponentOf(node: ts.Node, opening: ts.JsxOpeningLikeElement): string | undefined {
  for (const attribute of opening.attributes.properties) {
    if (!ts.isJsxAttribute(attribute) || attribute.name.getText() !== "component" || !attribute.initializer) continue;
    const value = ts.isJsxExpression(attribute.initializer) ? attribute.initializer.expression : undefined;
    if (value && ts.isIdentifier(value)) return value.text;
  }
  let found: string | undefined;
  const visit = (child: ts.Node) => {
    if (found !== undefined) return;
    if (child !== opening && (ts.isJsxSelfClosingElement(child) || ts.isJsxOpeningElement(child))) {
      const tag = child.tagName.getText();
      if (/^[A-Z]/.test(tag) && !WRAPPERS.has(tag)) {
        found = tag;
        return;
      }
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** Vrai si un `<WithLayout>` figure sous le nœud. */
function hasLayoutUnder(node: ts.Node): boolean {
  let found = false;
  const visit = (child: ts.Node) => {
    if (found) return;
    if ((ts.isJsxSelfClosingElement(child) || ts.isJsxOpeningElement(child)) && child.tagName.getText() === "WithLayout") {
      found = true;
      return;
    }
    ts.forEachChild(child, visit);
  };
  visit(node);
  return found;
}

/** Routes déclarées, dans l'ordre du fichier (wouter prend la première qui correspond). */
export function declaredRoutes(appSource: string): DeclaredRoute[] {
  const file = parse("App.tsx", appSource);
  const routes: DeclaredRoute[] = [];
  const visit = (node: ts.Node) => {
    const opening = ts.isJsxSelfClosingElement(node) ? node : ts.isJsxElement(node) ? node.openingElement : undefined;
    if (opening && ROUTE_TAGS.has(opening.tagName.getText())) {
      const routePath = stringAttribute(opening, "path");
      // Sans `path` : la route de repli (page introuvable), pas une adresse.
      if (routePath !== undefined) {
        const redirectTo = redirectTargetUnder(node);
        routes.push({
          path: routePath,
          redirectTo,
          component: redirectTo === undefined ? pageComponentOf(node, opening) : undefined,
          layout: opening.tagName.getText() === "LazyRoute" || hasLayoutUnder(node),
          line: lineOf(file, node),
        });
      }
      return;
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return routes;
}

/** Retire `?…` et `#…`, et la barre finale. */
export function pathOf(address: string): string {
  const bare = address.split(/[?#]/, 1)[0] ?? "";
  return bare.length > 1 ? bare.replace(/\/+$/, "") : bare;
}

function routeRegExp(pattern: string): RegExp {
  const body = pathOf(pattern)
    .split("/")
    .map(segment => (segment.startsWith(":") ? "[^/]+" : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")))
    .join("/");
  return new RegExp(`^${body || "/"}$`);
}

/** Première route qui correspond à une adresse (celle que wouter retient), sans suivre de redirection. */
export function firstRouteFor(address: string, routes: DeclaredRoute[]): DeclaredRoute | undefined {
  const current = pathOf(address);
  return routes.find(candidate => routeRegExp(candidate.path).test(current));
}

/**
 * Suit une adresse jusqu'à la page qu'elle affiche : première route qui
 * correspond, puis ses redirections. Échec si aucune route ne correspond, si
 * une redirection mène à une adresse sans route, ou si elle tourne en rond.
 */
export function resolveAddress(address: string, routes: DeclaredRoute[]): Resolution {
  const via: string[] = [];
  let current = pathOf(address);
  for (let hop = 0; hop < 6; hop++) {
    const route = firstRouteFor(current, routes);
    if (!route) {
      return { ok: false, via, reason: via.length ? `redirigée vers ${current}, qui n'a pas de route` : "aucune route" };
    }
    if (route.path === "/404") return { ok: false, via, reason: "route de la page introuvable" };
    if (route.redirectTo === undefined) return { ok: true, route, via };
    via.push(route.redirectTo);
    current = pathOf(route.redirectTo);
  }
  return { ok: false, via, reason: "redirections en boucle" };
}

/** Valeur qui remplace `${…}` dans une adresse composée. */
const PLACEHOLDER = "x";

/**
 * Adresses internes écrites en dur : toute chaîne qui commence par « / »
 * suivi d'un segment (ou « / » seul). Dans une adresse composée
 * (`/molecules?search=${nom}`), chaque partie variable vaut un segment
 * quelconque. Les commentaires ne sont pas lus.
 */
export function hardCodedAddresses(fileName: string, source: string): HardCodedAddress[] {
  const file = parse(fileName, source);
  const found: HardCodedAddress[] = [];
  const keep = (text: string, node: ts.Node) => {
    if (!/^\/($|[A-Za-z0-9_:-])/.test(text)) return;
    // Adresses du serveur, pas des pages.
    if (/^\/(api|files|healthz)(\/|$)/.test(text)) return;
    found.push({ address: text, line: lineOf(file, node) });
  };
  const visit = (node: ts.Node) => {
    if (ts.isImportDeclaration(node)) return;
    if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) keep(node.text, node);
    else if (ts.isTemplateExpression(node)) {
      keep(node.head.text + node.templateSpans.map(span => PLACEHOLDER + span.literal.text).join(""), node);
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}
