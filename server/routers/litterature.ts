/**
 * Lot L3 : liens automatiques de la littérature, d'après le pilote.
 *
 * Toute écriture est une adminProcedure. Les lectures publiques ne servent que l'affichage de la
 * section « Littérature » des fiches plante, molécule et axe (`parEntite`).
 *
 * Tant que la migration du lot L3 n'est pas appliquée, les procédures d'administration répondent
 * PRECONDITION_FAILED (jamais une erreur 500) ; la lecture publique répond une liste vide.
 */
import { z } from "zod";
import { TRPCError } from "@trpc/server";
import { adminProcedure, publicProcedure, router } from "../_core/trpc";
import { withMysqlConnection } from "../db/mysqlPool";
import { SQL_OFFSET_MAX, sqlInt } from "../db/sqlInt";
import { requete, tablesL3Presentes, texte } from "../litterature/commun";
import { abandonnerLecture, apercuLotus, lancerApplication, lancerLecture, lancerRelecture, listeDesFiches, listeDesQidJamaisLus, plantesEnErreur, preparerApplication, preparerLecture, refusDeRelecture } from "../litterature/lotusEnMasse";
import { actionsDeLaLecture } from "../../shared/lectureLotus";
import { avancementDe, estEnCours, liberer, reserver } from "../litterature/travaux";
import { enregistrerCandidats } from "../litterature/candidats";
import { changerBudget, etatDeLaFile, faireTournerLaFile, remplirParConsultations, remplirParListe } from "../litterature/file";
import { ecrireReglage, lireReglages, METHODES_L3 } from "../litterature/commun";
import { litteratureDeLEntite, SECTIONS } from "../litterature/affichage";
import { apportsDesArticles } from "../litterature/apports";
import { fichesMasquees } from "../db/fichesMasquees";
import { masquerPour, plantesMasqueesPour } from "../db/plantesMasquees";
import { apercuRetrait, deciderLien, justesse, juger, listeDesLiens, retirerLiens, tirerEchantillon } from "../litterature/controle";

async function exigerLesTables(): Promise<void> {
  if (!(await tablesL3Presentes())) {
    throw new TRPCError({
      code: "PRECONDITION_FAILED",
      message: "La migration du lot L3 (liens de littérature) n'est pas appliquée sur cette base : voir docs/RAPPORT-LOT-L3.md.",
    });
  }
}

const admin = adminProcedure.use(async ({ next }) => {
  await exigerLesTables();
  return next();
});

const comptesDe = (valeur: unknown): Record<string, unknown> => {
  if (!valeur) return {};
  if (typeof valeur === "string") {
    try {
      return JSON.parse(valeur) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return valeur as Record<string, unknown>;
};

function enErreurClaire(err: unknown): never {
  if (err instanceof TRPCError) throw err;
  throw new TRPCError({ code: "BAD_REQUEST", message: err instanceof Error ? err.message : String(err) });
}

const lotusRouter = router({
  /** Les lectures de LOTUS, la plus récente d'abord, avec leur avancement. */
  lectures: admin.query(async () => {
    const rows = await withMysqlConnection(conn =>
      requete(
        conn,
        `SELECT l.id, l.etat, l.comptes, l.note, l.cree_le, l.fini_le,
                (SELECT COUNT(*) FROM litterature_lotus_lectures x WHERE x.lot_id = l.id AND x.etat = 'lu') AS lues,
                (SELECT COUNT(*) FROM litterature_lotus_lectures x WHERE x.lot_id = l.id AND x.etat = 'erreur') AS erreurs
         FROM litterature_lots l WHERE l.nature = 'lotus-lecture' ORDER BY l.id DESC LIMIT ${sqlInt(20, { min: 1, max: 20 })}`
      )
    );
    return rows.map(r => {
      const id = Number(r.id);
      const avancement = avancementDe(id);
      const tourne = !!avancement && avancement.fin === null;
      return {
        id,
        etat: texte(r.etat),
        comptes: comptesDe(r.comptes),
        note: texte(r.note),
        creeLe: r.cree_le instanceof Date ? r.cree_le.toISOString() : texte(r.cree_le),
        finiLe: r.fini_le instanceof Date ? r.fini_le.toISOString() : r.fini_le ? texte(r.fini_le) : null,
        lues: Number(r.lues),
        erreurs: Number(r.erreurs),
        avancement: avancement ? { fait: avancement.fait, total: avancement.total, message: avancement.message, erreur: avancement.erreur } : null,
        tourne,
        actions: actionsDeLaLecture({ etat: texte(r.etat), erreurs: Number(r.erreurs), tourne }),
      };
    });
  }),

  /** Lance une lecture de LOTUS (toutes les plantes qui ont un identifiant Wikidata, ou une liste). */
  lancerLecture: admin
    .input(z.object({ plantes: z.array(z.number().int().positive()).max(5000).optional(), motif: z.enum(["jamais-lus", "choisies"]).optional() }))
    .mutation(async ({ ctx, input }) => {
      if (estEnCours("lotus-lecture")) throw new TRPCError({ code: "CONFLICT", message: "Une lecture de LOTUS tourne déjà." });
      const lotId = await preparerLecture({ userId: ctx.user.id, plantes: input.plantes, motif: input.motif });
      lancerLecture(lotId, { userId: ctx.user.id });
      return { lotId };
    }),

  /**
   * Lot L4 : les fiches dont le QID actuel n'a jamais été lu avec succès, par QID, avec la fiche qui
   * le lira. N'écrit rien : la page la montre avant de lancer la lecture (lancerLecture).
   */
  qidJamaisLus: admin.query(async () => listeDesQidJamaisLus()),

  /** Lot L4 : la même liste pour des identifiants de fiches donnés (« Lire ces fiches »). N'écrit rien. */
  listeDesFiches: admin.input(z.object({ plantes: z.array(z.number().int().positive()).min(1).max(5000) })).query(async ({ input }) => listeDesFiches(input.plantes)),

  /** Reprend une lecture interrompue (redémarrage du service, erreur) : les plantes déjà lues sont sautées. */
  reprendreLecture: admin.input(z.object({ lotId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (estEnCours("lotus-lecture")) throw new TRPCError({ code: "CONFLICT", message: "Une lecture de LOTUS tourne déjà." });
    const [lot] = await withMysqlConnection(conn => requete(conn, "SELECT etat FROM litterature_lots WHERE id = ? AND nature = 'lotus-lecture'", [input.lotId]));
    if (!lot) throw new TRPCError({ code: "NOT_FOUND", message: `Lecture de LOTUS ${input.lotId} introuvable.` });
    if (texte(lot.etat) === "abandonné") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Cette lecture a été abandonnée : lancer une nouvelle lecture." });
    lancerLecture(input.lotId, { userId: ctx.user.id });
    return { lotId: input.lotId };
  }),

  /** Lot N2 : abandonne une lecture qui n'est pas finie (bloquée « interrompu » ou « en cours »). */
  abandonner: admin.input(z.object({ lotId: z.number().int().positive() })).mutation(async ({ input }) => {
    const avancement = avancementDe(input.lotId);
    if (avancement && avancement.fin === null) throw new TRPCError({ code: "CONFLICT", message: "Cette lecture tourne : attendre qu'elle s'arrête." });
    try {
      await abandonnerLecture(input.lotId);
    } catch (err) {
      enErreurClaire(err);
    }
    return { lotId: input.lotId };
  }),

  /** Les plantes en erreur d'une lecture, avec la sorte de leur erreur (14.12). */
  plantesEnErreur: admin.input(z.object({ lotId: z.number().int().positive() })).query(async ({ input }) => plantesEnErreur(input.lotId)),

  /**
   * Relit les plantes en erreur d'une lecture finie, elles seules (14.12). Refusée pendant une
   * lecture ou une application : l'aperçu et l'application lisent les énoncés de la lecture.
   */
  relireErreurs: admin.input(z.object({ lotId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (estEnCours("lotus-lecture")) throw new TRPCError({ code: "CONFLICT", message: "Une lecture de LOTUS tourne déjà." });
    if (estEnCours("lotus-application")) throw new TRPCError({ code: "CONFLICT", message: "Une application de LOTUS tourne : attendre sa fin." });
    const refus = await refusDeRelecture(input.lotId);
    if (refus) throw new TRPCError({ code: "PRECONDITION_FAILED", message: refus });
    lancerRelecture(input.lotId, { userId: ctx.user.id });
    return { lotId: input.lotId };
  }),

  /** L'aperçu d'une lecture : il n'écrit rien. */
  apercu: admin.input(z.object({ lotId: z.number().int().positive() })).query(async ({ input }) => {
    try {
      return await apercuLotus(input.lotId);
    } catch (err) {
      enErreurClaire(err);
    }
  }),

  /** Applique une lecture : fiches, couples, liens. Rend le lot d'application, qui tourne ensuite. */
  appliquer: admin.input(z.object({ lotId: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    if (estEnCours("lotus-application")) throw new TRPCError({ code: "CONFLICT", message: "Une application de LOTUS tourne déjà." });
    let lotId: number;
    try {
      lotId = await preparerApplication(input.lotId, ctx.user.id);
    } catch (err) {
      enErreurClaire(err);
    }
    lancerApplication(lotId, input.lotId, { userId: ctx.user.id });
    return { lotId };
  }),
});

const lotsRouter = router({
  /** Les lots d'écriture, le plus récent d'abord. */
  liste: admin
    .input(z.object({ page: z.number().int().min(1).max(1000).default(1) }).default({ page: 1 }))
    .query(async ({ input }) => {
      const parPage = 30;
      const rows = await withMysqlConnection(conn =>
        requete(
          conn,
          `SELECT l.id, l.nature, l.methode, l.entite_type, l.entite_id, l.etat, l.comptes, l.cout_usd, l.appels_openalex, l.note, l.cree_le, l.fini_le,
                  (SELECT COUNT(*) FROM litterature_liens x WHERE x.lot_id = l.id) AS liens
           FROM litterature_lots l ORDER BY l.id DESC LIMIT ${sqlInt(parPage, { min: 1, max: 1000 })} OFFSET ${sqlInt((input.page - 1) * parPage, { min: 0, max: SQL_OFFSET_MAX })}`
        )
      );
      const [total] = await withMysqlConnection(conn => requete(conn, "SELECT COUNT(*) AS n FROM litterature_lots"));
      return {
        total: Number(total?.n ?? 0),
        parPage,
        lots: rows.map(r => {
          const id = Number(r.id);
          const avancement = avancementDe(id);
          return {
            id,
            nature: texte(r.nature),
            methode: texte(r.methode) || null,
            entiteType: texte(r.entite_type) || null,
            entiteId: r.entite_id === null ? null : Number(r.entite_id),
            etat: texte(r.etat),
            comptes: comptesDe(r.comptes),
            coutUsd: Number(r.cout_usd ?? 0),
            appelsOpenAlex: Number(r.appels_openalex ?? 0),
            note: texte(r.note),
            creeLe: r.cree_le instanceof Date ? r.cree_le.toISOString() : texte(r.cree_le),
            finiLe: r.fini_le instanceof Date ? r.fini_le.toISOString() : r.fini_le ? texte(r.fini_le) : null,
            liens: Number(r.liens),
            avancement: avancement ? { fait: avancement.fait, total: avancement.total, message: avancement.message, erreur: avancement.erreur } : null,
          };
        }),
      };
    }),

  /** Le journal d'un lot, par pages de 200 lignes. */
  journal: admin
    .input(z.object({ lotId: z.number().int().positive(), page: z.number().int().min(1).max(10_000).default(1) }))
    .query(async ({ input }) => {
      const parPage = 200;
      const rows = await withMysqlConnection(conn =>
        requete(
          conn,
          `SELECT rang, action, objet, cle, detail FROM litterature_lot_journal WHERE lot_id = ? ORDER BY rang LIMIT ${sqlInt(parPage, { min: 1, max: 1000 })} OFFSET ${sqlInt((input.page - 1) * parPage, { min: 0, max: SQL_OFFSET_MAX })}`,
          [input.lotId]
        )
      );
      const [total] = await withMysqlConnection(conn => requete(conn, "SELECT COUNT(*) AS n FROM litterature_lot_journal WHERE lot_id = ?", [input.lotId]));
      return {
        total: Number(total?.n ?? 0),
        parPage,
        lignes: rows.map(r => ({ rang: Number(r.rang), action: texte(r.action), objet: texte(r.objet), cle: texte(r.cle) || null, detail: texte(r.detail) || null })),
      };
    }),
});

const candidatsRouter = router({
  /**
   * « Enregistrer les candidats » d'une entité (page du pilote) : le pilote tourne (ses réponses
   * sont gardées 24 heures), puis ses candidats deviennent des liens selon les décisions de Ted.
   */
  enregistrer: admin
    .input(z.object({ type: z.enum(["plante", "molecule", "axe"]), id: z.number().int().positive() }))
    .mutation(async ({ ctx, input }) => {
      const sorte = `entite:${input.type}:${input.id}`;
      if (!reserver(sorte)) throw new TRPCError({ code: "CONFLICT", message: "Cette entité est déjà en cours d'enregistrement." });
      try {
        const res = await enregistrerCandidats(input, { userId: ctx.user.id });
        return { lotId: res.lotId, entite: res.entite, comptes: res.comptes, coutUsd: res.coutUsd, appelsOpenAlex: res.appelsOpenAlex };
      } catch (err) {
        enErreurClaire(err);
      } finally {
        liberer(sorte);
      }
    }),
});

const entiteSchema = z.object({ type: z.enum(["plante", "molecule", "axe"]), id: z.number().int().positive() });

const fileRouter = router({
  etat: admin.query(() => etatDeLaFile()),

  /** Remplit la file : par les consultations (entités absentes, en fin de file) ou par une liste (en tête). */
  remplir: admin
    .input(
      z.object({
        origine: z.enum(["consultations", "liste"]),
        types: z.array(z.enum(["plante", "molecule", "axe"])).min(1).max(3).optional(),
        entites: z.array(entiteSchema).max(5000).optional(),
      })
    )
    .mutation(async ({ input }) => {
      if (input.origine === "liste") return { ...(await remplirParListe(input.entites ?? [])), origine: "liste" as const };
      return { ...(await remplirParConsultations(input.types)), deplacees: 0, origine: "consultations" as const };
    }),

  /** Lance un passage de la file maintenant, dans le budget du jour ; il tourne après la réponse. */
  lancer: admin.mutation(async ({ ctx }) => {
    if (estEnCours("file")) throw new TRPCError({ code: "CONFLICT", message: "Un passage de la file tourne déjà." });
    void faireTournerLaFile({ userId: ctx.user.id }).catch(err => console.error("[litterature] file :", err));
    return { lance: true };
  }),
});

const reglagesRouter = router({
  lire: admin.query(() => withMysqlConnection(conn => lireReglages(conn))),

  /** Le budget quotidien de la file, en dollars (0,50 $ par défaut). L'ancienne valeur est archivée. */
  budget: admin.input(z.object({ valeurUsd: z.number().min(0).max(5) })).mutation(async ({ ctx, input }) => {
    await changerBudget(input.valeurUsd, ctx.user.id);
    return withMysqlConnection(conn => lireReglages(conn));
  }),

  /** Le mode d'une méthode : « automatique », ou « proposé » pour ses nouveaux liens. L'ancienne valeur est archivée. */
  mode: admin
    .input(z.object({ methode: z.enum(METHODES_L3), mode: z.enum(["automatique", "proposé"]), raison: z.string().trim().min(1).max(250) }))
    .mutation(async ({ ctx, input }) => {
      await withMysqlConnection(conn => ecrireReglage(conn, `mode_${input.methode}`, input.mode, ctx.user.id, input.raison));
      return withMysqlConnection(conn => lireReglages(conn));
    }),
});

const controleRouter = router({
  /** 20 liens automatiques d'une méthode, tirés au hasard parmi ceux qui ne sont pas encore jugés. */
  echantillon: admin
    .input(z.object({ methode: z.enum(METHODES_L3), taille: z.number().int().min(1).max(50).default(20) }))
    .query(({ input }) => tirerEchantillon(input.methode, input.taille)),

  /** Juger un lien juste ou faux ; un jugement refait archive l'ancien. */
  juger: admin
    .input(z.object({ lienId: z.number().int().positive(), juste: z.boolean(), note: z.string().max(500).optional() }))
    .mutation(async ({ ctx, input }) => {
      await juger(input, ctx.user.id).catch(enErreurClaire);
      return { ok: true };
    }),

  /** La justesse courante, par méthode, et l'alerte sous 90 % dès 20 jugements. */
  justesse: admin.query(() => justesse()),
});

const cibleRetrait = z
  .object({ lotId: z.number().int().positive().optional(), methode: z.enum(METHODES_L3).optional() })
  .refine(c => (c.lotId === undefined) !== (c.methode === undefined), { message: "Un lot ou une méthode, l'un des deux." });

const retraitRouter = router({
  /** Ce qu'un retrait ferait : n'écrit rien. */
  apercu: admin.input(cibleRetrait).query(({ input }) => apercuRetrait(input)),

  /** Retire les liens d'un lot ou d'une méthode : chaque lien archivé, puis « retiré ». */
  appliquer: admin
    .input(
      z
        .object({ lotId: z.number().int().positive().optional(), methode: z.enum(METHODES_L3).optional(), raison: z.string().trim().min(1).max(250) })
        .refine(c => (c.lotId === undefined) !== (c.methode === undefined), { message: "Un lot ou une méthode, l'un des deux." })
    )
    .mutation(({ ctx, input }) => retirerLiens({ lotId: input.lotId, methode: input.methode }, ctx.user.id, input.raison).catch(enErreurClaire)),
});

const liensRouter = router({
  /** Les liens, filtrés par statut, méthode ou lot ; 50 par page. */
  liste: admin
    .input(
      z.object({
        statut: z.enum(["automatique", "proposé", "validé", "rejeté", "retiré"]).optional(),
        methode: z.enum(METHODES_L3).optional(),
        lotId: z.number().int().positive().optional(),
        page: z.number().int().min(1).max(100_000).default(1),
      })
    )
    .query(({ input }) => listeDesLiens(input)),

  /** Valider ou rejeter un lien (une proposition, le plus souvent). L'ancienne ligne est archivée. */
  decider: admin
    .input(z.object({ lienId: z.number().int().positive(), statut: z.enum(["validé", "rejeté"]), raison: z.string().max(250) }))
    .mutation(({ ctx, input }) => deciderLien(input, ctx.user.id).catch(enErreurClaire)),
});

export const litteratureRouter = router({
  /**
   * Lecture publique : la section « Littérature » d'une fiche plante, molécule ou axe. Liens
   * automatiques ou validés seulement, fiches masquées exclues, 20 par page.
   */
  parEntite: publicProcedure
    .input(
      z.object({
        type: z.enum(["plante", "molecule", "axe"]),
        id: z.number().int().positive(),
        section: z.enum(SECTIONS),
        page: z.number().int().min(1).max(500).default(1),
      })
    )
    .query(({ input }) => litteratureDeLEntite(input)),
  /**
   * Lot R1 : « Ce que les articles apportent » à une fiche plante ou molécule, 20 articles par
   * page : ceux qui rapportent ses couples, puis ceux qui en traitent, puis les hérités. Lecture
   * seule ; ni fiche masquée, ni lien P ou N, ni plante masquée pour un visiteur.
   */
  apports: publicProcedure
    .input(
      z.object({
        type: z.enum(["plante", "molecule"]),
        id: z.number().int().positive(),
        page: z.number().int().min(1).max(500).default(1),
      })
    )
    .query(async ({ ctx, input }) => {
      const admin = !masquerPour(ctx.user);
      const plantes = await plantesMasqueesPour(ctx.user);
      if (input.type === "plante" && plantes.has(input.id)) throw new TRPCError({ code: "NOT_FOUND", message: "Fiche introuvable." });
      return apportsDesArticles({ ...input, admin, plantesMasquees: plantes, fichesMasquees: admin ? new Set() : await fichesMasquees() });
    }),
  lotus: lotusRouter,
  candidats: candidatsRouter,
  file: fileRouter,
  reglages: reglagesRouter,
  lots: lotsRouter,
  controle: controleRouter,
  retrait: retraitRouter,
  liens: liensRouter,
});
