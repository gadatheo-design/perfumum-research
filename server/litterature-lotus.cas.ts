/**
 * Lot L3, étape 2 : la méthode A en masse (LOTUS par Wikidata), sur la base de test.
 *
 * - la lecture de LOTUS garde les énoncés rapprochés et n'écrit rien dans les données du site ;
 *   relancée, elle ne relit pas une plante déjà lue ;
 * - l'aperçu compte (couples, fiches, DOI à lire, coût) et n'écrit rien ;
 * - « Appliquer » lit les DOI absents dans OpenAlex (un appel par lot de 100), crée leurs fiches
 *   (publiques, avec leur provenance), crée les couples absents de plant_molecules (étiquetés
 *   LOTUS) sans toucher aux couples présents ni aux fiches existantes, pose les liens
 *   « rapporte la présence » au statut automatique, et tient un journal ;
 * - un DOI inconnu d'OpenAlex est noté, sans fiche ni lien ; appliquer de nouveau ne crée aucun
 *   doublon ;
 * - en mode « proposé », aucun couple n'est créé et les liens attendent la décision de Ted ;
 * - tout est réservé à l'administration.
 *
 * Réseau : Wikidata par la réponse enregistrée du pilote, OpenAlex par l'enregistrement du lot de
 * DOI (tools/enregistrer-reponses-litterature.ts). Aucune donnée réelle de Ted.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { lecteurDuSite, lireReferentiel, type Referentiel } from "./bibliographie/base";
import { estMasquee } from "./db/fichesMasquees";
import { apercuLotus, executerApplication, lireLotus, preparerApplication, preparerLecture, relireLesErreurs, remplacerCiblesLotus } from "./litterature/lotusEnMasse";
import { sparqlQuery } from "./utils/sparql";
import { appRouter } from "./routers";
import { contexte, inserer, openalexLotDoi, rejouerLeReseau, sql } from "./test-support/litterature/base";
import { DOI_DEJA_EN_BASE, DOIS_A_LIRE, LIMITE_ENREGISTREE, MOLECULES_LOTUS, QID_BOSWELLIA } from "./test-support/litterature/donnees";

const JETON = "l3lotus-5b2e";
const ids = { plante: 0, plante2: 0, plante3: 0, fiche: 0, molecules: {} as Record<string, number> };
const lots: number[] = [];
const sansPause = { pauseMs: 0, sleep: async () => undefined, limite: LIMITE_ENREGISTREE, referentiel: undefined as Referentiel | undefined };

/** Le référentiel des molécules de l'essai seulement : d'autres suites écrivent des molécules en même temps. */
async function referentielDeLEssai(): Promise<Referentiel> {
  return lireReferentiel(async (requete, params) => {
    const lignes = await lecteurDuSite(requete, params);
    return /FROM molecules/.test(requete) ? lignes.filter(l => String(l.name ?? "").includes(JETON)) : lignes;
  });
}

async function compter() {
  const [pm] = await sql("SELECT COUNT(*) AS n FROM plant_molecules");
  const [be] = await sql("SELECT COUNT(*) AS n FROM bibliography_entries");
  const [ll] = await sql("SELECT COUNT(*) AS n FROM litterature_liens");
  const [lf] = await sql("SELECT COUNT(*) AS n FROM litterature_fiches");
  return { plant_molecules: Number(pm.n), bibliography_entries: Number(be.n), litterature_liens: Number(ll.n), litterature_fiches: Number(lf.n) };
}

async function nettoyer() {
  const plantes = (await sql("SELECT id FROM plants WHERE name LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  const molecules = (await sql("SELECT id FROM molecules WHERE name LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  const lotsDuTest = plantes.length
    ? (await sql("SELECT DISTINCT lot_id FROM litterature_liens WHERE plant_id IN (?) UNION SELECT DISTINCT lot_id FROM litterature_lotus_lectures WHERE plant_id IN (?)", [plantes, plantes])).map(r => Number(r.lot_id))
    : [];
  const tousLesLots = [...new Set([...lotsDuTest, ...lots])];
  if (tousLesLots.length) {
    const fiches = (await sql("SELECT bibliography_entry_id AS id FROM litterature_fiches WHERE lot_id IN (?)", [tousLesLots])).map(r => Number(r.id));
    await sql("DELETE FROM litterature_jugements WHERE lien_id IN (SELECT id FROM litterature_liens WHERE lot_id IN (?))", [tousLesLots]);
    await sql("DELETE FROM litterature_liens WHERE lot_id IN (?)", [tousLesLots]);
    await sql("DELETE FROM litterature_fiches WHERE lot_id IN (?)", [tousLesLots]);
    if (fiches.length) await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [fiches]);
    await sql("DELETE FROM litterature_lotus_enonces WHERE lot_id IN (?)", [tousLesLots]);
    await sql("DELETE FROM litterature_lotus_lectures WHERE lot_id IN (?)", [tousLesLots]);
    await sql("DELETE FROM litterature_lot_journal WHERE lot_id IN (?)", [tousLesLots]);
    await sql("DELETE FROM litterature_lots WHERE id IN (?)", [tousLesLots]);
  }
  if (plantes.length) await sql("DELETE FROM plant_molecules WHERE plant_id IN (?)", [plantes]);
  if (plantes.length) await sql("DELETE FROM plants WHERE id IN (?)", [plantes]);
  if (molecules.length) await sql("DELETE FROM molecules WHERE id IN (?)", [molecules]);
  await sql("DELETE FROM bibliography_entries WHERE entry_key LIKE ?", [`${JETON}%`]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'litterature_reglages' AND ligne_cle = 'mode_A' AND origine = 'lot L3'");
  await sql("DELETE FROM litterature_reglages WHERE cle = 'mode_A'");
}

/** La méthode A en masse. Joué par server/litterature-base.test.ts, après les autres cas du lot L3. */
export function casLotusEnMasse(): void {
  beforeAll(async () => {
    await nettoyer();
    // Ces cas portent sur la méthode A en masse, pas sur les décisions de Ted : aucune cible, chaque
    // QID va à la fiche lue. Le fichier de l'annexe (n2-lotus-cibles.tsv) saute depuis le quatrième
    // complément du lot N2 (17.12) le QID de Boswellia sacra (Q133964, 150008 « Oliban (Encens) »,
    // matière sans fiche d'espèce), dont ces cas rejouent la réponse enregistrée.
    remplacerCiblesLotus(new Map());
    ids.plante = await inserer("INSERT INTO plants (name, latin_name, category, wikidata_qid) VALUES (?, 'Boswellia sacra', 'resine', ?)", [`Encens ${JETON}`, QID_BOSWELLIA]);
    // Une seconde plante au même identifiant Wikidata : elle sert l'essai du mode « proposé ».
    ids.plante2 = await inserer("INSERT INTO plants (name, latin_name, category, wikidata_qid) VALUES (?, 'Boswellia sacra', 'resine', ?)", [`Encens bis ${JETON}`, QID_BOSWELLIA]);
    for (const m of MOLECULES_LOTUS) {
      ids.molecules[m.cle] = await inserer("INSERT INTO molecules (name, wikidata_qid, inchi_key) VALUES (?, ?, ?)", [`${m.nom} ${JETON}`, m.qid, m.inchikey]);
    }
    // Le limonène est déjà relié à la plante : ce couple-là ne doit pas changer.
    await sql("INSERT INTO plant_molecules (plant_id, molecule_id, role, source) VALUES (?, ?, 'majeur', 'essai')", [ids.plante, ids.molecules.limonene]);
    sansPause.referentiel = await referentielDeLEssai();
    ids.fiche = await inserer("INSERT INTO bibliography_entries (entry_key, title, year, doi) VALUES (?, ?, 1987, ?)", [
      `${JETON}-fiche`,
      `Une fiche déjà là ${JETON}`,
      `https://doi.org/${DOI_DEJA_EN_BASE.toUpperCase()}`,
    ]);
  }, 60_000);

  afterAll(async () => {
    vi.unstubAllGlobals();
    remplacerCiblesLotus(null);
    await nettoyer();
  }, 60_000);

  describe("méthode A en masse : lire LOTUS, aperçu, appliquer", () => {
    let lecture = 0;

    it("la lecture garde les énoncés rapprochés d'une molécule de la base, sans rien écrire dans les données du site", async () => {
      const avant = await compter();
      const reseau = rejouerLeReseau();
      lecture = await preparerLecture({ userId: 7, plantes: [ids.plante] });
      lots.push(lecture);
      const comptes = await lireLotus(lecture, { userId: 7, ...sansPause });
      expect(reseau.inconnues).toEqual([]);
      expect(reseau.appels.every(url => url.startsWith("https://query.wikidata.org/sparql?"))).toBe(true);
      expect(reseau.appels).toHaveLength(1);
      expect(comptes).toMatchObject({ plantes_a_lire: 1, plantes_lues: 1, plantes_en_erreur: 0, enonces_rapproches: 7 });
      expect(comptes.enonces_lus).toBeGreaterThan(100);
      const rapproches = await sql("SELECT molecule_id, rapproche_par, COUNT(*) AS n FROM litterature_lotus_enonces WHERE lot_id = ? GROUP BY molecule_id, rapproche_par ORDER BY molecule_id", [lecture]);
      expect(rapproches.map(r => [Number(r.molecule_id), r.rapproche_par, Number(r.n)])).toEqual([
        [ids.molecules.limonene, "identifiant Wikidata", 2],
        [ids.molecules.linalol, "identifiant Wikidata", 1],
        [ids.molecules.elemolique, "InChIKey", 2],
        [ids.molecules.pinene, "InChIKey", 2],
      ]);
      expect(await compter()).toEqual(avant);
      const [lot] = await sql("SELECT etat FROM litterature_lots WHERE id = ?", [lecture]);
      expect(lot.etat).toBe("fini");
    });

    it("relancée, la lecture ne relit pas une plante déjà lue", async () => {
      const reseau = rejouerLeReseau();
      const comptes = await lireLotus(lecture, { userId: 7, ...sansPause });
      expect(reseau.appels).toEqual([]);
      expect(comptes.enonces_rapproches).toBe(7);
    });

    it("l'aperçu compte couples, fiches, DOI à lire et coût, et n'écrit rien", async () => {
      const avant = await compter();
      const apercu = await apercuLotus(lecture);
      expect(apercu.mode).toBe("automatique");
      expect(apercu.comptes).toMatchObject({
        plantes_lues: 1,
        enonces_rapproches: 7,
        couples: 4,
        couples_existants: 1,
        couples_a_creer: 3,
        references: 4,
        fiches_existantes: 1,
        dois_a_lire: 3,
        liens_nouveaux_au_plus: 7,
        liens_deja_la: 0,
      });
      expect(apercu.appelsOpenAlexEstimes).toBe(1);
      expect(apercu.coutEstimeUsd).toBeCloseTo(0.0001, 6);
      expect(apercu.exemples.length).toBeGreaterThan(0);
      expect(apercu.exemples[0].plante).toContain("Boswellia sacra");
      expect(await compter()).toEqual(avant);
    });

    it("« Appliquer » crée les fiches, les couples absents (LOTUS) et les liens automatiques ; un DOI inconnu d'OpenAlex est noté et passé", async () => {
      const ficheAvant = (await sql("SELECT * FROM bibliography_entries WHERE id = ?", [ids.fiche]))[0];
      const coupleAvant = (await sql("SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [ids.plante, ids.molecules.limonene]))[0];
      // OpenAlex ne connaît pas (dans cet essai) le second article de l'acide élémolique.
      const openalex = openalexLotDoi([DOIS_A_LIRE[1]]);
      const lotId = await preparerApplication(lecture, 7);
      lots.push(lotId);
      const res = await executerApplication(lotId, lecture, { userId: 7, openalex: openalex.client, now: () => new Date("2026-12-12T10:00:00Z") });
      expect(openalex.appels).toHaveLength(1);
      expect(res.appelsOpenAlex).toBe(1);
      expect(res.comptes).toMatchObject({ fiches_creees: 2, dois_introuvables: 1, couples_crees: 3, liens_automatiques: 6, liens_proposes: 0, liens_deja_la: 0, references_sans_fiche: 1 });

      // Les fiches créées : métadonnées d'OpenAlex, provenance, publiques.
      const creees = await sql(
        "SELECT b.id, b.doi, b.title, b.year, b.journal, b.authors, b.notes, f.methode, f.lot_id, f.openalex_id FROM litterature_fiches f JOIN bibliography_entries b ON b.id = f.bibliography_entry_id WHERE f.lot_id = ? ORDER BY b.doi",
        [lotId]
      );
      expect(creees.map(f => f.doi)).toEqual([DOIS_A_LIRE[0], DOIS_A_LIRE[2]]);
      expect(creees[0]).toMatchObject({ year: 2020, journal: "Fitoterapia", methode: "A", lot_id: lotId, openalex_id: "W3044680255" });
      expect(creees[0].title).toMatch(/Boswellia carteri extract/);
      expect(creees[0].notes).toMatch(/lot L3 \(méthode A, lot \d+, 2026-12-12\)/);
      for (const f of creees) expect(await estMasquee(f.id)).toBe(false);

      // La fiche existante et le couple existant sont intacts.
      expect((await sql("SELECT * FROM bibliography_entries WHERE id = ?", [ids.fiche]))[0]).toEqual(ficheAvant);
      expect((await sql("SELECT * FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [ids.plante, ids.molecules.limonene]))[0]).toEqual(coupleAvant);

      // Les couples créés : étiquetés LOTUS, avec le lot et la date.
      const couples = await sql("SELECT molecule_id, source, notes FROM plant_molecules WHERE plant_id = ? AND molecule_id <> ? ORDER BY molecule_id", [ids.plante, ids.molecules.limonene]);
      expect(couples.map(c => Number(c.molecule_id))).toEqual([ids.molecules.linalol, ids.molecules.elemolique, ids.molecules.pinene].sort((a, b) => a - b));
      for (const c of couples) {
        expect(c.source).toBe("LOTUS (Wikidata)");
        expect(c.notes).toMatch(new RegExp(`lot L3 \\(lot ${lotId}, 2026-12-12\\)`));
      }

      // Les liens : « rapporte la présence », automatiques, avec la référence Wikidata.
      const liens = await sql("SELECT * FROM litterature_liens WHERE lot_id = ? ORDER BY molecule_id, bibliography_entry_id", [lotId]);
      expect(liens).toHaveLength(6);
      for (const l of liens) {
        expect(l).toMatchObject({ entite_type: "couple", entite_id: ids.plante, plant_id: ids.plante, methode: "A", source: "LOTUS", relation: "rapporte la présence", statut: "automatique" });
        expect(l.entite_id2).toBe(l.molecule_id);
        expect(l.reference_wikidata).toMatch(/^Q\d+$/);
      }
      expect(liens.filter(l => l.couple_cree === 1)).toHaveLength(3);
      expect(liens.filter(l => l.molecule_id === ids.molecules.limonene).every(l => l.couple_cree === 0)).toBe(true);
      expect(liens.some(l => l.bibliography_entry_id === ids.fiche)).toBe(true);

      // Le journal.
      const journal = await sql("SELECT action, objet, cle FROM litterature_lot_journal WHERE lot_id = ? ORDER BY rang", [lotId]);
      expect(journal.filter(j => j.action === "créée" && j.objet === "fiche")).toHaveLength(2);
      expect(journal.filter(j => j.action === "créé" && j.objet === "couple")).toHaveLength(3);
      expect(journal.filter(j => j.action === "introuvable").map(j => j.cle)).toEqual([DOIS_A_LIRE[1]]);
      const [lot] = await sql("SELECT etat, nature, methode, appels_openalex, cout_usd FROM litterature_lots WHERE id = ?", [lotId]);
      expect(lot).toMatchObject({ etat: "fini", nature: "lotus-application", methode: "A", appels_openalex: 1 });
      expect(Number(lot.cout_usd)).toBeCloseTo(0.0001, 4);
    });

    it("appliquer de nouveau ne crée aucun doublon ; le DOI connu entre-temps reçoit sa fiche et son lien", async () => {
      const openalex = openalexLotDoi();
      const lotId = await preparerApplication(lecture, 7);
      lots.push(lotId);
      const res = await executerApplication(lotId, lecture, { userId: 7, openalex: openalex.client });
      // Seul le DOI resté sans fiche est demandé.
      expect(openalex.appels).toHaveLength(1);
      expect(decodeURIComponent(openalex.appels[0])).toContain(`filter=doi:${DOIS_A_LIRE[1]}&`);
      expect(res.comptes).toMatchObject({ fiches_creees: 1, dois_introuvables: 0, couples_crees: 0, liens_automatiques: 1, liens_deja_la: 6, references_sans_fiche: 0 });
      const [n] = await sql("SELECT COUNT(*) AS n FROM litterature_liens WHERE entite_type = 'couple' AND entite_id = ?", [ids.plante]);
      expect(Number(n.n)).toBe(7);

      // Une troisième fois : rien de nouveau, aucun appel à OpenAlex.
      const encore = openalexLotDoi();
      const lot3 = await preparerApplication(lecture, 7);
      lots.push(lot3);
      const res3 = await executerApplication(lot3, lecture, { userId: 7, openalex: encore.client });
      expect(encore.appels).toEqual([]);
      expect(res3.comptes).toMatchObject({ fiches_creees: 0, couples_crees: 0, liens_automatiques: 0, liens_deja_la: 7 });
    });

    it("en mode « proposé », aucun couple n'est créé et les liens attendent la décision", async () => {
      await sql("INSERT INTO litterature_reglages (cle, valeur) VALUES ('mode_A', 'proposé') ON DUPLICATE KEY UPDATE valeur = 'proposé'");
      try {
        rejouerLeReseau();
        const lecture2 = await preparerLecture({ userId: 7, plantes: [ids.plante2] });
        lots.push(lecture2);
        await lireLotus(lecture2, { userId: 7, ...sansPause });
        const apercu = await apercuLotus(lecture2);
        expect(apercu.mode).toBe("proposé");
        expect(apercu.comptes.couples_a_creer).toBe(0);
        const avant = await compter();
        const lotId = await preparerApplication(lecture2, 7);
        lots.push(lotId);
        const res = await executerApplication(lotId, lecture2, { userId: 7, openalex: openalexLotDoi().client });
        expect(res.comptes.couples_crees).toBe(0);
        expect(res.comptes.liens_automatiques).toBe(0);
        expect(res.comptes.liens_proposes).toBeGreaterThan(0);
        expect((await compter()).plant_molecules).toBe(avant.plant_molecules);
        const statuts = await sql("SELECT DISTINCT statut, motif FROM litterature_liens WHERE lot_id = ?", [lotId]);
        expect(statuts).toEqual([{ statut: "proposé", motif: "méthode A en mode « proposé »" }]);
      } finally {
        await sql("DELETE FROM litterature_reglages WHERE cle = 'mode_A'");
      }
    });

    it("tout est réservé à l'administration", async () => {
      const appels = [
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.lectures(),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.apercu({ lotId: lecture }),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.lancerLecture({ plantes: [ids.plante] }),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.appliquer({ lotId: lecture }),
      ];
      for (const appel of appels) {
        await expect(appel(appRouter.createCaller(contexte(null)))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
        await expect(appel(appRouter.createCaller(contexte("user")))).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
      const apercu = await appRouter.createCaller(contexte("admin")).litterature.lotus.apercu({ lotId: lecture });
      expect(apercu.comptes.enonces_rapproches).toBe(7);
      const lectures = await appRouter.createCaller(contexte("admin")).litterature.lotus.lectures();
      expect(lectures.some(l => l.id === lecture && l.etat === "fini")).toBe(true);
    });
  });

  // Lot L3, 14.12 : sur les 11 premières plantes lues en production, 2 étaient en erreur.
  describe("plantes en erreur : listées avec leur sorte, puis relues seules", () => {
    let lecture = 0;
    const admin = () => appRouter.createCaller(contexte("admin")).litterature.lotus;
    const enonces = async (plante: number) =>
      Number((await sql("SELECT COUNT(*) AS n FROM litterature_lotus_enonces WHERE lot_id = ? AND plant_id = ?", [lecture, plante]))[0].n);

    it("une plante dont Wikidata ne répond pas est notée en erreur, et listée avec la sorte de son erreur", async () => {
      lecture = await preparerLecture({ userId: 7, plantes: [ids.plante, ids.plante2] });
      lots.push(lecture);
      rejouerLeReseau();
      let appels = 0;
      const comptes = await lireLotus(lecture, {
        userId: 7,
        ...sansPause,
        lireSparql: async q => {
          appels++;
          if (appels === 1) throw new Error("Wikidata SPARQL timed out after 55000ms (2 attempts)");
          return sparqlQuery(q, { maxRetries: 0, timeoutMs: 25_000 });
        },
      });
      // Lot L4 : les deux fiches portent le même QID, lu une seule fois (sur la plus petite) ; le
      // délai dépassé vaut pour les deux, la seconde le dit.
      expect(appels).toBe(1);
      expect(comptes).toMatchObject({ plantes_a_lire: 2, plantes_lues: 0, plantes_en_erreur: 2 });
      expect(await enonces(ids.plante)).toBe(0);
      expect(await enonces(ids.plante2)).toBe(0);
      const liste = await admin().plantesEnErreur({ lotId: lecture });
      expect(liste).toEqual([
        expect.objectContaining({ plantId: ids.plante, qid: QID_BOSWELLIA, sorte: "délai", erreur: expect.stringMatching(/^Wikidata SPARQL timed out/) }),
        expect.objectContaining({ plantId: ids.plante2, qid: QID_BOSWELLIA, sorte: "délai", erreur: expect.stringMatching(new RegExp(`^même QID que la fiche ${ids.plante} : Wikidata SPARQL timed out`)) }),
      ]);
      const ligne = (await admin().lectures()).find(l => l.id === lecture);
      expect(ligne).toMatchObject({ etat: "fini", lues: 0, erreurs: 2, actions: { reprendre: false, relireErreurs: true } });
    });

    it("« Relire les plantes en erreur » relit leur QID une fois, sans doublon ni écriture hors des tables de travail", async () => {
      const avant = await compter();
      const [{ comptes: comptesAvant }] = await sql("SELECT comptes FROM litterature_lots WHERE id = ?", [lecture]);
      const reseau = rejouerLeReseau();
      const comptes = await relireLesErreurs(lecture, { userId: 7, ...sansPause });
      expect(reseau.appels).toHaveLength(1);
      expect(comptes).toMatchObject({ plantes_a_lire: 2, plantes_lues: 2, plantes_en_erreur: 0, enonces_rapproches: 7 });
      expect(await enonces(ids.plante)).toBe(7);
      expect(await enonces(ids.plante2)).toBe(0);
      const [seconde] = await sql("SELECT etat, enonces, erreur FROM litterature_lotus_lectures WHERE lot_id = ? AND plant_id = ?", [lecture, ids.plante2]);
      expect(seconde).toEqual({ etat: "lu", enonces: 0, erreur: `même QID que la fiche ${ids.plante}` });
      expect(await compter()).toEqual(avant);
      // La portée de la lecture ne change pas : ses deux plantes, pas la seule relue.
      const [{ comptes: comptesApres }] = await sql("SELECT comptes FROM litterature_lots WHERE id = ?", [lecture]);
      const portee = (c: unknown) => (typeof c === "string" ? JSON.parse(c) : c).plantes;
      expect(portee(comptesApres)).toEqual(portee(comptesAvant));
      expect(await admin().plantesEnErreur({ lotId: lecture })).toEqual([]);
    });

    it("sans plante en erreur, la relecture est refusée ; tout est réservé à l'administration", async () => {
      await expect(relireLesErreurs(lecture, { userId: 7, ...sansPause })).rejects.toThrow(/aucune plante en erreur/i);
      await expect(admin().relireErreurs({ lotId: lecture })).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });
      for (const appel of [
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.plantesEnErreur({ lotId: lecture }),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.relireErreurs({ lotId: lecture }),
      ]) {
        await expect(appel(appRouter.createCaller(contexte(null)))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
        await expect(appel(appRouter.createCaller(contexte("user")))).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
    });
  });

  // Lot L4, point 2 : dans une lecture, un QID n'est lu qu'une fois.
  describe("un QID lu une seule fois par lecture", () => {
    const ligneDe = async (lot: number, plante: number) =>
      (await sql("SELECT etat, enonces, erreur FROM litterature_lotus_lectures WHERE lot_id = ? AND plant_id = ?", [lot, plante]))[0];
    const enoncesDe = async (lot: number, plante: number) =>
      Number((await sql("SELECT COUNT(*) AS n FROM litterature_lotus_enonces WHERE lot_id = ? AND plant_id = ?", [lot, plante]))[0].n);

    beforeAll(async () => {
      ids.plante3 = await inserer("INSERT INTO plants (name, latin_name, category, wikidata_qid) VALUES (?, 'Boswellia sacra', 'resine', ?)", [`Encens ter ${JETON}`, QID_BOSWELLIA]);
    });
    afterAll(() => remplacerCiblesLotus(new Map()));

    it("trois fiches d'un QID sans cible : une requête, sur la plus petite ; les autres le disent", async () => {
      remplacerCiblesLotus(new Map());
      const reseau = rejouerLeReseau();
      const lot = await preparerLecture({ userId: 7, plantes: [ids.plante3, ids.plante2, ids.plante] });
      lots.push(lot);
      const comptes = await lireLotus(lot, { userId: 7, ...sansPause });
      expect(reseau.appels).toHaveLength(1);
      expect(comptes).toMatchObject({ plantes_a_lire: 3, plantes_lues: 3, plantes_en_erreur: 0, plantes_sautees: 0, enonces_rapproches: 7 });
      expect(await ligneDe(lot, ids.plante)).toEqual({ etat: "lu", enonces: expect.any(Number), erreur: null });
      expect(await enoncesDe(lot, ids.plante)).toBe(7);
      for (const autre of [ids.plante2, ids.plante3]) {
        expect(await ligneDe(lot, autre)).toEqual({ etat: "lu", enonces: 0, erreur: `même QID que la fiche ${ids.plante}` });
        expect(await enoncesDe(lot, autre)).toBe(0);
      }
      // L'aperçu garde la règle du lot N2 : un QID lu sur plusieurs fiches, sans cible, est sauté.
      const apercu = await apercuLotus(lot);
      expect(apercu.taxons.qidSautes).toEqual([
        expect.objectContaining({ qid: QID_BOSWELLIA, fichesLues: [ids.plante, ids.plante2, ids.plante3].sort((a, b) => a - b), regle: expect.stringMatching(/plusieurs fiches lues/) }),
      ]);
      expect(apercu.comptes.couples).toBe(0);
    });

    it("avec une cible dans le fichier des cibles, le QID est lu sur sa cible", async () => {
      remplacerCiblesLotus(new Map([[QID_BOSWELLIA, { cible: String(ids.plante3), regle: "essai L4" }]]));
      const reseau = rejouerLeReseau();
      const lot = await preparerLecture({ userId: 7, plantes: [ids.plante, ids.plante2, ids.plante3] });
      lots.push(lot);
      await lireLotus(lot, { userId: 7, ...sansPause });
      expect(reseau.appels).toHaveLength(1);
      expect(await enoncesDe(lot, ids.plante3)).toBe(7);
      for (const autre of [ids.plante, ids.plante2]) {
        expect(await ligneDe(lot, autre)).toEqual({ etat: "lu", enonces: 0, erreur: `même QID que la fiche ${ids.plante3}` });
      }
      const apercu = await apercuLotus(lot);
      expect(apercu.taxons.qidSautes).toEqual([]);
      expect(apercu.taxons.couplesParCible.map(c => c.plantId)).toEqual([ids.plante3]);
    });

    it("un QID sauté par le fichier des cibles (cible vide) n'est pas lu ; la ligne de lecture le dit", async () => {
      remplacerCiblesLotus(new Map([[QID_BOSWELLIA, { cible: "", regle: "matière sans fiche d'espèce" }]]));
      const reseau = rejouerLeReseau();
      const lot = await preparerLecture({ userId: 7, plantes: [ids.plante, ids.plante2] });
      lots.push(lot);
      const comptes = await lireLotus(lot, { userId: 7, ...sansPause });
      expect(reseau.appels).toEqual([]);
      expect(comptes).toMatchObject({ plantes_a_lire: 2, plantes_lues: 0, plantes_en_erreur: 0, plantes_sautees: 2 });
      for (const p of [ids.plante, ids.plante2]) {
        expect(await ligneDe(lot, p)).toEqual({ etat: "sauté", enonces: 0, erreur: "QID sauté (fichier des cibles) : matière sans fiche d'espèce" });
      }
      // Relancée, elle ne relit rien et ne réécrit rien.
      const encore = rejouerLeReseau();
      await lireLotus(lot, { userId: 7, ...sansPause });
      expect(encore.appels).toEqual([]);
    });

    it("la reprise après une coupure ne relit pas un QID déjà lu : elle complète les autres fiches", async () => {
      remplacerCiblesLotus(new Map());
      rejouerLeReseau();
      const lot = await preparerLecture({ userId: 7, plantes: [ids.plante, ids.plante2, ids.plante3] });
      lots.push(lot);
      await lireLotus(lot, { userId: 7, ...sansPause });
      // Une coupure juste après la lecture de la fiche qui lit le QID : les deux autres lignes manquent.
      await sql("DELETE FROM litterature_lotus_lectures WHERE lot_id = ? AND plant_id IN (?, ?)", [lot, ids.plante2, ids.plante3]);
      await sql("UPDATE litterature_lots SET etat = 'interrompu' WHERE id = ?", [lot]);
      const reseau = rejouerLeReseau();
      const comptes = await lireLotus(lot, { userId: 7, ...sansPause });
      expect(reseau.appels).toEqual([]);
      expect(comptes).toMatchObject({ plantes_a_lire: 3, plantes_lues: 3, enonces_rapproches: 7 });
      expect(await ligneDe(lot, ids.plante2)).toEqual({ etat: "lu", enonces: 0, erreur: `même QID que la fiche ${ids.plante}` });
    });
  });

  // Lot L4, point 3 : « Lire les QID jamais lus » et « Lire ces fiches ».
  describe("lecture limitée : les QID jamais lus, ou une liste de fiches", () => {
    const admin = () => appRouter.createCaller(contexte("admin")).litterature.lotus;
    const Q = (n: number) => `Q99000000${n}`;
    const f = { espece: 0, matiere: 0, luAilleurs: 0, autreFiche: 0, luVide: 0, enErreur: 0, double1: 0, double2: 0 };
    const deLEssai = (g: { qid: string }) => g.qid.startsWith("Q99000000");

    beforeAll(async () => {
      remplacerCiblesLotus(new Map());
      const plante = (nom: string, qid: string | null) =>
        inserer("INSERT INTO plants (name, latin_name, category, wikidata_qid) VALUES (?, 'Essai L4', 'resine', ?)", [`${nom} ${JETON}`, qid]);
      // Une matière sans QID, dont l'espèce (clé E) porte un QID jamais lu (comme après le lot N3a).
      f.espece = await plante("Espèce E", Q(1));
      f.matiere = await plante("Matière de l'espèce E", null);
      await sql("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES ('E991', 'plants', ?) ON DUPLICATE KEY UPDATE ligne_id = VALUES(ligne_id)", [f.espece]);
      // Un QID lu avec succès sur une autre fiche, dans une autre lecture.
      f.luAilleurs = await plante("QID lu ailleurs", Q(2));
      f.autreFiche = await plante("Autre fiche du même QID", null);
      // Un QID lu avec 0 énoncé : il compte comme lu.
      f.luVide = await plante("QID lu sans énoncé", Q(3));
      // Un QID seulement en erreur : jamais lu.
      f.enErreur = await plante("QID en erreur", Q(4));
      // Deux fiches d'un QID jamais lu.
      f.double1 = await plante("QID double 1", Q(5));
      f.double2 = await plante("QID double 2", Q(5));
      const ancien = await inserer("INSERT INTO litterature_lots (nature, methode, etat, note) VALUES ('lotus-lecture', 'A', 'fini', ?)", [`ancienne lecture ${JETON}`]);
      lots.push(ancien);
      await sql(
        "INSERT INTO litterature_lotus_lectures (lot_id, plant_id, plante_qid, etat, enonces, erreur) VALUES (?, ?, ?, 'lu', 12, NULL), (?, ?, ?, 'lu', 0, NULL), (?, ?, ?, 'erreur', 0, 'SPARQL HTTP 502: Bad Gateway')",
        [ancien, f.autreFiche, Q(2), ancien, f.luVide, Q(3), ancien, f.enErreur, Q(4)]
      );
    }, 60_000);

    afterAll(async () => {
      await sql("DELETE FROM nettoyage_cles WHERE cle = 'E991'");
    });

    it("la liste des QID jamais lus : par QID, avec le nom, la clé E et la fiche lue ; rien n'est lancé", async () => {
      const lotsAvant = (await sql("SELECT COUNT(*) AS n FROM litterature_lots"))[0].n;
      const liste = await admin().qidJamaisLus();
      const groupes = liste.groupes.filter(deLEssai);
      expect(groupes.map(g => g.qid)).toEqual([Q(1), Q(4), Q(5)]);
      expect(groupes[0]).toMatchObject({
        qid: Q(1),
        saute: null,
        lecteur: f.espece,
        fiches: [{ id: f.espece, nom: `Espèce E ${JETON}`, cle: "E991" }],
      });
      expect(groupes[2]).toMatchObject({ qid: Q(5), lecteur: f.double1, fiches: [{ id: f.double1 }, { id: f.double2 }] });
      const ids = groupes.flatMap(g => g.fiches.map(x => x.id));
      for (const absent of [f.matiere, f.luAilleurs, f.autreFiche, f.luVide]) expect(ids).not.toContain(absent);
      expect(liste.plantes).toEqual(expect.arrayContaining([f.espece, f.enErreur, f.double1, f.double2]));
      expect(liste.fiches).toBe(liste.plantes.length);
      expect(liste.qids).toBe(liste.groupes.length);
      expect((await sql("SELECT COUNT(*) AS n FROM litterature_lots"))[0].n).toBe(lotsAvant);
    });

    it("« Lire ces fiches » : la même liste pour des identifiants donnés ; sans QID et inconnues à part", async () => {
      const liste = await admin().listeDesFiches({ plantes: [f.enErreur, f.matiere, f.double2, 2_000_000_000, f.double1] });
      expect(liste.groupes.map(g => [g.qid, g.lecteur, g.fiches.map(x => x.id)])).toEqual([
        [Q(4), f.enErreur, [f.enErreur]],
        [Q(5), f.double1, [f.double1, f.double2]],
      ]);
      expect(liste.sansQid).toEqual([{ id: f.matiere, nom: `Matière de l'espèce E ${JETON}` }]);
      expect(liste.inconnues).toEqual([2_000_000_000]);
      expect(liste).toMatchObject({ fiches: 3, qids: 2, aLire: 3, sautees: 0 });
      // Un QID sauté par le fichier des cibles est montré comme tel.
      remplacerCiblesLotus(new Map([[Q(4), { cible: "", regle: "essai : sauté" }]]));
      try {
        const sautee = await admin().listeDesFiches({ plantes: [f.enErreur] });
        expect(sautee.groupes).toEqual([expect.objectContaining({ qid: Q(4), saute: "essai : sauté", lecteur: null })]);
        expect(sautee).toMatchObject({ aLire: 0, sautees: 1 });
      } finally {
        remplacerCiblesLotus(new Map());
      }
    });

    it("une lecture limitée, puis son aperçu et son application ; appliquer de nouveau ne crée aucun doublon", async () => {
      const liste = await admin().qidJamaisLus();
      const plantes = liste.groupes.filter(deLEssai).flatMap(g => g.fiches.map(x => x.id));
      const lot = await preparerLecture({ userId: 7, plantes, motif: "jamais-lus" });
      lots.push(lot);
      const [{ note }] = await sql("SELECT note FROM litterature_lots WHERE id = ?", [lot]);
      expect(note).toMatch(/QID jamais lus/);
      // Wikidata : la réponse enregistrée de Boswellia pour l'espèce E, rien pour les autres.
      rejouerLeReseau();
      const requetes: string[] = [];
      const comptes = await lireLotus(lot, {
        userId: 7,
        ...sansPause,
        lireSparql: async q => {
          requetes.push(q);
          return q.includes(`wd:${Q(1)} .`) ? sparqlQuery(q.replace(`wd:${Q(1)} .`, `wd:${QID_BOSWELLIA} .`), { maxRetries: 0 }) : [];
        },
      });
      expect(requetes).toHaveLength(3);
      expect(comptes).toMatchObject({ plantes_a_lire: 4, plantes_lues: 4, plantes_en_erreur: 0, enonces_rapproches: 7 });

      const apercu = await apercuLotus(lot);
      expect(apercu.taxons.qidSautes).toEqual([]);
      expect(apercu.taxons.couplesParCible).toEqual([expect.objectContaining({ plantId: f.espece })]);
      expect(apercu.comptes).toMatchObject({ couples: 4, couples_existants: 0, couples_a_creer: 4 });

      const avant = await compter();
      const lotId = await preparerApplication(lot, 7);
      lots.push(lotId);
      const res = await executerApplication(lotId, lot, { userId: 7, openalex: openalexLotDoi().client });
      expect(res.comptes).toMatchObject({ couples_crees: 4 });
      const apres = await compter();
      expect(apres.plant_molecules - avant.plant_molecules).toBe(4);
      const couples = await sql("SELECT plant_id, COUNT(*) AS n FROM plant_molecules WHERE plant_id IN (?) GROUP BY plant_id", [plantes]);
      expect(couples.map(c => [Number(c.plant_id), Number(c.n)])).toEqual([[f.espece, 4]]);

      const encore = await preparerApplication(lot, 7);
      lots.push(encore);
      const res2 = await executerApplication(encore, lot, { userId: 7, openalex: openalexLotDoi().client });
      expect(res2.comptes).toMatchObject({ couples_crees: 0, liens_automatiques: 0, fiches_creees: 0 });
      expect(await compter()).toEqual(apres);
      const [doublons] = await sql(
        "SELECT COUNT(*) AS n FROM (SELECT entite_id, entite_id2, bibliography_entry_id, COUNT(*) AS c FROM litterature_liens WHERE entite_type = 'couple' AND entite_id = ? GROUP BY entite_id, entite_id2, bibliography_entry_id HAVING c > 1) x",
        [f.espece]
      );
      expect(Number(doublons.n)).toBe(0);
    });

    it("tout est réservé à l'administration", async () => {
      for (const appel of [
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.qidJamaisLus(),
        (c: ReturnType<typeof appRouter.createCaller>) => c.litterature.lotus.listeDesFiches({ plantes: [f.espece] }),
      ]) {
        await expect(appel(appRouter.createCaller(contexte(null)))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
        await expect(appel(appRouter.createCaller(contexte("user")))).rejects.toMatchObject({ code: "FORBIDDEN" });
      }
    });
  });
}
