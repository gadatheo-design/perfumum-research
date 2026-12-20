/**
 * Lot N4a, 1.4 : la règle des noms (n4-noms.mjs) et deploy/nettoyage/n4-transformations.mjs, sur
 * la base de test, lignes synthétiques bornées par --entre.
 *
 * - un nom désigne une molécule par son nom exact (casse ignorée), sinon par un synonyme PubChem
 *   porté par une seule fiche ; ambigu ou absent : rien, listé ;
 * - interactions : places remplies dans l'ordre du profil, une molécule répétée comptée une fois ;
 * - transformations et pyrolyses : chaque côté séparément, un identifiant posé jamais touché ;
 * - impacts sur les recettes : archivés puis retirés ;
 * - relancé : rien à faire.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as noms from "../deploy/nettoyage/n4-noms.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import * as transfo from "../deploy/nettoyage/n4-transformations.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N4 } from "../deploy/nettoyage/n4-commun.mjs";

const ID = 9_746_000;
const ENTRE = [ID, ID + 999];
const M = (n: number) => ID + 10 + n;
const J = "n4tr"; // jeton : les noms du test n'existent nulle part ailleurs
const TABLES = ["molecular_interactions", "molecular_transformations", "pyrolysis_transformations", "transformation_recipe_impacts"];

async function nettoyer(conn: PoolConnection) {
  for (const t of TABLES) await conn.query(`DELETE FROM ${t} WHERE id BETWEEN ? AND ?`, ENTRE);
  await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom IN (?) AND ligne_id BETWEEN ? AND ?", [ORIGINE_N4, TABLES, ...ENTRE]);
}

describe("lot N4a, 1.4 : la règle des noms", () => {
  const index = noms.indexDesNoms([
    { id: 1, name: "Linalol", pubchem_synonyms: ["Linalool", "3,7-dimethylocta-1,6-dien-3-ol"] },
    { id: 2, name: "Limonène", pubchem_synonyms: JSON.stringify(["d-Limonene", "Dipentene"]) },
    { id: 3, name: "Dipentène", pubchem_synonyms: ["Dipentene"] },
    { id: 4, name: "Citral", pubchem_synonyms: null },
    { id: 5, name: "citral", pubchem_synonyms: null },
    { id: 6, name: "Géraniol", pubchem_synonyms: ["Linalol"] },
  ]);

  it("le nom exact, la casse ignorée, passe avant les synonymes", () => {
    expect(index.designer("linalol")).toEqual({ id: 1, par: "nom" });
    expect(index.designer("  LIMONÈNE ")).toEqual({ id: 2, par: "nom" });
  });

  it("un synonyme porté par une seule fiche désigne cette fiche", () => {
    expect(index.designer("linalool")).toEqual({ id: 1, par: "synonyme" });
    expect(index.designer("D-LIMONENE")).toEqual({ id: 2, par: "synonyme" });
  });

  it("ambigu (deux fiches) ou absent : rien", () => {
    expect(index.designer("Dipentene")).toEqual({ id: null, motif: "ambigu", candidats: [2, 3] });
    expect(index.designer("CITRAL")).toEqual({ id: null, motif: "ambigu", candidats: [4, 5] });
    expect(index.designer("THC")).toEqual({ id: null, motif: "absent", candidats: [] });
    expect(index.designer("")).toEqual({ id: null, motif: "absent", candidats: [] });
  });

  it("les noms d'un profil, dédoublonnés ; les places d'une interaction", () => {
    expect(transfo.nomsDuProfil([{ name: "Myrcène" }, { name: "myrcène" }, { name: "THC" }, "Linalol", { percentage: 3 }])).toEqual(["Myrcène", "THC", "Linalol"]);
    expect(transfo.nomsDuProfil("pas du JSON")).toEqual([]);
    expect(transfo.placerMolecules([null, null, null], [7, 8, 7])).toEqual({ places: [7, 8, null], ajoutees: [7, 8], enTrop: [] });
    expect(transfo.placerMolecules([8, null, null], [7, 8, 9, 10])).toEqual({ places: [8, 7, 9], ajoutees: [7, 9], enTrop: [10] });
  });
});

describe("lot N4a, 1.4 : n4-transformations.mjs", () => {
  beforeAll(async () => {
    await withMysqlConnection(async conn => {
      await nettoyer(conn);
      const mol = (n: number, nom: string, synonymes: string[] | null = null) =>
        conn.query("INSERT INTO molecules (id, name, pubchem_synonyms) VALUES (?, ?, ?)", [M(n), nom, synonymes ? JSON.stringify(synonymes) : null]);
      await mol(1, `Myrcène ${J}`);
      await mol(2, `Limonène ${J}`, [`d-Limonene ${J}`, `Commun ${J}`]);
      await mol(3, `Linalol ${J}`, [`Linalool ${J}`, `Commun ${J}`]);
      await mol(4, `Pyrène ${J}`);

      // a) deux interactions : l'une entièrement reliée (dont un synonyme et une répétition), l'autre avec un nom absent.
      const profil = (...n: string[]) => JSON.stringify(n.map(name => ({ name, percentage: 1, source: "cannabis" })));
      await conn.query(
        `INSERT INTO molecular_interactions (id, interaction_id, name, source_category, synergy_type, compatibility_score, terpene_profile, molecule1_id) VALUES
           (?, 'n4tr-1', 'Entourage n4tr', 'tabac_cannabis', 'entourage', 50, ?, NULL),
           (?, 'n4tr-2', 'Pont n4tr', 'tabac_cannabis', 'bridge', 50, ?, ?),
           (?, 'n4tr-3', 'Sans profil n4tr', 'tabac_cannabis', 'bridge', 50, NULL, NULL)`,
        [
          ID + 101, profil(`Myrcène ${J}`, `linalool ${J}`, `MYRCÈNE ${J}`),
          ID + 102, profil(`THC ${J}`, `Limonène ${J}`, `Myrcène ${J}`), M(1),
          ID + 103,
        ]
      );
      // b) quatre transformations : deux côtés, déjà reliée, un côté (nom ambigu), aucun.
      await conn.query(
        `INSERT INTO molecular_transformations (id, source_molecule_id, source_molecule_name, product_molecule_id, product_molecule_name, transformation_type) VALUES
           (?, NULL, ?, NULL, ?, 'oxidation'),
           (?, ?, ?, ?, ?, 'pyrolysis'),
           (?, NULL, ?, NULL, ?, 'oxidation'),
           (?, NULL, ?, NULL, ?, 'other')`,
        [
          ID + 201, `Linalol ${J}`, `d-limonene ${J}`,
          ID + 202, M(1), `Myrcène ${J}`, M(3), `Pyrène ${J}`,
          ID + 203, `Myrcène ${J}`, `Commun ${J}`,
          ID + 204, `Inconnue ${J}`, `Autre inconnue ${J}`,
        ]
      );
      // c) deux pyrolyses.
      await conn.query(
        `INSERT INTO pyrolysis_transformations (id, source_molecule, product_molecule, temperature_range) VALUES (?, ?, ?, '400-600'), (?, ?, ?, NULL)`,
        [ID + 301, `Limonène ${J}`, `Pyrène ${J}`, ID + 302, `Commun ${J}`, `Pyrène ${J}`]
      );
      // d) deux impacts posés en masse.
      await conn.query(
        `INSERT INTO transformation_recipe_impacts (id, transformation_id, recette_id, impact_type, impact_description) VALUES (?, ?, 1, 'major', 'phrase'), (?, ?, 2, 'minor', 'phrase')`,
        [ID + 401, ID + 201, ID + 402, ID + 201]
      );
    });
  });

  afterAll(async () => withMysqlConnection(nettoyer));

  it("--liste dit ce qui sera relié, sans rien écrire", async () => {
    const r = await withMysqlConnection(conn => transfo.executer({ conn, entre: ENTRE }));
    expect(r.a).toMatchObject({ interactions: 2, noms: 5, nomsRelies: 4, entierementReliees: 1 });
    expect(r.a.detail.find((d: any) => d.id === ID + 101).ajoutees).toEqual([M(1), M(3)]);
    expect(r.a.detail.find((d: any) => d.id === ID + 102)).toMatchObject({ ajoutees: [M(2)], entiere: false });
    expect(r.b).toMatchObject({ lignes: 4, deuxCotes: 2, deuxCotesDejaLa: 1, unCote: 1, aucun: 1 });
    expect(r.b.nonRelies.join(" | ")).toContain("ambigu");
    expect(r.b.desaccords).toHaveLength(1); // 202 : le produit porte M(3), son nom désigne M(4)
    expect(r.c).toMatchObject({ lignes: 2, deuxCotes: 1, unCote: 1, aucun: 0 });
    expect(r.d).toMatchObject({ lignes: 2, transformations: 1, recettes: 2, phrases: 1, sources: 0 });
    const [{ n }] = await withMysqlConnection(conn => lignes(conn, "SELECT COUNT(*) AS n FROM transformation_recipe_impacts WHERE id BETWEEN ? AND ?", ENTRE));
    expect(Number(n)).toBe(2);
    expect(transfo.decrire(r)).toContain("Rien n'a été écrit");
  });

  it("--appliquer relie, archive avant, et retire les impacts", async () => {
    const r = await withMysqlConnection(conn => transfo.executer({ conn, appliquer: true, entre: ENTRE }));
    expect(r.a.ecrites).toBe(2);
    expect(r.b.ecrites).toBe(2);
    expect(r.c.ecrites).toBe(2);
    expect(r.d.retirees).toBe(2);
    const lire = (sql: string) => withMysqlConnection(conn => lignes(conn, sql, ENTRE));
    const inter = await lire("SELECT id, molecule1_id AS m1, molecule2_id AS m2, molecule3_id AS m3 FROM molecular_interactions WHERE id BETWEEN ? AND ? ORDER BY id");
    expect(inter.map(i => [i.m1, i.m2, i.m3])).toEqual([[M(1), M(3), null], [M(1), M(2), null], [null, null, null]]);
    const tr = await lire("SELECT source_molecule_id AS s, product_molecule_id AS p FROM molecular_transformations WHERE id BETWEEN ? AND ? ORDER BY id");
    expect(tr.map(t => [t.s, t.p])).toEqual([[M(3), M(2)], [M(1), M(3)], [M(1), null], [null, null]]);
    const py = await lire("SELECT source_molecule_id AS s, product_molecule_id AS p FROM pyrolysis_transformations WHERE id BETWEEN ? AND ? ORDER BY id");
    expect(py.map(t => [t.s, t.p])).toEqual([[M(2), M(4)], [null, M(4)]]);
    expect(await lire("SELECT id FROM transformation_recipe_impacts WHERE id BETWEEN ? AND ?")).toEqual([]);
    const archives = await lire(
      "SELECT table_nom AS t, COUNT(*) AS n FROM archive_valeurs WHERE origine = 'nettoyage-N4' AND ligne_id BETWEEN ? AND ? GROUP BY table_nom ORDER BY table_nom"
    );
    expect(Object.fromEntries(archives.map(a => [a.t, Number(a.n)]))).toEqual({
      molecular_interactions: 2,
      molecular_transformations: 2,
      pyrolysis_transformations: 2,
      transformation_recipe_impacts: 2,
    });
  });

  it("relancé : rien à faire", async () => {
    const r = await withMysqlConnection(conn => transfo.executer({ conn, appliquer: true, entre: ENTRE }));
    expect([r.a.ecrites, r.b.ecrites, r.c.ecrites, r.d.retirees, r.d.lignes]).toEqual([0, 0, 0, 0, 0]);
    expect(r.a.detail.every((d: any) => d.ajoutees.length === 0)).toBe(true);
  });
});
