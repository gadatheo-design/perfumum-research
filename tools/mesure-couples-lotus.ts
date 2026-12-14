/**
 * Poids et durée des lectures publiques quand plant_molecules grossit (lot L3, 14.12).
 *
 *   TEST_DB_ECHELLE=reelle TEST_DB_COUPLES_FACTEUR=5 pnpm test:db:load
 *   pnpm exec tsx tools/mesure-couples-lotus.ts [--sortie fichier.md]
 *
 * « Appliquer » de la méthode A peut multiplier plant_molecules. Cette mesure
 * dit, sur la base à l'échelle portée à K fois le relevé
 * (deploy/test-db/projection-couples.mjs) :
 *   - les couples : total, dont LOTUS, plante et molécule qui en portent le plus ;
 *   - les 10 réponses publiques les plus lourdes, et toute réponse au-dessus de 2 Mo ;
 *   - les mêmes procédures appelées pour la plante et pour la molécule qui
 *     portent le plus de couples (l'appel ordinaire du harnais vise l'identifiant 1) ;
 *   - la durée des procédures qui parcourent tous les couples (corrélations,
 *     molécules exclusives, graphes, statistiques).
 * Rien n'est écrit dans la base ; le réseau sortant est coupé le temps de la mesure.
 */
import fs from "node:fs";
import { withMysqlConnection } from "../server/db/mysqlPool";
import { callProcedure, createPublicContext, NETWORK_CUT, allProcedures, synthesizeInput } from "../server/test-support/appel-procedures";
import { kilobytes, megabytes, RESPONSE_LIMIT_BYTES, weighPublicQueries, weightOf, type Weight } from "../server/test-support/poids-des-reponses";

const args = process.argv.slice(2);
const at = args.indexOf("--sortie");
const SORTIE = at >= 0 ? args[at + 1] : undefined;

/** Procédures qui parcourent tous les couples, d'après leur nom. */
const PARCOURT_LES_COUPLES = /correl|exclusive|graph|network|reseau|réseau|stat|matrix|matrice|cooccur|cluster|heatmap|overview|dashboard/i;
/** Champs d'identifiant dans un argument : d'une plante, d'une molécule, ou l'un ou l'autre. */
const CHAMP_PLANTE = /^(plantId|plant_id|plantIds)$/;
const CHAMP_MOLECULE = /^(moleculeId|molecule_id|moleculeIds)$/;
const CHAMP_GENERIQUE = /^id$/;

type Couples = {
  total: number;
  lotus: number;
  plantesAvecCouples: number;
  plante: { id: number; n: number };
  molecule: { id: number; n: number };
};

async function lireCouples(): Promise<Couples> {
  return withMysqlConnection(async c => {
    const un = async (sql: string) => ((await c.query(sql)) as unknown as [Record<string, number>[]])[0][0] ?? {};
    const t = await un(
      "SELECT COUNT(*) AS total, SUM(source = 'LOTUS (Wikidata)') AS lotus, COUNT(DISTINCT plant_id) AS plantes FROM plant_molecules"
    );
    const p = await un("SELECT plant_id AS id, COUNT(*) AS n FROM plant_molecules GROUP BY plant_id ORDER BY n DESC, plant_id LIMIT 1");
    const m = await un(
      "SELECT molecule_id AS id, COUNT(*) AS n FROM plant_molecules GROUP BY molecule_id ORDER BY n DESC, molecule_id LIMIT 1"
    );
    return {
      total: Number(t.total),
      lotus: Number(t.lotus ?? 0),
      plantesAvecCouples: Number(t.plantes),
      plante: { id: Number(p.id), n: Number(p.n) },
      molecule: { id: Number(m.id), n: Number(m.n) },
    };
  });
}

/** L'argument minimal, l'identifiant remplacé ; undefined si la procédure ne prend pas d'identifiant. */
function avecIdentifiant(name: string, id: number, entite: "plante" | "molécule"): unknown {
  const minimal = synthesizeInput(name);
  if (!minimal.found) return undefined;
  const input = minimal.input;
  // Un identifiant seul : la plante pour une procédure de plantes, la molécule pour une procédure de molécules.
  if (typeof input === "number") {
    const vers = /molecul/i.test(name) ? "molécule" : /plant/i.test(name) ? "plante" : null;
    return vers === null || vers === entite ? id : undefined;
  }
  if (!input || typeof input !== "object" || Array.isArray(input)) return undefined;
  const vise = entite === "plante" ? CHAMP_PLANTE : CHAMP_MOLECULE;
  let remplace = false;
  const copie = Object.fromEntries(
    Object.entries(input as Record<string, unknown>).map(([k, v]) => {
      if (!vise.test(k) && !CHAMP_GENERIQUE.test(k)) return [k, v];
      remplace = true;
      return [k, Array.isArray(v) ? [id] : id];
    })
  );
  return remplace ? copie : undefined;
}

async function peserEntites(couples: Couples): Promise<Weight[]> {
  const queries = allProcedures().filter(p => p.type === "query" && !p.access);
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error(NETWORK_CUT);
  }) as typeof fetch;
  const poids: Weight[] = [];
  try {
    for (const { name } of queries) {
      for (const [entite, id] of [
        ["plante", couples.plante.id],
        ["molécule", couples.molecule.id],
      ] as const) {
        const quoi = `${entite} ${id}`;
        const input = avecIdentifiant(name, id, entite);
        if (input === undefined) continue;
        const debut = performance.now();
        const r = await callProcedure(name, createPublicContext(), { input });
        poids.push({
          name,
          argument: quoi,
          outcome: r.kind,
          detail: "detail" in r ? r.detail : undefined,
          bytes: r.kind === "ok" ? weightOf(r.output) : undefined,
          ms: performance.now() - debut,
        });
      }
    }
  } finally {
    globalThis.fetch = realFetch;
  }
  return poids;
}

const ligne = (w: Weight) =>
  `| \`${w.name}\` | ${w.argument} | ${w.bytes === undefined ? w.outcome : w.bytes >= 1_048_576 ? megabytes(w.bytes) : kilobytes(w.bytes)} | ${Math.round(w.ms)} ms |`;

async function main() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL manquant : cette mesure demande une base de test.");
  const base = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!/_test$/.test(base)) throw new Error(`Refus : « ${base} » n'est pas une base de test (nom en « _test »).`);

  const couples = await lireCouples();
  const ordinaires = await weighPublicQueries();
  const entites = await peserEntites(couples);
  const tous = [...ordinaires, ...entites].filter(w => w.bytes !== undefined);
  const plusLourdes = [...tous].sort((a, b) => b.bytes! - a.bytes!).slice(0, 10);
  const auDessus = tous.filter(w => w.bytes! > RESPONSE_LIMIT_BYTES);
  const parcours = [...ordinaires, ...entites]
    .filter(w => PARCOURT_LES_COUPLES.test(w.name))
    .sort((a, b) => b.ms - a.ms)
    .slice(0, 15);
  const echecs = [...ordinaires, ...entites].filter(w => w.outcome === "echec");

  const sortie = [
    `## ${base} : plant_molecules = ${couples.total.toLocaleString("fr-FR")} couples`,
    "",
    `- dont « LOTUS (Wikidata) » : ${couples.lotus.toLocaleString("fr-FR")} ; plantes avec au moins un couple : ${couples.plantesAvecCouples} ;`,
    `- la plante qui en porte le plus : ${couples.plante.id} (${couples.plante.n} couples) ; la molécule : ${couples.molecule.id} (${couples.molecule.n} plantes) ;`,
    `- ${ordinaires.length} appels ordinaires, ${entites.length} appels sur ces deux entités ;`,
    `- au-dessus de 2 Mo : ${auDessus.length ? auDessus.map(w => `\`${w.name}\` (${w.argument}, ${megabytes(w.bytes!)})`).join(", ") : "aucune"} ;`,
    `- en échec : ${echecs.length ? echecs.map(w => `\`${w.name}\` (${w.argument} : ${(w.detail ?? "").slice(0, 160)})`).join(", ") : "aucun"}.`,
    "",
    "Les 10 réponses les plus lourdes :",
    "",
    "| Procédure | Argument | Poids | Durée |",
    "|---|---|---|---|",
    ...plusLourdes.map(ligne),
    "",
    "Procédures qui parcourent les couples, les plus lentes :",
    "",
    "| Procédure | Argument | Poids | Durée |",
    "|---|---|---|---|",
    ...parcours.map(ligne),
    "",
  ].join("\n");
  console.log(sortie);
  if (SORTIE) fs.writeFileSync(SORTIE, sortie);
  process.exit(0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
