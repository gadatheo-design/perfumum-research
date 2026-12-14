/**
 * deploy/verifier-tidb.mjs ne fait que lire, et ne montre jamais l'adresse
 * de la base.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  allStatements,
  indexQueries,
  naturalOrderProbeSql,
  ORDRE_NATUREL_ATTENDU,
  readOnly,
  runChecks,
  scrub,
  timedQueries,
  type QueryConnection,
} from "./verifier-tidb";
import { couplesCreesParL3Sql, EXCLUSIVE_DEFAULT_STATUSES, exclusiveMoleculesSql } from "./db/verifiableQueries";

const URL_FICTIVE = "mysql://compte.root:MotDePasse123@passerelle.exemple.test:4000/base_secrete?ssl={}";

describe("lecture seule", () => {
  it("toutes les instructions du script sont des SELECT, des SHOW ou des EXPLAIN SELECT", () => {
    const statements = allStatements();
    expect(statements.length).toBeGreaterThan(25);
    for (const sql of statements) {
      expect(() => readOnly(sql), sql.slice(0, 60)).not.toThrow();
      expect(sql.trimStart()).toMatch(/^(SELECT|SHOW|EXPLAIN\s+SELECT)\b/i);
    }
  });

  it.each([
    "UPDATE molecules SET name = 'x'",
    "DELETE FROM molecules",
    "INSERT INTO molecules (name) VALUES ('x')",
    "REPLACE INTO molecules (name) VALUES ('x')",
    "CREATE INDEX i ON molecules (name)",
    "DROP TABLE molecules",
    "TRUNCATE molecules",
    "ALTER TABLE molecules ADD c int",
    "SET SESSION group_concat_max_len = 1",
    "CALL p()",
    "EXPLAIN ANALYZE SELECT * FROM molecules",
    "EXPLAIN UPDATE molecules SET name = 'x'",
    "SELECT 1; DROP TABLE molecules",
    "/* lecture */ DELETE FROM molecules",
    "-- lecture\nDELETE FROM molecules",
    "SELECT * FROM molecules INTO OUTFILE '/tmp/x'",
    "SELECT * FROM molecules FOR UPDATE",
  ])("refuse : %s", sql => {
    expect(() => readOnly(sql)).toThrow(/lecture seule/);
  });

  it("le module n'envoie rien à la base sans passer par readOnly()", () => {
    const source = fs.readFileSync(path.resolve(import.meta.dirname, "verifier-tidb.ts"), "utf8");
    const calls = [...source.matchAll(/\.query\(([^)]{0,40})/g)].map(m => m[1]);
    expect(calls.length).toBeGreaterThanOrEqual(2);
    for (const call of calls) expect(call.startsWith("readOnly(")).toBe(true);
    expect(source).not.toMatch(/\.execute\(/);
  });

  it("chaque index proposé a sa requête, et chaque procédure de l'étape 5 les siennes", () => {
    const proposals = fs.readFileSync(
      path.resolve(import.meta.dirname, "..", "deploy/schema/propositions-index-lot-b.sql"),
      "utf8"
    );
    const proposed = [...proposals.matchAll(/^CREATE INDEX \w+ ON (\w+)/gm)].map(m => m[1]);
    const covered = indexQueries().map(q => q.index).join(" ");
    for (const table of proposed) expect(covered).toContain(table);
    expect(timedQueries().map(t => t.procedure)).toEqual([
      "referenceEntityLinks.suggestLinks",
      "referenceCitations.getStats",
      "referenceCitations.getGraph",
      "referenceCitations.list",
      "referenceEntityLinks.getAll",
      "moleculesQid.batchValidateQids",
      "molecules.getUnenrichedForChEBI",
      "phyloBatch.getCoverageReport",
      "lotusEnrichment.getGenusSpecies",
    ]);
  });
});

describe("rien n'identifie la base dans la sortie", () => {
  it("retire l'adresse, l'hôte, le compte, le mot de passe et le nom de la base", () => {
    const text = `échec vers passerelle.exemple.test:4000 (compte.root / MotDePasse123), Table 'base_secrete.x' ; ${URL_FICTIVE} ; 10.2.3.4:4000`;
    const clean = scrub(text, URL_FICTIVE);
    for (const secret of ["passerelle", "exemple.test", "compte.root", "MotDePasse123", "base_secrete", "mysql://", "10.2.3.4"]) {
      expect(clean).not.toContain(secret);
    }
  });

  it("même quand la base répond par une erreur qui les cite", async () => {
    const sent: string[] = [];
    const conn: QueryConnection = {
      async query(sql) {
        sent.push(sql);
        throw Object.assign(new Error(`connect ECONNREFUSED passerelle.exemple.test:4000`), {
          code: "ECONNREFUSED",
          sqlMessage: "Table 'base_secrete.molecules' doesn't exist",
        });
      },
    };
    const lines: string[] = [];
    const tally = await runChecks(conn, line => lines.push(line), URL_FICTIVE);
    expect(tally.ecarts).toBeGreaterThan(10);
    expect(lines.join("\n")).not.toMatch(/passerelle|exemple\.test|base_secrete|MotDePasse|compte\.root/);
    for (const line of lines) expect(line).toMatch(/^(OK   |ÉCART|INFO )  /);
    for (const sql of sent) expect(() => readOnly(sql)).not.toThrow();
  });
});

describe("contrôles", () => {
  it("OK quand la base donne les valeurs attendues, ÉCART sinon", async () => {
    const answer = (groupConcat: number, warnings: number): QueryConnection => ({
      async query(sql) {
        if (/group_concat_max_len/.test(sql)) return [[{ valeur: groupConcat }], null];
        if (/^SHOW WARNINGS/.test(sql)) return [Array.from({ length: warnings }, () => ({ Code: 1260 })), null];
        if (/links_without_source/.test(sql)) {
          return [Array.from({ length: 135 }, (_, i) => ({ total_plant_count: i === 0 ? 2 : 1 })), null];
        }
        if (/AS essai_ordre/.test(sql)) return [ORDRE_NATUREL_ATTENDU.map(name => ({ name })), null];
        return [[], null];
      },
    });
    const good: string[] = [];
    expect(await runChecks(answer(1_048_576, 0), l => good.push(l))).toMatchObject({ ecarts: 0 });
    expect(good[0]).toBe("OK     @@session.group_concat_max_len : 1048576 (attendu 1048576)");
    expect(good[1]).toContain("135 (attendu 135)");
    expect(good[2]).toContain("134 (attendu 134)");

    const bad: string[] = [];
    const tally = await runChecks(answer(1024, 3), l => bad.push(l));
    expect(tally.ecarts).toBe(4); // le réglage, puis trois requêtes aux listes coupées
    expect(bad[0]).toBe("ÉCART  @@session.group_concat_max_len : 1024 (attendu 1048576)");
    expect(bad.filter(l => l.includes("avertissements 1260")).every(l => l.startsWith("ÉCART"))).toBe(true);
  });
});

describe("molécules exclusives après LOTUS (lot L3, 14.12)", () => {
  /**
   * « Appliquer » de la méthode A crée des couples dans plant_molecules : le nombre de molécules
   * exclusives change avec LOTUS. Les valeurs relevées le 14.11 (135, 134) restent vérifiées sur
   * le socle, les couples que le lot L3 n'a pas créés ; la valeur avec LOTUS est dite à part,
   * en ligne INFO, sans compter comme un écart.
   */
  const reponse = (opts: { socle: number; avecLotus: number; tableL3?: boolean; couplesCrees?: number }): QueryConnection => ({
    async query(sql) {
      if (/group_concat_max_len/.test(sql)) return [[{ valeur: 1_048_576 }], null];
      if (/^SHOW TABLES LIKE 'litterature_liens'/.test(sql)) return [opts.tableL3 === false ? [] : [{ t: "litterature_liens" }], null];
      if (/AS couples_crees/.test(sql)) return [[{ couples_crees: opts.couplesCrees ?? 0 }], null];
      if (/links_without_source/.test(sql)) {
        const n = /couple_cree/.test(sql) ? opts.socle : opts.avecLotus;
        return [Array.from({ length: n }, (_, i) => ({ total_plant_count: i === 0 ? 2 : 1 })), null];
      }
      if (/AS essai_ordre/.test(sql)) return [ORDRE_NATUREL_ATTENDU.map(name => ({ name })), null];
      return [[], null];
    },
  });
  const lignes = async (conn: QueryConnection) => {
    const out: string[] = [];
    const tally = await runChecks(conn, l => out.push(l));
    return { out, tally, exclusives: out.filter(l => l.includes("getExclusiveMolecules")) };
  };

  it("le socle est vérifié contre le relevé ; la valeur avec LOTUS est une ligne INFO, pas un écart", async () => {
    const { tally, exclusives } = await lignes(reponse({ socle: 135, avecLotus: 412, couplesCrees: 5_000 }));
    expect(tally.ecarts).toBe(0);
    expect(exclusives).toContainEqual(expect.stringMatching(/^OK {5}getExclusiveMolecules, socle \(hors couples créés par le lot L3\), molécules : 135 \(attendu 135\)$/));
    expect(exclusives).toContainEqual(expect.stringMatching(/^OK .*socle.*reliées à une seule plante : 134 \(attendu 134\)$/));
    const info = exclusives.find(l => l.startsWith("INFO "));
    expect(info).toMatch(/avec les couples du lot L3 \(5000 couples créés\) : 412 molécules, 411 reliées à une seule plante/);
    expect(info).toMatch(/change avec LOTUS/);
  });

  it("un écart du socle reste un écart, quoi que LOTUS ait ajouté", async () => {
    const { tally, exclusives } = await lignes(reponse({ socle: 140, avecLotus: 412, couplesCrees: 5_000 }));
    expect(tally.ecarts).toBe(2);
    expect(exclusives.filter(l => l.startsWith("ÉCART"))).toHaveLength(2);
  });

  it("sans la table du lot L3, le socle est toute la table", async () => {
    const { tally, exclusives } = await lignes(reponse({ socle: 999, avecLotus: 135, tableL3: false }));
    expect(tally.ecarts).toBe(0);
    expect(exclusives).toContainEqual(expect.stringMatching(/socle.*molécules : 135 \(attendu 135\)/));
    expect(exclusives.find(l => l.startsWith("INFO "))).toMatch(/litterature_liens absente/);
  });

  it("les requêtes du socle ne font que lire, et sont dans la liste des requêtes du vérificateur", () => {
    const socle = exclusiveMoleculesSql(EXCLUSIVE_DEFAULT_STATUSES.length, { horsLotL3: true });
    expect(socle).toMatch(/couple_cree/);
    expect(() => readOnly(socle)).not.toThrow();
    expect(allStatements()).toContain(socle);
    expect(allStatements()).toContain(couplesCreesParL3Sql());
    expect(() => readOnly(couplesCreesParL3Sql())).not.toThrow();
  });
});

describe("ordre alphabétique naturel (lot P)", () => {
  const answer = (names: string[] | Error): QueryConnection => ({
    async query(sql) {
      if (/AS essai_ordre/.test(sql)) {
        if (names instanceof Error) throw names;
        return [names.map(name => ({ name })), null];
      }
      if (/group_concat_max_len/.test(sql)) return [[{ valeur: 1_048_576 }], null];
      if (/links_without_source/.test(sql)) {
        return [Array.from({ length: 135 }, (_, i) => ({ total_plant_count: i === 0 ? 2 : 1 })), null];
      }
      if (/FROM molecules ORDER BY/.test(sql)) return [[{ name: "acétone" }, { name: "α-Pinène" }], null];
      return [[], null];
    },
  });
  const lineOf = async (names: string[] | Error) => {
    const lines: string[] = [];
    await runChecks(answer(names), line => lines.push(line));
    return lines.find(line => line.includes("ordre alphabétique naturel, collation")) ?? "";
  };

  it("la requête d'essai ne lit que des valeurs écrites dans son texte, et sélectionne la colonne triée avec un LIMIT", () => {
    const sql = naturalOrderProbeSql();
    expect(() => readOnly(sql)).not.toThrow();
    expect(sql).not.toMatch(/\bFROM\s+(molecules|plants|recettes)\b/i);
    expect(sql).toMatch(/^SELECT name FROM \(/);
    expect(sql).toMatch(/LIMIT \d+$/);
    expect(allStatements()).toContain(sql);
  });

  it("OK quand la base range dans l'ordre naturel", async () => {
    expect(await lineOf(ORDRE_NATUREL_ATTENDU)).toMatch(/^OK   /);
  });

  it("ÉCART quand elle range par codes de caractères, ou refuse la collation", async () => {
    const binaire = [...ORDRE_NATUREL_ATTENDU].sort((a, b) => Buffer.compare(Buffer.from(a), Buffer.from(b)));
    expect(await lineOf(binaire)).toMatch(/^ÉCART/);
    expect(await lineOf(new Error("Unknown collation: 'utf8mb4_unicode_ci'"))).toMatch(/^ÉCART.*Unknown collation/);
  });

  it("montre les premières molécules dans l'ordre naturel", async () => {
    const lines: string[] = [];
    await runChecks(answer(ORDRE_NATUREL_ATTENDU), line => lines.push(line));
    expect(lines.find(line => line.includes("premières molécules"))).toContain("acétone, α-Pinène");
  });
});
