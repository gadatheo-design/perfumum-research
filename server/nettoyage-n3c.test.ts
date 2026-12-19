/**
 * Lot N3c : les liens article–plante posés en masse le 04.03 (annexe n3-lot-0403-articles.tsv),
 * sur la base de test, données synthétiques.
 *
 * deploy/nettoyage/n3-liens-0403.mjs retire, archive d'abord (origine « nettoyage-N3 »), les liens
 * de bibliography_entity_links (entity_type = 'plant') des articles « retirer », s'ils datent du
 * 04.03 entre 17 h 10 et 17 h 20 (UTC) ; un lien d'un tel article posé à une autre date est signalé
 * et laissé ; les articles « garder », les liens vers une molécule et les articles eux-mêmes ne
 * bougent pas. Un identifiant de lien au-delà d'un int (la vraie table en a) s'archive par sa clé.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as liens from "../deploy/nettoyage/n3-liens-0403.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N3 } from "../deploy/nettoyage/n2-commun.mjs";

const ID = 9_750_000;
const R1 = ID + 1;
const R2 = ID + 2;
const G = ID + 3;
const ABSENT = ID + 4;
const P = [ID + 101, ID + 102, ID + 103, ID + 104];
const MOL = ID + 201;
const GRAND = 3_000_000_001; // au-delà d'un int, comme les identifiants de la vraie table

const DANS = Date.UTC(2026, 2, 4, 17, 15, 0) / 1000;
const HORS = Date.UTC(2026, 4, 1, 9, 0, 0) / 1000;

const DECISIONS = [
  { article: String(R1), titre: "Article d'essai N3C un", "décision de Ted": "retirer (17.12, suit la recommandation)" },
  { article: String(R2), titre: "Article d'essai N3C deux", "décision de Ted": "retirer (17.12, suit la recommandation)" },
  { article: String(G), titre: "Article d'essai N3C gardé", "décision de Ted": "garder (17.12)" },
  { article: String(ABSENT), titre: "Article d'essai N3C absent", "décision de Ted": "retirer (17.12, suit la recommandation)" },
];

async function lien(conn: PoolConnection, article: number, type: string, entite: number, quand: number, id: number | null = null) {
  await conn.query(
    `INSERT INTO bibliography_entity_links (${id ? "id, " : ""}bibliography_id, entity_type, entity_id, link_type, created_at) VALUES (${id ? "?, " : ""}?, ?, ?, 'primary_source', FROM_UNIXTIME(?))`,
    [...(id ? [id] : []), article, type, entite, quand]
  );
}

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id BETWEEN ? AND ?", [ID, ID + 999]);
  await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", [ID, ID + 999]);
  await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom = 'bibliography_entity_links' AND raison LIKE 'N3c%'", [ORIGINE_N3]);
}

const liensDe = async (conn: PoolConnection, article: number) =>
  (await lignes(conn, "SELECT id, entity_type, entity_id FROM bibliography_entity_links WHERE bibliography_id = ? ORDER BY entity_type, entity_id", [article])).map(l => ({
    type: l.entity_type,
    entite: Number(l.entity_id),
  }));
const archives = async (conn: PoolConnection) =>
  lignes(conn, "SELECT ligne_id, ligne_cle, valeurs, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'bibliography_entity_links' AND raison LIKE 'N3c%' ORDER BY id", [ORIGINE_N3]);

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const [i, id] of [R1, R2, G].entries()) await cloner(conn, "bibliography_entries", { id, title: DECISIONS[i].titre, doi: null }, ID);
    for (const id of P) await cloner(conn, "plants", { id, name: `Plante d'essai N3C ${id}`, wikidata_qid: null }, ID);
    await cloner(conn, "molecules", { id: MOL, name: "Molécule d'essai N3C" }, ID);
    // R1 : trois plantes et une molécule le 04.03, une plante posée un autre jour.
    for (const p of P.slice(0, 3)) await lien(conn, R1, "plant", p, DANS);
    await lien(conn, R1, "molecule", MOL, DANS);
    await lien(conn, R1, "plant", P[3], HORS);
    // R2 : deux plantes le 04.03, dont une sous un identifiant au-delà d'un int.
    await lien(conn, R2, "plant", P[0], DANS);
    await lien(conn, R2, "plant", P[1], DANS, GRAND);
    // G : deux plantes le 04.03, gardées.
    await lien(conn, G, "plant", P[0], DANS);
    await lien(conn, G, "plant", P[2], DANS);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("lot N3c : n3-liens-0403", () => {
  it("--liste compte, article par article, ce qui sera retiré, gardé et signalé ; n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const r = await liens.executer(conn, { appliquer: false, decisions: DECISIONS });
      expect(r.ecrit).toBe(false);
      expect(await archives(conn)).toEqual([]);
      const a = (id: number) => r.articles.find((x: { article: number }) => x.article === id);
      expect(a(R1)).toMatchObject({ decision: "retirer", etat: "à retirer", plantes: 4, dansFenetre: 3, autresTypes: 1 });
      expect(a(R1).horsFenetre).toEqual([expect.objectContaining({ plante: P[3], date: "2026-05-01 09:00:00" })]);
      expect(a(R2)).toMatchObject({ decision: "retirer", etat: "à retirer", plantes: 2, dansFenetre: 2, horsFenetre: [] });
      expect(a(G)).toMatchObject({ decision: "garder", etat: "gardé", plantes: 2 });
      expect(a(ABSENT)).toMatchObject({ etat: "signalé" });
      expect(a(ABSENT).motif).toMatch(/absent/);
      expect(r.comptes).toMatchObject({ articlesRetirer: 3, articlesGarder: 1, liensARetirer: 5, liensRetires: 0, liensGardes: 2, horsFenetre: 1, signales: 2 });
      expect(r.periode).toEqual({ debut: "2026-03-04 17:15:00", fin: "2026-05-01 09:00:00" });
      const texte = liens.decrire(r);
      expect(texte).toContain(`${R1}\tretirer\t4\t3\t1`);
      expect(texte).toMatch(/Rien n'a été écrit/);
    });
  });

  it("--appliquer retire les liens du 04.03 des articles « retirer », archivés d'abord ; le reste ne bouge pas", async () => {
    await withMysqlConnection(async conn => {
      const r = await liens.executer(conn, { appliquer: true, decisions: DECISIONS });
      expect(r.ecrit).toBe(true);
      expect(r.comptes).toMatchObject({ liensRetires: 5, liensARetirer: 0 });
      expect(await liensDe(conn, R1)).toEqual([
        { type: "molecule", entite: MOL },
        { type: "plant", entite: P[3] },
      ]);
      expect(await liensDe(conn, R2)).toEqual([]);
      expect(await liensDe(conn, G)).toEqual([
        { type: "plant", entite: P[0] },
        { type: "plant", entite: P[2] },
      ]);
      expect((await lignes(conn, "SELECT id FROM bibliography_entries WHERE id IN (?, ?, ?)", [R1, R2, G])).length).toBe(3);
      const a = await archives(conn);
      expect(a).toHaveLength(5);
      for (const x of a) expect(x.raison).toMatch(/^N3c : lien article–plante du lot du 04\.03 retiré/);
      // ligne_cle est du texte (varchar) : l'identifiant au-delà d'un int y est, ligne_id est vide.
      const grand = a.find(x => x.ligne_cle !== null && JSON.parse(String(x.ligne_cle)).id === GRAND);
      expect(grand?.ligne_id).toBeNull();
      expect(grand?.valeurs).toMatchObject({ bibliography_id: R2, entity_type: "plant", entity_id: P[1], link_type: "primary_source" });
    });
  });

  it("relancé, il ne retire plus rien ; le lien d'une autre date reste signalé", async () => {
    await withMysqlConnection(async conn => {
      const r = await liens.executer(conn, { appliquer: true, decisions: DECISIONS });
      expect(r.ecrit).toBe(false);
      expect(r.comptes).toMatchObject({ liensRetires: 0, liensARetirer: 0, horsFenetre: 1 });
      expect(r.articles.find((x: { article: number }) => x.article === R2).etat).toBe("déjà");
      expect(r.articles.find((x: { article: number }) => x.article === R1).etat).toBe("signalé");
      expect(await archives(conn)).toHaveLength(5);
    });
  });

  it("une autre fenêtre (--fenetre) : les liens du 04.03 à 17 h 15 en sont hors, signalés, rien n'est retiré", async () => {
    await withMysqlConnection(async conn => {
      await lien(conn, R2, "plant", P[2], DANS);
      const r = await liens.executer(conn, { appliquer: true, decisions: DECISIONS, fenetre: liens.lireFenetre("2026-03-04T16:10,2026-03-04T16:20") });
      expect(r.ecrit).toBe(false);
      expect(r.articles.find((x: { article: number }) => x.article === R2)).toMatchObject({ etat: "signalé", dansFenetre: 0 });
      expect(await liensDe(conn, R2)).toEqual([{ type: "plant", entite: P[2] }]);
      expect(() => liens.lireFenetre("hier")).toThrow(/fenêtre/);
    });
  });
});
