#!/usr/bin/env node
/**
 * Lot N4c : des propositions entre les énoncés de Ted et les fiches du site, par le nom contenu
 * dans le sujet ou l'objet (méthode « nom contenu »).
 *
 *     cd /app && node deploy/nettoyage/n4c-propositions.mjs
 *         N'ÉCRIT RIEN (--liste par défaut) : une ligne par proposition, à lire en entier.
 *     cd /app && node deploy/nettoyage/n4c-propositions.mjs --appliquer
 *         Écrit les propositions, statut « Candidate ». Relancé : plus rien à faire.
 *
 * Options : --json, --entre=<premier>,<dernier> (identifiants d'énoncé). Rien n'est accepté
 * d'office : Ted décide dans /admin/sources/rapprochements, filtre « nom contenu ».
 *
 * La méthode est dans server/sources/nomContenu.ts, compilée avec le serveur
 * (dist/n4c-propositions.js) : elle partage les outils du générateur du lot L2
 * (server/sources/rapprochements.ts).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const compiled = new URL("../../dist/n4c-propositions.js", import.meta.url);
if (!existsSync(fileURLToPath(compiled))) {
  console.error("dist/n4c-propositions.js est absent : lancer « pnpm build:n4c » (l'image de production le contient déjà).");
  process.exit(2);
}
const { main } = await import(compiled.href);
process.exit(await main(process.argv.slice(2)));
