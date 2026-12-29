/**
 * Lot R1 : les pages qui se déplient, sur la base de test peuplée de données synthétiques (noms
 * inventés, aucune note de Ted).
 *
 * Le jeu d'essai :
 *   - trois plantes, dont une masquée (P3) ; cinq molécules ;
 *   - quatre fiches de la bibliographie, dont une masquée (F4, créée par l'import, pas publiée) ;
 *   - un couple (P2, M5) rapporté par 59 fiches inventées : 60 lignes dans le volet (1 de
 *     plant_molecules, 59 de litterature_liens), pour la pagination ;
 *   - des liens bibliography_entity_links B, H et P, une citation, un lien d'axe ;
 *   - trois énoncés, un document de travail, des rapprochements « Acceptée », « Candidate »,
 *     « Rejetée ».
 *
 * Chaque cas est joué en visiteur puis en administrateur : les comptes, l'absence de P, de N et
 * des types réservés pour un visiteur, NOT_FOUND pour les fiches masquées, le poids des réponses.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";

const ID = 9_812_000;
const J = "lotr1";
export const P = (n: number) => ID + n; // plantes 1 à 3
export const M = (n: number) => ID + 100 + n; // molécules 1 à 5
export const F = (n: number) => ID + 200 + n; // fiches 1 à 4
export const X = (n: number) => ID + 300 + n; // les 59 fiches inventées
const LOT = ID + 500;
const BEL = (n: number) => ID + 600 + n;
const CITATION = ID + 700;
const AXE = ID + 710;
const AXE_LIEN = ID + 711;
const E = (n: number) => ID + 800 + n; // énoncés
const D1 = ID + 850; // document de travail
const R = (n: number) => ID + 900 + n; // rapprochements
const PLANTES = [P(0), P(99)];
const MOLECULES = [M(0), M(99)];
const FICHES = [ID + 200, ID + 499];
const DEUX_MO = 2 * 1024 * 1024;

const appel = (admin: boolean) => appRouter.createCaller(admin ? createAdminContext() : createPublicContext()) as any;
const poids = (v: unknown) => Buffer.byteLength(JSON.stringify(v));

async function nettoyer() {
  await withMysqlConnection(async conn => {
    await conn.query("DELETE FROM rapprochements_proposes WHERE id BETWEEN ? AND ?", [R(0), R(99)]);
    await conn.query("DELETE FROM enonce_entree_liens WHERE enonce_id BETWEEN ? AND ?", [E(0), E(49)]);
    await conn.query("DELETE FROM enonce_document_liens WHERE enonce_id BETWEEN ? AND ?", [E(0), E(49)]);
    await conn.query("DELETE FROM document_entree_liens WHERE document_id = ?", [D1]);
    await conn.query("DELETE FROM enonces WHERE id BETWEEN ? AND ?", [E(0), E(49)]);
    await conn.query("DELETE FROM documents_travail WHERE id = ?", [D1]);
    await conn.query("DELETE FROM entrees_notion WHERE bibliography_entry_id BETWEEN ? AND ?", FICHES);
    await conn.query("DELETE FROM litterature_liens WHERE lot_id = ?", [LOT]);
    await conn.query("DELETE FROM litterature_lots WHERE id = ?", [LOT]);
    await conn.query("DELETE FROM bibliography_entity_links WHERE id BETWEEN ? AND ?", [BEL(0), BEL(99)]);
    await conn.query("DELETE FROM bibliography_cross_citations WHERE id = ?", [CITATION]);
    await conn.query("DELETE FROM bibliography_axis_links WHERE id = ?", [AXE_LIEN]);
    await conn.query("DELETE FROM research_axes WHERE id = ?", [AXE]);
    await conn.query("DELETE FROM plant_molecules WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await conn.query("DELETE FROM plantes_masquees WHERE plant_id BETWEEN ? AND ?", PLANTES);
    await conn.query("DELETE FROM bibliography_entries WHERE id BETWEEN ? AND ?", FICHES);
    await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", MOLECULES);
    await conn.query("DELETE FROM plants WHERE id BETWEEN ? AND ?", PLANTES);
  });
}

/** Un lien de méthode A : la fiche rapporte le couple (plante, molécule). */
const COUPLE = `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id, extrait, licence, reference_wikidata)
  VALUES ('couple', ?, ?, ?, 'A', 'LOTUS', 'rapporte la présence', ?, ?, ?, ?, ?, ?, ?)`;

beforeAll(async () => {
  await nettoyer();
  await withMysqlConnection(async conn => {
    for (const n of [1, 2, 3])
      await conn.query("INSERT INTO plants (id, name, latin_name, category) VALUES (?, ?, ?, 'autre')", [P(n), `Plante ${n} ${J}`, `Planta ${J} ${n}`]);
    await conn.query("INSERT INTO plantes_masquees (plant_id, raison, origine) VALUES (?, ?, 'test')", [P(3), J]);
    for (const n of [1, 2, 3, 4, 5]) await conn.query("INSERT INTO molecules (id, name) VALUES (?, ?)", [M(n), `Molécule ${n} ${J}`]);
    const annees = [2019, 2001, 2010, 2022];
    for (const n of [1, 2, 3, 4])
      await conn.query("INSERT INTO bibliography_entries (id, entry_key, title, authors, year, journal, doi, url, abstract) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)", [
        F(n),
        `${J}-${n}`,
        `Article ${n} ${J}`,
        "Durand, A. ; Martin, B. ; Petit, C. ; Leroy, D.",
        annees[n - 1],
        `Revue ${J}`,
        `10.9999/${J}.${n}`,
        n === 1 ? "javascript:alert(1)" : `https://exemple.test/${J}/${n}`,
        `Résumé ${n} ${J}. Deuxième phrase.`,
      ]);
    for (let n = 1; n <= 59; n++)
      await conn.query("INSERT INTO bibliography_entries (id, entry_key, title, year) VALUES (?, ?, ?, ?)", [X(n), `${J}-x${n}`, `Fiche inventée ${n} ${J}`, 1990 + (n % 30)]);
    // F4 : créée par l'import des sources de Ted, pas publiée : masquée.
    await conn.query("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, publique) VALUES (?, 'Notion (Ted)', 1, 0)", [F(4)]);

    // Les couples enregistrés.
    await conn.query(
      `INSERT INTO plant_molecules (plant_id, molecule_id, source, provenance, role, notes, percentage) VALUES
         (?, ?, 'LOTUS (Wikidata)', 'L', 'majeur', 'note interne ${J}', 1.5), (?, ?, 'essai', 'P', NULL, NULL, NULL),
         (?, ?, 'essai', 'B', NULL, NULL, NULL), (?, ?, 'LOTUS (Wikidata)', 'L', NULL, NULL, NULL), (?, ?, 'essai', 'B', NULL, NULL, NULL)`,
      [P(1), M(1), P(1), M(2), P(1), M(3), P(2), M(5), P(3), M(4)]
    );

    // Les couples rapportés (méthode A).
    await conn.query("INSERT INTO litterature_lots (id, nature, etat) VALUES (?, 'test-r1', 'fini')", [LOT]);
    const rapporte = async (fiche: number, plante: number, molecule: number, statut = "automatique", extrait: string | null = null, licence: string | null = null) =>
      conn.query(COUPLE, [plante, molecule, fiche, statut, plante, molecule, LOT, extrait, licence, "Q999001"]);
    await rapporte(F(1), P(1), M(1), "validé", `Première phrase de l'extrait ${J}. Seconde phrase.`, "cc-by");
    await rapporte(F(1), P(1), M(2));
    await rapporte(F(1), P(1), M(3));
    await rapporte(F(1), P(2), M(5));
    await rapporte(F(1), P(3), M(4));
    await rapporte(F(2), P(1), M(1));
    await rapporte(F(2), P(1), M(2));
    await rapporte(F(3), P(1), M(1));
    await rapporte(F(4), P(1), M(1));
    for (let n = 1; n <= 59; n++) if (n !== 1) await rapporte(X(n), P(2), M(5));
    await rapporte(X(1), P(2), M(5), "retiré"); // un lien retiré ne compte jamais

    // Les fiches dont un article traite : B, H, P ; une citation ; un axe.
    await conn.query(
      `INSERT INTO bibliography_entity_links (id, bibliography_id, entity_type, entity_id, provenance, link_type, relevance_score, notes) VALUES
         (?, ?, 'plant', ?, 'B', 'chemical', 70, 'note du lien ${J}'), (?, ?, 'plant', ?, 'H', 'supporting', 50, NULL),
         (?, ?, 'plant', ?, 'P', 'supporting', 50, NULL), (?, ?, 'molecule', ?, 'B', 'chemical', 60, NULL), (?, ?, 'plant', ?, 'H', 'supporting', 50, NULL)`,
      [BEL(1), F(1), P(1), BEL(2), F(3), P(1), BEL(3), F(2), P(1), BEL(4), F(1), M(1), BEL(5), X(2), P(1)]
    );
    await conn.query(
      "INSERT INTO bibliography_cross_citations (id, source_id, target_doi, target_id, relation_type, data_source) VALUES (?, ?, ?, ?, 'cites', 'crossref')",
      [CITATION, F(1), `10.9999/${J}.2`, F(2)]
    );
    await conn.query("INSERT INTO research_axes (id, code, axis_code, name, short_name, emoji, description, color) VALUES (?, 'R1AX', 'R1AX', ?, 'axe', '•', 'essai', '#000')", [AXE, `Axe ${J}`]);
    await conn.query("INSERT INTO bibliography_axis_links (id, bibliography_id, axis_id) VALUES (?, ?, ?)", [AXE_LIEN, F(1), AXE]);

    // Les notes de Ted, synthétiques : trois énoncés, un document.
    await conn.query("INSERT INTO documents_travail (id, notion_id, titre, type, statut) VALUES (?, ?, ?, 'analyse', 'integre')", [D1, `${J}-d1`, `Document ${J}`]);
    const enonce = (n: number, sujet: string, objetRef: number | null, statut: string, echelle: string | null) =>
      conn.query(
        `INSERT INTO enonces (id, cle, assertion, sujet, predicat, objet, statut, methode, objet_type, objet_ref_id, echelle, justification, import_id)
         VALUES (?, ?, ?, ?, 'contient', ?, ?, 'test', ?, ?, ?, ?, 7)`,
        [E(n), `${J}-e${n}`, `Affirmation ${n} ${J}`, sujet, `Molécule 1 ${J}`, statut, objetRef ? "Molécule" : null, objetRef, echelle, n === 1 ? `Justification ${J}` : null]
      );
    await enonce(1, `Plante 1 ${J}`, M(1), "Canonique", "locale");
    // Le sujet de E1 est relié à P1 (comme l'écrit l'acceptation d'un rapprochement).
    await conn.query("UPDATE enonces SET sujet_type = 'Taxon', sujet_ref_id = ?, etiquettes = ? WHERE id = ?", [P(1), JSON.stringify(["essai", J]), E(1)]);
    await enonce(2, `  plante 1   ${J.toUpperCase()} `, null, "Candidate", "régionale");
    await enonce(3, `Autre sujet ${J}`, M(1), "À vérifier", null);
    await conn.query("INSERT INTO document_entree_liens (document_id, bibliography_entry_id) VALUES (?, ?)", [D1, F(1)]);
    await conn.query("INSERT INTO enonce_entree_liens (enonce_id, bibliography_entry_id) VALUES (?, ?), (?, ?)", [E(1), F(1), E(3), F(1)]);
    await conn.query("INSERT INTO enonce_document_liens (enonce_id, document_id) VALUES (?, ?), (?, ?)", [E(1), D1, E(2), D1]);
    const pont = (n: number, enonceId: number, statut: string) =>
      conn.query(
        `INSERT INTO rapprochements_proposes (id, objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, statut, indice)
         VALUES (?, 'enonces', ?, 'sujet', 'Taxon', ?, ?, ?, 'nom contenu', ?, 'indice ${J}')`,
        [R(n), enonceId, P(1), `${J}-c${n}`, `Plante 1 ${J}`, statut]
      );
    await pont(1, E(1), "Acceptée");
    await pont(2, E(2), "Candidate");
    await pont(3, E(3), "Rejetée");
  });
}, 60_000);

afterAll(nettoyer);

type LignePourquoi = {
  relation: string;
  sens: string;
  libelle: string;
  sigle: string;
  statut: string;
  etabli: boolean;
  preuve: { id: number; titre: string; annee: number | null; revue: string | null; doi: string | null; adresse: string } | null;
  origine: { table: string; ligne: string };
  details: Array<{ champ: string; valeur: unknown; note?: string }>;
};
type Pourquoi = {
  a: { type: string; id: number; nom: string | null; adresse: string | null };
  b: { type: string; id: number; nom: string | null; adresse: string | null };
  total: number;
  offset: number;
  nextOffset: number | null;
  parSigle: Record<string, number>;
  sigles: string[];
  lignes: LignePourquoi[];
};

const pourquoi = (admin: boolean, a: [string, number], b: [string, number], page: { offset?: number; limit?: number } = {}): Promise<Pourquoi> =>
  appel(admin).relations.pourquoi({ a: { type: a[0], id: a[1] }, b: { type: b[0], id: b[1] }, ...page });

describe("relations.pourquoi", () => {
  it("la liste blanche ne nomme que des colonnes du schéma : une colonne absente ferait une erreur 500", async () => {
    const { DETAILS_PAR_TABLE } = await import("../shared/pourquoi");
    const manquantes: string[] = [];
    await withMysqlConnection(async conn => {
      for (const [table, liste] of Object.entries(DETAILS_PAR_TABLE)) {
        const [rows] = await conn.query("SELECT COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table]);
        const colonnes = new Set((rows as Array<{ c: string }>).map(r => r.c));
        // La vue désigne une ligne par son id, sauf pour un couple plante–molécule.
        const cles = table === "plant_molecules" ? ["plant_id", "molecule_id"] : ["id"];
        for (const c of [...cles, ...liste.tous, ...liste.admin]) if (!colonnes.has(c)) manquantes.push(`${table}.${c}`);
      }
    });
    expect(manquantes).toEqual([]);
  });

  it("un couple rapporté : le couple enregistré et chaque article, le plus fort d'abord, puis le plus récent", async () => {
    const v = await pourquoi(false, ["plante", P(1)], ["molécule", M(1)]);
    expect(v.a).toMatchObject({ type: "plante", id: P(1), nom: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}` });
    expect(v.b).toMatchObject({ type: "molécule", id: M(1), nom: `Molécule 1 ${J}`, adresse: `/molecules/${M(1)}` });
    // F4 est masquée : sa ligne n'est pas montrée à un visiteur.
    expect(v.total).toBe(4);
    expect(v.lignes.map(l => [l.sigle, l.origine.table, l.preuve?.id ?? null])).toEqual([
      ["V", "litterature_liens", F(1)],
      ["L", "litterature_liens", F(3)],
      ["L", "litterature_liens", F(2)],
      ["L", "plant_molecules", null],
    ]);
    expect(v.parSigle).toEqual({ V: 1, L: 3 });
    expect(v.sigles).toEqual(["V", "L"]);
    const premiere = v.lignes[0];
    expect(premiere).toMatchObject({ relation: "contient", sens: "sortant", libelle: "Molécules qu'elle contient", statut: "validé", etabli: true });
    expect(premiere.preuve).toEqual({ id: F(1), titre: `Article 1 ${J}`, annee: 2019, revue: `Revue ${J}`, doi: `10.9999/${J}.1`, adresse: `/articles/${F(1)}` });
    // Les détails « pour tous » d'un lien de littérature : l'extrait réduit à une phrase.
    const details = Object.fromEntries(premiere.details.map(d => [d.champ, d.valeur]));
    expect(details).toMatchObject({ methode: "A", source: "LOTUS", relation: "rapporte la présence", reference_wikidata: "Q999001", statut: "validé" });
    expect(details.extrait).toBe(`Première phrase de l'extrait ${J}.`);
    expect(details).not.toHaveProperty("lot_id");
    // Le couple enregistré : rôle et teneur, jamais la note interne pour un visiteur.
    const couple = v.lignes.find(l => l.origine.table === "plant_molecules")!;
    expect(couple.origine.ligne).toBe(`${P(1)}-${M(1)}`);
    expect(Object.fromEntries(couple.details.map(d => [d.champ, d.valeur]))).toMatchObject({ role: "majeur", source: "LOTUS (Wikidata)" });
    expect(JSON.stringify(v)).not.toContain(`note interne ${J}`);
  });

  it("l'administration voit la fiche masquée, le lien proposé et les détails réservés", async () => {
    const v = await pourquoi(true, ["plante", P(1)], ["molécule", M(1)]);
    expect(v.total).toBe(5);
    expect(v.lignes.map(l => l.preuve?.id ?? null)).toContain(F(4));
    const couple = v.lignes.find(l => l.origine.table === "plant_molecules")!;
    expect(couple.details.map(d => d.champ)).toContain("notes");
    expect(v.lignes.find(l => l.preuve?.id === F(1))!.details.map(d => d.champ)).toContain("lot_id");
    const propose = await pourquoi(true, ["plante", P(1)], ["molécule", M(2)]);
    expect(propose.lignes.find(l => l.origine.table === "plant_molecules")).toMatchObject({ sigle: "P", statut: "proposé", etabli: false });
    const visiteur = await pourquoi(false, ["plante", P(1)], ["molécule", M(2)]);
    expect(visiteur.lignes.map(l => l.sigle)).toEqual(["L", "L"]);
    expect(JSON.stringify(visiteur)).not.toMatch(/"sigle":"P"/);
  });

  it("dans l'autre sens : la molécule vers la plante, lien entrant", async () => {
    const v = await pourquoi(false, ["molécule", M(1)], ["plante", P(1)]);
    expect(v.total).toBe(4);
    expect(v.lignes.every(l => l.sens === "entrant" && l.libelle === "Plantes qui la contiennent")).toBe(true);
  });

  it("60 lignes pour un couple, par pages de 50 ; 100 au plus par appel", async () => {
    const premiere = await pourquoi(false, ["plante", P(2)], ["molécule", M(5)]);
    expect(premiere.total).toBe(60);
    expect(premiere.lignes).toHaveLength(50);
    expect(premiere.nextOffset).toBe(50);
    const suite = await pourquoi(false, ["plante", P(2)], ["molécule", M(5)], { offset: 50 });
    expect(suite.lignes).toHaveLength(10);
    expect(suite.nextOffset).toBeNull();
    const ids = [...premiere.lignes, ...suite.lignes].map(l => `${l.origine.table}:${l.origine.ligne}`);
    expect(new Set(ids).size).toBe(60);
    await expect(pourquoi(false, ["plante", P(2)], ["molécule", M(5)], { limit: 101 })).rejects.toThrow();
    expect(poids(await pourquoi(true, ["plante", P(2)], ["molécule", M(5)], { limit: 100 }))).toBeLessThan(DEUX_MO);
  });

  it("un article et la fiche dont il traite : le lien B, ses détails pour tous, sa note pour l'administration", async () => {
    const v = await pourquoi(false, ["article", F(1)], ["plante", P(1)]);
    expect(v.lignes.map(l => [l.relation, l.sens, l.libelle, l.sigle, l.origine.table])).toEqual([
      ["traite_de", "sortant", "Plantes dont il traite", "B", "bibliography_entity_links"],
    ]);
    expect(Object.fromEntries(v.lignes[0].details.map(d => [d.champ, d.valeur]))).toEqual({ link_type: "chemical", relevance_score: 70 });
    const a = await pourquoi(true, ["article", F(1)], ["plante", P(1)]);
    expect(a.lignes[0].details.map(d => d.champ)).toEqual(expect.arrayContaining(["notes", "created_at"]));
    const cite = await pourquoi(false, ["article", F(2)], ["article", F(1)]);
    expect(cite.lignes.map(l => [l.relation, l.sens, l.origine.table])).toEqual([["cite", "entrant", "bibliography_cross_citations"]]);
  });

  it("un visiteur : NOT_FOUND pour une plante masquée, une fiche masquée ou un type réservé, de part ou d'autre", async () => {
    for (const [a, b] of [
      [["plante", P(3)], ["molécule", M(4)]],
      [["molécule", M(4)], ["plante", P(3)]],
      [["article", F(4)], ["plante", P(1)]],
      [["plante", P(1)], ["article", F(4)]],
      [["énoncé", E(1)], ["plante", P(1)]],
      [["plante", P(1)], ["énoncé", E(1)]],
      [["document", D1], ["article", F(1)]],
    ] as Array<[[string, number], [string, number]]>) {
      await expect(pourquoi(false, a, b), `${a} ${b}`).rejects.toMatchObject({ code: "NOT_FOUND" });
    }
  });

  it("l'administration : l'énoncé et son pont, avec les détails du rapprochement", async () => {
    const v = await pourquoi(true, ["énoncé", E(1)], ["plante", P(1)]);
    expect(v.a.nom).toBe(`Affirmation 1 ${J}`);
    expect(v.lignes).toHaveLength(1);
    expect(v.lignes[0]).toMatchObject({ relation: "porte_sur", sigle: "V", origine: { table: "rapprochements_proposes", ligne: String(R(1)) } });
    expect(Object.fromEntries(v.lignes[0].details.map(d => [d.champ, d.valeur]))).toMatchObject({ champ: "sujet", methode: "nom contenu", statut: "Acceptée" });
    const candidate = await pourquoi(true, ["plante", P(1)], ["énoncé", E(2)]);
    expect(candidate.lignes.map(l => [l.sigle, l.etabli, l.sens])).toEqual([["P", false, "entrant"]]);
    // Un pont rejeté n'est pas un lien de la vue.
    expect((await pourquoi(true, ["énoncé", E(3)], ["plante", P(1)])).total).toBe(0);
  });
});

type Carte = {
  enonce: Record<string, unknown>;
  sujetLie: { type: string; id: number; nom: string | null; adresse: string | null } | null;
  objetLie: { type: string; id: number; nom: string | null; adresse: string | null } | null;
  articles: Array<{ id: number; titre: string; annee: number | null; adresse: string; masquee: boolean }>;
  documents: Array<{ id: number; titre: string; type: string | null; statut: string; adresse: string }>;
  ponts: Array<{ id: number; champ: string; cibleType: string; cibleId: number | null; cibleLibelle: string | null; methode: string; statut: string; sigle: string | null; adresse: string | null }>;
  voisins: {
    provenance: string;
    memeSujet: { total: number; enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; affirmation: string }> };
    memeObjet: { total: number; enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; affirmation: string }> };
  };
};

describe("sourcesTed.enonces.carte", () => {
  const carte = (admin: boolean, id: number): Promise<Carte> => appel(admin).sourcesTed.enonces.carte({ id });

  it("un visiteur n'y a pas accès", async () => {
    await expect(carte(false, E(1))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("l'énoncé : toutes ses colonnes sauf import_id", async () => {
    const c = await carte(true, E(1));
    const colonnes = await withMysqlConnection(async conn => {
      const [rows] = await conn.query("SHOW COLUMNS FROM enonces");
      return (rows as Array<{ Field: string }>).map(r => r.Field);
    });
    const attendus = colonnes.filter(x => x !== "import_id").map(x => x.replace(/_([a-z])/g, (_m, l: string) => l.toUpperCase()));
    expect(Object.keys(c.enonce).sort()).toEqual(attendus.sort());
    expect(c.enonce).toMatchObject({ id: E(1), cle: `${J}-e1`, assertion: `Affirmation 1 ${J}`, statut: "Canonique", echelle: "locale", justification: `Justification ${J}` });
    expect(c.enonce.etiquettes).toEqual(["essai", J]);
    expect(JSON.stringify(c)).not.toContain('"importId"');
  });

  it("le sujet et l'objet reliés mènent à leur fiche", async () => {
    const c = await carte(true, E(1));
    expect(c.sujetLie).toEqual({ type: "plante", id: P(1), nom: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}` });
    expect(c.objetLie).toEqual({ type: "molécule", id: M(1), nom: `Molécule 1 ${J}`, adresse: `/molecules/${M(1)}` });
    expect((await carte(true, E(2))).objetLie).toBeNull();
  });

  it("ses appuis : articles et documents, avec leur adresse", async () => {
    const c = await carte(true, E(1));
    expect(c.articles).toEqual([{ id: F(1), titre: `Article 1 ${J}`, annee: 2019, adresse: `/articles/${F(1)}`, masquee: false }]);
    expect(c.documents).toEqual([{ id: D1, titre: `Document ${J}`, type: "analyse", statut: "integre", adresse: `/admin/sources/documents?id=${D1}` }]);
  });

  it("ses ponts : V pour « Acceptée », P pour « Candidate », ni sigle ni lien pour « Rejetée »", async () => {
    expect((await carte(true, E(1))).ponts).toEqual([
      { id: R(1), champ: "sujet", cibleType: "Taxon", cibleId: P(1), cibleLibelle: `Plante 1 ${J}`, methode: "nom contenu", statut: "Acceptée", sigle: "V", adresse: `/plantes/${P(1)}`, fiche: { type: "plante", nature: null, typeDeMatiere: null } },
    ]);
    expect((await carte(true, E(2))).ponts.map(p => [p.statut, p.sigle])).toEqual([["Candidate", "P"]]);
    expect((await carte(true, E(3))).ponts.map(p => [p.statut, p.sigle, p.adresse])).toEqual([["Rejetée", null, null]]);
  });

  it("ses voisins, calculés (D) : même sujet écrit, même objet relié", async () => {
    const c = await carte(true, E(1));
    expect(c.voisins.provenance).toBe("D");
    expect(c.voisins.memeSujet).toEqual({ total: 1, enonces: [{ id: E(2), cle: `${J}-e2`, statut: "Candidate", echelle: "régionale", affirmation: `Affirmation 2 ${J}` }] });
    expect(c.voisins.memeObjet.total).toBe(1);
    expect(c.voisins.memeObjet.enonces.map(e => e.id)).toEqual([E(3)]);
    // E2 n'a pas d'objet relié : aucun voisin par l'objet.
    expect((await carte(true, E(2))).voisins.memeObjet).toEqual({ total: 0, enonces: [] });
  });

  it("un énoncé qui n'existe pas : NOT_FOUND", async () => {
    await expect(carte(true, E(40))).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

type GroupeDePlante = {
  plante: { id: number; nom: string; nomLatin: string | null; adresse: string; ancre: string };
  total: number;
  molecules: Array<{ id: number; nom: string; adresse: string; sigle: string }>;
};
type PageArticle = {
  fiche: {
    id: number;
    type: string | null;
    titre: string;
    auteurs: string | null;
    annee: number | null;
    revue: string | null;
    doi: string | null;
    adresse: string | null;
    wikidataQid: string | null;
    resume: string | null;
    extrait: string | null;
    licence: string | null;
    masquee?: boolean;
    adresseAdmin?: string;
  };
  apporte: {
    couples: number;
    plantes: number;
    traite: Array<{ type: string; sigle: string; nombre: number }>;
    axes: number;
    citations: { cite: number; citePar: number };
  };
  aucunLien: boolean;
  composition: { total: number; offset: number; nextOffset: number | null; groupes: GroupeDePlante[] };
  axes: Array<{ id: number; code: string; nom: string; adresse: string }>;
  autres: { provenance: string; total: number; articles: Array<{ id: number; titre: string; annee: number | null; revue: string | null; adresse: string; communs: number }> };
};

describe("articles.page", () => {
  const page = (admin: boolean, id: number, suite: { offset?: number; limit?: number } = {}): Promise<PageArticle> =>
    appel(admin).articles.page({ id, ...suite });

  it("la fiche : métadonnées, adresse http(s) seulement, résumé et extrait sous licence libre", async () => {
    const v = await page(false, F(1));
    expect(v.fiche).toMatchObject({
      id: F(1),
      titre: `Article 1 ${J}`,
      auteurs: "Durand, A. ; Martin, B. ; Petit, C. ; Leroy, D.",
      annee: 2019,
      revue: `Revue ${J}`,
      doi: `10.9999/${J}.1`,
      adresse: null, // « javascript: » n'est pas une adresse
      resume: `Résumé 1 ${J}. Deuxième phrase.`,
      extrait: `Première phrase de l'extrait ${J}.`,
      licence: "cc-by",
    });
    expect(v.fiche).not.toHaveProperty("masquee");
    expect(v.fiche).not.toHaveProperty("adresseAdmin");
    // Sans licence libre sur un de ses liens : ni résumé ni extrait.
    const f2 = await page(false, F(2));
    expect(f2.fiche).toMatchObject({ adresse: `https://exemple.test/${J}/2`, resume: null, extrait: null, licence: null });
  });

  it("ce qu'il apporte : couples, plantes, fiches dont il traite par type et par sigle, axes, citations", async () => {
    const v = await page(false, F(1));
    // P3 est masquée : son couple n'est ni montré ni compté pour un visiteur.
    expect(v.apporte).toEqual({
      couples: 4,
      plantes: 2,
      traite: [
        { type: "plante", sigle: "B", nombre: 1 },
        { type: "molécule", sigle: "B", nombre: 1 },
      ],
      axes: 1,
      citations: { cite: 1, citePar: 0 },
    });
    expect(v.aucunLien).toBe(false);
    const a = await page(true, F(1));
    expect(a.apporte).toMatchObject({ couples: 5, plantes: 3 });
    // F2 : un lien P vers P1, montré à l'administration seulement ; F1 le cite.
    expect((await page(false, F(2))).apporte).toMatchObject({ traite: [], citations: { cite: 0, citePar: 1 } });
    expect((await page(true, F(2))).apporte.traite).toEqual([{ type: "plante", sigle: "P", nombre: 1 }]);
  });

  it("la composition rapportée, groupée par plante : le plus de couples d'abord, V si validé", async () => {
    const v = await page(false, F(1));
    expect(v.composition.total).toBe(4);
    expect(v.composition.nextOffset).toBeNull();
    expect(v.composition.groupes.map(g => [g.plante.id, g.total, g.molecules.map(m => [m.id, m.sigle])])).toEqual([
      [P(1), 3, [[M(1), "V"], [M(2), "L"], [M(3), "L"]]],
      [P(2), 1, [[M(5), "L"]]],
    ]);
    expect(v.composition.groupes[0].plante).toEqual({ id: P(1), nom: `Plante 1 ${J}`, nomLatin: `Planta ${J} 1`, adresse: `/plantes/${P(1)}`, ancre: `plante-${P(1)}` });
    expect(JSON.stringify(v)).not.toContain(`Plante 3 ${J}`);
    const a = await page(true, F(1));
    expect(a.composition.groupes.map(g => g.plante.id)).toEqual([P(1), P(2), P(3)]);
  });

  it("la composition se lit par pages, la suite reprend où elle s'arrête", async () => {
    const p1 = await page(true, F(1), { limit: 2 });
    expect(p1.composition).toMatchObject({ total: 5, offset: 0, nextOffset: 2 });
    expect(p1.composition.groupes.map(g => [g.plante.id, g.molecules.length])).toEqual([[P(1), 2]]);
    const p2 = await page(true, F(1), { offset: 2, limit: 2 });
    expect(p2.composition.groupes.map(g => [g.plante.id, g.molecules.map(m => m.id)])).toEqual([
      [P(1), [M(3)]],
      [P(2), [M(5)]],
    ]);
    expect((await page(true, F(1), { offset: 4, limit: 2 })).composition.nextOffset).toBeNull();
    await expect(page(false, F(1), { limit: 501 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("ses axes", async () => {
    expect((await page(false, F(1))).axes).toEqual([{ id: AXE, code: "R1AX", nom: `Axe ${J}`, adresse: "/axes-recherche/R1AX" }]);
  });

  it("les autres articles qui rapportent les mêmes couples : calculés (D), 10 au plus, fiches masquées écartées", async () => {
    const f2 = await page(false, F(2));
    expect(f2.autres.provenance).toBe("D");
    expect(f2.autres.total).toBe(2);
    expect(f2.autres.articles.map(x => [x.id, x.communs])).toEqual([
      [F(1), 2],
      [F(3), 1],
    ]);
    expect(f2.autres.articles[0]).toMatchObject({ titre: `Article 1 ${J}`, annee: 2019, adresse: `/articles/${F(1)}` });
    // L'administration voit F4 (masquée), plus récente que F3.
    expect((await page(true, F(2))).autres.articles.map(x => x.id)).toEqual([F(1), F(4), F(3)]);
    // F1 partage P2–M5 avec 58 fiches inventées (X1 : lien retiré, jamais compté).
    const f1 = await page(false, F(1));
    expect(f1.autres.total).toBe(60);
    expect(f1.autres.articles).toHaveLength(10);
    expect(f1.autres.articles[0]).toMatchObject({ id: F(2), communs: 2 });
    expect(f1.autres.articles.map(x => x.id)).not.toContain(X(1));
    expect((await page(true, F(1))).autres.total).toBe(61);
  });

  it("une fiche sans aucun lien", async () => {
    const v = await page(false, X(1));
    expect(v.aucunLien).toBe(true);
    expect(v.composition.total).toBe(0);
    expect(v.fiche.titre).toBe(`Fiche inventée 1 ${J}`);
  });

  it("une fiche masquée : NOT_FOUND pour un visiteur ; l'administration la voit, marquée, avec le lien de sa fiche", async () => {
    await expect(page(false, F(4))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(page(false, ID + 499)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const a = await page(true, F(4));
    expect(a.fiche).toMatchObject({ masquee: true, adresseAdmin: `/admin/sources/entrees/${F(4)}` });
    expect((await page(true, F(1))).fiche).toMatchObject({ masquee: false, adresseAdmin: `/admin/sources/entrees/${F(1)}` });
  });

  it("« Liens et provenance » d'un article : NOT_FOUND pour une fiche masquée, ses groupes sinon", async () => {
    await expect(appel(false).relations.voisins({ type: "article", id: F(4) })).rejects.toMatchObject({ code: "NOT_FOUND" });
    const v = await appel(false).relations.voisins({ type: "article", id: F(1) });
    expect(v.groupes.map((g: { libelle: string }) => g.libelle)).toEqual(expect.arrayContaining(["Plantes dont il traite", "Molécules dont il traite"]));
  });

  it("le poids : moins de 2 Mo", async () => {
    expect(poids(await page(true, F(1)))).toBeLessThan(DEUX_MO);
  });
});

type Passage = {
  documents: Array<{ id: number; titre: string; type: string | null; statut: string; adresse: string }>;
  enonces: Array<{
    id: number;
    cle: string;
    statut: string;
    echelle: string | null;
    affirmation: string;
    par: Array<{ par: "article" } | { par: "document"; id: number; titre: string }>;
    ponts: Array<{ sigle: string; champ: string; cibleType: string; cibleId: number | null; cibleLibelle: string | null; adresse: string | null }>;
  }>;
  fiches: Array<{ type: string; id: number; libelle: string | null; adresse: string | null; sigle: string }>;
  resteARelier: number[];
};

describe("sourcesTed.entrees.passage", () => {
  const passage = (admin: boolean, id: number): Promise<Passage> => appel(admin).sourcesTed.entrees.passage({ id });

  it("un visiteur n'y a pas accès", async () => {
    await expect(passage(false, F(1))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("l'article → ses documents → ses énoncés (directs ou par un document) → les fiches du site", async () => {
    const p = await passage(true, F(1));
    expect(p.documents).toEqual([{ id: D1, titre: `Document ${J}`, type: "analyse", statut: "integre", adresse: `/admin/sources/documents?id=${D1}` }]);
    expect(p.enonces.map(e => [e.cle, e.par])).toEqual([
      [`${J}-e1`, [{ par: "article" }, { par: "document", id: D1, titre: `Document ${J}` }]],
      [`${J}-e2`, [{ par: "document", id: D1, titre: `Document ${J}` }]],
      [`${J}-e3`, [{ par: "article" }]],
    ]);
    const e1 = p.enonces[0];
    expect(e1).toMatchObject({ id: E(1), statut: "Canonique", echelle: "locale", affirmation: `Affirmation 1 ${J}` });
    expect(e1.ponts).toEqual([{ sigle: "V", champ: "sujet", cibleType: "Taxon", cibleId: P(1), cibleLibelle: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}` }]);
    expect(p.enonces[1].ponts.map(x => x.sigle)).toEqual(["P"]);
    // Un pont rejeté n'est pas un pont.
    expect(p.enonces[2].ponts).toEqual([]);
    expect(p.fiches).toEqual([{ type: "plante", id: P(1), libelle: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}`, sigle: "V" }]);
    // Ce qui reste à relier : les énoncés sans aucun pont accepté.
    expect(p.resteARelier).toEqual([E(2), E(3)]);
  });

  it("une fiche sans notes de Ted : tout est vide", async () => {
    expect(await passage(true, F(2))).toEqual({ documents: [], enonces: [], fiches: [], resteARelier: [] });
  });
});

type Apports = {
  page: number;
  parPage: number;
  total: number;
  comptes: { apporte: number; traite: number; herite: number };
  articles: Array<{
    id: number;
    titre: string;
    auteurs: string | null;
    annee: number | null;
    revue: string | null;
    adresse: string;
    bloc: "apporte" | "traite" | "herite";
    rapporte: { nombre: number; sigle: string; entites: Array<{ id: number; nom: string; adresse: string }>; autres: number; adresseSuite: string } | null;
    traite: { sigle: string } | null;
  }>;
};

describe("litterature.apports", () => {
  const apports = (admin: boolean, type: "plante" | "molecule", id: number, page = 1): Promise<Apports> => appel(admin).litterature.apports({ type, id, page });

  it("une plante : les articles qui rapportent, puis ceux qui en traitent, puis les hérités ; ni P ni fiche masquée", async () => {
    const v = await apports(false, "plante", P(1));
    expect(v.articles.map(x => [x.id, x.bloc, x.rapporte?.nombre ?? null, x.rapporte?.sigle ?? null, x.traite?.sigle ?? null])).toEqual([
      [F(1), "apporte", 3, "V", "B"],
      [F(2), "apporte", 2, "L", null], // son lien P n'est montré à personne ici
      [F(3), "apporte", 1, "L", "H"],
      [X(2), "herite", null, null, "H"],
    ]);
    expect(v).toMatchObject({ page: 1, parPage: 20, total: 4, comptes: { apporte: 3, traite: 0, herite: 1 } });
    const f1 = v.articles[0];
    expect(f1).toMatchObject({ titre: `Article 1 ${J}`, auteurs: "Durand, A., Martin, B., Petit, C. et al.", annee: 2019, revue: `Revue ${J}`, adresse: `/articles/${F(1)}` });
    expect(f1.rapporte).toEqual({
      nombre: 3,
      sigle: "V",
      entites: [1, 2, 3].map(n => ({ id: M(n), nom: `Molécule ${n} ${J}`, adresse: `/molecules/${M(n)}` })),
      autres: 0,
      adresseSuite: `/articles/${F(1)}#plante-${P(1)}`,
    });
    // L'administration voit F4 (masquée, 2022), avant F3 (2010) à nombre égal.
    const a = await apports(true, "plante", P(1));
    expect(a.articles.map(x => x.id)).toEqual([F(1), F(2), F(4), F(3), X(2)]);
  });

  it("une molécule : à nombre égal, le plus récent d'abord ; une plante masquée n'est ni montrée ni comptée", async () => {
    const v = await apports(false, "molecule", M(1));
    expect(v.articles.map(x => [x.id, x.rapporte?.sigle, x.traite?.sigle ?? null])).toEqual([
      [F(1), "V", "B"],
      [F(3), "L", null],
      [F(2), "L", null],
    ]);
    expect(v.articles[0].rapporte).toMatchObject({ entites: [{ id: P(1), nom: `Plante 1 ${J}`, adresse: `/plantes/${P(1)}` }], adresseSuite: `/articles/${F(1)}` });
    expect((await apports(false, "molecule", M(4))).total).toBe(0);
    expect((await apports(true, "molecule", M(4))).articles.map(x => x.id)).toEqual([F(1)]);
  });

  it("20 articles par page", async () => {
    const p1 = await apports(false, "molecule", M(5));
    expect(p1.total).toBe(59);
    expect(p1.articles).toHaveLength(20);
    expect(p1.articles[0].id).toBe(F(1));
    const p3 = await apports(false, "molecule", M(5), 3);
    expect(p3.articles).toHaveLength(19);
    const tous = [...p1.articles, ...(await apports(false, "molecule", M(5), 2)).articles, ...p3.articles].map(x => x.id);
    expect(new Set(tous).size).toBe(59);
    expect(tous).not.toContain(X(1));
  });

  it("une plante masquée : NOT_FOUND pour un visiteur", async () => {
    await expect(apports(false, "plante", P(3))).rejects.toMatchObject({ code: "NOT_FOUND" });
    expect((await apports(true, "plante", P(3))).articles.map(x => x.id)).toEqual([F(1)]);
  });

  it("le poids : moins de 2 Mo", async () => {
    expect(poids(await apports(true, "molecule", M(5)))).toBeLessThan(DEUX_MO);
  });
});

type ParFiche = {
  articles: Array<{
    id: number;
    titre: string;
    annee: number | null;
    adresse: string;
    masquee: boolean;
    enonces: Array<{ id: number; cle: string; statut: string; echelle: string | null; sigle: string; par: Array<{ par: string; id?: number }> }>;
  }>;
};

describe("sourcesTed.enonces.parFiche", () => {
  const parFiche = (admin: boolean, type: "plante" | "molecule", id: number): Promise<ParFiche> => appel(admin).sourcesTed.enonces.parFiche({ type, id });

  it("un visiteur n'y a pas accès", async () => {
    await expect(parFiche(false, "plante", P(1))).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("les articles atteints par les énoncés de Ted qui portent sur la fiche : V accepté, P candidat, rien pour un rejeté", async () => {
    const r = await parFiche(true, "plante", P(1));
    expect(r.articles.map(x => [x.id, x.masquee, x.adresse])).toEqual([[F(1), false, `/articles/${F(1)}`]]);
    expect(r.articles[0].enonces.map(e => [e.cle, e.sigle, e.statut, e.echelle, e.par.map(p => p.par)])).toEqual([
      [`${J}-e1`, "V", "Canonique", "locale", ["article", "document"]],
      [`${J}-e2`, "P", "Candidate", "régionale", ["document"]],
    ]);
    // Aucun pont vers une molécule.
    expect((await parFiche(true, "molecule", M(1))).articles).toEqual([]);
  });
});
