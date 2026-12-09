/**
 * Réserve une liste de procédures à l'administration (lot D0).
 *
 *   pnpm exec tsx tools/reserver-procedures.ts                      # contrôle : combien de procédures retrouvées
 *   pnpm exec tsx tools/reserver-procedures.ts <liste.txt>           # dit ce qui changerait, n'écrit rien
 *   pnpm exec tsx tools/reserver-procedures.ts <liste.txt> --ecrire  # écrit
 *
 * `<liste.txt>` : un chemin de procédure par ligne (`routeur.procedure`).
 * Chaque procédure est retrouvée dans son fichier source en suivant
 * `appRouter` (server/routers.ts) : `router({…})`, `mergeRouters`, imports.
 * Sa racine `publicProcedure` ou `protectedProcedure` devient
 * `adminProcedure`, et l'import est complété. Rien d'autre n'est touché.
 *
 * Le test server/acces-reserve.test.ts dit quelles procédures réserver.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";

const ROOT = path.resolve(import.meta.dirname, "..");
const files = new Map<string, ts.SourceFile>();
const sf = (f: string) => {
  let s = files.get(f);
  if (!s) { s = ts.createSourceFile(f, fs.readFileSync(f, "utf8"), ts.ScriptTarget.Latest, true, ts.ScriptKind.TS); files.set(f, s); }
  return s;
};
const resolveModule = (from: string, spec: string): string | undefined => {
  if (!spec.startsWith(".")) return undefined;
  const base = path.resolve(path.dirname(from), spec);
  for (const c of [`${base}.ts`, path.join(base, "index.ts"), base]) if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  return undefined;
};
type Found = { file: string; node: ts.Expression };
const procedures = new Map<string, Found>();
const problems: string[] = [];

function findDeclaration(file: string, name: string, seen = new Set<string>()): { file: string; expr: ts.Expression } | undefined {
  const key = `${file}#${name}`;
  if (seen.has(key)) return undefined;
  seen.add(key);
  const source = sf(file);
  for (const st of source.statements) {
    if (ts.isVariableStatement(st)) {
      for (const d of st.declarationList.declarations) {
        if (ts.isIdentifier(d.name) && d.name.text === name && d.initializer) return { file, expr: d.initializer };
      }
    }
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && st.importClause) {
      const target = resolveModule(file, st.moduleSpecifier.text);
      const nb = st.importClause.namedBindings;
      if (nb && ts.isNamedImports(nb)) {
        for (const el of nb.elements) {
          if (el.name.text === name) {
            if (!target) return undefined;
            return findDeclaration(target, (el.propertyName ?? el.name).text, seen);
          }
        }
      }
      if (st.importClause.name?.text === name && target) {
        // import par défaut
        for (const s2 of sf(target).statements) if (ts.isExportAssignment(s2)) return { file: target, expr: s2.expression };
      }
    }
    if (ts.isExportDeclaration(st) && st.moduleSpecifier && ts.isStringLiteral(st.moduleSpecifier)) {
      const target = resolveModule(file, st.moduleSpecifier.text);
      if (!target) continue;
      if (!st.exportClause) { const r = findDeclaration(target, name, seen); if (r) return r; }
      else if (ts.isNamedExports(st.exportClause)) {
        for (const el of st.exportClause.elements) if (el.name.text === name) return findDeclaration(target, (el.propertyName ?? el.name).text, seen);
      }
    }
  }
  return undefined;
}

function leftmost(expr: ts.Expression): ts.Expression {
  let cur = expr;
  for (;;) {
    if (ts.isCallExpression(cur)) cur = cur.expression;
    else if (ts.isPropertyAccessExpression(cur)) cur = cur.expression;
    else if (ts.isParenthesizedExpression(cur) || ts.isAsExpression(cur) || ts.isNonNullExpression(cur)) cur = cur.expression;
    else return cur;
  }
}
const calleeName = (e: ts.CallExpression) => ts.isIdentifier(e.expression) ? e.expression.text : ts.isPropertyAccessExpression(e.expression) ? e.expression.name.text : "";

function walk(file: string, expr: ts.Expression, prefix: string, depth = 0): void {
  if (depth > 12) { problems.push(`profondeur : ${prefix}`); return; }
  while (ts.isParenthesizedExpression(expr) || ts.isAsExpression(expr)) expr = expr.expression;
  if (ts.isIdentifier(expr)) {
    const d = findDeclaration(file, expr.text);
    if (!d) { problems.push(`introuvable : ${expr.text} (${path.relative(ROOT, file)}) pour ${prefix}`); return; }
    return walk(d.file, d.expr, prefix, depth + 1);
  }
  if (ts.isCallExpression(expr)) {
    const name = calleeName(expr);
    if (name === "mergeRouters") { for (const a of expr.arguments) walk(file, a, prefix, depth + 1); return; }
    if (name === "router" || name === "createTRPCRouter") {
      const arg = expr.arguments[0];
      if (arg && ts.isObjectLiteralExpression(arg)) return walkObject(file, arg, prefix, depth);
      if (arg) return walk(file, arg, prefix, depth + 1);
    }
    // sinon : une procédure
    const key = prefix.replace(/\.$/, "");
    procedures.set(key, { file, node: expr });
    return;
  }
  if (ts.isObjectLiteralExpression(expr)) return walkObject(file, expr, prefix, depth);
  problems.push(`forme inconnue pour ${prefix} : ${ts.SyntaxKind[expr.kind]} (${path.relative(ROOT, file)})`);
}
function walkObject(file: string, obj: ts.ObjectLiteralExpression, prefix: string, depth: number): void {
  for (const p of obj.properties) {
    if (ts.isPropertyAssignment(p)) {
      const n = ts.isIdentifier(p.name) || ts.isStringLiteral(p.name) ? p.name.text : p.name.getText();
      walk(file, p.initializer, `${prefix}${n}.`, depth + 1);
    } else if (ts.isShorthandPropertyAssignment(p)) {
      walk(file, p.name, `${prefix}${p.name.text}.`, depth + 1);
    } else if (ts.isSpreadAssignment(p)) {
      let e = p.expression;
      while (ts.isPropertyAccessExpression(e)) e = e.expression; // x._def.record
      walk(file, e, prefix, depth + 1);
    } else problems.push(`propriété inconnue sous ${prefix}`);
  }
}

const routersFile = path.join(ROOT, "server/routers.ts");
const app = findDeclaration(routersFile, "appRouter");
if (!app) throw new Error("appRouter introuvable");
walk(app.file, app.expr, "");

const [listFile, mode] = process.argv.slice(2);
if (!listFile) {
  console.log(`${procedures.size} procédures résolues ; ${problems.length} problèmes`);
  for (const p of problems.slice(0, 40)) console.log("  " + p);
  process.exit(0);
}
const targets = fs.readFileSync(listFile, "utf8").split("\n").map(l => l.trim()).filter(Boolean);
type Edit = { start: number; end: number; text: string };
const edits = new Map<string, Edit[]>();
const report: string[] = [];
for (const name of targets) {
  const found = procedures.get(name);
  if (!found) { report.push(`NON RÉSOLUE ${name}`); continue; }
  const left = leftmost(found.node);
  if (!ts.isIdentifier(left)) { report.push(`RACINE INCONNUE ${name}`); continue; }
  if (left.text === "adminProcedure") { report.push(`déjà admin ${name}`); continue; }
  if (left.text !== "publicProcedure" && left.text !== "protectedProcedure") { report.push(`RACINE ${left.text} ${name} (${path.relative(ROOT, found.file)})`); continue; }
  const source = sf(found.file);
  const list = edits.get(found.file) ?? [];
  if (!list.some(e => e.start === left.getStart(source))) list.push({ start: left.getStart(source), end: left.getEnd(), text: "adminProcedure" });
  edits.set(found.file, list);
}
for (const [file, list] of edits) {
  const source = sf(file);
  let text = source.text;
  // import de adminProcedure
  let hasAdmin = false; let trpcImport: ts.ImportDeclaration | undefined;
  for (const st of source.statements) {
    if (ts.isImportDeclaration(st) && ts.isStringLiteral(st.moduleSpecifier) && /_core\/trpc$/.test(st.moduleSpecifier.text)) {
      const nb = st.importClause?.namedBindings;
      if (nb && ts.isNamedImports(nb)) { trpcImport = trpcImport ?? st; if (nb.elements.some(e => e.name.text === "adminProcedure")) hasAdmin = true; }
    }
  }
  if (!hasAdmin) {
    if (!trpcImport) { report.push(`PAS D'IMPORT _core/trpc dans ${path.relative(ROOT, file)}`); continue; }
    const nb = trpcImport.importClause!.namedBindings as ts.NamedImports;
    const last = nb.elements[nb.elements.length - 1];
    list.push({ start: last.getEnd(), end: last.getEnd(), text: ", adminProcedure" });
  }
  list.sort((a, b) => b.start - a.start);
  for (const e of list) text = text.slice(0, e.start) + e.text + text.slice(e.end);
  if (mode === "--ecrire") fs.writeFileSync(file, text);
}
console.log(`${targets.length} cibles, ${[...edits.values()].reduce((n, l) => n + l.length, 0)} modifications dans ${edits.size} fichiers`);
for (const r of report) console.log("  " + r);
