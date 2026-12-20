/**
 * Lot N4a, 1.3 : deploy/nettoyage/n4-articles-json.mjs, sur la base de test, articles synthétiques
 * bornés par --entre.
 *
 * - un lien de l'annexe devient un lien de bibliography_entity_links : provenance H, link_type et
 *   relevance_score vides, note de conversion ;
 * - fiche absente, lien déjà là, article absent : sautés ;
 * - chaque colonne qui porte du texte est archivée (une ligne par article et par colonne), puis
 *   mise à NULL ; les identifiants hors de l'annexe ne sont pas convertis ;
 * - relancé : rien à faire.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createPublicContext } from "./test-support/appel-procedures";
import { lignes } from "./test-support/nettoyageLignes";
// @ts-expect-error — script .mjs sans déclarations de types
import * as articles from "../deploy/nettoyage/n4-articles-json.mjs";
// @ts-expect-error — script .mjs sans déclarations de types
import { ORIGINE_N4 } from "../deploy/nettoyage/n4-commun.mjs";

const ID = 9_745_000;
const ENTRE = [ID, ID + 999];
const A = (n: number) => ID + 10 + n; // articles
const P = (n: number) => ID + 30 + n; // plantes
const R = (n: number) => ID + 50 + n; // recettes
const ABSENTE = ID + 900;

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM bibliography_entity_links WHERE bibliography_id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ? OR entry_key = 'n4json-cree'", ENTRE);
  await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM recettes WHERE id BETWEEN ? AND ?", ENTRE);
  await conn.query("DELETE FROM archive_valeurs WHERE origine = ? AND table_nom = 'bibliography_entries' AND ligne_id BETWEEN ? AND ?", [ORIGINE_N4, ...ENTRE]);
}

/** L'annexe du test : quatre conversions à faire, trois à sauter. */
const CONVERSIONS = [
  { article: A(1), colonne: "linked_plant_ids", entityType: "plant", entityId: P(1), nom: "Plante 1", titre: "Article 1" },
  { article: A(1), colonne: "linked_plant_ids", entityType: "plant", entityId: P(2), nom: "Plante 2", titre: "Article 1" },
  { article: A(1), colonne: "linked_recette_ids", entityType: "recette", entityId: R(1), nom: "Recette 1", titre: "Article 1" },
  { article: A(2), colonne: "linked_plant_ids", entityType: "plant", entityId: P(1), nom: "Plante 1", titre: "Article 2" },
  // Fiche absente, lien déjà là, article absent : sautés.
  { article: A(2), colonne: "linked_plant_ids", entityType: "plant", entityId: ABSENTE, nom: "Absente", titre: "Article 2" },
  { article: A(2), colonne: "linked_plant_ids", entityType: "plant", entityId: P(3), nom: "Plante 3", titre: "Article 2" },
  { article: A(9), colonne: "linked_plant_ids", entityType: "plant", entityId: P(1), nom: "Plante 1", titre: "Article absent" },
];

let r: any;

describe("lot N4a, 1.3 : n4-articles-json.mjs", () => {
  beforeAll(async () => {
    await withMysqlConnection(async conn => {
      await nettoyer(conn);
      for (const n of [1, 2, 3]) await conn.query("INSERT INTO plants (id, name, category) VALUES (?, ?, 'autre')", [P(n), `Plante ${n} n4json`]);
      await conn.query("INSERT INTO recettes (id, name, category) VALUES (?, 'Recette 1 n4json', 'tabac')", [R(1)]);
      const article = (id: number, plantes: unknown, molecules: unknown, recettes: unknown) =>
        conn.query(
          "INSERT INTO bibliography_entries (id, entry_key, title, linked_plant_ids, linked_molecule_ids, linked_recette_ids) VALUES (?, ?, ?, ?, ?, ?)",
          [id, `n4json-${id}`, `Article ${id}`, plantes, molecules, recettes]
        );
      // Article 1 : deux plantes de l'annexe, une plante posée en masse (hors annexe), une fiche absente, une recette.
      await article(A(1), JSON.stringify([P(1), P(2), P(3), ABSENTE]), null, JSON.stringify([String(R(1))]));
      // Article 2 : P(3) a déjà son lien ; une molécule absente.
      await article(A(2), JSON.stringify([P(1), ABSENTE, P(3)]), JSON.stringify([ABSENTE]), null);
      // Article 3 : rien ; article 4 : un tableau vide.
      await article(A(3), null, null, null);
      await article(A(4), JSON.stringify([]), null, null);
      await conn.query(
        "INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id, link_type, notes) VALUES (?, 'plant', ?, 'supporting', 'déjà là')",
        [A(2), P(3)]
      );
    });
  });

  afterAll(async () => withMysqlConnection(nettoyer));

  it("l'annexe de Ted : 65 liens, 55 plantes et 10 recettes", () => {
    const annexe = articles.lireConversions();
    expect(annexe).toHaveLength(65);
    expect(annexe.filter((c: any) => c.entityType === "plant")).toHaveLength(55);
    expect(annexe.filter((c: any) => c.entityType === "recette")).toHaveLength(10);
  });

  it("lit les identifiants d'une colonne JSON, quelle que soit sa forme", () => {
    expect(articles.identifiantsDe([1, "2", 2, "x"])).toEqual([1, 2]);
    expect(articles.identifiantsDe('["30009", 30011]')).toEqual([30009, 30011]);
    expect(articles.identifiantsDe("30009, 30011")).toEqual([30009, 30011]);
    expect(articles.identifiantsDe(null)).toEqual([]);
    expect(articles.identifiantsDe([])).toEqual([]);
  });

  it("--liste compte sans rien écrire", async () => {
    const liste = await withMysqlConnection(conn => articles.executer({ conn, entre: ENTRE, conversions: CONVERSIONS }));
    expect(liste.conversion.converties.map((c: any) => `${c.article}-${c.entityId}`)).toEqual([
      `${A(1)}-${P(1)}`, `${A(1)}-${P(2)}`, `${A(1)}-${R(1)}`, `${A(2)}-${P(1)}`,
    ]);
    expect(liste.conversion.sautees.map((s: any) => s.motif.split(" (")[0])).toEqual(["fiche absente", "lien déjà là", "article absent"]);
    expect(liste.colonnes.articles).toBe(3);
    expect(liste.colonnes.parColonne.linked_plant_ids).toMatchObject({
      articles: 3, identifiants: 7, dansLAnnexe: 5, ficheAbsente: 1, dejaLie: 0, autres: 1, texteIlisible: 1,
    });
    expect(liste.colonnes.parColonne.linked_molecule_ids).toMatchObject({ articles: 1, identifiants: 1, ficheAbsente: 1 });
    expect(liste.colonnes.parColonne.linked_recette_ids).toMatchObject({ articles: 1, identifiants: 1, dansLAnnexe: 1 });
    const [{ n }] = await withMysqlConnection(conn =>
      lignes(conn, "SELECT COUNT(*) AS n FROM bibliography_entity_links WHERE bibliography_id BETWEEN ? AND ?", ENTRE)
    );
    expect(Number(n)).toBe(1);
    expect(articles.decrire(liste)).toContain("Rien n'a été écrit");
  });

  it("--appliquer convertit les liens de l'annexe et vide les colonnes, archive avant", async () => {
    r = await withMysqlConnection(conn => articles.executer({ conn, appliquer: true, entre: ENTRE, conversions: CONVERSIONS }));
    expect(r.conversion.converties).toHaveLength(4);
    const liens = await withMysqlConnection(conn =>
      lignes(conn, "SELECT * FROM bibliography_entity_links WHERE bibliography_id BETWEEN ? AND ? AND notes = ? ORDER BY bibliography_id, entity_id", [...ENTRE, articles.NOTE_CONVERSION])
    );
    expect(liens.map(l => [Number(l.bibliography_id), l.entity_type, Number(l.entity_id)])).toEqual([
      [A(1), "plant", P(1)], [A(1), "plant", P(2)], [A(1), "recette", R(1)], [A(2), "plant", P(1)],
    ]);
    for (const l of liens) {
      expect(l.provenance).toBe("H");
      expect(l.link_type).toBeNull();
      expect(l.relevance_score).toBeNull();
    }
    // Le lien qui était déjà là n'a pas bougé ; aucun lien vers la plante posée en masse.
    const deja = await withMysqlConnection(conn =>
      lignes(conn, "SELECT link_type, provenance FROM bibliography_entity_links WHERE bibliography_id = ? AND entity_id = ?", [A(2), P(3)])
    );
    expect(deja).toEqual([{ link_type: "supporting", provenance: "B" }]);
    const masse = await withMysqlConnection(conn =>
      lignes(conn, "SELECT id FROM bibliography_entity_links WHERE bibliography_id = ? AND entity_id = ?", [A(1), P(3)])
    );
    expect(masse).toEqual([]);

    const restes = await withMysqlConnection(conn =>
      lignes(conn, "SELECT id FROM bibliography_entries WHERE id BETWEEN ? AND ? AND (linked_plant_ids IS NOT NULL OR linked_molecule_ids IS NOT NULL OR linked_recette_ids IS NOT NULL)", ENTRE)
    );
    expect(restes).toEqual([]);
    const archives = await withMysqlConnection(conn =>
      lignes(conn, "SELECT ligne_id, valeurs, raison FROM archive_valeurs WHERE origine = ? AND table_nom = 'bibliography_entries' AND ligne_id BETWEEN ? AND ? ORDER BY id", [ORIGINE_N4, ...ENTRE])
    );
    // Une ligne par article et par colonne : A1 (plantes, recettes), A2 (plantes, molécules), A4 (plantes).
    const parArticle = archives.map(a => [Number(a.ligne_id), Object.keys(a.valeurs as object).sort().join(",")] as const);
    parArticle.sort((x, y) => x[0] - y[0] || x[1].localeCompare(y[1]));
    expect(parArticle).toEqual([
      [A(1), "id,linked_plant_ids"], [A(1), "id,linked_recette_ids"],
      [A(2), "id,linked_molecule_ids"], [A(2), "id,linked_plant_ids"],
      [A(4), "id,linked_plant_ids"],
    ]);
    const plantesDeA1 = archives.find(a => Number(a.ligne_id) === A(1) && "linked_plant_ids" in (a.valeurs as object));
    expect((plantesDeA1!.valeurs as any).linked_plant_ids).toEqual([P(1), P(2), P(3), ABSENTE]);
    expect(r.colonnes.archivees).toBe(5);
    expect(r.colonnes.videes).toBe(5);
  });

  it("relancé : rien à faire", async () => {
    const encore = await withMysqlConnection(conn => articles.executer({ conn, appliquer: true, entre: ENTRE, conversions: CONVERSIONS }));
    expect(encore.conversion.converties).toEqual([]);
    expect(encore.conversion.sautees.filter((s: any) => s.motif.startsWith("lien déjà là"))).toHaveLength(5);
    expect(encore.colonnes.articles).toBe(0);
    expect(encore.colonnes.archivees).toBe(0);
  });

  it("l'administration n'écrit plus les colonnes JSON : les liens passent par bibliography_entity_links", async () => {
    const admin = appRouter.createCaller({
      ...createPublicContext(),
      user: { id: 1, openId: "n4-json-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
    }) as any;
    await admin.bibliography.update({ id: A(3), notes: "relu", linkedPlantIds: [P(1)], linkedMoleculeIds: [1], linkedRecetteIds: [R(1)] });
    await admin.bibliography.create({ entryKey: "n4json-cree", title: "Créée n4json", entryType: "article", linkedPlantIds: [P(1)] });
    const rows = await withMysqlConnection(conn =>
      lignes(
        conn,
        "SELECT id, notes, linked_plant_ids, linked_molecule_ids, linked_recette_ids FROM bibliography_entries WHERE id = ? OR entry_key = 'n4json-cree' ORDER BY id",
        [A(3)]
      )
    );
    expect(rows).toHaveLength(2);
    expect(rows[0].notes).toBe("relu");
    for (const r of rows) {
      expect(r.linked_plant_ids).toBeNull();
      expect(r.linked_molecule_ids).toBeNull();
      expect(r.linked_recette_ids).toBeNull();
    }
  });
});
