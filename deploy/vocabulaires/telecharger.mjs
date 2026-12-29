#!/usr/bin/env node
/**
 * Essai SKOS : la sélection locale de vocabulaires, à la révision du manifeste.
 *
 *   node deploy/vocabulaires/telecharger.mjs                       liste ce qui serait pris (n'écrit rien)
 *   node deploy/vocabulaires/telecharger.mjs --appliquer           télécharge dans data/vocabulaires/<révision>
 *   … --vers=<dossier>                                              ailleurs
 *   … --revision=<sha>                                              une autre révision : les empreintes et les
 *                                                                   comptes attendus ne valent plus, le manifeste
 *                                                                   écrit porte ceux des fichiers reçus
 *
 * Seuls des fichiers publics de GitHub sont demandés : rien de local ne sort. Les fichiers n'entrent pas
 * dans le dépôt (`/data/` est ignoré par git) : leurs droits ne sont pas tous établis.
 */
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ici = path.dirname(fileURLToPath(import.meta.url));
const option = nom => process.argv.find(a => a.startsWith(`--${nom}=`))?.slice(nom.length + 3);
const manifeste = JSON.parse(fs.readFileSync(path.join(ici, "manifeste.json"), "utf8"));
const revision = option("revision") ?? manifeste.revision;
if (!/^[0-9a-f]{40}$/.test(revision)) throw new Error("--revision attend un identifiant de commit complet (40 caractères).");
const vers = path.resolve(option("vers") ?? path.join(ici, "..", "..", "data", "vocabulaires", revision.slice(0, 7)));
const appliquer = process.argv.includes("--appliquer");
const adresse = v => `${manifeste.depot.replace("https://github.com/", "https://raw.githubusercontent.com/")}/${revision}/${manifeste.dossier}/${v.fichier}`;

console.log(`Révision ${revision}\nDossier  ${vers}\n`);
const recus = [];
for (const v of manifeste.vocabulaires) {
  console.log(`${v.fichier} — ${v.titre}\n  droits : ${v.droits}`);
  if (!appliquer) continue;
  const reponse = await fetch(adresse(v));
  if (!reponse.ok) throw new Error(`${v.fichier} : réponse ${reponse.status}`);
  const contenu = Buffer.from(await reponse.arrayBuffer());
  const sha256 = createHash("sha256").update(contenu).digest("hex");
  if (revision === manifeste.revision && sha256 !== v.sha256) throw new Error(`${v.fichier} : l'empreinte n'est pas celle du manifeste ; rien n'est écrit.`);
  recus.push({ v: { ...v, sha256 }, contenu });
  console.log(`  reçu, ${contenu.length} octets, empreinte ${sha256.slice(0, 12)}…`);
}
if (!appliquer) console.log("\nRien n'a été écrit. Ajouter --appliquer pour télécharger.");
else {
  fs.mkdirSync(vers, { recursive: true });
  for (const { v, contenu } of recus) fs.writeFileSync(path.join(vers, v.fichier), contenu);
  const vocabulaires = recus.map(({ v }) => (revision === manifeste.revision ? v : (({ concepts: _c, libelles: _l, ...reste }) => reste)(v)));
  fs.writeFileSync(path.join(vers, "manifeste.json"), `${JSON.stringify({ ...manifeste, revision, vocabulaires }, null, 2)}\n`);
  console.log(`\n${recus.length} fichiers écrits. Pour les ouvrir : VOCABULAIRES_EXTERNES=${vers}`);
}
