import { z } from "zod";
import { publicProcedure, router } from "../_core/trpc";
import * as db from "../db";
import { plantesMasqueesPour } from "../db/plantesMasquees";
import { glossaireHorsPublic, lireUnConcept, listeDesConcepts } from "../concepts/lecture";
import { conceptsOdeuropaDuQid, qidDeLaFiche } from "../concepts/odeuropa";

const texte = (val: unknown) => {
  if (typeof val !== "string") throw new Error("Expected string");
  return val;
};

/** Lot V1 : une ligne dont Ted a retiré le concept, ou l'a mis en attente, n'est plus publique ici non plus. */
async function publiques<T extends { id: number }>(lignes: T[]): Promise<T[]> {
  const hors = await glossaireHorsPublic();
  return hors.size ? lignes.filter(l => !hors.has(l.id)) : lignes;
}

export const glossaryRouter = router({
  list: publicProcedure.query(async () => publiques(await db.getAllGlossaryTerms())),
  search: publicProcedure.input(texte).query(async ({ input }) => publiques(await db.searchGlossaryTerms(input))),
  getByCategory: publicProcedure.input(texte).query(async ({ input }) => publiques(await db.getGlossaryTermsByCategory(input))),

  /** Lot V1 : les concepts publiés ; vide tant qu'il n'y en a pas, et la page lit alors `list`. */
  concepts: publicProcedure.query(() => listeDesConcepts()),
  /** Un concept publié, ou null : une clé inconnue, un brouillon et un concept retiré se répondent pareil. */
  concept: publicProcedure.input(z.object({ cle: z.string().min(1).max(100) })).query(({ input }) => lireUnConcept(input.cle)),
  /** Les concepts d'Odeuropa qui portent le même identifiant Wikidata qu'une fiche : calculé (D), jamais enregistré. */
  odeuropa: publicProcedure.input(z.object({ type: z.enum(["plante", "matière"]), id: z.number().int().positive() })).query(async ({ ctx, input }) => {
    const qid = await qidDeLaFiche(input.type, input.id, await plantesMasqueesPour(ctx.user));
    const concepts = conceptsOdeuropaDuQid(qid);
    return concepts.length ? { qid, concepts } : { qid: null, concepts: [] };
  }),
});
