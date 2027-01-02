/**
 * Lot N5a, partie E : deploy/nettoyage/n5-especes-enonces.mjs, sur la base de test. Un énoncé dont
 * le champ est relié (pont accepté) à une matière reçoit une proposition « Candidate » vers l'espèce
 * de la matière, si son texte nomme le binôme. Le pont accepté ne bouge pas, ni enonces.*_ref_id.
 *
 * Textes inventés (« Genrus essaiensis ») : aucun texte d'énoncé réel n'entre dans le dépôt.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as especes from "../deploy/nettoyage/n5-especes-enonces.mjs";

const ID = 9_784_000;
const ENTRE: [number, number] = [ID, ID + 999];
const METHODE = "espèce de la matière";

const [ESPECE, MATIERE, LIBRE] = [ID + 1, ID + 2, ID + 3];
const E = (n: number) => ID + 10 + n;
const R = (n: number) => ID + 30 + n;

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id BETWEEN ? AND ?", ENTRE);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", ENTRE);
    for (const t of ["enonces", "plants"]) await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    await cloner(conn, "plants", { id: ESPECE, name: "Essaie commune", latin_name: "Genrus essaiensis L.", nature: "espèce" });
    await cloner(conn, "plants", { id: MATIERE, name: "Huile d'essaie", latin_name: "Genrus essaiensis", nature: "matière" });
    await cloner(conn, "plants", { id: LIBRE, name: "Genrus essaiensis", latin_name: "Genrus essaiensis", nature: null });
    await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'matiere_de', 'essai', 'essai-N5a')", [MATIERE, ESPECE]);
    const enonce = (n: number, sujet: string, objet: string) =>
      conn.query("INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode) VALUES (?, ?, ?, ?, 'contient', ?, 'Candidate', 'test')", [
        E(n),
        `n5a-e${n}`,
        `Affirmation N5A ${n}`,
        sujet,
        objet,
      ]);
    await enonce(1, "Genrus essaiensis", "molécule N5A"); // binôme exact
    await enonce(2, "molécule N5A", "huile de GENRUS ESSAIENSIS (provenance)"); // binôme contenu, côté objet
    await enonce(3, "huile d'essaie", "molécule N5A"); // ne nomme pas l'espèce
    await enonce(4, "Genrus essaiensis", "molécule N5A"); // déjà proposée (rejetée)
    await enonce(5, "Genrus essaiensis", "molécule N5A"); // pont vers une fiche libre : hors du défaut
    await enonce(6, "Genrus essaiensisoides", "molécule N5A"); // un autre mot
    const pont = (r: number, enonceId: number, champ: string, cible: number, statut = "Acceptée", methode = "nom exact") =>
      conn.query(
        `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut)
         VALUES (?, 'enonces', ?, ?, 'Taxon', ?, ?, 'essai', ?, ?)`,
        [r, enonceId, champ, cible, `plants:${cible}`, methode, statut]
      );
    await pont(R(1), E(1), "sujet", MATIERE);
    await pont(R(2), E(2), "objet", MATIERE);
    await pont(R(3), E(3), "sujet", MATIERE);
    await pont(R(4), E(4), "sujet", MATIERE);
    await pont(R(5), E(4), "sujet", ESPECE, "Rejetée", "nom contenu");
    await pont(R(6), E(5), "sujet", LIBRE);
    await pont(R(7), E(6), "sujet", MATIERE);
    for (const [n, champ] of [
      [1, "sujet"],
      [2, "objet"],
      [3, "sujet"],
      [4, "sujet"],
      [6, "sujet"],
    ] as const)
      await conn.query(`UPDATE enonces SET ${champ}_type = 'Taxon', ${champ}_ref_id = ? WHERE id = ?`, [MATIERE, E(n)]);
  });
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

const executer = (appliquer: boolean) => withMysqlConnection(conn => especes.executer(conn, { appliquer, entre: ENTRE }));
const propositions = () =>
  withMysqlConnection(conn =>
    lignes(conn, "SELECT objet_id, champ, cible_type, cible_id, cible_cle, statut, indice FROM rapprochements_proposes WHERE methode = ? AND objet_id BETWEEN ? AND ? ORDER BY objet_id", [
      METHODE,
      ...ENTRE,
    ])
  );
const photo = () =>
  withMysqlConnection(async conn =>
    JSON.stringify([
      await lignes(conn, "SELECT id, objet_id, champ, cible_id, statut FROM rapprochements_proposes WHERE objet_id BETWEEN ? AND ? ORDER BY id", ENTRE),
      await lignes(conn, "SELECT id, sujet_ref_id, objet_ref_id FROM enonces WHERE id BETWEEN ? AND ? ORDER BY id", ENTRE),
    ])
  );
const derniere = (r: unknown) => especes.decrire(r).trim().split("\n").at(-1);

describe("lot N5a, E : le binôme d'une espèce", () => {
  it("genre et épithète, sans auteur, pliés ; l'hybride garde ses deux mots", () => {
    expect(especes.binome("Genrus essaiensis L.")).toBe("genrus essaiensis");
    expect(especes.binome("Rosa × damascena Mill.")).toBe("rosa damascena");
    expect(especes.binome("Citrus x aurantium L.")).toBe("citrus aurantium");
    expect(especes.binome("Genrus")).toBe(null);
  });
  it("nommé : égal, ou contenu en mots entiers", () => {
    expect(especes.nomme("Genrus essaiensis", "genrus essaiensis")).toBe("exact");
    expect(especes.nomme("huile de GENRUS ESSAIENSIS (provenance)", "genrus essaiensis")).toBe("contenu");
    expect(especes.nomme("Genrus essaiensisoides", "genrus essaiensis")).toBe(null);
    expect(especes.nomme(null, "genrus essaiensis")).toBe(null);
  });
});

describe("lot N5a, E : les propositions sur la base", () => {
  it("--liste : n'écrit rien ; cinq ponts vers une matière, deux propositions, deux laissés", async () => {
    const avant = await photo();
    const r = await executer(false);
    expect(await photo()).toBe(avant);
    expect(r.ponts).toBe(5);
    expect(r.propositions.map((p: { enonce: number; champ: string; comment: string }) => [p.enonce, p.champ, p.comment])).toEqual([
      [E(1), "sujet", "exact"],
      [E(2), "objet", "contenu"],
    ]);
    expect(r.dejaPresentes.map((p: { enonce: number }) => p.enonce)).toEqual([E(4)]);
    expect(r.laisses.map((p: { enonce: number }) => p.enonce).sort()).toEqual([E(3), E(6)]);
    expect(derniere(r)).toBe("Lignes : 2 à écrire, 0 écrites.");
    // Le --liste ne montre aucun texte dans le dépôt : ce test n'en vérifie que les identifiants.
  });

  it("--appliquer : deux « Candidate » vers l'espèce ; le pont vers la matière et les *_ref_id ne bougent pas", async () => {
    const r = await executer(true);
    expect(derniere(r)).toBe("Lignes : 2 à écrire, 2 écrites.");
    const p = await propositions();
    expect(p.map(x => [x.objet_id, x.champ, x.cible_type, x.cible_id, x.cible_cle, x.statut])).toEqual([
      [E(1), "sujet", "Taxon", ESPECE, `plants:${ESPECE}`, "Candidate"],
      [E(2), "objet", "Taxon", ESPECE, `plants:${ESPECE}`, "Candidate"],
    ]);
    expect(String(p[0].indice)).toContain(String(MATIERE));
    expect(String(p[0].indice)).toContain(String(ESPECE));
    await withMysqlConnection(async conn => {
      const ponts = await lignes(conn, "SELECT id, cible_id, statut FROM rapprochements_proposes WHERE id IN (?, ?)", [R(1), R(2)]);
      expect(ponts).toEqual([
        { id: R(1), cible_id: MATIERE, statut: "Acceptée" },
        { id: R(2), cible_id: MATIERE, statut: "Acceptée" },
      ]);
      const e = await lignes(conn, "SELECT sujet_ref_id, objet_ref_id FROM enonces WHERE id IN (?, ?) ORDER BY id", [E(1), E(2)]);
      expect(e).toEqual([
        { sujet_ref_id: MATIERE, objet_ref_id: null },
        { sujet_ref_id: null, objet_ref_id: MATIERE },
      ]);
    });
  });

  it("rejoué : rien à écrire", async () => {
    const avant = await photo();
    const r = await executer(true);
    expect(await photo()).toBe(avant);
    expect(r.dejaPresentes.map((p: { enonce: number }) => p.enonce).sort()).toEqual([E(1), E(2), E(4)]);
    expect(derniere(r)).toBe("Lignes : 0 à écrire, 0 écrites.");
  });
});
