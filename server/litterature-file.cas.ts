/**
 * Lot L3, étape 3 : la file quotidienne, sur la base de test.
 *
 * - une liste donnée par Ted passe en tête, dans son ordre ;
 * - « consultations » ajoute les entités absentes, les plus consultées d'abord ;
 * - un passage de la file s'arrête au budget du jour, et reprend quand le budget le permet ;
 * - le budget se change par un réglage, l'ancienne valeur archivée ;
 * - le passage automatique ne démarre que si LITTERATURE_FILE_AUTO=1 ;
 * - tout est réservé à l'administration.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { viderLaMemoireDuPilote } from "./bibliographie/pilote";
import { changerBudget, demarrerFileAutomatique, etatDeLaFile, faireTournerLaFile, fileAutomatiqueDemandee, remplirParConsultations, remplirParListe } from "./litterature/file";
import { installerBaseSynthetique, nettoyerBaseSynthetique, options } from "./litterature-candidats.cas";
import { appRouter } from "./routers";
import { contexte, reseauDesCandidats, sql } from "./test-support/litterature/base";

/** La file. Joué par server/litterature-base.test.ts, après les autres cas du lot L3. */
export function casFileQuotidienne(): void {
  const debut = new Date();
  beforeAll(async () => {
    await installerBaseSynthetique();
    // La table de la file n'est écrite que par ces cas : on part d'une file vide.
    await sql("DELETE FROM litterature_file");
  }, 60_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    await sql("DELETE FROM litterature_file");
    await sql("DELETE FROM analytics_events WHERE metadata = 'essai L3 file'");
    await nettoyerBaseSynthetique();
  }, 60_000);

  describe("la file quotidienne", () => {
    it("une liste passe en tête, dans son ordre ; les consultations ajoutent le reste, les plus consultées d'abord", async () => {
      for (let i = 0; i < 3; i++) await sql("INSERT INTO analytics_events (event_type, entity_type, entity_id, metadata) VALUES ('molecule_view', 'molecule', 53, 'essai L3 file')");
      const consultations = await remplirParConsultations(["molecule"]);
      expect(consultations.ajoutees).toBeGreaterThanOrEqual(6);
      const [premiere] = await sql("SELECT entite_type, entite_id, note FROM litterature_file ORDER BY rang, id LIMIT 1");
      expect(premiere).toEqual({ entite_type: "molecule", entite_id: 53, note: "3 consultations" });

      const res = await remplirParListe([
        { type: "axe", id: 4 },
        { type: "molecule", id: 30002 },
        { type: "plante", id: 150008 },
      ]);
      expect(res).toEqual({ ajoutees: 2, deplacees: 1 });
      const tete = await sql("SELECT entite_type, entite_id, origine FROM litterature_file WHERE etat = 'en attente' ORDER BY rang, id LIMIT 4");
      expect(tete.map(r => `${r.entite_type}:${r.entite_id}:${r.origine}`)).toEqual(["axe:4:liste", "molecule:30002:liste", "plante:150008:liste", "molecule:53:consultations"]);
      expect((await remplirParConsultations(["molecule"])).ajoutees).toBe(0);
    });

    it("un passage s'arrête au budget du jour, et reprend quand le budget le permet", async () => {
      viderLaMemoireDuPilote();
      const reseau = reseauDesCandidats();
      // 0,0065 $ : le premier passage (l'axe, environ 0,004 $) tient ; il ne reste ensuite pas de quoi payer trois appels.
      await changerBudget(0.0065, 7);
      const premier = await faireTournerLaFile({ ...options(reseau.client), now: () => new Date() });
      expect(reseau.inconnues).toEqual([]);
      expect(premier.traitees).toBe(1);
      expect(premier.arret).toMatch(/Budget du jour atteint/);
      const etat = await etatDeLaFile();
      expect(etat.budgetJourUsd).toBeCloseTo(0.0065, 4);
      expect(etat.depenseDuJourUsd).toBeGreaterThan(0.003);
      expect(etat.dernieres[0]).toMatchObject({ type: "axe", entiteId: 4, etat: "fait" });
      expect(etat.dernieres[0].lotId).not.toBeNull();
      expect(etat.prochaines[0]).toMatchObject({ type: "molecule", entiteId: 30002 });
      const [lot] = await sql("SELECT nature, entite_type, entite_id FROM litterature_lots WHERE id = ?", [etat.dernieres[0].lotId]);
      expect(lot).toEqual({ nature: "file", entite_type: "axe", entite_id: 4 });

      await changerBudget(0.5, 7);
      // Une entité à la fois, chacune sur un client neuf : c'est ainsi que ses réponses ont été enregistrées.
      for (let i = 0; i < 2; i++) {
        viderLaMemoireDuPilote();
        const r = reseauDesCandidats();
        const suite = await faireTournerLaFile({ ...options(r.client), now: () => new Date(), maxEntites: 1 });
        expect(r.inconnues).toEqual([]);
        expect(suite).toMatchObject({ traitees: 1, echecs: 0 });
      }
      const faites = await sql("SELECT entite_type, entite_id FROM litterature_file WHERE etat = 'fait' ORDER BY lot_id");
      expect(faites.map(r => `${r.entite_type}:${r.entite_id}`)).toEqual(["axe:4", "molecule:30002", "plante:150008"]);
      const archives = await sql("SELECT valeurs FROM archive_valeurs WHERE table_nom = 'litterature_reglages' AND ligne_cle = 'budget_jour_usd' AND archive_le >= ?", [new Date(debut.getTime() - 1000)]);
      expect(archives.length).toBeGreaterThanOrEqual(1);
    });

    it("le passage automatique ne démarre que si LITTERATURE_FILE_AUTO=1", () => {
      expect(fileAutomatiqueDemandee({})).toBe(false);
      expect(demarrerFileAutomatique({})).toBe(false);
      expect(fileAutomatiqueDemandee({ LITTERATURE_FILE_AUTO: "1" })).toBe(true);
    });

    it("la file est réservée à l'administration", async () => {
      const appels = [
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.file.etat(),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.file.remplir({ origine: "consultations" }),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.file.lancer(),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.reglages.budget({ valeurUsd: 0.5 }),
      ];
      for (const appel of appels) {
        await expect(appel(appRouter.createCaller(contexte(null)))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
        await expect(appel(appRouter.createCaller(contexte("user")))).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
      const etat = await appRouter.createCaller(contexte("admin")).litterature.file.etat();
      expect(etat.comptes.fait).toBe(3);
    });
  });
}
