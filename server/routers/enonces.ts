/**
 * Lot S1 : les énoncés du projet, en lecture publique (décision de Ted, 24.12).
 *
 * `liste`, `carte` et `parObjet` rendent la même chose à un visiteur et à un administrateur : les
 * seuls énoncés publics, leurs ponts acceptés et leurs notices publiques (server/db/enoncesPublics.ts).
 * L'administration a ses propres lectures, complètes : sourcesTed.enonces.*. Aucune écriture ici.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { carteDUnEnoncePublic, enoncesDUnObjet, listeDesEnoncesPublics, ouRien } from "../db/enoncesPublics";
import { estMasquee } from "../db/fichesMasquees";
import { withMysqlConnection } from "../db/mysqlPool";
import { plantesMasquees } from "../db/plantesMasquees";
import { SQL_OFFSET_MAX } from "../db/sqlInt";
import { ENONCES_PAR_PAGE, ENONCES_PAR_PAGE_MAX, OBJETS_DES_ENONCES } from "../../shared/enonces";

const INTROUVABLE = (message: string) => new TRPCError({ code: "NOT_FOUND", message });
const ID = z.number().int().positive();
const PAGE = {
  limite: z.number().int().min(1).max(ENONCES_PAR_PAGE_MAX).default(ENONCES_PAR_PAGE),
  decalage: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
};

export const enoncesRouter = router({
  liste: publicProcedure
    .input(
      z
        .object({
          echelle: z.string().max(255).optional(),
          statut: z.string().max(30).optional(),
          typeRelation: z.string().max(100).optional(),
          axeId: ID.optional(),
          themeId: ID.optional(),
          q: z.string().max(200).optional(),
          ...PAGE,
        })
        .default({ limite: ENONCES_PAR_PAGE, decalage: 0 })
    )
    .query(({ input }) =>
      ouRien(() => withMysqlConnection(conn => listeDesEnoncesPublics(conn, input)), {
        lignes: [],
        total: 0,
        decalage: 0,
        suivant: null,
        filtres: { statuts: [], echelles: [], typesRelation: [], axes: [] },
      })
    ),

  carte: publicProcedure.input(z.object({ id: ID })).query(async ({ input }) => {
    const carte = await ouRien(() => withMysqlConnection(conn => carteDUnEnoncePublic(conn, input.id)), null);
    if (!carte) throw INTROUVABLE("Énoncé introuvable.");
    return carte;
  }),

  parObjet: publicProcedure.input(z.object({ type: z.enum(OBJETS_DES_ENONCES), id: ID, ...PAGE })).query(async ({ input }) => {
    if (input.type === "plante" && (await plantesMasquees()).has(input.id)) throw INTROUVABLE("Fiche introuvable.");
    if (input.type === "article" && (await estMasquee(input.id))) throw INTROUVABLE("Fiche introuvable.");
    return ouRien(() => withMysqlConnection(conn => enoncesDUnObjet(conn, input)), { lignes: [], total: 0, decalage: 0, suivant: null });
  }),
});
