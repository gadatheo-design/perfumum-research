/**
 * L'export BibTeX complet de la bibliographie publique (finitions du lot L3, 15.12).
 *
 * Avec les fiches créées par LOTUS, la bibliographie passe d'environ 1 700 à environ 6 800
 * fiches. Le lot P mesurait l'export à environ 470 octets par fiche synthétique : la réponse de
 * `bibliography.exportBibTeX`, qui rendait tout en une fois, aurait dépassé 2 Mo vers 4 400
 * fiches.
 *
 * Choix : un fichier daté, produit par le serveur et gardé en cache, plutôt qu'un export par
 * pages.
 * - Qui télécharge un export BibTeX veut un fichier complet, à ouvrir dans Zotero ou JabRef.
 *   Par pages, le navigateur devrait recoudre une quinzaine de réponses ; un fichier se
 *   télécharge d'un clic, se reprend, et se sert compressé (le BibTeX est du texte).
 * - Il n'est produit qu'une fois tant que la bibliographie ne change pas : la signature (nombre
 *   de fiches, plus grand identifiant, dernière modification, fiches masquées) est relue à
 *   chaque demande, d'une requête ; le contenu n'est refait que si elle a changé. L'ETag
 *   permet au navigateur de ne rien retélécharger (304).
 * - Il ne passe pas par tRPC : le plafond de 2 Mo vaut pour les lectures publiques, que les
 *   pages décodent en mémoire. Le fichier, lui, est pesé à 7 000 fiches par le test du poids
 *   (server/poids-des-reponses.test.ts).
 *
 * Les fiches masquées (lot L2) n'y sont jamais : la lecture passe par
 * `getAllBibliographyEntries`, qui les exclut.
 */
import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";
import { withMysqlConnection } from "../db/mysqlPool";
import { idsDesFichesMasquees } from "../db/fichesMasquees";
import * as bibliographie from "../db/bibliography";
import { logger } from "../_core/logger";
import { ADRESSE_EXPORT_BIBTEX } from "../../shared/exportBibtex";

export { ADRESSE_EXPORT_BIBTEX };

/** Ce que `bibliography.exportBibTeX` rend sans liste d'identifiants : un extrait de tant de fiches. */
export const EXTRAIT_BIBTEX = 500;

/** Fiches lues par requête pour produire le fichier. */
const PAQUET = 1000;

export type FichierBibliographie = {
  contenu: string;
  /** perfumum-bibliographie-AAAA-MM-JJ.bib : la date de production. */
  nom: string;
  etag: string;
  fiches: number;
  genereLe: string;
};

let cache: { signature: string; fichier: FichierBibliographie } | null = null;
let enProduction: { signature: string; promesse: Promise<FichierBibliographie> } | null = null;

/**
 * Ce qui change le fichier : le nombre de fiches, une empreinte de chaque colonne écrite (CRC32 de
 * chaque ligne, combinés par XOR : l'ordre ne compte pas), et les fiches masquées. Une lecture de
 * la table, sans rien rendre de son contenu ; bien moins coûteuse que de refaire le fichier.
 */
async function signature(): Promise<string> {
  const [ligne] = await withMysqlConnection(async conn => {
    const [rows] = await conn.query(
      `SELECT COUNT(*) AS n, COALESCE(BIT_XOR(CRC32(CONCAT_WS('|', id, entry_type, entry_key, title, authors, year, journal, booktitle,
              publisher, volume, \`number\`, pages, doi, isbn, url, abstract, CAST(keywords AS CHAR)))), 0) AS x
         FROM bibliography_entries`
    );
    return rows as Array<{ n: unknown; x: unknown }>;
  });
  const masquees = await idsDesFichesMasquees();
  const empreinte = createHash("sha1").update(masquees.sort((a, b) => a - b).join(",")).digest("hex");
  return `${Number(ligne?.n ?? 0)}:${String(ligne?.x ?? 0)}:${empreinte}`;
}

/** L'en-tête du fichier : un @comment, que BibTeX, Biber, Zotero et JabRef ignorent. */
export function enTeteBibtex(fiches: number, genereLe: string, extrait?: { rendues: number }): string {
  const lignes = [
    `PERFUMUM, bibliographie publique : ${fiches} fiches.`,
    `Produit le ${genereLe.slice(0, 19).replace("T", " ")} (UTC).`,
  ];
  if (extrait) lignes.push(`Extrait : ${extrait.rendues} fiches sur ${fiches}, par titre. Export complet, en fichier : ${ADRESSE_EXPORT_BIBTEX}`);
  return `@comment{${lignes.join(" ")}}`;
}

async function produire(sig: string, maintenant: Date): Promise<FichierBibliographie> {
  const morceaux: string[] = [];
  let fiches = 0;
  for (let offset = 0; ; offset += PAQUET) {
    const { entries } = await bibliographie.getAllBibliographyEntries({ tri: "titre", limit: PAQUET, offset });
    if (entries.length === 0) break;
    morceaux.push(bibliographie.exportToBibTeX(entries as never));
    fiches += entries.length;
    if (entries.length < PAQUET) break;
  }
  const genereLe = maintenant.toISOString();
  const contenu = `${enTeteBibtex(fiches, genereLe)}\n\n${morceaux.filter(Boolean).join("\n\n")}\n`;
  const etag = `"${createHash("sha1").update(sig).update(contenu).digest("hex").slice(0, 32)}"`;
  return { contenu, nom: `perfumum-bibliographie-${genereLe.slice(0, 10)}.bib`, etag, fiches, genereLe };
}

/** Le fichier, refait seulement si la bibliographie a changé depuis la dernière production. */
export async function fichierBibliographie(maintenant: () => Date = () => new Date()): Promise<FichierBibliographie> {
  const sig = await signature();
  if (cache?.signature === sig) return cache.fichier;
  if (enProduction?.signature === sig) return enProduction.promesse;
  const promesse = produire(sig, maintenant());
  enProduction = { signature: sig, promesse };
  try {
    const fichier = await promesse;
    cache = { signature: sig, fichier };
    return fichier;
  } finally {
    if (enProduction?.promesse === promesse) enProduction = null;
  }
}

/** Monte GET /exports/bibliographie.bib : public, comme la page /bibliographie ; avant le repli SPA. */
export function registerExportsRoute(app: Express): void {
  app.get(ADRESSE_EXPORT_BIBTEX, async (req: Request, res: Response) => {
    try {
      const fichier = await fichierBibliographie();
      res.setHeader("ETag", fichier.etag);
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      res.setHeader("Last-Modified", new Date(fichier.genereLe).toUTCString());
      if (req.headers["if-none-match"] === fichier.etag) {
        res.status(304).end();
        return;
      }
      res.setHeader("Content-Type", "text/x-bibtex; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="${fichier.nom}"`);
      res.status(200).send(fichier.contenu);
    } catch (err) {
      logger.error("export BibTeX : échec", { error: err });
      res.status(503).type("text/plain; charset=utf-8").send("L'export BibTeX est indisponible pour le moment.");
    }
  });
}
