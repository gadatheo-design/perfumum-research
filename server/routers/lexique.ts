/**
 * Lot M1 : les mots de l'odeur, en lecture publique. Tout vient de `research/mots/mots.json`
 * (server/lexique/corpus.ts) ; la base n'est lue que pour ne pas mener à une fiche plante masquée.
 * Aucune écriture.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { plantesMasqueesPour } from "../db/plantesMasquees";
import { chercherDesMots } from "../lexique/chercher";
import { corpusDesMots, type Corpus } from "../lexique/corpus";
import { lireUnMot, listeDesMots, motsDeLObjet, plantesDuMot } from "../lexique/fiche";
import { RECHERCHE_MAX, TYPES_D_OBJET_DES_MOTS } from "../../shared/lexique";

function corpus(): Corpus {
  const c = corpusDesMots().corpus;
  if (!c) throw new TRPCError({ code: "SERVICE_UNAVAILABLE", message: "Le corpus des mots est indisponible." });
  return c;
}

export const lexiqueRouter = router({
  liste: publicProcedure.query(() => listeDesMots(corpus())),

  lire: publicProcedure.input(z.object({ cle: z.string().min(1).max(60) })).query(async ({ ctx, input }) => {
    const c = corpus();
    const plantes = plantesDuMot(c, input.cle);
    // Sans la base, la fiche se lit quand même ; elle ne mène alors à aucune plante.
    const sansPage = plantes.length ? await plantesMasqueesPour(ctx.user).catch(() => new Set(plantes)) : new Set<number>();
    const fiche = lireUnMot(c, input.cle, sansPage);
    if (!fiche) throw new TRPCError({ code: "NOT_FOUND", message: "Ce mot n'est pas dans le corpus." });
    return fiche;
  }),

  chercher: publicProcedure.input(z.object({ q: z.string().max(RECHERCHE_MAX) })).query(({ input }) => chercherDesMots(corpus(), input.q)),

  deLObjet: publicProcedure.input(z.object({ type: z.enum(TYPES_D_OBJET_DES_MOTS), id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const mots = motsDeLObjet(corpus(), input.type, input.id);
    if (mots.length && input.type === "plante" && (await plantesMasqueesPour(ctx.user)).has(input.id)) throw new TRPCError({ code: "NOT_FOUND", message: "Fiche introuvable." });
    return mots;
  }),
});
