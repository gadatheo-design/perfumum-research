/**
 * Lot N4e : les deux générateurs de rapprochements corrigés, sur la base de test.
 *
 * Générateur du lot L2 (identifiants, puis noms) : l'espèce d'abord.
 * - une espèce et trois variétés au même QID : l'indice « Q… » propose l'espèce seule ;
 * - une matière seule à porter un QID : rien n'est proposé, la clé est listée ;
 * - une fiche masquée n'est jamais proposée, par QID ni par nom ;
 * - une variété est proposée par son propre nom quand aucune espèce ni fiche libre ne
 *   répond ; jamais par le binôme qu'elle partage avec son espèce ;
 * - deux espèces au même QID : les deux, côte à côte ; deux molécules au même CID aussi ;
 * - --liste n'écrit rien, --appliquer écrit des « Candidate », relancé : rien ;
 * - une proposition « Candidate » ancienne que la règle ne ferait plus est listée avec sa
 *   raison, et n'est pas touchée.
 *
 * Générateur du lot N4c (« nom contenu ») : la même section pour ses propositions en attente
 * (mot chimique coupé, descripteur stéréo absent ou différent, dérivé, isomère).
 *
 * Énoncés, plantes et molécules inventés, retirés avant et après ; les générateurs ne
 * regardent que ces énoncés (`entre`).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { RAISONS_HORS_REGLE, decrireNomContenu, proposerParNomContenu } from "./sources/nomContenu";
import { main } from "./sources/n4eRapprochements";
import { RAISONS_HORS_REGLE_L2, decrireRapprochements, proposerRapprochements } from "./sources/rapprochements";

type Ligne = Record<string, any>;
const JETON = "n4e-essai";
const QID = { espece: "Q999100001", matiere: "Q999100002", masquee: "Q999100003", deuxEspeces: "Q999100004" };
const CID = 999100010;
const MOLECULES_N4C = ["Glorbaldéhyde", "(+)-glorbinol", "Glorbinol", "Glorbalyle", "Glorbal"];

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
    await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (?)", [enonces]);
    await conn.query("DELETE FROM enonces WHERE id IN (?)", [enonces]);
  }
  const plantes = (await lignes(conn, "SELECT id FROM plants WHERE name LIKE ?", [`%${JETON}%`])).map(p => Number(p.id));
  if (plantes.length) {
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id IN (?) OR espece_id IN (?)", [plantes, plantes]);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id IN (?)", [plantes]);
    await conn.query("DELETE FROM plants WHERE id IN (?)", [plantes]);
  }
  await conn.query("DELETE FROM molecules WHERE name LIKE ? OR name IN (?)", [`%${JETON}%`, MOLECULES_N4C]);
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const plante = (nom: string, latin: string, nature: string | null, qid: string | null) =>
      inserer(conn, "INSERT INTO plants (name, latin_name, category, nature, wikidata_qid) VALUES (?, ?, 'fleur', ?, ?)", [`${nom} ${JETON}`, latin, nature, qid]);
    id.espece = await plante("Zorbalier", "Zorbalia fictiva", "espèce", QID.espece);
    for (const n of [1, 2, 3]) id[`variete${n}`] = await plante(`Zorbalier nain ${n}`, "Zorbalia fictiva", "variété", QID.espece);
    id.matiere = await plante("Essence d'ombrelle", "Ombrella fictiva", "matière", QID.matiere);
    id.masquee = await plante("Velours sombre", "Velutina obscura", null, QID.masquee);
    id.especeA = await plante("Capulier", "Capulia prima", "espèce", QID.deuxEspeces);
    id.especeB = await plante("Capulier second", "Capulia secunda", "espèce", QID.deuxEspeces);
    id.varieteSeule = await plante("Quercitron nain", "Quercitron nanus", "variété", null);
    const rattacher = (p: number, espece: number, type: string) =>
      conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, origine) VALUES (?, ?, ?, 'essai N4e')", [p, espece, type]);
    for (const n of [1, 2, 3]) await rattacher(id[`variete${n}`], id.espece, "variete_de");
    await rattacher(id.matiere, id.especeA, "matiere_de");
    await rattacher(id.varieteSeule, id.especeB, "variete_de");
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, 'essai N4e', 'essai N4e')", [id.masquee]);

    id.zorbalone = await inserer(conn, "INSERT INTO molecules (name, pubchem_cid) VALUES (?, ?)", [`Zorbalone ${JETON}`, CID]);
    id.zorbaloneBis = await inserer(conn, "INSERT INTO molecules (name, pubchem_cid) VALUES (?, ?)", [`Zorbalone bis ${JETON}`, CID]);
    for (const nom of MOLECULES_N4C) id[nom] = await inserer(conn, "INSERT INTO molecules (name) VALUES (?)", [nom]);

    const enonce = (n: number, type: string, sujet: string, surLeSite: string | null = null) =>
      inserer(
        conn,
        "INSERT INTO enonces (cle, assertion, methode, type_relation, sujet, sujet_sur_le_site) VALUES (?, 'Un énoncé inventé.', 'essai', ?, ?, ?)",
        [`${JETON}-${n}`, type, sujet, surLeSite]
      );
    // Le générateur du lot L2 : le côté « Entrée » n'est jamais cherché.
    id.e1 = await enonce(1, "Taxon ↔ Entrée", "Résine de zorbalier", QID.espece);
    id.e2 = await enonce(2, "Taxon ↔ Entrée", "Huile d'ombrelle", QID.matiere);
    id.e3 = await enonce(3, "Taxon ↔ Entrée", "Velours", QID.masquee);
    id.e4 = await enonce(4, "Taxon ↔ Entrée", `Velours sombre ${JETON}`);
    id.e5 = await enonce(5, "Taxon ↔ Entrée", "Capulier", QID.deuxEspeces);
    id.e6 = await enonce(6, "Taxon ↔ Entrée", `Zorbalier nain 1 ${JETON}`);
    id.e7 = await enonce(7, "Taxon ↔ Entrée", "Zorbalia fictiva");
    id.e8 = await enonce(8, "Taxon ↔ Entrée", "Quercitron nanus");
    id.e9 = await enonce(9, "Molécule ↔ Entrée", "Zorbalone", `CID ${CID}`);
    // Le générateur du lot N4c : des noms de molécules entiers.
    id.n1 = await enonce(11, "Molécule ↔ Entrée", "du 2-(méthylamino)glorbaldéhyde");
    id.n2 = await enonce(12, "Molécule ↔ Entrée", "du D-glorbinol");
    id.n3 = await enonce(13, "Molécule ↔ Entrée", "de l'α-glorbinol");
    id.n4 = await enonce(14, "Molécule ↔ Entrée", "Glorbalyle acetate");
    id.n5 = await enonce(15, "Molécule ↔ Entrée", "Glorbal B");
    entre = [id.e1, id.n5];

    // Des propositions anciennes, encore « Candidate », que la règle corrigée ne ferait plus.
    const ancienne = (enonceId: number, type: string, table: string, cible: number, methode: string, indice: string) =>
      conn.query(
        `INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice)
         VALUES ('enonces', ?, 'sujet', ?, ?, ?, 'essai', ?, ?)`,
        [enonceId, type, cible, `${table}:${cible}`, methode, indice]
      );
    await ancienne(id.e2, "Taxon", "plants", id.matiere, "identifiant Wikidata", `${QID.matiere} dans « sur le site »`);
    await ancienne(id.n1, "Molécule", "molecules", id["Glorbaldéhyde"], "nom contenu", '"Glorbaldéhyde" dans le sujet');
    await ancienne(id.n2, "Molécule", "molecules", id["(+)-glorbinol"], "nom contenu", '"(+)-glorbinol" dans le sujet');
    await ancienne(id.n3, "Molécule", "molecules", id["(+)-glorbinol"], "nom contenu", '"(+)-glorbinol" dans le sujet');
    await ancienne(id.n4, "Molécule", "molecules", id.Glorbalyle, "nom contenu", '"Glorbalyle" dans le sujet');
    await ancienne(id.n5, "Molécule", "molecules", id.Glorbal, "nom contenu", '"Glorbal" dans le sujet');
  });
}, 60_000);

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

const cle = (c: { table: string; id: number }) => `${c.table}:${c.id}`;
const nomDe = (enonceId: number) => Object.keys(id).find(n => /^[en]\d+$/.test(n) && id[n] === enonceId);
const parChamp = (props: Array<{ enonceId: number; champ: string; cible: { table: string; id: number } }>) => {
  const r: Record<string, string[]> = {};
  for (const p of props) (r[`${nomDe(p.enonceId)} ${p.champ}`] ??= []).push(cle(p.cible));
  return r;
};

const candidates = (conn: PoolConnection) =>
  lignes(
    conn,
    "SELECT objet_id, champ, cible_cle, methode, statut FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id BETWEEN ? AND ? ORDER BY id",
    entre
  );

describe("lot N4e : le générateur du lot L2, l'espèce d'abord", () => {
  it("--liste : l'espèce par le QID et par le binôme, une variété par son seul nom, jamais une matière ni une fiche masquée ; rien n'est écrit", async () => {
    await withMysqlConnection(async conn => {
      const avant = await candidates(conn);
      const r = await proposerRapprochements(conn, { appliquer: false, entre });
      expect(parChamp(r.propositions.filter(p => p.cible.table === "plants"))).toEqual({
        "e1 sujet": [`plants:${id.espece}`],
        "e5 sujet": [`plants:${id.especeA}`, `plants:${id.especeB}`],
        "e6 sujet": [`plants:${id.variete1}`],
        "e7 sujet": [`plants:${id.espece}`],
      });
      expect(r.propositions.find(p => p.enonceId === id.e1)).toMatchObject({ methode: "identifiant Wikidata", indice: `${QID.espece} dans « sur le site »` });
      expect(r.propositions.find(p => p.enonceId === id.e6)).toMatchObject({ methode: "nom" });
      // Deux molécules au même CID : les deux, côte à côte.
      expect(parChamp(r.propositions.filter(p => p.cible.table === "molecules" && p.enonceId === id.e9))).toEqual({
        "e9 sujet": [`molecules:${id.zorbalone}`, `molecules:${id.zorbaloneBis}`],
      });

      // Les clés qui ne désignent qu'une matière, une variété ou une fiche masquée : listées, non proposées.
      const sansCible = r.clesSansCible.map(c => [nomDe(c.enonceId), c.designation, c.fiches]);
      expect(sansCible).toEqual(
        expect.arrayContaining([
          ["e2", QID.matiere, [id.matiere]],
          ["e3", QID.masquee, [id.masquee]],
          ["e4", `velours sombre ${JETON.replace("-", " ")}`, [id.masquee]],
          ["e8", "quercitron nanus", [id.varieteSeule]],
        ])
      );
      expect(sansCible).toHaveLength(4);

      // La proposition ancienne que la règle ne ferait plus : listée avec sa raison, non touchée.
      expect(r.enAttenteHorsRegle).toEqual([
        expect.objectContaining({ enonceId: id.e2, champ: "sujet", cibleCle: `plants:${id.matiere}`, methode: "identifiant Wikidata", raison: RAISONS_HORS_REGLE_L2.matiere }),
      ]);
      expect(r.ecrites).toBe(0);
      expect(await candidates(conn)).toEqual(avant);

      const texte = decrireRapprochements(r);
      expect(texte).toContain("Rien n'a été écrit");
      expect(texte).toContain("en attente que la règle actuelle ne ferait plus");
      expect(texte).toContain(`plants:${id.matiere}`);
    });
  }, 60_000);

  it("--appliquer écrit des « Candidate » ; relancé, il n'a plus rien à faire ; l'ancienne proposition reste en attente", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerRapprochements(conn, { appliquer: true, entre });
      expect(r.ecrites).toBe(7);
      expect(r.nouvelles).toBe(7);
      const ecrites = (await candidates(conn)).filter(c => c.methode !== "nom contenu");
      expect(ecrites.filter(c => c.statut === "Candidate")).toHaveLength(8); // 7 nouvelles et l'ancienne
      expect(ecrites.find(c => Number(c.objet_id) === id.e2)).toMatchObject({ cible_cle: `plants:${id.matiere}`, statut: "Candidate" });

      const encore = await proposerRapprochements(conn, { appliquer: true, entre });
      expect(encore.ecrites).toBe(0);
      expect(encore.propositions).toEqual([]);
      expect(encore.comptes.dejaProposeesParStatut).toEqual({ Candidate: 7 });
      expect(encore.enAttenteHorsRegle).toHaveLength(1);
    });
  }, 60_000);

  it("le script : options, sortie JSON, option inconnue refusée", async () => {
    const sortie: string[] = [];
    expect(await main([`--entre=${entre[0]},${entre[1]}`, "--json"], l => sortie.push(l))).toBe(0);
    const json = JSON.parse(sortie.join("\n"));
    expect(json.appliquer).toBe(false);
    expect(json.propositions).toEqual([]);
    expect(await main(["--bidule"], () => {})).toBe(2);
    expect(await main(["--entre=x"], () => {})).toBe(2);
  }, 60_000);
});

describe("lot N4e : le générateur du lot N4c, des noms de molécules entiers", () => {
  it("--liste : les nouvelles propositions, et les anciennes que la règle ne ferait plus, avec leur raison", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerParNomContenu(conn, { appliquer: false, entre });
      expect(parChamp(r.propositions)).toEqual({
        "n2 sujet": [`molecules:${id.Glorbinol}`],
        "n3 sujet": [`molecules:${id.Glorbinol}`],
      });
      const horsRegle = r.enAttenteHorsRegle.map(h => [nomDe(h.enonceId), h.cible.id, h.raison]);
      expect(horsRegle).toEqual([
        ["n1", id["Glorbaldéhyde"], RAISONS_HORS_REGLE.coupe],
        ["n2", id["(+)-glorbinol"], RAISONS_HORS_REGLE.descripteurDifferent],
        ["n3", id["(+)-glorbinol"], RAISONS_HORS_REGLE.descripteurAbsent],
        ["n4", id.Glorbalyle, RAISONS_HORS_REGLE.derive],
        ["n5", id.Glorbal, RAISONS_HORS_REGLE.isomere],
      ]);
      const texte = decrireNomContenu(r);
      expect(texte).toContain("Propositions « nom contenu » en attente que la règle actuelle ne ferait plus : 5.");
      expect(texte).toContain(RAISONS_HORS_REGLE.coupe);
    });
  }, 60_000);

  it("--appliquer n'écrit que les nouvelles ; les anciennes restent « Candidate »", async () => {
    await withMysqlConnection(async conn => {
      const r = await proposerParNomContenu(conn, { appliquer: true, entre });
      expect(r.ecrites).toBe(2);
      const nomContenu = (await candidates(conn)).filter(c => c.methode === "nom contenu");
      expect(nomContenu).toHaveLength(7);
      expect(new Set(nomContenu.map(c => c.statut))).toEqual(new Set(["Candidate"]));
      const encore = await proposerParNomContenu(conn, { appliquer: true, entre });
      expect(encore.ecrites).toBe(0);
      expect(encore.enAttenteHorsRegle).toHaveLength(5);
    });
  }, 60_000);
});
