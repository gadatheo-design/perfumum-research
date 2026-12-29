/**
 * Essai SKOS : compare deux sélections locales de vocabulaires, et dit quels liens sont à relire. N'écrit rien.
 *
 *   pnpm exec tsx tools/comparer-vocabulaires.ts <dossier avant> <dossier après> [rapprochements.json]
 */
import fs from "node:fs";
import { lireLesLiensSuspendus, lireLesRapprochements, ouvrirLeDossier } from "../server/vocabulaires";
import { comparerLesVersions } from "../server/vocabulaires/comparer";

const [avant, apres, decisions] = process.argv.slice(2);
if (!avant || !apres) throw new Error("Deux dossiers sont attendus : la version gardée, puis la nouvelle.");
const [a, b] = [ouvrirLeDossier(avant), ouvrirLeDossier(apres)];
for (const r of [...a.refus, ...b.refus]) console.log(`refusé, ${r}`);
const c = comparerLesVersions(a, b, decisions ? lireLesRapprochements(fs.readFileSync(decisions, "utf8")).lus : [], lireLesLiensSuspendus());
console.log(`${c.de.slice(0, 7)} → ${c.a.slice(0, 7)}`);
for (const v of c.vocabulaires) {
  console.log(`\n${v.titre} : ${v.ajoutes.length} ajoutés, ${v.retires.length} retirés, ${v.changes.length} changés`);
  for (const u of v.ajoutes.slice(0, 5)) console.log(`  + ${u}`);
  for (const u of v.retires.slice(0, 5)) console.log(`  - ${u}`);
  for (const x of v.changes.slice(0, 5)) console.log(`  ~ ${x.uri} : ${x.quoi.join(", ")}`);
}
console.log(`\nÀ relire : ${c.aRelire.length}`);
for (const x of c.aRelire) console.log(`  ${x.quoi} : ${x.raison}`);
