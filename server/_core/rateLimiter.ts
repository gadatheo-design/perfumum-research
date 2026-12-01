/**
 * Lot 2 — Rate limiting minimal, sans dépendance externe.
 *
 * Volontairement simple : compteur en mémoire par IP, fenêtre fixe (pas de
 * fenêtre glissante, pas de store partagé type Redis). C'est suffisant pour
 * une seule instance de serveur et un trafic modeste ; à remplacer par un
 * store partagé si l'app tourne un jour derrière plusieurs instances/replicas.
 *
 * Deux profils de limite :
 *  - `generalLimiter` : plafond large, pour l'ensemble de l'API tRPC.
 *  - `heavyLimiter` : plafond strict, réservé aux routes d'import,
 *    d'enrichissement, de synchronisation ou de traitement par lot, qui
 *    déclenchent des appels externes coûteux (Wikidata, GBIF, Europeana...)
 *    et/ou des écritures en masse.
 *
 * tRPC encode le nom des procédures dans l'URL même en mode batch
 * (ex: /api/trpc/lotusEnrichment.batchImportByGenus), donc un simple test
 * de sous-chaîne sur req.path suffit à distinguer les deux profils.
 */

import type { NextFunction, Request, Response } from "express";

type Bucket = { count: number; resetAt: number };

const HEAVY_KEYWORDS = [
  "enrich",
  "import",
  "sync",
  "batch",
  "bulk",
  "migrate",
  "reclassify",
  // Exports complets (réservés aux administrateurs depuis le lot B).
  "export",
];

/**
 * Classe de débit d'un appel tRPC, d'après son chemin.
 *
 *  - « lourde »   : import, enrichissement, synchronisation, traitement par
 *                   lot, export — 20 appels par quart d'heure et par adresse ;
 *  - « generale » : tout le reste (lectures, écritures unitaires) — 300.
 *
 * Un appel groupé (`a.b,c.d`) prend la classe la plus stricte de ses
 * procédures : le chemin les contient toutes. Les mots-clés portent sur le
 * nom complet, routeur compris : une lecture d'un routeur d'enrichissement
 * (qui interroge souvent un service externe) reste classée lourde.
 * server/rate-limiter.test.ts vérifie la classe de chaque procédure.
 */
export type RateClass = "lourde" | "generale";

export function classifyTrpcPath(path: string): RateClass {
  const lower = path.toLowerCase();
  return HEAVY_KEYWORDS.some(kw => lower.includes(kw)) ? "lourde" : "generale";
}

export const RATE_LIMITS: Record<RateClass, { windowMs: number; max: number }> = {
  generale: { windowMs: 15 * 60 * 1000, max: 300 },
  lourde: { windowMs: 15 * 60 * 1000, max: 20 },
};

export function createLimiter(options: {
  windowMs: number;
  max: number;
  message: string;
}) {
  const buckets = new Map<string, Bucket>();

  // Nettoyage périodique pour éviter une croissance illimitée de la Map.
  setInterval(() => {
    const now = Date.now();
    for (const [key, bucket] of buckets) {
      if (bucket.resetAt <= now) buckets.delete(key);
    }
  }, options.windowMs).unref();

  return (req: Request, res: Response, next: NextFunction) => {
    const key = req.ip ?? req.socket.remoteAddress ?? "unknown";
    const now = Date.now();
    const existing = buckets.get(key);

    if (!existing || existing.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + options.windowMs });
      return next();
    }

    existing.count += 1;

    if (existing.count > options.max) {
      const retryAfterSec = Math.ceil((existing.resetAt - now) / 1000);
      res.setHeader("Retry-After", String(retryAfterSec));
      // Enveloppe d'erreur tRPC (le client de l'application la lit telle
      // quelle, y compris pour un appel groupé), aux trois champs du format
      // d'erreur unique : message, code, identifiant de requête.
      return res.status(429).json({
        error: {
          json: {
            message: options.message,
            code: -32029,
            data: { code: "TOO_MANY_REQUESTS", httpStatus: 429, requestId: req.requestId },
          },
        },
      });
    }

    return next();
  };
}

const limiters: Record<RateClass, ReturnType<typeof createLimiter>> = {
  generale: createLimiter({
    ...RATE_LIMITS.generale, // généreux pour un usage normal de lecture
    message: "Trop de requêtes, réessayez dans quelques minutes.",
  }),
  lourde: createLimiter({
    ...RATE_LIMITS.lourde, // bien plus strict : imports / enrichissements / synchronisations / exports
    message: "Limite atteinte pour les opérations d'import/enrichissement. Réessayez plus tard.",
  }),
};

export function trpcRateLimiter(req: Request, res: Response, next: NextFunction) {
  return limiters[classifyTrpcPath(req.path)](req, res, next);
}
