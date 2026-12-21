#!/usr/bin/env node
/**
 * Lot N4e : le générateur du lot L2 (bouton « Proposer les rapprochements » de
 * /admin/sources/rapprochements), corrigé : l'espèce d'abord. Identifiants Wikidata et PubChem,
 * puis noms et synonymes ; une clé partagée vise la fiche d'espèce, sinon une fiche libre ; jamais
 * une matière ni une fiche masquée ; une variété seulement par son propre nom.
 *
 *     cd /app && node deploy/nettoyage/n4e-rapprochements.mjs
 *         N'ÉCRIT RIEN (--liste par défaut) : une ligne par proposition, à lire en entier.
 *     cd /app && node deploy/nettoyage/n4e-rapprochements.mjs --appliquer
 *         Écrit les propositions, statut « Candidate ». Relancé : plus rien à faire.
 *
 * Options : --json, --entre=<premier>,<dernier> (identifiants d'énoncé). Rien n'est accepté ni
 * rejeté d'office : Ted décide dans /admin/sources/rapprochements.
 *
 * Le générateur est dans server/sources/rapprochements.ts, compilé avec le serveur
 * (dist/n4e-rapprochements.js).
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const compiled = new URL("../../dist/n4e-rapprochements.js", import.meta.url);
if (!existsSync(fileURLToPath(compiled))) {
  console.error("dist/n4e-rapprochements.js est absent : lancer « pnpm build:n4e » (l'image de production le contient déjà).");
  process.exit(2);
}
const { main } = await import(compiled.href);
process.exit(await main(process.argv.slice(2)));
