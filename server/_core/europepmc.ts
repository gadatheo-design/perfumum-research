/**
 * Annotations d'Europe PMC (lot L, étape 2, méthode C).
 *
 * Un seul appel : `annotationsByArticleIds`, qui rend pour un article les entités que le service a
 * reconnues dans son texte — ici les composés chimiques (ChEBI) et les organismes (taxonomie
 * NCBI) — avec le texte exact (`exact`) et son contexte (`prefix`, `postfix`).
 *
 * Noms de champs vérifiés le 11.12.2026 sur des réponses réelles du service
 * (server/test-support/pilote/europepmc-annotations.json) : `source`, `extId`, `pmcid`,
 * `annotations[]` avec `prefix`, `exact`, `postfix`, `tags[] { name, uri }`, `type`, `section`,
 * `provider`. Huit articles au plus par appel (le service répond 400 au-delà).
 */
import { OUTBOUND_USER_AGENT } from "./env";
import { outboundSignal } from "./outbound";

export const EUROPEPMC_ANNOTATIONS_URL = "https://www.ebi.ac.uk/europepmc/annotations_api/annotationsByArticleIds";

/** Nombre d'articles qu'un appel peut porter. */
export const EUROPEPMC_MAX_IDS = 8;

export const EUROPEPMC_TYPES = ["Chemicals", "Organisms"] as const;

export type EuropePmcAnnotation = {
  prefix?: string;
  exact?: string;
  postfix?: string;
  tags?: { name?: string; uri?: string }[];
  id?: string;
  type?: string;
  section?: string;
  provider?: string;
};

export type EuropePmcArticle = {
  /** « MED » pour un PMID, « PMC » pour un PMCID. */
  source?: string;
  extId?: string;
  pmcid?: string;
  annotations?: EuropePmcAnnotation[];
};

/** « MED:12345 » pour un PMID. */
export function europePmcIdOfPmid(pmid: string): string | null {
  const digits = /(\d{1,9})\s*$/.exec(pmid.trim())?.[1];
  return digits ? `MED:${digits}` : null;
}

/** « PMC:PMC12345 » pour un PMCID, écrit avec ou sans « PMC ». */
export function europePmcIdOfPmcid(pmcid: string): string | null {
  const digits = /(\d{1,9})\s*$/.exec(pmcid.trim())?.[1];
  return digits ? `PMC:PMC${digits}` : null;
}

/** L'identifiant ChEBI d'une étiquette (« http://purl.obolibrary.org/obo/CHEBI_2511 » → « 2511 »). */
export function chebiOfUri(uri: string | undefined): string | null {
  return /CHEBI[_:](\d+)/i.exec(uri ?? "")?.[1] ?? null;
}

/** L'identifiant de taxon NCBI d'une étiquette (« http://identifiers.org/taxonomy/107240 » → « 107240 »). */
export function taxonOfUri(uri: string | undefined): string | null {
  return /taxonomy\/(\d+)/i.exec(uri ?? "")?.[1] ?? null;
}

/**
 * Lit les annotations de huit articles au plus. Une réponse qui n'est pas 200, ou un délai dépassé,
 * lève une erreur : la méthode C la rend comme « source injoignable ».
 */
export async function readEuropePmcAnnotations(
  articleIds: readonly string[],
  options: { timeoutMs?: number; types?: readonly string[] } = {}
): Promise<EuropePmcArticle[]> {
  if (articleIds.length === 0) return [];
  if (articleIds.length > EUROPEPMC_MAX_IDS) {
    throw new Error(`Europe PMC : ${EUROPEPMC_MAX_IDS} articles au plus par appel.`);
  }
  const url = new URL(EUROPEPMC_ANNOTATIONS_URL);
  url.searchParams.set("articleIds", articleIds.join(","));
  url.searchParams.set("type", (options.types ?? EUROPEPMC_TYPES).join(","));
  url.searchParams.set("format", "JSON");
  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json", "User-Agent": OUTBOUND_USER_AGENT },
    signal: outboundSignal(options.timeoutMs),
  });
  if (!response.ok) throw new Error(`Europe PMC a répondu ${response.status}.`);
  const body = (await response.json()) as unknown;
  return Array.isArray(body) ? (body as EuropePmcArticle[]) : [];
}
