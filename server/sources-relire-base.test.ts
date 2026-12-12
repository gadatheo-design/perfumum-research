/**
 * Lot L2, étape 3 : relire et valider, sur la base de test.
 *
 * - documents : filtres par type, nature, statut et origine ; lecture du
 *   texte ; marquer « exclu » et remplir l'origine (valeur d'avant archivée) ;
 *   jamais public ;
 * - énoncés : filtres par statut, type de relation, document et Entrée ;
 *   changer un statut vers Canonique, À vérifier ou Rejetée, avec une date et
 *   une justification (valeur d'avant archivée) ;
 * - la fiche d'une Entrée : ses documents et ses énoncés ;
 * - un nouvel import ne défait pas ce que Ted a réglé sur le site.
 *
 * Paquet synthétique `paquetVariante("l2relire")`, retiré avant et après.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { appRouter } from "./routers";
import type { TrpcContext } from "./_core/context";
import { withMysqlConnection } from "./db/mysqlPool";
import { empreinteDuTexte } from "./sources/paquet";
import { nettoyerVariante } from "./test-support/sources/nettoyer";
import { paquetVariante, texteDuPaquet } from "./test-support/sources/paquet-synthetique";

const NOM = "l2relire";

function contexte(role: "admin" | "user" | null): TrpcContext {
  return {
    user: role ? ({ id: 1, openId: `relire-${role}`, name: "Test relire", role } as TrpcContext["user"]) : null,
    req: { protocol: "https", headers: {} } as TrpcContext["req"],
    res: { clearCookie: () => {}, cookie: () => {} } as TrpcContext["res"],
  };
}
const admin = () => appRouter.createCaller(contexte("admin")).sourcesTed;

async function importer(paquet = paquetVariante(NOM)) {
  const texte = texteDuPaquet(paquet);
  return admin().appliquer({ texte, empreinte: empreinteDuTexte(texte) });
}

async function idDocument(suffixe: string): Promise<number> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT id FROM documents_travail WHERE notion_id = ?", [`${NOM}-${suffixe}`]);
    return (rows as { id: number }[])[0].id;
  });
}
async function idEnonce(suffixe: string): Promise<number> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT id FROM enonces WHERE cle = ?", [`corpus-v0.1#${NOM}-${suffixe}`]);
    return (rows as { id: number }[])[0].id;
  });
}
async function idFiche(cle: string): Promise<number> {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query(
      "SELECT en.bibliography_entry_id AS id FROM entrees_notion en JOIN bibliography_entries be ON be.id = en.bibliography_entry_id WHERE en.cle_paquet = ? AND be.title LIKE ?",
      [cle, `%(${NOM})`]
    );
    return (rows as { id: number }[])[0].id;
  });
}
async function archives(table: string, id: number) {
  return withMysqlConnection(async conn => {
    const [rows] = await conn.query("SELECT valeurs, raison FROM archive_valeurs WHERE table_nom = ? AND ligne_id = ? ORDER BY id", [table, id]);
    return rows as { valeurs: Record<string, unknown>; raison: string }[];
  });
}

beforeAll(async () => {
  await withMysqlConnection(conn => nettoyerVariante(conn, NOM));
  await importer();
});

afterAll(async () => {
  await withMysqlConnection(conn => nettoyerVariante(conn, NOM));
});

describe("relire et valider les sources de Ted", () => {
  it("tout est réservé à l'administration", async () => {
    for (const role of [null, "user"] as const) {
      const code = role ? "FORBIDDEN" : "UNAUTHORIZED";
      const s = appRouter.createCaller(contexte(role)).sourcesTed;
      await expect(s.documents.liste({})).rejects.toMatchObject({ code });
      await expect(s.documents.lire({ id: 1 })).rejects.toMatchObject({ code });
      await expect(s.documents.modifier({ id: 1, statut: "exclu" })).rejects.toMatchObject({ code });
      await expect(s.enonces.liste({})).rejects.toMatchObject({ code });
      await expect(s.enonces.changerStatut({ id: 1, statut: "Canonique", date: "2026-12-11", justification: "x" })).rejects.toMatchObject({ code });
      await expect(s.entrees.fiche({ id: 1 })).rejects.toMatchObject({ code });
    }
  });

  it("documents : filtres, et lecture du texte", async () => {
    const parType = await admin().documents.liste({ type: "Analyse", q: NOM });
    expect(parType.lignes.map(d => d.notionId)).toEqual([`${NOM}-doc-0001`]);
    expect(parType.lignes[0]).toMatchObject({ statut: "a_classer", origine: null, public: false, entrees: 2, enonces: 1 });
    expect(parType.lignes[0]).not.toHaveProperty("texteMarkdown");
    const parNature = await admin().documents.liste({ nature: "association", q: NOM });
    expect(parNature.lignes.map(d => d.notionId)).toEqual([`${NOM}-doc-0002`]);
    const sansOrigine = await admin().documents.liste({ origine: "aucune", statut: "a_classer", q: NOM });
    expect(sansOrigine.total).toBe(2);

    const doc = await admin().documents.lire({ id: await idDocument("doc-0001") });
    expect(doc!.texteMarkdown).toBe("# Analyse fictive\n\nUn texte **inventé** pour le test.");
    expect(doc!.entrees.map(e => e.cle)).toEqual(["E0001", "E0002"]);
    expect(doc!.enonces.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-1`]);

    const filtres = await admin().documents.filtres();
    expect(filtres.types).toContainEqual({ valeur: "Analyse", n: expect.any(Number) });
  });

  it("documents : marquer « exclu » et remplir l'origine archive la valeur d'avant ; jamais public", async () => {
    const id = await idDocument("doc-0002");
    await admin().documents.modifier({ id, statut: "exclu", origine: "ia", origineIa: "modèle inconnu" });
    const doc = await admin().documents.lire({ id });
    expect(doc).toMatchObject({ statut: "exclu", origine: "ia", origineIa: "modèle inconnu", public: false });
    const a = await archives("documents_travail", id);
    expect(a.at(-1)!.valeurs).toMatchObject({ statut: "a_classer", origine: null });
    await expect(admin().documents.modifier({ id, statut: "public" as never })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    const exclus = await admin().documents.liste({ statut: "exclu", origine: "ia", q: NOM });
    expect(exclus.lignes.map(d => d.id)).toEqual([id]);
  });

  it("énoncés : filtres par statut, type de relation, document et Entrée", async () => {
    const canon = await admin().enonces.liste({ statut: "Canonique", q: NOM });
    expect(canon.lignes.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-1`]);
    const parType = await admin().enonces.liste({ typeRelation: "Entrée ↔ Contexte", q: NOM });
    expect(parType.lignes.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-2`]);
    const parDoc = await admin().enonces.liste({ documentId: await idDocument("doc-0001") });
    expect(parDoc.lignes.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-1`]);
    const parEntree = await admin().enonces.liste({ entreeId: await idFiche("E0002") });
    expect(parEntree.lignes.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-2`]);
    expect(parEntree.lignes[0]).toMatchObject({ methode: "notion", statut: "À vérifier" });
    const filtres = await admin().enonces.filtres();
    expect(filtres.statuts.map(s => s.valeur)).toEqual(expect.arrayContaining(["Canonique", "À vérifier"]));
  });

  it("énoncés : changer un statut demande une date et une justification, et archive l'ancien", async () => {
    const id = await idEnonce("2");
    await expect(admin().enonces.changerStatut({ id, statut: "Canonique", date: "2026-12-11", justification: "" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(admin().enonces.changerStatut({ id, statut: "Canonique", date: "11/12/2026", justification: "relu" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(admin().enonces.changerStatut({ id, statut: "Candidate" as never, date: "2026-12-11", justification: "relu" })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await admin().enonces.changerStatut({ id, statut: "Canonique", date: "2026-12-10", justification: "relu sur la source" });
    const e = await admin().enonces.lire({ id });
    expect(e).toMatchObject({ statut: "Canonique", dateVerification: "2026-12-10", justification: "relu sur la source" });
    expect(e!.statutModifieLe).not.toBeNull();
    const a = await archives("enonces", id);
    expect(a.at(-1)!.valeurs).toMatchObject({ statut: "À vérifier", justification: null });
  });

  it("la fiche d'une Entrée : ses documents et ses énoncés", async () => {
    const fiche = await admin().entrees.fiche({ id: await idFiche("E0001") });
    expect(fiche!.fiche).toMatchObject({ doi: `10.5555/${NOM}.0001` });
    expect(fiche!.notion).toMatchObject({ methode: "Notion (Ted)", creeeParImport: true, clePaquet: "E0001" });
    expect(fiche!.documents.map(d => d.notionId)).toEqual([`${NOM}-doc-0001`]);
    expect(fiche!.enonces.map(e => e.cle)).toEqual([`corpus-v0.1#${NOM}-1`]);
    expect(await admin().entrees.fiche({ id: 987654321 })).toBeNull();
  });

  it("un nouvel import ne défait pas ce que Ted a réglé sur le site", async () => {
    const p = paquetVariante(NOM);
    p.documents[1].titre = "Page d'association fictive, retitrée";
    const texte = texteDuPaquet(p);
    const apercu = await admin().apercu({ texte });
    expect(apercu.conflits).toContainEqual({
      objet: "enonce",
      cle: `corpus-v0.1#${NOM}-2`,
      message: "statut changé sur le site (Canonique) : gardé ; le paquet dit « À vérifier »",
    });
    await admin().appliquer({ texte, empreinte: empreinteDuTexte(texte) });
    const doc = await admin().documents.lire({ id: await idDocument("doc-0002") });
    expect(doc).toMatchObject({ titre: "Page d'association fictive, retitrée", statut: "exclu", origine: "ia", public: false });
    const e = await admin().enonces.lire({ id: await idEnonce("2") });
    expect(e).toMatchObject({ statut: "Canonique", justification: "relu sur la source" });
  });
});
