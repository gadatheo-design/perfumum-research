/**
 * Lot N2, étape 2 : la page publique d'une fiche absorbée par une fusion
 * (deploy/nettoyage/n2-fusions.mjs) renvoie, par une redirection permanente,
 * vers la fiche gardée. La correspondance se lit dans la table `fusions`
 * (chaînes suivies : A absorbée par B, B absorbée par C → C).
 *
 * Monté après l'API et avant le repli de l'application : il ne voit que les
 * GET et HEAD d'une adresse de fiche. Sans la table `fusions` (migration du
 * lot N2 non jouée), il laisse tout passer. Un résultat, trouvé ou non, est
 * gardé dix minutes.
 */
import type { Express, NextFunction, Request, Response } from "express";
import { withMysqlConnection } from "../db/mysqlPool";
import { logger } from "./logger";

export type TableDeFiche = "plants" | "molecules" | "recettes" | "raw_materials";

/** Les adresses publiques d'une fiche, par table (routes de App.tsx). */
export const ADRESSES_DE_FICHES: ReadonlyArray<{ table: TableDeFiche; route: string; motif: RegExp; prefixe: string }> = [
  { table: "plants", route: "/plantes/:id", motif: /^\/plantes\/(\d+)(\/.*)?$/, prefixe: "/plantes/" },
  { table: "molecules", route: "/molecules/:id", motif: /^\/molecules\/(\d+)(\/.*)?$/, prefixe: "/molecules/" },
  { table: "recettes", route: "/recette/:id", motif: /^\/recette\/(\d+)(\/.*)?$/, prefixe: "/recette/" },
  { table: "raw_materials", route: "/matieres-premieres/:id", motif: /^\/matieres-premieres\/(\d+)(\/.*)?$/, prefixe: "/matieres-premieres/" },
];

type Suivre = (table: TableDeFiche, id: number) => Promise<number | null>;

/** La fiche qui reste d'une fiche absorbée, en suivant les fusions ; null si elle n'a pas été absorbée. */
export async function suivreFusions(table: TableDeFiche, id: number): Promise<number | null> {
  return withMysqlConnection(async conn => {
    let courant = id;
    let trouve = false;
    for (let i = 0; i < 20; i++) {
      const [lignes] = (await conn.query("SELECT garde_id FROM fusions WHERE table_nom = ? AND absorbe_id = ? ORDER BY id DESC LIMIT 1", [
        table,
        courant,
      ])) as unknown as [Array<{ garde_id: number }>];
      if (!lignes.length || Number(lignes[0].garde_id) === courant) break;
      courant = Number(lignes[0].garde_id);
      trouve = true;
    }
    return trouve ? courant : null;
  });
}

const DUREE_MS = 10 * 60_000;
const TAILLE_MAX = 5_000;

export function registerFichesAbsorbees(app: Express, { suivre = suivreFusions }: { suivre?: Suivre } = {}): void {
  const cache = new Map<string, { vers: number | null; jusqua: number }>();
  let tableAbsente = false;

  const lire = async (table: TableDeFiche, id: number): Promise<number | null> => {
    if (tableAbsente) return null;
    const cle = `${table}:${id}`;
    const vu = cache.get(cle);
    if (vu && vu.jusqua > Date.now()) return vu.vers;
    let vers: number | null = null;
    try {
      vers = await suivre(table, id);
    } catch (erreur) {
      const code = (erreur as { code?: string })?.code;
      if (code === "ER_NO_SUCH_TABLE") tableAbsente = true;
      else logger.warn("fusions : lecture impossible, pas de redirection", { table, id, message: (erreur as Error)?.message });
      return null;
    }
    if (cache.size >= TAILLE_MAX) cache.clear();
    cache.set(cle, { vers, jusqua: Date.now() + DUREE_MS });
    return vers;
  };

  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    const adresse = ADRESSES_DE_FICHES.find(a => a.motif.test(req.path));
    if (!adresse) return next();
    const [, brut, suite = ""] = req.path.match(adresse.motif)!;
    const id = Number(brut);
    if (!Number.isSafeInteger(id)) return next();
    lire(adresse.table, id).then(
      vers => {
        if (vers === null || vers === id) return next();
        const requete = req.originalUrl.includes("?") ? req.originalUrl.slice(req.originalUrl.indexOf("?")) : "";
        res.redirect(301, `${adresse.prefixe}${vers}${suite}${requete}`);
      },
      () => next()
    );
  });
}
