import express, { type Express } from "express";
import fs from "fs";
import path from "path";
import { pageAvecBandeau, siteEnLectureSeule } from "./lectureSeule";

/**
 * Sert le client compilé (dist/public) en production.
 *
 * Volontairement séparé de `./vite` : ce module ne doit dépendre d'aucun
 * paquet de développement, pour qu'une image de production installée avec
 * `pnpm install --prod` (donc sans Vite) puisse démarrer. `./vite` n'est
 * chargé qu'en mode développement, par import dynamique.
 */
export function serveStatic(app: Express) {
  const distPath =
    process.env.NODE_ENV === "development"
      ? path.resolve(import.meta.dirname, "../..", "dist", "public")
      : path.resolve(import.meta.dirname, "public");

  if (!fs.existsSync(distPath)) {
    console.error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`
    );
  }

  // Lot X1 : sur le site d'essai, la page d'entrée porte la balise du bandeau, « / » et « /index.html » compris.
  const lectureSeule = siteEnLectureSeule();
  const pageDEssai = lectureSeule ? pageAvecBandeau(fs.readFileSync(path.resolve(distPath, "index.html"), "utf8")) : "";
  if (lectureSeule) app.get(["/", "/index.html"], (_req, res) => void res.type("html").send(pageDEssai));

  app.use(express.static(distPath));

  // fall through to index.html if the file doesn't exist. Le statut posé avant (404 d'une fiche de
  // plante masquée : server/_core/plantesMasqueesAdresse.ts) est gardé.
  app.use("*", (_req, res) => {
    res.status(res.locals.statutHttp ?? 200);
    if (lectureSeule) return void res.type("html").send(pageDEssai);
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}
