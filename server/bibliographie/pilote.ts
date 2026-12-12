/**
 * Le pilote de la littérature reliée (lot L, étape 2).
 *
 * Pour une plante, une molécule ou un axe, il fait tourner cinq méthodes et rend des candidats :
 * des articles qui pourraient être reliés à l'entité, chacun avec ce qui le justifie.
 *
 *   A. LOTUS par Wikidata : les couples plante–molécule, avec la référence de chaque énoncé ;
 *   B. OpenAlex : les articles qui nomment l'entité, et les phrases exactes où ils la nomment ;
 *   C. Europe PMC : ce que le service a annoté dans ces articles (composés, organismes) ;
 *   D. les liens déjà en base, et le contrôle de leur DOI auprès d'OpenAlex ;
 *   E. pour un axe : une recherche sémantique sur sa description, marquée « suggestion ».
 *
 * Rien n'est écrit en base : le pilote lit (server/bibliographie/base.ts) et rend. Aucun lien
 * n'est créé, aucun modèle de langage n'est appelé. Un candidat n'est pas un lien : c'est une
 * proposition à relire.
 *
 * Un passage dure 60 secondes au plus et fait 20 appels à OpenAlex au plus (réglable). Une
 * méthode dont la source ne répond pas le dit et laisse les autres tourner. Les réponses sont
 * gardées 24 heures : un second passage ne coûte rien.
 */
import { TRPCError } from "@trpc/server";
import {
  chebiOfUri,
  EUROPEPMC_MAX_IDS,
  europePmcIdOfPmcid,
  europePmcIdOfPmid,
  readEuropePmcAnnotations,
  taxonOfUri,
  type EuropePmcAnnotation,
  type EuropePmcArticle,
} from "../_core/europepmc";
import {
  getOpenAlexClient,
  normalizeDoi,
  OpenAlexCallLimitError,
  rebuildAbstract,
  type OpenAlexMeter,
  type OpenAlexWork,
} from "../_core/openalex";
import { sparqlQuery } from "../utils/sparql";
import {
  fichesAvecDoi,
  lecteurDuSite,
  lectureSeule,
  liensEnBase,
  liensPlanteMolecule,
  lireEntite,
  lireReferentiel,
  type EntitePilote,
  type LecteurBase,
  type LienEnBase,
  type Referentiel,
} from "./base";
import { construireDictionnaire, decouperEnPhrases, normaliser, type EntiteNommee, type TypeEntite } from "./dictionnaire";
import { enoncesLotus, lotusQueryForCompound, lotusQueryForTaxon, type Binding } from "./lotus";

// ─── Ce que rend un passage ──────────────────────────────────────────────────

export const METHODES = ["A", "B", "C", "D", "E"] as const;
export type Methode = (typeof METHODES)[number];

export const TITRE_DES_METHODES: Record<Methode, string> = {
  A: "LOTUS par Wikidata",
  B: "OpenAlex et phrases exactes",
  C: "Annotations Europe PMC",
  D: "Liens déjà en base",
  E: "Recherche sémantique (suggestions)",
};

/** Les colonnes du fichier TSV, dans l'ordre. Un candidat par ligne. */
export const COLONNES_TSV = [
  "methode",
  "entite_type",
  "entite_id",
  "entite_nom",
  "doi",
  "openalex_id",
  "pmid",
  "titre",
  "annee",
  "revue",
  "acces_ouvert",
  "licence",
  "position",
  "extrait",
  "autres_entites",
  "lien_en_base",
  "detail_source",
  "cout_openalex_usd",
  "date",
] as const;

export type Candidat = {
  methode: Methode;
  entite_type: TypeEntite;
  entite_id: number;
  entite_nom: string;
  doi: string;
  openalex_id: string;
  pmid: string;
  titre: string;
  annee: number | null;
  revue: string;
  /** « oui », « non », ou vide quand la source ne le dit pas. */
  acces_ouvert: string;
  licence: string;
  /** « titre » ou « resume » ; pour une annotation d'Europe PMC, la section de l'article. */
  position: string;
  /** La phrase exacte, telle que la source l'écrit. */
  extrait: string;
  autres_entites: string;
  /** « non », ou « oui (type, date) ». */
  lien_en_base: string;
  detail_source: string;
  /** Coût de l'appel à OpenAlex qui a rendu ce candidat ; 0 s'il sort du cache ou d'une autre source. */
  cout_openalex_usd: number;
  date: string;
};

export type EtatMethode = "faite" | "sans objet" | "interrompue" | "source injoignable" | "non lancée";

export type BilanMethode = {
  methode: Methode;
  titre: string;
  etat: EtatMethode;
  candidats: number;
  /** Ce qui s'est passé, en une phrase. */
  note: string;
  dureeMs: number;
  /** Comptes propres à la méthode (énoncés lus, articles lus, phrases gardées…). */
  comptes: Record<string, number>;
};

export type ResultatPilote = {
  entite: { type: TypeEntite; id: number; nom: string; code: string; wikidataQid: string; recherches: string[] };
  candidats: Candidat[];
  methodes: BilanMethode[];
  /** Somme des coûts rendus par OpenAlex pour ce passage (0 quand tout sort du cache). */
  coutOpenAlexUsd: number;
  appelsOpenAlex: number;
  maxAppelsOpenAlex: number;
  dureeMs: number;
  dureeMaxMs: number;
  date: string;
  tsv: string;
};

export type Progression = {
  etat: "en cours" | "terminé" | "erreur";
  /** La méthode qui tourne. */
  methode: Methode | null;
  faites: Methode[];
  candidats: number;
  appelsOpenAlex: number;
  ecouleMs: number;
  message: string;
};

export const DUREE_MAX_MS = 60_000;
export const MAX_APPELS_OPENALEX = 20;
/** Vingt-cinq résultats par recherche, trois recherches au plus par entité. */
export const RESULTATS_PAR_RECHERCHE = 25;
/** Articles confiés à Europe PMC par passage : trois appels de huit. */
export const MAX_ARTICLES_EUROPEPMC = 3 * EUROPEPMC_MAX_IDS;
/** Énoncés P703 lus dans Wikidata pour une entité. */
export const LIMITE_LOTUS = 3_000;
const MAX_ANNOTATIONS_PAR_ARTICLE = 10;
const MAX_AUTRES_ENTITES = 30;

/** Les champs d'un article demandés à OpenAlex. */
export const CHAMPS_OPENALEX = [
  "id",
  "doi",
  "title",
  "display_name",
  "publication_year",
  "primary_location",
  "open_access",
  "ids",
  "abstract_inverted_index",
] as const;

export type SourcesDuPilote = {
  lire?: LecteurBase;
  openalex?: ReturnType<typeof getOpenAlexClient>;
  now?: () => number;
  /** Résultats demandés par recherche (25 par défaut). */
  resultatsParRecherche?: number;
  /** Énoncés lus dans Wikidata par entité (3 000 par défaut). */
  limiteLotus?: number;
  /** Articles confiés à Europe PMC (24 par défaut). */
  maxArticlesEuropePmc?: number;
};

export type DemandeDePassage = {
  type: TypeEntite;
  id: number;
  /** Identifiant choisi par la page, pour suivre la progression. */
  passageId?: string;
  maxAppelsOpenAlex?: number;
  dureeMaxMs?: number;
};

// ─── Mémoire : progression des passages, réponses des sources ────────────────

const progressions = new Map<string, { progression: Omit<Progression, "ecouleMs">; debut: number; fin: number | null }>();

export function progressionDe(passageId: string, now: () => number = Date.now): Progression | null {
  const suivi = progressions.get(passageId);
  if (!suivi) return null;
  return { ...suivi.progression, ecouleMs: (suivi.fin ?? now()) - suivi.debut };
}

const VIE_DU_CACHE_MS = 24 * 60 * 60 * 1000;
const cacheDesSources = new Map<string, { expire: number; valeur: unknown }>();

/** Garde 24 heures la réponse d'une source qui n'est pas OpenAlex (qui a son propre cache). */
async function gardee<T>(cle: string, now: () => number, lire: () => Promise<T>): Promise<{ valeur: T; duCache: boolean }> {
  const garde = cacheDesSources.get(cle);
  if (garde && garde.expire > now()) return { valeur: garde.valeur as T, duCache: true };
  const valeur = await lire();
  if (cacheDesSources.size >= 300) cacheDesSources.delete(cacheDesSources.keys().next().value as string);
  cacheDesSources.set(cle, { expire: now() + VIE_DU_CACHE_MS, valeur });
  return { valeur, duCache: false };
}

/** Vide la mémoire du pilote (tests). */
export function viderLaMemoireDuPilote(): void {
  cacheDesSources.clear();
  progressions.clear();
  referentiels.delete(lecteurDuSite);
}

/** Le référentiel est lourd à bâtir : il est gardé dix minutes, par lecteur. */
const referentiels = new WeakMap<LecteurBase, { expire: number; referentiel: Referentiel }>();

async function referentielDe(lire: LecteurBase, cle: LecteurBase, now: () => number): Promise<Referentiel> {
  const garde = referentiels.get(cle);
  if (garde && garde.expire > now()) return garde.referentiel;
  const referentiel = await lireReferentiel(lire);
  referentiels.set(cle, { expire: now() + 10 * 60 * 1000, referentiel });
  return referentiel;
}

// ─── Outils communs aux méthodes ─────────────────────────────────────────────

class TempsEcoule extends Error {}

const cleDEntite = (entite: { type: TypeEntite; id: number }) => `${entite.type}:${entite.id}`;

/** « plante:150008:Boswellia sacra ; molecule:30002:Linalol » */
function ecrireEntites(entites: readonly EntiteNommee[]): string {
  const garde = entites.slice(0, MAX_AUTRES_ENTITES).map(e => `${e.type}:${e.id}:${e.nom}`);
  if (entites.length > MAX_AUTRES_ENTITES) garde.push(`… ${entites.length - MAX_AUTRES_ENTITES} de plus`);
  return garde.join(" ; ");
}

type Article = {
  doi: string;
  openalex_id: string;
  pmid: string;
  pmcid: string;
  titre: string;
  annee: number | null;
  revue: string;
  acces_ouvert: string;
  licence: string;
};

const ARTICLE_VIDE: Article = { doi: "", openalex_id: "", pmid: "", pmcid: "", titre: "", annee: null, revue: "", acces_ouvert: "", licence: "" };

function articleDe(work: OpenAlexWork): Article {
  const ouvert = work.open_access?.is_oa;
  return {
    doi: normalizeDoi(work.doi ?? work.ids?.doi) ?? "",
    openalex_id: /(W\d+)$/.exec(work.id ?? "")?.[1] ?? "",
    pmid: /(\d+)\/?$/.exec(work.ids?.pmid ?? "")?.[1] ?? "",
    pmcid: /(\d+)\/?$/.exec(work.ids?.pmcid ?? "")?.[1] ?? "",
    titre: (work.title ?? work.display_name ?? "").trim(),
    annee: typeof work.publication_year === "number" ? work.publication_year : null,
    revue: work.primary_location?.source?.display_name ?? "",
    acces_ouvert: ouvert === true ? "oui" : ouvert === false ? "non" : "",
    licence: work.primary_location?.license ?? "",
  };
}

/**
 * Une parenthèse finale du type « (Auteur, année) » — un nom, puis une année de quatre chiffres,
 * éventuellement suivie d'une lettre (« 1998a ») — ajoutée au titre par une note de lecture.
 */
const PARENTHESE_AUTEUR_ANNEE = /\s*\((?=[^()]*\p{L}[^()]*\d)[^()]*?[\p{L}.,&\s]\s*(?:1[5-9]|20)\d{2}[a-z]?\s*\)\s*$/u;

/** Retire une parenthèse finale « (Auteur, année) » ; un titre qui n'est que cela reste tel quel. */
export function retirerParentheseAuteurAnnee(titre: string): string {
  const sans = titre.replace(PARENTHESE_AUTEUR_ANNEE, "").trim();
  return sans ? sans : titre.trim();
}

/**
 * Deux titres disent-ils le même article ? Mots communs rapportés au plus court des deux.
 * Une parenthèse finale « (Auteur, année) » est d'abord retirée des deux titres (lot L2, suite 2).
 */
export function titresConcordants(a: string, b: string): boolean {
  const na = normaliser(retirerParentheseAuteurAnnee(a));
  const nb = normaliser(retirerParentheseAuteurAnnee(b));
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.length >= 20 && nb.length >= 20 && (na.includes(nb) || nb.includes(na))) return true;
  const mots = (texte: string) => new Set(texte.split(" ").filter(mot => mot.length > 2));
  const ma = mots(na);
  const mb = mots(nb);
  if (ma.size === 0 || mb.size === 0) return false;
  let communs = 0;
  for (const mot of ma) if (mb.has(mot)) communs += 1;
  return communs / Math.min(ma.size, mb.size) >= 0.8 && communs / Math.max(ma.size, mb.size) >= 0.5;
}

export type VerdictDoi = "concordant" | "DOI d'un autre article" | "introuvable";

/** Compare une fiche de la base à ce qu'OpenAlex dit de son DOI. */
export function controlerUnDoi(
  fiche: { titre: string; annee: number | null },
  work: OpenAlexWork | null | undefined
): { verdict: VerdictDoi; ecartAnnee: number | null; titreOpenAlex: string; anneeOpenAlex: number | null } {
  if (!work) return { verdict: "introuvable", ecartAnnee: null, titreOpenAlex: "", anneeOpenAlex: null };
  const article = articleDe(work);
  const ecartAnnee = fiche.annee !== null && article.annee !== null ? article.annee - fiche.annee : null;
  return {
    verdict: titresConcordants(fiche.titre, article.titre) ? "concordant" : "DOI d'un autre article",
    ecartAnnee,
    titreOpenAlex: article.titre,
    anneeOpenAlex: article.annee,
  };
}

// ─── Le passage ──────────────────────────────────────────────────────────────

type Passage = {
  entite: EntitePilote;
  referentiel: Referentiel;
  lire: LecteurBase;
  openalex: ReturnType<typeof getOpenAlexClient>;
  meter: OpenAlexMeter;
  now: () => number;
  echeance: number;
  date: string;
  /** Les liens déjà en base, par DOI : pour dire « lien en base : oui » sur un article trouvé ailleurs. */
  liensParDoi: Map<string, LienEnBase>;
  liens: LienEnBase[];
  resultatsParRecherche: number;
  limiteLotus: number;
  maxArticlesEuropePmc: number;
  /** Les articles vus par B, D et E, pour la méthode C. */
  articles: Map<string, Article>;
  candidats: Candidat[];
  clos: boolean;
};

function candidatDe(passage: Passage, methode: Methode, article: Article, champs: Partial<Candidat>): Candidat {
  const lien = article.doi ? passage.liensParDoi.get(article.doi) : undefined;
  return {
    methode,
    entite_type: passage.entite.type,
    entite_id: passage.entite.id,
    entite_nom: passage.entite.nom,
    doi: article.doi,
    openalex_id: article.openalex_id,
    pmid: article.pmid,
    titre: article.titre,
    annee: article.annee,
    revue: article.revue,
    acces_ouvert: article.acces_ouvert,
    licence: article.licence,
    position: "",
    extrait: "",
    autres_entites: "",
    lien_en_base: lien ? ecrireLien(lien) : "non",
    detail_source: "",
    cout_openalex_usd: 0,
    date: passage.date,
    ...champs,
  };
}

function ecrireLien(lien: LienEnBase): string {
  return `oui (${[lien.table, lien.type, lien.date].filter(Boolean).join(", ")})`;
}

function ajouter(passage: Passage, candidat: Candidat): void {
  if (!passage.clos) passage.candidats.push(candidat);
}

function verifierLeTemps(passage: Passage, margeMs = 1_000): number {
  const reste = passage.echeance - passage.now();
  if (reste <= margeMs) throw new TempsEcoule();
  return reste;
}

function noterArticle(passage: Passage, article: Article): void {
  const cle = article.openalex_id || article.doi || article.pmid;
  if (cle && !passage.articles.has(cle)) passage.articles.set(cle, article);
}

type Bilan = { etat: EtatMethode; note: string; comptes: Record<string, number> };

// ─── A. LOTUS par Wikidata ───────────────────────────────────────────────────

async function methodeA(passage: Passage): Promise<Bilan> {
  const { entite, referentiel } = passage;
  if (entite.type === "axe") return { etat: "sans objet", note: "LOTUS relie des plantes et des molécules, pas un axe.", comptes: {} };
  if (!entite.wikidataQid) return { etat: "sans objet", note: "L'entité n'a pas d'identifiant Wikidata.", comptes: {} };

  const estPlante = entite.type === "plante";
  const requete = estPlante ? lotusQueryForTaxon(entite.wikidataQid, passage.limiteLotus) : lotusQueryForCompound(entite.wikidataQid, passage.limiteLotus);
  const reste = verifierLeTemps(passage, 3_000);
  const { valeur: lignes, duCache } = await gardee<Binding[]>(`lotus:${entite.type}:${entite.wikidataQid}:${passage.limiteLotus}`, passage.now, () =>
    sparqlQuery(requete, { maxRetries: 1, timeoutMs: Math.min(25_000, reste - 1_000) })
  );
  const enonces = enoncesLotus(lignes, estPlante ? "compound" : "taxon");
  const liensEnBaseDuCouple = await liensPlanteMolecule(passage.lire, entite);

  const couples = new Set<string>();
  const rapproches = new Set<string>();
  let parInchikey = 0;
  for (const enonce of enonces) {
    couples.add(enonce.qid);
    let ids: number[];
    let par: string;
    if (estPlante) {
      ids = referentiel.moleculesParQid.get(enonce.qid) ?? [];
      par = "identifiant Wikidata";
      if (ids.length === 0 && enonce.inchikey) {
        ids = referentiel.moleculesParInchikey.get(enonce.inchikey.toUpperCase()) ?? [];
        par = "InChIKey";
      }
    } else {
      ids = referentiel.plantesParQid.get(enonce.qid) ?? [];
      par = "identifiant Wikidata";
    }
    if (ids.length === 0) continue;
    if (!rapproches.has(enonce.qid) && par === "InChIKey") parInchikey += 1;
    rapproches.add(enonce.qid);
    for (const id of ids) {
      const autre: EntiteNommee = estPlante
        ? { type: "molecule", id, nom: referentiel.molecules.get(id)?.nom ?? enonce.nom }
        : { type: "plante", id, nom: referentiel.plantes.get(id)?.nom ?? enonce.nom };
      const lien = liensEnBaseDuCouple.get(id);
      ajouter(
        passage,
        candidatDe(passage, "A", { ...ARTICLE_VIDE, doi: enonce.doi, titre: enonce.titre, annee: enonce.annee }, {
          autres_entites: ecrireEntites([autre]),
          // Ici, le lien en base est celui du couple plante–molécule, pas celui d'un article.
          lien_en_base: lien ? `oui (${lien})` : "non",
          detail_source: [
            `Wikidata P703 : ${estPlante ? `${enonce.qid} trouvé dans ${entite.wikidataQid}` : `${entite.wikidataQid} trouvé dans ${enonce.qid}`}`,
            `rapproché par ${par}`,
            enonce.referenceQid ? `référence ${enonce.referenceQid}` : "énoncé sans référence",
          ].join(" ; "),
        })
      );
    }
  }
  return {
    etat: "faite",
    note: `${nb(couples.size, estPlante ? "composé lu" : "taxon lu", estPlante ? "composés lus" : "taxons lus")} dans Wikidata, ${nb(rapproches.size, "rapproché", "rapprochés")} de la base${duCache ? " (réponse gardée)" : ""}.`,
    comptes: {
      enonces: enonces.length,
      couples: couples.size,
      couples_rapproches: rapproches.size,
      rapproches_par_inchikey: parInchikey,
      couples_absents_de_la_base: couples.size - rapproches.size,
      enonces_avec_doi: enonces.filter(e => e.doi).length,
    },
  };
}

// ─── B. OpenAlex et phrases exactes ──────────────────────────────────────────

/** Une recherche limitée au titre et au résumé, sur la phrase exacte. */
function filtreDeRecherche(terme: string): string {
  const propre = terme.replace(/[",|]/g, " ").replace(/\s+/g, " ").trim();
  return `title_and_abstract.search:"${propre}",type:article|review,has_abstract:true`;
}

async function methodeB(passage: Passage): Promise<Bilan> {
  const { entite, referentiel } = passage;
  if (entite.recherches.length === 0) {
    return { etat: "sans objet", note: "Aucun nom de l'entité n'est assez précis pour une recherche.", comptes: {} };
  }
  const dictionnaireDeLEntite = construireDictionnaire([{ type: entite.type, id: entite.id, nom: entite.nom, termes: entite.termes }]);
  const vus = new Set<string>();
  const comptes = { recherches: 0, articles_lus: 0, articles_avec_phrase: 0, phrases_gardees: 0 };

  for (const recherche of entite.recherches) {
    verifierLeTemps(passage);
    const reponse = await passage.openalex.searchWorks(
      { filter: filtreDeRecherche(recherche), perPage: passage.resultatsParRecherche, select: CHAMPS_OPENALEX },
      { access: "reserved", meter: passage.meter }
    );
    comptes.recherches += 1;
    for (const work of reponse.data?.results ?? []) {
      const article = articleDe(work);
      const cle = article.openalex_id || article.doi || article.titre;
      if (!cle || vus.has(cle)) continue;
      vus.add(cle);
      comptes.articles_lus += 1;
      noterArticle(passage, article);

      const phrases: { position: "titre" | "resume"; texte: string }[] = [];
      if (article.titre) phrases.push({ position: "titre", texte: article.titre });
      for (const phrase of decouperEnPhrases(rebuildAbstract(work.abstract_inverted_index) ?? "")) phrases.push({ position: "resume", texte: phrase });

      let gardees = 0;
      for (const phrase of phrases) {
        if (!dictionnaireDeLEntite.nomme(phrase.texte, entite)) continue;
        gardees += 1;
        const autres = referentiel.dictionnaire.entitesNommees(phrase.texte).filter(t => cleDEntite(t.entite) !== cleDEntite(entite));
        ajouter(
          passage,
          candidatDe(passage, "B", article, {
            position: phrase.position,
            extrait: phrase.texte,
            autres_entites: ecrireEntites(autres.map(t => t.entite)),
            detail_source: `OpenAlex, recherche « ${recherche} » dans le titre et le résumé${reponse.fromCache ? " (réponse gardée)" : ""}`,
            cout_openalex_usd: reponse.costUsd,
          })
        );
      }
      comptes.phrases_gardees += gardees;
      if (gardees > 0) comptes.articles_avec_phrase += 1;
    }
  }
  return {
    etat: "faite",
    note: `${nb(comptes.articles_lus, "article lu", "articles lus")} en ${nb(comptes.recherches, "recherche", "recherches")} ; ${nb(comptes.phrases_gardees, "phrase nomme", "phrases nomment")} l'entité.`,
    comptes,
  };
}

// ─── C. Annotations Europe PMC ───────────────────────────────────────────────

type Annotee = { entite: EntiteNommee; par: string; annotation: EuropePmcAnnotation };

function positionDe(section: string | undefined): string {
  const nom = (section ?? "").replace(/\s*\(.*$/, "").trim();
  if (/^title/i.test(nom)) return "titre";
  if (/^abstract/i.test(nom)) return "resume";
  return nom;
}

const contexteDe = (a: EuropePmcAnnotation) => [a.prefix, a.exact, a.postfix].map(part => (part ?? "").trim()).filter(Boolean).join(" ");

/** Rapproche une annotation de la base : par ChEBI, par taxon NCBI, puis par le nom. */
function rapprocher(annotation: EuropePmcAnnotation, referentiel: Referentiel): Annotee[] {
  const trouvees: Annotee[] = [];
  for (const tag of annotation.tags ?? []) {
    const chebi = chebiOfUri(tag.uri);
    for (const id of chebi ? (referentiel.moleculesParChebi.get(chebi) ?? []) : []) {
      trouvees.push({ entite: { type: "molecule", id, nom: referentiel.molecules.get(id)?.nom ?? "" }, par: `ChEBI ${chebi}`, annotation });
    }
    const taxon = taxonOfUri(tag.uri);
    for (const id of taxon ? (referentiel.plantesParTaxon.get(taxon) ?? []) : []) {
      trouvees.push({ entite: { type: "plante", id, nom: referentiel.plantes.get(id)?.nom ?? "" }, par: `taxon NCBI ${taxon}`, annotation });
    }
  }
  if (trouvees.length > 0) return trouvees;
  const voulu = annotation.type === "Organisms" ? "plante" : "molecule";
  const noms = [annotation.exact ?? "", ...(annotation.tags ?? []).map(tag => tag.name ?? "")].filter(Boolean);
  for (const nom of noms) {
    for (const trouvee of referentiel.dictionnaire.entitesNommees(nom)) {
      if (trouvee.entite.type === voulu) trouvees.push({ entite: trouvee.entite, par: `nom « ${trouvee.terme} »`, annotation });
    }
    if (trouvees.length > 0) break;
  }
  return trouvees;
}

async function methodeC(passage: Passage): Promise<Bilan> {
  const { entite, referentiel } = passage;
  const avecIdentifiant = [...passage.articles.values()].filter(article => article.pmid || article.pmcid);
  if (avecIdentifiant.length === 0) {
    return { etat: "sans objet", note: "Aucun des articles trouvés n'a de PMID ni de PMCID.", comptes: { articles_avec_pmid_ou_pmcid: 0 } };
  }
  const retenus = avecIdentifiant.slice(0, passage.maxArticlesEuropePmc);
  const parIdentifiant = new Map<string, Article>();
  const identifiants: string[] = [];
  for (const article of retenus) {
    const id = (article.pmid && europePmcIdOfPmid(article.pmid)) || (article.pmcid && europePmcIdOfPmcid(article.pmcid)) || null;
    if (!id) continue;
    identifiants.push(id);
    parIdentifiant.set(id, article);
  }
  const comptes = {
    articles_avec_pmid_ou_pmcid: avecIdentifiant.length,
    articles_demandes: identifiants.length,
    articles_annotes: 0,
    annotations_lues: 0,
    annotations_rapprochees: 0,
  };

  for (let debut = 0; debut < identifiants.length; debut += EUROPEPMC_MAX_IDS) {
    const lot = identifiants.slice(debut, debut + EUROPEPMC_MAX_IDS);
    const reste = verifierLeTemps(passage, 2_000);
    const { valeur: reponses } = await gardee<EuropePmcArticle[]>(`europepmc:${lot.join(",")}`, passage.now, () =>
      readEuropePmcAnnotations(lot, { timeoutMs: Math.min(15_000, reste - 500) })
    );
    for (const reponse of reponses) {
      const article =
        parIdentifiant.get(`${reponse.source}:${reponse.extId}`) ?? parIdentifiant.get(`PMC:${reponse.pmcid}`) ?? null;
      const annotations = reponse.annotations ?? [];
      if (!article || annotations.length === 0) continue;
      comptes.articles_annotes += 1;
      comptes.annotations_lues += annotations.length;

      const rapprochees = annotations.flatMap(annotation => rapprocher(annotation, referentiel));
      comptes.annotations_rapprochees += rapprochees.length;
      if (rapprochees.length === 0) continue;
      const toutes = new Map<string, EntiteNommee>();
      for (const r of rapprochees) toutes.set(cleDEntite(r.entite), r.entite);
      const autres = [...toutes.values()].filter(e => cleDEntite(e) !== cleDEntite(entite));

      // Pour une plante ou une molécule : les passages où le service l'a reconnue. Pour un axe :
      // un candidat par article, avec les entités de la base que le service y a reconnues.
      const propres = entite.type === "axe" ? rapprochees.slice(0, 1) : rapprochees.filter(r => cleDEntite(r.entite) === cleDEntite(entite));
      const extraits = new Set<string>();
      for (const propre of propres) {
        const extrait = contexteDe(propre.annotation);
        if (extraits.has(extrait) || extraits.size >= MAX_ANNOTATIONS_PAR_ARTICLE) continue;
        extraits.add(extrait);
        ajouter(
          passage,
          candidatDe(passage, "C", article, {
            position: positionDe(propre.annotation.section),
            extrait,
            autres_entites: ecrireEntites(autres),
            detail_source: `Europe PMC, annotation « ${propre.annotation.exact ?? ""} » (${propre.annotation.type ?? ""}), rapprochée par ${propre.par} ; ${propres.length} passages dans l'article`,
          })
        );
      }
    }
  }
  return {
    etat: "faite",
    note: `${nb(comptes.articles_demandes, "article demandé", "articles demandés")} à Europe PMC, ${nb(comptes.articles_annotes, "annoté", "annotés")}, ${nb(comptes.annotations_rapprochees, "annotation rapprochée", "annotations rapprochées")} de la base.`,
    comptes,
  };
}

// ─── D. Liens déjà en base ───────────────────────────────────────────────────

async function methodeD(passage: Passage): Promise<Bilan> {
  const { liens } = passage;
  const comptes: Record<string, number> = { liens: liens.length, fiches_avec_doi: 0, doi_concordants: 0, doi_d_un_autre_article: 0, doi_introuvables: 0, doi_non_controles: 0 };
  if (liens.length === 0) return { etat: "faite", note: "Aucun lien en base pour cette entité.", comptes };

  const dois = [...new Set(liens.map(lien => lien.doi).filter(Boolean))];
  comptes.fiches_avec_doi = dois.length;
  let oeuvres = new Map<string, OpenAlexWork | null>();
  let cout = 0;
  let erreur = "";
  let interrompue = false;
  if (dois.length > 0) {
    try {
      verifierLeTemps(passage);
      // Cent DOI par appel : on ne demande que ce que la limite d'appels du passage permet encore.
      const permis = Math.max(0, (passage.meter.maxCalls ?? MAX_APPELS_OPENALEX) - passage.meter.calls) * 100;
      const reponse = await passage.openalex.getWorksByDoi(dois.slice(0, permis), {
        access: "reserved",
        meter: passage.meter,
        select: CHAMPS_OPENALEX,
      });
      oeuvres = reponse.works;
      cout = reponse.costUsd;
    } catch (cause) {
      // Les liens lus en base sont rendus quoi qu'il arrive ; seul le contrôle des DOI manque.
      interrompue = cause instanceof TempsEcoule || cause instanceof OpenAlexCallLimitError;
      erreur = cause instanceof TempsEcoule ? "le temps du passage est écoulé" : cause instanceof Error ? cause.message : "OpenAlex ne répond pas";
    }
  }

  const doiComptes = new Set<string>();
  for (const lien of liens) {
    const fiche: Article = { ...ARTICLE_VIDE, doi: lien.doi, pmid: lien.pmid, titre: lien.titre, annee: lien.annee, revue: lien.revue };
    let controle = "sans DOI";
    let article = fiche;
    if (lien.doi) {
      if (!oeuvres.has(lien.doi)) {
        controle = `DOI non contrôlé${erreur ? ` (${erreur})` : ""}`;
        if (!doiComptes.has(lien.doi)) comptes.doi_non_controles += 1;
        doiComptes.add(lien.doi);
      } else {
        const work = oeuvres.get(lien.doi) ?? null;
        const verdict = controlerUnDoi({ titre: lien.titre, annee: lien.annee }, work);
        // Les comptes vont par DOI : une fiche reliée deux fois ne compte qu'une fois.
        if (!doiComptes.has(lien.doi)) {
          doiComptes.add(lien.doi);
          if (verdict.verdict === "concordant") comptes.doi_concordants += 1;
          else if (verdict.verdict === "introuvable") comptes.doi_introuvables += 1;
          else comptes.doi_d_un_autre_article += 1;
        }
        controle =
          verdict.verdict === "introuvable"
            ? "DOI introuvable dans OpenAlex"
            : verdict.verdict === "concordant"
              ? `DOI concordant${verdict.ecartAnnee ? ` (année d'OpenAlex : ${verdict.anneeOpenAlex})` : ""}`
              : `DOI d'un autre article (OpenAlex : « ${verdict.titreOpenAlex} », ${verdict.anneeOpenAlex ?? "sans année"})`;
        if (work) {
          const lu = articleDe(work);
          // La fiche de la base reste ce qui est affiché ; OpenAlex complète ce qu'elle n'a pas.
          article = { ...lu, doi: lien.doi, pmid: lien.pmid || lu.pmid, titre: lien.titre || lu.titre, annee: lien.annee ?? lu.annee, revue: lien.revue || lu.revue };
          if (verdict.verdict === "concordant") noterArticle(passage, article);
        }
      }
    }
    ajouter(
      passage,
      candidatDe(passage, "D", article, {
        lien_en_base: ecrireLien(lien),
        detail_source: [
          `${lien.table}${lien.lienId !== null ? ` n° ${lien.lienId}` : ""}`,
          lien.tableFiches ? `fiche ${lien.tableFiches} n° ${lien.ficheId ?? "?"}` : `référence n° ${lien.ficheId ?? "?"}, table d'articles non déclarée`,
          lien.note ? `note : ${lien.note}` : "sans note",
          controle,
        ].join(" ; "),
        cout_openalex_usd: lien.doi && oeuvres.has(lien.doi) ? cout : 0,
      })
    );
  }
  return {
    etat: erreur ? (interrompue ? "interrompue" : "source injoignable") : "faite",
    note: erreur
      ? `${nb(liens.length, "lien lu", "liens lus")} en base ; le contrôle des DOI n'a pas abouti : ${erreur}`
      : `${nb(liens.length, "lien lu", "liens lus")} en base, ${nb(dois.length, "DOI contrôlé", "DOI contrôlés")} : ${nb(comptes.doi_concordants, "concordant", "concordants")}, ${comptes.doi_d_un_autre_article} d'un autre article, ${nb(comptes.doi_introuvables, "introuvable", "introuvables")}.`,
    comptes,
  };
}

// ─── E. Recherche sémantique, pour un axe ────────────────────────────────────

async function methodeE(passage: Passage): Promise<Bilan> {
  const { entite, referentiel } = passage;
  if (entite.type !== "axe") return { etat: "sans objet", note: "La recherche sémantique ne sert que pour un axe.", comptes: {} };
  const description = entite.description.replace(/\s+/g, " ").trim();
  if (description.length < 20) return { etat: "sans objet", note: "L'axe n'a pas de description.", comptes: {} };
  verifierLeTemps(passage);
  const reponse = await passage.openalex.semanticSearch(
    description.slice(0, 2_000),
    { perPage: passage.resultatsParRecherche, select: CHAMPS_OPENALEX },
    { access: "reserved", meter: passage.meter }
  );
  let suggestions = 0;
  for (const work of reponse.data?.results ?? []) {
    const article = articleDe(work);
    if (!article.titre && !article.doi) continue;
    noterArticle(passage, article);
    const texte = `${article.titre}. ${rebuildAbstract(work.abstract_inverted_index) ?? ""}`;
    suggestions += 1;
    ajouter(
      passage,
      candidatDe(passage, "E", article, {
        autres_entites: ecrireEntites(referentiel.dictionnaire.entitesNommees(texte).map(t => t.entite)),
        detail_source: `suggestion : recherche sémantique d'OpenAlex sur la description de l'axe${reponse.fromCache ? " (réponse gardée)" : ""}`,
        cout_openalex_usd: reponse.costUsd,
      })
    );
  }
  return { etat: "faite", note: `${nb(suggestions, "suggestion", "suggestions")}.`, comptes: { suggestions } };
}

// ─── Le fichier TSV ──────────────────────────────────────────────────────────

/** Une valeur sur une ligne : ni tabulation ni retour à la ligne. */
const cellule = (valeur: unknown): string => (valeur === null || valeur === undefined ? "" : String(valeur).replace(/[\t\r\n]+/g, " ").trim());

const usd = (montant: number) => (Math.round(montant * 1e6) / 1e6).toString();

/**
 * Le fichier TSV d'un passage. En tête, des lignes de commentaire (« # ») : l'entité, la date, la
 * durée, le coût OpenAlex et le nombre de candidats par méthode. Puis la ligne des colonnes, puis
 * un candidat par ligne.
 */
export function candidatsEnTsv(resultat: Omit<ResultatPilote, "tsv">): string {
  const lignes = [
    "# PERFUMUM — pilote de la littérature reliée : candidats, à relire. Rien n'est écrit en base.",
    `# entite\t${resultat.entite.type}\t${resultat.entite.id}\t${cellule(resultat.entite.nom)}`,
    `# date\t${resultat.date}`,
    `# duree_s\t${(resultat.dureeMs / 1000).toFixed(1)}`,
    `# cout_openalex_usd\t${usd(resultat.coutOpenAlexUsd)}`,
    `# appels_openalex\t${resultat.appelsOpenAlex}`,
    `# candidats\t${resultat.candidats.length}`,
    ...resultat.methodes.map(m => `# methode_${m.methode}\t${m.candidats}\t${m.etat}\t${cellule(m.note)}`),
    COLONNES_TSV.join("\t"),
  ];
  for (const candidat of resultat.candidats) {
    lignes.push(
      COLONNES_TSV.map(colonne => (colonne === "cout_openalex_usd" ? usd(candidat.cout_openalex_usd) : cellule(candidat[colonne]))).join("\t")
    );
  }
  return `${lignes.join("\n")}\n`;
}

// ─── Lancer un passage ───────────────────────────────────────────────────────

const ORDRE: readonly { methode: Methode; lancer: (passage: Passage) => Promise<Bilan> }[] = [
  // D d'abord : elle dit quels articles sont déjà reliés. C en dernier : elle lit les articles des autres.
  { methode: "D", lancer: methodeD },
  { methode: "A", lancer: methodeA },
  { methode: "B", lancer: methodeB },
  { methode: "E", lancer: methodeE },
  { methode: "C", lancer: methodeC },
];

/** « 0 article lu », « 1 article lu », « 2 articles lus » : en français, 0 et 1 sont au singulier. */
export function nb(n: number, singulier: string, pluriel: string): string {
  return `${n} ${n > 1 ? pluriel : singulier}`;
}

function borner(valeur: number | undefined, min: number, max: number, defaut: number): number {
  return typeof valeur === "number" && Number.isFinite(valeur) ? Math.min(max, Math.max(min, Math.trunc(valeur))) : defaut;
}

export async function lancerPilote(demande: DemandeDePassage, sources: SourcesDuPilote = {}): Promise<ResultatPilote> {
  const now = sources.now ?? Date.now;
  const lecteur = sources.lire ?? lecteurDuSite;
  const lire = lectureSeule(lecteur);
  const debut = now();
  const dureeMaxMs = borner(demande.dureeMaxMs, 100, DUREE_MAX_MS, DUREE_MAX_MS);
  const maxAppelsOpenAlex = borner(demande.maxAppelsOpenAlex, 0, 50, MAX_APPELS_OPENALEX);
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0, maxCalls: maxAppelsOpenAlex };

  const suivi = { progression: { etat: "en cours", methode: null, faites: [], candidats: 0, appelsOpenAlex: 0, message: "Lecture de la base" } as Omit<Progression, "ecouleMs">, debut, fin: null as number | null };
  if (demande.passageId) {
    if (progressions.size >= 100) progressions.delete(progressions.keys().next().value as string);
    progressions.set(demande.passageId, suivi);
  }

  try {
    const entite = await lireEntite(lire, demande.type, demande.id);
    if (!entite) throw new TRPCError({ code: "NOT_FOUND", message: `Aucune entité « ${demande.type} » n° ${demande.id} dans la base.` });
    const referentiel = await referentielDe(lire, lecteur, now);
    const liens = await liensEnBase(lire, entite);
    const liensParDoi = new Map<string, LienEnBase>();
    for (const lien of liens) if (lien.doi && !liensParDoi.has(lien.doi)) liensParDoi.set(lien.doi, lien);

    const passage: Passage = {
      entite,
      referentiel,
      lire,
      openalex: sources.openalex ?? getOpenAlexClient(),
      meter,
      now,
      echeance: debut + dureeMaxMs,
      resultatsParRecherche: borner(sources.resultatsParRecherche, 1, 50, RESULTATS_PAR_RECHERCHE),
      limiteLotus: borner(sources.limiteLotus, 1, 10_000, LIMITE_LOTUS),
      maxArticlesEuropePmc: borner(sources.maxArticlesEuropePmc, 0, 80, MAX_ARTICLES_EUROPEPMC),
      date: new Date(debut).toISOString(),
      liensParDoi,
      liens,
      articles: new Map(),
      candidats: [],
      clos: false,
    };

    const bilans = new Map<Methode, BilanMethode>();
    for (const { methode, lancer } of ORDRE) {
      const depart = now();
      const avant = passage.candidats.length;
      suivi.progression = { ...suivi.progression, methode, message: TITRE_DES_METHODES[methode], candidats: avant, appelsOpenAlex: meter.calls };
      let bilan: Bilan;
      const reste = passage.echeance - now();
      if (reste <= 0) {
        bilan = { etat: "non lancée", note: `Les ${Math.round(dureeMaxMs / 1000)} secondes du passage étaient écoulées.`, comptes: {} };
      } else {
        let minuterie: ReturnType<typeof setTimeout> | undefined;
        try {
          const tache = lancer(passage);
          // Abandonnée à l'échéance, la méthode finit seule : son échec éventuel ne doit pas rester sans suite.
          tache.catch(() => undefined);
          bilan = await Promise.race([
            tache,
            new Promise<never>((_, refuser) => {
              minuterie = setTimeout(() => refuser(new TempsEcoule()), reste);
            }),
          ]);
        } catch (cause) {
          if (cause instanceof TempsEcoule) {
            bilan = { etat: "interrompue", note: `Interrompue : les ${Math.round(dureeMaxMs / 1000)} secondes du passage sont écoulées.`, comptes: {} };
          } else if (cause instanceof OpenAlexCallLimitError) {
            bilan = { etat: "interrompue", note: cause.message, comptes: {} };
          } else {
            // La source ne répond pas, ou répond autre chose que prévu : la méthode le dit, les autres tournent.
            bilan = { etat: "source injoignable", note: cause instanceof Error ? cause.message : "La source ne répond pas.", comptes: {} };
          }
        } finally {
          if (minuterie) clearTimeout(minuterie);
        }
      }
      // Une méthode interrompue ne doit plus rien ajouter après coup.
      const propres = passage.candidats.slice(avant).filter(c => c.methode === methode);
      passage.candidats.length = avant;
      passage.candidats.push(...propres);
      bilans.set(methode, { methode, titre: TITRE_DES_METHODES[methode], ...bilan, candidats: propres.length, dureeMs: now() - depart });
      suivi.progression = { ...suivi.progression, faites: [...suivi.progression.faites, methode], candidats: passage.candidats.length, appelsOpenAlex: meter.calls };
    }
    passage.clos = true;

    const ordreDAffichage = new Map(METHODES.map((m, i) => [m, i]));
    const candidats = [...passage.candidats].sort((a, b) => ordreDAffichage.get(a.methode)! - ordreDAffichage.get(b.methode)!);
    const fin = now();
    const sansTsv: Omit<ResultatPilote, "tsv"> = {
      entite: { type: entite.type, id: entite.id, nom: entite.nom, code: entite.code, wikidataQid: entite.wikidataQid, recherches: entite.recherches },
      candidats,
      methodes: METHODES.map(m => bilans.get(m)!),
      coutOpenAlexUsd: meter.costUsd,
      appelsOpenAlex: meter.calls,
      maxAppelsOpenAlex,
      dureeMs: fin - debut,
      dureeMaxMs,
      date: passage.date,
    };
    suivi.fin = fin;
    suivi.progression = { ...suivi.progression, etat: "terminé", methode: null, message: "Terminé", candidats: candidats.length, appelsOpenAlex: meter.calls };
    return { ...sansTsv, tsv: candidatsEnTsv(sansTsv) };
  } catch (cause) {
    suivi.fin = now();
    suivi.progression = { ...suivi.progression, etat: "erreur", methode: null, message: cause instanceof Error ? cause.message : "Erreur" };
    throw cause;
  }
}

// ─── Contrôler tous les DOI ──────────────────────────────────────────────────

export const COLONNES_DU_CONTROLE = [
  "probleme",
  "doi",
  "fiche_id",
  "cle",
  "titre_fiche",
  "annee_fiche",
  "titre_openalex",
  "annee_openalex",
  "ecart_annee",
  "openalex_id",
  "autres_fiches",
] as const;

export type LigneDeControle = Record<(typeof COLONNES_DU_CONTROLE)[number], string>;

export type ControleDesDoi = {
  fiches: number;
  doiDistincts: number;
  doiControles: number;
  concordants: number;
  lignes: LigneDeControle[];
  comptes: { titre: number; annee: number; introuvable: number; doi_en_double: number; doi_illisible: number };
  coutOpenAlexUsd: number;
  appelsOpenAlex: number;
  dureeMs: number;
  date: string;
  note: string;
  tsv: string;
};

/**
 * Lit tous les DOI de bibliography_entries auprès d'OpenAlex, par lots de cent, et rend les
 * désaccords : un titre qui n'est pas celui de l'article, une année différente, un DOI inconnu,
 * et les DOI portés par plusieurs fiches. Rien n'est corrigé.
 */
export async function controlerTousLesDoi(
  options: { maxAppelsOpenAlex?: number; dureeMaxMs?: number } = {},
  sources: SourcesDuPilote = {}
): Promise<ControleDesDoi> {
  const now = sources.now ?? Date.now;
  const lire = lectureSeule(sources.lire ?? lecteurDuSite);
  const openalex = sources.openalex ?? getOpenAlexClient();
  const debut = now();
  const dureeMaxMs = borner(options.dureeMaxMs, 100, DUREE_MAX_MS, DUREE_MAX_MS);
  const meter: OpenAlexMeter = { calls: 0, costUsd: 0, maxCalls: borner(options.maxAppelsOpenAlex, 0, 50, MAX_APPELS_OPENALEX) };

  const fiches = await fichesAvecDoi(lire);
  const parDoi = new Map<string, typeof fiches>();
  const lignes: LigneDeControle[] = [];
  const comptes = { titre: 0, annee: 0, introuvable: 0, doi_en_double: 0, doi_illisible: 0 };
  const ligne = (probleme: string, fiche: (typeof fiches)[number], champs: Partial<LigneDeControle> = {}): LigneDeControle => ({
    probleme,
    doi: fiche.doi || fiche.doiEcrit,
    fiche_id: String(fiche.id),
    cle: fiche.cle,
    titre_fiche: fiche.titre,
    annee_fiche: fiche.annee === null ? "" : String(fiche.annee),
    titre_openalex: "",
    annee_openalex: "",
    ecart_annee: "",
    openalex_id: "",
    autres_fiches: "",
    ...champs,
  });

  for (const fiche of fiches) {
    if (!fiche.doi) {
      comptes.doi_illisible += 1;
      lignes.push(ligne("doi_illisible", fiche));
      continue;
    }
    const liste = parDoi.get(fiche.doi);
    if (liste) liste.push(fiche);
    else parDoi.set(fiche.doi, [fiche]);
  }
  for (const [, liste] of parDoi) {
    if (liste.length < 2) continue;
    comptes.doi_en_double += 1;
    for (const fiche of liste) {
      lignes.push(ligne("doi_en_double", fiche, { autres_fiches: liste.filter(f => f.id !== fiche.id).map(f => f.id).join(", ") }));
    }
  }

  const dois = [...parDoi.keys()];
  let controles = 0;
  let concordants = 0;
  let note = "";
  for (let i = 0; i < dois.length; i += 100) {
    if (now() - debut > dureeMaxMs - 2_000) {
      note = `Interrompu après ${controles} DOI : les ${Math.round(dureeMaxMs / 1000)} secondes sont écoulées. Relancer : les réponses déjà lues sont gardées.`;
      break;
    }
    let oeuvres: Map<string, OpenAlexWork | null>;
    const lot = dois.slice(i, i + 100);
    try {
      oeuvres = (await openalex.getWorksByDoi(lot, { access: "reserved", meter, select: CHAMPS_OPENALEX })).works;
    } catch (cause) {
      note = `Interrompu après ${controles} DOI : ${cause instanceof Error ? cause.message : "OpenAlex ne répond pas"}`;
      break;
    }
    for (const doi of lot) {
      controles += 1;
      const work = oeuvres.get(doi) ?? null;
      for (const fiche of parDoi.get(doi) ?? []) {
        const verdict = controlerUnDoi({ titre: fiche.titre, annee: fiche.annee }, work);
        const lu = {
          titre_openalex: verdict.titreOpenAlex,
          annee_openalex: verdict.anneeOpenAlex === null ? "" : String(verdict.anneeOpenAlex),
          ecart_annee: verdict.ecartAnnee === null ? "" : String(verdict.ecartAnnee),
          openalex_id: /(W\d+)$/.exec(work?.id ?? "")?.[1] ?? "",
        };
        if (verdict.verdict === "introuvable") {
          comptes.introuvable += 1;
          lignes.push(ligne("introuvable", fiche));
        } else if (verdict.verdict !== "concordant") {
          comptes.titre += 1;
          lignes.push(ligne("titre", fiche, lu));
        } else if (verdict.ecartAnnee) {
          comptes.annee += 1;
          lignes.push(ligne("annee", fiche, lu));
        } else {
          concordants += 1;
        }
      }
    }
  }

  const fin = now();
  const date = new Date(debut).toISOString();
  const tsv = `${[
    "# PERFUMUM — contrôle des DOI de bibliography_entries auprès d'OpenAlex. Rien n'est corrigé.",
    `# date\t${date}`,
    `# fiches_avec_doi\t${fiches.length}`,
    `# doi_distincts\t${dois.length}`,
    `# doi_controles\t${controles}`,
    `# fiches_concordantes\t${concordants}`,
    ...Object.entries(comptes).map(([nom, n]) => `# ${nom}\t${n}`),
    `# cout_openalex_usd\t${usd(meter.costUsd)}`,
    ...(note ? [`# note\t${cellule(note)}`] : []),
    COLONNES_DU_CONTROLE.join("\t"),
    ...lignes.map(l => COLONNES_DU_CONTROLE.map(colonne => cellule(l[colonne])).join("\t")),
  ].join("\n")}\n`;
  return {
    fiches: fiches.length,
    doiDistincts: dois.length,
    doiControles: controles,
    concordants,
    lignes,
    comptes,
    coutOpenAlexUsd: meter.costUsd,
    appelsOpenAlex: meter.calls,
    dureeMs: fin - debut,
    date,
    note,
    tsv,
  };
}
