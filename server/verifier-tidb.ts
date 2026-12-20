/**
 * Contrôles en LECTURE SEULE de la base déployée (lot B).
 *
 * Lancement, dans le Shell de Render, après déploiement :
 *     node deploy/verifier-tidb.mjs
 * La base visée est celle de DATABASE_URL, par le pool de l'application
 * (createAppPool) : mêmes réglages de session que le site.
 *
 * Ce module n'envoie que des SELECT, des SHOW et des EXPLAIN (jamais
 * EXPLAIN ANALYZE, qui exécute la requête). Toute instruction passe par
 * `readOnly()`, qui refuse le reste ; server/verifier-tidb.test.ts le vérifie.
 * Seule exception, qui n'est pas de ce module : à l'ouverture de sa
 * connexion, le pool de l'application envoie son réglage habituel
 * `SET SESSION group_concat_max_len` — c'est justement lui qu'on contrôle.
 *
 * Il n'affiche ni DATABASE_URL, ni hôte, ni utilisateur, ni nom de base :
 * tout texte passe par `scrub()` avant d'être écrit.
 *
 * Une ligne par contrôle : « OK » ou « ÉCART », avec la valeur lue. Une ligne
 * « INFO » dit une valeur sans la juger (molécules exclusives avec les couples
 * de LOTUS, lot L3) : elle ne compte ni comme OK ni comme écart.
 */
import { COLLATION_NATURELLE, cleNaturelleSql } from "./db/ordreNaturel";
import {
  crossDomainMoleculesSql,
  endangeredPlantsSql,
  ENDANGERED_STATUSES,
  EXCLUSIVE_DEFAULT_STATUSES,
  couplesCreesParL3Sql,
  CITATIONS_ENTRE_FICHES_SQL,
  exclusiveMoleculesSql,
} from "./db/verifiableQueries";

// ── Garde de lecture seule ───────────────────────────────────────────────────

/** Retire les commentaires SQL de tête. */
function stripLeadingComments(sql: string): string {
  let text = sql.trimStart();
  for (;;) {
    if (text.startsWith("--")) text = text.slice(text.indexOf("\n") + 1 || text.length).trimStart();
    else if (text.startsWith("/*")) text = text.slice(text.indexOf("*/") + 2 || text.length).trimStart();
    else return text;
  }
}

/**
 * Rend l'instruction telle quelle si elle ne fait que lire ; lève sinon.
 * Refusés : tout ce qui n'est pas SELECT, SHOW ou EXPLAIN SELECT ; plusieurs
 * instructions à la suite ; EXPLAIN ANALYZE ; SELECT … INTO et les verrous.
 */
export function readOnly(sql: string): string {
  const text = stripLeadingComments(sql);
  const body = text.replace(/;\s*$/, "");
  if (body.includes(";")) throw new Error("lecture seule : une seule instruction à la fois");
  const explain = /^EXPLAIN\s+/i.exec(body);
  const statement = explain ? body.slice(explain[0].length) : body;
  if (explain && !/^SELECT\b/i.test(statement)) {
    throw new Error("lecture seule : EXPLAIN n'est accepté que devant un SELECT");
  }
  if (!explain && !/^(SELECT|SHOW)\b/i.test(statement)) {
    throw new Error(`lecture seule : instruction refusée (${statement.slice(0, 20)}…)`);
  }
  if (/\bINTO\s+(OUTFILE|DUMPFILE|@)/i.test(statement) || /\bFOR\s+(UPDATE|SHARE)\b/i.test(statement)) {
    throw new Error("lecture seule : SELECT … INTO et les verrous sont refusés");
  }
  return sql;
}

/** Retire d'un texte tout ce qui identifie la base (hôte, compte, mot de passe, nom). */
export function scrub(text: string, databaseUrl: string | undefined): string {
  let out = text;
  if (databaseUrl) {
    try {
      const url = new URL(databaseUrl);
      const parts = [
        databaseUrl,
        url.host,
        url.hostname,
        decodeURIComponent(url.password),
        decodeURIComponent(url.username),
        decodeURIComponent(url.pathname.replace(/^\//, "")),
      ].filter(part => part && part.length >= 3);
      for (const part of parts.sort((a, b) => b.length - a.length)) out = out.split(part).join("…");
    } catch {
      /* adresse illisible : rien à retirer de plus */
    }
  }
  // Filet : toute adresse de base ou adresse IP restante.
  return out.replace(/mysql:\/\/\S+/gi, "…").replace(/\b\d{1,3}(\.\d{1,3}){3}(:\d+)?\b/g, "…");
}

// ── Requêtes rejouées ────────────────────────────────────────────────────────

export interface Statement {
  sql: string;
  params?: unknown[];
}

/** Genre botanique des requêtes par genre (VERIF_GENRE pour en changer). */
const genus = () => (process.env.VERIF_GENRE ?? "Lavandula").replace(/[^\p{L} -]/gu, "").slice(0, 60) || "Lavandula";

/**
 * Lot N4a : reference_citations est vidée (deux citations impossibles) ; referenceCitations lit
 * les citations entre fiches de bibliography_cross_citations, par la requête même de l'application.
 */
const CITATIONS_ENTRE_FICHES = `(${CITATIONS_ENTRE_FICHES_SQL}) cc`;
const CITATIONS_LIST: Statement = {
  sql: `SELECT cc.* FROM ${CITATIONS_ENTRE_FICHES} ORDER BY cc.fetched_at DESC, cc.id DESC LIMIT 100`,
};
const ENTITY_LINKS_ALL: Statement = {
  sql: `SELECT l.id, l.reference_id, l.entity_type, l.entity_id, l.link_type, l.relevance_score, l.notes,
               r.title, r.authors, r.year
          FROM reference_entity_links l
          LEFT JOIN v3_references r ON r.id = l.reference_id
         ORDER BY l.relevance_score DESC
         LIMIT 500`,
};
const plantsOfGenus = (): Statement => ({
  sql: "SELECT id, name, latin_name FROM plants WHERE latin_name LIKE ? OR latin_name = ? LIMIT 200",
  params: [`${genus()} %`, genus()],
});
const QIDS_TO_VALIDATE: Statement = {
  sql: `SELECT id, name, cas_number, iupac_name, wikidata_qid, family FROM molecules
         WHERE cas_number IS NOT NULL AND cas_number != '' AND wikidata_qid IS NOT NULL AND wikidata_qid != ''
         ORDER BY RAND() LIMIT 50`,
};
const UNENRICHED_CHEBI: Statement = {
  sql: `SELECT id, name FROM molecules
         WHERE pubchem_cid IS NULL AND (chebi_id IS NULL OR chebi_id = '')
         ORDER BY name ASC LIMIT 50`,
};

/**
 * Requêtes citées dans deploy/schema/propositions-index-lot-b.sql, avec
 * l'index proposé pour chacune. Écrites à la main d'après le code : ce sont
 * des équivalents des requêtes construites par Drizzle.
 */
export function indexQueries(): { label: string; index: string; statement: Statement }[] {
  return [
    {
      label: "referenceCitations.list",
      // L'index proposé au lot B visait reference_citations, vidée au lot N4 : sans objet.
      index: "reference_citations (created_at), sans objet depuis le lot N4",
      statement: CITATIONS_LIST,
    },
    { label: "referenceEntityLinks.getAll", index: "reference_entity_links (relevance_score)", statement: ENTITY_LINKS_ALL },
    { label: "phyloBatch.getCoverageReport", index: "plants (latin_name)", statement: plantsOfGenus() },
    { label: "moleculesQid.batchValidateQids", index: "molecules (cas_number), (wikidata_qid)", statement: QIDS_TO_VALIDATE },
    { label: "molecules.getUnenrichedForChEBI", index: "molecules (pubchem_cid, chebi_id)", statement: UNENRICHED_CHEBI },
  ];
}

/**
 * Requêtes SQL des procédures de l'étape 5, sans leurs appels externes.
 * Équivalents écrits à la main, dans l'ordre où la procédure les envoie.
 */
export function timedQueries(): { procedure: string; statements: Statement[] }[] {
  return [
    {
      procedure: "referenceEntityLinks.suggestLinks",
      statements: [
        { sql: "SELECT * FROM v3_references LIMIT 100" },
        { sql: "SELECT id, name, iupac_name, olfactiveProfile, chemical_class FROM molecules ORDER BY id LIMIT 500" },
        { sql: "SELECT * FROM plants ORDER BY id LIMIT 500" },
        {
          sql: `SELECT reference_id, entity_type, entity_id FROM reference_entity_links
                 WHERE entity_type IN ('molecule', 'plant')
                   AND reference_id IN (SELECT id FROM (SELECT id FROM v3_references LIMIT 100) refs)`,
        },
      ],
    },
    {
      procedure: "referenceCitations.getStats",
      statements: [
        { sql: `SELECT COUNT(*) AS total, COUNT(DISTINCT cc.citing_id) AS citing, COUNT(DISTINCT cc.cited_id) AS cited FROM ${CITATIONS_ENTRE_FICHES}` },
        { sql: `SELECT cc.data_source AS source, COUNT(*) AS n FROM ${CITATIONS_ENTRE_FICHES} GROUP BY cc.data_source ORDER BY n DESC` },
        { sql: `SELECT cc.cited_id AS id, COUNT(*) AS n FROM ${CITATIONS_ENTRE_FICHES} GROUP BY cc.cited_id ORDER BY n DESC, cc.cited_id LIMIT 10` },
        { sql: `SELECT cc.citing_id AS id, COUNT(*) AS n FROM ${CITATIONS_ENTRE_FICHES} GROUP BY cc.citing_id ORDER BY n DESC, cc.citing_id LIMIT 10` },
      ],
    },
    { procedure: "referenceCitations.getGraph", statements: [{ sql: `SELECT cc.* FROM ${CITATIONS_ENTRE_FICHES}` }] },
    {
      procedure: "referenceCitations.list",
      statements: [{ sql: `SELECT COUNT(*) AS total FROM ${CITATIONS_ENTRE_FICHES}` }, CITATIONS_LIST],
    },
    { procedure: "referenceEntityLinks.getAll", statements: [ENTITY_LINKS_ALL] },
    { procedure: "moleculesQid.batchValidateQids", statements: [QIDS_TO_VALIDATE] },
    { procedure: "molecules.getUnenrichedForChEBI", statements: [UNENRICHED_CHEBI] },
    { procedure: "phyloBatch.getCoverageReport", statements: [plantsOfGenus()] },
    {
      procedure: "lotusEnrichment.getGenusSpecies",
      statements: [
        { sql: "SELECT id, name, latin_name FROM plants WHERE latin_name LIKE ? ORDER BY latin_name", params: [`${genus()} %`] },
        {
          sql: `SELECT pm.plant_id, COUNT(*) AS total FROM plant_molecules pm
                 WHERE pm.plant_id IN (SELECT id FROM plants WHERE latin_name LIKE ?)
                 GROUP BY pm.plant_id`,
          params: [`${genus()} %`],
        },
      ],
    },
  ];
}

// ── Ordre alphabétique naturel (lot P) ───────────────────────────────────────

/** Noms d'essai, dans l'ordre naturel attendu. */
export const ORDRE_NATUREL_ATTENDU = ["acétone", "α-Pinène", "Benzaldéhyde", "β-Caryophyllène", "Éthanol", "zingérone"];

/**
 * Requête d'essai de la collation : elle ne lit aucune table, seulement des
 * noms écrits dans son texte, rangés par la clé que les listes emploient
 * (server/db/ordreNaturel.ts). La colonne triée est sélectionnée et la
 * requête porte un LIMIT : c'est la forme où TiDB 8.5.0 oublie une collation
 * écrite une seule fois.
 */
export function naturalOrderProbeSql(): string {
  const written = ["zingérone", "Éthanol", "α-Pinène", "Benzaldéhyde", "acétone", "β-Caryophyllène"];
  const rows = written.map((name, index) => `SELECT '${name}'${index === 0 ? " AS name" : ""}`).join(" UNION ALL ");
  return `SELECT name FROM (${rows}) AS essai_ordre ORDER BY ${cleNaturelleSql("name")} LIMIT 10`;
}

/** Les premières molécules dans l'ordre naturel : à lire, pas à compter. */
export function firstMoleculesSql(): string {
  return `SELECT name FROM molecules ORDER BY ${cleNaturelleSql("name")}, id LIMIT 8`;
}

/** Toutes les instructions que ce module peut envoyer (pour le test de lecture seule). */
export function allStatements(): string[] {
  return [
    "SELECT VERSION() AS version",
    "SELECT @@session.group_concat_max_len AS valeur",
    "SHOW WARNINGS",
    exclusiveMoleculesSql(EXCLUSIVE_DEFAULT_STATUSES.length),
    TABLE_L3_SQL,
    exclusiveMoleculesSql(EXCLUSIVE_DEFAULT_STATUSES.length, { horsLotL3: true }),
    couplesCreesParL3Sql(),
    crossDomainMoleculesSql(200),
    endangeredPlantsSql(ENDANGERED_STATUSES.length),
    ...indexQueries().map(q => `EXPLAIN ${q.statement.sql}`),
    ...timedQueries().flatMap(t => t.statements.map(s => s.sql)),
    naturalOrderProbeSql(),
    firstMoleculesSql(),
  ];
}

// ── Contrôles ────────────────────────────────────────────────────────────────

/** Ce dont les contrôles ont besoin : une connexion qui sait exécuter une requête. */
export interface QueryConnection {
  query(sql: string, params?: unknown[]): Promise<[unknown, unknown]>;
}

/** La table des liens du lot L3 existe-t-elle ? (Sa migration est appliquée sur TiDB depuis le 14.12.) */
const TABLE_L3_SQL = "SHOW TABLES LIKE 'litterature_liens'";

/**
 * Chiffres de la copie du 14.11.2026. Les molécules exclusives sont vérifiées sur le socle : les
 * couples que le lot L3 n'a pas créés. Avec les couples de LOTUS, la valeur change : elle est dite
 * à part, en ligne INFO.
 */
export const EXPECTED = {
  groupConcatMaxLen: 1_048_576,
  exclusiveMolecules: 135,
  exclusiveWithOnePlant: 134,
};
/** Au-delà, une requête est signalée (seuil du lot B). */
export const SLOW_MS = 5_000;

type Row = Record<string, unknown>;

function explainSummary(rows: Row[]): string {
  return rows
    .map(row =>
      Object.entries(row)
        .filter(([, value]) => value !== null && value !== undefined && value !== "")
        .map(([key, value]) => `${key}=${String(value).replace(/\s+/g, " ").slice(0, 80)}`)
        .join(" ")
    )
    .join(" | ");
}

export async function runChecks(
  conn: QueryConnection,
  print: (line: string) => void,
  databaseUrl?: string
): Promise<{ ok: number; ecarts: number }> {
  const tally = { ok: 0, ecarts: 0 };
  const line = (ok: boolean, label: string, value: string) => {
    tally[ok ? "ok" : "ecarts"]++;
    print(scrub(`${ok ? "OK   " : "ÉCART"}  ${label} : ${value}`, databaseUrl));
  };
  /** Une valeur dite pour information : ni OK, ni écart. */
  const info = (label: string, value: string) => print(scrub(`INFO   ${label} : ${value}`, databaseUrl));
  const rowsOf = async ({ sql, params }: Statement): Promise<Row[]> => {
    const [rows] = await conn.query(readOnly(sql), params);
    return rows as Row[];
  };
  const reason = (error: unknown) => {
    const e = error as { code?: string; sqlMessage?: string; message?: string };
    return `erreur ${e.code ?? ""} ${e.sqlMessage ?? e.message ?? ""}`.replace(/\s+/g, " ").trim();
  };
  /** Avertissements 1260 (liste coupée par GROUP_CONCAT) laissés par la requête précédente. */
  const truncations = async () => (await rowsOf({ sql: "SHOW WARNINGS" })).filter(w => Number(w.Code) === 1260).length;

  // 1. Réglage de session.
  try {
    const [row] = await rowsOf({ sql: "SELECT @@session.group_concat_max_len AS valeur" });
    const value = Number(row?.valeur);
    line(value === EXPECTED.groupConcatMaxLen, "@@session.group_concat_max_len", `${value} (attendu ${EXPECTED.groupConcatMaxLen})`);
  } catch (error) {
    line(false, "@@session.group_concat_max_len", reason(error));
  }

  // 2. Molécules exclusives : le socle contre le relevé du 14.11 ; avec LOTUS, pour information.
  try {
    const statuts = [...EXCLUSIVE_DEFAULT_STATUSES];
    const rows = await rowsOf({ sql: exclusiveMoleculesSql(statuts.length), params: statuts });
    const cut = await truncations();
    const single = rows.filter(r => Number(r.total_plant_count) === 1).length;
    const tableL3 = (await rowsOf({ sql: TABLE_L3_SQL })).length > 0;
    const socle = tableL3 ? await rowsOf({ sql: exclusiveMoleculesSql(statuts.length, { horsLotL3: true }), params: statuts }) : rows;
    const socleSingle = socle.filter(r => Number(r.total_plant_count) === 1).length;
    const libelle = "getExclusiveMolecules, socle (hors couples créés par le lot L3)";
    line(socle.length === EXPECTED.exclusiveMolecules, `${libelle}, molécules`, `${socle.length} (attendu ${EXPECTED.exclusiveMolecules})`);
    line(socleSingle === EXPECTED.exclusiveWithOnePlant, `${libelle}, reliées à une seule plante`, `${socleSingle} (attendu ${EXPECTED.exclusiveWithOnePlant})`);
    if (tableL3) {
      const [crees] = await rowsOf({ sql: couplesCreesParL3Sql() });
      info(
        `getExclusiveMolecules, avec les couples du lot L3 (${Number(crees?.couples_crees ?? 0)} couples créés)`,
        `${rows.length} molécules, ${single} reliées à une seule plante (change avec LOTUS : pas un écart)`
      );
    } else {
      info("getExclusiveMolecules, avec les couples du lot L3", "table litterature_liens absente : aucun couple du lot L3, le socle est toute la table");
    }
    line(cut === 0, "getExclusiveMolecules, avertissements 1260", `${cut} (attendu 0)`);
  } catch (error) {
    line(false, "getExclusiveMolecules", reason(error));
  }

  // 3. Les deux requêtes qui tronquaient des listes le 24.11.
  const formerlyTruncated: { label: string; statement: Statement; before: number }[] = [
    {
      label: "correlations.getCrossDomainMolecules",
      statement: { sql: crossDomainMoleculesSql(200), params: [2] },
      before: 47,
    },
    {
      label: "plants.getEndangered",
      statement: { sql: endangeredPlantsSql(ENDANGERED_STATUSES.length), params: [...ENDANGERED_STATUSES] },
      before: 19,
    },
  ];
  for (const { label, statement, before } of formerlyTruncated) {
    try {
      const rows = await rowsOf(statement);
      const cut = await truncations();
      line(cut === 0, `${label}, avertissements 1260`, `${cut} sur ${rows.length} lignes (attendu 0 ; ${before} le 24.11)`);
    } catch (error) {
      line(false, label, reason(error));
    }
  }

  // 4. Plan des requêtes pour lesquelles un index est proposé.
  for (const { label, index, statement } of indexQueries()) {
    try {
      const plan = await rowsOf({ sql: `EXPLAIN ${statement.sql}`, params: statement.params });
      line(true, `EXPLAIN ${label} [index proposé : ${index}]`, explainSummary(plan));
    } catch (error) {
      line(false, `EXPLAIN ${label}`, reason(error));
    }
  }

  // 5. Durée des requêtes SQL des procédures de l'étape 5, une fois chacune.
  for (const { procedure, statements } of timedQueries()) {
    try {
      const startedAt = process.hrtime.bigint();
      let rowCount = 0;
      for (const statement of statements) rowCount += (await rowsOf(statement)).length;
      const ms = Math.round(Number(process.hrtime.bigint() - startedAt) / 1e6);
      line(ms <= SLOW_MS, `durée ${procedure}`, `${ms} ms, ${statements.length} requête(s), ${rowCount} lignes (seuil ${SLOW_MS} ms)`);
    } catch (error) {
      line(false, `durée ${procedure}`, reason(error));
    }
  }
  line(true, "durée lotusEnrichment.getStats", "aucune requête SQL (un appel externe, non rejoué ici)");
  line(true, "durée iucnEnrichment.*", "aucune requête SQL (constantes)");

  // 6. Ordre alphabétique naturel (lot P) : la collation demandée par les listes.
  try {
    const names = (await rowsOf({ sql: naturalOrderProbeSql() })).map(row => String(row.name));
    const same = names.length === ORDRE_NATUREL_ATTENDU.length && names.every((name, i) => name === ORDRE_NATUREL_ATTENDU[i]);
    line(same, `ordre alphabétique naturel, collation ${COLLATION_NATURELLE}`, `${names.join(", ")} (attendu ${ORDRE_NATUREL_ATTENDU.join(", ")})`);
  } catch (error) {
    line(false, `ordre alphabétique naturel, collation ${COLLATION_NATURELLE}`, reason(error));
  }
  try {
    const names = (await rowsOf({ sql: firstMoleculesSql() })).map(row => String(row.name));
    line(true, "ordre alphabétique naturel, premières molécules", names.join(", ") || "aucune molécule");
  } catch (error) {
    line(false, "ordre alphabétique naturel, premières molécules", reason(error));
  }

  return tally;
}

/** Point d'entrée de deploy/verifier-tidb.mjs. Rend le code de sortie. */
export async function main(print: (line: string) => void = line => process.stdout.write(line + "\n")): Promise<number> {
  const databaseUrl = process.env.DATABASE_URL;
  if (!databaseUrl) {
    print("ÉCART  DATABASE_URL : absente de l'environnement");
    return 2;
  }
  // Import tardif : le pool lit sa configuration au chargement.
  const { createAppPool } = await import("./db/mysqlPool");
  let pool: ReturnType<typeof createAppPool> | undefined;
  try {
    pool = createAppPool(databaseUrl, 1);
    const conn = await pool.getConnection();
    try {
      const [version] = (await conn.query(readOnly("SELECT VERSION() AS version")))[0] as Row[];
      print(scrub(`Base : ${String(version?.version ?? "?")} — contrôles en lecture seule`, databaseUrl));
      const tally = await runChecks(conn as unknown as QueryConnection, print, databaseUrl);
      print(`Bilan : ${tally.ok} OK, ${tally.ecarts} écart(s).`);
      return tally.ecarts === 0 ? 0 : 1;
    } finally {
      conn.release();
    }
  } catch (error) {
    const e = error as { code?: string; message?: string };
    print(scrub(`ÉCART  connexion : ${e.code ?? ""} ${e.message ?? ""}`.replace(/\s+/g, " "), databaseUrl));
    return 2;
  } finally {
    // Ferme le pool de ce script, et lui seul.
    await pool?.end().catch(() => undefined);
  }
}
