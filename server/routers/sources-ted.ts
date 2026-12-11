/**
 * Lot L2 : les sources de Ted, dans l'administration. Tout est réservé
 * (adminProcedure) ; rien de ce routeur n'est public.
 *
 * Étape 2 : l'import du paquet « perfumum-lot-notion/1 » en deux temps
 * (aperçu, qui n'écrit rien ; application, avec un journal).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, router } from "../_core/trpc";
import { withMysqlConnection } from "../db/mysqlPool";
import { sqlInt } from "../db/sqlInt";
import { apercuImport, appliquerImport, EmpreinteDifferente, PaquetIllisible } from "../sources/import";

/** 40 Mo de texte : le paquet du 11.12 en fait quelques-uns. */
const TEXTE_PAQUET = z.string().min(2).max(40_000_000);

export const sourcesTedRouter = router({
  /** Lit le paquet et la base ; N'ÉCRIT RIEN. Mutation : le paquet est gros. */
  apercu: adminProcedure
    .input(z.object({ texte: TEXTE_PAQUET, nomFichier: z.string().max(255).optional() }))
    .mutation(async ({ input, ctx }) =>
      withMysqlConnection(conn => apercuImport(conn, input.texte, { userId: ctx.user.id }))
    ),

  /** Écrit le paquet dont l'aperçu a donné l'empreinte. */
  appliquer: adminProcedure
    .input(
      z.object({
        texte: TEXTE_PAQUET,
        empreinte: z.string().regex(/^[0-9a-f]{64}$/),
        nomFichier: z.string().max(255).optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      try {
        return await withMysqlConnection(conn =>
          appliquerImport(conn, input.texte, {
            empreinteAttendue: input.empreinte,
            userId: ctx.user.id,
            nomFichier: input.nomFichier ?? null,
          })
        );
      } catch (error) {
        if (error instanceof EmpreinteDifferente) throw new TRPCError({ code: "CONFLICT", message: error.message });
        if (error instanceof PaquetIllisible) throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
        throw error;
      }
    }),

  /** Les derniers imports, du plus récent au plus ancien. */
  imports: adminProcedure
    .input(z.object({ limite: z.number().int().min(1).max(200).default(50) }).optional())
    .query(async ({ input }) => {
      const limite = sqlInt(input?.limite ?? 50, { min: 1, max: 200 });
      return withMysqlConnection(async conn => {
        const [rows] = await conn.query(
          `SELECT i.id, i.empreinte, i.format, i.paquet_cree_le AS paquetCreeLe, i.paquet_origine AS paquetOrigine,
                  i.nom_fichier AS nomFichier, i.statut, i.comptes, i.applique_par AS appliquePar, i.debut, i.fin,
                  (SELECT COUNT(*) FROM sources_import_journal j WHERE j.import_id = i.id) AS lignesJournal
             FROM sources_imports i ORDER BY i.id DESC LIMIT ${limite}`
        );
        return rows as Array<{
          id: number;
          empreinte: string;
          format: string;
          paquetCreeLe: string | null;
          paquetOrigine: string | null;
          nomFichier: string | null;
          statut: string;
          comptes: unknown;
          appliquePar: number | null;
          debut: Date;
          fin: Date | null;
          lignesJournal: number;
        }>;
      });
    }),

  /** Le journal d'un import. */
  journal: adminProcedure.input(z.object({ importId: z.number().int().positive() })).query(async ({ input }) =>
    withMysqlConnection(async conn => {
      const [imports] = await conn.query(
        `SELECT id, empreinte, format, paquet_cree_le AS paquetCreeLe, paquet_origine AS paquetOrigine,
                nom_fichier AS nomFichier, statut, comptes, applique_par AS appliquePar, debut, fin
           FROM sources_imports WHERE id = ?`,
        [input.importId]
      );
      const [lignes] = await conn.query(
        "SELECT rang, action, objet, cle, detail FROM sources_import_journal WHERE import_id = ? ORDER BY rang",
        [input.importId]
      );
      return {
        import: ((imports as Record<string, unknown>[])[0] ?? null) as null | {
          id: number;
          empreinte: string;
          format: string;
          paquetCreeLe: string | null;
          paquetOrigine: string | null;
          nomFichier: string | null;
          statut: string;
          comptes: unknown;
          appliquePar: number | null;
          debut: Date;
          fin: Date | null;
        },
        lignes: lignes as Array<{ rang: number; action: string; objet: string; cle: string | null; detail: string | null }>,
      };
    })
  ),
});
