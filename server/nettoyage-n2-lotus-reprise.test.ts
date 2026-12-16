/**
 * Lot N2 bis (16.12) : le retrait de l'application LOTUS d'avant le lot N2
 * (deploy/nettoyage/n2-lotus-retrait.mjs) se reprend.
 *
 * En production, deux passages --appliquer ont tourné en même temps : le
 * second a lu les liens, les couples et les fiches au début, pendant que le
 * premier les retirait, puis n'a rien trouvé à écrire. Et une fois les liens
 * retirés, l'ancien script ne retrouvait plus ni les couples (il les cherchait
 * par leurs liens) ni les fiches (par litterature_fiches). Ici :
 *   - les couples se retrouvent par leur source (« LOTUS (Wikidata) »), sauf
 *     ceux qu'un lien soutient encore (autre méthode, ou méthode A hors des
 *     lots retirés) ; les couples des autres sources ne bougent jamais ;
 *   - les fiches l3- se retrouvent par litterature_fiches, sinon par
 *     l'archive de litterature_fiches, sinon par les dates du lot ;
 *   - un passage coupé se reprend en relançant la même commande, sans rien
 *     écrire deux fois ; chaque paquet est une transaction, imprimée et
 *     journalisée ; une connexion perdue est rouverte ;
 *   - un autre passage en cours arrête le script ; une application « par
 *     taxon » aussi (la règle par la source retirerait ses couples).
 * Données synthétiques.
 */
import { afterAll, afterEach, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes, type Ligne } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as retrait from "../deploy/nettoyage/n2-lotus-retrait.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N2 } from "../deploy/nettoyage/fusionner.mjs";

const ID = 9_850_000;
const SOURCE = "LOTUS (Wikidata)";
const P1 = ID + 1;
const P2 = ID + 2;
const M1 = ID + 11;
const M2 = ID + 12;
const M3 = ID + 13;
const LOT = ID + 21; // application d'avant, finie
const LOT_B = ID + 22; // une autre méthode
const F1 = ID + 31; // fiche l3- de l'application, provenance présente
const F2 = ID + 32; // fiche l3- de l'application, provenance présente
const F3 = ID + 33; // fiche d'avant
const L1 = ID + 41;
const L2 = ID + 42;
const L3 = ID + 43;
const L4 = ID + 44;
const LB = ID + 45; // lien de méthode B qui porte le couple (P2, M2)

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne) {
  const cols = Object.keys(valeurs);
  await conn.query(`INSERT INTO \`${table}\` (${cols.map(c => `\`${c}\``).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`, Object.values(valeurs));
}

const total = async (conn: PoolConnection) => Number((await lignes(conn, "SELECT COUNT(*) AS n FROM plant_molecules"))[0].n);
const autresSources = (conn: PoolConnection) =>
  lignes(conn, "SELECT plant_id, molecule_id, source, notes FROM plant_molecules WHERE source IS NULL OR source <> ? ORDER BY plant_id, molecule_id", [SOURCE]);
const nos = async (conn: PoolConnection, sql: string) => (await lignes(conn, sql, [ID, ID + 999])).map(l => Object.values(l).join(":"));

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE nature = ? OR id BETWEEN ? AND ?)", [retrait.NATURE_RETRAIT, ID, ID + 999]);
    await conn.query("DELETE FROM litterature_lots WHERE nature = ?", [retrait.NATURE_RETRAIT]);
    await conn.query("DELETE FROM litterature_jugements WHERE lien_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_liens WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
    for (const t of ["litterature_lots", "bibliography_entries", "molecules", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, [ID, ID + 999]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = ?", [ORIGINE_N2]);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = 'essai N2 bis'");
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

function lien(id: number, lot: number, methode: string, plante: number, molecule: number, fiche: number, coupleCree: number, statut = "automatique") {
  return {
    id,
    entite_type: methode === "A" ? "couple" : "plante",
    entite_id: plante,
    entite_id2: methode === "A" ? molecule : 0,
    bibliography_entry_id: fiche,
    methode,
    source: methode === "A" ? "LOTUS" : "OpenAlex",
    relation: methode === "A" ? "rapporte la présence" : "mentionne",
    plant_id: plante,
    molecule_id: molecule,
    couple_cree: coupleCree,
    statut,
    lot_id: lot,
  };
}

/**
 * Une application d'avant : trois couples créés de source LOTUS, (P1, M1),
 * (P1, M2) et (P2, M2) — le dernier porté aussi par un lien de méthode B —,
 * un couple d'avant (P2, M1), deux fiches l3- et leur provenance.
 */
async function ecrireApplication(conn: PoolConnection) {
  await inserer(conn, "litterature_lots", { id: LOT, nature: "lotus-application", methode: "A", etat: "fini" });
  await inserer(conn, "litterature_lots", { id: LOT_B, nature: "file", methode: "B", etat: "fini" });
  for (const [id, cle] of [[F1, "l3-n2bis-un"], [F2, "l3-n2bis-deux"], [F3, "n2bis-ancienne"]] as const) {
    await cloner(conn, "bibliography_entries", { id, entry_key: cle, title: `N2 bis ${cle}`, doi: null, wikidata_qid: null }, ID);
  }
  for (const f of [F1, F2]) await inserer(conn, "litterature_fiches", { bibliography_entry_id: f, methode: "A", lot_id: LOT, doi: null });
  await inserer(conn, "plant_molecules", { plant_id: P2, molecule_id: M1, source: "N2 bis biblio d'avant" });
  for (const [p, m] of [[P1, M1], [P1, M2], [P2, M2]] as const) await inserer(conn, "plant_molecules", { plant_id: p, molecule_id: m, source: SOURCE });
  for (const l of [
    lien(L1, LOT, "A", P1, M1, F1, 1),
    lien(L2, LOT, "A", P1, M2, F2, 1),
    lien(L3, LOT, "A", P2, M1, F1, 0),
    lien(L4, LOT, "A", P2, M2, F2, 1),
    lien(LB, LOT_B, "B", P2, M2, F3, 0),
  ]) {
    await inserer(conn, "litterature_liens", l);
  }
}

let avantApplication = 0;

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const [id, name] of [[P1, "N2 bis plante un"], [P2, "N2 bis plante deux"]] as const) await cloner(conn, "plants", { id, name }, ID);
    for (const [id, name] of [[M1, "N2 bis molécule un"], [M2, "N2 bis molécule deux"], [M3, "N2 bis molécule trois"]] as const) await cloner(conn, "molecules", { id, name }, ID);
    avantApplication = await total(conn);
  });
});

afterEach(async () => {
  await withMysqlConnection(async conn => {
    await conn.query("SET FOREIGN_KEY_CHECKS = 0");
    try {
      await conn.query("DELETE FROM litterature_lot_journal WHERE lot_id IN (SELECT id FROM litterature_lots WHERE nature = ? OR id BETWEEN ? AND ?)", [retrait.NATURE_RETRAIT, ID, ID + 999]);
      await conn.query("DELETE FROM litterature_lots WHERE nature = ? OR (id BETWEEN ? AND ?)", [retrait.NATURE_RETRAIT, ID, ID + 999]);
      await conn.query("DELETE FROM litterature_liens WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("DELETE FROM archive_valeurs WHERE origine IN (?, 'essai N2 bis')", [ORIGINE_N2]);
    } finally {
      await conn.query("SET FOREIGN_KEY_CHECKS = 1");
    }
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N2 bis : le retrait de l'application LOTUS se reprend", () => {
  it("un passage coupé après les liens se reprend : la relance retrouve les couples par leur source et les fiches, et finit", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      const autres = await autresSources(conn);
      await expect(
        retrait.executer(conn, {
          appliquer: true,
          lots: [LOT],
          paquet: 1,
          surEtape: (etape: string) => {
            if (etape === "couples") throw new Error("coupure simulée après les liens");
          },
        })
      ).rejects.toThrow(/coupure simulée/);
      // Les liens sont partis ; les couples et les fiches restent.
      expect(await nos(conn, "SELECT id FROM litterature_liens WHERE id BETWEEN ? AND ? ORDER BY id")).toEqual([String(LB)]);
      expect(await nos(conn, "SELECT plant_id, molecule_id FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY 1, 2")).toHaveLength(4);
      // Le lot du passage coupé est fermé « échec » : il ne bloque pas la relance.
      const [coupe] = await lignes(conn, "SELECT etat FROM litterature_lots WHERE nature = ? ORDER BY id DESC LIMIT 1", [retrait.NATURE_RETRAIT]);
      expect(coupe.etat).toBe("échec");

      const liste = await retrait.executer(conn, { appliquer: false, lots: [LOT] });
      expect(liste.arrete).toBeNull();
      expect(liste.liens.aRetirer).toBe(0);
      expect(liste.couples.aRetirer).toBe(2);
      expect(liste.couples.sansLien).toBe(2);
      expect(liste.couples.soutenus).toBe(1);
      expect(liste.fiches.aRetirer).toBe(2);
      expect(liste.plantMolecules.apres).toBe(avantApplication + 2); // le couple d'avant et le couple soutenu par le lien B
      expect(retrait.decrire(liste)).toMatch(/sans lien/);

      const r = await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect(r.couples.retires).toBe(2);
      expect(r.fiches.retirees).toBe(2);
      expect(await nos(conn, "SELECT plant_id, molecule_id, source FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY 1, 2")).toEqual([
        `${P2}:${M1}:N2 bis biblio d'avant`,
        `${P2}:${M2}:${SOURCE}`,
      ]);
      expect(await nos(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id")).toEqual([String(F3)]);
      // Le total revient au nombre d'avant l'application, au couple soutenu près ; les autres sources n'ont pas bougé.
      expect(await total(conn)).toBe(avantApplication + 2);
      expect(r.fin.plantMolecules.total).toBe(avantApplication + 2);
      expect(await autresSources(conn)).toEqual(autres);
      // Rien n'est archivé deux fois.
      const doubles = await lignes(
        conn,
        "SELECT table_nom, COALESCE(CAST(ligne_id AS CHAR), CAST(ligne_cle AS CHAR)) AS k, COUNT(*) AS n FROM archive_valeurs WHERE origine = ? GROUP BY 1, 2 HAVING n > 1",
        [ORIGINE_N2]
      );
      expect(doubles).toEqual([]);
      const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND table_nom = 'litterature_liens'", [ORIGINE_N2]);
      expect(Number(n)).toBe(4);

      const encore = await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect([encore.liens.retires, encore.couples.retires, encore.fiches.retirees]).toEqual([0, 0, 0]);
    });
  });

  it("l'état de production : couples LOTUS sans lien, provenance des fiches archivée — retrouvés et retirés ; une fiche réunie reste", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      // Ce qu'un passage d'avant a laissé : liens et provenance archivés puis retirés, fiches et couples restés.
      for (const id of [L1, L2, L3, L4]) {
        await conn.query(
          "INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) SELECT 'litterature_liens', id, JSON_OBJECT('id', id, 'lot_id', lot_id), 'essai', 'essai N2 bis' FROM litterature_liens WHERE id = ?",
          [id]
        );
      }
      await conn.query(
        "INSERT INTO archive_valeurs (table_nom, ligne_id, valeurs, raison, origine) SELECT 'litterature_fiches', id, JSON_OBJECT('id', id, 'bibliography_entry_id', bibliography_entry_id, 'lot_id', lot_id, 'methode', methode), 'essai', 'essai N2 bis' FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?",
        [ID, ID + 999]
      );
      await conn.query("DELETE FROM litterature_liens WHERE id IN (?)", [[L1, L2, L3, L4]]);
      await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
      await inserer(conn, "entrees_notion", { bibliography_entry_id: F2, methode: "doi-titre", creee_par_import: 0 });

      const liste = await retrait.executer(conn, { appliquer: false, lots: [LOT] });
      expect(liste.liens.aRetirer).toBe(0);
      expect(liste.couples.aRetirer).toBe(2);
      expect(liste.couples.liesAuLot).toBe(0);
      expect(liste.fiches.parProvenance).toBe(0);
      expect(liste.fiches.parArchive).toBe(2);
      expect(liste.fiches.aRetirer).toBe(1);
      expect(liste.fiches.gardees).toBe(1);
      expect(Object.keys(liste.fiches.designeesPar).join(" ")).toMatch(/entrees_notion/);

      await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect(await nos(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id")).toEqual([String(F2), String(F3)]);
      expect(await nos(conn, "SELECT plant_id, molecule_id FROM plant_molecules WHERE plant_id BETWEEN ? AND ? ORDER BY 1, 2")).toEqual([`${P2}:${M1}`, `${P2}:${M2}`]);
    });
  });

  it("sans provenance ni archive, les fiches l3- se retrouvent par les dates du lot", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      await conn.query("UPDATE litterature_lots SET cree_le = '2020-03-01 10:00:00', fini_le = '2020-03-01 12:00:00' WHERE id = ?", [LOT]);
      await conn.query("DELETE FROM litterature_fiches WHERE bibliography_entry_id BETWEEN ? AND ?", [ID, ID + 999]);
      await conn.query("UPDATE bibliography_entries SET created_at = '2020-03-01 11:00:00' WHERE id = ?", [F1]);
      await conn.query("UPDATE bibliography_entries SET created_at = '2020-03-02 11:00:00' WHERE id IN (?)", [[F2, F3]]);
      const liste = await retrait.executer(conn, { appliquer: false, lots: [LOT] });
      expect(liste.fiches.parDates).toBe(1);
      expect(liste.fiches.aRetirer).toBe(1);
      await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect(await nos(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? ORDER BY id")).toEqual([String(F2), String(F3)]);
    });
  });

  it("refuse (code 3) s'il existe une application « par taxon » : la règle par la source retirerait ses couples", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      const avant = await total(conn);
      for (const lot of [
        { id: ID + 25, nature: "lotus-application", methode: "A", etat: "fini", note: `D'après la lecture de LOTUS n° 1 — ${retrait.MARQUE_PAR_TAXON}` },
        { id: ID + 26, nature: "lotus-application", methode: "A", etat: "fini", comptes: JSON.stringify({ couples_crees: 3, couples_sans_fiche: 0 }) },
      ]) {
        await inserer(conn, "litterature_lots", lot);
        try {
          const r = await retrait.executer(conn, { appliquer: true });
          expect(r.arrete).toMatch(/par taxon/);
          expect(r.ecrit).toBe(false);
          expect(await total(conn)).toBe(avant);
        } finally {
          await conn.query("DELETE FROM litterature_lots WHERE id = ?", [lot.id]);
        }
      }
    });
  });

  it("un autre passage qui donne signe de vie arrête --appliquer ; sans signe depuis cinq minutes, il est repris", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      const autre = ID + 27;
      await conn.query(
        "INSERT INTO litterature_lots (id, nature, methode, etat, comptes) VALUES (?, ?, 'A', 'en cours', JSON_OBJECT('battement', UNIX_TIMESTAMP()))",
        [autre, retrait.NATURE_RETRAIT]
      );
      const avant = await total(conn);
      const r = await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect(r.arrete).toMatch(/autre passage/);
      expect(await total(conn)).toBe(avant);
      const liste = await retrait.executer(conn, { appliquer: false, lots: [LOT] });
      expect(liste.arrete).toBeNull();
      expect(liste.autrePassage?.lot).toBe(autre);
      expect(retrait.decrire(liste)).toMatch(/autre passage/);

      await conn.query("UPDATE litterature_lots SET comptes = JSON_OBJECT('battement', UNIX_TIMESTAMP() - ?) WHERE id = ?", [retrait.DELAI_VERROU_S + 60, autre]);
      const repris = await retrait.executer(conn, { appliquer: true, lots: [LOT] });
      expect(repris.arrete).toBeNull();
      expect(repris.couples.retires).toBe(2);
      const [l] = await lignes(conn, "SELECT etat FROM litterature_lots WHERE id = ?", [autre]);
      expect(l.etat).toBe("interrompu");
    });
  });

  it("chaque paquet est une transaction, imprimée et écrite dans le journal du lot de retrait", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      const imprime: string[] = [];
      const r = await retrait.executer(conn, { appliquer: true, lots: [LOT], paquet: 1, ecrire: (l: string) => imprime.push(l) });
      expect(imprime.filter(l => /^litterature_liens : paquet \d+/.test(l))).toHaveLength(4);
      expect(imprime.filter(l => /^plant_molecules : paquet \d+/.test(l))).toHaveLength(2);
      expect(imprime.some(l => /total 2 \/ 2/.test(l))).toBe(true);
      const [lot] = await lignes(conn, "SELECT etat FROM litterature_lots WHERE id = ?", [r.lotRetrait]);
      expect(lot.etat).toBe("fini");
      const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM litterature_lot_journal WHERE lot_id = ? AND action = 'paquet'", [r.lotRetrait]);
      expect(Number(n)).toBe(4 + 2 + 2);
    });
  });

  it("une connexion perdue au milieu d'un paquet est rouverte, et le paquet rejoué sans rien écrire deux fois", async () => {
    await withMysqlConnection(async conn => {
      await ecrireApplication(conn);
      let coupures = 0;
      const fragile = (c: PoolConnection) =>
        new Proxy(c, {
          get(cible, nom) {
            if (nom === "query")
              return async (sql: string, params?: unknown) => {
                if (coupures === 0 && /^DELETE t FROM `plant_molecules`/.test(sql)) {
                  coupures += 1;
                  throw Object.assign(new Error("Connection lost: The server closed the connection."), { code: "PROTOCOL_CONNECTION_LOST", fatal: true });
                }
                return cible.query(sql, params as never);
              };
            const v = Reflect.get(cible, nom);
            return typeof v === "function" ? v.bind(cible) : v;
          },
        });
      let rouvertures = 0;
      const r = await retrait.executer(fragile(conn), {
        appliquer: true,
        lots: [LOT],
        attente: 0,
        rouvrir: async () => {
          rouvertures += 1;
          return fragile(conn);
        },
      });
      expect(coupures).toBe(1);
      expect(rouvertures).toBe(1);
      expect(r.couples.retires).toBe(2);
      const [{ n }] = await lignes(conn, "SELECT COUNT(*) AS n FROM archive_valeurs WHERE origine = ? AND table_nom = 'plant_molecules'", [ORIGINE_N2]);
      expect(Number(n)).toBe(2);
    });
  });
});
