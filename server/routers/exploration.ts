/**
 * Lot X1 : chercher une graphie, et comparer deux fiches par une relation. Lecture publique : la visibilité s'applique avant tout compte (server/db/comparer.ts) ; une fiche masquée répond
 * NOT_FOUND à un visiteur, comme une fiche absente ; ses sigles P et N sont ignorés. Aucun plafond.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { getPlantCataloguePage } from "../db/catalogue-plantes";
import { chercherUneGraphie } from "../db/chercherUneGraphie";
import { comparerDeuxFiches } from "../db/comparer";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasquees } from "../db/plantesMasquees";
import { RELATIONS_A_COMPARER, SIGLES_DE_L_ADMINISTRATION, SIGLES_PAR_DEFAUT, TYPES_COMPARABLES, relationsComparables } from "../../shared/exploration";
import { PROVENANCES } from "../../shared/provenance";

const FICHES_PROPOSEES_MAX = 20;
const FICHE = z.object({ type: z.enum(TYPES_COMPARABLES), id: z.number().int().positive() });
const SIGLES = z.array(z.enum(PROVENANCES)).max(7).default([...SIGLES_PAR_DEFAUT]);
const RELATION = z.enum(RELATIONS_A_COMPARER);

const RELATION_COMMUNE = "Ces deux fiches n'ont pas cette relation en commun.";
const commune = (d: { a: { type: string }; b: { type: string }; relation: z.infer<typeof RELATION> }) => relationsComparables(d.a.type, d.b.type).includes(d.relation);

export const explorationRouter = router({
  // Une graphie, telle quelle, dans toute écriture ; vingt résultats par type, avec les totaux.
  chercher: publicProcedure.input(z.object({ q: z.string().max(80).refine(q => q.trim().length > 0, "Une graphie est attendue.") })).query(async ({ ctx, input }) =>
    chercherUneGraphie(input.q.trim(), { admin: !masquerPour(ctx.user), plantesMasquees: await plantesMasquees() })
  ),

  // Les fiches plante à comparer, par leur nom : vingt au plus, jamais une fiche masquée, même pour l'administration.
  fichesAComparer: publicProcedure.input(z.object({ q: z.string().trim().min(2).max(80) })).query(async ({ input }) => {
    const page = await getPlantCataloguePage({ filters: { search: input.q }, limit: FICHES_PROPOSEES_MAX, offset: 0, masquees: await plantesMasquees() });
    return { total: page.total, fiches: page.items.map(p => ({ id: p.id, nom: p.name, nomLatin: p.latinName, nature: p.nature })) };
  }),

  comparer: publicProcedure
    .input(
      z.object({
        a: FICHE,
        b: FICHE,
        relation: RELATION,
        suivi: z.object({ type: RELATION, id: z.number().int().positive() }).nullable().default(null),
        sigles: SIGLES,
        avant: z.object({ a: FICHE, b: FICHE, relation: RELATION, sigles: SIGLES }).refine(commune, RELATION_COMMUNE).nullable().default(null),
      }).refine(commune, RELATION_COMMUNE)
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const permis = <T extends { sigles: (typeof PROVENANCES)[number][] }>(d: T): T => ({ ...d, sigles: d.sigles.filter(s => s !== "D" && (admin || !SIGLES_DE_L_ADMINISTRATION.includes(s))) });
      const rendue = await comparerDeuxFiches({ ...permis(input), avant: input.avant && permis(input.avant) }, { admin, plantesMasquees: await plantesMasquees(), fichesMasquees: await fichesMasquees() });
      if (!rendue) throw new TRPCError({ code: "NOT_FOUND", message: "Une des deux fiches n'existe pas, ou n'est pas publique." });
      return rendue;
    }),
});
