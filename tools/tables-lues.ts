/**
 * Lot N1, étape 0 : pour chaque table du schéma du dépôt, les fichiers de
 * main qui la lisent, qui l'écrivent, ou qui ne font que la nommer.
 *
 *   pnpm exec tsx tools/tables-lues.ts           réécrit docs/donnees/tables-lues-par-main.tsv
 *   pnpm exec tsx tools/tables-lues.ts --verifier n'écrit rien ; échoue s'il diffère
 *
 * Lecture : SQL écrit (FROM, JOIN) ou Drizzle (.from(x), …Join(x), db.query.x, meilleuresLignes(db, x)).
 * Écriture : INSERT, UPDATE, DELETE, REPLACE (SQL ou Drizzle).
 * « Nommée » : le nom entre guillemets ailleurs (liste de tables, nom passé à
 * une fonction) : un nom de table calculé (`FROM \`${table}\``) n'est vu que là.
 * Fichiers lus : server/ (sans tests ni server/test-support), shared/,
 * deploy/, tools/. Les tests (…test.ts, …cas.ts, server/test-support/) ne
 * comptent pas. Aucune base n'est lue.
 *
 * Lot N5a : le même passage écrit deploy/nettoyage/n5/n5-tables-non-lues.tsv, les tables qui n'ont
 * ni export Drizzle ni lecture dans server/, avec la façon dont c'est établi. Ce fichier est dans
 * deploy/, donc dans l'image : deploy/nettoyage/n5-tables-non-lues.mjs le lit depuis le Shell.
 */
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
// @ts-expect-error — module .mjs sans déclarations de types
import { tablesDuDepot, fichiersDeSchema } from "../deploy/nettoyage/schema-sql.mjs";

const racine = path.resolve(import.meta.dirname, "..");
export const FICHIER = "docs/donnees/tables-lues-par-main.tsv";
export const FICHIER_N5 = "deploy/nettoyage/n5/n5-tables-non-lues.tsv";
const DOSSIERS = ["server", "shared", "deploy", "tools"];

function fichiers(dossier: string): string[] {
  const out: string[] = [];
  const visiter = (d: string) => {
    for (const nom of readdirSync(d)) {
      const p = path.join(d, nom);
      if (nom === "node_modules" || nom.startsWith(".")) continue;
      if (statSync(p).isDirectory()) visiter(p);
      else if (/\.(ts|tsx|mjs|js|cjs)$/.test(nom)) out.push(p);
    }
  };
  visiter(path.join(racine, dossier));
  return out;
}

/** export Drizzle → nom de table. */
function exportsDrizzle(): Map<string, string> {
  const m = new Map<string, string>();
  const dossier = path.join(racine, "drizzle");
  const sources = [path.join(dossier, "schema.ts"), ...readdirSync(path.join(dossier, "schema-modules")).map(f => path.join(dossier, "schema-modules", f))];
  for (const f of sources) {
    for (const x of readFileSync(f, "utf8").matchAll(/export const (\w+)\s*=\s*mysqlTable\(\s*["'`]([^"'`]+)["'`]/g)) m.set(x[1], x[2]);
  }
  return m;
}

const echapper = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function fabriquer(): string {
  const tables: Map<string, unknown> = tablesDuDepot(racine);
  const migrations = (fichiersDeSchema(racine) as string[]).slice(1);
  const dansMigration = new Map<string, string>();
  for (const f of migrations) {
    for (const x of readFileSync(path.join(racine, f), "utf8").matchAll(/CREATE TABLE IF NOT EXISTS `([^`]+)`/g)) dansMigration.set(x[1], path.basename(f));
  }
  const drizzle = exportsDrizzle();
  const exportDe = new Map<string, string>();
  for (const [id, t] of drizzle) if (!exportDe.has(t)) exportDe.set(t, id);

  const lit = new Map<string, Set<string>>();
  const ecrit = new Map<string, Set<string>>();
  const nomme = new Map<string, Set<string>>();
  const noter = (m: Map<string, Set<string>>, t: string, f: string) => m.set(t, (m.get(t) ?? new Set()).add(f));
  const noms = [...tables.keys()];

  for (const dossier of DOSSIERS) {
    for (const f of fichiers(dossier)) {
      const rel = path.relative(racine, f);
      if (rel === "tools/tables-lues.ts" || rel.startsWith("deploy/test-db/") || rel.startsWith("deploy/schema/")) continue;
      const texte = readFileSync(f, "utf8");
      const estTest = /\.(test|cas)\.(ts|tsx|mjs)$/.test(rel) || rel.startsWith("server/test-support/");
      // Identifiants Drizzle importés du schéma.
      const importes = new Set<string>();
      for (const x of texte.matchAll(/import\s*(?:type\s*)?\{([^}]*)\}\s*from\s*["'][^"']*drizzle\/schema[^"']*["']/g)) {
        for (const nom of x[1].split(",")) {
          const [orig, alias] = nom.trim().split(/\s+as\s+/);
          if (orig && drizzle.has(orig)) importes.add(`${alias ?? orig}\u0000${orig}`);
        }
      }
      // Espace de noms : import * as schema from "…drizzle/schema".
      for (const x of texte.matchAll(/import\s*\*\s*as\s+(\w+)\s*from\s*["'][^"']*drizzle\/schema[^"']*["']/g)) {
        for (const id of drizzle.keys()) if (texte.includes(`${x[1]}.${id}`)) importes.add(`${x[1]}.${id}\u0000${id}`);
      }
      for (const t of noms) {
        if (!texte.includes(t) && ![...importes].some(x => drizzle.get(x.split("\u0000")[1]) === t)) continue;
        const n = echapper(t);
        let l = new RegExp(`(?<!DELETE\\s)\\b(FROM|JOIN)\\s+\`?${n}\`?(?![\\w-])`, "i").test(texte);
        let e = new RegExp(`\\b(INSERT\\s+(IGNORE\\s+)?INTO|REPLACE\\s+INTO|UPDATE|DELETE\\s+FROM)\\s+\`?${n}\`?(?![\\w-])`, "i").test(texte);
        for (const x of importes) {
          const [local, orig] = x.split("\u0000");
          if (drizzle.get(orig) !== t) continue;
          const id = echapper(local);
          if (new RegExp(`(\\.from|Join)\\(\\s*${id}\\b|\\bmeilleuresLignes\\(\\w+,\\s*${id}\\b|\\.query\\.${id}\\b`).test(texte)) l = true;
          if (new RegExp(`\\.(insert|update|delete)\\(\\s*${id}\\b`).test(texte)) e = true;
        }
        const nommee = new RegExp(`["'\`]${n}["'\`]`).test(texte);
        if (estTest) continue;
        if (l) noter(lit, t, rel);
        if (e) noter(ecrit, t, rel);
        if (!l && !e && nommee) noter(nomme, t, rel);
      }
    }
  }

  const liste = (s?: Set<string>) => [...(s ?? [])].sort().join(", ");
  const lignes = [["table", "origine", "export_drizzle", "lue", "nb_fichiers_qui_lisent", "fichiers_qui_lisent", "fichiers_qui_ecrivent", "fichiers_qui_la_nomment"].join("\t")];
  for (const t of noms.sort()) {
    const lue = (lit.get(t)?.size ?? 0) > 0 ? "oui" : (nomme.get(t)?.size ?? 0) > 0 ? "nommée" : "non";
    lignes.push([t, dansMigration.get(t) ?? "schéma du 14.11", exportDe.get(t) ?? "", lue, String(lit.get(t)?.size ?? 0), liste(lit.get(t)), liste(ecrit.get(t)), liste(nomme.get(t))].join("\t"));
  }
  return lignes.join("\n") + "\n";
}

/**
 * Lot N5a, partie F : d'après le tableau de `fabriquer()`, les tables qui n'ont ni export Drizzle
 * (drizzle/schema.ts, drizzle/schema-modules/) ni lecture SQL dans server/ (FROM, JOIN, ou Drizzle),
 * tests exclus. La colonne « établi » dit comment, et ce que d'autres fichiers en font.
 */
export function tablesNonLues(tableau: string): string {
  const [, ...corps] = tableau.trim().split("\n");
  const sortie = [["table", "origine", "etabli"].join("\t")];
  for (const l of corps) {
    const [table, origine, exportDrizzle, , , lisent, ecrivent, nomment] = l.split("\t");
    const dans = (champ: string | undefined, prefixe: string) => (champ ? champ.split(", ").filter(f => f.startsWith(prefixe)) : []);
    const ailleurs = (champ: string | undefined) => (champ ? champ.split(", ").filter(f => !f.startsWith("server/")) : []);
    if (exportDrizzle || dans(lisent, "server/").length) continue;
    const phrases = ["aucun export mysqlTable dans drizzle/", "aucun FROM, JOIN ni lecture Drizzle dans server/ (hors tests)"];
    if (dans(nomment, "server/").length) phrases.push(`nom écrit entre guillemets dans ${dans(nomment, "server/").join(", ")} (nom de table calculé possible : à vérifier)`);
    if (dans(ecrivent, "server/").length) phrases.push(`écrite par ${dans(ecrivent, "server/").join(", ")}`);
    if (ailleurs(lisent).length) phrases.push(`lue hors de server/ : ${ailleurs(lisent).join(", ")}`);
    if (ailleurs(ecrivent).length) phrases.push(`écrite hors de server/ : ${ailleurs(ecrivent).join(", ")}`);
    if (ailleurs(nomment).length) phrases.push(`nommée hors de server/ : ${ailleurs(nomment).join(", ")}`);
    sortie.push([table, origine, phrases.join(" ; ")].join("\t"));
  }
  return sortie.join("\n") + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fichier = path.join(racine, FICHIER);
  const texte = fabriquer();
  const nonLues = tablesNonLues(texte);
  if (process.argv.includes("--verifier")) {
    let a = true;
    for (const [f, t] of [
      [FICHIER, texte],
      [FICHIER_N5, nonLues],
    ]) {
      if (readFileSync(path.join(racine, f), "utf8") !== t) {
        console.error(`${f} n'est pas à jour : relancer « pnpm exec tsx tools/tables-lues.ts ».`);
        a = false;
      }
    }
    if (!a) process.exit(1);
    console.log(`${FICHIER} et ${FICHIER_N5} sont à jour.`);
  } else {
    writeFileSync(fichier, texte);
    writeFileSync(path.join(racine, FICHIER_N5), nonLues);
    console.log(`${FICHIER_N5} : ${nonLues.trim().split("\n").length - 1} tables sans export Drizzle ni lecture dans server/.`);
    const lignes = texte.trim().split("\n").slice(1).map(l => l.split("\t"));
    const compte = (v: string) => lignes.filter(l => l[3] === v).length;
    console.log(`${FICHIER} : ${lignes.length} tables ; lues ${compte("oui")}, seulement nommées ${compte("nommée")}, jamais lues ${compte("non")}.`);
  }
}
