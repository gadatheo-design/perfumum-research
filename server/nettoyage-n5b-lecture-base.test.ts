/**
 * Lot N5b-1 : deploy/nettoyage/n5b-pubchem-lecture.mjs sur la base de test. Molécules inventées
 * (9 861 001 à 9 861 019), retirées à la fin ; PubChem rejoué (server/test-support/n5b/).
 *
 * Ce que lit le script dans la base : les fiches de l'annexe, dans son ordre, et les absentes ; les
 * noms qui sont un identifiant Wikidata, et eux seuls. Il ne fait que des SELECT : la base est la
 * même après la lecture.
 */
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./db/mysqlPool";
import { cloner, lignes } from "./test-support/nettoyageLignes";
import { FICHES_IDENTITES, FICHES_NOMS_QID } from "./test-support/n5b/fiches";
import { horloge, serviceEnregistre } from "./test-support/n5b/service";
// @ts-expect-error — script .mjs sans déclarations de types
import * as lecture from "../deploy/nettoyage/n5b-pubchem-lecture.mjs";

const ID = 9_861_000;
const ENTRE: [number, number] = [ID, ID + 999];
const ABSENTE = ID + 99;

const annexe = () => [
  ...FICHES_IDENTITES.map(f => ({ molecule: ID + f.decalage, motif: f.motif })),
  { molecule: ABSENTE, motif: "nom en double" },
];

async function nettoyer(conn: PoolConnection) {
  await conn.query("DELETE FROM molecules WHERE id BETWEEN ? AND ?", ENTRE);
}

beforeAll(async () => {
  await withMysqlConnection(async conn => {
    await nettoyer(conn);
    for (const f of FICHES_IDENTITES) {
      const { decalage, motif: _m, avis: _a, raison: _r, ...colonnes } = f;
      await cloner(conn, "molecules", { id: ID + decalage, ...colonnes }, ID);
    }
    for (const f of FICHES_NOMS_QID) {
      await cloner(conn, "molecules", { id: ID + f.decalage, name: f.name, inchi_key: f.inchi_key, pubchem_cid: f.pubchem_cid }, ID);
    }
  });
}, 60_000);

afterAll(() => withMysqlConnection(nettoyer));

/** Une connexion qui garde chaque requête envoyée. */
function espion(conn: PoolConnection) {
  const requetes: string[] = [];
  const c = {
    query: (sql: string, params?: unknown[]) => {
      requetes.push(sql);
      return conn.query(sql, params);
    },
  };
  return { c, requetes };
}

const empreinte = (conn: PoolConnection) =>
  lignes(
    conn,
    `SELECT COUNT(*) AS n, SUM(CRC32(CONCAT_WS('|', id, name, COALESCE(name_en, ''), COALESCE(chemicalFormula, ''), COALESCE(formula, ''),
            COALESCE(pubchem_cid, ''), COALESCE(cas_number, ''), COALESCE(inchi_key, '')))) AS h,
            (SELECT COUNT(*) FROM archive_valeurs) AS archives
       FROM molecules WHERE id BETWEEN ? AND ?`,
    ENTRE
  );

function pubchemRejoue() {
  const h = horloge();
  const service = serviceEnregistre({ maintenant: h.maintenant });
  return { service, pubchem: lecture.creerPubchem({ fetch: service.fetch, attendre: h.attendre, maintenant: h.maintenant }) };
}

describe("ce que le script lit dans la base", () => {
  it("identites : les fiches de l'annexe, dans son ordre, et les absentes à part", () =>
    withMysqlConnection(async conn => {
      const { fiches, absentes } = await lecture.chargerIdentites(conn, annexe());
      expect(fiches.map((f: { id: number }) => f.id)).toEqual(FICHES_IDENTITES.map(f => ID + f.decalage));
      expect(absentes).toEqual([{ id: ABSENTE, motif: "nom en double" }]);
      const deux = fiches[1];
      expect(deux).toMatchObject({ chemicalFormula: "C15H26", formula: "C₁₅H₂₄", pubchem_cid: 5315468, cas_number: "70286-32-7", name_en: null, motif: "lot des 17-18 mars" });
      expect(fiches[0].name_en).toBe("Aldehyde C-12 MNA");
    }));

  it("identites : l'annexe du dépôt se lit en entier (toutes absentes de la base de test)", () =>
    withMysqlConnection(async conn => {
      const r = await lecture.chargerIdentites(conn, lecture.lireLAnnexe());
      expect(r.fiches.length + r.absentes.length).toBe(158);
    }));

  it("noms-qid : les noms « Q » suivi de chiffres, et eux seuls", () =>
    withMysqlConnection(async conn => {
      const fiches = await lecture.chargerNomsQid(conn, { entre: ENTRE });
      expect(fiches.map((f: { name: string }) => f.name)).toEqual(FICHES_NOMS_QID.filter(f => f.accord !== null).map(f => f.name));
      expect(fiches[0]).toMatchObject({ id: ID + 11, inchi_key: "LHGVFZTZFXWLCP-UHFFFAOYSA-N", pubchem_cid: 460 });
    }));
});

describe("le script ne fait que lire", () => {
  for (const famille of lecture.FAMILLES as string[]) {
    it(`${famille} : rien que des SELECT, et la base est la même après`, () =>
      withMysqlConnection(async conn => {
        const avant = await empreinte(conn);
        const { c, requetes } = espion(conn);
        const sortie: string[] = [];
        const r = await lecture.executer(c, { famille, annexe: annexe(), entre: ENTRE, pubchem: pubchemRejoue().pubchem, ecrire: (l: string) => sortie.push(l), maintenant: () => 0 });
        expect(requetes.length).toBeGreaterThan(0);
        for (const sql of requetes) expect(sql.trimStart()).toMatch(/^SELECT\b/);
        expect(await empreinte(conn)).toEqual(avant);
        expect(sortie.at(-1)).toBe(
          famille === "identites"
            ? "Fiches : 9 ; lues 8 ; sans réponse 0 ; absentes de la base 1."
            : "Fiches : 5 ; lues 5 ; sans réponse 0."
        );
        expect(r.sansReponse).toBe(0);
      }));
  }
});
