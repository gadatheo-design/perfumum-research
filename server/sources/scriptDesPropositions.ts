/**
 * Ce que partagent les scripts de deploy/nettoyage/ qui lancent un générateur de propositions
 * (lots N4c et N4e) : les options, le lancement sur DATABASE_URL, les codes de sortie.
 *
 *     --liste (par défaut) : n'écrit rien ; --appliquer : écrit, dans une transaction ;
 *     --json : le rapport entier ; --entre=<premier>,<dernier> : identifiants d'énoncé.
 *
 * La base visée est celle de DATABASE_URL ; son adresse n'est jamais affichée.
 * Code de sortie : 0, 1 sur une erreur, 2 pour une option inconnue ou sans DATABASE_URL.
 */
import type { PoolConnection } from "mysql2/promise";

export type OptionsDesPropositions = { appliquer: boolean; json: boolean; entre: [number, number] | null; aide: boolean; erreurs: string[] };

export function lireOptions(argv: string[]): OptionsDesPropositions {
  const o: OptionsDesPropositions = { appliquer: false, json: false, entre: null, aide: false, erreurs: [] };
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
export const sansAdresse = (texte: string, adresse: string) => {
  let t = texte.split(adresse).join("<DATABASE_URL>");
  try {
    const host = new URL(adresse).hostname;
    if (host) t = t.split(host).join("<hôte>");
  } catch {
    // adresse illisible : rien de plus à retirer
  }
  return t;
};

/** Lance un générateur sur la base de DATABASE_URL et imprime son rapport ; rend le code de sortie. */
export async function lancerLeGenerateur<R>(
  argv: string[],
  print: (ligne: string) => void,
  usage: string,
  generer: (conn: PoolConnection, o: { appliquer: boolean; entre: [number, number] | null }) => Promise<R>,
  decrire: (r: R) => string
): Promise<number> {
  const o = lireOptions(argv);
  if (o.aide) {
    print(usage);
    return 0;
  }
  if (o.erreurs.length) {
    for (const e of o.erreurs) print(e);
    print(usage);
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
      const r = await generer(conn, { appliquer: o.appliquer, entre: o.entre });
      print(o.json ? JSON.stringify(r, null, 2) : decrire(r));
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
