/**
 * Test de fumée de l'API (lot B, étape 1).
 *
 * Appelle CHAQUE procédure publique de lecture sans argument, sans connexion
 * (d'abord sans rien, puis avec `{}` si la validation refuse : beaucoup de
 * procédures prennent un objet dont tous les champs sont facultatifs),
 * sur la base de test (schéma réel + lignes synthétiques, voir
 * deploy/test-db/load.mjs), et échoue sur :
 *   - toute erreur serveur (exception, INTERNAL_SERVER_ERROR, délai dépassé) ;
 *   - toute procédure déclarée publique qui exige une connexion ;
 *   - toute liste coupée par GROUP_CONCAT (avertissement 1260) ;
 *   - toute requête refusée par la base (table ou colonne inconnue, syntaxe…),
 *     même quand le code avale l'erreur et renvoie une liste vide : le
 *     compteur d'erreurs du serveur MySQL est relevé après chaque appel.
 *
 * Ne sont pas des échecs : « argument requis » (BAD_REQUEST de validation) et
 * les procédures réservées (meta.access), qui ne sont pas appelées.
 *
 * Le réseau sortant est coupé (fetch rejeté) : le test ne dépend d'aucun
 * service externe. Une procédure qui échoue pour cette seule raison est
 * rangée à part (« appel externe »), sans faire échouer le test.
 *
 * Le compteur d'erreurs MySQL est global au serveur : pour attribuer une
 * erreur à la bonne procédure, ce test doit être seul à interroger la base
 * pendant qu'il tourne (`pnpm test:smoke` lance les fichiers l'un après
 * l'autre ; l'intégration continue lui donne son propre MySQL).
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import fs from "node:fs";
import path from "node:path";
import mysql from "mysql2/promise";
import { NETWORK_CUT, callProcedure, publicQueries } from "./test-support/appel-procedures";

/**
 * Erreurs MySQL qui signalent une requête refusée ou abîmée. Tout ce que le
 * serveur compte dans performance_schema est relevé ; cette liste écarte
 * seulement le bruit sans rapport avec une requête de lecture fautive.
 */
const IGNORED_SQL_ERRORS = new Set<number>([
  1287, // syntaxe dépréciée (avertissement)
  3090, // sql_mode déprécié (avertissement)
  1681, // largeur d'entier dépréciée (avertissement)
  // Connexions coupées ou refermées : bruit de réseau, pas une requête fautive.
  1158, 1159, 1160, 1161, 1152, 1184,
]);

/**
 * Procédures que le client appelle en lecture, hors écrans d'administration :
 * `trpc.a.b.useQuery(` dans client/src, sauf les chemins contenant « admin ».
 */
function calledFromPublicPages(): Set<string> {
  const root = path.resolve(import.meta.dirname, "..", "client", "src");
  const found = new Set<string>();
  const visit = (dir: string) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) visit(full);
      else if (/\.tsx?$/.test(entry.name) && !/admin/i.test(path.relative(root, full))) {
        const text = fs.readFileSync(full, "utf8");
        for (const m of text.matchAll(
          /\b(?:trpc|utils|trpcUtils)\.([A-Za-z0-9_]+(?:\.[A-Za-z0-9_]+)+)\.(?:useQuery|useInfiniteQuery|useSuspenseQuery|fetch|prefetch|ensureData)\b/g
        )) {
          found.add(m[1]);
        }
      }
    }
  };
  visit(root);
  return found;
}

describe("API : procédures publiques de lecture, sans argument", () => {
  let monitor: mysql.Connection;

  async function sqlErrorCounts(): Promise<Map<number, { name: string; count: number }>> {
    const [rows] = await monitor.query(
      `SELECT ERROR_NUMBER AS num, ERROR_NAME AS name, SUM_ERROR_RAISED AS raised
         FROM performance_schema.events_errors_summary_global_by_error
        WHERE SUM_ERROR_RAISED > 0`
    );
    return new Map(
      (rows as { num: number; name: string; raised: number }[]).map(r => [
        r.num,
        { name: r.name, count: Number(r.raised) },
      ])
    );
  }

  beforeAll(async () => {
    const url = process.env.DATABASE_URL;
    if (!url) throw new Error("DATABASE_URL manquant : ce test demande la base de test.");
    const dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
    if (!/_test$/.test(dbName)) {
      throw new Error(`Refus : « ${dbName} » n'est pas une base de test (nom en « _test »).`);
    }
    vi.stubGlobal("fetch", async () => {
      throw new Error(NETWORK_CUT);
    });
    // Connexion à part, hors pool : elle ne sert qu'à lire les compteurs.
    monitor = await mysql.createConnection(url);
  });

  afterAll(async () => {
    vi.unstubAllGlobals();
    await monitor?.end();
  });

  it(
    "aucune erreur serveur, aucune requête refusée par la base",
    async () => {
      const names = publicQueries();
      expect(names.length).toBeGreaterThan(500);

      const publicPages = calledFromPublicPages();
      const tally = { ok: 0, absent: 0, argument: 0, externe: 0, echec: 0 };
      let withArgument = 0;
      /** Échecs qui font échouer le test. */
      const failures: string[] = [];
      /** Échecs avec argument inventé, hors pages publiques : signalés seulement. */
      const reported: string[] = [];
      const external: string[] = [];
      const unsynthesized: string[] = [];
      let before = await sqlErrorCounts();

      for (const name of names) {
        const outcome = await callProcedure(name);
        const after = await sqlErrorCounts();
        const sqlErrors: string[] = [];
        for (const [num, { name: errName, count }] of after) {
          const delta = count - (before.get(num)?.count ?? 0);
          if (delta > 0 && !IGNORED_SQL_ERRORS.has(num)) sqlErrors.push(`${num} ${errName} ×${delta}`);
        }
        before = after;
        if (outcome.withArgument) withArgument++;

        const detail =
          outcome.kind === "echec"
            ? outcome.detail
            : sqlErrors.length
              ? `erreur ou avertissement SQL avalé (${sqlErrors.join(", ")})`
              : null;
        if (detail) {
          tally.echec++;
          // Sans argument, tout échec compte. Avec un argument inventé, seules
          // les procédures qu'une page publique appelle font échouer le test.
          const blocking = !outcome.withArgument || publicPages.has(name);
          (blocking ? failures : reported).push(
            `${name}${outcome.withArgument ? " (argument minimal)" : ""} : ${detail}`
          );
        } else {
          tally[outcome.kind]++;
          if (outcome.kind === "externe") external.push(name);
          if (outcome.kind === "argument") unsynthesized.push(name);
        }
      }

      console.log(
        `[fumée] ${names.length} procédures publiques de lecture : ${tally.ok} sans erreur ` +
          `(${withArgument} appelées avec un argument minimal), ${tally.absent} « introuvable », ` +
          `${tally.argument} sans argument valide trouvé, ${tally.externe} bloquées par la coupure réseau, ` +
          `${tally.echec} en échec (${failures.length} bloquants, ${reported.length} hors pages publiques).`
      );
      if (external.length) console.log(`[fumée] appel externe : ${external.join(", ")}`);
      if (unsynthesized.length) console.log(`[fumée] sans argument valide : ${unsynthesized.join(", ")}`);
      if (reported.length) console.log(`[fumée] hors pages publiques, à corriger :\n${reported.join("\n")}`);

      expect(failures, `\n${failures.join("\n")}\n`).toEqual([]);
    },
    30 * 60_000
  );
});
