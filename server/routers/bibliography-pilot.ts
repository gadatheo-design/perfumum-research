/**
 * Le pilote de la littérature reliée (lot L, étape 2) : /admin/bibliographie/pilote.
 *
 * Quatre procédures, toutes réservées à l'administration, et aucune n'écrit en base :
 *   - chercher     : trouver une plante, une molécule ou un axe par son nom ou son identifiant ;
 *   - lancer       : faire tourner les méthodes A à E et rendre les candidats ;
 *   - progression  : où en est un passage lancé (la page l'interroge pendant qu'il tourne) ;
 *   - controlerLesDoi : lire tous les DOI de bibliography_entries auprès d'OpenAlex.
 *
 * « lancer » et « controlerLesDoi » sont des mutations parce qu'elles sont lancées par un bouton et
 * durent jusqu'à une minute, pas parce qu'elles écrivent : elles ne font que lire
 * (server/bibliographie/base.ts refuse toute instruction qui n'est pas un SELECT).
 */
import { z } from "zod";
import { adminProcedure, router } from "../_core/trpc";
import { chercherEntites, lecteurDuSite } from "../bibliographie/base";
import { controlerTousLesDoi, lancerPilote, progressionDe } from "../bibliographie/pilote";

const typeDEntite = z.enum(["plante", "molecule", "axe"]);
const passageId = z.string().regex(/^[A-Za-z0-9-]{8,64}$/);
const maxAppelsOpenAlex = z.number().int().min(0).max(50).optional();

export const bibliographyPilotRouter = router({
  chercher: adminProcedure
    .input(z.object({ type: typeDEntite, saisie: z.string().trim().min(1).max(200) }))
    .query(({ input }) => chercherEntites(lecteurDuSite, input.type, input.saisie)),

  lancer: adminProcedure
    .input(z.object({ type: typeDEntite, id: z.number().int().positive(), passageId: passageId.optional(), maxAppelsOpenAlex }))
    .mutation(({ input }) => lancerPilote(input)),

  progression: adminProcedure.input(z.object({ passageId })).query(({ input }) => progressionDe(input.passageId)),

  controlerLesDoi: adminProcedure
    .input(z.object({ maxAppelsOpenAlex }).optional())
    .mutation(({ input }) => controlerTousLesDoi({ maxAppelsOpenAlex: input?.maxAppelsOpenAlex })),
});
