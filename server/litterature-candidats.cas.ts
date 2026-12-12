/**
 * Lot L3, étape 3 : « Enregistrer les candidats » d'une entité, sur la base de test.
 *
 * Le pilote rejoue ses passages enregistrés (base synthétique en mémoire, réponses réelles de
 * Wikidata, d'OpenAlex et d'Europe PMC) ; les liens s'écrivent dans la base de test.
 * - A : couples « rapporte la présence », comme l'application en masse ;
 * - B et C : l'article « mentionne » l'entité, automatique, avec l'extrait exact ; les autres
 *   entités de l'extrait sont seulement proposées ;
 * - C sur un axe : proposé (non mesuré) ; E : « suggestion » automatique pour l'axe ; D : rien ;
 * - les articles absents reçoivent une fiche (OpenAlex, un lot de DOI), publique ;
 * - enregistrer deux fois ne crée aucun doublon ; une proposition devient automatique quand le
 *   passage de l'entité elle-même la trouve (archivée d'abord) ;
 * - une méthode en mode « proposé » ne pose que des propositions ;
 * - tout est réservé à l'administration.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { viderLaMemoireDuPilote } from "./bibliographie/pilote";
import { estMasquee } from "./db/fichesMasquees";
import { enregistrerCandidats } from "./litterature/candidats";
import { appRouter } from "./routers";
import { contexte, reseauDesCandidats, sql } from "./test-support/litterature/base";
import { baseSynthetique, MOLECULES, PLANTES } from "./test-support/pilote/base-synthetique";
import { REGLAGES_ENREGISTRES } from "./test-support/pilote/rejouer";

const IDS_PLANTES = PLANTES.map(p => Number(p.id));
const IDS_MOLECULES = MOLECULES.map(m => Number(m.id));
const lots: number[] = [];

export const options = (client: ReturnType<typeof reseauDesCandidats>["client"]) => ({
  userId: 7,
  openalex: client,
  lire: baseSynthetique().lire,
  pilote: REGLAGES_ENREGISTRES,
  now: () => new Date("2026-12-12T11:00:00Z"),
});

/** Retire tout ce que les cas de la base synthétique ont écrit (lots, liens, fiches, entités). */
export async function nettoyerBaseSynthetique(): Promise<void> {
  const lotsDuTest = (
    await sql(
      "SELECT DISTINCT lot_id FROM litterature_liens WHERE (entite_type = 'plante' AND entite_id IN (?)) OR (entite_type = 'molecule' AND entite_id IN (?)) OR (entite_type IN ('axe', 'couple') AND entite_id IN (?, 4, 30003, 1, 30001))",
      [IDS_PLANTES, IDS_MOLECULES, IDS_PLANTES]
    )
  ).map(r => Number(r.lot_id));
  const tous = [...new Set([...lotsDuTest, ...lots])];
  if (tous.length) {
    const fiches = (await sql("SELECT bibliography_entry_id AS id FROM litterature_fiches WHERE lot_id IN (?)", [tous])).map(r => Number(r.id));
    await sql("DELETE FROM archive_valeurs WHERE table_nom = 'litterature_liens' AND ligne_id IN (SELECT id FROM litterature_liens WHERE lot_id IN (?))", [tous]);
    await sql("DELETE FROM litterature_liens WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_fiches WHERE lot_id IN (?)", [tous]);
    if (fiches.length) await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [fiches]);
    await sql("DELETE FROM litterature_lot_journal WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_lots WHERE id IN (?)", [tous]);
  }
  await sql("DELETE FROM plant_molecules WHERE plant_id IN (?)", [IDS_PLANTES]);
  await sql("DELETE FROM plants WHERE id IN (?)", [IDS_PLANTES]);
  await sql("DELETE FROM molecules WHERE id IN (?)", [IDS_MOLECULES]);
  await sql("DELETE FROM litterature_reglages WHERE cle IN ('mode_B', 'budget_jour_usd')");
  await sql("DELETE FROM litterature_file WHERE (entite_type = 'plante' AND entite_id IN (?)) OR (entite_type = 'molecule' AND entite_id IN (?)) OR (entite_type = 'axe' AND entite_id IN (4, 30003, 1, 30001))", [IDS_PLANTES, IDS_MOLECULES]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'litterature_reglages' AND ligne_cle IN ('mode_B', 'budget_jour_usd')");
}

/** Installe dans la base de test les plantes et les molécules de la base synthétique du pilote. */
export async function installerBaseSynthetique(): Promise<void> {
  await nettoyerBaseSynthetique();
  // Les plantes et les molécules de la base synthétique du pilote, sous les mêmes identifiants :
  // les couples créés par la méthode A visent des lignes qui existent.
  for (const p of PLANTES) {
    await sql("INSERT INTO plants (id, name, latin_name, category, wikidata_qid) VALUES (?, ?, ?, 'autre', ?)", [p.id, `${p.name} (essai L3)`, p.latin_name, p.wikidata_qid]);
  }
  for (const m of MOLECULES) {
    await sql("INSERT INTO molecules (id, name, wikidata_qid, inchi_key) VALUES (?, ?, ?, ?)", [m.id, `${m.name} (essai L3)`, m.wikidata_qid || null, m.inchi_key || null]);
  }
  await sql("INSERT INTO plant_molecules (plant_id, molecule_id, role, source) VALUES (150008, 51, 'majeur', 'LOTUS')");
}

/** « Enregistrer les candidats ». Joué par server/litterature-base.test.ts, après les autres cas du lot L3. */
export function casEnregistrerLesCandidats(): void {
  beforeAll(installerBaseSynthetique, 60_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    await nettoyerBaseSynthetique();
  }, 60_000);

  const liensDe = (lotId: number) => sql("SELECT * FROM litterature_liens WHERE lot_id = ? ORDER BY id", [lotId]);

  describe("Enregistrer les candidats d'une entité", () => {
    it("axe : E en « suggestion » automatique, B automatique, C proposé (non mesuré sur un axe), fiches créées publiques", async () => {
      viderLaMemoireDuPilote();
      const reseau = reseauDesCandidats();
      const res = await enregistrerCandidats({ type: "axe", id: 4 }, options(reseau.client));
      lots.push(res.lotId);
      expect(reseau.inconnues).toEqual([]);
      expect(reseau.appelsLotDoi).toHaveLength(1);
      expect(res.comptes).toMatchObject({ candidats: 43, fiches_creees: 9, dois_introuvables: 0, liens_automatiques: 10, liens_proposes: 6, liens_deja_la: 0 });
      const liens = await liensDe(res.lotId);
      const e = liens.filter(l => l.methode === "E");
      expect(e).toHaveLength(4);
      for (const l of e) expect(l).toMatchObject({ entite_type: "axe", entite_id: 4, source: "OpenAlex", relation: "suggestion", statut: "automatique", motif: null });
      const b = liens.filter(l => l.methode === "B");
      expect(b).toHaveLength(6);
      for (const l of b) {
        expect(l).toMatchObject({ entite_type: "axe", entite_id: 4, relation: "mentionne", statut: "automatique" });
        expect(l.extrait.length).toBeGreaterThan(10);
      }
      const c = liens.filter(l => l.methode === "C");
      expect(c.filter(l => l.entite_type === "axe").every(l => l.statut === "proposé" && l.motif === "méthode C sur un axe : non mesurée")).toBe(true);
      expect(c.filter(l => l.entite_type !== "axe").every(l => l.statut === "proposé" && l.motif === "autre entité reconnue dans le passage")).toBe(true);
      expect(liens.filter(l => l.methode === "D" || l.methode === "A")).toEqual([]);
      const fiches = await sql("SELECT bibliography_entry_id AS id, methode FROM litterature_fiches WHERE lot_id = ?", [res.lotId]);
      expect(fiches).toHaveLength(9);
      for (const f of fiches) expect(await estMasquee(f.id)).toBe(false);
    });

    let lotPlante = 0;
    let reseauPlante: ReturnType<typeof reseauDesCandidats>;
    it("plante : couples A, B et C « mentionne » automatiques avec l'extrait exact, autres entités proposées", async () => {
      viderLaMemoireDuPilote();
      const reseau = (reseauPlante = reseauDesCandidats());
      const coupleAvant = (await sql("SELECT * FROM plant_molecules WHERE plant_id = 150008 AND molecule_id = 51"))[0];
      const res = await enregistrerCandidats({ type: "plante", id: 150008 }, options(reseau.client));
      lots.push((lotPlante = res.lotId));
      expect(reseau.inconnues).toEqual([]);
      expect(res.comptes).toMatchObject({ fiches_creees: 13, couples_crees: 3, liens_automatiques: 18, liens_proposes: 3, liens_deja_la: 0 });
      const liens = await liensDe(res.lotId);
      const a = liens.filter(l => l.methode === "A");
      expect(a).toHaveLength(7);
      for (const l of a) expect(l).toMatchObject({ entite_type: "couple", entite_id: 150008, relation: "rapporte la présence", statut: "automatique" });
      expect((await sql("SELECT * FROM plant_molecules WHERE plant_id = 150008 AND molecule_id = 51"))[0]).toEqual(coupleAvant);
      expect((await sql("SELECT molecule_id FROM plant_molecules WHERE plant_id = 150008 AND source = 'LOTUS (Wikidata)' ORDER BY molecule_id")).map(r => r.molecule_id)).toEqual([52, 53, 30002]);
      const bc = liens.filter(l => (l.methode === "B" || l.methode === "C") && l.entite_type === "plante" && l.entite_id === 150008);
      expect(bc.filter(l => l.methode === "B")).toHaveLength(9);
      expect(bc.filter(l => l.methode === "C")).toHaveLength(2);
      for (const l of bc) {
        expect(l).toMatchObject({ relation: "mentionne", statut: "automatique", motif: null });
        expect(l.extrait.length).toBeGreaterThan(10);
        expect(l.extrait.length).toBeLessThanOrEqual(1000);
        expect(["titre", "resume"].includes(l.position) || l.methode === "C").toBe(true);
      }
      const proposes = liens.filter(l => l.statut === "proposé");
      expect(proposes).toHaveLength(3);
      for (const l of proposes) expect(l.motif).toBe("autre entité reconnue dans le passage");
    });

    it("enregistrer de nouveau ne crée aucun doublon ; une proposition trouvée par le passage de l'entité devient automatique, archivée d'abord", async () => {
      // Une proposition comme en pose le passage d'une autre entité, sur un article que le passage de la plante trouve lui-même.
      const [lien] = await sql("SELECT * FROM litterature_liens WHERE lot_id = ? AND methode = 'B' ORDER BY id LIMIT 1", [lotPlante]);
      await sql("UPDATE litterature_liens SET statut = 'proposé', motif = 'autre entité nommée dans la phrase' WHERE id = ?", [lien.id]);
      const avant = await sql("SELECT COUNT(*) AS n FROM litterature_liens");
      // La mémoire du pilote et le cache du client OpenAlex sont gardés : rien ne repart sur le réseau.
      const appelsAvant = reseauPlante.appelsLotDoi.length;
      const res = await enregistrerCandidats({ type: "plante", id: 150008 }, options(reseauPlante.client));
      lots.push(res.lotId);
      expect(reseauPlante.appelsLotDoi.length).toBe(appelsAvant);
      expect(res.appelsOpenAlex).toBe(0);
      expect(res.comptes).toMatchObject({ fiches_creees: 0, couples_crees: 0, liens_automatiques: 0, liens_proposes: 0, propositions_devenues_automatiques: 1 });
      expect((await sql("SELECT COUNT(*) AS n FROM litterature_liens"))[0].n).toBe(avant[0].n);
      const [apres] = await sql("SELECT statut, motif, lot_id FROM litterature_liens WHERE id = ?", [lien.id]);
      expect(apres).toEqual({ statut: "automatique", motif: null, lot_id: res.lotId });
      const [archive] = await sql("SELECT valeurs, raison FROM archive_valeurs WHERE table_nom = 'litterature_liens' AND ligne_id = ? ORDER BY id DESC LIMIT 1", [lien.id]);
      expect(archive.raison).toMatch(/Proposition devenue automatique/);
      expect((typeof archive.valeurs === "string" ? JSON.parse(archive.valeurs) : archive.valeurs).statut).toBe("proposé");
    });

    it("une méthode en mode « proposé » ne pose que des propositions", async () => {
      await sql("INSERT INTO litterature_reglages (cle, valeur) VALUES ('mode_B', 'proposé') ON DUPLICATE KEY UPDATE valeur = 'proposé'");
      try {
        viderLaMemoireDuPilote();
        const reseau = reseauDesCandidats();
        const res = await enregistrerCandidats({ type: "molecule", id: 30002 }, options(reseau.client));
        lots.push(res.lotId);
        expect(reseau.inconnues).toEqual([]);
        const b = (await liensDe(res.lotId)).filter(l => l.methode === "B" && l.entite_type === "molecule" && l.entite_id === 30002);
        expect(b.length).toBeGreaterThan(0);
        for (const l of b) expect(l).toMatchObject({ statut: "proposé", motif: "méthode B en mode « proposé »" });
        const c = (await liensDe(res.lotId)).filter(l => l.methode === "C" && l.entite_type === "molecule" && l.entite_id === 30002);
        expect(c.length).toBeGreaterThan(0);
        for (const l of c) expect(l.statut).toBe("automatique");
      } finally {
        await sql("DELETE FROM litterature_reglages WHERE cle = 'mode_B'");
      }
    });

    it("« Enregistrer les candidats » est réservé à l'administration", async () => {
      const appel = (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.candidats.enregistrer({ type: "plante", id: 150008 });
      await expect(appel(appRouter.createCaller(contexte(null)))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
      await expect(appel(appRouter.createCaller(contexte("user")))).rejects.toMatchObject({ code: "FORBIDDEN" });
    });
  });
}
