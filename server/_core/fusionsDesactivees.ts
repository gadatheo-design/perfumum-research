/**
 * Lot N1 : les anciens outils de fusion et de suppression de doublons sont
 * désactivés (server/fusions-desactivees.test.ts). Ils redirigeaient les liens
 * dans une liste fixe de tables, ou supprimaient une fiche et ses lignes au
 * lieu de les rediriger. Les fusions passent par deploy/nettoyage (lot N2).
 */
import { TRPCError } from "@trpc/server";
import { FUSIONS_DESACTIVEES } from "@shared/fusionsDesactivees";

/** Le refus d'une procédure désactivée, avant toute lecture de la base. */
export function fusionDesactivee(): never {
  throw new TRPCError({ code: "PRECONDITION_FAILED", message: FUSIONS_DESACTIVEES });
}
