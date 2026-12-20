/**
 * Lot L3, étape 5 : contrôle par échantillon, décisions et retrait, sur la base de test.
 *
 * - l'échantillon tire au hasard 20 liens automatiques d'une méthode, pas encore jugés ;
 * - un jugement se note ; jugé de nouveau, l'ancien est archivé ;
 * - la justesse se calcule par méthode ; sous 90 % sur au moins 20 jugements, la page propose
 *   de passer la méthode en « proposé » (un réglage, l'ancienne valeur archivée) ;
 * - une proposition se valide ou se rejette ; valider un couple (méthode A) le crée ;
 * - « Retirer les liens d'un lot » (ou d'une méthode) : un aperçu qui n'écrit rien, puis le
 *   retrait. Chaque lien est archivé avant de passer « retiré » ; un couple créé par le lot est
 *   archivé puis ôté de plant_molecules, sauf si un autre lien actif s'appuie encore sur lui ;
 *   un couple qui existait avant n'est jamais touché ; les fiches restent ;
 * - tout est réservé à l'administration.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { apercuRetrait, deciderLien, justesse, juger, retirerLiens, tirerEchantillon } from "./litterature/controle";
import { appRouter } from "./routers";
import { contexte, inserer, sql } from "./test-support/litterature/base";

const PLANTE = 150_950;
const MOLECULES = [30_950, 30_951, 30_952, 30_953];
const JETON = "essai L3 controle";

let lotB = 0;
let lotA = 0;
let lotAutre = 0;
const liensB: number[] = [];
let lienA_cree = 0;
let lienA_partage = 0;
let lienA_existant = 0;
let lienA_propose = 0;
let lienB_propose = 0;
let lienE = 0;

async function fiche(titre: string): Promise<number> {
  return inserer("INSERT INTO bibliography_entries (entry_key, title, notes) VALUES (?, ?, ?)", [`l3-ctl-${titre}-${Date.now()}-${Math.random()}`, titre, JETON]);
}

async function lot(nature: string): Promise<number> {
  return inserer("INSERT INTO litterature_lots (nature, etat, note) VALUES (?, 'fini', ?)", [nature, JETON]);
}

async function lien(lotId: number, v: Record<string, unknown>): Promise<number> {
  const colonnes = Object.keys(v);
  return inserer(`INSERT INTO litterature_liens (${colonnes.join(", ")}, lot_id) VALUES (${colonnes.map(() => "?").join(", ")}, ?)`, [...Object.values(v), lotId]);
}

const couple = (molecule: number, extra: Record<string, unknown> = {}) => ({
  entite_type: "couple",
  entite_id: PLANTE,
  entite_id2: molecule,
  methode: "A",
  source: "LOTUS",
  relation: "rapporte la présence",
  plant_id: PLANTE,
  molecule_id: molecule,
  statut: "automatique",
  ...extra,
});

async function nettoyer(): Promise<void> {
  const lots = (await sql("SELECT id FROM litterature_lots WHERE note = ? OR (nature IN ('retrait', 'decision') AND cree_par = 7)", [JETON])).map(r => Number(r.id));
  if (lots.length) {
    await sql("DELETE FROM litterature_jugements WHERE lien_id IN (SELECT id FROM litterature_liens WHERE lot_id IN (?))", [lots]);
    await sql("DELETE FROM archive_valeurs WHERE table_nom IN ('litterature_liens', 'litterature_jugements') AND ligne_id IN (SELECT id FROM litterature_liens WHERE lot_id IN (?))", [lots]);
    await sql("DELETE FROM litterature_liens WHERE lot_id IN (?)", [lots]);
    await sql("DELETE FROM litterature_lot_journal WHERE lot_id IN (?)", [lots]);
    await sql("DELETE FROM litterature_lots WHERE id IN (?)", [lots]);
  }
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'plant_molecules' AND ligne_cle LIKE ?", [`${PLANTE}:%`]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'litterature_reglages' AND ligne_cle = 'mode_C'");
  await sql("DELETE FROM litterature_reglages WHERE cle = 'mode_C'");
  await sql("DELETE FROM bibliography_entries WHERE notes = ?", [JETON]);
  await sql("DELETE FROM plant_molecules WHERE plant_id = ?", [PLANTE]);
  await sql("DELETE FROM plants WHERE id = ?", [PLANTE]);
  await sql("DELETE FROM molecules WHERE id IN (?)", [MOLECULES]);
}

/** Joué par server/litterature-base.test.ts. */
export function casControle(): void {
  beforeAll(async () => {
    await nettoyer();
    await sql("INSERT INTO plants (id, name, latin_name, category) VALUES (?, 'Plante (essai L3 contrôle)', 'Planta probata', 'autre')", [PLANTE]);
    for (const m of MOLECULES) await sql("INSERT INTO molecules (id, name) VALUES (?, ?)", [m, `Molécule ${m} (essai L3 contrôle)`]);

    // 25 liens B automatiques, un B proposé ; 20 liens C automatiques (pour la justesse).
    lotB = await lot("entite");
    for (let i = 0; i < 25; i++) {
      liensB.push(await lien(lotB, { entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: await fiche(`B${i}`), methode: "B", source: "OpenAlex", relation: "mentionne", statut: "automatique", extrait: `Phrase ${i}.` }));
    }
    lienB_propose = await lien(lotB, { entite_type: "molecule", entite_id: MOLECULES[0], bibliography_entry_id: await fiche("Bp"), methode: "B", source: "OpenAlex", relation: "mentionne", statut: "proposé", motif: "autre entité nommée dans la phrase" });
    for (let i = 0; i < 20; i++) {
      await lien(lotB, { entite_type: "plante", entite_id: PLANTE, bibliography_entry_id: await fiche(`C${i}`), methode: "C", source: "Europe PMC", relation: "mentionne", statut: "automatique" });
    }
    lienE = await lien(lotB, { entite_type: "axe", entite_id: 950, bibliography_entry_id: await fiche("E"), methode: "E", source: "OpenAlex", relation: "suggestion", statut: "automatique" });

    // Méthode A, dans un lot : un couple créé par le lot, un couple créé par le lot mais repris
    // par un autre lot, un couple qui existait avant, et une proposition.
    lotA = await lot("lotus-application");
    lotAutre = await lot("lotus-application");
    const fA = await fiche("A");
    const fA2 = await fiche("A2");
    await sql("INSERT INTO plant_molecules (plant_id, molecule_id, source, notes) VALUES (?, ?, 'LOTUS (Wikidata)', 'Créé automatiquement par le lot L3'), (?, ?, 'LOTUS (Wikidata)', 'Créé automatiquement par le lot L3'), (?, ?, 'saisie', 'existait avant')", [
      PLANTE, MOLECULES[0], PLANTE, MOLECULES[1], PLANTE, MOLECULES[2],
    ]);
    lienA_cree = await lien(lotA, { ...couple(MOLECULES[0], { couple_cree: 1 }), bibliography_entry_id: fA });
    lienA_partage = await lien(lotA, { ...couple(MOLECULES[1], { couple_cree: 1 }), bibliography_entry_id: fA });
    await lien(lotAutre, { ...couple(MOLECULES[1]), bibliography_entry_id: fA2 });
    lienA_existant = await lien(lotA, { ...couple(MOLECULES[2]), bibliography_entry_id: fA });
    lienA_propose = await lien(lotB, { ...couple(MOLECULES[3], { statut: "proposé", motif: "méthode A en mode « proposé »" }), bibliography_entry_id: fA2 });
  }, 120_000);

  afterAll(nettoyer, 60_000);

  describe("contrôle par échantillon", () => {
    it("tire 20 liens automatiques de la méthode, au hasard, pas encore jugés", async () => {
      const e = await tirerEchantillon("B");
      expect(e).toHaveLength(20);
      expect(new Set(e.map(l => l.id)).size).toBe(20);
      expect(e.every(l => l.methode === "B" && l.statut === "automatique")).toBe(true);
      expect(e.some(l => l.id === lienB_propose)).toBe(false);
      for (const l of e.slice(0, 10)) await juger({ lienId: l.id, juste: true }, 7);
      const reste = await tirerEchantillon("B");
      expect(reste.some(l => e.slice(0, 10).some(j => j.id === l.id))).toBe(false);
      expect(reste.length).toBeGreaterThanOrEqual(15);
    });

    it("juger de nouveau archive l'ancien jugement", async () => {
      const id = liensB[0];
      await juger({ lienId: id, juste: true }, 7);
      await juger({ lienId: id, juste: false, note: "hors sujet" }, 7);
      const [j] = await sql("SELECT juste, note FROM litterature_jugements WHERE lien_id = ?", [id]);
      expect(j).toEqual({ juste: 0, note: "hors sujet" });
      const archives = await sql("SELECT valeurs FROM archive_valeurs WHERE table_nom = 'litterature_jugements' AND ligne_id = ?", [id]);
      expect(archives.length).toBeGreaterThanOrEqual(1);
      expect(archives.at(-1)!.valeurs).toMatchObject({ lien_id: id, juste: 1 });
      await expect(juger({ lienId: lienB_propose, juste: true }, 7)).rejects.toThrow(/automatique/);
    });

    it("la justesse par méthode ; sous 90 % sur au moins 20 jugements, le passage en « proposé » est proposé", async () => {
      const c = (await sql("SELECT id FROM litterature_liens WHERE lot_id = ? AND methode = 'C' ORDER BY id", [lotB])).map(r => Number(r.id));
      for (let i = 0; i < 19; i++) await juger({ lienId: c[i], juste: i >= 3 }, 7);
      let jC = (await justesse()).find(j => j.methode === "C")!;
      expect(jC).toMatchObject({ jugements: 19, justes: 16, alerte: false, mode: "automatique" });
      await juger({ lienId: c[19], juste: true }, 7);
      jC = (await justesse()).find(j => j.methode === "C")!;
      expect(jC).toMatchObject({ jugements: 20, justes: 17, alerte: true });
      expect(jC.taux).toBeCloseTo(0.85, 5);

      // Le clic : un réglage, l'ancienne valeur archivée.
      await appRouter.createCaller(contexte("admin")).litterature.reglages.mode({ methode: "C", mode: "proposé", raison: "justesse sous 90 %" });
      jC = (await justesse()).find(j => j.methode === "C")!;
      expect(jC).toMatchObject({ mode: "proposé", alerte: false });
    });
  });

  describe("décider d'une proposition", () => {
    it("valider un couple proposé (méthode A) le crée ; l'ancienne ligne est archivée", async () => {
      await deciderLien({ lienId: lienA_propose, statut: "validé", raison: "lu dans l'article" }, 7);
      const [l] = await sql("SELECT statut, couple_cree, modifie_par FROM litterature_liens WHERE id = ?", [lienA_propose]);
      expect(l).toEqual({ statut: "validé", couple_cree: 1, modifie_par: 7 });
      const couple = await sql("SELECT source, CAST(provenance AS CHAR) AS provenance FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [PLANTE, MOLECULES[3]]);
      expect(couple).toHaveLength(1);
      // Lot N4b : un couple validé par un administrateur est « V ».
      expect(couple[0].provenance).toBe("V");
      expect(await sql("SELECT id FROM archive_valeurs WHERE table_nom = 'litterature_liens' AND ligne_id = ?", [lienA_propose])).toHaveLength(1);
    });

    it("rejeter une proposition", async () => {
      await deciderLien({ lienId: lienB_propose, statut: "rejeté", raison: "autre plante" }, 7);
      const [l] = await sql("SELECT statut, motif FROM litterature_liens WHERE id = ?", [lienB_propose]);
      expect(l.statut).toBe("rejeté");
      await expect(deciderLien({ lienId: lienB_propose, statut: "validé", raison: "" }, 7)).rejects.toThrow(/rejeté/);
    });
  });

  describe("retirer les liens d'un lot", () => {
    it("l'aperçu compte et n'écrit rien", async () => {
      const avant = await sql("SELECT COUNT(*) AS n FROM archive_valeurs");
      const a = await apercuRetrait({ lotId: lotA });
      expect(a).toMatchObject({ liens: 3, couplesARetirer: 1, couplesGardes: 1 });
      expect(await sql("SELECT COUNT(*) AS n FROM archive_valeurs")).toEqual(avant);
      expect((await sql("SELECT statut FROM litterature_liens WHERE id = ?", [lienA_cree]))[0].statut).toBe("automatique");
    });

    it("le retrait archive chaque lien, puis le passe « retiré » ; un couple créé par le lot et orphelin est archivé puis ôté", async () => {
      const r = await retirerLiens({ lotId: lotA }, 7, "contrôle : lot à reprendre");
      expect(r).toMatchObject({ liensRetires: 3, couplesRetires: 1, couplesGardes: 1 });
      const liens = await sql("SELECT id, statut, modifie_par FROM litterature_liens WHERE lot_id = ? ORDER BY id", [lotA]);
      expect(liens.every(l => l.statut === "retiré" && l.modifie_par === 7)).toBe(true);
      for (const l of liens) expect(await sql("SELECT id FROM archive_valeurs WHERE table_nom = 'litterature_liens' AND ligne_id = ?", [l.id])).not.toHaveLength(0);
      // Le couple créé par le lot, sans autre lien : archivé, puis ôté.
      expect(await sql("SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [PLANTE, MOLECULES[0]])).toHaveLength(0);
      const [arch] = await sql("SELECT valeurs FROM archive_valeurs WHERE table_nom = 'plant_molecules' AND ligne_cle = ?", [`${PLANTE}:${MOLECULES[0]}`]);
      expect(arch.valeurs).toMatchObject({ plant_id: PLANTE, molecule_id: MOLECULES[0], source: "LOTUS (Wikidata)" });
      // Repris par un autre lot : gardé. Existait avant : jamais touché.
      expect(await sql("SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [PLANTE, MOLECULES[1]])).toHaveLength(1);
      expect(await sql("SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [PLANTE, MOLECULES[2]])).toHaveLength(1);
      // Les fiches restent.
      expect(await sql("SELECT id FROM bibliography_entries WHERE notes = ? AND title = 'A'", [JETON])).toHaveLength(1);
      // Le retrait a son lot et son journal.
      const [lotRetrait] = await sql("SELECT nature, etat FROM litterature_lots WHERE id = ?", [r.lotId]);
      expect(lotRetrait).toEqual({ nature: "retrait", etat: "fini" });
      expect(Number((await sql("SELECT COUNT(*) AS n FROM litterature_lot_journal WHERE lot_id = ?", [r.lotId]))[0].n)).toBeGreaterThanOrEqual(3);
      // Un second retrait ne trouve plus rien.
      expect(await apercuRetrait({ lotId: lotA })).toMatchObject({ liens: 0 });
    });

    it("par méthode", async () => {
      expect(await apercuRetrait({ methode: "E" })).toMatchObject({ liens: 1 });
      const r = await retirerLiens({ methode: "E" }, 7, "méthode E à reprendre");
      expect(r.liensRetires).toBe(1);
      expect((await sql("SELECT statut FROM litterature_liens WHERE id = ?", [lienE]))[0].statut).toBe("retiré");
    });

    it("réservé à l'administration", async () => {
      const p = appRouter.createCaller(contexte(null));
      await expect(p.litterature.controle.echantillon({ methode: "B" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(p.litterature.retrait.appliquer({ lotId: lotB, raison: "x" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      const u = appRouter.createCaller(contexte("user"));
      await expect(u.litterature.liens.decider({ lienId: lienE, statut: "validé", raison: "x" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });
}
