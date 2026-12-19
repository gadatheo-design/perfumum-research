/**
 * LOTUS par Wikidata (lot L, étape 2, méthode A).
 *
 * LOTUS a versé dans Wikidata, pour chaque composé, les taxons où il a été trouvé (P703), chaque
 * énoncé avec sa référence (prov:wasDerivedFrom / pr:P248). Une requête SPARQL par entité lit ces
 * énoncés avec leur référence.
 *
 * Depuis la scission du graphe de Wikidata, les articles savants ne sont plus dans le graphe
 * principal : le DOI (P356), le titre (P1476) et la date (P577) de la référence se lisent par
 * fédération, dans le graphe des articles (query-scholarly.wikidata.org). La sous-requête lit
 * d'abord les énoncés, pour que le service reçoive des références déjà liées — écrite autrement,
 * la requête dépasse le délai de Wikidata (vérifié le 11.12.2026). Un énoncé sans référence en
 * reçoit une fictive (SANS_REFERENCE, referenceLue) : les trois requêtes ci-dessous ne passent
 * jamais une référence libre au service (lot L4 pour la lecture par pages, 19.12 pour le pilote).
 */

export const WIKIDATA_SCHOLARLY_ENDPOINT = "https://query-scholarly.wikidata.org/sparql";

/**
 * Lot L4 : la référence d'un énoncé qui n'en a pas. Sans elle, ?ref arrive non lié au service des
 * articles, qui lit alors tous les articles qui ont un DOI et dépasse son délai : c'est ce qui
 * faisait échouer les gros taxons (vérifié le 18.12.2026 sur Juniperus communis, Q26325 : la page
 * qui contient un énoncé sans référence répond HTTP 500 après 60 s, les autres en moins de 3 s).
 * Une adresse qui n'est pas une entité de Wikidata : enoncesLotus n'y lit aucun QID, et le service
 * des articles n'y trouve aucun DOI. La seule de ce genre dans le code : ne pas en écrire une seconde.
 */
export const SANS_REFERENCE = "urn:perfumum:sans-reference";

const QID = /^Q[1-9]\d*$/;

function checked(qid: string): string {
  if (!QID.test(qid)) throw new Error(`Identifiant Wikidata invalide : ${qid}`);
  return qid;
}

/**
 * Dans la sous-requête : la référence de l'énoncé (pr:P248), ou SANS_REFERENCE. ?ref n'est lié que
 * par ce BIND, jamais par un OPTIONAL qui peut rester vide.
 */
function referenceLue(): string {
  return `      OPTIONAL { ?st prov:wasDerivedFrom ?refnode . ?refnode pr:P248 ?refLue }
      BIND(COALESCE(?refLue, <${SANS_REFERENCE}>) AS ?ref)`;
}

/** Hors de la sous-requête : le DOI, le titre et la date de la référence, dans le graphe des articles. */
function referenceBlock(): string {
  return `  OPTIONAL {
    SERVICE <${WIKIDATA_SCHOLARLY_ENDPOINT}> {
      ?ref wdt:P356 ?doi .
      OPTIONAL { ?ref wdt:P1476 ?title }
      OPTIONAL { ?ref wdt:P577 ?date }
    }
  }`;
}

/** Les composés trouvés dans un taxon, avec la référence de chaque énoncé. */
export function lotusQueryForTaxon(taxonQid: string, limit = 3000): string {
  return `SELECT ?compound ?compoundLabel ?inchikey ?ref ?doi ?title ?date WHERE {
  {
    SELECT ?compound ?compoundLabel ?inchikey ?ref WHERE {
      ?compound p:P703 ?st .
      ?st ps:P703 wd:${checked(taxonQid)} .
      OPTIONAL { ?compound wdt:P235 ?inchikey }
      OPTIONAL { ?compound rdfs:label ?compoundLabel FILTER(LANG(?compoundLabel) = "en") }
${referenceLue()}
    }
    LIMIT ${Math.trunc(limit)}
  }
${referenceBlock()}
}`;
}

/**
 * Lot L4 : une page des composés d'un taxon. Même requête que lotusQueryForTaxon, rangée (composé,
 * référence, InChIKey, nom) pour que LIMIT et OFFSET découpent toujours la même liste : la suite des
 * pages rend les lignes d'une seule requête. Le service des articles n'est appelé que pour les
 * références de la page — c'est lui qui dépassait le délai sur les gros taxons (lecture du 14.12).
 */
export function lotusQueryForTaxonPage(taxonQid: string, page: { offset: number; limit: number }): string {
  const limit = Math.trunc(page.limit);
  const offset = Math.trunc(page.offset);
  if (!(limit > 0) || !(offset >= 0)) throw new Error(`Page invalide : ${offset}, ${limit}`);
  return `SELECT ?compound ?compoundLabel ?inchikey ?ref ?doi ?title ?date WHERE {
  {
    SELECT ?compound ?compoundLabel ?inchikey ?ref WHERE {
      ?compound p:P703 ?st .
      ?st ps:P703 wd:${checked(taxonQid)} .
      OPTIONAL { ?compound wdt:P235 ?inchikey }
      OPTIONAL { ?compound rdfs:label ?compoundLabel FILTER(LANG(?compoundLabel) = "en") }
${referenceLue()}
    }
    ORDER BY ?compound ?ref ?inchikey ?compoundLabel
    LIMIT ${limit}
    OFFSET ${offset}
  }
${referenceBlock()}
}`;
}

/** Les taxons où un composé a été trouvé, avec la référence de chaque énoncé. */
export function lotusQueryForCompound(compoundQid: string, limit = 3000): string {
  return `SELECT ?taxon ?taxonName ?ref ?doi ?title ?date WHERE {
  {
    SELECT ?taxon ?taxonName ?ref WHERE {
      wd:${checked(compoundQid)} p:P703 ?st .
      ?st ps:P703 ?taxon .
      OPTIONAL { ?taxon wdt:P225 ?taxonName }
${referenceLue()}
    }
    LIMIT ${Math.trunc(limit)}
  }
${referenceBlock()}
}`;
}

export type Binding = Record<string, { value: string; type?: string } | undefined>;

export type EnonceLotus = {
  /** L'autre membre du couple : le composé pour un taxon, le taxon pour un composé. */
  qid: string;
  nom: string;
  inchikey: string;
  referenceQid: string;
  doi: string;
  titre: string;
  annee: number | null;
};

const qidOf = (uri: string | undefined) => /(Q\d+)$/.exec(uri ?? "")?.[1] ?? "";

/** Range les lignes de la réponse SPARQL : un énoncé par couple et par référence, sans doublon. */
export function enoncesLotus(bindings: readonly Binding[], membre: "compound" | "taxon"): EnonceLotus[] {
  const vus = new Set<string>();
  const enonces: EnonceLotus[] = [];
  for (const binding of bindings) {
    const qid = qidOf(binding[membre]?.value);
    if (!qid) continue;
    const referenceQid = qidOf(binding.ref?.value);
    const cle = `${qid}|${referenceQid}`;
    if (vus.has(cle)) continue;
    vus.add(cle);
    const annee = Number(/^(\d{4})/.exec(binding.date?.value ?? "")?.[1]);
    enonces.push({
      qid,
      nom: (membre === "compound" ? binding.compoundLabel?.value : binding.taxonName?.value) ?? "",
      inchikey: binding.inchikey?.value ?? "",
      referenceQid,
      doi: (binding.doi?.value ?? "").toLowerCase(),
      titre: binding.title?.value ?? "",
      annee: Number.isFinite(annee) && annee > 0 ? annee : null,
    });
  }
  return enonces;
}
