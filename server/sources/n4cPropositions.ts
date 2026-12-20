/**
 * Lot N4c : le point d'entrée de deploy/nettoyage/n4c-propositions.mjs, compilé avec le serveur
 * (dist/n4c-propositions.js, `pnpm build:n4c`), comme le vérificateur de la base.
 *
 *     node deploy/nettoyage/n4c-propositions.mjs [--liste] [--json] [--entre=<premier>,<dernier>]
 *         N'ÉCRIT RIEN. Les propositions « nom contenu » qu'il écrirait, une par ligne, avec le
 *         texte du champ coupé à 120 caractères (pour Ted seul, dans le Shell), les paires déjà
 *         proposées, les binômes connus seulement par une fiche masquée, les champs plafonnés et
 *         la justesse de chaque méthode.
 *     node deploy/nettoyage/n4c-propositions.mjs --appliquer
 *         Écrit ces propositions dans rapprochements_proposes, statut « Candidate », dans une
 *         transaction. Relancé, il n'a plus rien à faire. Rien n'est accepté : Ted décide dans
 *         /admin/sources/rapprochements.
 *
 * La base visée est celle de DATABASE_URL ; son adresse n'est jamais affichée.
 * Code de sortie : 0, 1 sur une erreur, 2 pour une option inconnue ou sans DATABASE_URL.
 */
import { decrireNomContenu, proposerParNomContenu } from "./nomContenu";

export const USAGE =
  "Usage : node deploy/nettoyage/n4c-propositions.mjs [--liste | --appliquer] [--json] [--entre=<premier>,<dernier>]";

type Options = { appliquer: boolean; json: boolean; entre: [number, number] | null; aide: boolean; erreurs: string[] };

export function lireOptions(argv: string[]): Options {
  const o: Options = { appliquer: false, json: false, entre: null, aide: false, erreurs: [] };
  for (const a of argv) {
    if (a === "--liste") continue;
    else if (a === "--appliquer") o.appliquer = true;
    else if (a === "--json") o.json = true;
    else if (a === "--aide" || a === "-h" || a === "--help") o.aide = true;
    else if (a.startsWith("--entre=")) {
      const m = /^(\d+),(\d+)$/.exec(a.slice("--entre=".length));
      if (m && Number(m[1]) <= Number(m[2])) o.entre = [Number(m[1]), Number(m[2])];
      else o.erreurs.push(`${a} : attendu --entre=<premier>,<dernier> (identifiants d'énoncé)`);
    } else o.erreurs.push(`option inconnue : ${a}`);
  }
  return o;
}

/** Retire l'adresse de la base d'un message. */
const sansAdresse = (texte: string, adresse: string) => {
  let t = texte.split(adresse).join("<DATABASE_URL>");
  try {
    const host = new URL(adresse).hostname;
    if (host) t = t.split(host).join("<hôte>");
  } catch {
    // adresse illisible : rien de plus à retirer
  }
  return t;
};

export async function main(argv: string[] = process.argv.slice(2), print: (ligne: string) => void = l => process.stdout.write(`${l}\n`)): Promise<number> {
  const o = lireOptions(argv);
  if (o.aide) {
    print(USAGE);
    return 0;
  }
  if (o.erreurs.length) {
    for (const e of o.erreurs) print(e);
    print(USAGE);
    return 2;
  }
  const adresse = process.env.DATABASE_URL;
  if (!adresse) {
    print("DATABASE_URL est absente de l'environnement.");
    return 2;
  }
  // Import tardif : le pool lit sa configuration au chargement.
  const { createAppPool } = await import("../db/mysqlPool");
  const pool = createAppPool(adresse, 1);
  try {
    const conn = await pool.getConnection();
    try {
      const r = await proposerParNomContenu(conn, { appliquer: o.appliquer, entre: o.entre });
      print(o.json ? JSON.stringify(r, null, 2) : decrireNomContenu(r));
      return 0;
    } finally {
      conn.release();
    }
  } catch (erreur) {
    const e = erreur as { code?: string; message?: string };
    print(sansAdresse(`Erreur : ${e.code ? `${e.code} ` : ""}${e.message ?? String(erreur)}`, adresse));
    return 1;
  } finally {
    await pool.end();
  }
}
