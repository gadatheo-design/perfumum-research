/**
 * Lot X1 : comparer deux fiches (plante, molécule, article, énoncé) par une relation qu'elles ont en commun. Lecture
 * publique : la visibilité s'applique avant tout compte (server/db/comparer.ts) ; une fiche masquée répond
 * NOT_FOUND à un visiteur, comme une fiche absente ; ses sigles P et N sont ignorés. Aucun plafond.
 *
 * Parcours 2 : chercher une graphie (server/db/formes.ts), sans ses espaces de bord. La réponse est la même pour
 * tout le monde : énoncés publics seulement, aucune plante masquée ; vingt résultats par groupe. Parcours 3 : les
 * mots du corpus que cette graphie écrit, à part (server/db/motsDesFiches.ts).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { publicProcedure, router } from "../_core/trpc";
import { getPlantCataloguePage } from "../db/catalogue-plantes";
import { comparerDeuxFiches } from "../db/comparer";
import { chercherUneGraphie } from "../db/formes";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasquees } from "../db/plantesMasquees";
import { RELATIONS_A_COMPARER, SIGLES_DE_L_ADMINISTRATION, SIGLES_PAR_DEFAUT, TYPES_COMPARABLES, relationsComparables } from "../../shared/exploration";
import { RECHERCHE_MAX, estCherchable, rogner } from "../../shared/formes";
import { PROVENANCES } from "../../shared/provenance";

const FICHES_PROPOSEES_MAX = 20;
const FICHE = z.object({ type: z.enum(TYPES_COMPARABLES), id: z.number().int().positive() });
const SIGLES = z.array(z.enum(PROVENANCES)).max(7).default([...SIGLES_PAR_DEFAUT]);
const RELATION = z.enum(RELATIONS_A_COMPARER);
const RELATION_COMMUNE = "Ces deux fiches n'ont pas cette relation en commun.";
const commune = (d: { a: { type: string }; b: { type: string }; relation: z.infer<typeof RELATION> }) => relationsComparables(d.a.type, d.b.type).includes(d.relation);

export const explorationRouter = router({
  // Les fiches plante à comparer, par leur nom : vingt au plus, jamais une fiche masquée, même pour l'administration.
  fichesAComparer: publicProcedure.input(z.object({ q: z.string().trim().min(2).max(80) })).query(async ({ input }) => {
    const page = await getPlantCataloguePage({ filters: { search: input.q }, limit: FICHES_PROPOSEES_MAX, offset: 0, masquees: await plantesMasquees() });
    return { total: page.total, fiches: page.items.map(p => ({ id: p.id, nom: p.name, nomLatin: p.latinName, nature: p.nature })) };
  }),

  chercher: publicProcedure
    .input(z.object({ q: z.string().max(8 * RECHERCHE_MAX).transform(rogner).refine(estCherchable, `Une graphie de 1 à ${RECHERCHE_MAX} caractères.`) }))
    .query(({ input }) => chercherUneGraphie(input.q)),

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
