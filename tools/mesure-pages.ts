/**
 * Poids des données chargées au premier affichage de chaque page publique (lot P).
 *
 *   TEST_DB_ECHELLE=reelle pnpm test:db:load && pnpm build:standalone
 *   pnpm mesure:pages                 # écrit docs/perf/pages-publiques.tsv
 *
 * Chaque page publique est ouverte dans Chromium, sans session, sur le site
 * construit en mode autonome (server/test-support/poids-des-pages.ts). Une
 * ligne par page : réponses de l'API, octets décompressés, octets transférés,
 * procédure la plus lourde.
 *
 * Options : --pages /molecules,/plantes (ces routes seulement) ;
 * --sortie <fichier> ; --seuil <octets> (500 Ko par défaut) pour le résumé.
 */
import fs from "node:fs";
import path from "node:path";
import { allProcedures } from "../server/test-support/appel-procedures";
import { readClientCalls } from "../server/test-support/appels-client";
import { weighPages } from "../server/test-support/poids-des-pages";
import { kilobytes, PAGE_DATA_TARGET_BYTES } from "../server/test-support/poids-des-reponses";

const ROOT = path.resolve(import.meta.dirname, "..");
const args = process.argv.slice(2);
const option = (name: string) => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};
const TARGET = path.resolve(option("--sortie") ?? path.join(ROOT, "docs", "perf", "pages-publiques.tsv"));
const LIMIT = Number(option("--seuil")) || PAGE_DATA_TARGET_BYTES;
const ONLY = option("--pages")?.split(",").map(route => route.trim()).filter(Boolean);

async function main() {
  const routes = readClientCalls(allProcedures().map(procedure => procedure.name))
    .pages.filter(page => page.classe === "publique" && page.route !== "*" && page.route !== "/404")
    .map(page => page.route)
    .filter(route => !ONLY || ONLY.includes(route))
    .sort();
  if (ONLY) for (const route of ONLY) if (!routes.includes(route)) throw new Error(`Route publique inconnue : ${route}`);

  const results = await weighPages(routes);
  const lines = [
    ["route", "adresse", "reponses", "octets", "octets_transferes", "la_plus_lourde", "octets_de_la_plus_lourde", "defaut"].join("\t"),
    ...results.map(r => [r.route, r.adresse, r.reponses, r.octets, r.transferes, r.lourde, r.octetsLourde, r.defaut ?? ""].join("\t")),
  ];
  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, lines.join("\n") + "\n");

  const heavy = results.filter(r => r.octets > LIMIT).sort((a, b) => b.octets - a.octets);
  const faulty = results.filter(r => r.defaut);
  console.log(
    `${path.relative(ROOT, TARGET)} : ${results.length} pages publiques ouvertes sans session ; ` +
      `${heavy.length} chargent plus de ${kilobytes(LIMIT)} de données au premier affichage ; ${faulty.length} défaut(s).`
  );
  for (const r of heavy) {
    console.log(`  ${kilobytes(r.octets).padStart(9)} (${kilobytes(r.transferes)} transférés)  ${r.route}  ← ${r.lourde} ${kilobytes(r.octetsLourde)}`);
  }
  for (const r of faulty) console.log(`  défaut  ${r.route} : ${r.defaut}`);
  process.exit(0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
