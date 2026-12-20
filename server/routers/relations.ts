/**
 * Lot N4b, 2.4 : la vue relations, en lecture.
 *
 * `voisins(type, id)` rend les liens d'un objet (plante, molécule, recette, matière, tabac,
 * article), groupés par relation : l'objet lié (type, id, nom, adresse), son sigle de provenance,
 * son statut et le nombre de preuves. Les liens P et ceux des notes de Ted ne vont qu'à
 * l'administration ; les plantes et les fiches de bibliographie masquées sont écartées pour un
 * visiteur, et la fiche d'une plante masquée répond NOT_FOUND, comme son adresse. Un groupe se lit
 * par pages (`groupe`, `offset`, `limit`). Sans la vue (migration du lot N4 pas jouée) : une
 * réponse vide, jamais une erreur 500 (server/db/relationsVoisines.ts).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasqueesPour } from "../db/plantesMasquees";
import { voisinsDe } from "../db/relationsVoisines";
import { SQL_OFFSET_MAX } from "../db/sqlInt";
import { TYPES_D_OBJET, VOISINS_PAR_GROUPE_DEFAUT, VOISINS_PAR_GROUPE_MAX } from "../../shared/relations";

export const relationsRouter = router({
  voisins: publicProcedure
    .input(
      z.object({
        type: z.enum(TYPES_D_OBJET),
        id: z.number().int().positive(),
        groupe: z.string().max(80).optional(),
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
        limit: z.number().int().min(1).max(VOISINS_PAR_GROUPE_MAX).default(VOISINS_PAR_GROUPE_DEFAUT),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const plantes = await plantesMasqueesPour(ctx.user);
      if (input.type === "plante" && plantes.has(input.id)) throw new TRPCError({ code: "NOT_FOUND", message: "Fiche introuvable." });
      return voisinsDe({
        ...input,
        admin,
        plantesMasquees: plantes,
        fichesMasquees: admin ? new Set<number>() : await fichesMasquees(),
      });
    }),
});
