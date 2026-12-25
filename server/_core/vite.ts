import { type Express } from "express";
import fs from "fs";
import { type Server } from "http";
import { nanoid } from "nanoid";
import path from "path";
import { createServer as createViteServer } from "vite";
import viteConfig from "../../vite.config";
import { pageAvecBandeau } from "./lectureSeule";

/**
 * Serveur de développement Vite (middleware + HMR).
 *
 * Ce module importe Vite, une dépendance de développement : il ne doit donc
 * être chargé QUE lorsque NODE_ENV vaut "development", par import dynamique
 * depuis index.ts. Un import statique ferait apparaître `require("vite")`
 * dans le bundle de production et casserait toute image installée sans les
 * dépendances de développement.
 *
 * Le service des fichiers statiques vit dans ./static.ts, sans dépendance
 * à Vite.
 */
export async function setupVite(app: Express, server: Server) {
  const serverOptions = {
    middlewareMode: true,
    hmr: { server },
    allowedHosts: true as const,
  };

  const vite = await createViteServer({
    ...viteConfig,
    configFile: false,
    server: serverOptions,
    appType: "custom",
  });

  app.use(vite.middlewares);
  app.use("*", async (req, res, next) => {
    const url = req.originalUrl;

    try {
      const clientTemplate = path.resolve(
        import.meta.dirname,
        "../..",
        "client",
        "index.html"
      );

      // always reload the index.html file from disk incase it changes
      let template = await fs.promises.readFile(clientTemplate, "utf-8");
      template = template.replace(
        `src="/src/main.tsx"`,
        `src="/src/main.tsx?v=${nanoid()}"`
      );
      const page = await vite.transformIndexHtml(url, pageAvecBandeau(template));
      res.status(res.locals.statutHttp ?? 200).set({ "Content-Type": "text/html" }).end(page);
    } catch (e) {
      vite.ssrFixStacktrace(e as Error);
      next(e);
    }
  });
}
