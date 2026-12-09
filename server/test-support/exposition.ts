/**
 * Ce qu'une procédure laisse sortir, mesuré sur la base de test (lot D0).
 *
 * Pour chaque appel :
 *   - les champs sensibles de la réponse (server/test-support/champs-sensibles.ts) ;
 *   - les tables réservées que l'appel a lues, relevées dans le journal
 *     général de MySQL (`general_log`, sortie en table), allumé le temps de la
 *     mesure puis remis comme il était.
 *
 * Le journal est global au serveur MySQL : la mesure doit être seule à
 * interroger la base pendant qu'elle tourne (`--no-file-parallelism`, comme
 * le test de fumée). Elle demande un compte qui peut régler une variable
 * globale ; la base de test jetable se lit en `root`.
 *
 * Garde-fou : le nom de la base doit se terminer par « _test ».
 */
import type mysql from "mysql2/promise";
import type { TrpcContext } from "../_core/context";
import { createAppPool } from "../db/mysqlPool";
import { callProcedure, createPublicContext, type Outcome } from "./appel-procedures";
import { reservedTablesIn, sensitiveFieldsIn } from "./champs-sensibles";

export type Exposure = {
  outcome: Outcome["kind"];
  detail?: string;
  /** Champs sensibles trouvés dans la réponse. */
  champs: string[];
  /** Tables réservées lues pendant l'appel. */
  tables: string[];
};

export type ExposureProbe = {
  measure(name: string, context?: TrpcContext): Promise<Exposure>;
  close(): Promise<void>;
};

export async function openExposureProbe(url: string | undefined = process.env.DATABASE_URL): Promise<ExposureProbe> {
  if (!url) throw new Error("DATABASE_URL manquant : cette mesure demande la base de test.");
  const dbName = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/_test$/.test(dbName)) {
    throw new Error(`Refus : « ${dbName} » n'est pas une base de test (nom en « _test »).`);
  }

  // Pool à part, d'une seule connexion, hors du pool de l'application : il
  // ne sert qu'à lire le journal, et ses propres requêtes en sont écartées
  // par leur numéro de connexion.
  const monitor: mysql.Pool = createAppPool(url, 1);
  const [[before]] = (await monitor.query(
    "SELECT @@GLOBAL.general_log AS enabled, @@GLOBAL.log_output AS output, CONNECTION_ID() AS id"
  )) as unknown as [[{ enabled: number; output: string; id: number }]];
  await monitor.query("SET GLOBAL log_output = 'TABLE'");
  await monitor.query("SET GLOBAL general_log = 'ON'");

  return {
    async measure(name, context = createPublicContext()) {
      await monitor.query("TRUNCATE TABLE mysql.general_log");
      const result = await callProcedure(name, context);
      const [rows] = (await monitor.query(
        `SELECT CONVERT(argument USING utf8mb4) AS statement
           FROM mysql.general_log
          WHERE command_type IN ('Query', 'Execute') AND thread_id <> ?`,
        [before.id]
      )) as unknown as [{ statement: string }[]];
      const tables = new Set<string>();
      for (const row of rows) for (const table of reservedTablesIn(row.statement ?? "")) tables.add(table);
      return {
        outcome: result.kind,
        detail: "detail" in result ? result.detail : undefined,
        champs: result.kind === "ok" ? sensitiveFieldsIn(result.output) : [],
        tables: [...tables].sort(),
      };
    },
    async close() {
      try {
        await monitor.query("SET GLOBAL general_log = ?", [before.enabled ? "ON" : "OFF"]);
        await monitor.query("SET GLOBAL log_output = ?", [before.output]);
        await monitor.query("TRUNCATE TABLE mysql.general_log");
      } finally {
        await monitor.end();
      }
    },
  };
}
