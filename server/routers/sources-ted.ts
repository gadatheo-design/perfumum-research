/**
 * Lot L2 : les sources de Ted, dans l'administration. Tout est réservé
 * (adminProcedure) ; rien de ce routeur n'est public.
 *
 * Étape 2 : l'import du paquet « perfumum-lot-notion/1 » (ou /2, lot N4d) en deux temps
 * (aperçu, qui n'écrit rien ; application, avec un journal).
 * Étape 3 : relire et valider les documents et les énoncés ; la fiche d'une
 * Entrée. Chaque écriture archive d'abord la ligne. Aucune ne rend un
 * document public.
 * Étape 4 : rapprochements proposés (« Candidate »), appliqués seulement
 * quand un administrateur les accepte.
 *
 * Lot S1 : publier ou masquer un énoncé, le relier et le délier à la main, proposer ses articles
 * et ses axes, le bilan. Les lectures publiques sont ailleurs (server/routers/enonces.ts).
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, router } from "../_core/trpc";
import { mentionsDeLaRarete } from "../sources/raretes";
import { carteEnonce } from "../sources/carteEnonce";
import { passageDeLArticle } from "../sources/passageArticle";
import { enoncesParFiche } from "../sources/enoncesParFiche";
import { proposerArticlesDesSources } from "../sources/articlesDesSources";
import { proposerAxesParEtiquettes } from "../sources/etiquettesAxes";
import { CHAMPS_A_RELIER, LienRefuse, TYPES_A_RELIER, chercherCibles, delierEnonce, relierEnonce } from "../sources/liensEnonces";
import { NoticeIntrouvable, noticeDeLArticle } from "../sources/noticesDesEnonces";
import { ConflitDePublication, apercuDeLaRegle, appliquerLaRegle, bilanDesEnonces, publierEnonce } from "../sources/publicationEnonces";
import { withMysqlConnection } from "../db/mysqlPool";
import { sqlInt } from "../db/sqlInt";
import { apercuImport, appliquerImport, EmpreinteDifferente, PaquetIllisible } from "../sources/import";
import {
  changerStatutEnonce,
  ETATS_DE_PUBLICATION,
  ficheEntree,
  filtresDocuments,
  filtresEnonces,
  lireDocument,
  lireEnonce,
  listeDocuments,
  listeEnonces,
  modifierDocument,
  ORIGINES_DOCUMENT,
  STATUTS_DOCUMENT,
  STATUTS_VALIDATION,
} from "../sources/relecture";
import {
  ConflitRapprochement,
  DECISIONS,
  deciderRapprochement,
  listeRapprochements,
  proposerRapprochements,
  resumeRapprochements,
} from "../sources/rapprochements";
import {
  apercuPublicationParDoi,
  appliquerPublicationParDoi,
  FicheNonImportee,
  FicheReunie,
  listeImportees,
  publierFiche,
} from "../sources/publication";
import {
  ConflitDoi,
  chercherDoiParTitre,
  deciderDoi,
  estimationDoiParTitre,
  FICHES_PAR_APPEL,
  listeCandidatsDoi,
  relierAFicheExistante,
} from "../sources/doiParTitre";

/** 40 Mo de texte : le paquet du 11.12 en fait quelques-uns. */
const TEXTE_PAQUET = z.string().min(2).max(40_000_000);

const ID = z.object({ id: z.number().int().positive() });
const FILTRE = z.string().trim().max(255).optional();
const PAGE = { limite: z.number().int().min(1).max(500).optional(), decalage: z.number().int().min(0).optional() };

/** Les refus des écritures du lot S1, en réponses de l'API. */
async function avecRefus<T>(faire: () => Promise<T>): Promise<T> {
  try {
    return await faire();
  } catch (error) {
    if (error instanceof LienRefuse) throw new TRPCError({ code: error.code, message: error.message });
    if (error instanceof NoticeIntrouvable) throw new TRPCError({ code: "NOT_FOUND", message: error.message });
    if (error instanceof ConflitDePublication || error instanceof ConflitRapprochement) throw new TRPCError({ code: "CONFLICT", message: error.message });
    throw error;
  }
}

const documentsRouter = router({
  filtres: adminProcedure.query(() => withMysqlConnection(conn => filtresDocuments(conn))),
  liste: adminProcedure
    .input(z.object({ type: FILTRE, nature: FILTRE, statut: FILTRE, origine: FILTRE, q: FILTRE, ...PAGE }))
    .query(({ input }) => withMysqlConnection(conn => listeDocuments(conn, input))),
  lire: adminProcedure.input(ID).query(({ input }) => withMysqlConnection(conn => lireDocument(conn, input.id))),
  /** Statut (à classer, intégré, exclu) et origine. Ne touche jamais `public`. */
  modifier: adminProcedure
    .input(
      ID.extend({
        statut: z.enum(STATUTS_DOCUMENT).optional(),
        origine: z.enum(ORIGINES_DOCUMENT).nullable().optional(),
        origineIa: z.string().trim().max(255).nullable().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { id, ...changement } = input;
      const fait = await withMysqlConnection(conn => modifierDocument(conn, id, changement, ctx.user.id));
      if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Document introuvable ou rien à changer." });
      return { ok: true as const };
    }),
});

const enoncesRouter = router({
  filtres: adminProcedure.query(() => withMysqlConnection(conn => filtresEnonces(conn))),
  liste: adminProcedure
    .input(
      z.object({
        statut: FILTRE,
        typeRelation: FILTRE,
        documentId: z.number().int().positive().optional(),
        entreeId: z.number().int().positive().optional(),
        publication: z.enum(ETATS_DE_PUBLICATION).optional(),
        /** Lot I1 : le dernier import qui a écrit l'énoncé ; « aucun » : pas d'import. */
        importId: z.union([z.number().int().positive(), z.literal("aucun")]).optional(),
        /** Lot I1 : « aucune » : non renseignée. */
        natureDuLien: FILTRE,
        q: FILTRE,
        ...PAGE,
      })
    )
    .query(({ input }) => withMysqlConnection(conn => listeEnonces(conn, input))),
  lire: adminProcedure.input(ID).query(({ input }) => withMysqlConnection(conn => lireEnonce(conn, input.id))),
  /** Lot R1 : la carte d'un énoncé (appuis, ponts, voisins calculés), lecture seule. */
  carte: adminProcedure.input(ID).query(async ({ input }) => {
    const carte = await withMysqlConnection(conn => carteEnonce(conn, input.id));
    if (!carte) throw new TRPCError({ code: "NOT_FOUND", message: "Énoncé introuvable." });
    return carte;
  }),
  /** Lot R1 : les articles atteints par les énoncés qui portent sur une fiche plante ou molécule. */
  parFiche: adminProcedure
    .input(z.object({ type: z.enum(["plante", "molecule"]), id: z.number().int().positive() }))
    .query(({ input }) => withMysqlConnection(conn => enoncesParFiche(conn, input.type, input.id))),
  /** Canonique, À vérifier ou Rejetée, avec une date et une justification. */
  changerStatut: adminProcedure
    .input(
      ID.extend({
        statut: z.enum(STATUTS_VALIDATION),
        date: z
          .string()
          .regex(/^\d{4}-\d{2}-\d{2}$/)
          .refine(d => !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) && new Date(`${d}T00:00:00Z`).toISOString().startsWith(d), "date invalide"),
        justification: z.string().trim().min(1).max(5000),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { id, ...changement } = input;
      const fait = await withMysqlConnection(conn => changerStatutEnonce(conn, id, changement, ctx.user.id));
      if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Énoncé introuvable." });
      return { ok: true as const };
    }),
  /** Lot S1 : les énoncés par statut et par publication, et ce à quoi ils sont reliés. */
  bilan: adminProcedure.query(() => withMysqlConnection(conn => bilanDesEnonces(conn))),
  /** Publier ou masquer un énoncé, à la main (la ligne est archivée d'abord). */
  publier: adminProcedure.input(ID.extend({ publique: z.boolean() })).mutation(({ input, ctx }) =>
    avecRefus(async () => {
      const fait = await withMysqlConnection(conn => publierEnonce(conn, input.id, input.publique, ctx.user.id));
      if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Énoncé introuvable." });
      return { ok: true as const };
    })
  ),
  /** Lot I1 : les énoncés en attente, import par import ; avec un import, leur liste. N'écrit rien. */
  apercuRegle: adminProcedure
    .input(z.object({ importId: z.number().int().positive().optional() }).optional())
    .query(({ input }) => withMysqlConnection(conn => apercuDeLaRegle(conn, input?.importId ?? null))),
  /** Applique la règle à un seul import, si elle y vise encore le nombre d'énoncés que l'aperçu a montré. */
  appliquerRegle: adminProcedure
    .input(z.object({ importId: z.number().int().positive(), attendu: z.number().int().min(0) }))
    .mutation(({ input, ctx }) => avecRefus(() => withMysqlConnection(conn => appliquerLaRegle(conn, input, ctx.user.id)))),
  /** Les fiches à relier, par type. */
  chercherCibles: adminProcedure
    .input(z.object({ type: z.enum(TYPES_A_RELIER), q: z.string().max(255).default("") }))
    .query(({ input }) => withMysqlConnection(conn => chercherCibles(conn, input.type, input.q))),
  relier: adminProcedure
    .input(
      z.object({
        enonceId: z.number().int().positive(),
        type: z.enum(TYPES_A_RELIER),
        cibleId: z.number().int().positive(),
        /** Sans objet pour un article : c'est un appui. */
        champ: z.enum(CHAMPS_A_RELIER).optional(),
        justification: z.string().trim().max(5000).optional(),
      })
    )
    .mutation(({ input, ctx }) => avecRefus(() => withMysqlConnection(conn => relierEnonce(conn, input, ctx.user.id)))),
  /** Délie un pont accepté (rapprochementId) ou un article (articleId) : archivé, jamais effacé sans trace. */
  delier: adminProcedure
    .input(
      z
        .object({
          enonceId: z.number().int().positive(),
          rapprochementId: z.number().int().positive().optional(),
          articleId: z.number().int().positive().optional(),
          justification: z.string().trim().max(5000).optional(),
        })
        .refine(d => (d.rapprochementId === undefined) !== (d.articleId === undefined), "un pont ou un article, l'un des deux")
    )
    .mutation(({ input, ctx }) =>
      avecRefus(async () => {
        await withMysqlConnection(conn => delierEnonce(conn, input, ctx.user.id));
        return { ok: true as const };
      })
    ),
  /** La notice d'un DOI, créée depuis OpenAlex si aucune ne le porte. */
  creerNotice: adminProcedure
    .input(z.object({ doi: z.string().trim().min(7).max(255) }))
    .mutation(({ input, ctx }) => avecRefus(() => withMysqlConnection(conn => noticeDeLArticle(conn, input.doi, ctx.user.id)))),
});

const entreesRouter = router({
  /** Une fiche de la bibliographie, ses documents et ses énoncés ; null si elle n'existe pas. */
  fiche: adminProcedure.input(ID).query(({ input }) => withMysqlConnection(conn => ficheEntree(conn, input.id))),
  /** Lot R1 : l'atelier de la page d'un article (documents, énoncés, ponts), lecture seule. */
  passage: adminProcedure.input(ID).query(({ input }) => withMysqlConnection(conn => passageDeLArticle(conn, input.id))),
  /** Les fiches créées par l'import : masquées ou publiées, DOI vérifié dans le paquet ou non. */
  listeImportees: adminProcedure
    .input(
      z.object({
        visibilite: z.enum(["masquees", "publiees"]).optional(),
        doi: z.enum(["verifie", "non_verifie"]).optional(),
        q: FILTRE,
        ...PAGE,
      })
    )
    .query(({ input }) => withMysqlConnection(conn => listeImportees(conn, input))),
  /** Publier ou masquer une fiche créée par l'import ; la ligne d'entrees_notion est archivée d'abord. */
  publier: adminProcedure
    .input(ID.extend({ publique: z.boolean() }))
    .mutation(async ({ input, ctx }) => {
      try {
        const fait = await withMysqlConnection(conn => publierFiche(conn, input.id, input.publique, ctx.user.id));
        if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Cette fiche ne vient pas des sources de Ted." });
        return { ok: true as const };
      } catch (error) {
        if (error instanceof FicheNonImportee) throw new TRPCError({ code: "BAD_REQUEST", message: error.message });
        if (error instanceof FicheReunie) throw new TRPCError({ code: "CONFLICT", message: error.message });
        throw error;
      }
    }),
  /** Lit les DOI des fiches masquées auprès d'OpenAlex et les classe ; N'ÉCRIT RIEN. Mutation : lancée par un bouton, elle dure. */
  apercuPublicationParDoi: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).max(5000).optional() }))
    .mutation(({ input }) => withMysqlConnection(conn => apercuPublicationParDoi(conn, { ids: input.ids }))),
  /** Relit les DOI et ne publie que les fiches concordantes. */
  appliquerPublicationParDoi: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(5000) }))
    .mutation(({ input, ctx }) =>
      withMysqlConnection(conn => appliquerPublicationParDoi(conn, { ids: input.ids, userId: ctx.user.id }))
    ),
});

/**
 * Lot L2, suite 2 : retrouver le DOI d'une fiche créée par l'import, masquée et sans DOI, par son
 * titre (OpenAlex, accès réservé). Les résultats sont des propositions « Candidate » ; rien n'est
 * écrit sur la fiche tant qu'un administrateur n'accepte pas.
 */
const doiParTitreRouter = router({
  /** Le nombre de recherches à faire et leur coût estimé. N'appelle pas OpenAlex, n'écrit rien. */
  estimation: adminProcedure.query(() => withMysqlConnection(conn => estimationDoiParTitre(conn))),
  /** Cherche au plus `limite` fiches pas encore cherchées ; la page relance tant qu'il en reste. */
  chercher: adminProcedure
    .input(
      z.object({
        limite: z.number().int().min(1).max(FICHES_PAR_APPEL).optional(),
        ids: z.array(z.number().int().positive()).min(1).max(500).optional(),
      })
    )
    .mutation(({ input }) => withMysqlConnection(conn => chercherDoiParTitre(conn, input))),
  liste: adminProcedure
    .input(
      z.object({
        etat: z.enum(["a_decider", "acceptee", "sans_resultat"]).optional(),
        q: FILTRE,
        limite: z.number().int().min(1).max(200).optional(),
        decalage: z.number().int().min(0).optional(),
      })
    )
    .query(({ input }) => withMysqlConnection(conn => listeCandidatsDoi(conn, input))),
  /** Accepter donne le DOI à la fiche (lignes archivées d'abord) ; la fiche reste masquée. */
  decider: adminProcedure
    .input(ID.extend({ decision: z.enum(DECISIONS), justification: z.string().trim().min(1).max(5000) }))
    .mutation(async ({ input, ctx }) => {
      const { id, ...decision } = input;
      try {
        const fait = await withMysqlConnection(conn => deciderDoi(conn, id, decision, ctx.user.id));
        if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Proposition introuvable." });
        return { ok: true as const };
      } catch (error) {
        if (error instanceof ConflitDoi) throw new TRPCError({ code: "CONFLICT", message: error.message });
        throw error;
      }
    }),
  /**
   * « Relier à la fiche existante » : le DOI du candidat est déjà porté par une autre fiche (souvent
   * une fiche « l3-… » de LOTUS). La ligne de Ted et ses liens passent à cette fiche, archivés
   * d'abord ; elle n'est pas réécrite. La fiche de l'import reste masquée, avec une note.
   */
  relier: adminProcedure
    .input(ID.extend({ justification: z.string().trim().min(1).max(5000) }))
    .mutation(async ({ input, ctx }) => {
      try {
        const fait = await withMysqlConnection(conn => relierAFicheExistante(conn, input.id, input.justification, ctx.user.id));
        if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Proposition introuvable." });
        return { ok: true as const };
      } catch (error) {
        if (error instanceof ConflitDoi) throw new TRPCError({ code: "CONFLICT", message: error.message });
        throw error;
      }
    }),
});

const rapprochementsRouter = router({
  doiParTitre: doiParTitreRouter,
  /** Cherche des rapprochements et écrit les nouveaux, « Candidate » ; ne touche à aucun énoncé. */
  proposer: adminProcedure.mutation(() => withMysqlConnection(conn => proposerRapprochements(conn))),
  /** Lot S1 : les articles cités par le texte des sources, « Candidate » ; le texte ne sort pas de la base. */
  proposerArticles: adminProcedure.mutation(({ ctx }) => withMysqlConnection(conn => proposerArticlesDesSources(conn, ctx.user.id))),
  /** Lot S1 : les axes, d'après les étiquettes et la correspondance de Ted, « Candidate ». */
  proposerAxes: adminProcedure.mutation(() => withMysqlConnection(conn => proposerAxesParEtiquettes(conn))),
  resume: adminProcedure.query(() => withMysqlConnection(conn => resumeRapprochements(conn))),
  liste: adminProcedure
    .input(
      z.object({
        statut: FILTRE,
        cibleType: FILTRE,
        methode: FILTRE,
        enonceId: z.number().int().positive().optional(),
        q: FILTRE,
        ...PAGE,
      })
    )
    .query(({ input }) => withMysqlConnection(conn => listeRapprochements(conn, input))),
  /** Accepter applique le rapprochement à l'énoncé (ligne archivée d'abord) ; rejeter ne le touche pas. */
  decider: adminProcedure
    .input(
      ID.extend({
        decision: z.enum(DECISIONS),
        justification: z.string().trim().min(1).max(5000),
        confiance: z.enum(["Haute", "Moyenne", "Basse"]).nullable().optional(),
      })
    )
    .mutation(async ({ input, ctx }) => {
      const { id, ...decision } = input;
      try {
        const fait = await avecRefus(() => withMysqlConnection(conn => deciderRapprochement(conn, id, decision, ctx.user.id)));
        if (!fait) throw new TRPCError({ code: "NOT_FOUND", message: "Rapprochement introuvable." });
        return { ok: true as const };
      } catch (error) {
        if (error instanceof ConflitRapprochement) throw new TRPCError({ code: "CONFLICT", message: error.message });
        throw error;
      }
    }),
});

export const sourcesTedRouter = router({
  documents: documentsRouter,
  rapprochements: rapprochementsRouter,
  enonces: enoncesRouter,
  entrees: entreesRouter,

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

  /**
   * Lot N4d : les mentions de molécules d'une fiche RAR (notes de Ted), pour sa page, en
   * administration seulement ; la page publique ne l'appelle que pour un administrateur.
   */
  mentionsRarete: adminProcedure
    .input(z.object({ rarityId: z.string().trim().min(1).max(20) }))
    .query(({ input }) => withMysqlConnection(conn => mentionsDeLaRarete(conn, input.rarityId))),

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
