/**
 * Lot L2, suite (décision de Ted, 11.12) : une fiche de la bibliographie créée
 * par l'import des sources de Ted reste masquée jusqu'à ce qu'il la publie.
 *
 * Sur la base de test, une fiche au titre et au DOI uniques est reliée à tout
 * ce que la base de test numérote 1 (molécule, plante, terroir, axe, citation,
 * fil narratif) ; puis :
 *
 *   - avant qu'elle soit masquée, le harnais du test de fumée (chaque
 *     procédure publique de lecture, sans session) la trouve : le test sait
 *     la voir ;
 *   - masquée (entrees_notion.creee_par_import = 1, publique = 0), aucune
 *     réponse publique ne la contient, et les comptes publics ne la comptent
 *     plus ;
 *   - publiée, elle revient dans la liste et dans son détail ;
 *   - l'administration la voit toujours, avec la mention « masquée » ;
 *   - une fiche seulement reliée (creee_par_import = 0) n'est jamais masquée ;
 *   - sans la table entrees_notion (migration pas encore appliquée), les
 *     lectures publiques répondent normalement.
 *
 * Lancement : DATABASE_URL=mysql://…/perfumum_test pnpm test:smoke
 */
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { NETWORK_CUT, callProcedure, createPublicContext, publicQueries } from "./test-support/appel-procedures";

const JETON = "l2masque-7f3c9";
const TITRE = `Fiche masquée ${JETON}`;
const DOI = `10.5555/${JETON}`;
const CLE = `notion-ted-${JETON}`;
const RELIEE = `l2reliee-4b1d2`;

let ficheId = 0;
let relieeId = 0;

const publique = () => appRouter.createCaller(createPublicContext());
const admin = () =>
  appRouter.createCaller({
    ...createPublicContext(),
    user: { id: 1, openId: "fiches-masquees-admin", name: "Admin", role: "admin" } as TrpcContext["user"],
  });

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, unknown>>;
  });
}

async function nettoyer() {
  const ids = (await sql("SELECT id FROM bibliography_entries WHERE entry_key IN (?, ?)", [CLE, `cle-${RELIEE}`])).map(r => Number(r.id));
  if (!ids.length) return;
  await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [ids]);
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle IN (?, ?)", [CLE, `cle-${RELIEE}`]);
  await sql("DELETE FROM bibliography_entity_links WHERE bibliography_id IN (?)", [ids]);
  await sql("DELETE FROM bibliography_axis_links WHERE bibliography_id IN (?)", [ids]);
  await sql("DELETE FROM reference_citations WHERE citing_id IN (?) OR cited_id IN (?)", [ids, ids]);
  await sql("DELETE FROM story_elements WHERE entity_type = 'reference' AND entity_id IN (?)", [ids]);
  await sql("DELETE FROM bibliography_cross_citations WHERE source_id IN (?) OR target_id IN (?)", [ids, ids]);
  // Lot L3 : le lien de littérature qui mène à la fiche, et son lot.
  await sql("DELETE FROM litterature_liens WHERE bibliography_entry_id IN (?)", [ids]);
  await sql("DELETE FROM litterature_lots WHERE note = ?", [JETON]);
  await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [ids]);
}

/** Les procédures publiques dont la réponse contient le jeton. */
async function quiLaMontre(): Promise<string[]> {
  const montrent: string[] = [];
  for (const nom of publicQueries()) {
    const r = await callProcedure(nom);
    if (r.kind === "ok" && JSON.stringify(r.output ?? null).includes(JETON)) montrent.push(nom);
  }
  // Les appels qu'un argument minimal ne fait pas : la fiche elle-même.
  const p = publique();
  const directs: Array<[string, () => Promise<unknown>]> = [
    ["bibliography.getById(fiche)", () => p.bibliography.getById(ficheId)],
    ["bibliography.getByKey(fiche)", () => p.bibliography.getByKey(CLE)],
    ["bibliography.exportChicago(fiche)", () => p.bibliography.exportChicago(ficheId)],
    ["bibliography.exportBibTeX([fiche])", () => p.bibliography.exportBibTeX([ficheId])],
    ["bibliography.list(search)", () => p.bibliography.list({ search: JETON })],
    ["bibliography.list(année)", () => p.bibliography.list({ year: 1789 })],
    ["timeline.getByYear(année)", () => p.timeline.getByYear(1789)],
    ["referenceCitations.getCitationsOf(1)", () => p.referenceCitations.getCitationsOf(1)],
    ["referenceCitations.getCitedBy(1)", () => p.referenceCitations.getCitedBy(1)],
  ];
  const slug = (await sql("SELECT slug FROM storylines WHERE id = 1"))[0]?.slug as string | undefined;
  if (slug) {
    directs.push(["storylines.getBySlug(1)", () => p.storylines.getBySlug({ slug })]);
    directs.push(["storylines.getElementsWithImages(1)", () => p.storylines.getElementsWithImages({ storylineSlug: slug })]);
  }
  directs.push(
    ["crossref.getCitationNetwork(1)", () => p.crossref.getCitationNetwork({ bibliographyEntryId: 1, depth: 2, limit: 100 })],
    ["crossref.getCitationNetwork(fiche)", () => p.crossref.getCitationNetwork({ bibliographyEntryId: ficheId, depth: 1, limit: 100 })],
    ["litterature.parEntite(plante 1)", () => p.litterature.parEntite({ type: "plante", id: 1, section: "reperes", page: 1 })],
    // Lot R1 : la page de la fiche, ce qu'elle apporte aux fiches plante et molécule, le volet
    // « pourquoi ce lien ? » du couple qu'elle rapporte, ses voisins.
    ["articles.page(fiche)", () => p.articles.page({ id: ficheId })],
    ["litterature.apports(plante 1)", () => p.litterature.apports({ type: "plante", id: 1, page: 1 })],
    ["litterature.apports(molécule 1)", () => p.litterature.apports({ type: "molecule", id: 1, page: 1 })],
    ["relations.pourquoi(plante 1, molécule 1)", () => p.relations.pourquoi({ a: { type: "plante", id: 1 }, b: { type: "molécule", id: 1 }, limit: 100 })],
    ["relations.pourquoi(fiche, plante 1)", () => p.relations.pourquoi({ a: { type: "article", id: ficheId }, b: { type: "plante", id: 1 } })],
    ["relations.voisins(fiche)", () => p.relations.voisins({ type: "article", id: ficheId })],
    // Lot R4 : la fiche est un témoin du portrait de la plante 1 (le couple qu'elle rapporte).
    ["figures.portrait(plante 1)", () => p.figures.portrait({ type: "plante", id: 1 })],
  );
  for (const [nom, appel] of directs) {
    try {
      if (JSON.stringify((await appel()) ?? null).includes(JETON)) montrent.push(nom);
    } catch {
      // Une procédure qui refuse l'argument ne montre rien.
    }
  }
  return montrent;
}

async function comptes() {
  const p = publique();
  const stats = (await p.bibliography.getStats()) as { total?: number };
  const liste = (await p.bibliography.list({})) as { total: number };
  return { stats: Number(stats.total ?? 0), liste: Number(liste.total) };
}

beforeAll(async () => {
  vi.stubGlobal("fetch", async () => {
    throw new Error(NETWORK_CUT);
  });
  await nettoyer();
  await sql(
    `INSERT INTO bibliography_entries (entry_key, entry_type, title, authors, year, doi, linked_molecule_ids, linked_plant_ids, linked_recette_ids)
     VALUES (?, 'article', ?, ?, 1789, ?, '[1]', '[1]', '[1]')`,
    [CLE, TITRE, `Autrice ${JETON}`, DOI]
  );
  ficheId = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [CLE]))[0].id);
  for (const type of ["molecule", "plant", "terroir", "region", "civilization"]) {
    await sql("INSERT INTO bibliography_entity_links (bibliography_id, entity_type, entity_id) VALUES (?, ?, 1)", [ficheId, type]);
  }
  await sql("INSERT INTO bibliography_axis_links (bibliography_id, axis_id) VALUES (?, 1)", [ficheId]);
  // Lot L3 : un article repéré automatiquement sur la plante 1 (section « Littérature »).
  await sql("INSERT INTO litterature_lots (nature, etat, note) VALUES ('candidats', 'fini', ?)", [JETON]);
  const lotL3 = Number((await sql("SELECT id FROM litterature_lots WHERE note = ?", [JETON]))[0].id);
  await sql(
    "INSERT INTO litterature_liens (entite_type, entite_id, bibliography_entry_id, methode, source, relation, statut, extrait, lot_id) VALUES ('plante', 1, ?, 'B', 'OpenAlex', 'mentionne', 'automatique', ?, ?)",
    [ficheId, `Phrase ${JETON}.`, lotL3]
  );
  // Lot R1 : un couple rapporté (méthode A) par la fiche, plante 1 – molécule 1.
  await sql(
    `INSERT INTO litterature_liens (entite_type, entite_id, entite_id2, bibliography_entry_id, methode, source, relation, statut, plant_id, molecule_id, lot_id)
     VALUES ('couple', 1, 1, ?, 'A', 'LOTUS', 'rapporte la présence', 'automatique', 1, 1, ?)`,
    [ficheId, lotL3]
  );
  await sql("INSERT INTO reference_citations (citing_id, cited_id) VALUES (?, 1), (1, ?)", [ficheId, ficheId]);
  await sql("INSERT INTO story_elements (storyline_id, entity_type, entity_id, image_url) VALUES (1, 'reference', ?, ?)", [
    ficheId,
    `/files/${JETON}.jpg`,
  ]);
  await sql(
    `INSERT INTO bibliography_cross_citations (source_id, target_doi, target_id, target_title, cited_by_count)
     VALUES (1, ?, ?, ?, 999999), (?, ?, 1, NULL, 0)`,
    [DOI, ficheId, TITRE, ficheId, `10.5555/cible-${JETON}`]
  );

  // Une fiche existante, seulement reliée par l'import : jamais masquée.
  await sql("INSERT INTO bibliography_entries (entry_key, entry_type, title, doi) VALUES (?, 'article', ?, ?)", [
    `cle-${RELIEE}`,
    `Fiche reliée ${RELIEE}`,
    `10.5555/${RELIEE}`,
  ]);
  relieeId = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [`cle-${RELIEE}`]))[0].id);
  await sql("INSERT INTO entrees_notion (bibliography_entry_id, methode, creee_par_import, rapprochee_par) VALUES (?, 'Notion (Ted)', 0, 'doi')", [relieeId]);
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await nettoyer();
});

describe("une fiche créée par l'import reste masquée jusqu'à sa publication", () => {
  let avant: string[] = [];
  let comptesAvant = { stats: 0, liste: 0 };

  it("avant d'être masquée, le harnais la trouve", async () => {
    avant = await quiLaMontre();
    comptesAvant = await comptes();
    expect(avant).toEqual(
      expect.arrayContaining([
        "bibliography.list",
        "bibliography.getById(fiche)",
        "bibliography.list(search)",
        "crossref.getCitationNetwork(1)",
        "crossref.getCitationNetwork(fiche)",
        "storylines.getElementsWithImages(1)",
        "litterature.parEntite",
        "litterature.parEntite(plante 1)",
        "articles.page(fiche)",
        "litterature.apports(plante 1)",
        "litterature.apports(molécule 1)",
        "relations.pourquoi(plante 1, molécule 1)",
        "figures.portrait(plante 1)",
      ])
    );
  }, 30 * 60_000);

  it("masquée, aucune procédure publique de lecture ne la rend, et les comptes ne la comptent pas", async () => {
    await sql(
      "INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, doi, titre) VALUES (?, 'E9001', 'Notion (Ted)', 1, 'creation', ?, ?)",
      [ficheId, DOI, TITRE]
    );
    expect(await quiLaMontre()).toEqual([]);
    const apres = await comptes();
    expect(apres.stats).toBe(comptesAvant.stats - 1);
    expect(apres.liste).toBe(comptesAvant.liste - 1);
    // La fiche seulement reliée reste visible.
    expect(JSON.stringify(await publique().bibliography.getById(relieeId))).toContain(RELIEE);
  }, 30 * 60_000);

  it("l'administration la voit, avec la mention « masquée »", async () => {
    const f = await admin().sourcesTed.entrees.fiche({ id: ficheId });
    expect(f?.fiche.titre).toBe(TITRE);
    expect(f?.notion).toMatchObject({ creeeParImport: true, publique: false, masquee: true });
    const r = await admin().sourcesTed.entrees.listeImportees({ visibilite: "masquees", q: JETON });
    expect(r.lignes.map(l => l.id)).toEqual([ficheId]);
    expect(r.lignes[0]).toMatchObject({ masquee: true });
  });

  it("publiée, elle revient dans la liste et dans son détail ; l'ancienne ligne est archivée", async () => {
    await admin().sourcesTed.entrees.publier({ id: ficheId, publique: true });
    const n = (await sql("SELECT publique, publiee_le, publiee_par FROM entrees_notion WHERE bibliography_entry_id = ?", [ficheId]))[0];
    expect(n).toMatchObject({ publique: 1, publiee_par: 1 });
    expect(n.publiee_le).not.toBeNull();
    const archives = await sql("SELECT valeurs FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle = ?", [CLE]);
    expect(archives.at(-1)!.valeurs).toMatchObject({ publique: 0 });

    const p = publique();
    expect(JSON.stringify(await p.bibliography.list({ search: JETON }))).toContain(JETON);
    expect(JSON.stringify(await p.bibliography.getById(ficheId))).toContain(JETON);
    expect((await comptes()).stats).toBe(comptesAvant.stats);

    // Et se masque de nouveau.
    await admin().sourcesTed.entrees.publier({ id: ficheId, publique: false });
    expect(await p.bibliography.getById(ficheId)).toBeNull();
    // Une fiche seulement reliée ne se publie ni ne se masque.
    await expect(admin().sourcesTed.entrees.publier({ id: relieeId, publique: false })).rejects.toMatchObject({ code: "BAD_REQUEST" });
  });

  it("publier et masquer sont réservés à l'administration", async () => {
    await expect(publique().sourcesTed.entrees.publier({ id: ficheId, publique: true })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(publique().sourcesTed.entrees.listeImportees({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
  });

  it("sans la table entrees_notion, les lectures publiques de la bibliographie répondent normalement", async () => {
    await sql("RENAME TABLE entrees_notion TO entrees_notion_l2masque_tmp");
    try {
      const p = publique();
      const liste = (await p.bibliography.list({ search: JETON })) as { total: number };
      expect(liste.total).toBe(1);
      expect(JSON.stringify(await p.bibliography.getById(ficheId))).toContain(JETON);
      expect(Number(((await p.bibliography.getStats()) as { total?: number }).total)).toBeGreaterThan(0);
      const t = await callProcedure("timeline.getTimelineStats");
      expect(t.kind).toBe("ok");
    } finally {
      await sql("RENAME TABLE entrees_notion_l2masque_tmp TO entrees_notion");
    }
  });
});
