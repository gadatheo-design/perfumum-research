/**
 * Lot V1 : GET /exports/vocabulaire.ttl, le vocabulaire public en SKOS (CC BY 4.0). Le fichier se refait à
 * chaque demande : quelques centaines de concepts au plus. Sa date est celle de la dernière modification,
 * pas celle de la demande, pour que l'ETag tienne tant que rien ne change.
 */
import { createHash } from "node:crypto";
import type { Express, Request, Response } from "express";
import { logger } from "../_core/logger";
import { tousLesConcepts } from "../concepts/lecture";
import { ecrireTurtle } from "../concepts/turtle";
import { withMysqlConnection } from "../db/mysqlPool";
import { ADRESSE_EXPORT_VOCABULAIRE } from "../../shared/concepts";

async function derniereModification(): Promise<string> {
  const [ligne] = await withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT GREATEST(MAX(modifie_le), COALESCE((SELECT MAX(cree_le) FROM concept_liens), MAX(modifie_le))) AS le FROM concepts");
    return rows as Array<{ le: Date | string }>;
  });
  return new Date(ligne.le).toISOString();
}

/** Public, comme /glossaire ; avant le repli SPA. */
export function registerVocabulaireRoute(app: Express): void {
  app.get(ADRESSE_EXPORT_VOCABULAIRE, async (req: Request, res: Response) => {
    try {
      const concepts = await tousLesConcepts();
      if (!concepts.some(c => c.statut === "publié")) {
        res.status(404).type("text/plain; charset=utf-8").send("Le vocabulaire n'est pas encore publié.");
        return;
      }
      const le = await derniereModification();
      const contenu = ecrireTurtle(concepts, le);
      const etag = `"${createHash("sha1").update(contenu).digest("hex").slice(0, 32)}"`;
      res.setHeader("ETag", etag);
      res.setHeader("Cache-Control", "public, max-age=0, must-revalidate");
      if (req.headers["if-none-match"] === etag) {
        res.status(304).end();
        return;
      }
      res.setHeader("Content-Type", "text/turtle; charset=utf-8");
      res.setHeader("Content-Disposition", `attachment; filename="perfumum-vocabulaire-${le.slice(0, 10)}.ttl"`);
      res.status(200).send(contenu);
    } catch (err) {
      logger.error("export du vocabulaire : échec", { error: err });
      res.status(503).type("text/plain; charset=utf-8").send("L'export du vocabulaire est indisponible pour le moment.");
    }
  });
}
