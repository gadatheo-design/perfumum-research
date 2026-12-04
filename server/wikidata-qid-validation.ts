/**
 * Vérification groupée des QID Wikidata des molécules par leur numéro CAS.
 *
 * Avant (moleculesQid.batchValidateQids) : une à deux requêtes SPARQL par
 * molécule, l'une après l'autre, 6 s de délai chacune et 350 ms de pause —
 * au moins 17 s pour 50 molécules, plusieurs minutes dans le pire cas, le
 * tout pendant une requête web.
 * Désormais : les identifiants sont regroupés par `VALUES`, 100 par requête.
 * 50 molécules demandent une ou deux requêtes SPARQL.
 */

export interface QidCandidate {
  id: number;
  name: string;
  cas_number: string | null;
  wikidata_qid: string | null;
}

export interface QidValidationResult {
  moleculeId: number;
  name: string;
  casNumber: string;
  currentQid: string | null;
  status: "valid" | "wrong_qid" | "missing_qid" | "not_found" | "unverifiable" | "error";
  suggestedQid: string | null;
  suggestedLabel: string | null;
  suggestedScore?: number;
}

type Binding = Record<string, { value: string } | undefined>;
/** Exécute une requête SPARQL et rend ses lignes ; lève en cas d'échec. */
export type SparqlRunner = (query: string) => Promise<Binding[]>;

const QID = /^Q\d+$/;
/** Numéro CAS : chiffres et tirets seulement, donc sans risque dans une requête. */
const CAS = /^\d{1,7}-\d{2}-\d$/;
const VALUES_PER_QUERY = 100;

function chunk<T>(items: T[], size: number): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

const qidOf = (uri: string | undefined) => (uri ?? "").split("/").pop() ?? "";

export async function validateQidsByCas(
  molecules: QidCandidate[],
  runSparql: SparqlRunner
): Promise<QidValidationResult[]> {
  // 1. CAS déclarés par Wikidata pour les QID déjà enregistrés.
  const qids = [...new Set(molecules.map(m => m.wikidata_qid ?? "").filter(q => QID.test(q)))];
  const casByQid = new Map<string, Set<string>>();
  let qidLookupFailed = false;
  for (const group of chunk(qids, VALUES_PER_QUERY)) {
    try {
      const rows = await runSparql(
        `SELECT ?item ?cas WHERE { VALUES ?item { ${group.map(q => `wd:${q}`).join(" ")} } ?item wdt:P231 ?cas }`
      );
      for (const row of rows) {
        const qid = qidOf(row.item?.value);
        if (!casByQid.has(qid)) casByQid.set(qid, new Set());
        casByQid.get(qid)!.add((row.cas?.value ?? "").toLowerCase());
      }
    } catch {
      qidLookupFailed = true;
    }
  }

  const isValid = (m: QidCandidate) =>
    !!m.wikidata_qid && !!m.cas_number && (casByQid.get(m.wikidata_qid)?.has(m.cas_number.toLowerCase()) ?? false);

  // 2. Élément Wikidata portant le CAS, pour les molécules non confirmées.
  const casToFind = [
    ...new Set(molecules.filter(m => !isValid(m)).map(m => m.cas_number ?? "").filter(c => CAS.test(c))),
  ];
  const itemByCas = new Map<string, { qid: string; label: string | null }>();
  let casLookupFailed = false;
  for (const group of chunk(casToFind, VALUES_PER_QUERY)) {
    try {
      const rows = await runSparql(
        `SELECT ?cas ?item ?label WHERE { VALUES ?cas { ${group.map(c => `"${c}"`).join(" ")} } ?item wdt:P231 ?cas . ` +
          `OPTIONAL { ?item rdfs:label ?label FILTER(LANG(?label)="fr" || LANG(?label)="en") } }`
      );
      for (const row of rows) {
        const cas = (row.cas?.value ?? "").toLowerCase();
        const existing = itemByCas.get(cas);
        // Premier élément trouvé ; son libellé est complété s'il manquait.
        if (!existing) itemByCas.set(cas, { qid: qidOf(row.item?.value), label: row.label?.value ?? null });
        else if (!existing.label && qidOf(row.item?.value) === existing.qid) existing.label = row.label?.value ?? null;
      }
    } catch {
      casLookupFailed = true;
    }
  }

  return molecules.map(m => {
    const casNumber = m.cas_number ?? "";
    const currentQid = m.wikidata_qid || null;
    const base = { moleculeId: m.id, name: m.name, casNumber, currentQid };
    if (isValid(m)) return { ...base, status: "valid" as const, suggestedQid: null, suggestedLabel: null };

    const found = itemByCas.get(casNumber.toLowerCase());
    if (found) {
      return {
        ...base,
        status: currentQid ? ("wrong_qid" as const) : ("missing_qid" as const),
        suggestedQid: found.qid,
        suggestedLabel: found.label,
        suggestedScore: 98,
      };
    }
    // Wikidata n'a pas répondu : on ne conclut pas à l'absence.
    if (casLookupFailed || (currentQid && qidLookupFailed)) {
      return { ...base, status: "error" as const, suggestedQid: null, suggestedLabel: null };
    }
    return {
      ...base,
      status: currentQid ? ("unverifiable" as const) : ("not_found" as const),
      suggestedQid: null,
      suggestedLabel: null,
      suggestedScore: 0,
    };
  });
}
