/**
 * Lot N4b, 2.3 et 2.4 : la vue relations et la route relations.voisins, sur la base de test.
 *
 * - la vue a autant de lignes que la somme de ses sources (chaque branche recomptée ici, à part) ;
 * - relations.voisins(type, id) rend les liens d'un objet, groupés par relation : l'objet lié
 *   (type, id, nom, adresse), le sigle, le statut et le nombre de preuves ;
 * - un lien P ne va qu'à l'administration ; un lien P ou D n'est jamais présenté comme établi ;
 * - une plante masquée n'apparaît pas pour un visiteur, et sa propre fiche répond NOT_FOUND ;
 * - les liens des notes de Ted (énoncés, documents, lieux-périodes : tables réservées) ne vont
 *   qu'à l'administration ;
 * - un groupe se lit par pages (total, nextOffset).
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
import { lignes } from "./test-support/nettoyageLignes";
import { estEtabli } from "../shared/provenance";

const ID = 9_749_000;
const J = "n4vois";
const P = (n: number) => ID + n; // plantes
const M = (n: number) => ID + 100 + n; // molécules
const R = ID + 201; // recette
const A = (n: number) => ID + 300 + n; // articles
const LOT = ID + 400;
const LIEN_ARTICLE = ID + 501;
const RAPPROCHEMENT = ID + 601;

type Lien = { type: string; id: number; nom: string | null; adresse: string | null; sigle: string; statut: string; etabli: boolean; preuves: number };
type Groupe = { cle: string; relation: string; sens: string; type: string; libelle: string; total: number; parSigle: Record<string, number>; liens: Lien[]; offset: number; nextOffset: number | null };
type Voisins = { vue: boolean; objet: { type: string; id: number }; groupes: Groupe[]; sigles: string[] };

const publique = () => (appRouter.createCaller(createPublicContext()) as any).relations as { voisins(input: unknown): Promise<Voisins> };
const admin = () => (appRouter.createCaller(createAdminContext()) as any).relations as { voisins(input: unknown): Promise<Voisins> };
const groupe = (v: Voisins, cle: string) => v.groupes.find(g => g.cle === cle);

async function nettoyer() {
  await withMysqlConnection(async conn => {
    await conn.query("DELETE FROM rapprochements_proposes WHERE id = ?", [RAPPROCHEMENT]);
    await conn.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
    await conn.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
    await conn.query("DELETE FROM bibliography_entity_links WHERE id = ?", [LIEN_ARTICLE]);
    await conn.query("DELETE FROM molecules_recettes WHERE recette_id = ?", [R]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", [P(0), P(99)]);
    await conn.query("DELETE FROM plante_rattachements WHERE plant_id BETWEEN ? AND ?", [P(0), P(99)]);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", [P(0), P(99)]);
    await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", [A(0), A(99)]);
    await conn.query("DELETE FROM recettes WHERE id = ?", [R]);
    await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", [M(0), M(99)]);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", [P(0), P(99)]);
  });
}

beforeAll(async () => {
  await nettoyer();
  await withMysqlConnection(async conn => {
    for (const n of [1, 2, 3]) await conn.query("INSERT INTO plants (id, name, category) VALUES (?, ?, 'autre')", [P(n), `Plante ${n} ${J}`]);
    for (const n of [1, 2, 3]) await conn.query("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(n), `Molécule ${n} ${J}`]);
    await conn.query("INSERT INTO recettes (id, name, category) VALUES (?, ?, 'tabac')", [R, `Recette ${J}`]);
    for (const n of [1, 2]) await conn.query("INSERT INTO bibliography_entries (id, entry_key, title) VALUES (?, ?, ?)", [A(n), `${J}-${n}`, `Article ${n} ${J}`]);
    // La plante 1 : M1 lue dans LOTUS (deux articles), M2 proposée, M3 présente dans la base.
    await conn.query(
      "INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'LOTUS (Wikidata)', 'L'), (?, ?, 'essai', 'P'), (?, ?, 'essai', 'B')",
      [P(1), M(1), P(1), M(2), P(1), M(3)]
    );
    await conn.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-n4', 'fini')", [LOT]);
    for (const a of [A(1), A(2)]) {
      await conn.query(
        `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
         VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', ?, ?, ?)`,
        [P(1), M(1), a, P(1), M(1), LOT]
      );
    }
    // La plante 2, masquée, contient aussi M1 ; la plante 3 est une variété de la plante 1.
    await conn.query("INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance) VALUES (?, ?, 'essai', 'B')", [P(2), M(1)]);
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, ?, 'test')", [P(2), J]);
    await conn.query("INSERT INTO plante_rattachements (plant_id, espece_id, type, raison, origine) VALUES (?, ?, 'variete_de', ?, 'test')", [P(3), P(1), J]);
    // La recette contient M1 (validé) ; l'article 1 traite de la plante 1 (hérité).
    await conn.query("INSERT INTO molecules_recettes (recette_id, molecule_id, provenance) VALUES (?, ?, 'V')", [R, M(1)]);
    await conn.query("INSERT INTO bibliography_entity_links (id, bibliography_id, entity_type, entity_id, provenance) VALUES (?, ?, 'plant', ?, 'H')", [LIEN_ARTICLE, A(1), P(1)]);
  });
  // Un énoncé des notes de Ted rapproché de la plante 1 (table réservée) : seulement si les tables
  // du lot L2 sont là.
  await withMysqlConnection(async conn => {
    const [[e]] = (await conn.query("SELECT id FROM enonces ORDER BY id LIMIT 1")) as unknown as [Array<{ id: number }>];
    if (!e) return;
    await conn.query(
      `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, methode, statut)
       VALUES (?, 'enonces', ?, 'taxon', 'Taxon', ?, ?, 'test', 'Acceptée')`,
      [RAPPROCHEMENT, e.id, P(1), J]
    );
  });
});

afterAll(nettoyer);

describe("la vue relations", () => {
  it("a autant de lignes que la somme de ses sources", async () => {
    const SOURCES = [
      "SELECT COUNT(*) AS n FROM plant_molecules",
      "SELECT COUNT(*) AS n FROM litterature_liens WHERE entite_type = 'couple' AND statut IN ('automatique', 'validé')",
      "SELECT COUNT(*) AS n FROM molecules_recettes",
      "SELECT COUNT(*) AS n FROM recette_raw_materials",
      "SELECT COUNT(*) AS n FROM raw_materials WHERE plant_id IS NOT NULL",
      "SELECT COUNT(*) AS n FROM plante_rattachements",
      "SELECT COUNT(*) AS n FROM tabac_molecule_links",
      "SELECT COUNT(*) AS n FROM bibliography_entity_links",
      "SELECT COUNT(*) AS n FROM bibliography_cross_citations WHERE target_id IS NOT NULL AND relation_type IN ('cites', 'is_cited_by')",
      "SELECT COUNT(*) AS n FROM molecule_synergies",
      `SELECT (SELECT COUNT(*) FROM molecular_interactions WHERE molecule1_id IS NOT NULL AND molecule2_id IS NOT NULL AND molecule1_id <> molecule2_id)
            + (SELECT COUNT(*) FROM molecular_interactions WHERE molecule1_id IS NOT NULL AND molecule3_id IS NOT NULL AND molecule1_id <> molecule3_id)
            + (SELECT COUNT(*) FROM molecular_interactions WHERE molecule2_id IS NOT NULL AND molecule3_id IS NOT NULL AND molecule2_id <> molecule3_id) AS n`,
      "SELECT COUNT(*) AS n FROM molecular_transformations WHERE source_molecule_id IS NOT NULL AND product_molecule_id IS NOT NULL",
      "SELECT COUNT(*) AS n FROM pyrolysis_transformations WHERE source_molecule_id IS NOT NULL AND product_molecule_id IS NOT NULL",
      "SELECT COUNT(*) AS n FROM lieux_periodes WHERE parent_id IS NOT NULL",
      `SELECT COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' AND statut IN ('Acceptée', 'Candidate')
          AND cible_type IN ('Taxon', 'Molécule', 'Lieu-période', 'Axe', 'Thème') AND cible_id IS NOT NULL`,
      "SELECT COUNT(*) AS n FROM enonce_entree_liens",
      "SELECT COUNT(*) AS n FROM enonce_document_liens",
      "SELECT COUNT(*) AS n FROM document_entree_liens",
      // Lot N4d : les mentions de molécules des fiches RAR, reliées à une molécule.
      "SELECT COUNT(*) AS n FROM rarete_molecules WHERE molecule_id IS NOT NULL",
    ];
    const { vue, somme } = await withMysqlConnection(async conn => {
      let s = 0;
      for (const q of SOURCES) s += Number((await lignes(conn, q))[0].n);
      return { vue: Number((await lignes(conn, "SELECT COUNT(*) AS n FROM relations"))[0].n), somme: s };
    });
    expect(somme).toBeGreaterThan(0);
    expect(vue).toBe(somme);
    // Aucun lien D enregistré : la vue n'en porte jamais.
    const [{ n }] = await withMysqlConnection(conn => lignes(conn, "SELECT COUNT(*) AS n FROM relations WHERE provenance = 'D'"));
    expect(Number(n)).toBe(0);
  });
});

describe("relations.voisins", () => {
  it("une plante : ses liens groupés par relation, avec le sigle, le statut et les preuves ; les liens P cachés au public", async () => {
    const v = await publique().voisins({ type: "plante", id: P(1) });
    expect(v.vue).toBe(true);
    const molecules = groupe(v, "contient:sortant:molécule")!;
    expect(molecules.libelle).toBe("Molécules qu'elle contient");
    expect(molecules.total).toBe(2);
    expect(molecules.parSigle).toEqual({ L: 1, B: 1 });
    expect(molecules.liens).toEqual([
      { type: "molécule", id: M(1), nom: `Molécule 1 ${J}`, adresse: `/molecules/${M(1)}`, sigle: "L", statut: "lu dans une source", etabli: true, preuves: 2 },
      { type: "molécule", id: M(3), nom: `Molécule 3 ${J}`, adresse: `/molecules/${M(3)}`, sigle: "B", statut: "présent dans la base", etabli: true, preuves: 0 },
    ]);
    expect(groupe(v, "traite_de:entrant:article")!.liens).toEqual([
      { type: "article", id: A(1), nom: `Article 1 ${J}`, adresse: `/articles/${A(1)}`, sigle: "H", statut: "hérité, à vérifier", etabli: true, preuves: 0 },
    ]);
    expect(groupe(v, "variete_de:entrant:plante")!.liens.map(l => [l.id, l.nom, l.adresse])).toEqual([[P(3), `Plante 3 ${J}`, `/plantes/${P(3)}`]]);
    expect(v.sigles).toEqual(["L", "B", "H"]);
    // Aucun lien P, ni aucun énoncé qui n'est pas public (lot S1), pour un visiteur.
    expect(JSON.stringify(v)).not.toMatch(/"sigle":"P"/);
    expect(v.groupes.map(g => g.type)).not.toContain("énoncé");
  });

  it("l'administration voit le lien P, jamais présenté comme établi, et les énoncés", async () => {
    const v = await admin().voisins({ type: "plante", id: P(1) });
    const molecules = groupe(v, "contient:sortant:molécule")!;
    expect(molecules.total).toBe(3);
    const propose = molecules.liens.find(l => l.id === M(2))!;
    expect(propose).toMatchObject({ sigle: "P", statut: "proposé", etabli: false });
    // Les liens les plus sûrs d'abord : V, N, L, B, H, P.
    expect(molecules.liens.map(l => l.sigle)).toEqual(["L", "B", "P"]);
    for (const g of v.groupes) for (const l of g.liens) expect(l.etabli, `${g.cle} ${l.id}`).toBe(estEtabli(l.sigle));
    const enonces = await withMysqlConnection(conn => lignes(conn, "SELECT COUNT(*) AS n FROM rapprochements_proposes WHERE id = ?", [RAPPROCHEMENT]));
    if (Number(enonces[0].n)) expect(groupe(v, "porte_sur:entrant:énoncé")?.total).toBe(1);
  });

  it("une molécule : les plantes qui la contiennent, sans la plante masquée pour un visiteur ; les recettes", async () => {
    const v = await publique().voisins({ type: "molécule", id: M(1) });
    expect(groupe(v, "contient:entrant:plante")!.liens.map(l => l.id)).toEqual([P(1)]);
    expect(groupe(v, "contient:entrant:recette")!.liens).toEqual([
      { type: "recette", id: R, nom: `Recette ${J}`, adresse: `/recette/${R}`, sigle: "V", statut: "validé", etabli: true, preuves: 0 },
    ]);
    const a = await admin().voisins({ type: "molécule", id: M(1) });
    expect(groupe(a, "contient:entrant:plante")!.liens.map(l => l.id).sort()).toEqual([P(1), P(2)]);
  });

  it("une recette : ses molécules", async () => {
    const v = await publique().voisins({ type: "recette", id: R });
    expect(groupe(v, "contient:sortant:molécule")!.liens.map(l => [l.id, l.sigle])).toEqual([[M(1), "V"]]);
  });

  it("la fiche d'une plante masquée répond NOT_FOUND à un visiteur", async () => {
    await expect(publique().voisins({ type: "plante", id: P(2) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const a = await admin().voisins({ type: "plante", id: P(2) });
    expect(groupe(a, "contient:sortant:molécule")!.total).toBe(1);
  });

  it("un groupe se lit par pages", async () => {
    const premiere = await admin().voisins({ type: "plante", id: P(1), limit: 1 });
    const g = groupe(premiere, "contient:sortant:molécule")!;
    expect(g.liens).toHaveLength(1);
    expect(g).toMatchObject({ total: 3, offset: 0, nextOffset: 1 });
    const suite = await admin().voisins({ type: "plante", id: P(1), groupe: g.cle, offset: 1, limit: 2 });
    expect(suite.groupes.map(x => x.cle)).toEqual([g.cle]);
    expect(suite.groupes[0].liens.map(l => l.id)).toEqual([M(3), M(2)]);
    expect(suite.groupes[0].nextOffset).toBeNull();
    await expect(publique().voisins({ type: "plante", id: P(1), limit: 101 })).rejects.toThrow();
  });
});
