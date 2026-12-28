/**
 * Lot I1, sur la base de test (noms inventés, aucune note de Ted) : deux imports, A (trois énoncés en
 * attente) et B (deux en attente, un masqué par le paquet, un masqué à la main ensuite) ; la règle
 * appliquée à A seulement ; B repassé ; les trois champs, du paquet à la carte publique ; la migration
 * et son retour, dans une base jetable à part, sur MySQL 8 comme sur TiDB.
 */
import fs from "node:fs";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import mysql from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { appRouter } from "./routers";
import { appliquerImport } from "./sources/import";
import { empreinteDuTexte } from "./sources/paquet";
import { createAdminContext, createPublicContext } from "./test-support/appel-procedures";
// @ts-expect-error module JavaScript sans types
import { executer } from "../deploy/sources/s1-publier-enonces.mjs";
// @ts-expect-error module JavaScript sans types
import { migrationPourLeServeur } from "../deploy/test-db/adapter-migration.mjs";

const J = "loti1";
const ORIGINE = `paquet inventé ${J}`;
const LIEN_NOTES = "https://www.notion.so/invente-0123456789";
const SECRET = `source-secrete-${J}`;
const admin = () => appRouter.createCaller(createAdminContext()) as any;
const visiteur = () => appRouter.createCaller(createPublicContext()) as any;
const sql = async (requete: string, params: unknown[] = []): Promise<any[]> =>
  withMysqlConnection(async conn => (await conn.query(requete, params))[0] as any[]);
const cle = (n: string) => `corpus-${J}#${n}`;
const enBase = async (n: string) => (await sql("SELECT * FROM enonces WHERE cle = ?", [cle(n)]))[0];
const archives = async (n: string) => (await sql("SELECT valeurs, raison FROM archive_valeurs WHERE table_nom = 'enonces' AND ligne_id = ? ORDER BY id", [(await enBase(n)).id])) as any[];

async function nettoyer() {
  await sql("DELETE FROM archive_valeurs WHERE table_nom = 'enonces' AND ligne_id IN (SELECT id FROM enonces WHERE cle LIKE ?)", [cle("%")]);
  await sql("DELETE FROM enonces WHERE cle LIKE ?", [cle("%")]);
  await sql("DELETE FROM sources_import_journal WHERE import_id IN (SELECT id FROM sources_imports WHERE paquet_origine LIKE ?)", [`${ORIGINE}%`]);
  await sql("DELETE FROM sources_imports WHERE paquet_origine LIKE ?", [`${ORIGINE}%`]);
}

const enonce = (n: string, reste: object = {}) => ({ cle: cle(n), assertion: `Affirmation ${n} ${J}`, statut: "Canonique", ...reste });
const paquet = (nom: string, enonces: object[]) => JSON.stringify({ format: "perfumum-lot-notion/1", origine: `${ORIGINE} ${nom}`, cree_le: "2026-12-28", enonces });
const importer = async (texte: string) => {
  const apercu = await admin().sourcesTed.apercu({ texte });
  expect(apercu.erreurs).toEqual([]);
  return { apercu, ...(await admin().sourcesTed.appliquer({ texte, empreinte: apercu.empreinte })) };
};

const A = paquet("A", [enonce("A1", { nature_du_lien: "attesté", portee: `Un lot, voir ${LIEN_NOTES}`, reference_verifiee: `Durand 2020 ${LIEN_NOTES}`, sources_texte: SECRET }), enonce("A2", { statut: "Candidate" }), enonce("A3"), enonce("A4", { statut: "Rejetée" })]);
const B_ENONCES = [enonce("B1"), enonce("B2", { statut: "À vérifier" }), enonce("B4")];
const B = paquet("B", [...B_ENONCES, enonce("B3", { publication: "masqué", portee: "Une seule cuisson" })]);
let importA = 0;
let importB = 0;

beforeAll(async () => {
  await nettoyer();
  importA = (await importer(A)).importId;
  const b = await importer(B);
  importB = b.importId;
  expect(b.apercu.comptes.masques).toEqual({ total: 1, nouveaux: 1, jamaisDecides: 0, publicsParLaRegle: 0, reglesALaMain: 0 });
  expect(b.journal).toContainEqual(expect.objectContaining({ action: "masque", objet: "enonce", cle: cle("B3") }));
  await admin().sourcesTed.enonces.publier({ id: (await enBase("B4")).id, publique: false });
}, 60_000);
afterAll(nettoyer);

describe("la règle, import par import", () => {
  it("l'import écrit les trois champs, et le masque ; rien n'est public", async () => {
    expect(await enBase("A1")).toMatchObject({ nature_du_lien: "attesté", publique: 0, publie_par: null, import_id: importA });
    const b3 = await enBase("B3");
    expect(b3).toMatchObject({ portee: "Une seule cuisson", publique: 0, publie_par: createAdminContext().user!.id });
    expect(b3.publie_le).not.toBeNull();
  });

  it("sans import, l'aperçu rend une ligne par import et n'écrit rien ; avec, la liste de ses énoncés en attente", async () => {
    const sans = await admin().sourcesTed.enonces.apercuRegle();
    expect(sans.choisi).toBeNull();
    const ligne = (id: number) => sans.imports.find((i: any) => i.importId === id);
    expect(ligne(importA)).toMatchObject({ origine: `${ORIGINE} A`, enonces: 4, publics: 0, enAttente: 3 });
    expect(ligne(importB)).toMatchObject({ enonces: 4, publics: 0, enAttente: 2 });
    expect(ligne(importA).date).not.toBeNull();
    const { choisi } = await admin().sourcesTed.enonces.apercuRegle({ importId: importA });
    expect(choisi).toMatchObject({ importId: importA, total: 3 });
    expect(choisi.enonces.map((e: any) => [e.cle, e.statut, e.affirmation])).toEqual([
      [cle("A1"), "Canonique", `Affirmation A1 ${J}`],
      [cle("A2"), "Candidate", `Affirmation A2 ${J}`],
      [cle("A3"), "Canonique", `Affirmation A3 ${J}`],
    ]);
    expect(choisi.parStatut).toEqual([{ valeur: "Canonique", n: 2 }, { valeur: "Candidate", n: 1 }]);
    expect((await enBase("A1")).publique).toBe(0);
  });

  it("les filtres : état de publication, import, nature du lien", async () => {
    const liste = async (f: object) => (await admin().sourcesTed.enonces.liste({ q: J, ...f })).lignes.map((e: any) => e.cle.split("#")[1]);
    expect(await liste({ publication: "en_attente" })).toEqual(["A1", "A2", "A3", "B1", "B2"]);
    expect(await liste({ publication: "masques" })).toEqual(["A4", "B3", "B4"]);
    expect(await liste({ importId: importB })).toEqual(["B1", "B2", "B3", "B4"]);
    expect(await liste({ importId: importB, publication: "en_attente" })).toEqual(["B1", "B2"]);
    expect(await liste({ importId: "aucun" })).toEqual([]);
    expect(await liste({ natureDuLien: "attesté" })).toEqual(["A1"]);
    expect(await liste({ natureDuLien: "aucune" })).toHaveLength(7);
    const f = await admin().sourcesTed.enonces.filtres();
    expect(f.naturesDuLien).toContainEqual({ valeur: "attesté", n: expect.any(Number) });
    expect(f.imports).toContainEqual(expect.objectContaining({ importId: importA, n: 4 }));
    expect(await admin().sourcesTed.enonces.lire({ id: (await enBase("A1")).id })).toMatchObject({ natureDuLien: "attesté", portee: `Un lot, voir ${LIEN_NOTES}`, importId: importA });
  });

  it("publie exactement les trois énoncés de A, au nombre attendu ; B est intact", async () => {
    const regle = (o: object) => admin().sourcesTed.enonces.appliquerRegle(o);
    const avantB = await sql("SELECT * FROM enonces WHERE import_id = ? ORDER BY id", [importB]);
    await expect(regle({ attendu: 3 })).rejects.toMatchObject({ code: "BAD_REQUEST" });
    await expect(regle({ importId: importA, attendu: 5 })).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await enBase("A1")).publique).toBe(0);
    expect(await regle({ importId: importA, attendu: 3 })).toEqual({ publies: 3 });
    expect((await sql("SELECT cle FROM enonces WHERE publique = 1 AND cle LIKE ? ORDER BY cle", [cle("%")])).map(r => r.cle)).toEqual(["A1", "A2", "A3"].map(cle));
    expect(await enBase("A1")).toMatchObject({ publie_par: 0 });
    expect((await archives("A1")).at(-1).valeurs).toMatchObject({ publique: 0 });
    expect(await sql("SELECT * FROM enonces WHERE import_id = ? ORDER BY id", [importB])).toEqual(avantB);
  });

  it("un visiteur lit les trois champs, sans lien des notes ; jamais les sources, ni un énoncé masqué", async () => {
    const { id } = await enBase("A1");
    const carte = await visiteur().enonces.carte({ id });
    expect(carte.enonce).toMatchObject({ natureDuLien: "attesté", portee: "Un lot, voir [lien retiré]", referenceVerifiee: "Durand 2020 [lien retiré]" });
    const liste = await visiteur().enonces.liste({ q: J });
    expect(liste.lignes.find((l: any) => l.id === id)).toMatchObject({ natureDuLien: "attesté", portee: "Un lot, voir [lien retiré]", referenceVerifiee: "Durand 2020 [lien retiré]" });
    expect(liste.lignes.find((l: any) => l.id !== id)).toMatchObject({ natureDuLien: null, portee: null, referenceVerifiee: null });
    for (const r of [carte, liste]) for (const interdit of [SECRET, "notion.so", "sourcesTexte", "importId"]) expect(JSON.stringify(r)).not.toContain(interdit);
    expect(liste.total).toBe(3);
    for (const n of ["B1", "B3", "A4"]) await expect(visiteur().enonces.carte({ id: (await enBase(n)).id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

describe("repasser un paquet", () => {
  it("B à l'identique : « inchangé », aucune ligne réécrite", async () => {
    const avant = await sql("SELECT * FROM enonces WHERE import_id = ? ORDER BY id", [importB]);
    const { apercu } = await importer(B);
    expect(apercu.comptes.enonces).toMatchObject({ total: 4, inchanges: 4, remplaces: 0 });
    expect(await sql("SELECT * FROM enonces WHERE import_id = ? ORDER BY id", [importB])).toEqual(avant);
  });

  it("B sans la marque ni les champs : rien n'est démasqué, la portée est gardée ; vide, elle est vidée après archive", async () => {
    await importer(paquet("B", [...B_ENONCES, enonce("B3")]));
    expect(await enBase("B3")).toMatchObject({ publique: 0, portee: "Une seule cuisson" });
    expect((await enBase("B3")).publie_par).not.toBeNull();
    expect((await enBase("B4")).publie_par).not.toBeNull();
    await importer(paquet("B", [enonce("B3", { portee: "" })]));
    expect((await enBase("B3")).portee).toBeNull();
    expect((await archives("B3")).at(-1).valeurs).toMatchObject({ portee: "Une seule cuisson" });
  });

  it("« masqué » sur un énoncé en attente, public par la règle, publié à la main", async () => {
    await admin().sourcesTed.enonces.publier({ id: (await enBase("A3")).id, publique: true });
    const { apercu, journal } = await importer(paquet("C", [enonce("B1", { publication: "masqué" }), enonce("A2", { statut: "Candidate", publication: "masqué" }), enonce("A3", { publication: "masqué" })]));
    expect(apercu.comptes.masques).toEqual({ total: 3, nouveaux: 0, jamaisDecides: 1, publicsParLaRegle: 1, reglesALaMain: 1 });
    expect(apercu.publicsMasques).toEqual([{ cle: cle("A2"), assertion: `Affirmation A2 ${J}` }]);
    expect(apercu.conflits).toEqual([expect.objectContaining({ cle: cle("A3"), message: expect.stringMatching(/publié à la main/) })]);
    expect(journal.filter((l: any) => l.action === "masque").map((l: any) => l.cle)).toEqual([cle("B1"), cle("A2")]);
    for (const n of ["B1", "A2"]) {
      expect(await enBase(n), n).toMatchObject({ publique: 0, publie_par: createAdminContext().user!.id });
      expect((await archives(n)).at(-1).raison, n).toContain("publication");
    }
    expect((await archives("A2")).at(-1).valeurs).toMatchObject({ publique: 1, publie_par: 0 });
    expect(await enBase("A3")).toMatchObject({ publique: 1 });
    await expect(visiteur().enonces.carte({ id: (await enBase("A2")).id })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("un compte inconnu ne peut pas appliquer un paquet qui masque ; rien n'est écrit", async () => {
    const texte = paquet("D", [enonce("D1", { publication: "masqué" })]);
    await expect(withMysqlConnection(conn => appliquerImport(conn, texte, { empreinteAttendue: empreinteDuTexte(texte), userId: null }))).rejects.toThrow(/compte/);
    expect(await enBase("D1")).toBeUndefined();
  });
});

describe("le script s1-publier-enonces", () => {
  const lancer = (o: object) => withMysqlConnection(conn => executer(conn, o)) as Promise<any>;

  it("--liste : la table par import, celle de l'administration ; --import : la liste ; --appliquer : cet import seulement", async () => {
    const table = await lancer({});
    const vue = (i: any) => [i.importId, i.enonces, i.publics, i.enAttente];
    expect(table.imports.map(vue)).toEqual((await admin().sourcesTed.enonces.apercuRegle()).imports.map(vue));
    expect((await lancer({ importId: importB })).enonces.map((e: any) => e.cle)).toEqual([cle("B2")]);
    expect((await enBase("B2")).publique).toBe(0);
    await expect(lancer({ appliquer: true, importId: importB, attendu: 2 })).rejects.toThrow(/relire/);
    expect(await lancer({ appliquer: true, importId: importB, attendu: 1 })).toMatchObject({ ecrits: 1 });
    expect(await enBase("B2")).toMatchObject({ publique: 1, publie_par: 0 });
    expect(await enBase("B3")).toMatchObject({ publique: 0 });
  });
});

describe("la migration et son retour, dans une base jetable", () => {
  const BASE = "perfumum_i1_retour_test";
  const DOSSIER = path.resolve(import.meta.dirname, "../deploy/schema/migrations");
  const lireFichier = (f: string) =>
    fs.readFileSync(path.join(DOSSIER, f), "utf8").split("\n").filter(l => !l.trim().startsWith("--")).join("\n").split(/;\s*(?:\n|$)/).map(i => i.trim()).filter(Boolean);
  /** « Existe déjà », « n'existe pas » : ce que « IF [NOT] EXISTS » passe sous silence, et que MySQL 8 ne sait pas écrire. */
  const DEJA_FAIT = new Set(["ER_DUP_FIELDNAME", "ER_DUP_KEYNAME", "ER_CANT_DROP_FIELD_OR_KEY"]);

  it("jouée deux fois, retirée deux fois, rejouée : rien d'autre ne change", async () => {
    const url = new URL(process.env.DATABASE_URL!);
    const source = decodeURIComponent(url.pathname.slice(1));
    const conn = await mysql.createConnection({ uri: url.toString() });
    try {
      const [[{ version }]] = (await conn.query("SELECT VERSION() AS version")) as any;
      const tidb = /tidb/i.test(version);
      await conn.query(`DROP DATABASE IF EXISTS \`${BASE}\``);
      await conn.query(`CREATE DATABASE \`${BASE}\``);
      await conn.query(`USE \`${BASE}\``);
      for (const t of ["enonces", "litterature_liens"]) await conn.query(`CREATE TABLE \`${t}\` LIKE \`${source}\`.\`${t}\``);
      const jouer = async (f: string) => {
        for (const instruction of lireFichier(f)) {
          // TiDB joue le fichier tel quel ; sur MySQL, « IF [NOT] EXISTS » est retiré et l'erreur qu'il tait est tue.
          if (tidb) await conn.query(instruction);
          else
            await conn.query(migrationPourLeServeur(instruction, version).replace(/ IF EXISTS/g, "")).catch(e => {
              if (!DEJA_FAIT.has(e.code)) throw e;
            });
        }
      };
      const structure = async () => {
        const [c] = await conn.query("SELECT TABLE_NAME AS t, COLUMN_NAME AS c, COLUMN_TYPE AS d, IS_NULLABLE AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = ? ORDER BY 1, 2", [BASE]);
        const [i] = await conn.query("SELECT TABLE_NAME AS t, INDEX_NAME AS i, SEQ_IN_INDEX AS s, COLUMN_NAME AS c FROM information_schema.STATISTICS WHERE TABLE_SCHEMA = ? ORDER BY 1, 2, 3", [BASE]);
        return { colonnes: (c as any[]).map(x => `${x.t}.${x.c} ${x.d} ${x.n}`), index: (i as any[]).map(x => `${x.t}.${x.i} ${x.s} ${x.c}`) };
      };
      const COLONNES = ["enonces.nature_du_lien varchar(100) YES", "enonces.portee text YES", "enonces.reference_verifiee text YES"];
      const INDEX = ["litterature_liens.litterature_liens_entite2_idx 1 entite_type", "litterature_liens.litterature_liens_entite2_idx 2 entite_id2"];
      const avec = await structure();
      expect(avec.colonnes).toEqual(expect.arrayContaining(COLONNES));
      expect(avec.index).toEqual(expect.arrayContaining(INDEX));
      for (let n = 0; n < 2; n++) {
        await jouer("2026-12-28-lot-i1-import-retour.sql");
        expect(await structure()).toEqual({ colonnes: avec.colonnes.filter(c => !COLONNES.includes(c)), index: avec.index.filter(i => !INDEX.includes(i)) });
      }
      for (let n = 0; n < 2; n++) {
        await jouer("2026-12-28-lot-i1-import.sql");
        expect(await structure()).toEqual(avec);
      }
    } finally {
      await conn.query(`DROP DATABASE IF EXISTS \`${BASE}\``).catch(() => undefined);
      await conn.end();
    }
  }, 60_000);
});
