/**
 * Lot N2, étape 5 : LOTUS n'écrit que sur une fiche par taxon, et les lectures bloquées.
 *
 * - les énoncés d'un QID ne vont qu'à une fiche : la « fiche cible » du fichier des cibles
 *   (un identifiant, ou une clé E lue dans nettoyage_cles) ; une cible vide fait sauter le QID,
 *   compté avec sa règle ; un QID absent du fichier va à la fiche lue, fusions suivies ; lu sur
 *   plusieurs fiches sans cible, il est sauté ;
 * - l'aperçu dit les couples nouveaux par fiche cible, les QID sautés et pourquoi, le total ;
 * - au démarrage, un lot resté « en cours » devient « interrompu » ; une lecture qui n'est pas
 *   finie peut être abandonnée ; « Appliquer » refuse une lecture qui n'est pas « fini ».
 *
 * Aucune lecture du réseau : les énoncés sont écrits par le test dans les tables de travail.
 * Les cibles sont données au module (remplacerCiblesLotus) : celles du test, plus les lignes du
 * fichier de l'annexe (n2-lotus-cibles.tsv), pour le quatrième complément (17.12) : une matière
 * sans fiche d'espèce est sautée avec sa règle ; une cible numérique reçoit la composition.
 * Lot N3a : le citron (Q500) a maintenant pour cible la clé E55 de son espèce ; le cas « sauté »
 * passe au liquidambar (Q92908068), une des deux matières que le lot N3 laisse sans espèce.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  abandonnerLecture,
  apercuLotus,
  executerApplication,
  interrompreLotsEnCours,
  preparerApplication,
  remplacerCiblesLotus,
} from "./litterature/lotusEnMasse";
import { lireCiblesLotus, type CibleLotus } from "./litterature/lotusParTaxon";
import { inserer, openalexLotDoi, sql } from "./test-support/litterature/base";

const JETON = "n2taxon-7c1d";
const QID_GROUPE = "Q990000001"; // lu sur trois fiches, cible : la deuxième
const QID_CLE = "Q990000002"; // cible : une clé E
const QID_VIDE = "Q990000003"; // cible vide : sauté
const QID_LIBRE = "Q990000004"; // absent du fichier, lu sur une fiche absorbée par une fusion
const QID_DOUBLE = "Q990000005"; // absent du fichier, lu sur deux fiches : sauté
const CLE = "E93";
// Quatrième complément (17.12) et lot N3a : trois lignes du fichier de l'annexe, avec leurs vrais QID.
const QID_MATIERE_SANS_ESPECE = "Q92908068"; // Liquidambar styraciflua (540022) : cible vide, toujours sauté après le lot N3
const QID_CITRON = "Q500"; // Citron (30002) : depuis le lot N3, la composition va à la fiche d'espèce E55
const CLE_CITRON = "E55";
const QID_VERS_ESPECE = "Q789800"; // Labdanum (150010) : la composition va à la fiche d'espèce 690088
const ESPECE_EXISTANTE = 690088;
let annexe = new Map<string, CibleLotus>();

const ids = { p: [] as number[], espece: 0, absorbee: 0, garde: 0, double: [] as number[], molecule: 0, fiche: 0, lecture: 0, lots: [] as number[], citron: 0, citronEspece: 0, liquidambar: 0, labdanum: 0, lectureAnnexe: 0 };

async function nettoyer() {
  const plantes = (await sql("SELECT id FROM plants WHERE name LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  const lots = (await sql("SELECT id FROM litterature_lots WHERE note LIKE ?", [`%${JETON}%`])).map(r => Number(r.id));
  const tous = [...new Set([...lots, ...ids.lots])];
  if (tous.length) {
    await sql("DELETE FROM litterature_liens WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_lotus_enonces WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_lotus_lectures WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_lot_journal WHERE lot_id IN (?)", [tous]);
    await sql("DELETE FROM litterature_lots WHERE id IN (?)", [tous]);
  }
  if (plantes.length) {
    await sql("DELETE FROM nettoyage_cles WHERE cle = ? AND ligne_id IN (?)", [CLE_CITRON, plantes]);
    await sql("DELETE FROM litterature_liens WHERE plant_id IN (?)", [plantes]);
    await sql("DELETE FROM plant_molecules WHERE plant_id IN (?)", [plantes]);
    await sql("DELETE FROM plants WHERE id IN (?)", [plantes]);
  }
  await sql("DELETE FROM molecules WHERE name LIKE ?", [`%${JETON}%`]);
  await sql("DELETE FROM bibliography_entries WHERE entry_key LIKE ?", [`${JETON}%`]);
  await sql("DELETE FROM nettoyage_cles WHERE cle = ?", [CLE]);
  await sql("DELETE FROM fusions WHERE raison LIKE ?", [`%${JETON}%`]);
  remplacerCiblesLotus(null);
}

const plante = (nom: string, qid: string) =>
  inserer("INSERT INTO plants (name, latin_name, category, wikidata_qid) VALUES (?, 'N2 taxon', 'autre', ?)", [`${nom} ${JETON}`, qid]);

/** Une lecture finie, écrite à la main : chaque plante lue rapporte la même molécule, dans le même article. */
async function lecture(plantes: Array<{ id: number; qid: string }>, etat = "fini"): Promise<number> {
  const lot = await inserer("INSERT INTO litterature_lots (nature, methode, etat, note) VALUES ('lotus-lecture', 'A', ?, ?)", [etat, `essai ${JETON}`]);
  ids.lots.push(lot);
  for (const p of plantes) {
    await sql("INSERT INTO litterature_lotus_lectures (lot_id, plant_id, plante_qid, etat, enonces) VALUES (?, ?, ?, 'lu', 1)", [lot, p.id, p.qid]);
    await sql(
      `INSERT INTO litterature_lotus_enonces (lot_id, plant_id, compose_qid, compose_nom, reference_qid, doi, titre, annee, molecule_id, rapproche_par)
       VALUES (?, ?, 'Q990000099', 'n2 composé', 'Q990000098', '10.9999/n2-taxon', 'Article N2', 2020, ?, 'identifiant Wikidata')`,
      [lot, p.id, ids.molecule]
    );
  }
  return lot;
}

export function casLotusParTaxon(): void {
  beforeAll(async () => {
    await nettoyer();
    for (let i = 0; i < 3; i++) ids.p.push(await plante(`Groupe ${i}`, QID_GROUPE));
    ids.espece = await plante("Espèce créée", "");
    await sql("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [CLE, ids.espece]);
    ids.p.push(await plante("Variété à clé", QID_CLE));
    ids.p.push(await plante("Silphion", QID_VIDE));
    ids.garde = await plante("Gardée", QID_LIBRE);
    ids.absorbee = 9_890_001; // fiche absorbée : elle n'existe plus, seule sa lecture et sa fusion restent
    await sql("INSERT INTO fusions (table_nom, garde_id, absorbe_id, raison, origine) VALUES ('plants', ?, ?, ?, 'nettoyage-N2')", [ids.garde, ids.absorbee, `essai ${JETON}`]);
    ids.double = [await plante("Double un", QID_DOUBLE), await plante("Double deux", QID_DOUBLE)];
    ids.molecule = await inserer("INSERT INTO molecules (name) VALUES (?)", [`Molécule ${JETON}`]);
    ids.fiche = await inserer("INSERT INTO bibliography_entries (entry_key, title, year, doi) VALUES (?, 'Article N2', 2020, '10.9999/n2-taxon')", [`${JETON}-fiche`]);
    // Le fichier de l'annexe, lu tel quel (nettoyer() a remis remplacerCiblesLotus à null).
    annexe = lireCiblesLotus();
    ids.citron = await plante("Citron (matière)", QID_CITRON);
    ids.citronEspece = await plante("Citrus limon (espèce)", "");
    await sql("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [CLE_CITRON, ids.citronEspece]);
    ids.liquidambar = await plante("Liquidambar (matière)", QID_MATIERE_SANS_ESPECE);
    ids.labdanum = await plante("Labdanum (matière)", QID_VERS_ESPECE);
    if (!(await sql("SELECT 1 AS un FROM plants WHERE id = ?", [ESPECE_EXISTANTE])).length) {
      await sql("INSERT INTO plants (id, name, latin_name, category) VALUES (?, ?, 'N2 taxon', 'autre')", [ESPECE_EXISTANTE, `Ciste ladanifère ${JETON}`]);
    }
    remplacerCiblesLotus(
      new Map([
        ...annexe,
        [QID_GROUPE, { cible: String(ids.p[1]), regle: "fiche d'espèce ou fiche gardée du groupe" }],
        [QID_CLE, { cible: CLE, regle: "seule fiche du taxon" }],
        [QID_VIDE, { cible: "", regle: "aucune : homonymie" }],
      ])
    );
    ids.lecture = await lecture([
      ...ids.p.slice(0, 3).map(id => ({ id, qid: QID_GROUPE })),
      { id: ids.p[3], qid: QID_CLE },
      { id: ids.p[4], qid: QID_VIDE },
      { id: ids.absorbee, qid: QID_LIBRE },
      ...ids.double.map(id => ({ id, qid: QID_DOUBLE })),
    ]);
    ids.lectureAnnexe = await lecture([
      { id: ids.citron, qid: QID_CITRON },
      { id: ids.liquidambar, qid: QID_MATIERE_SANS_ESPECE },
      { id: ids.labdanum, qid: QID_VERS_ESPECE },
    ]);
  }, 60_000);

  afterAll(nettoyer, 60_000);

  describe("LOTUS par taxon : une fiche par QID", () => {
    it("l'aperçu dit les couples nouveaux par fiche cible, les QID sautés et pourquoi, et le total", async () => {
      const a = await apercuLotus(ids.lecture);
      const parCible = Object.fromEntries(a.taxons.couplesParCible.map(c => [c.plantId, c.couplesNouveaux]));
      expect(parCible).toEqual({ [ids.p[1]]: 1, [ids.espece]: 1, [ids.garde]: 1 });
      expect(a.taxons.couplesParCible.find(c => c.plantId === ids.espece)?.cle).toBe(CLE);
      expect(a.taxons.total).toBe(3);
      const sautes = Object.fromEntries(a.taxons.qidSautes.map(s => [s.qid, s.regle]));
      expect(Object.keys(sautes).sort()).toEqual([QID_DOUBLE, QID_VIDE].sort());
      expect(sautes[QID_VIDE]).toBe("aucune : homonymie");
      expect(sautes[QID_DOUBLE]).toMatch(/plusieurs fiches/);
      expect(a.comptes.couples).toBe(3);
      expect(a.comptes.fiches_l3_reprises).toBe(0);
    });

    it("quatrième complément et lot N3a : avec les lignes de l'annexe, une matière sans fiche d'espèce est sautée avec sa règle ; une cible numérique ou une clé E reçoit la composition", async () => {
      // Le fichier du lot N2 avait 78 lignes ; le quatrième complément en ajoute 140 ; le lot N3a
      // n'en ajoute aucune (137 cibles posées) ; le lot N3b ajoute Q578904 (Rosa × damascena) vers E02 ;
      // le lot N3e, les QID des trois genres (E42, E61, E124).
      expect(annexe.size).toBe(78 + 140 + 1 + 3);
      const regle = "matière 540022 (Liquidambar styraciflua) sans fiche d'espèce : sautée jusqu'à la création de l'espèce au lot N3";
      expect(annexe.get(QID_MATIERE_SANS_ESPECE)).toEqual({ cible: "", regle });
      expect(annexe.get(QID_CITRON)).toEqual({ cible: CLE_CITRON, regle: expect.stringContaining("Citrus limon") });
      expect(annexe.get(QID_VERS_ESPECE)).toEqual({ cible: String(ESPECE_EXISTANTE), regle: expect.stringContaining("Labdanum") });
      // Cinquième complément : le carvi (Q26811) était sauté (2100014 est Carum carvifolium, une
      // autre espèce) ; depuis le lot N3a, il va à son espèce, E44.
      expect(annexe.get("Q26811")).toEqual({ cible: "E44", regle: expect.stringContaining("Carum carvi") });

      const a = await apercuLotus(ids.lectureAnnexe);
      expect(a.taxons.qidSautes).toEqual([expect.objectContaining({ qid: QID_MATIERE_SANS_ESPECE, regle, fichesLues: [ids.liquidambar] })]);
      expect(a.taxons.couplesParCible).toHaveLength(2);
      expect(a.taxons.couplesParCible).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ plantId: ids.citronEspece, cle: CLE_CITRON, couplesNouveaux: 1 }),
          expect.objectContaining({ plantId: ESPECE_EXISTANTE, cle: null, couplesNouveaux: 1 }),
        ])
      );
      expect(a.taxons.total).toBe(2);
      // Aucun couple sur les matières elles-mêmes.
      for (const matiere of [ids.citron, ids.liquidambar, ids.labdanum]) expect(a.taxons.couplesParCible.map(c => c.plantId)).not.toContain(matiere);
    });

    it("l'aperçu compte ce qu'il écarte ou regroupe, et pourquoi (chiffres de production, 16.12)", async () => {
      const a = await apercuLotus(ids.lecture);
      // 8 couples lus (une molécule, huit fiches lues) : 3 écartés par un QID sauté (le silphion,
      // les deux fiches du QID double), 5 gardés qui se regroupent en 3 couples sur les fiches cibles.
      expect(a.ecarts).toEqual({
        couplesLus: 8,
        sansReference: 0,
        qidSautes: 3,
        regroupes: 2,
        niDoiNiFiche: 0,
        selonOpenAlex: 0,
        plantesTronquees: 0,
        limiteParPlante: 3000,
      });
    });

    it("l'aperçu dit combien de fiches l3- existent déjà et seront reprises par leur DOI (deuxième complément)", async () => {
      await sql("UPDATE bibliography_entries SET entry_key = ? WHERE id = ?", [`l3-${JETON}`, ids.fiche]);
      try {
        const a = await apercuLotus(ids.lecture);
        expect(a.comptes.fiches_existantes).toBe(1);
        expect(a.comptes.fiches_l3_reprises).toBe(1);
      } finally {
        await sql("UPDATE bibliography_entries SET entry_key = ? WHERE id = ?", [`${JETON}-fiche`, ids.fiche]);
      }
    });

    it("« Appliquer » n'écrit que sur la fiche cible : un QID lu sur trois fiches n'en nourrit qu'une", async () => {
      const lot = await preparerApplication(ids.lecture, 7);
      ids.lots.push(lot);
      const r = await executerApplication(lot, ids.lecture, { userId: 7, openalex: openalexLotDoi().client });
      expect(r.comptes.couples_crees).toBe(3);
      // Deuxième complément (chiffres de production) : un couple dont aucune référence n'a donné de fiche est compté, pas perdu sans le dire.
      expect(r.comptes.couples_sans_fiche).toBe(0);
      const couples = (await sql("SELECT plant_id FROM plant_molecules WHERE molecule_id = ? ORDER BY plant_id", [ids.molecule])).map(x => Number(x.plant_id));
      expect(couples).toEqual([ids.p[1], ids.espece, ids.garde].sort((x, y) => x - y));
      const liens = (await sql("SELECT DISTINCT plant_id FROM litterature_liens WHERE lot_id = ?", [lot])).map(x => Number(x.plant_id)).sort((x, y) => x - y);
      expect(liens).toEqual([ids.p[1], ids.espece, ids.garde].sort((x, y) => x - y));
    });
  });

  describe("lectures bloquées", () => {
    it("au démarrage, un lot resté « en cours » devient « interrompu »", async () => {
      const lot = await lecture([], "en cours");
      await interrompreLotsEnCours();
      const [l] = await sql("SELECT etat, note FROM litterature_lots WHERE id = ?", [lot]);
      expect(l.etat).toBe("interrompu");
      expect(String(l.note)).toMatch(/redémarrage/);
    });

    it("« Appliquer » refuse une lecture qui n'est pas finie ; « Abandonner » la ferme, et refuse une lecture finie", async () => {
      const lot = await lecture([{ id: ids.garde, qid: QID_LIBRE }], "interrompu");
      await expect(preparerApplication(lot, 7)).rejects.toThrow(/pas finie/);
      await abandonnerLecture(lot);
      expect((await sql("SELECT etat FROM litterature_lots WHERE id = ?", [lot]))[0].etat).toBe("abandonné");
      await expect(preparerApplication(lot, 7)).rejects.toThrow(/pas finie/);
      await expect(abandonnerLecture(ids.lecture)).rejects.toThrow(/finie/);
    });
  });
}
