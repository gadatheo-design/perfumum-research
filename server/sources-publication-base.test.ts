/**
 * Lot L2, suite (décision de Ted, 11.12) : publier les fiches créées par
 * l'import, sur la base de test.
 *
 * - l'import crée ses fiches masquées (publique = 0) ; un réimport ne change
 *   pas une fiche publiée entre-temps ;
 * - « Publier les fiches dont le DOI est vérifié », en deux temps :
 *     - l'aperçu lit les DOI par le client OpenAlex, les classe comme le
 *       contrôle des DOI du pilote (concordant, DOI d'un autre article,
 *       introuvable) et N'ÉCRIT RIEN ;
 *     - « Appliquer » ne publie que les concordantes, ligne archivée d'abord,
 *       date et auteur notés.
 *
 * Aucune demande ne part sur le réseau : OpenAlex répond par la réponse
 * enregistrée server/test-support/openalex/lot-doi.json (trois DOI : un
 * article sur la lavande, un article sur des plantes transgéniques, un DOI
 * inconnu).
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TrpcContext } from "./_core/context";
import { createOpenAlexClient, type OpenAlexClient } from "./_core/openalex";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { empreinteDuTexte } from "./sources/paquet";
import { apercuPublicationParDoi, appliquerPublicationParDoi } from "./sources/publication";
import { nettoyerVariante } from "./test-support/sources/nettoyer";
import { paquetVariante, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

const NOM = "l2publie";
const JETON = "l2publie-c81e7";

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 7, openId: `publie-${role}`, name: "Test publication", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const admin = () => appRouter.createCaller(contexte("admin")).sourcesTed;

async function sql(requete: string, params: unknown[] = []) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(requete, params);
    return rows as Array<Record<string, any>>;
  });
}

/** Le client OpenAlex de ce test : il ne répond que par la réponse enregistrée. */
function openalexEnregistre(): { client: OpenAlexClient; appels: string[] } {
  const enregistrement = JSON.parse(
    fs.readFileSync(path.join(import.meta.dirname, "test-support/openalex/lot-doi.json"), "utf8")
  ) as { demande: string; statut: number; entetes: Record<string, string>; corps: unknown };
  const appels: string[] = [];
  const faux = (async (input: RequestInfo | URL) => {
    const url = String(input);
    appels.push(url);
    // L'enregistrement écrit l'adresse moins encodée que le client : on compare les adresses décodées.
    if (decodeURIComponent(url) !== decodeURIComponent(enregistrement.demande)) throw new Error(`Demande non enregistrée : ${decodeURIComponent(url)}`);
    return new Response(JSON.stringify(enregistrement.corps), { status: enregistrement.statut, headers: enregistrement.entetes });
  }) as typeof fetch;
  return { client: createOpenAlexClient({ apiKey: null, fetch: faux, sleep: async () => undefined }), appels };
}

// Trois fiches créées par l'import, masquées, dans l'ordre de la demande enregistrée.
const FICHES = [
  { cle: `notion-ted-${JETON}-a`, doi: "10.5530/pc.2015.3.7", titre: "Effects of Lavender and Linalool on Neurotransmission and Contraction of Smooth Muscle", annee: 2015 },
  { cle: `notion-ted-${JETON}-b`, doi: "10.1021/np50080a001", titre: `Une distillation imaginaire de la rose ${JETON}`, annee: 1992 },
  { cle: `notion-ted-${JETON}-c`, doi: "10.9999/doi-qui-n-existe-pas", titre: `Un article introuvable ${JETON}`, annee: 2001 },
];
const ids: number[] = [];

async function nettoyer() {
  const lignes = await sql("SELECT id FROM bibliography_entries WHERE entry_key LIKE ?", [`notion-ted-${JETON}-%`]);
  const anciens = lignes.map(r => Number(r.id));
  if (anciens.length) {
    await sql("DELETE FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle LIKE ?", [`notion-ted-${JETON}-%`]);
    await sql("DELETE FROM entrees_notion WHERE bibliography_entry_id IN (?)", [anciens]);
    await sql("DELETE FROM bibliography_entries WHERE id IN (?)", [anciens]);
  }
  await withMysqlConnection(async conn => {
    await conn.query("DELETE FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND origine LIKE 'administration%' AND ligne_cle LIKE 'notion-ted-%' AND JSON_UNQUOTE(JSON_EXTRACT(valeurs, '$.titre')) LIKE ?", [`%(${NOM})`]);
    await nettoyerVariante(conn, NOM);
  });
}

beforeAll(async () => {
  await nettoyer();
  for (const f of FICHES) {
    await sql("INSERT INTO bibliography_entries (entry_key, entry_type, title, year, doi) VALUES (?, 'article', ?, ?, ?)", [f.cle, f.titre, f.annee, f.doi]);
    const id = Number((await sql("SELECT id FROM bibliography_entries WHERE entry_key = ?", [f.cle]))[0].id);
    ids.push(id);
    await sql(
      "INSERT INTO entrees_notion (bibliography_entry_id, cle_paquet, methode, creee_par_import, rapprochee_par, doi, titre) VALUES (?, 'E9100', 'Notion (Ted)', 1, 'creation', ?, ?)",
      [id, f.doi, f.titre]
    );
  }
}, 60_000);

afterAll(async () => {
  vi.unstubAllGlobals();
  await nettoyer();
});

describe("publier les fiches dont le DOI est vérifié", () => {
  it("l'aperçu classe les DOI comme le pilote et n'écrit rien", async () => {
    const { client, appels } = openalexEnregistre();
    const avant = await sql("SELECT * FROM entrees_notion WHERE bibliography_entry_id IN (?) ORDER BY id", [ids]);
    const archivesAvant = (await sql("SELECT COUNT(*) AS n FROM archive_valeurs"))[0].n;

    const apercu = await withMysqlConnection(conn => apercuPublicationParDoi(conn, { ids, openalex: client }));
    expect(apercu.note).toBe("");
    expect(appels).toHaveLength(1);
    expect(apercu.lignes.map(l => [l.id, l.verdict])).toEqual([
      [ids[0], "concordant"],
      [ids[1], "DOI d'un autre article"],
      [ids[2], "introuvable"],
    ]);
    expect(apercu.lignes[1].titreOpenAlex).toMatch(/Transgenic Medicinal Plants/);
    expect(apercu.comptes).toMatchObject({ concordant: 1, autre_article: 1, introuvable: 1 });

    expect(await sql("SELECT * FROM entrees_notion WHERE bibliography_entry_id IN (?) ORDER BY id", [ids])).toEqual(avant);
    expect((await sql("SELECT COUNT(*) AS n FROM archive_valeurs"))[0].n).toBe(archivesAvant);
  });

  it("« Appliquer » ne publie que les concordantes, ligne archivée, date et auteur notés", async () => {
    const { client } = openalexEnregistre();
    const resultat = await withMysqlConnection(conn => appliquerPublicationParDoi(conn, { ids, openalex: client, userId: 7 }));
    expect(resultat.publiees).toEqual([ids[0]]);

    const apres = await sql("SELECT bibliography_entry_id AS id, publique, publiee_le, publiee_par FROM entrees_notion WHERE bibliography_entry_id IN (?) ORDER BY bibliography_entry_id", [ids]);
    expect(apres.map(r => [Number(r.id), Number(r.publique)])).toEqual([
      [ids[0], 1],
      [ids[1], 0],
      [ids[2], 0],
    ]);
    expect(apres[0].publiee_par).toBe(7);
    expect(apres[0].publiee_le).not.toBeNull();
    const archives = await sql("SELECT valeurs FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle = ?", [FICHES[0].cle]);
    expect(archives).toHaveLength(1);
    expect(archives[0].valeurs).toMatchObject({ publique: 0 });
    // Les deux autres ne sont pas archivées : rien ne leur est arrivé.
    expect(await sql("SELECT id FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle IN (?, ?)", [FICHES[1].cle, FICHES[2].cle])).toEqual([]);

    // Publique, elle sort de nouveau des lectures publiques.
    const publique = appRouter.createCaller(contexte(null));
    expect(JSON.stringify(await publique.bibliography.getById(ids[0]))).toContain("Lavender");
    expect(await publique.bibliography.getById(ids[1])).toBeNull();

    // Un second « Appliquer » ne republie rien et n'archive rien de plus.
    const encore = await withMysqlConnection(conn => appliquerPublicationParDoi(conn, { ids, openalex: client, userId: 7 }));
    expect(encore.publiees).toEqual([]);
    expect(await sql("SELECT id FROM archive_valeurs WHERE table_nom = 'entrees_notion' AND ligne_cle = ?", [FICHES[0].cle])).toHaveLength(1);
  });

  it("la liste des fiches importées se filtre : masquées ou publiées, DOI vérifié ou non", async () => {
    // La recherche lit le titre, la clé et le DOI : le titre de la première ne porte pas le jeton, sa clé si.
    const toutes = await admin().entrees.listeImportees({ q: `notion-ted-${JETON}` });
    expect(toutes.lignes.map(l => l.id).sort()).toEqual([...ids].sort());
    const publiees = await admin().entrees.listeImportees({ q: `notion-ted-${JETON}`, visibilite: "publiees" });
    // « DOI vérifié » : OpenAlex a reconnu le DOI dans le paquet (titre_openalex rempli) ; aucune ici.
    expect((await admin().entrees.listeImportees({ q: `notion-ted-${JETON}`, doi: "verifie" })).total).toBe(0);
    expect((await admin().entrees.listeImportees({ q: `notion-ted-${JETON}`, doi: "non_verifie" })).total).toBe(3);
    expect(publiees.lignes.map(l => l.id)).toEqual([ids[0]]);
    expect(publiees.lignes[0]).toMatchObject({ masquee: false, publiee: true });
    const masquees = await admin().entrees.listeImportees({ q: `notion-ted-${JETON}`, visibilite: "masquees" });
    expect(masquees.lignes.map(l => l.id).sort()).toEqual([ids[1], ids[2]].sort());
    expect(masquees.lignes.every(l => l.masquee)).toBe(true);
  });

  it("l'aperçu et l'application sont réservés à l'administration", async () => {
    const publique = appRouter.createCaller(contexte(null)).sourcesTed.entrees;
    const membre = appRouter.createCaller(contexte("user")).sourcesTed.entrees;
    await expect(publique.apercuPublicationParDoi({})).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(membre.apercuPublicationParDoi({})).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(publique.appliquerPublicationParDoi({ ids })).rejects.toMatchObject({ code: "UNAUTHORIZED" });
    await expect(membre.appliquerPublicationParDoi({ ids })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("l'import crée ses fiches masquées, et un réimport ne change pas leur publication", () => {
  it("créées masquées ; publiée, une fiche le reste après un réimport", async () => {
    const texte = texteDuPaquet(paquetVariante(NOM));
    await admin().appliquer({ texte, empreinte: empreinteDuTexte(texte) });
    const creees = await sql(
      `SELECT en.bibliography_entry_id AS id, en.publique FROM entrees_notion en
         JOIN bibliography_entries be ON be.id = en.bibliography_entry_id
        WHERE en.creee_par_import = 1 AND be.title LIKE ? ORDER BY en.id`,
      [`%(${NOM})`]
    );
    expect(creees.length).toBeGreaterThan(0);
    expect(creees.every(r => Number(r.publique) === 0)).toBe(true);

    const id = Number(creees[0].id);
    await admin().entrees.publier({ id, publique: true });
    await admin().appliquer({ texte, empreinte: empreinteDuTexte(texte) });
    const [n] = await sql("SELECT publique, publiee_par FROM entrees_notion WHERE bibliography_entry_id = ?", [id]);
    expect(Number(n.publique)).toBe(1);
    expect(n.publiee_par).toBe(7);
    // Les autres restent masquées.
    const autres = await sql("SELECT publique FROM entrees_notion WHERE bibliography_entry_id IN (?)", [creees.slice(1).map(r => Number(r.id))]);
    expect(autres.every(r => Number(r.publique) === 0)).toBe(true);
  });
});
