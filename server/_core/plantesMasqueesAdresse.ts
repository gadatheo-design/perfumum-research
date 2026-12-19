/**
 * Lot N3d, C10 : l'adresse directe d'une fiche de plante masquée (/plantes/:id) répond 404 à un
 * visiteur. La page est la même (l'application dit « Plante non trouvée », la procédure de détail
 * rendant null) ; seul le statut change, pour que les moteurs de recherche oublient l'adresse. Un
 * administrateur reçoit la page, avec la mention « Fiche masquée du site public ».
 *
 * Monté après l'API et la redirection des fiches absorbées, avant le repli de l'application : il ne
 * pose que `res.locals.statutHttp`, que le repli (server/_core/static.ts, server/_core/vite.ts)
 * applique. Sans la table plantes_masquees, il laisse tout passer.
 */
import type { Express, NextFunction, Request, Response } from "express";
import { isAdminAccount } from "./publicView";
import { logger } from "./logger";
import { sdk } from "./sdk";
import { estPlanteMasquee } from "../db/plantesMasquees";

const ADRESSE_DE_PLANTE = /^\/plantes\/(\d+)\/?$/;

type Options = {
  estMasquee?: (id: number) => Promise<boolean>;
  estAdmin?: (req: Request) => Promise<boolean>;
};

async function adminDeLaSession(req: Request): Promise<boolean> {
  try {
    return isAdminAccount(await sdk.authenticateRequest(req));
  } catch {
    return false;
  }
}

export function registerPlantesMasquees(app: Express, { estMasquee = estPlanteMasquee, estAdmin = adminDeLaSession }: Options = {}): void {
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const trouve = req.path.match(ADRESSE_DE_PLANTE);
    if (!trouve) return next();
    const id = Number(trouve[1]);
    if (!Number.isSafeInteger(id)) return next();
    (async () => {
      if (!(await estMasquee(id))) return;
      if (await estAdmin(req)) return;
      res.locals.statutHttp = 404;
    })().then(
      () => next(),
      erreur => {
        logger.warn("plantes masquées : lecture impossible, statut inchangé", { id, message: (erreur as Error)?.message });
        next();
      }
    );
  });
}
