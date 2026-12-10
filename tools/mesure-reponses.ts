/**
 * Poids des réponses des procédures publiques de lecture (lot P).
 *
 *   TEST_DB_ECHELLE=reelle pnpm test:db:load    # base de test à l'échelle
 *   pnpm mesure:reponses                        # écrit docs/perf/reponses-publiques.tsv
 *
 * Chaque procédure publique de lecture est appelée sans session, et pesée en
 * octets dans le format du fil (server/test-support/poids-des-reponses.ts) :
 * sans argument ou avec le plus petit argument valide, puis, si elle est
 * paginée, avec la plus grande limite qu'elle accepte.
 *
 * Une ligne par appel : argument, résultat, octets, nombre de lignes
 * (longueur de la liste renvoyée), pages qui appellent la procédure (lecture
 * statique du client, server/test-support/appels-client.ts).
 *
 * Sur une copie de la vraie base (nom en « _test », sans la recharger) :
 *   pnpm mesure:reponses --sortie /tmp/reponses-copie.tsv
 *
 * Options : --sortie <fichier> ; --seuil <octets> (2 Mo par défaut) ;
 * --verifier : code de sortie 1 si une réponse dépasse le seuil.
 * Rien n'est écrit dans la base ; seules des lectures sont appelées.
 */
import fs from "node:fs";
import path from "node:path";
import { allProcedures } from "../server/test-support/appel-procedures";
import { callerClass, callersByProcedure, readClientCalls } from "../server/test-support/appels-client";
import { megabytes, moleculeCount, RESPONSE_LIMIT_BYTES, SCALE_MIN_MOLECULES, weighPublicQueries } from "../server/test-support/poids-des-reponses";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const TARGET = path.resolve(option("--sortie") ?? path.join(ROOT, "docs", "perf", "reponses-publiques.tsv"));
const LIMIT = Number(option("--seuil")) || RESPONSE_LIMIT_BYTES;
const CHECK = args.includes("--verifier");

const COLUMNS = ["procedure", "argument", "resultat", "octets", "lignes", "appelee_par", "pages_publiques", "pages_admin"] as const;
const OUTCOME_LABEL = {
  ok: "réponse lue",
  absent: "ligne introuvable",
  argument: "aucun argument valide trouvé",
  externe: "source externe coupée",
  echec: "échec",
} as const;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant : cette mesure demande une base de test.");
  const dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) throw new Error(`Refus : « ${dbName} » n'est pas une base de test (nom en « _test »).`);

  const molecules = await moleculeCount();
  if (molecules < SCALE_MIN_MOLECULES) {
    console.warn(
      `Attention : ${molecules} molécules dans « ${dbName} ». La base n'est pas à l'échelle ` +
        `(TEST_DB_ECHELLE=reelle pnpm test:db:load) : les poids mesurés ne disent rien du site réel.`
    );
  }

  const callers = callersByProcedure(readClientCalls(allProcedures().map(p => p.name)));
  const weights = await weighPublicQueries();

  const lines: string[] = [COLUMNS.join("\t")];
  for (const weight of weights) {
    const known = callers.get(weight.name);
    const pagesPubliques = [
      ...(known?.habillage ? ["(habillage commun : toutes les pages)"] : []),
      ...(known?.pagesPubliques ?? []),
    ];
    lines.push(
      [
        weight.name,
        weight.argument,
        OUTCOME_LABEL[weight.outcome],
        weight.bytes ?? "",
        weight.rows ?? "",
        callerClass(known),
        pagesPubliques.join(" "),
        (known?.pagesAdmin ?? []).join(" "),
      ].join("\t")
    );
  }
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, lines.join("\n") + "\n");

  const measured = weights.filter((w): w is typeof w & { bytes: number } => w.bytes !== undefined);
  const failed = weights.filter(w => w.outcome === "echec");
  const heavy = measured.filter(w => w.bytes > LIMIT).sort((a, b) => b.bytes - a.bytes);
  const line = (w: (typeof measured)[number]) =>
    `  ${megabytes(w.bytes).padStart(9)}  ${String(w.rows ?? "").padStart(6)} lignes  ${w.name}${w.argument.startsWith("limit=") ? ` (${w.argument})` : ""}`;
  console.log(
    `${path.relative(ROOT, TARGET)} : ${new Set(weights.map(w => w.name)).size} procédures publiques de lecture, ` +
      `${measured.length} réponses pesées, ${failed.length} échec(s), ${molecules} molécules dans la base.\n` +
      `Au-dessus de ${megabytes(LIMIT)} : ${heavy.length}.`
  );
  for (const w of heavy) console.log(`${line(w)}  — ${callers.get(w.name)?.pagesPubliques.length ?? 0} page(s) publique(s)`);
  console.log("Les vingt plus lourdes :");
  for (const w of [...measured].sort((a, b) => b.bytes - a.bytes).slice(0, 20)) console.log(line(w));
  console.log("Les dix plus lentes :");
  for (const w of [...weights].sort((a, b) => b.ms - a.ms).slice(0, 10)) console.log(`  ${(w.ms / 1000).toFixed(1).padStart(6)} s  ${w.name}`);
  if (failed.length) console.log(`Échecs :\n  ${failed.map(w => `${w.name} : ${w.detail}`).join("\n  ")}`);
  process.exit(CHECK && heavy.length ? 1 : 0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
