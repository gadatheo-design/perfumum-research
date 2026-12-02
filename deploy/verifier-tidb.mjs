#!/usr/bin/env node
/**
 * Contrôles en lecture seule de la base déployée (lot B).
 *
 *     node deploy/verifier-tidb.mjs
 *
 * À lancer dans le Shell de l'hébergeur après déploiement : la base visée est
 * celle de DATABASE_URL, par le pool de l'application.
 * N'envoie que des SELECT, des SHOW et des EXPLAIN ; n'affiche ni l'adresse
 * de la base, ni son hôte. Une ligne par contrôle : « OK » ou « ÉCART ».
 * Code de sortie : 0 sans écart, 1 avec écart, 2 si la base est injoignable.
 *
 * VERIF_GENRE=<genre> change le genre botanique des requêtes par genre
 * (Lavandula par défaut).
 *
 * Les contrôles sont dans server/verifier-tidb.ts, compilé avec le serveur
 * (dist/verifier-tidb.js) : ils partagent le texte des requêtes et le pool
 * de l'application.
 */
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";

const compiled = new URL("../dist/verifier-tidb.js", import.meta.url);
if (!existsSync(fileURLToPath(compiled))) {
  console.error("dist/verifier-tidb.js est absent : lancer « pnpm build:verifier » (l'image de production le contient déjà).");
  process.exit(2);
}
const { main } = await import(compiled.href);
process.exit(await main());
