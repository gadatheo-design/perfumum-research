/**
 * Lot D2a, point 3 : une fiche que d'autres lignes citent ne se supprime pas. Base de test, lignes
 * inventées puis retirées.
 *
 * Avant le lot, `moleculesAdmin.delete` retirait les liens `plant_molecules`, essayait
 * `molecules_recettes` avec une colonne qui n'existe pas (erreur avalée), puis effaçait la fiche : le
 * reste désignait une fiche disparue, et rien n'était archivé. `plantsAdmin.delete` : quatorze tables
 * écrites à la main. Le compte suit maintenant la carte des références (deploy/nettoyage/references.json).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import type { TrpcContext } from "./_core/context";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { cloner, lignes } from "./test-support/nettoyageLignes";
import { withMysqlConnection } from "./db/mysqlPool";
// @ts-expect-error — script .mjs sans déclarations de types
import { chargerCarte, lireStructure, referencesVers } from "../deploy/nettoyage/commun.mjs";

const ID = 9_760_000;
const ENTRE = [ID, ID + 99];
const LINALOL = ID + 1; // citée par des clés : plant_molecules, molecules_recettes, molecule_synergies (deux colonnes)
const PAR_TYPE = ID + 2; // citée par un lien à type
const PAR_TEXTE = ID + 3; // citée dans une liste en texte
const LIBRE = ID + 4; // que rien ne cite, hors un journal
const VOISINE = ID + 5;
const PLANTE = ID + 11;
const PLANTE_LIBRE = ID + 12;
const RECETTE = ID + 21;
const ESSAI = "Essai D2A";

const admin = () =>
  appRouter.createCaller({ ...createPublicContext(), user: { id: 1, openId: "d2a-admin", name: "Admin", role: "admin" } as TrpcContext["user"] });

async function nettoyer(conn: PoolConnection) {
  await conn.query("SET FOREIGN_KEY_CHECKS = 0");
  try {
    await conn.query("DELETE FROM plant_molecules WHERE molecule_id BETWEEN ? AND ? OR plant_id BETWEEN ? AND ?", [...ENTRE, ...ENTRE]);
    await conn.query("DELETE FROM molecules_recettes WHERE molecule_id BETWEEN ? AND ?", ENTRE);
    for (const t of ["molecule_synergies", "bibliography_entity_links", "research_entries", "modification_history", "molecules", "plants", "recettes"])
      await conn.query(`DELETE FROM \`${t}\` WHERE id BETWEEN ? AND ?`, ENTRE);
    await conn.query("DELETE FROM archive_valeurs WHERE origine = 'administration-D2a' AND ligne_id BETWEEN ? AND ?", ENTRE);
  } finally {
    await conn.query("SET FOREIGN_KEY_CHECKS = 1");
  }
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const id of [LINALOL, PAR_TYPE, PAR_TEXTE, LIBRE, VOISINE]) await cloner(conn, "molecules", { id, name: `${ESSAI} molécule ${id}` });
    for (const id of [PLANTE, PLANTE_LIBRE]) await cloner(conn, "plants", { id, name: `${ESSAI} plante ${id}` });
    await cloner(conn, "recettes", { id: RECETTE, name: `${ESSAI} recette` });
    await cloner(conn, "plant_molecules", { plant_id: PLANTE, molecule_id: LINALOL });
    await cloner(conn, "molecules_recettes", { molecule_id: LINALOL, recette_id: RECETTE });
    await cloner(conn, "molecule_synergies", { id: ID, molecule1_id: LINALOL, molecule2_id: LINALOL });
    await cloner(conn, "molecule_synergies", { id: ID + 1, molecule1_id: LINALOL, molecule2_id: VOISINE });
    await cloner(conn, "bibliography_entity_links", { id: ID, entity_type: "molecule", entity_id: PAR_TYPE });
    // Le même numéro sous un autre type ne désigne pas la molécule.
    await cloner(conn, "bibliography_entity_links", { id: ID + 1, entity_type: "terroir", entity_id: LIBRE });
    await cloner(conn, "research_entries", { id: ID, linked_molecule_ids: JSON.stringify([1, PAR_TEXTE]), linked_plant_ids: null });
    await cloner(conn, "modification_history", { id: ID, entity_type: "molecule", entity_id: LIBRE });
  });
}, 60_000);
afterAll(() => withMysqlConnection(nettoyer));

const reste = (table: string, id: number) =>
  withMysqlConnection(async conn => (await lignes(conn, `SELECT id FROM \`${table}\` WHERE id = ?`, [id])).length === 1);
const refus = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "PRECONDITION_FAILED" });

describe("lot D2a : supprimer une fiche citée", () => {
  it("une molécule citée par des clés : refus, rien ne bouge (avant : la fiche partait, des liens restaient)", async () => {
    await refus(admin().moleculesAdmin.delete({ id: LINALOL }));
    expect(await reste("molecules", LINALOL)).toBe(true);
    await withMysqlConnection(async conn => {
      expect(await lignes(conn, "SELECT 1 FROM plant_molecules WHERE molecule_id = ?", [LINALOL])).toHaveLength(1);
      expect(await lignes(conn, "SELECT 1 FROM molecules_recettes WHERE molecule_id = ?", [LINALOL])).toHaveLength(1);
    });
  });

  it("par un lien à type, par une liste en texte : refus", async () => {
    for (const id of [PAR_TYPE, PAR_TEXTE]) {
      await refus(admin().moleculesAdmin.delete({ id }));
      expect(await reste("molecules", id)).toBe(true);
    }
  });

  it("une plante citée : refus, par les deux procédures qui effacent une plante", async () => {
    await refus(admin().plantsAdmin.delete({ id: PLANTE }));
    await refus(admin().plants.delete(PLANTE));
    expect(await reste("plants", PLANTE)).toBe(true);
  });

  it("la liste : un nom en clair, un compte ; une ligne à deux colonnes compte une fois ; le refus la rend", async () => {
    const i = await admin().moleculesAdmin.getDeletionImpact({ id: LINALOL });
    expect(Object.fromEntries(i.citations.map(c => [c.table, c.lignes]))).toEqual({ plant_molecules: 1, molecules_recettes: 1, molecule_synergies: 2 });
    expect(i.total).toBe(4);
    for (const c of i.citations) expect(c.nom, c.table).not.toMatch(/_/);
    await expect(admin().moleculesAdmin.delete({ id: LINALOL })).rejects.toThrow(/4 lignes.*Composition des plantes : 1/s);
  });

  it("les journaux sont à part et n'empêchent rien", async () => {
    const i = await admin().moleculesAdmin.getDeletionImpact({ id: LIBRE });
    expect(i.citations).toEqual([]);
    expect(i.journaux.map(j => [j.table, j.lignes])).toEqual([["modification_history", 1]]);
  });

  it("le compte suit celui de deploy/nettoyage (referencesVers), table par table", async () => {
    await withMysqlConnection(async conn => {
      const carte = chargerCarte();
      const structure = await lireStructure(conn);
      for (const [table, ids, lire] of [
        ["molecules", [LINALOL, PAR_TYPE, PAR_TEXTE, LIBRE], (id: number) => admin().moleculesAdmin.getDeletionImpact({ id })],
        ["plants", [PLANTE, PLANTE_LIBRE], (id: number) => admin().plantsAdmin.getDeletionImpact({ id })],
      ] as const) {
        const refs = (await referencesVers(conn, carte, structure, table, ids)) as Array<{ id: number; reference: string; categorie: string }>;
        for (const id of ids) {
          const i = await lire(id);
          // Lot N5a : la file de lecture n'est pas une citation ; elle part avec la fiche.
          const attendues = new Set(
            refs.filter(r => r.id === id && r.categorie !== "journal").map(r => r.reference.split(".")[0]).filter(t => t !== "litterature_file")
          );
          expect(new Set(i.citations.map(c => c.table)), `${table} ${id}`).toEqual(attendues);
        }
      }
    });
  });

  it("une fiche que rien ne cite part, archivée d'abord ; une fiche absente : NOT_FOUND", async () => {
    await admin().moleculesAdmin.delete({ id: LIBRE });
    await admin().plantsAdmin.delete({ id: PLANTE_LIBRE });
    expect(await reste("molecules", LIBRE)).toBe(false);
    expect(await reste("plants", PLANTE_LIBRE)).toBe(false);
    await withMysqlConnection(async conn => {
      for (const [table, id] of [["molecules", LIBRE], ["plants", PLANTE_LIBRE]] as const) {
        const a = await lignes(conn, "SELECT JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.name')) AS nom FROM archive_valeurs WHERE origine = 'administration-D2a' AND table_nom = ? AND ligne_id = ?", [table, id]);
        expect(a.map(l => String(l.nom).startsWith(ESSAI)), table).toEqual([true]);
      }
    });
    await expect(admin().moleculesAdmin.delete({ id: LIBRE })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});
