/**
 * Lot N4b, 2.1 et 2.2 : deploy/nettoyage/n4-provenance.mjs et la nature des plantes
 * (nature-des-plantes.mjs), sur la base de test, fiches synthétiques bornées par --entre.
 *
 * - plant_molecules : V si un lien du couple est validé ; sinon L si la source est
 *   « LOTUS (Wikidata) » ou si un lien de méthode A (automatique ou validé) existe ; sinon la
 *   provenance reste ; le script ne fait que monter (une proposition P reste P) ;
 * - les liens convertis du texte JSON des articles : H ;
 * - la nature : matière, variété, espèce (clé E, ou cible sans être rattachée ; une cible qui est
 *   une variété reste une variété), sinon vide ; une nature fausse est corrigée ;
 * - chaque valeur écrite archivée d'abord ; relancé : rien à faire ;
 * - n2-rattachements.mjs et une fusion tiennent la nature à jour ; à la fusion, la ligne gardée
 *   d'un couple prend la provenance la plus forte des deux.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { lignes } from "./test-support/nettoyageLignes";
import { RANG_DE_PROVENANCE, provenancePlusForte } from "../shared/provenance";
// @ts-expect-error — script .mjs sans déclarations de types
import * as provenance from "../deploy/nettoyage/n4-provenance.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as nature from "../deploy/nettoyage/nature-des-plantes.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as moteur from "../deploy/nettoyage/fusionner.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as rattachements from "../deploy/nettoyage/n2-rattachements.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N4 } from "../deploy/nettoyage/n4-commun.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { NOTE_CONVERSION } from "../deploy/nettoyage/n4-articles-json.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as controle from "../deploy/nettoyage/controle-integrite.mjs";

const ID = 9_748_000;
const ENTRE = [ID, ID + 999];
const P = (n: number) => ID + n; // plantes
const M = (n: number) => ID + 100 + n; // molécules
const LIEN = (n: number) => ID + 500 + n; // liens d'articles
const J = "n4prov";
const CLE = "E987"; // une clé E de test, retirée ensuite
const LOT = ID + 950; // un lot de la littérature (litterature_liens.lot_id)

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM litterature_liens WHERE (entite_type = 'couple' AND entite_id BETWEEN ? AND ?) OR lot_id = ?", [...ENTRE, LOT]);
  await conn.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
  await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM bibliography_entity_links WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ? OR espece_id BETWEEN ? AND ?", [...ENTRE, ...ENTRE]);
  await conn.query("DELETE FROM nettoyage_cles WHERE cle = ? OR (table_nom = 'plants' AND ligne_id BETWEEN ? AND ?)", [CLE, ...ENTRE]);
  await conn.query("DELETE FROM fusions WHERE table_nom = 'plants' AND garde_id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query(
    `DELETE FROM archive_valeurs WHERE origine IN (?, 'nettoyage-N2', 'lot L3')
       AND ((table_nom IN ('plants', 'bibliography_entity_links', 'litterature_liens') AND ligne_id BETWEEN ? AND ?)
         OR (table_nom = 'plant_molecules' AND CAST(JSON_EXTRACT(ligne_cle, '$.plant_id') AS UNSIGNED) BETWEEN ? AND ?)
         OR raison LIKE ? OR raison LIKE ?)`,
    [ORIGINE_N4, ...ENTRE, ...ENTRE, `%${J}%`, `fusion plants ${P(31)} → ${P(30)}%`]
  );
}

async function plante(conn: PoolConnection, n: number, nom: string, natureInitiale: string | null = null) {
  await conn.query("INSERT INTO plants (id, name, category, nature) VALUES (?, ?, 'autre', ?)", [P(n), `${nom} ${J}`, natureInitiale]);
}

async function couple(conn: PoolConnection, p: number, m: number, source: string, prov = "B") {
  await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, ?, ?)", [P(p), M(m), source, prov]);
}

async function lienLitterature(conn: PoolConnection, p: number, m: number, methode: string, statut: string) {
  await conn.query(
    `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
     VALUES ('couple', ?, ?, ?, ?, 'test', 'mentionne', ?, ?, ?, ?)`,
    [P(p), M(m), ID + 900, methode, statut, P(p), M(m), LOT]
  );
}

const provenanceDe = async (p: number, m: number) =>
  (await withMysqlConnection(conn => lignes(conn, "SELECT CAST(provenance AS CHAR) AS p FROM plant_molecules WHERE plant_id = ? AND molecule_id = ?", [P(p), M(m)])))[0]?.p;
const natureDe = async (n: number) =>
  (await withMysqlConnection(conn => lignes(conn, "SELECT CAST(nature AS CHAR) AS n FROM plants WHERE id = ?", [P(n)])))[0]?.n ?? null;

describe("lot N4b : n4-provenance.mjs et la nature des plantes", () => {
  beforeAll(async () => {
    await withMysqlConnection(async conn => {
      await nettoyer(conn);
      await conn.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-n4', 'fini')", [LOT]);
      for (let m = 1; m <= 8; m++) await conn.query("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(m), `Molécule ${m} ${J}`]);
      // Provenance : une plante, sept couples.
      await plante(conn, 1, "Couples");
      await couple(conn, 1, 1, "LOTUS (Wikidata)"); // → L
      await couple(conn, 1, 2, "saisie"); // méthode A automatique → L
      await lienLitterature(conn, 1, 2, "A", "automatique");
      await couple(conn, 1, 3, "saisie"); // lien validé → V
      await lienLitterature(conn, 1, 3, "A", "validé");
      await couple(conn, 1, 4, "LOTUS (Wikidata)", "P"); // une proposition reste P
      await couple(conn, 1, 5, "LOTUS"); // autre source LOTUS : reste B, signalé
      await couple(conn, 1, 6, "saisie"); // méthode A retirée : reste B, signalé
      await lienLitterature(conn, 1, 6, "A", "retiré");
      await couple(conn, 1, 7, "saisie", "H"); // lien validé : H → V
      await lienLitterature(conn, 1, 7, "B", "validé");
      // Liens d'articles : un converti du texte JSON, en B par erreur ; un autre.
      await conn.query("INSERT INTO bibliography_entity_links (id, bibliography_id, entity_type, entity_id, notes) VALUES (?, ?, 'plant', ?, ?), (?, ?, 'plant', ?, NULL)", [
        LIEN(1), ID + 900, P(1), NOTE_CONVERSION, LIEN(2), ID + 900, P(2),
      ]);
      // Nature : une clé E, une espèce sans clé (cible), une variété, une matière tirée de la variété,
      // une plante sans rattachement, une plante dont la nature est fausse.
      await plante(conn, 10, "Espèce à clé");
      await conn.query("INSERT INTO nettoyage_cles (cle, table_nom, ligne_id) VALUES (?, 'plants', ?)", [CLE, P(10)]);
      await plante(conn, 11, "Espèce cible");
      await plante(conn, 12, "Variété");
      await plante(conn, 13, "Matière");
      await plante(conn, 14, "Sans rattachement");
      await plante(conn, 15, "Nature fausse", "espèce");
      await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'variete_de', ?, 'test'), (?, ?, 'matiere_de', ?, 'test')", [
        P(12), P(11), J, P(13), P(12), J,
      ]);
    });
  });

  afterAll(async () => withMysqlConnection(nettoyer));

  it("--liste mesure sans rien écrire", async () => {
    const r = await withMysqlConnection(conn => provenance.executer({ conn, entre: ENTRE }));
    expect(r.ecrit).toBe(false);
    expect(r.couples.avant).toEqual({ B: 5, P: 1, H: 1 });
    expect(r.couples.apres).toEqual({ L: 2, V: 2, B: 2, P: 1 });
    expect(r.couples.parMontee).toEqual({ "B → L": 2, "B → V": 1, "H → V": 1 });
    expect(r.couples.aSignaler.lotusAutreSource).toBe(1);
    expect(r.couples.aSignaler.sourcesLotus).toEqual({ LOTUS: 1 });
    expect(r.couples.aSignaler.methodeAHorsPublic).toBe(1);
    expect(r.liens.aPasserH).toEqual([{ id: LIEN(1), de: "B" }]);
    const ecarts = Object.fromEntries(r.natures.ecarts.map((e: { id: number; attendue: string | null }) => [e.id - ID, e.attendue]));
    expect(ecarts).toEqual({ 10: "espèce", 11: "espèce", 12: "variété", 13: "matière", 15: null });
    expect(await provenanceDe(1, 1)).toBe("B");
    expect(await natureDe(12)).toBeNull();
    expect(provenance.decrire(r)).toContain("Rien n'a été écrit");
  });

  it("le contrôle d'intégrité liste les natures en désaccord avec les rattachements, sans rien écrire", async () => {
    const r = await withMysqlConnection(conn => controle.executer(conn));
    expect(r.natures.colonne).toBe(true);
    const nos = r.natures.ecarts.filter((e: { id: number }) => e.id >= ENTRE[0] && e.id <= ENTRE[1]).map((e: { id: number; nature: string | null; attendue: string | null }) => [e.id - ID, e.nature, e.attendue]);
    expect(nos).toEqual([
      [10, null, "espèce"],
      [11, null, "espèce"],
      [12, null, "variété"],
      [13, null, "matière"],
      [15, "espèce", null],
    ]);
    expect(r.totaux.naturesEnDesaccord).toBe(r.natures.ecarts.length);
    const texte = controle.decrire(r);
    expect(texte).toContain("Nature des plantes");
    expect(texte).toMatch(/non précisée → variété/);
    expect(await natureDe(12)).toBeNull();
  });

  it("--appliquer écrit, archive d'abord, et relancé n'a plus rien à faire", async () => {
    const r = await withMysqlConnection(conn => provenance.executer({ conn, appliquer: true, entre: ENTRE }));
    expect(r.couples.ecrites).toBe(4);
    expect([await provenanceDe(1, 1), await provenanceDe(1, 2), await provenanceDe(1, 3), await provenanceDe(1, 4)]).toEqual(["L", "L", "V", "P"]);
    expect([await provenanceDe(1, 5), await provenanceDe(1, 6), await provenanceDe(1, 7)]).toEqual(["B", "B", "V"]);
    const [lien] = await withMysqlConnection(conn => lignes(conn, "SELECT CAST(provenance AS CHAR) AS p FROM bibliography_entity_links WHERE id = ?", [LIEN(1)]));
    expect(lien.p).toBe("H");
    expect(await Promise.all([10, 11, 12, 13, 14, 15].map(natureDe))).toEqual(["espèce", "espèce", "variété", "matière", null, null]);

    const archives = await withMysqlConnection(conn =>
      lignes(
        conn,
        `SELECT table_nom, ligne_id, JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.provenance')) AS p, JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.nature')) AS n
           FROM archive_valeurs WHERE origine = ? AND (
             (table_nom = 'plant_molecules' AND CAST(JSON_EXTRACT(ligne_cle, '$.plant_id') AS UNSIGNED) = ?)
             OR (table_nom IN ('plants', 'bibliography_entity_links') AND ligne_id BETWEEN ? AND ?))`,
        [ORIGINE_N4, P(1), ...ENTRE]
      )
    );
    expect(archives.filter(a => a.table_nom === "plant_molecules").map(a => a.p).sort()).toEqual(["B", "B", "B", "H"]);
    expect(archives.filter(a => a.table_nom === "bibliography_entity_links")).toHaveLength(1);
    // La nature d'avant (vide, ou « espèce » pour la fiche 15) ; un JSON null se lit « null ».
    const avant = (n: string | null) => (n === null || n === "null" ? null : n);
    expect(archives.filter(a => a.table_nom === "plants").map(a => [Number(a.ligne_id) - ID, avant(a.n)]).sort()).toEqual(
      [[10, null], [11, null], [12, null], [13, null], [15, "espèce"]].sort()
    );

    const encore = await withMysqlConnection(conn => provenance.executer({ conn, appliquer: true, entre: ENTRE }));
    expect(encore.couples.montees).toEqual([]);
    expect(encore.liens.aPasserH).toEqual([]);
    expect(encore.natures.ecarts).toEqual([]);
  });

  it("le contrôle de la nature : aucun écart une fois le script passé", async () => {
    const ecarts = await withMysqlConnection(conn => nature.ecartsDeNature(conn, [P(10), P(11), P(12), P(13), P(14), P(15)]));
    expect(ecarts).toEqual([]);
  });

  it("n2-rattachements.mjs pose la nature des deux fiches", async () => {
    await withMysqlConnection(conn => conn.query("INSERT INTO plants (id, name, category) VALUES (?, ?, 'autre'), (?, ?, 'autre')", [P(20), `Variété posée ${J}`, P(21), `Espèce posée ${J}`]));
    const r = await withMysqlConnection(conn =>
      rattachements.executer(conn, {
        appliquer: true,
        decisions: { rattachements: [{ plante: String(P(20)), "fiche d'espèce": String(P(21)), type: "variete_de", raison: J }] },
      })
    );
    expect(r.poses).toBe(1);
    expect([await natureDe(20), await natureDe(21)]).toEqual(["variété", "espèce"]);
  });

  it("une fusion recalcule la nature et garde la provenance la plus forte d'un couple", async () => {
    await withMysqlConnection(async conn => {
      await plante(conn, 30, "Gardée");
      await plante(conn, 31, "Absorbée");
      await couple(conn, 30, 8, "saisie", "B");
      await couple(conn, 31, 8, "saisie", "V");
      // L'absorbée est la cible d'une variété : la gardée le devient.
      await plante(conn, 32, "Variété de l'absorbée");
      await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'variete_de', ?, 'test')", [P(32), P(31), J]);
      await nature.tenirNatureAJour(conn, [P(31), P(32)], { raison: J, origine: ORIGINE_N4 });
    });
    expect(await natureDe(31)).toBe("espèce");
    const r = await withMysqlConnection(conn => moteur.fusionner(conn, { table: "plants", garde: P(30), absorbe: P(31), raison: J, appliquer: true, origine: ORIGINE_N4 }));
    expect(r.etat).toBe("faite");
    expect(await provenanceDe(30, 8)).toBe("V");
    expect(await natureDe(30)).toBe("espèce");
    expect(await natureDe(32)).toBe("variété");
  });

  it("le moteur et shared/provenance.ts rangent les provenances de la même façon", () => {
    expect(moteur.RANG_DE_PROVENANCE).toEqual([...RANG_DE_PROVENANCE]);
    for (const a of RANG_DE_PROVENANCE) for (const b of RANG_DE_PROVENANCE) expect(moteur.provenancePlusForte(a, b)).toBe(provenancePlusForte(a, b));
    expect(provenancePlusForte("B", "V")).toBe("V");
    expect(provenancePlusForte("P", "H")).toBe("H");
    expect(provenance.provenanceVisee("P", { valide: false, lotus: true })).toBe("P");
    expect(provenance.provenanceVisee("B", { valide: false, lotus: true })).toBe("L");
    expect(provenance.provenanceVisee("P", { valide: true, lotus: false })).toBe("V");
  });
});
