/**
 * Lot L2, étape 4 : les rapprochements proposés, sur la base de test.
 *
 * - sujet ou objet d'un énoncé → plante ou molécule : d'abord par les
 *   identifiants (Wikidata, PubChem), puis par les noms et les synonymes ;
 * - ancien type (« Entrée ↔ Contexte ») → thème, terme ou lieu-période ;
 * - tout sort « Candidate », confiance vide, et rien n'est appliqué seul :
 *   l'énoncé ne change que lorsqu'un administrateur accepte, et sa valeur
 *   d'avant est archivée ;
 * - chercher deux fois ne crée aucun doublon ;
 * - la recherche des DOI attend le client OpenAlex (lot L1) : elle le dit.
 *
 * Paquet `paquetVariante("l2rappro")`, plantes, molécules et thème inventés,
 * retirés avant et après.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { empreinteDuTexte } from "./sources/paquet";
import { nettoyerVariante } from "./test-support/sources/nettoyer";
import { paquetVariante, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

const NOM = "l2rappro";
const QID_PLANTE = "Q999000111";
const CID_MOLECULE = 999000222;

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 1, openId: `rappro-${role}`, name: "Test rapprochements", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const admin = () => appRouter.createCaller(contexte("admin")).sourcesTed;

function paquet() {
  const p = paquetVariante(NOM);
  // 1 : la plante par son identifiant Wikidata, la molécule par un synonyme PubChem.
  Object.assign(p.enonces[0], {
    sujet: "Résine imaginaire",
    sujet_sur_le_site: `plante ${QID_PLANTE}`,
    objet: `Synonyme-${NOM}`,
    type_de_relation: "Taxon ↔ Molécule",
  });
  // 2 : ancien type ; l'objet est le nom d'un thème.
  Object.assign(p.enonces[1], { objet: `Thème fictif ${NOM}`, type_de_relation: "Entrée ↔ Contexte" });
  // 3 : la molécule par son CID ; la plante par son nom latin, dans la parenthèse.
  p.enonces.push({
    ...p.enonces[0],
    cle: `corpus-v0.1#${NOM}-3`,
    assertion: "Un troisième énoncé fictif.",
    sujet: `Plante fictive (Rosa ${NOM})`,
    sujet_sur_le_site: null,
    objet: "Volatil sans nom",
    objet_sur_le_site: `CID ${CID_MOLECULE}`,
    documents_sources: [],
    entrees: [],
  });
  return p;
}

const ids: { plante?: number; plante2?: number; molecule?: number; molecule2?: number; theme?: number } = {};

async function nettoyerReferences(conn: PoolConnection) {
  await conn.query("DELETE FROM plants WHERE name LIKE ?", [`%${NOM}%`]);
  await conn.query("DELETE FROM molecules WHERE name LIKE ?", [`%${NOM}%`]);
  await conn.query("DELETE FROM thematic_axes WHERE name LIKE ?", [`%${NOM}%`]);
  await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'rapprochements_proposes' AND raison LIKE ?", [`%${NOM}%`]);
}

async function idEnonce(n: number): Promise<number> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT id FROM enonces WHERE cle = ?", [`corpus-v0.1#${NOM}-${n}`]);
    return (rows as { id: number }[])[0].id;
  });
}

async function propositions(enonceId: number) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(
      `SELECT id, champ, cible_type AS cibleType, cible_id AS cibleId, methode, statut, confiance
         FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? ORDER BY id`,
      [enonceId]
    );
    return rows as Array<{ id: number; champ: string; cibleType: string; cibleId: number; methode: string; statut: string; confiance: string | null }>;
  });
}

async function enonce(id: number) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT sujet_type, sujet_ref_id, objet_type, objet_ref_id FROM enonces WHERE id = ?", [id]);
    return (rows as Record<string, unknown>[])[0];
  });
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyerVariante(conn, NOM);
    await nettoyerReferences(conn);
    const ins = async (sql: string, params: unknown[]) => {
      const [r] = await conn.query(sql, params);
      return (r as { insertId: number }).insertId;
    };
    ids.plante = await ins("INSERT INTO plants (name, category, wikidata_qid) VALUES (?, 'resine', ?)", [`Résine du test ${NOM}`, QID_PLANTE]);
    ids.plante2 = await ins("INSERT INTO plants (name, latin_name, category) VALUES (?, ?, 'fleur')", [`Rose du test ${NOM}`, `Rosa ${NOM}`]);
    ids.molecule = await ins("INSERT INTO molecules (name, pubchem_synonyms) VALUES (?, ?)", [
      `Molécule du test ${NOM}`,
      JSON.stringify([`synonyme-${NOM}`, "autre nom"]),
    ]);
    ids.molecule2 = await ins("INSERT INTO molecules (name, pubchem_cid) VALUES (?, ?)", [`Molécule au CID ${NOM}`, CID_MOLECULE]);
    ids.theme = await ins("INSERT INTO thematic_axes (axis_code, name, meta_axis) VALUES ('L2R-T', ?, 'other')", [`Thème fictif ${NOM}`]);
  });
  const texte = texteDuPaquet(paquet());
  await admin().appliquer({ texte, empreinte: empreinteDuTexte(texte) });
});

afterAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyerVariante(conn, NOM);
    await nettoyerReferences(conn);
  });
});

describe("rapprochements proposés, jamais appliqués seuls", () => {
  it("tout est réservé à l'administration", async () => {
    for (const role of [null, "user"] as const) {
      const code = role ? "FORBIDDEN" : "UNAUTHORIZED";
      const s = appRouter.createCaller(contexte(role)).sourcesTed.rapprochements;
      await expect(s.proposer()).rejects.toMatchObject({ code });
      await expect(s.liste({})).rejects.toMatchObject({ code });
      await expect(s.resume()).rejects.toMatchObject({ code });
      await expect(s.decider({ id: 1, decision: "Acceptée", justification: "x" })).rejects.toMatchObject({ code });
    }
  });

  it("propose : identifiants d'abord, puis noms et synonymes ; ancien type vers un thème ; tout « Candidate »", async () => {
    const r = await admin().rapprochements.proposer();
    expect(r.nouvelles).toBeGreaterThanOrEqual(5);

    const e1 = await propositions(await idEnonce(1));
    expect(e1).toContainEqual(expect.objectContaining({ champ: "sujet", cibleType: "Taxon", cibleId: ids.plante, methode: "identifiant Wikidata" }));
    expect(e1).toContainEqual(expect.objectContaining({ champ: "objet", cibleType: "Molécule", cibleId: ids.molecule, methode: "synonyme" }));
    const e2 = await propositions(await idEnonce(2));
    expect(e2).toContainEqual(expect.objectContaining({ champ: "objet", cibleType: "Contexte", cibleId: ids.theme, methode: "ancien type : nom" }));
    const e3 = await propositions(await idEnonce(3));
    expect(e3).toContainEqual(expect.objectContaining({ champ: "objet", cibleType: "Molécule", cibleId: ids.molecule2, methode: "identifiant PubChem" }));
    expect(e3).toContainEqual(expect.objectContaining({ champ: "sujet", cibleType: "Taxon", cibleId: ids.plante2, methode: "nom" }));

    for (const p of [...e1, ...e2, ...e3]) expect(p).toMatchObject({ statut: "Candidate", confiance: null });
    // Rien n'est appliqué seul.
    for (const n of [1, 2, 3]) expect(await enonce(await idEnonce(n))).toMatchObject({ sujet_ref_id: null, objet_ref_id: null });
  });

  it("chercher deux fois ne crée aucun doublon", async () => {
    const avant = (await propositions(await idEnonce(1))).length;
    await admin().rapprochements.proposer();
    expect((await propositions(await idEnonce(1))).length).toBe(avant);
  });

  it("la liste filtre par statut et type de cible, avec l'énoncé", async () => {
    const l = await admin().rapprochements.liste({ statut: "Candidate", cibleType: "Taxon", q: NOM });
    expect(l.lignes.length).toBeGreaterThanOrEqual(2);
    expect(l.lignes[0]).toMatchObject({ statut: "Candidate", cibleType: "Taxon" });
    expect(l.lignes[0].enonceCle).toMatch(new RegExp(`^corpus-v0\\.1#${NOM}-`));
  });

  it("accepter applique, après archivage ; rejeter ne touche pas l'énoncé", async () => {
    const id1 = await idEnonce(1);
    const [sujet] = (await propositions(id1)).filter(p => p.champ === "sujet" && p.cibleId === ids.plante);
    await admin().rapprochements.decider({ id: sujet.id, decision: "Acceptée", justification: `vu ${NOM}` });
    expect(await enonce(id1)).toMatchObject({ sujet_type: "Taxon", sujet_ref_id: ids.plante, objet_ref_id: null });
    const apres = (await propositions(id1)).find(p => p.id === sujet.id)!;
    expect(apres.statut).toBe("Acceptée");
    const archives = await withMysqlConnection(async conn => {
      const [rows] = await conn.query("SELECT table_nom, valeurs FROM archive_valeurs WHERE (table_nom = 'enonces' AND ligne_id = ?) OR (table_nom = 'rapprochements_proposes' AND ligne_id = ?) ORDER BY id", [id1, sujet.id]);
      return rows as { table_nom: string; valeurs: Record<string, unknown> }[];
    });
    expect(archives.find(a => a.table_nom === "enonces")!.valeurs).toMatchObject({ sujet_ref_id: null });
    expect(archives.find(a => a.table_nom === "rapprochements_proposes")!.valeurs).toMatchObject({ statut: "Candidate" });

    const [objet] = (await propositions(id1)).filter(p => p.champ === "objet");
    await admin().rapprochements.decider({ id: objet.id, decision: "Rejetée", justification: `pas la bonne ${NOM}` });
    expect(await enonce(id1)).toMatchObject({ objet_ref_id: null });

    // Un second rapprochement accepté pour le même champ est refusé.
    await withMysqlConnection(conn =>
      conn.query(
        "INSERT INTO rapprochements_proposes (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, methode) VALUES ('enonces', ?, 'sujet', 'Taxon', ?, ?, 'nom')",
        [id1, ids.plante2, `plants:${ids.plante2}`]
      )
    );
    const autre = (await propositions(id1)).find(p => p.champ === "sujet" && p.cibleId === ids.plante2)!;
    await expect(admin().rapprochements.decider({ id: autre.id, decision: "Acceptée", justification: "x" })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("le résumé : anciens types de relation, et la recherche des DOI par le titre, disponible (suite 2)", async () => {
    const r = await admin().rapprochements.resume();
    expect(r.typesRelation).toContainEqual(expect.objectContaining({ valeur: "Entrée ↔ Contexte", ancien: true }));
    expect(r.typesRelation).toContainEqual(expect.objectContaining({ valeur: "Taxon ↔ Molécule", ancien: false }));
    expect(r.entreesSansDoi).toBeGreaterThanOrEqual(1);
    expect(r.rechercheDoi).toMatchObject({ disponible: true });
    expect(r.parStatut).toContainEqual(expect.objectContaining({ valeur: "Candidate" }));
    // Les comptes servent de filtres à la liste des énoncés : les propositions de DOI (sur les fiches) n'y sont pas.
    expect(r.parCibleType.map(t => t.valeur)).not.toContain("DOI");
    expect(r.parMethode.map(t => t.valeur)).not.toContain("openalex-titre");
  });
});
