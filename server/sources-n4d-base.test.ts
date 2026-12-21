/**
 * Lot N4d : l'import d'un paquet « perfumum-lot-notion/2 » (fiches RAR et mentions de molécules),
 * sur la base de test.
 *
 * - l'aperçu compte les deux sections et n'écrit rien ;
 * - l'application crée la fiche RAR absente (rarity_id, name, notes seulement), la cache au public
 *   (raretes_masquees, « fiche à compléter »), ne réécrit jamais une fiche existante, écrit les
 *   mentions (provenance N), reliées ou « à relier », et ignore celle d'une fiche RAR inconnue ;
 *   une ligne de journal pour chacune ;
 * - un réimport ne change rien ; une mention modifiée est remplacée, archivée d'abord ;
 * - la vue relations porte une ligne « rareté mentionne molécule » par mention reliée ;
 * - un visiteur ne voit ni la mention ni la fiche créée ; un administrateur voit les deux ;
 * - un énoncé importé avec un identifiant Wikidata dans « sujet sur le site » reçoit, du
 *   générateur du lot L2, la proposition de la bonne fiche.
 *
 * Paquet `paquetN4d("n4dtest")`, fiches RAR-9901 et RAR-9902, plante, molécule et énoncés
 * inventés, retirés avant et après.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { empreinteDuTexte } from "./sources/paquet";
import { nettoyerVariante } from "./test-support/sources/nettoyer";
import { paquetN4d, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

const NOM = "n4dtest";
const QID_PLANTE = "Q999004401";
const MOLECULE_ABSENTE = 999_999_991;
const RARETES = ["RAR-9901", "RAR-9902"];

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 1, openId: `n4d-${role}`, name: "Test N4d", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const appel = (role: "admin" | "user" | null) => appRouter.createCaller(contexte(role));
const admin = () => appel("admin");
const visiteur = () => appel(null);

type Ligne = Record<string, any>;
async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}
const lire = (sql: string, params: unknown[] = []) => withMysqlConnection(conn => lignes(conn, sql, params));

const ids: { plante?: number; molecule?: number; existante?: number; nouvelle?: number; propositionsAvant?: number } = {};
let ficheExistanteAvant: Ligne | undefined;

function paquet() {
  const p = paquetN4d(NOM, { moleculeId: ids.molecule!, moleculeAbsente: MOLECULE_ABSENTE });
  Object.assign(p.enonces[0], { sujet: "Résine imaginaire", sujet_sur_le_site: QID_PLANTE, type_de_relation: "Taxon ↔ Molécule" });
  return p;
}

/** Une instruction de nettoyage sur une table du lot N4d : sans effet tant que la migration n'est pas jouée. */
async function siLaTableExiste(conn: PoolConnection, sql: string, params: unknown[] = []) {
  try {
    await conn.query(sql, params);
  } catch (error) {
    if ((error as { code?: string }).code !== "ER_NO_SUCH_TABLE") throw error;
  }
}

async function nettoyer(conn: PoolConnection) {
  await nettoyerVariante(conn, NOM);
  await siLaTableExiste(conn, "DELETE FROM rarete_molecules WHERE cle LIKE ?", [`${NOM}#%`]);
  await siLaTableExiste(
    conn,
    "DELETE FROM raretes_masquees WHERE aromatic_rarity_id IN (SELECT id FROM aromatic_rarities WHERE rarity_id IN (?))",
    [RARETES]
  );
  await conn.query("DELETE FROM aromatic_rarities WHERE rarity_id IN (?)", [RARETES]);
  await conn.query("DELETE FROM plants WHERE name LIKE ?", [`%${NOM}%`]);
  await conn.query("DELETE FROM molecules WHERE name LIKE ?", [`%${NOM}%`]);
  if (ids.propositionsAvant !== undefined) {
    // Le générateur du lot L2 parcourt tous les énoncés de la base de test : ce qu'il a écrit sort.
    await conn.query("DELETE FROM rapprochements_proposes WHERE id > ?", [ids.propositionsAvant]);
  }
}

async function appliquer(p = paquet()) {
  const texte = texteDuPaquet(p);
  return admin().sourcesTed.appliquer({ texte, empreinte: empreinteDuTexte(texte) });
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    const ins = async (sql: string, params: unknown[]) => {
      const [r] = await conn.query(sql, params);
      return (r as { insertId: number }).insertId;
    };
    ids.plante = await ins("INSERT INTO plants (name, category, wikidata_qid) VALUES (?, 'resine', ?)", [`Résine du test ${NOM}`, QID_PLANTE]);
    ids.molecule = await ins("INSERT INTO molecules (name) VALUES (?)", [`Molécule du test ${NOM}`]);
    ids.existante = await ins("INSERT INTO aromatic_rarities (rarity_id, name, category, notes) VALUES ('RAR-9901', ?, 'résine', 'note du site')", [
      `Rareté du site ${NOM}`,
    ]);
    ficheExistanteAvant = (await lignes(conn, "SELECT * FROM aromatic_rarities WHERE id = ?", [ids.existante]))[0];
    ids.propositionsAvant = Number((await lignes(conn, "SELECT COALESCE(MAX(id), 0) AS n FROM rapprochements_proposes"))[0].n);
  });
});

afterAll(async () => {
  await withMysqlConnection(nettoyer);
});

describe("import au format 2 : fiches RAR et mentions", () => {
  it("l'aperçu compte les deux sections et n'écrit rien", async () => {
    const avant = await lire("SELECT (SELECT COUNT(*) FROM aromatic_rarities) AS r, (SELECT COUNT(*) FROM rarete_molecules) AS m");
    const texte = texteDuPaquet(paquet());
    const apercu = await admin().sourcesTed.apercu({ texte });
    expect(apercu.erreurs).toEqual([]);
    expect(apercu.format).toBe("perfumum-lot-notion/2");
    expect(apercu.comptes.raretes).toEqual({ total: 2, nouvelles: 1, dejaLa: 1, ignorees: 0 });
    expect(apercu.comptes.mentions).toEqual({ total: 4, nouveaux: 3, remplaces: 0, inchanges: 0, ignores: 1, reliees: 1, aRelier: 2 });
    expect(apercu.raretes).toEqual([
      expect.objectContaining({ rarityId: "RAR-9901", action: "deja_la", ficheId: ids.existante }),
      expect.objectContaining({ rarityId: "RAR-9902", action: "cree", ficheId: null }),
    ]);
    expect(apercu.mentions.map(m => [m.cle, m.action, m.moleculeId])).toEqual([
      [`${NOM}#M1`, "cree", ids.molecule],
      [`${NOM}#M2`, "cree", null],
      [`${NOM}#M3`, "ignore", null],
      [`${NOM}#M4`, "cree", null],
    ]);
    expect(apercu.conflits).toEqual(
      expect.arrayContaining([
        { objet: "mention", cle: `${NOM}#M2`, message: `molecules:${MOLECULE_ABSENTE} : aucune fiche ; à relier` },
        { objet: "mention", cle: `${NOM}#M3`, message: "fiche RAR « RAR-9999 » inconnue : mention ignorée" },
      ])
    );
    expect(await lire("SELECT (SELECT COUNT(*) FROM aromatic_rarities) AS r, (SELECT COUNT(*) FROM rarete_molecules) AS m")).toEqual(avant);
  });

  it("l'application crée la fiche absente, cachée, sans rien inventer ; la fiche existante n'est pas réécrite", async () => {
    const r = await appliquer();
    const nouvelle = (await lire("SELECT * FROM aromatic_rarities WHERE rarity_id = 'RAR-9902'"))[0];
    ids.nouvelle = Number(nouvelle.id);
    expect(nouvelle).toMatchObject({ name: `Rareté fictive à compléter (${NOM})`, notes: "note inventée" });
    for (const colonne of ["category", "geography", "rarity_regime", "cultural_status", "source_type", "extractability", "key_molecules", "absorbe_potential", "references", "temporal_behavior", "industrial_products"]) {
      expect(nouvelle[colonne], colonne).toBeNull();
    }
    expect((await lire("SELECT * FROM aromatic_rarities WHERE id = ?", [ids.existante]))[0]).toEqual(ficheExistanteAvant);

    const masques = await lire("SELECT aromatic_rarity_id, raison, origine FROM raretes_masquees WHERE aromatic_rarity_id IN (?)", [[ids.existante, ids.nouvelle]]);
    expect(masques).toEqual([{ aromatic_rarity_id: ids.nouvelle, raison: "fiche à compléter", origine: `import des sources n° ${r.importId}` }]);

    const mentions = await lire(
      "SELECT cle, aromatic_rarity_id, molecule_id, molecule_texte, type, commentaire, a_regarder, etiquettes, provenance, import_id FROM rarete_molecules WHERE cle LIKE ? ORDER BY cle",
      [`${NOM}#%`]
    );
    expect(mentions).toEqual([
      {
        cle: `${NOM}#M1`, aromatic_rarity_id: ids.nouvelle, molecule_id: ids.molecule, molecule_texte: "Molécule fictive",
        type: "marqueur", commentaire: "commentaire inventé", a_regarder: null, etiquettes: ["test", "archive Notion"],
        provenance: "N", import_id: r.importId,
      },
      {
        cle: `${NOM}#M2`, aromatic_rarity_id: ids.nouvelle, molecule_id: null, molecule_texte: "Métal fictif",
        type: "substance", commentaire: null, a_regarder: "identifiant à vérifier", etiquettes: ["test"],
        provenance: "N", import_id: r.importId,
      },
      {
        cle: `${NOM}#M4`, aromatic_rarity_id: ids.existante, molecule_id: null, molecule_texte: "Molécule sans fiche",
        type: "marqueur", commentaire: "premier commentaire", a_regarder: null, etiquettes: null,
        provenance: "N", import_id: r.importId,
      },
    ]);

    const journal = r.journal.filter(l => l.objet === "rarete" || l.objet === "mention").map(l => [l.action, l.objet, l.cle]);
    expect(journal).toEqual(
      expect.arrayContaining([
        ["cree", "rarete", "RAR-9902"],
        ["deja_la", "rarete", "RAR-9901"],
        ["cree", "mention", `${NOM}#M1`],
        ["cree", "mention", `${NOM}#M2`],
        ["cree", "mention", `${NOM}#M4`],
        ["ignore", "mention", `${NOM}#M3`],
      ])
    );
    expect(r.comptes.raretes).toEqual({ total: 2, nouvelles: 1, dejaLa: 1, ignorees: 0 });
  });

  it("un réimport ne change rien", async () => {
    const avant = await lire("SELECT (SELECT COUNT(*) FROM aromatic_rarities) AS r, (SELECT COUNT(*) FROM rarete_molecules) AS m, (SELECT COUNT(*) FROM raretes_masquees) AS q");
    const texte = texteDuPaquet(paquet());
    const apercu = await admin().sourcesTed.apercu({ texte });
    expect(apercu.comptes.raretes).toEqual({ total: 2, nouvelles: 0, dejaLa: 2, ignorees: 0 });
    expect(apercu.comptes.mentions).toEqual({ total: 4, nouveaux: 0, remplaces: 0, inchanges: 3, ignores: 1, reliees: 1, aRelier: 2 });
    await appliquer();
    expect(await lire("SELECT (SELECT COUNT(*) FROM aromatic_rarities) AS r, (SELECT COUNT(*) FROM rarete_molecules) AS m, (SELECT COUNT(*) FROM raretes_masquees) AS q")).toEqual(avant);
    expect(await lire("SELECT id FROM archive_valeurs WHERE table_nom = 'rarete_molecules' AND ligne_cle LIKE ?", [`${NOM}#%`])).toEqual([]);
  });

  it("une mention modifiée est remplacée, archivée d'abord", async () => {
    const p = paquet();
    p.mentions_raretes[3].commentaire = "second commentaire";
    const r = await appliquer(p);
    expect(r.comptes.mentions).toMatchObject({ remplaces: 1, inchanges: 2 });
    const archives = await lire("SELECT valeurs, origine FROM archive_valeurs WHERE table_nom = 'rarete_molecules' AND ligne_cle = ?", [`${NOM}#M4`]);
    expect(archives).toHaveLength(1);
    const valeurs = typeof archives[0].valeurs === "string" ? JSON.parse(archives[0].valeurs) : archives[0].valeurs;
    expect(valeurs.commentaire).toBe("premier commentaire");
    expect(archives[0].origine).toBe(`import des sources n° ${r.importId}`);
    expect((await lire("SELECT commentaire FROM rarete_molecules WHERE cle = ?", [`${NOM}#M4`]))[0].commentaire).toBe("second commentaire");
  });
});

describe("la vue et qui voit quoi", () => {
  it("la vue relations : une ligne « rareté mentionne molécule » par mention reliée", async () => {
    const vue = await lire(
      `SELECT a_type, a_id, relation, b_type, b_id, provenance, table_origine FROM relations
        WHERE table_origine = 'rarete_molecules' COLLATE utf8mb4_bin AND a_id IN (?)`,
      [[ids.existante, ids.nouvelle]]
    );
    expect(vue).toEqual([
      { a_type: "rareté", a_id: ids.nouvelle, relation: "mentionne", b_type: "molécule", b_id: ids.molecule, provenance: "N", table_origine: "rarete_molecules" },
    ]);
  });

  it("la liste des raretés : la fiche créée est cachée au visiteur, montrée à l'administrateur avec sa mention", async () => {
    const pourVisiteur = await visiteur().research.getAromaticRarities({ search: NOM });
    expect(pourVisiteur.data.map((r: Ligne) => r.rarity_id)).toEqual(["RAR-9901"]);
    expect(pourVisiteur.count).toBe(1);
    const pourAdmin = await admin().research.getAromaticRarities({ search: NOM });
    expect(pourAdmin.data.map((r: Ligne) => r.rarity_id)).toEqual(["RAR-9901", "RAR-9902"]);
    expect(pourAdmin.count).toBe(2);
    const [existante, nouvelle] = pourAdmin.data as Ligne[];
    expect(existante.masquee).toBeNull();
    expect(nouvelle.masquee).toMatchObject({ raison: "fiche à compléter" });
  });

  it("la fiche d'une rareté créée : rien pour le visiteur, la mention « à compléter » pour l'administrateur", async () => {
    expect((await visiteur().research.getAromaticRarityById({ rarityId: "RAR-9902" })).data).toBeNull();
    const pourAdmin = (await admin().research.getAromaticRarityById({ rarityId: "RAR-9902" })).data as Ligne;
    expect(pourAdmin).toMatchObject({ rarity_id: "RAR-9902", masquee: expect.objectContaining({ raison: "fiche à compléter" }) });
    const existante = (await visiteur().research.getAromaticRarityById({ rarityId: "RAR-9901" })).data as Ligne;
    expect(existante).toMatchObject({ rarity_id: "RAR-9901" });
    expect(existante.masquee).toBeUndefined();
  });

  it("les mentions d'une rareté : réservées à l'administration, molécule reliée ou nom écrit", async () => {
    await expect(visiteur().sourcesTed.mentionsRarete({ rarityId: "RAR-9902" })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(appel("user").sourcesTed.mentionsRarete({ rarityId: "RAR-9902" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    const mentions = await admin().sourcesTed.mentionsRarete({ rarityId: "RAR-9902" });
    expect(mentions.map(m => [m.cle, m.moleculeId, m.moleculeNom, m.moleculeTexte, m.aRelier])).toEqual([
      [`${NOM}#M1`, ids.molecule, `Molécule du test ${NOM}`, "Molécule fictive", false],
      [`${NOM}#M2`, null, null, "Métal fictif", true],
    ]);
  });

  it("les voisins d'une molécule : la mention n'est jamais montrée au visiteur, l'administrateur la voit", async () => {
    const pourVisiteur = await visiteur().relations.voisins({ type: "molécule", id: ids.molecule! });
    expect(pourVisiteur.groupes.some(g => g.type === "rareté")).toBe(false);
    const pourAdmin = await admin().relations.voisins({ type: "molécule", id: ids.molecule! });
    const groupe = pourAdmin.groupes.find(g => g.cle === "mentionne:entrant:rareté");
    expect(groupe?.liens).toEqual([
      expect.objectContaining({ type: "rareté", id: ids.nouvelle, nom: `Rareté fictive à compléter (${NOM})`, sigle: "N" }),
    ]);
  });
});

describe("après l'import : le générateur du lot L2", () => {
  it("un énoncé avec un identifiant Wikidata dans « sujet sur le site » reçoit la proposition de la bonne fiche", async () => {
    await admin().sourcesTed.rapprochements.proposer();
    const enonce = (await lire("SELECT id FROM enonces WHERE cle = ?", [`corpus-v0.1#${NOM}-1`]))[0];
    const propositions = await lire(
      "SELECT champ, cible_type, cible_id, methode, statut FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND champ = 'sujet'",
      [enonce.id]
    );
    expect(propositions).toEqual([{ champ: "sujet", cible_type: "Taxon", cible_id: ids.plante, methode: "identifiant Wikidata", statut: "Candidate" }]);
  });
});
