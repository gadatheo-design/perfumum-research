/**
 * Lot N4b, 2.4 : la vue relations, en lecture.
 *
 * `voisins(type, id)` rend les liens d'un objet (plante, molécule, recette, matière, tabac,
 * article), groupés par relation : l'objet lié (type, id, nom, adresse), son sigle de provenance,
 * son statut et le nombre de preuves. Les liens P et ceux des notes de Ted ne vont qu'à
 * l'administration, sauf ceux d'un énoncé public (lot S1 : pont accepté, appui sur un article) ; les plantes et les fiches de bibliographie masquées sont écartées pour un
 * visiteur, et la fiche d'une plante masquée répond NOT_FOUND, comme son adresse (lot R1 : comme
 * celle d'une fiche de bibliographie masquée). Un groupe se lit par pages (`groupe`, `offset`,
 * `limit`). Sans la vue (migration du lot N4 pas jouée) : une réponse vide, jamais une erreur 500
 * (server/db/relationsVoisines.ts).
 *
 * Lot R1 : `pourquoi(a, b)` rend toutes les lignes de la vue qui relient a et b, dans les deux sens,
 * avec la preuve, l'origine et les détails de chacune (server/db/pourquoiCeLien.ts). Mêmes règles
 * de visibilité ; pour un visiteur, un type réservé, un énoncé non public, une plante masquée ou une
 * fiche masquée de part ou d'autre répond NOT_FOUND.
 *
 * Parcours 1 du lot X1 (25.12) : un lieu-période se met au centre, sans page ; pour un visiteur, il n'existe
 * que si un énoncé public le vise par un pont accepté. `fiche` : la plante d'où l'on vient, pour séparer les
 * notices d'un couple.
 *
 * Lot X1 : `sousGraphe(sélection)` rend la spécification de l'explorateur (server/db/sousGraphe.ts) autour
 * d'une plante, d'une molécule, d'un article ou d'un énoncé. Mêmes règles ; les sigles P et N demandés par
 * un visiteur sont ignorés.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { estEnoncePublic } from "../db/enoncesPublics";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasquees, plantesMasqueesPour } from "../db/plantesMasquees";
import { masqueDeLaRarete } from "../db/raretesMasquees";
import { voisinsDe } from "../db/relationsVoisines";
import { lireSousGraphe } from "../db/sousGraphe";
import { pourquoiCeLien } from "../db/pourquoiCeLien";
import { SQL_OFFSET_MAX } from "../db/sqlInt";
import { TYPES_D_OBJET, TYPES_RESERVES, TYPE_RESERVE_SAUF_PUBLIC, VOISINS_PAR_GROUPE_DEFAUT, VOISINS_PAR_GROUPE_MAX } from "../../shared/relations";
import { MARQUES_DE_RELATION_DEFAUT, MARQUES_DE_RELATION_MAX } from "../../shared/dessin/relations";
import { SIGLES_DE_L_ADMINISTRATION, SIGLES_PAR_DEFAUT, TYPES_DE_CENTRE, dateValide } from "../../shared/exploration";
import { PROVENANCES } from "../../shared/provenance";
import { POURQUOI_LIMITE_DEFAUT, POURQUOI_LIMITE_MAX, TYPES_DE_LA_VUE } from "../../shared/pourquoi";

const INTROUVABLE = () => new TRPCError({ code: "NOT_FOUND", message: "Fiche introuvable." });

const OBJET = z.object({ type: z.enum(TYPES_DE_LA_VUE), id: z.number().int().positive() });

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
      if (input.type === "plante" && plantes.has(input.id)) throw INTROUVABLE();
      const fiches = admin ? new Set<number>() : await fichesMasquees();
      if (input.type === "article" && fiches.has(input.id)) throw INTROUVABLE();
      return voisinsDe({
        ...input,
        admin,
        plantesMasquees: plantes,
        fichesMasquees: fiches,
      });
    }),

  pourquoi: publicProcedure
    .input(
      z.object({
        a: OBJET,
        b: OBJET,
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
        limit: z.number().int().min(1).max(POURQUOI_LIMITE_MAX).default(POURQUOI_LIMITE_DEFAUT),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      let fiches = new Set<number>();
      if (!admin) {
        const reserves = TYPES_RESERVES as readonly string[];
        if (reserves.includes(input.a.type) || reserves.includes(input.b.type)) throw INTROUVABLE();
        const plantes = await plantesMasqueesPour(ctx.user);
        fiches = await fichesMasquees();
        for (const x of [input.a, input.b]) {
          if (x.type === "plante" && plantes.has(x.id)) throw INTROUVABLE();
          if (x.type === "article" && fiches.has(x.id)) throw INTROUVABLE();
          if (x.type === TYPE_RESERVE_SAUF_PUBLIC && !(await estEnoncePublic(x.id))) throw INTROUVABLE();
          if (x.type === "rareté" && (await masqueDeLaRarete(x.id))) throw INTROUVABLE();
        }
      }
      return pourquoiCeLien({ ...input, admin, fichesMasquees: fiches });
    }),

  sousGraphe: publicProcedure
    .input(
      z.object({
        centre: z.object({ type: z.enum(TYPES_DE_CENTRE), id: z.number().int().positive() }),
        categories: z.array(z.string().max(80)).max(40).default([]),
        sigles: z.array(z.enum(PROVENANCES)).max(7).default([...SIGLES_PAR_DEFAUT]),
        profondeur: z.union([z.literal(1), z.literal(2)]).default(1),
        developper: z.object({ categorie: z.string().max(80), relation: z.string().max(80) }).nullable().default(null),
        depuis: z.string().refine(dateValide, "Une date AAAA-MM-JJ.").nullable().default(null),
        fiche: z.number().int().positive().nullable().default(null),
        limite: z.number().int().min(1).max(MARQUES_DE_RELATION_MAX).default(MARQUES_DE_RELATION_DEFAUT),
        offset: z.number().int().min(0).max(SQL_OFFSET_MAX).default(0),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const { type, id } = input.centre;
      const plantes = await plantesMasquees();
      const fiches = await fichesMasquees();
      if (!admin && ((type === "plante" && plantes.has(id)) || (type === "article" && fiches.has(id)))) throw INTROUVABLE();
      const spec = await lireSousGraphe({
        ...input,
        sigles: input.sigles.filter(s => admin || !SIGLES_DE_L_ADMINISTRATION.includes(s)),
        admin,
        plantesMasquees: plantes,
        fichesMasquees: fiches,
      });
      if (!spec) throw INTROUVABLE();
      return spec;
    }),
});
