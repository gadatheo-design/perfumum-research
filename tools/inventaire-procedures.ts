/**
 * Inventaire des procédures de lecture (lot D0).
 *
 *   DATABASE_URL=mysql://…/perfumum_test pnpm inventaire:procedures
 *
 * Écrit docs/admin/procedures-publiques.tsv : une ligne par procédure de
 * lecture, avec
 *   - son accès (publique, connexion, admin) ;
 *   - les pages qui l'appellent : publiques, admin, les deux, aucune
 *     (lecture statique du client, server/test-support/appels-client.ts) ;
 *   - pour une procédure publique, appelée sans session sur la base de test :
 *     les champs sensibles de sa réponse et les tables réservées qu'elle lit
 *     (server/test-support/exposition.ts) ;
 *   - son sort : « réservée » ; « à réserver » (publique, appelée seulement
 *     par des pages d'administration, ou par aucune page alors qu'elle laisse
 *     sortir une donnée réservée) ; « à nettoyer » (publique, appelée par une
 *     page publique, et qui laisse sortir une donnée réservée) ; « exception
 *     listée » (publique, et tout ce qu'elle laisse sortir figure, avec sa
 *     raison, dans CHAMPS_PERMIS ou LECTURES_PERMISES) ; « publique ».
 *
 * La base de test est rechargée avant (pnpm test:db:load) : la mesure lit ce
 * que la procédure renvoie quand chaque table a des lignes. Rien n'est écrit
 * dans la base ; seules des procédures de lecture sont appelées.
 */
import fs from "node:fs";
import path from "node:path";
import { allProcedures, NETWORK_CUT } from "../server/test-support/appel-procedures";
import { callerClass, callersByProcedure, readClientCalls } from "../server/test-support/appels-client";
import { CHAMPS_PERMIS, LECTURES_PERMISES } from "../server/test-support/champs-sensibles";
import { openExposureProbe, type Exposure } from "../server/test-support/exposition";

const ROOT = path.resolve(import.meta.dirname, "..");
const TARGET = path.join(ROOT, "docs", "admin", "procedures-publiques.tsv");
const COLUMNS = [
  "procedure",
  "acces",
  "appelee_par",
  "pages_publiques",
  "pages_admin",
  "champs_sensibles",
  "tables_reservees",
  "mesure",
  "sort",
] as const;

const ACCESS_LABEL = { admin: "admin", protected: "connexion" } as const;
const OUTCOME_LABEL: Record<Exposure["outcome"], string> = {
  ok: "réponse lue",
  absent: "ligne introuvable",
  argument: "aucun argument valide trouvé",
  externe: "source externe coupée",
  echec: "échec",
};

async function main() {
  const procedures = allProcedures();
  const calls = readClientCalls(procedures.map(p => p.name));
  const callers = callersByProcedure(calls);
  const queries = procedures.filter(p => p.type === "query");

  // Aucun appel sortant : la mesure ne dépend d'aucun service externe.
  globalThis.fetch = (async () => {
    throw new Error(NETWORK_CUT);
  }) as typeof fetch;

  const probe = await openExposureProbe();
  const lines: string[] = [COLUMNS.join("\t")];
  const tally = { publiques: 0, exposees: 0, tables: 0 };
  const sorts: Record<string, number> = {};
  try {
    for (const procedure of queries) {
      const known = callers.get(procedure.name);
      const pagesPubliques = [...(known?.habillage ? ["(habillage commun : toutes les pages)"] : []), ...(known?.pagesPubliques ?? [])];
      const pagesAdmin = known?.pagesAdmin ?? [];
      let champs = "";
      let tables = "";
      let mesure = "non mesurée (réservée)";
      // Ce qui sort sans figurer dans les listes d'exceptions.
      let unlisted = 0;
      if (!procedure.access) {
        tally.publiques++;
        const exposure = await probe.measure(procedure.name);
        champs = exposure.champs.join(", ");
        tables = exposure.tables.join(", ");
        mesure = OUTCOME_LABEL[exposure.outcome];
        if (exposure.champs.length) tally.exposees++;
        if (exposure.tables.length) tally.tables++;
        unlisted =
          exposure.champs.filter(champ => !(`${procedure.name} ${champ}` in CHAMPS_PERMIS)).length +
          exposure.tables.filter(table => !(`${procedure.name} ${table}` in LECTURES_PERMISES)).length;
      }
      // Ce que le lot D0 en fait (docs/RAPPORT-LOT-D0.md).
      const classe = callerClass(known);
      const exposed = champs !== "" || tables !== "";
      const sort = procedure.access
        ? "réservée"
        : exposed && unlisted === 0
          ? "exception listée"
          : classe === "admin" || (classe === "aucune" && exposed)
            ? "à réserver"
            : exposed
              ? "à nettoyer"
              : "publique";
      sorts[sort] = (sorts[sort] ?? 0) + 1;
      lines.push(
        [
          procedure.name,
          procedure.access ? ACCESS_LABEL[procedure.access] : "publique",
          classe,
          pagesPubliques.join(" "),
          pagesAdmin.join(" "),
          champs,
          tables,
          mesure,
          sort,
        ].join("\t")
      );
    }
  } finally {
    await probe.close();
  }

  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, lines.join("\n") + "\n");
  const pagesAdmin = calls.pages.filter(page => page.classe === "admin");
  console.log(
    `${path.relative(ROOT, TARGET)} : ${queries.length} procédures de lecture, dont ${tally.publiques} publiques ; ` +
      `${tally.exposees} renvoient un champ sensible, ${tally.tables} lisent une table réservée.\n` +
      `Sort : ${Object.entries(sorts).map(([sort, count]) => `${count} « ${sort} »`).join(", ")}.\n` +
      `Pages : ${calls.pages.length} (${pagesAdmin.length} d'administration, dont ` +
      `${pagesAdmin.filter(page => page.motif === "préfixe /admin").length} sous /admin et ` +
      `${pagesAdmin.filter(page => page.motif !== "préfixe /admin").length} rangées « admin » par le plan du site).`
  );
  if (calls.inconnues.length) {
    console.log(`Appels du client à une procédure qui n'existe pas :\n${calls.inconnues.map(i => `  ${i.fichier}:${i.ligne} ${i.texte}`).join("\n")}`);
  }
  if (calls.importsPerdus.length) {
    console.log(`Imports non suivis :\n${calls.importsPerdus.map(i => `  ${i.fichier} → ${i.import}`).join("\n")}`);
  }
  process.exit(0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
