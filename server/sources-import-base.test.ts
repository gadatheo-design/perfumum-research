/**
 * Lot L2, étape 2 : l'import d'un paquet synthétique, sur la base de test.
 *
 * - réservé à l'administration ;
 * - l'aperçu n'écrit rien ;
 * - l'application écrit dans les nouvelles tables, ajoute à
 *   bibliography_entries les seules Entrées absentes, relie la fiche
 *   existante sans la réécrire, ne touche pas à bibliography_entity_links ;
 * - un document n'est jamais public par défaut ;
 * - réimporter le même paquet ne crée aucun doublon ;
 * - une valeur remplacée par un paquet plus récent est d'abord archivée ;
 * - un lieu rattaché à son parent (lot N4, lieux_periodes.parent_id) le reste quand un paquet
 *   plus récent le réécrit : l'import ne connaît pas cette colonne.
 *
 * Données inventées (préfixes l2test-, corpus-v0.1#T, DOI 10.5555/l2-test.*),
 * retirées avant et après.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { empreinteDuTexte } from "./sources/paquet";
import { paquetSynthetique, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 1, openId: `sources-${role}`, name: "Test sources", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const admin = () => appRouter.createCaller(contexte("admin"));

const FICHE_EXISTANTE_CLE = "l2test-fiche-existante";

async function nettoyer(conn: PoolConnection) {
  const [imports] = await conn.query("SELECT id FROM sources_imports WHERE paquet_origine = 'paquet synthétique de test'");
  const ids = (imports as { id: number }[]).map(r => r.id);
  await conn.query("DELETE FROM enonce_document_liens WHERE enonce_id IN (SELECT id FROM enonces WHERE cle LIKE 'corpus-v0.1#T%')");
  await conn.query("DELETE FROM enonce_entree_liens WHERE enonce_id IN (SELECT id FROM enonces WHERE cle LIKE 'corpus-v0.1#T%')");
  await conn.query("DELETE FROM document_entree_liens WHERE document_id IN (SELECT id FROM documents_travail WHERE notion_id LIKE 'l2test-%')");
  await conn.query("DELETE FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id IN (SELECT id FROM enonces WHERE cle LIKE 'corpus-v0.1#T%')");
  await conn.query("DELETE FROM enonces WHERE cle LIKE 'corpus-v0.1#T%'");
  await conn.query("DELETE FROM documents_travail WHERE notion_id LIKE 'l2test-%'");
  await conn.query("DELETE FROM termes WHERE cle = 'terme fictif'");
  await conn.query("DELETE FROM lieux_periodes WHERE cle IN ('lieu fictif antique', 'l2test-lieu-parent')");
  await conn.query(
    "DELETE FROM entrees_notion WHERE bibliography_entry_id IN (SELECT id FROM bibliography_entries WHERE doi LIKE '10.5555/l2-test%' OR entry_key = ? OR title LIKE 'Un livre inventé%')",
    [FICHE_EXISTANTE_CLE]
  );
  await conn.query("DELETE FROM bibliography_entries WHERE entry_key LIKE 'notion-ted-%' AND (doi LIKE '10.5555/l2-test%' OR title LIKE 'Un livre inventé%')");
  await conn.query("DELETE FROM bibliography_entries WHERE entry_key = ?", [FICHE_EXISTANTE_CLE]);
  if (ids.length) {
    await conn.query("DELETE FROM archive_valeurs WHERE import_id IN (?)", [ids]);
    await conn.query("DELETE FROM sources_import_journal WHERE import_id IN (?)", [ids]);
    await conn.query("DELETE FROM sources_imports WHERE id IN (?)", [ids]);
  }
}

async function comptes(conn: PoolConnection) {
  const tables = [
    "bibliography_entries", "bibliography_entity_links", "documents_travail", "document_entree_liens",
    "entrees_notion", "enonces", "enonce_document_liens", "enonce_entree_liens", "termes",
    "lieux_periodes", "archive_valeurs", "sources_imports", "sources_import_journal", "rapprochements_proposes",
  ];
  const resultat: Record<string, number> = {};
  for (const table of tables) {
    const [rows] = await conn.query(`SELECT COUNT(*) AS n FROM \`${table}\``);
    resultat[table] = Number((rows as { n: number }[])[0].n);
  }
  return resultat;
}

async function ficheExistante(conn: PoolConnection) {
  const [rows] = await conn.query("SELECT * FROM bibliography_entries WHERE entry_key = ?", [FICHE_EXISTANTE_CLE]);
  return (rows as Record<string, unknown>[])[0];
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    // La fiche « déjà sur le site » : même DOI que E0003, écrit autrement.
    await conn.query(
      "INSERT INTO bibliography_entries (entry_key, entry_type, title, doi, year, notes) VALUES (?, 'article', 'Titre du site, à ne pas réécrire', '10.5555/L2-TEST.0003', 2011, 'note du site')",
      [FICHE_EXISTANTE_CLE]
    );
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("import des sources de Ted", () => {
  const texte = texteDuPaquet(paquetSynthetique());

  it("est réservé à l'administration", async () => {
    await expect(appRouter.createCaller(contexte(null)).sourcesTed.apercu({ texte })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(appRouter.createCaller(contexte("user")).sourcesTed.apercu({ texte })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(
      appRouter.createCaller(contexte("user")).sourcesTed.appliquer({ texte, empreinte: empreinteDuTexte(texte) })
    ).rejects.toMatchObject({ code: "FORBIDDEN" });
  });

  it("l'aperçu donne les comptes et n'écrit rien", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const apercu = await admin().sourcesTed.apercu({ texte, nomFichier: "test.json" });
      expect(apercu.erreurs).toEqual([]);
      expect(apercu.empreinte).toBe(empreinteDuTexte(texte));
      expect(apercu.comptes.entrees).toMatchObject({ total: 3, presentes: 1, nouvelles: 2 });
      expect(apercu.entreesPresentes).toEqual([
        expect.objectContaining({ cle: "E0003", par: "doi", ficheTitre: "Titre du site, à ne pas réécrire" }),
      ]);
      expect(apercu.comptes.documents).toMatchObject({ total: 2, nouveaux: 2 });
      expect(apercu.comptes.enonces).toMatchObject({ total: 2, nouveaux: 2 });
      expect(await comptes(conn)).toEqual(avant);
    });
  });

  it("refuse d'appliquer un paquet qui n'est pas celui de l'aperçu", async () => {
    await expect(admin().sourcesTed.appliquer({ texte, empreinte: "0".repeat(64) })).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("l'application écrit, relie la fiche existante sans la réécrire, et tient un journal", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const fiche = await ficheExistante(conn);
      const resultat = await admin().sourcesTed.appliquer({ texte, empreinte: empreinteDuTexte(texte), nomFichier: "test.json" });
      const apres = await comptes(conn);

      expect(apres.bibliography_entries).toBe(avant.bibliography_entries + 2);
      expect(apres.bibliography_entity_links).toBe(avant.bibliography_entity_links);
      expect(apres.entrees_notion).toBe(avant.entrees_notion + 3);
      expect(apres.documents_travail).toBe(avant.documents_travail + 2);
      expect(apres.enonces).toBe(avant.enonces + 2);
      expect(apres.document_entree_liens).toBe(avant.document_entree_liens + 2);
      expect(apres.enonce_document_liens).toBe(avant.enonce_document_liens + 1);
      expect(apres.enonce_entree_liens).toBe(avant.enonce_entree_liens + 2);
      expect(apres.termes).toBe(avant.termes + 1);
      expect(apres.lieux_periodes).toBe(avant.lieux_periodes + 1);
      expect(apres.archive_valeurs).toBe(avant.archive_valeurs);
      expect(apres.sources_imports).toBe(avant.sources_imports + 1);
      expect(apres.rapprochements_proposes).toBe(avant.rapprochements_proposes);
      expect(await ficheExistante(conn)).toEqual(fiche);

      const [docs] = await conn.query("SELECT public, statut, origine FROM documents_travail WHERE notion_id LIKE 'l2test-%'");
      expect(docs).toEqual([
        { public: 0, statut: "a_classer", origine: null },
        { public: 0, statut: "a_classer", origine: null },
      ]);
      const [nouvelles] = await conn.query(
        `SELECT en.methode, en.creee_par_import, be.entry_key FROM entrees_notion en
           JOIN bibliography_entries be ON be.id = en.bibliography_entry_id
          WHERE en.cle_paquet IN ('E0001', 'E0002', 'E0003') ORDER BY en.cle_paquet`
      );
      expect(nouvelles).toEqual([
        { methode: "Notion (Ted)", creee_par_import: 1, entry_key: expect.stringMatching(/^notion-ted-/) },
        { methode: "Notion (Ted)", creee_par_import: 1, entry_key: expect.stringMatching(/^notion-ted-/) },
        { methode: "Notion (Ted)", creee_par_import: 0, entry_key: FICHE_EXISTANTE_CLE },
      ]);
      const [enonces] = await conn.query("SELECT cle, statut, confiance, methode, DATE_FORMAT(date_verification, '%Y-%m-%d') AS date_verification FROM enonces WHERE cle LIKE 'corpus-v0.1#T%' ORDER BY cle");
      expect(enonces).toEqual([
        { cle: "corpus-v0.1#T1", statut: "Canonique", confiance: "Haute", methode: "notion", date_verification: "2026-12-01" },
        { cle: "corpus-v0.1#T2", statut: "À vérifier", confiance: null, methode: "notion", date_verification: null },
      ]);

      expect(resultat.importId).toBeGreaterThan(0);
      const journal = await admin().sourcesTed.journal({ importId: resultat.importId });
      expect(journal.import).toMatchObject({ statut: "applique", empreinte: empreinteDuTexte(texte) });
      expect(journal.lignes.filter(l => l.action === "cree").length).toBeGreaterThanOrEqual(8);
      expect(journal.lignes).toContainEqual(expect.objectContaining({ action: "relie", objet: "entree", cle: "E0003" }));
    });
  });

  it("réimporter le même paquet ne crée aucun doublon", async () => {
    await withMysqlConnection(async conn => {
      const avant = await comptes(conn);
      const apercu = await admin().sourcesTed.apercu({ texte });
      expect(apercu.comptes.entrees).toMatchObject({ presentes: 3, nouvelles: 0 });
      expect(apercu.comptes.documents).toMatchObject({ nouveaux: 0, remplaces: 0, inchanges: 2 });
      expect(apercu.comptes.enonces).toMatchObject({ nouveaux: 0, remplaces: 0, inchanges: 2 });
      expect(apercu.comptes.liens).toEqual({ documentEntree: 0, enonceDocument: 0, enonceEntree: 0 });
      await admin().sourcesTed.appliquer({ texte, empreinte: empreinteDuTexte(texte) });
      const apres = await comptes(conn);
      expect({ ...apres, sources_imports: 0, sources_import_journal: 0 }).toEqual({ ...avant, sources_imports: 0, sources_import_journal: 0 });
      expect(apres.sources_imports).toBe(avant.sources_imports + 1);
    });
  });

  it("une valeur remplacée par un paquet plus récent est d'abord archivée", async () => {
    await withMysqlConnection(async conn => {
      const [[doc]] = (await conn.query("SELECT id FROM documents_travail WHERE notion_id = 'l2test-doc-0001'")) as any;
      const [[enonce]] = (await conn.query("SELECT id FROM enonces WHERE cle = 'corpus-v0.1#T2'")) as any;
      const p = paquetSynthetique();
      p.documents[0].texte_markdown = "# Analyse fictive\n\nTexte révisé.";
      p.enonces[1].assertion = "Un énoncé fictif reformulé.";
      const texte2 = texteDuPaquet(p);
      const avant = await comptes(conn);
      const apercu = await admin().sourcesTed.apercu({ texte: texte2 });
      expect(apercu.comptes.documents).toMatchObject({ remplaces: 1, inchanges: 1 });
      expect(apercu.comptes.enonces).toMatchObject({ remplaces: 1, inchanges: 1 });
      expect(apercu.documents.find(d => d.notionId === "l2test-doc-0001")).toMatchObject({ action: "remplace", champs: ["texte_markdown"] });
      await admin().sourcesTed.appliquer({ texte: texte2, empreinte: empreinteDuTexte(texte2) });
      const apres = await comptes(conn);
      expect(apres.archive_valeurs).toBe(avant.archive_valeurs + 2);
      expect(apres.documents_travail).toBe(avant.documents_travail);
      expect(apres.enonces).toBe(avant.enonces);

      const [archives] = await conn.query(
        "SELECT table_nom, valeurs FROM archive_valeurs WHERE ((table_nom = 'documents_travail' AND ligne_id = ?) OR (table_nom = 'enonces' AND ligne_id = ?)) AND raison LIKE 'import%' ORDER BY table_nom",
        [doc.id, enonce.id]
      );
      const lignes = archives as { table_nom: string; valeurs: Record<string, unknown> }[];
      expect(lignes.map(l => l.table_nom)).toEqual(["documents_travail", "enonces"]);
      expect(lignes[0].valeurs).toMatchObject({ texte_markdown: "# Analyse fictive\n\nUn texte **inventé** pour le test." });
      expect(lignes[1].valeurs).toMatchObject({ assertion: "Un énoncé fictif encore à vérifier." });

      const [[apresDoc]] = (await conn.query("SELECT texte_markdown, public FROM documents_travail WHERE id = ?", [doc.id])) as any;
      expect(apresDoc).toEqual({ texte_markdown: "# Analyse fictive\n\nTexte révisé.", public: 0 });
      const [[apresEnonce]] = (await conn.query("SELECT assertion, statut FROM enonces WHERE id = ?", [enonce.id])) as any;
      expect(apresEnonce).toEqual({ assertion: "Un énoncé fictif reformulé.", statut: "À vérifier" });
    });
  });

  it("un lieu rattaché à son parent le reste quand un paquet plus récent le réécrit (lot N4)", async () => {
    await withMysqlConnection(async conn => {
      const [[lieu]] = (await conn.query("SELECT id, parent_id FROM lieux_periodes WHERE cle = 'lieu fictif antique'")) as any;
      expect(lieu.parent_id).toBeNull();
      const [r] = (await conn.query("INSERT INTO lieux_periodes (cle, nom) VALUES ('l2test-lieu-parent', 'Lieu parent fictif')")) as any;
      await conn.query("UPDATE lieux_periodes SET parent_id = ? WHERE id = ?", [r.insertId, lieu.id]);

      const p = paquetSynthetique();
      p.documents[0].texte_markdown = "# Analyse fictive\n\nTexte révisé.";
      p.enonces[1].assertion = "Un énoncé fictif reformulé.";
      p.lieux_periodes[0]["Résumé"] = "Un lieu inventé, situé dans un autre.";
      const texte3 = texteDuPaquet(p);
      const apercu = await admin().sourcesTed.apercu({ texte: texte3 });
      expect(apercu.comptes.lieux).toMatchObject({ remplaces: 1 });
      await admin().sourcesTed.appliquer({ texte: texte3, empreinte: empreinteDuTexte(texte3) });

      const [[apres]] = (await conn.query("SELECT resume, parent_id FROM lieux_periodes WHERE id = ?", [lieu.id])) as any;
      expect(apres).toEqual({ resume: "Un lieu inventé, situé dans un autre.", parent_id: r.insertId });
    });
  });
});
