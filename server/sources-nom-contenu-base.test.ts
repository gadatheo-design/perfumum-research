/**
 * Lot N4c : la méthode « nom contenu », sur la base de test.
 *
 * Énoncés, plantes, molécules, lieux et thème inventés (aucun texte des notes
 * de Ted), retirés avant et après ; la méthode ne regarde que ces énoncés
 * (`entre`, comme le --entre des scripts du lot N4).
 *
 * - un binôme trouve la fiche d'espèce, jamais la matière ni la variété qui
 *   portent le même nom latin, ni une fiche libre quand l'espèce existe ; le
 *   genre seul ne trouve rien ; une fiche masquée n'est jamais proposée, elle
 *   est listée ;
 * - un hybride se trouve écrit « × » ;
 * - deux molécules au même nom : deux propositions ; le nom le plus long
 *   l'emporte ; un nom dans un mot plus long ne compte pas ; moins de 4 lettres
 *   non plus ;
 * - un lieu se trouve par son nom ou son nom sans parenthèse ; un thème, rien ;
 * - un côté Entrée ne reçoit rien ;
 * - un champ relié, ou qui a un rapprochement accepté, est passé ;
 * - une paire déjà proposée (rejetée comprise) n'est jamais proposée à nouveau ;
 * - au plus 5 propositions par champ, l'indice dit le reste ;
 * - --liste n'écrit rien ; --appliquer écrit des « Candidate » ; relancé, rien ;
 * - la vue relations les montre P, puis V une fois acceptées ; la justesse par
 *   méthode compte les décisions.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { METHODE_NOM_CONTENU, decrireNomContenu, justesseParMethode, proposerParNomContenu } from "./sources/nomContenu";
import { main } from "./sources/n4cPropositions";
import { ORIGINE_DECISION, deciderRapprochement } from "./sources/rapprochements";

type Ligne = Record<string, any>;
const JETON = "n4c-essai";
const MOLECULES = [
  "Zorbalyle",
  "Acétate de zorbalyle",
  "Fictivène",
  "Pinoïde",
  "Tho",
  ...Array.from({ length: 7 }, (_, i) => `Capulène ${i + 1}`),
];
const LONG = "Capulène 1, Capulène 2, Capulène 3, Capulène 4, Capulène 5, Capulène 6, Capulène 7 : une suite de notes inventées pour passer les cent vingt caractères.";

const id: Record<string, number> = {};
let entre: [number, number];

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [r] = await conn.query(sql, params);
  return r as Ligne[];
}

async function inserer(conn: PoolConnection, sql: string, params: unknown[]): Promise<number> {
  const [r] = (await conn.query(sql, params)) as unknown as [{ insertId: number }];
  return Number(r.insertId);
}

async function nettoyer(conn: PoolConnection) {
  const enonces = (await lignes(conn, "SELECT id FROM enonces WHERE cle LIKE ?", [`${JETON}-%`])).map(e => Number(e.id));
  if (enonces.length) {
    const rap = (await lignes(conn, "SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [enonces])).map(r => Number(r.id));
    if (rap.length) await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom = 'rapprochements_proposes' AND ligne_id IN (?)", [ORIGINE_DECISION, rap]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom = 'enonces' AND ligne_id IN (?)", [ORIGINE_DECISION, enonces]);
    await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [enonces]);
    await conn.query("DELETE FROM enonces WHERE id IN (?)", [enonces]);
  }
  const plantes = (await lignes(conn, "SELECT id FROM plants WHERE name LIKE ?", [`%${JETON}%`])).map(p => Number(p.id));
  if (plantes.length) {
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id IN (?) OR espece_id IN (?)", [plantes, plantes]);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id IN (?)", [plantes]);
    await conn.query("DELETE FROM plants WHERE id IN (?)", [plantes]);
  }
  await conn.query("DELETE FROM molecules WHERE name IN (?)", [MOLECULES]);
  await conn.query("DELETE FROM lieux_periodes WHERE cle LIKE ?", [`${JETON}-%`]);
  await conn.query("DELETE FROM thematic_axes WHERE axis_code = 'N4C-T'");
  await conn.query("DELETE FROM termes WHERE cle LIKE ?", [`${JETON}-%`]);
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const plante = (cle: string, latin: string, nature: string | null) =>
      inserer(conn, "INSERT INTO plants (name, latin_name, category, nature) VALUES (?, ?, 'fleur', ?)", [`${cle} ${JETON}`, latin, nature]);
    id.espece = await plante("Zorbalier", "Zorbalia fictiva L.", "espèce");
    id.matiere = await plante("Essence de zorbalier", "Zorbalia fictiva", "matière");
    id.variete = await plante("Zorbalier nain", "Zorbalia fictiva 'Nana'", "variété");
    id.libreMemeBinome = await plante("Zorbalier en double", "Zorbalia fictiva", null);
    id.libre = await plante("Quercitron", "Quercitron imaginarius", null);
    id.masquee = await plante("Velours sombre", "Velutina obscura", null);
    id.genre = await plante("Zorbalier indéterminé", "Zorbalia sp.", null);
    id.hybride = await plante("Menthe fictive", "Mentha x fictiva", "espèce");
    id.matiereSeule = await plante("Ombrelle", "Ombrella fictiva", "matière");
    const rattacher = (plante: number, espece: number, type: string) =>
      conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, origine) VALUES (?, ?, ?, 'essai N4c')", [plante, espece, type]);
    await rattacher(id.matiere, id.espece, "matiere_de");
    await rattacher(id.variete, id.espece, "variete_de");
    await rattacher(id.matiereSeule, id.espece, "matiere_de");
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai N4c', 'essai N4c')", [id.masquee]);

    const molecule = (nom: string) => inserer(conn, "INSERT INTO molecules (name) VALUES (?)", [nom]);
    id.zorbalyle = await molecule("Zorbalyle");
    id.acetate = await molecule("Acétate de zorbalyle");
    id.fictivene1 = await molecule("Fictivène");
    id.fictivene2 = await molecule("Fictivène");
    id.pinoide = await molecule("Pinoïde");
    id.tho = await molecule("Tho");
    for (let i = 1; i <= 7; i++) id[`capulene${i}`] = await molecule(`Capulène ${i}`);

    id.royaume = await inserer(conn, "INSERT INTO lieux_periodes (cle, nom) VALUES (?, 'Zorbalie (Royaume fictif)')", [`${JETON}-1`]);
    id.zorbalie = await inserer(conn, "INSERT INTO lieux_periodes (cle, nom) VALUES (?, 'Zorbalie')", [`${JETON}-2`]);
    await conn.query("INSERT INTO thematic_axes (axis_code, name, meta_axis) VALUES ('N4C-T', 'Zorbalogie', 'other')");
    await conn.query("INSERT INTO termes (cle, titre) VALUES (?, 'Zorbalographie')", [`${JETON}-1`]);

    const enonce = (n: number, type: string, sujet: string | null, objet: string | null, extra: Ligne = {}) => {
      const v: Ligne = { cle: `${JETON}-${n}`, assertion: "Un énoncé inventé.", methode: "essai", type_relation: type, sujet, objet, ...extra };
      const cols = Object.keys(v);
      return inserer(conn, `INSERT INTO enonces (${cols.join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, cols.map(c => v[c]));
    };
    id.e1 = await enonce(1, "Taxon ↔ Molécule", "Une huile de Zorbalia fictiva, un Zorbalia sp. indéterminé et d'Ombrella fictiva", "acétate de zorbalyle, puis fictivène");
    id.e2 = await enonce(2, "Taxon ↔ Taxon", "Quercitron imaginarius", "Velutina obscura et Mentha × fictiva");
    id.e3 = await enonce(3, "Entrée ↔ Molécule", "Zorbalyle", LONG);
    id.e4 = await enonce(4, "Molécule ↔ Contexte", "des dipinoïdes et un peu de Tho", "en Zorbalie, au temps des rois");
    id.e5 = await enonce(5, "Taxon ↔ Molécule", "Zorbalia fictiva", "Zorbalyle", { sujet_type: "Taxon", sujet_ref_id: id.espece });
    id.e6 = await enonce(6, "Molécule ↔ Molécule", "Zorbalyle", "Pinoïde");
    id.e7 = await enonce(7, "Entrée ↔ Contexte", "Zorbalie", "Zorbalogie et Zorbalographie");
    entre = [id.e1, id.e7];

    const rapprochement = (enonceId: number, champ: string, table: string, cible: number, statut: string) =>
      conn.query(
        `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut)
         VALUES ('enonces', ?, ?, 'Molécule', ?, ?, 'essai', 'nom', ?)`,
        [enonceId, champ, cible, `${table}:${cible}`, statut]
      );
    await rapprochement(id.e5, "objet", "molecules", id.zorbalyle, "Acceptée");
    await rapprochement(id.e6, "sujet", "molecules", id.zorbalyle, "Rejetée");
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const cle = (c: { table: string; id: number }) => `${c.table}:${c.id}`;
const parChamp = (props: Array<{ enonceId: number; champ: string; cible: { table: string; id: number } }>) => {
  const r: Record<string, string[]> = {};
  for (const p of props) {
    const k = `${Object.keys(id).find(n => n.startsWith("e") && id[n] === p.enonceId)} ${p.champ}`;
    (r[k] ??= []).push(cle(p.cible));
  }
  return r;
};

const rapprochementsNomContenu = (conn: PoolConnection) =>
  lignes(
    conn,
    "SELECT objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice, statut FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id BETWEEN ? AND ? AND methode = ? ORDER BY id",
    [...entre, METHODE_NOM_CONTENU]
  );

describe("lot N4c : propositions « nom contenu »", () => {
  it("--liste propose ce que disent les règles et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerParNomContenu(conn, { appliquer: false, entre });
      expect(parChamp(r.propositions)).toEqual({
        "e1 sujet": [`plants:${id.espece}`],
        "e1 objet": [`molecules:${id.acetate}`, `molecules:${id.fictivene1}`, `molecules:${id.fictivene2}`],
        "e2 sujet": [`plants:${id.libre}`],
        "e2 objet": [`plants:${id.hybride}`],
        "e3 objet": [1, 2, 3, 4, 5].map(i => `molecules:${id[`capulene${i}`]}`),
        "e4 objet": [`lieux_periodes:${id.royaume}`, `lieux_periodes:${id.zorbalie}`],
        "e6 objet": [`molecules:${id.pinoide}`],
      });
      expect(r.binomesMasques).toEqual([expect.objectContaining({ enonceId: id.e2, champ: "objet", nom: "Velutina obscura", fiches: [id.masquee] })]);
      expect(r.binomesSansEspece.map(b => b.nom)).toEqual(["Ombrella fictiva"]);
      expect(r.dejaProposees).toEqual([expect.objectContaining({ enonceId: id.e6, champ: "sujet", cibleCle: `molecules:${id.zorbalyle}`, statut: "Rejetée" })]);
      expect(r.plafonnes).toEqual([expect.objectContaining({ enonceId: id.e3, champ: "objet", trouvees: 7, proposees: 5 })]);
      expect(r.champs).toMatchObject({ relies: 1, acceptes: 1 });
      expect(r.ecrites).toBe(0);

      const p = r.propositions.find(x => x.enonceId === id.e3 && x.cible.id === id.capulene1)!;
      expect(p).toMatchObject({ cle: `${JETON}-3`, nom: "Capulène 1", indice: "\"Capulène 1\" dans l'objet ; 2 autre(s) non proposée(s)" });
      const e1 = r.propositions.find(x => x.enonceId === id.e1 && x.champ === "sujet")!;
      expect(e1).toMatchObject({ nom: "Zorbalia fictiva", indice: '"Zorbalia fictiva" dans le sujet', cible: { type: "Taxon", libelle: `Zorbalier ${JETON} (Zorbalia fictiva L.)` } });
      expect(r.propositions.find(x => x.enonceId === id.e2 && x.champ === "objet")?.cible.type).toBe("Taxon");
      expect(r.propositions.filter(x => x.cible.type === "Lieu-période")).toHaveLength(2);

      const texte = decrireNomContenu(r);
      expect(texte).toContain("Rien n'a été écrit");
      expect(texte).toContain("14 propositions");
      expect(texte).toContain(`${LONG.slice(0, 120)}…`);
      expect(texte).not.toContain(LONG.slice(0, 121));
      expect(await rapprochementsNomContenu(conn)).toEqual([]);
    });
  }, 60_000);

  it("les comptes du --liste", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerParNomContenu(conn, { appliquer: false, entre });
      expect(r.comptes).toMatchObject({
        propositions: 14,
        parType: { Molécule: 9, Taxon: 3, "Lieu-période": 2 },
        champs: 7,
        surUnSujet: 2,
        surUnObjet: 12,
        enonces: 5,
        enoncesSansLien: 5,
        nomsDistincts: 12,
        champsAUneProposition: 4,
        champsDeDeuxACinq: 2,
        champsPlafonnes: 1,
        fichesMasqueesVisees: 0,
        termes: 0,
        themes: 0,
      });
    });
  }, 60_000);

  it("--appliquer écrit des « Candidate », et relancé il n'a plus rien à faire", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerParNomContenu(conn, { appliquer: true, entre });
      expect(r.ecrites).toBe(14);
      const ecrites = await rapprochementsNomContenu(conn);
      expect(ecrites).toHaveLength(14);
      expect(new Set(ecrites.map(e => e.statut))).toEqual(new Set(["Candidate"]));
      expect(ecrites.find(e => Number(e.objet_id) === id.e1 && e.champ === "sujet")).toMatchObject({
        cible_type: "Taxon",
        cible_id: id.espece,
        cible_cle: `plants:${id.espece}`,
        indice: '"Zorbalia fictiva" dans le sujet',
      });

      const encore = await proposerParNomContenu(conn, { appliquer: true, entre });
      expect(encore.ecrites).toBe(0);
      expect(encore.propositions).toEqual([]);
      expect(encore.comptes.dejaProposeesParStatut).toEqual({ Candidate: 14, Rejetée: 1 });
      expect(await rapprochementsNomContenu(conn)).toHaveLength(14);
    });
  }, 60_000);

  it("la vue relations les montre P ; acceptée, une proposition devient V et le champ est passé", async () => {
    await withMysqlConnection(async conn => {
      const vue = () =>
        lignes(
          conn,
          // La vue garde la collation de la connexion qui l'a créée : les littéraux portent utf8mb4_bin.
          "SELECT b_type, b_id, provenance FROM relations WHERE a_type = 'énoncé' COLLATE utf8mb4_bin AND a_id = ? AND table_origine = 'rapprochements_proposes' COLLATE utf8mb4_bin ORDER BY b_id",
          [id.e1]
        );
      expect((await vue()).map(v => v.provenance)).toEqual(["P", "P", "P", "P"]);
      const [p] = await lignes(conn, "SELECT id FROM rapprochements_proposes WHERE objet_id = ? AND champ = 'sujet' AND methode = ?", [id.e1, METHODE_NOM_CONTENU]);
      expect(await deciderRapprochement(conn, Number(p.id), { decision: "Acceptée", justification: "essai N4c" }, null)).toBe(true);
      expect((await vue()).find(v => Number(v.b_id) === id.espece)?.provenance).toBe("V");
      const [rejet] = await lignes(conn, "SELECT id FROM rapprochements_proposes WHERE objet_id = ? AND cible_id = ? AND methode = ?", [id.e4, id.zorbalie, METHODE_NOM_CONTENU]);
      await deciderRapprochement(conn, Number(rejet.id), { decision: "Rejetée", justification: "essai N4c" }, null);

      const r = await proposerParNomContenu(conn, { appliquer: false, entre });
      expect(r.champs.relies).toBe(2); // e5 sujet, et e1 sujet une fois accepté
      expect(r.propositions).toEqual([]);

      const j = (await justesseParMethode(conn, entre)).find(x => x.methode === METHODE_NOM_CONTENU);
      expect(j).toEqual({ methode: METHODE_NOM_CONTENU, acceptees: 1, rejetees: 1, enAttente: 12, justesse: 0.5 });
      expect(decrireNomContenu({ ...r, justesse: [j!] })).toMatch(/nom contenu.*acceptées 1.*rejetées 1.*en attente 12.*justesse 50 %/);
    });
  }, 60_000);

  it("le script : options, sortie JSON, option inconnue refusée", async () => {
    const sortie: string[] = [];
    expect(await main([`--entre=${entre[0]},${entre[1]}`, "--json"], l => sortie.push(l))).toBe(0);
    const json = JSON.parse(sortie.join("\n"));
    expect(json.appliquer).toBe(false);
    // e1 sujet accepté et e5 relié sont passés ; e4 « Zorbalie » et e6 sujet sont rejetés.
    expect(json.comptes.dejaProposeesParStatut).toEqual({ Candidate: 12, Rejetée: 2 });
    expect(await main(["--bidule"], () => {})).toBe(2);
    expect(await main(["--entre=x"], () => {})).toBe(2);
  }, 60_000);
});
