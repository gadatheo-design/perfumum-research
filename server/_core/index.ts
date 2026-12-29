import "dotenv/config";
import express from "express";
import { createServer } from "http";
import net from "net";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { registerOAuthRoutes } from "./oauth";
import { registerLocalAuthRoutes } from "./localAuth";
import { registerFilesRoute } from "./filesRoute";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { serveStatic } from "./static";
import { initWebSocket } from "./websocket";
import { jeuLocal } from "./jeuLocal";
import { corpusDesMots } from "../lexique/corpus";
import { essaiDesVocabulaires } from "../vocabulaires";
import { siteEnLectureSeule } from "./lectureSeule";
import { trpcRateLimiter } from "./rateLimiter";
import { bridgeConsoleToLogger, logger, shouldBridgeConsole } from "./logger";
import { registerHealthRoute } from "./health";
import { registerAccessGate } from "./accessGate";
import { registerFichesAbsorbees } from "./fichesAbsorbees";
import { registerPlantesMasquees } from "./plantesMasqueesAdresse";
import { interrompreLotsEnCours } from "../litterature/lotusEnMasse";
import { registerCompression } from "./compression";
import { closeAllPools } from "../db/mysqlPool";
import { demarrerFileAutomatique } from "../litterature/file";
import { registerExportsRoute } from "../exports/bibliographieBib";
import {
  registerErrorHandler,
  registerHttpLogging,
  registerProcessHandlers,
} from "./httpLogging";
import cors from "cors";

function isPortAvailable(port: number): Promise<boolean> {
  return new Promise(resolve => {
    const server = net.createServer();
    server.listen(port, () => {
      server.close(() => resolve(true));
    });
    server.on("error", () => resolve(false));
  });
}

async function findAvailablePort(startPort: number = 3000): Promise<number> {
  for (let port = startPort; port < startPort + 20; port++) {
    if (await isPortAvailable(port)) {
      return port;
    }
  }
  throw new Error(`No available port found starting from ${startPort}`);
}

async function startServer() {
  // Les `console.*` des routeurs passent par le journal structuré (niveau,
  // horodatage, identifiant de requête). Mode autonome, ou LOG_CONSOLE=json.
  if (shouldBridgeConsole()) bridgeConsoleToLogger();

  const app = express();
  const server = createServer(app);

  // Vérification de santé, avant tout le reste : elle ne dépend de rien
  // (ni base, ni session) et n'encombre pas le journal des requêtes, alors
  // que l'hébergeur l'appelle toutes les 30 secondes.
  registerHealthRoute(app);

  // Journalisation ensuite : on veut voir même les requêtes rejetées
  // par les middlewares suivants (corps trop volumineux, quota atteint…).
  registerHttpLogging(app);

  // Derrière un proxy (Render, Caddy…), l'adresse du visiteur arrive dans
  // X-Forwarded-For. Sans ce réglage, tous les visiteurs partagent l'adresse
  // du proxy, donc un seul compteur pour les limites de débit et d'essais.
  // Non défini : comportement inchangé. Valeur : nombre de proxys de confiance.
  const trustProxy = Number(process.env.TRUST_PROXY);
  if (Number.isInteger(trustProxy) && trustProxy > 0) {
    app.set("trust proxy", trustProxy);
  }

  // Compression gzip des réponses : avant la porte d'accès et toutes les
  // routes, pour couvrir aussi bien l'API que le client compilé.
  registerCompression(app);

  // Porte d'accès privée (SITE_ACCESS_PASSWORD). Placée avant les analyseurs
  // de corps et toutes les routes : sans laissez-passer, rien d'autre que
  // /healthz, /acces et /robots.txt n'est atteint. Sans la variable, cet
  // appel ne monte rien.
  if (registerAccessGate(app)) {
    logger.info("porte d'accès privée active");
  }
  // Configure body parser with larger size limit for file uploads
  app.use(express.json({ limit: "50mb" }));
  app.use(express.urlencoded({ limit: "50mb", extended: true }));
  
  // OAuth callback under /api/oauth/callback
  registerOAuthRoutes(app);

  // Connexion autonome (mode standalone uniquement). En mode "manus", cet
  // appel ne monte aucune route : le comportement existant est inchangé.
  registerLocalAuthRoutes(app);
  
  // CORS pour les endpoints p5data — permet l'accès depuis editor.p5js.org
  // et d'autres origines (localhost, fichiers locaux, etc.)
  const p5Cors = cors({
    origin: true, // Accepter toutes les origines pour les endpoints p5data (données publiques)
    methods: ["GET", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    credentials: false,
  });
  
  // Appliquer CORS uniquement aux routes p5data
  // Le middleware CORS doit intercepter les requêtes OPTIONS AVANT tRPC
  app.use("/api/trpc/p5data", p5Cors);
  app.options("/api/trpc/p5data*", p5Cors); // Pré-vol CORS explicite

  // Fichiers stockés, servis sous une URL stable (voir ./filesRoute.ts).
  // Monté AVANT le repli SPA pour ne pas être intercepté par celui-ci.
  registerFilesRoute(app);

  // L'export BibTeX complet, un fichier daté gardé en cache (finitions L3, 15.12).
  // Avant le repli SPA, comme les fichiers.
  registerExportsRoute(app);

  // Lot 2 — Rate limiting sur toute l'API tRPC (voir ./rateLimiter.ts)
  app.use("/api/trpc", trpcRateLimiter);

  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
      // Le client ne reçoit qu'un message et l'identifiant de la requête :
      // le détail (procédure, cause, pile) est écrit ici.
      onError({ error, path, type, req }) {
        const context = {
          requestId: (req as express.Request).requestId,
          procedure: path,
          type,
          code: error.code,
        };
        if (error.code === "INTERNAL_SERVER_ERROR") {
          logger.error("procédure en échec", { ...context, error: error.cause ?? error });
        } else if (error.code !== "BAD_REQUEST" && error.code !== "NOT_FOUND" && error.code !== "UNAUTHORIZED") {
          logger.warn("procédure refusée", { ...context, message: error.message });
        }
      },
    })
  );
  // Lot N2 : l'adresse d'une fiche absorbée par une fusion renvoie (301) vers
  // la fiche gardée. Avant le repli de l'application, après l'API.
  registerFichesAbsorbees(app);
  // Lot N3d, C10 : /plantes/:id d'une fiche masquée répond 404 à un visiteur.
  registerPlantesMasquees(app);

  // development mode uses Vite, production mode uses static files.
  // L'import de ./vite est DYNAMIQUE et volontairement placé ici : ce module
  // dépend de Vite (dépendance de développement). Un import statique le
  // ferait apparaître dans le bundle de production, qui ne pourrait alors
  // plus démarrer sans les dépendances de développement installées.
  if (process.env.NODE_ENV === "development") {
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // Doit être enregistré APRÈS toutes les routes : Express sélectionne le
  // gestionnaire d'erreurs par ordre de déclaration.
  registerErrorHandler(app);

  // Initialiser le WebSocket pour la collaboration temps réel
  initWebSocket(server);

  const preferredPort = parseInt(process.env.PORT || "3000");
  const port = await findAvailablePort(preferredPort);

  if (port !== preferredPort) {
    logger.warn("port occupé, repli", { demandé: preferredPort, utilisé: port });
  }

  server.listen(port, () => {
    logger.info("serveur démarré", {
      url: `http://localhost:${port}/`,
      env: process.env.NODE_ENV ?? "development",
    });
  });

  const { etat, message } = jeuLocal();
  if (message) logger[etat === "lu" ? "info" : "warn"](message);

  // Lot M1 : le corpus des mots, lu et vérifié une fois.
  const mots = corpusDesMots();
  logger[mots.corpus ? "info" : "warn"](mots.message);

  // Essai SKOS : les vocabulaires externes, muets sans leur variable.
  for (const m of essaiDesVocabulaires().messages) logger.info(m);

  if (siteEnLectureSeule()) logger.info("site d'essai en lecture seule : aucune mutation, aucune écriture au démarrage");

  // Lot N2 (point 1 du brief 39) : au démarrage rien ne tourne ; un lot de littérature resté
  // « en cours » a été coupé par un redémarrage et devient « interrompu » (à reprendre ou à
  // abandonner). Sans base ou sans la table, rien.
  if (process.env.DATABASE_URL && !siteEnLectureSeule()) {
    interrompreLotsEnCours().then(
      n => n && logger.info("lots de littérature coupés par un redémarrage : interrompus", { n }),
      err => logger.warn("lots de littérature : passage à « interrompu » impossible", { message: err instanceof Error ? err.message : String(err) })
    );
  }

  // Lot L3 : passage horaire de la file des liens de littérature, seulement si
  // LITTERATURE_FILE_AUTO=1 (inactif sinon ; la page d'administration le lance à la main).
  if (!siteEnLectureSeule() && demarrerFileAutomatique()) logger.info("file des liens de littérature : passage automatique toutes les heures");

  // Arrêt propre (Render, Docker envoient SIGTERM avant de couper) : plus de
  // nouvelles requêtes, puis fermeture des connexions MySQL avec COM_QUIT.
  // Sans cela, chaque redéploiement laissait côté base une erreur de lecture
  // par connexion ouverte. Au-delà de 10 s, on sort quand même.
  let stopping = false;
  const shutdown = (signal: string) => {
    if (stopping) return;
    stopping = true;
    logger.info("arrêt demandé", { signal });
    setTimeout(() => process.exit(0), 10_000).unref();
    server.close();
    void closeAllPools().finally(() => process.exit(0));
  };
  process.once("SIGTERM", () => shutdown("SIGTERM"));
  process.once("SIGINT", () => shutdown("SIGINT"));
}

registerProcessHandlers();

startServer().catch(error => {
  logger.error("échec du démarrage du serveur", { error });
  process.exit(1);
});
