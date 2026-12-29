/**
 * Lot L2 : import du paquet de Ted, en deux temps.
 *
 *   1. apercuImport : lit la base, calcule le plan, N'ÉCRIT RIEN ;
 *   2. appliquerImport : recalcule le plan et l'écrit dans une transaction,
 *      avec un journal (sources_imports, sources_import_journal).
 *
 * Règles :
 * - les clés : notion_id pour un document, la clé de l'énoncé, le DOI ou le
 *   titre normalisé pour une Entrée (ou id_sur_le_site s'il est donné), le
 *   titre ou le nom normalisé pour un terme ou un lieu-période ;
 * - une Entrée absente de bibliography_entries y est ajoutée ; une fiche
 *   existante est reliée (entrees_notion), JAMAIS réécrite ;
 * - une valeur remplacée est d'abord copiée dans archive_valeurs ;
 * - rien n'est supprimé, aucun lien n'est retiré ;
 * - ce que Ted règle sur le site (statut, origine et publication d'un
 *   document ; statut d'un énoncé changé sur le site) n'est pas écrasé ;
 * - un document n'est jamais public par défaut ;
 * - bibliography_entity_links n'est pas touchée.
 *
 * Lot N4d (format « perfumum-lot-notion/2 ») :
 * - une fiche RAR absente d'aromatic_rarities y est créée (rarity_id, name, notes : rien
 *   d'autre n'est inventé) et cachée du site public (raretes_masquees, « fiche à compléter ») ;
 *   une fiche existante n'est JAMAIS réécrite (« déjà là ») ;
 * - une mention de molécule (rarete_molecules, clé `cle`, provenance N) est créée, inchangée,
 *   ou remplacée après archive, comme un énoncé ; reliée à la molécule que donne
 *   « molecules:<id> » si elle existe, sinon « à relier » ; ignorée si sa fiche RAR n'existe
 *   pas et n'est pas créée par le même paquet.
 *
 * Lot I1 : la nature du lien, la portée et la référence vérifiée d'un énoncé. Absentes du paquet,
 * celles du site sont gardées ; présentes et vides, elles sont vidées. `publication: "masqué"` masque
 * un énoncé nouveau, jamais décidé ou publié par la règle, au nom du compte qui applique (publie_par) :
 * la règle n'y touche plus, seul un geste à la main le rend visible. Un énoncé réglé à la main n'est
 * jamais touché. Un paquet ne publie jamais.
 */
import { createHash } from "node:crypto";
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { PROVENANCE_DE_L_ECRITURE } from "../../shared/provenance";
import { RAISON_FICHE_A_COMPLETER } from "../db/raretesMasquees";
import {
  cleDeRarete,
  empreinteDuTexte,
  lireAnnee,
  lireCoordonnees,
  lireDate,
  lirePaquet,
  normaliserDoi,
  normaliserRarityId,
  normaliserTitre,
  PUBLICATION_MASQUE,
  STATUTS_ENONCE,
  type EnoncePaquet,
  type Paquet,
} from "./paquet";
import { NATURES_DU_LIEN } from "../../shared/enonces";

export const METHODE_NOTION = "Notion (Ted)";

type Ligne = Record<string, any>;

export type Fiche = { id: number; doi: string | null; title: string | null };

export type EtatBase = {
  fiches: Fiche[];
  entreesNotion: Ligne[];
  documents: Ligne[];
  enonces: Ligne[];
  termes: Ligne[];
  lieux: Ligne[];
  /** [document_id, bibliography_entry_id] */
  liensDocumentEntree: Array<[number, number]>;
  /** [enonce_id, document_id] */
  liensEnonceDocument: Array<[number, number]>;
  /** [enonce_id, bibliography_entry_id] */
  liensEnonceEntree: Array<[number, number]>;
  /** Lot N4d : les fiches RAR du site (lues quand le paquet porte les sections du format 2). */
  raretes: Array<{ id: number; rarity_id: string; name: string | null }>;
  /** Lot N4d : les mentions de molécules déjà importées (rarete_molecules). */
  mentionsRaretes: Ligne[];
  /** Lot N4d : parmi les molécules que désignent les mentions (« molecules:<id> »), celles qui existent. */
  moleculesConnues: number[];
  /** Lot N4d : faux sans les tables rarete_molecules et raretes_masquees (migration pas jouée). */
  tablesN4d: boolean;
  /** Lot I1 : faux sans les trois colonnes d'enonces (migration pas jouée). */
  colonnesI1: boolean;
};

export const etatVide = (): EtatBase => ({
  fiches: [],
  entreesNotion: [],
  documents: [],
  enonces: [],
  termes: [],
  lieux: [],
  liensDocumentEntree: [],
  liensEnonceDocument: [],
  liensEnonceEntree: [],
  raretes: [],
  mentionsRaretes: [],
  moleculesConnues: [],
  tablesN4d: true,
  colonnesI1: true,
});

export type Conflit = { objet: string; cle: string; message: string };
export type ActionLigne = "cree" | "remplace" | "inchange" | "ignore";

export type PlanEntree = {
  cle: string;
  titre: string | null;
  doi: string | null;
  annee: number | null;
  /** Fiche existante à relier ; null pour une fiche à créer. */
  ficheId: number | null;
  ficheTitre: string | null;
  /** « réunion » : l'Entrée a été réunie avec une fiche existante (DOI par le titre, relier) ; un réimport la suit. */
  par: "id_sur_le_site" | "doi" | "titre" | "réunion" | null;
  /** Cette Entrée désigne la même fiche qu'une autre Entrée du paquet. */
  aliasDe: string | null;
  creer: boolean;
  insertion: Ligne | null;
  notion: Ligne;
  notionAction: ActionLigne;
  notionAvant: Ligne | null;
  champs: string[];
};

export type PlanLigne = {
  cle: string;
  libelle: string;
  action: ActionLigne;
  champs: string[];
  avant: Ligne | null;
  valeurs: Ligne;
};

/** Lot I1 : l'état, sur le site, d'un énoncé que le paquet marque « masqué ». Seul « regle_a_la_main » n'est pas touché. */
export type EtatDuMasque = "nouveau" | "jamais_decide" | "public_par_la_regle" | "regle_a_la_main";

export type PlanEnonce = PlanLigne & { documents: string[]; entrees: string[]; masque: EtatDuMasque | null };

/** Lot N4d : une fiche RAR du paquet. « deja_la » : la fiche existe, elle n'est jamais réécrite. */
export type PlanRarete = {
  rarityId: string;
  nom: string | null;
  action: "cree" | "deja_la" | "ignore";
  /** La fiche existante ; null pour une fiche à créer ou ignorée. */
  ficheId: number | null;
  /** Ce qui sera écrit (rarity_id, name, notes) ; null si rien ne l'est. */
  valeurs: Ligne | null;
};

/** Lot N4d : une mention de molécule d'une fiche RAR. */
export type PlanMention = PlanLigne & {
  rarityId: string | null;
  /** La fiche RAR existante ; null si elle est créée par ce paquet (ou inconnue). */
  ficheId: number | null;
  /** La molécule reliée ; null : « à relier ». */
  moleculeId: number | null;
};

export type PlanImport = {
  entrees: PlanEntree[];
  entreesPresentes: PlanEntree[];
  entreesNouvelles: PlanEntree[];
  documents: (PlanLigne & { entrees: string[] })[];
  enonces: PlanEnonce[];
  termes: PlanLigne[];
  lieux: PlanLigne[];
  raretes: PlanRarete[];
  mentions: PlanMention[];
  liens: {
    documentEntree: Array<[string, string]>;
    enonceDocument: Array<[string, string]>;
    enonceEntree: Array<[string, string]>;
  };
  comptes: {
    entrees: {
      total: number;
      presentes: number;
      nouvelles: number;
      parIdSite: number;
      parDoi: number;
      parTitre: number;
      parReunion: number;
      ignorees: number;
      /** Ce que dit le paquet d'une Entrée déjà décrite (entrees_notion) : même valeurs, ou remplacé. */
      inchangees: number;
      remplacees: number;
    };
    documents: Comptes;
    enonces: Comptes;
    /** Lot I1 : les énoncés du paquet qui portent chacun des trois champs. */
    champsDesEnonces: { natureDuLien: number; portee: number; referenceVerifiee: number };
    /** Lot I1 : les énoncés que le paquet marque « masqué », selon leur état sur le site. */
    masques: { total: number; nouveaux: number; jamaisDecides: number; publicsParLaRegle: number; reglesALaMain: number };
    termes: Comptes;
    lieux: Comptes;
    raretes: { total: number; nouvelles: number; dejaLa: number; ignorees: number };
    mentions: Comptes & { reliees: number; aRelier: number };
    liens: { documentEntree: number; enonceDocument: number; enonceEntree: number };
  };
  conflits: Conflit[];
};

type Comptes = { total: number; nouveaux: number; remplaces: number; inchanges: number; ignores: number };

// ── Comparaison de valeurs ───────────────────────────────────────────────────

/** JSON aux clés triées : MySQL réordonne les clés d'un objet JSON. */
function jsonCanonique(valeur: unknown): string {
  if (valeur === null || valeur === undefined) return "null";
  if (Array.isArray(valeur)) return `[${valeur.map(jsonCanonique).join(",")}]`;
  if (typeof valeur === "object") {
    return `{${Object.keys(valeur as object)
      .sort()
      .map(k => `${JSON.stringify(k)}:${jsonCanonique((valeur as Ligne)[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valeur);
}

const CHAMPS_JSON = new Set(["indices_origine", "etiquettes", "axes", "contextes", "molecules"]);
const CHAMPS_NOMBRE = new Set(["latitude", "longitude", "annee", "annee_openalex", "debut_annee", "fin_annee", "aromatic_rarity_id", "molecule_id"]);

function memeValeur(champ: string, avant: unknown, apres: unknown): boolean {
  if (CHAMPS_JSON.has(champ)) {
    const lire = (v: unknown) => (typeof v === "string" ? (() => { try { return JSON.parse(v); } catch { return v; } })() : v);
    return jsonCanonique(lire(avant)) === jsonCanonique(lire(apres));
  }
  if (avant == null || apres == null) return avant == null && apres == null;
  if (CHAMPS_NOMBRE.has(champ)) return Number(avant) === Number(apres);
  return String(avant) === String(apres);
}

function champsChanges(avant: Ligne, valeurs: Ligne, ignorer: string[] = []): string[] {
  return Object.keys(valeurs).filter(c => !ignorer.includes(c) && !memeValeur(c, avant[c], valeurs[c]));
}

/** Coupe un texte trop long pour sa colonne, et le dit. */
function borne(valeur: string | null, longueur: number, conflits: Conflit[], objet: string, cle: string, champ: string): string | null {
  if (valeur == null || valeur.length <= longueur) return valeur;
  conflits.push({ objet, cle, message: `${champ} de ${valeur.length} caractères, coupé à ${longueur}` });
  return valeur.slice(0, longueur);
}

const enJson = (v: unknown) => (v == null || (Array.isArray(v) && v.length === 0) ? null : JSON.stringify(v));

// ── Entrées ──────────────────────────────────────────────────────────────────

const TYPES_FICHE: Record<string, string> = {
  article: "article", "article de revue": "article", "journal article": "article", revue: "article",
  livre: "book", book: "book", ouvrage: "book",
  chapitre: "incollection", "chapitre de livre": "incollection", "book chapter": "incollection", incollection: "incollection",
  inbook: "inbook",
  "these": "phdthesis", "these de doctorat": "phdthesis", phdthesis: "phdthesis", thesis: "thesis", memoire: "mastersthesis",
  rapport: "techreport", report: "techreport", techreport: "techreport",
  "site web": "online", "page web": "online", web: "online", online: "online", "billet": "online",
  brevet: "patent", patent: "patent", norme: "standard", standard: "standard",
  "donnees": "dataset", dataset: "dataset", "jeu de donnees": "dataset", logiciel: "software", software: "software",
  conference: "inproceedings", "communication": "inproceedings", inproceedings: "inproceedings", proceedings: "inproceedings",
  manuel: "manual", manual: "manual", preprint: "unpublished", "prepublication": "unpublished",
};

export function typeDeFiche(type: string | null): string {
  return TYPES_FICHE[normaliserTitre(type)] ?? "misc";
}

export function cleDeFiche(doi: string | null, titre: string | null): string {
  const base = doi ?? `titre:${normaliserTitre(titre)}`;
  return `notion-ted-${createHash("sha1").update(base).digest("hex").slice(0, 16)}`;
}

function indexer(fiches: Fiche[]) {
  const parDoi = new Map<string, number[]>();
  const parTitre = new Map<string, number[]>();
  const parId = new Map<number, Fiche>();
  for (const f of fiches) {
    parId.set(f.id, f);
    const doi = normaliserDoi(f.doi);
    if (doi) parDoi.set(doi, [...(parDoi.get(doi) ?? []), f.id]);
    const titre = normaliserTitre(f.title);
    if (titre) parTitre.set(titre, [...(parTitre.get(titre) ?? []), f.id]);
  }
  for (const ids of [...parDoi.values(), ...parTitre.values()]) ids.sort((a, b) => a - b);
  return { parDoi, parTitre, parId };
}

function planifierEntrees(paquet: Paquet, etat: EtatBase, conflits: Conflit[], userId: number | null, dateImport: string) {
  const { parDoi, parTitre, parId } = indexer(etat.fiches);
  const notionParFiche = new Map(etat.entreesNotion.map(r => [Number(r.bibliography_entry_id), r]));
  // Une Entrée réunie avec une fiche existante (relierAFicheExistante) : sa ligne est passée à cette
  // fiche. Un réimport la suit, au lieu de la rapprocher par son titre de la fiche masquée d'origine.
  const reunies = new Map(
    etat.entreesNotion
      .filter(r => r.rapprochee_par === "réunion" && r.cle_paquet)
      .map(r => [String(r.cle_paquet), Number(r.bibliography_entry_id)])
  );
  const nouvellesParCle = new Map<string, string>();
  const fichesVues = new Map<number, string>();
  const plans: PlanEntree[] = [];

  for (const e of paquet.entrees) {
    const conflit = (message: string) => conflits.push({ objet: "entree", cle: e.cle, message });
    const doi = normaliserDoi(e.doi);
    if (e.doi && !doi) conflit(`DOI « ${e.doi} » illisible : ignoré pour le rapprochement`);
    const titreNorm = normaliserTitre(e.titre);
    let ficheId: number | null = null;
    let par: PlanEntree["par"] = null;

    const reunie = reunies.get(e.cle);
    if (reunie !== undefined && parId.has(reunie)) {
      ficheId = reunie;
      par = "réunion";
    }
    if (ficheId === null && e.id_sur_le_site) {
      const id = Number(String(e.id_sur_le_site).replace(/\D/g, ""));
      if (id && parId.has(id)) {
        ficheId = id;
        par = "id_sur_le_site";
        const ficheDoi = normaliserDoi(parId.get(id)!.doi);
        if (doi && ficheDoi && doi !== ficheDoi) conflit(`id_sur_le_site ${id} : la fiche porte le DOI ${ficheDoi}, le paquet ${doi}`);
      } else {
        conflit(`id_sur_le_site ${e.id_sur_le_site} : aucune fiche ; rapprochée par DOI ou titre`);
      }
    }
    const choisir = (ids: number[] | undefined, comment: "doi" | "titre", libelle: string) => {
      if (ficheId || !ids?.length) return;
      ficheId = ids[0];
      par = comment;
      if (ids.length > 1) conflit(`${libelle} porté par ${ids.length} fiches (${ids.join(", ")}) : reliée à la plus ancienne (${ids[0]})`);
    };
    if (doi) choisir(parDoi.get(doi), "doi", "DOI");
    if (titreNorm) choisir(parTitre.get(titreNorm), "titre", "titre");

    let aliasDe: string | null = null;
    let creer = false;
    let insertion: Ligne | null = null;
    if (ficheId !== null) {
      if (fichesVues.has(ficheId)) {
        aliasDe = fichesVues.get(ficheId)!;
        conflit(`même fiche (${ficheId}) que l'Entrée ${aliasDe}`);
      } else {
        fichesVues.set(ficheId, e.cle);
      }
    } else {
      const cleNouvelle = doi ?? (titreNorm ? `titre:${titreNorm}` : null);
      if (!cleNouvelle || !e.titre) {
        conflit("sans titre : la fiche ne peut pas être créée, ni l'Entrée reliée");
      } else if (nouvellesParCle.has(cleNouvelle)) {
        aliasDe = nouvellesParCle.get(cleNouvelle)!;
        conflit(`même ${doi ? "DOI" : "titre"} que l'Entrée ${aliasDe} : une seule fiche`);
      } else {
        nouvellesParCle.set(cleNouvelle, e.cle);
        creer = true;
        const cleFiche = `${e.cle}`;
        insertion = {
          entry_key: cleDeFiche(doi, e.titre),
          entry_type: typeDeFiche(e.type),
          title: borne(e.titre, 500, conflits, "entree", cleFiche, "titre"),
          authors: e.auteurs,
          year: e.annee,
          doi: doi && doi.length <= 100 ? doi : null,
          url: e.url && e.url.length <= 500 ? e.url : null,
          notes: `Ajoutée par l'import des sources de Ted (Notion), le ${dateImport}.`,
          added_by: userId,
        };
        if (doi && doi.length > 100) conflit("DOI de plus de 100 caractères : non recopié dans la fiche");
        if (e.url && e.url.length > 500) conflit("adresse de plus de 500 caractères : non recopiée dans la fiche");
      }
    }

    const notion: Ligne = {
      cle_paquet: e.cle,
      doi: borne(e.doi, 255, conflits, "entree", e.cle, "doi"),
      titre: borne(e.titre, 1000, conflits, "entree", e.cle, "titre"),
      auteurs: e.auteurs,
      annee: e.annee,
      type: borne(e.type, 100, conflits, "entree", e.cle, "type"),
      url: borne(e.url, 1000, conflits, "entree", e.cle, "url"),
      origine: borne(e.origine, 255, conflits, "entree", e.cle, "origine"),
      titre_openalex: borne(e.titre_openalex, 1000, conflits, "entree", e.cle, "titre_openalex"),
      annee_openalex: e.annee_openalex,
      statut_doi: borne(e.statut_doi, 100, conflits, "entree", e.cle, "statut_doi"),
      a_regarder: e.a_regarder,
      id_sur_le_site: borne(e.id_sur_le_site, 50, conflits, "entree", e.cle, "id_sur_le_site"),
    };
    const notionAvant = ficheId !== null && !aliasDe ? notionParFiche.get(ficheId) ?? null : null;
    let notionAction: ActionLigne = "cree";
    let champs: string[] = [];
    if (aliasDe || (ficheId === null && !creer)) notionAction = "ignore";
    else if (notionAvant) {
      champs = champsChanges(notionAvant, notion);
      notionAction = champs.length ? "remplace" : "inchange";
    }
    plans.push({
      cle: e.cle,
      titre: e.titre,
      doi,
      annee: e.annee,
      ficheId,
      ficheTitre: ficheId !== null ? parId.get(ficheId)?.title ?? null : null,
      par,
      aliasDe,
      creer,
      insertion,
      notion,
      notionAction,
      notionAvant,
      champs,
    });
  }
  return plans;
}

// ── Fiches RAR et mentions (lot N4d) ─────────────────────────────────────────

/** « molecules:<id> » : l'identifiant ; null si vide ; « illisible » sinon. */
export function lireMoleculeSurLeSite(valeur: string | null | undefined): number | null | "illisible" {
  const texte = String(valeur ?? "").trim();
  if (!texte) return null;
  const lu = /^molecules\s*:\s*(\d{1,10})$/i.exec(texte);
  return lu ? Number(lu[1]) : "illisible";
}

/** Le paquet porte-t-il des fiches RAR ou des mentions ? */
const porteDesRaretes = (paquet: Paquet) => paquet.raretes.length > 0 || paquet.mentions_raretes.length > 0;

/** Lot I1 : les trois champs d'un énoncé, sous le même nom dans le paquet et dans la base, et la longueur de leur colonne. */
const CHAMPS_I1 = [
  ["nature_du_lien", 100],
  ["portee", null],
  ["reference_verifiee", null],
] as const;

const estMarqueMasque = (e: EnoncePaquet) => e.publication?.normalize("NFC").trim() === PUBLICATION_MASQUE;

/**
 * Ce qui empêche d'importer ce paquet : les tables du lot N4d ou les colonnes du lot I1 absentes ; des
 * marques « masqué » sans compte pour les porter (un masque sans publie_par ne tiendrait pas).
 */
export function erreursDeLaBase(paquet: Paquet, etat: EtatBase, userId?: number | null): string[] {
  const erreurs: string[] = [];
  if (porteDesRaretes(paquet) && !etat.tablesN4d) {
    erreurs.push("tables rarete_molecules et raretes_masquees absentes : jouer d'abord la migration 2026-12-21-lot-n4d-raretes.sql");
  }
  if (!etat.colonnesI1 && paquet.enonces.some(e => CHAMPS_I1.some(([c]) => e[c] !== undefined))) {
    erreurs.push("colonnes nature_du_lien, portee et reference_verifiee absentes d'enonces : jouer d'abord la migration 2026-12-28-lot-i1-import.sql");
  }
  if (!(Number.isInteger(userId) && userId! > 0) && paquet.enonces.some(estMarqueMasque)) {
    erreurs.push("le paquet marque des énoncés « masqué » et le compte qui applique est inconnu : le masque ne tiendrait pas");
  }
  return erreurs;
}

/** L'état, sur le site, d'un énoncé que le paquet marque « masqué ». publie_par vaut 0 quand la règle a publié. */
function etatDuMasque(avant: Ligne | undefined): EtatDuMasque {
  if (!avant) return "nouveau";
  if (Number(avant.publie_par ?? 0) !== 0) return "regle_a_la_main";
  return Number(avant.publique) === 1 ? "public_par_la_regle" : "jamais_decide";
}

function planifierRaretes(paquet: Paquet, etat: EtatBase, conflits: Conflit[]) {
  const existantes = new Map(etat.raretes.map(r => [cleDeRarete(String(r.rarity_id)), r]));
  const raretes: PlanRarete[] = paquet.raretes.map(r => {
    const ignoree = (cle: string, message: string): PlanRarete => {
      conflits.push({ objet: "rarete", cle, message });
      return { rarityId: cle, nom: r.nom, action: "ignore", ficheId: null, valeurs: null };
    };
    const rarityId = normaliserRarityId(r.rarity_id);
    if (!rarityId || rarityId.length > 20) return ignoree(r.rarity_id, `rarity_id « ${r.rarity_id} » illisible (attendu « RAR-nnn ») : ignorée`);
    const existante = existantes.get(rarityId);
    if (existante) return { rarityId, nom: r.nom, action: "deja_la", ficheId: Number(existante.id), valeurs: null };
    if (!r.nom) return ignoree(rarityId, "fiche RAR sans nom : non créée");
    return {
      rarityId,
      nom: r.nom,
      action: "cree",
      ficheId: null,
      valeurs: { rarity_id: rarityId, name: borne(r.nom, 255, conflits, "rarete", rarityId, "nom"), notes: r.notes },
    };
  });

  const creees = new Set(raretes.filter(r => r.action === "cree").map(r => r.rarityId));
  const mentionsBase = new Map(etat.mentionsRaretes.map(m => [String(m.cle), m]));
  const molecules = new Set(etat.moleculesConnues.map(Number));
  const mentions: PlanMention[] = paquet.mentions_raretes.map(m => {
    const conflit = (message: string) => conflits.push({ objet: "mention", cle: m.cle, message });
    const rarityId = m.rarity_id ? cleDeRarete(m.rarity_id) : null;
    const existante = rarityId ? existantes.get(rarityId) : undefined;
    const ficheId = existante ? Number(existante.id) : null;
    const libelle = `${rarityId ?? "?"} · ${m.molecule ?? "(sans nom)"}`.slice(0, 200);
    const avant = mentionsBase.get(m.cle) ?? null;
    const b = (v: string | null, n: number, champ: string) => borne(v, n, conflits, "mention", m.cle, champ);
    const valeurs: Ligne = {
      aromatic_rarity_id: ficheId,
      molecule_id: null,
      molecule_texte: b(m.molecule, 500, "molecule"),
      marqueur_brut: m.marqueur_brut,
      type: b(m.type, 100, "type"),
      commentaire: m.commentaire,
      a_regarder: m.a_regarder,
      etiquettes: enJson(m.etiquettes),
    };
    const ignoree = (message: string): PlanMention => {
      conflit(message);
      return { cle: m.cle, libelle, action: "ignore", champs: [], avant, valeurs, rarityId, ficheId: null, moleculeId: null };
    };
    if (m.cle.length > 191) return ignoree(`clé de ${m.cle.length} caractères (191 au plus) : mention ignorée`);
    if (!rarityId) return ignoree("sans rarity_id : mention ignorée");
    if (!existante && !creees.has(rarityId)) return ignoree(`fiche RAR « ${rarityId} » inconnue : mention ignorée`);

    const lu = lireMoleculeSurLeSite(m.molecule_sur_le_site);
    if (lu === "illisible") conflit(`molécule sur le site « ${m.molecule_sur_le_site} » illisible (attendu « molecules:<id> ») : à relier`);
    else if (lu !== null && !molecules.has(lu)) conflit(`molecules:${lu} : aucune fiche ; à relier`);
    const moleculeId = typeof lu === "number" && molecules.has(lu) ? lu : null;
    valeurs.molecule_id = moleculeId;
    return { ...comparer(m.cle, libelle, avant ?? undefined, valeurs), rarityId, ficheId, moleculeId };
  });
  return { raretes, mentions };
}

// ── Plan complet ─────────────────────────────────────────────────────────────

function compter(lignes: PlanLigne[]): Comptes {
  return {
    total: lignes.length,
    nouveaux: lignes.filter(l => l.action === "cree").length,
    remplaces: lignes.filter(l => l.action === "remplace").length,
    inchanges: lignes.filter(l => l.action === "inchange").length,
    ignores: lignes.filter(l => l.action === "ignore").length,
  };
}

function comparer(cle: string, libelle: string, avant: Ligne | undefined, valeurs: Ligne, ignorer: string[] = []): PlanLigne {
  if (!avant) return { cle, libelle, action: "cree", champs: [], avant: null, valeurs };
  const champs = champsChanges(avant, valeurs, ignorer);
  return { cle, libelle, action: champs.length ? "remplace" : "inchange", champs, avant, valeurs };
}

export type OptionsPlan = { userId?: number | null; dateImport?: string };

export function planifierImport(paquet: Paquet, etat: EtatBase, options: OptionsPlan = {}): PlanImport {
  const conflits: Conflit[] = [];
  const dateImport = options.dateImport ?? new Date().toISOString().slice(0, 10);
  const paquetOrigine = [paquet.origine, paquet.cree_le].filter(Boolean).join(" — ").slice(0, 255) || null;

  // Entrées
  const entrees = planifierEntrees(paquet, etat, conflits, options.userId ?? null, dateImport);
  const entreeParCle = new Map(entrees.map(e => [e.cle, e]));
  /** La fiche d'une Entrée : son id si elle existe, « nouvelle:<clé> » sinon ; null si elle ne sera pas écrite. */
  const ficheDe = (cle: string): string | null => {
    const e = entreeParCle.get(cle);
    if (!e) return null;
    if (e.aliasDe) return ficheDe(e.aliasDe);
    if (e.ficheId !== null) return String(e.ficheId);
    return e.creer ? `nouvelle:${e.cle}` : null;
  };

  // Documents
  const docsBase = new Map(etat.documents.map(d => [String(d.notion_id), d]));
  const documents = paquet.documents.map(d => {
    const conflitsDoc = (message: string) => conflits.push({ objet: "document", cle: d.notion_id, message });
    if (!d.titre) conflitsDoc("sans titre : « (sans titre) » à la place");
    const valeurs: Ligne = {
      titre: borne(d.titre ?? "(sans titre)", 500, conflits, "document", d.notion_id, "titre"),
      type: borne(d.type, 100, conflits, "document", d.notion_id, "type"),
      nature: borne(d.nature, 100, conflits, "document", d.notion_id, "nature"),
      rubrique: borne(d.rubrique, 255, conflits, "document", d.notion_id, "rubrique"),
      ligne_de_la_base: borne(d.ligne_de_la_base, 255, conflits, "document", d.notion_id, "ligne_de_la_base"),
      pourquoi: d.pourquoi,
      texte_markdown: d.texte_markdown,
      indices_origine: d.indices_origine == null ? null : JSON.stringify(d.indices_origine),
      paquet_origine: paquetOrigine,
    };
    for (const cle of d.entrees) {
      if (!entreeParCle.has(cle)) conflitsDoc(`Entrée « ${cle} » absente du paquet`);
    }
    return { ...comparer(d.notion_id, valeurs.titre, docsBase.get(d.notion_id), valeurs, ["paquet_origine"]), entrees: d.entrees };
  });
  const notionIdsDuPaquet = new Set(paquet.documents.map(d => d.notion_id));

  // Énoncés
  const enoncesBase = new Map(etat.enonces.map(e => [String(e.cle), e]));
  const enonces = paquet.enonces.map(e => {
    const conflitEnonce = (message: string) => conflits.push({ objet: "enonce", cle: e.cle, message });
    const date = lireDate(e.date_de_verification);
    const statut = e.statut ?? "Candidate";
    if (!(STATUTS_ENONCE as readonly string[]).includes(statut)) {
      conflitEnonce(`statut « ${statut} » hors des quatre valeurs (${STATUTS_ENONCE.join(", ")}) : gardé tel quel`);
    }
    if (date.texte) conflitEnonce(`date de vérification « ${date.texte} » illisible : gardée en texte`);
    const b = (v: string | null, n: number, champ: string) => borne(v, n, conflits, "enonce", e.cle, champ);
    const valeurs: Ligne = {
      assertion: e.assertion ?? "",
      sujet: e.sujet,
      predicat: b(e.predicat, 255, "predicat"),
      objet: e.objet,
      type_relation: b(e.type_de_relation, 100, "type_de_relation"),
      statut: b(statut, 30, "statut"),
      niveau_preuve: b(e.niveau_de_preuve, 30, "niveau_de_preuve"),
      confiance: b(e.confiance, 30, "confiance"),
      date_verification: date.date,
      date_verification_texte: date.texte,
      justification: e.justification,
      conditions: e.conditions,
      mecanisme: e.mecanisme,
      type_transformation: b(e.type_de_transformation, 255, "type_de_transformation"),
      entree_avant_transformation: e.entree_avant_transformation,
      entree_apres_transformation: e.entree_apres_transformation,
      produits_emissions: e.produits_emissions,
      effet_olfactif: e.effet_olfactif,
      echelle: b(e.echelle, 255, "echelle"),
      reversibilite: b(e.reversibilite, 255, "reversibilite"),
      processus_central: b(e.processus_central, 255, "processus_central"),
      etiquettes: enJson(e.etiquettes),
      sources_texte: e.sources_texte,
      sujet_sur_le_site: b(e.sujet_sur_le_site, 500, "sujet_sur_le_site"),
      objet_sur_le_site: b(e.objet_sur_le_site, 500, "objet_sur_le_site"),
      methode: "notion",
    };
    // Lot I1 : absent du paquet, un champ n'entre pas dans le plan (la valeur du site est gardée).
    for (const [champ, longueur] of CHAMPS_I1) {
      const valeur = e[champ];
      if (valeur !== undefined) valeurs[champ] = longueur === null ? valeur : b(valeur, longueur, champ);
    }
    if (e.nature_du_lien && !(NATURES_DU_LIEN as readonly string[]).includes(e.nature_du_lien)) {
      conflitEnonce(`nature du lien « ${e.nature_du_lien} » hors des cinq valeurs (${NATURES_DU_LIEN.join(", ")}) : gardée telle quelle`);
    }
    if (e.publication && !estMarqueMasque(e)) {
      conflitEnonce(`publication « ${e.publication} » : ignorée ; seule « ${PUBLICATION_MASQUE} » est admise, un paquet ne publie jamais`);
    }
    const avant = enoncesBase.get(e.cle);
    const ignorer = ["methode"];
    // Une validation faite sur le site par Ted (statut, date, justification)
    // n'est pas écrasée par l'import.
    if (avant?.statut_modifie_le) {
      if (avant.statut !== valeurs.statut) {
        conflitEnonce(`statut changé sur le site (${avant.statut}) : gardé ; le paquet dit « ${valeurs.statut} »`);
      }
      const reglage = ["statut", "date_verification", "date_verification_texte", "justification"];
      if (reglage.slice(1).some(c => !memeValeur(c, avant[c], valeurs[c]))) {
        conflitEnonce("date et justification réglées sur le site : gardées");
      }
      for (const c of reglage) valeurs[c] = avant[c] ?? null;
    }
    const plan = comparer(e.cle, (e.assertion ?? "").slice(0, 200), avant, valeurs, ignorer);
    let masque: EtatDuMasque | null = null;
    if (!e.assertion) {
      conflitEnonce("sans assertion : non importé");
      plan.action = "ignore";
    } else if (estMarqueMasque(e)) {
      masque = etatDuMasque(avant);
      if (masque === "regle_a_la_main") {
        if (Number(avant!.publique) === 1) conflitEnonce("marqué « masqué » par le paquet, publié à la main sur le site : laissé public");
      } else if (avant) {
        plan.champs = [...plan.champs, "publication"];
        plan.action = "remplace";
      }
    } else if (e.publication === null && avant && Number(avant.publique) !== 1 && avant.publie_par != null) {
      conflitEnonce("publication vide : l'énoncé reste masqué ; seul un geste à la main le rend visible");
    }
    for (const notionId of e.documents_sources) {
      if (!notionIdsDuPaquet.has(notionId) && !docsBase.has(notionId)) {
        conflitEnonce(`document « ${notionId} » absent du paquet et du site`);
      }
    }
    for (const cle of e.entrees) if (!entreeParCle.has(cle)) conflitEnonce(`Entrée « ${cle} » absente du paquet`);
    return { ...plan, masque, documents: e.documents_sources, entrees: e.entrees };
  });
  const masques = (etatDeLEnonce: EtatDuMasque) => enonces.filter(e => e.masque === etatDeLEnonce).length;
  const portent = (champ: (typeof CHAMPS_I1)[number][0]) => paquet.enonces.filter(e => e[champ]).length;

  // Termes et lieux-périodes
  const termesBase = new Map(etat.termes.map(t => [String(t.cle), t]));
  const termes = paquet.termes.flatMap(t => {
    const cle = normaliserTitre(t.titre).slice(0, 191);
    if (!cle) {
      conflits.push({ objet: "terme", cle: "(sans titre)", message: "terme sans titre : non importé" });
      return [];
    }
    const b = (v: string | null, n: number, champ: string) => borne(v, n, conflits, "terme", cle, champ);
    const valeurs: Ligne = {
      titre: b(t.titre, 255, "titre"),
      type: b(t.type, 100, "type"),
      statut: b(t.statut, 30, "statut"),
      axes: enJson(t.axes),
      contextes: enJson(t.contextes),
      molecules: enJson(t.molecules),
      resume: t.resume,
    };
    return [comparer(cle, t.titre ?? cle, termesBase.get(cle), valeurs)];
  });
  const lieuxBase = new Map(etat.lieux.map(l => [String(l.cle), l]));
  const lieux = paquet.lieux_periodes.flatMap(l => {
    const cle = normaliserTitre(l.nom).slice(0, 191);
    if (!cle) {
      conflits.push({ objet: "lieu", cle: "(sans nom)", message: "lieu-période sans nom : non importé" });
      return [];
    }
    const coord = lireCoordonnees(l.coordonnees);
    if (l.coordonnees && !coord) conflits.push({ objet: "lieu", cle, message: `coordonnées « ${l.coordonnees} » illisibles : gardées en texte` });
    const b = (v: string | null, n: number, champ: string) => borne(v, n, conflits, "lieu", cle, champ);
    const valeurs: Ligne = {
      nom: b(l.nom, 255, "nom"),
      type: b(l.type, 100, "type"),
      coordonnees_texte: b(l.coordonnees, 255, "coordonnees"),
      latitude: coord?.latitude ?? null,
      longitude: coord?.longitude ?? null,
      debut_texte: b(l.debut, 100, "debut"),
      debut_annee: lireAnnee(l.debut),
      fin_texte: b(l.fin, 100, "fin"),
      fin_annee: lireAnnee(l.fin),
      echelle: b(l.echelle, 100, "echelle"),
      etiquettes: enJson(l.etiquettes),
      resume: l.resume,
    };
    return [comparer(cle, l.nom ?? cle, lieuxBase.get(cle), valeurs)];
  });

  // Liens : seuls les liens nouveaux sont écrits ; aucun n'est retiré.
  const docIdBase = (notionId: string) => (docsBase.has(notionId) ? Number(docsBase.get(notionId)!.id) : null);
  const enonceIdBase = (cle: string) => (enoncesBase.has(cle) ? Number(enoncesBase.get(cle)!.id) : null);
  const existe = (paires: Array<[number, number]>) => {
    const s = new Set(paires.map(([a, b]) => `${a}:${b}`));
    return (a: number | null, b: string | null) => a !== null && b !== null && !b.startsWith("nouvelle:") && s.has(`${a}:${b}`);
  };
  const docEntreeExiste = existe(etat.liensDocumentEntree);
  const enonceDocExiste = existe(etat.liensEnonceDocument);
  const enonceEntreeExiste = existe(etat.liensEnonceEntree);

  const liens: PlanImport["liens"] = { documentEntree: [], enonceDocument: [], enonceEntree: [] };
  const dejaDocEntree = new Set<string>();
  for (const d of documents) {
    for (const cle of d.entrees) {
      const fiche = ficheDe(cle);
      if (!fiche || dejaDocEntree.has(`${d.cle}|${fiche}`)) continue;
      dejaDocEntree.add(`${d.cle}|${fiche}`);
      if (!docEntreeExiste(docIdBase(d.cle), fiche)) liens.documentEntree.push([d.cle, cle]);
    }
  }
  const dejaEnonce = new Set<string>();
  for (const e of enonces) {
    if (e.action === "ignore") continue;
    for (const notionId of e.documents) {
      if (!notionIdsDuPaquet.has(notionId) && !docsBase.has(notionId)) continue;
      if (dejaEnonce.has(`d|${e.cle}|${notionId}`)) continue;
      dejaEnonce.add(`d|${e.cle}|${notionId}`);
      const docId = docIdBase(notionId);
      if (!enonceDocExiste(enonceIdBase(e.cle), docId === null ? null : String(docId))) liens.enonceDocument.push([e.cle, notionId]);
    }
    for (const cle of e.entrees) {
      const fiche = ficheDe(cle);
      if (!fiche || dejaEnonce.has(`e|${e.cle}|${fiche}`)) continue;
      dejaEnonce.add(`e|${e.cle}|${fiche}`);
      if (!enonceEntreeExiste(enonceIdBase(e.cle), fiche)) liens.enonceEntree.push([e.cle, cle]);
    }
  }

  // Fiches RAR et mentions (lot N4d)
  const { raretes, mentions } = planifierRaretes(paquet, etat, conflits);
  const mentionsEcrites = mentions.filter(m => m.action !== "ignore");

  const presentes = entrees.filter(e => e.ficheId !== null && !e.aliasDe);
  const nouvelles = entrees.filter(e => e.creer);
  return {
    entrees,
    entreesPresentes: presentes,
    entreesNouvelles: nouvelles,
    documents,
    enonces,
    termes,
    lieux,
    raretes,
    mentions,
    liens,
    comptes: {
      entrees: {
        total: entrees.length,
        presentes: presentes.length,
        nouvelles: nouvelles.length,
        parIdSite: presentes.filter(e => e.par === "id_sur_le_site").length,
        parDoi: presentes.filter(e => e.par === "doi").length,
        parTitre: presentes.filter(e => e.par === "titre").length,
        parReunion: presentes.filter(e => e.par === "réunion").length,
        ignorees: entrees.filter(e => e.ficheId === null && !e.creer && !e.aliasDe).length,
        inchangees: entrees.filter(e => e.notionAction === "inchange").length,
        remplacees: entrees.filter(e => e.notionAction === "remplace").length,
      },
      documents: compter(documents),
      enonces: compter(enonces),
      champsDesEnonces: { natureDuLien: portent("nature_du_lien"), portee: portent("portee"), referenceVerifiee: portent("reference_verifiee") },
      masques: {
        total: enonces.filter(e => e.masque).length,
        nouveaux: masques("nouveau"),
        jamaisDecides: masques("jamais_decide"),
        publicsParLaRegle: masques("public_par_la_regle"),
        reglesALaMain: masques("regle_a_la_main"),
      },
      termes: compter(termes),
      lieux: compter(lieux),
      raretes: {
        total: raretes.length,
        nouvelles: raretes.filter(r => r.action === "cree").length,
        dejaLa: raretes.filter(r => r.action === "deja_la").length,
        ignorees: raretes.filter(r => r.action === "ignore").length,
      },
      mentions: {
        ...compter(mentions),
        reliees: mentionsEcrites.filter(m => m.moleculeId !== null).length,
        aRelier: mentionsEcrites.filter(m => m.moleculeId === null).length,
      },
      liens: {
        documentEntree: liens.documentEntree.length,
        enonceDocument: liens.enonceDocument.length,
        enonceEntree: liens.enonceEntree.length,
      },
    },
    conflits,
  };
}

// ── Lecture de la base ───────────────────────────────────────────────────────

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

const paires = (rows: Ligne[], a: string, b: string) => rows.map(r => [Number(r[a]), Number(r[b])] as [number, number]);

function tableAbsente(error: unknown): boolean {
  const e = error as { code?: string; errno?: number };
  return e?.code === "ER_NO_SUCH_TABLE" || e?.errno === 1146;
}

/** Lot N4d : les fiches RAR, les mentions déjà importées, les molécules que désignent les mentions. */
async function lireEtatRaretes(conn: PoolConnection, paquet: Paquet): Promise<Pick<EtatBase, "raretes" | "mentionsRaretes" | "moleculesConnues" | "tablesN4d">> {
  let mentionsRaretes: Ligne[];
  try {
    mentionsRaretes = await lignes(conn, "SELECT * FROM rarete_molecules");
    await conn.query("SELECT 1 FROM raretes_masquees LIMIT 0");
  } catch (error) {
    if (tableAbsente(error)) return { raretes: [], mentionsRaretes: [], moleculesConnues: [], tablesN4d: false };
    throw error;
  }
  const raretes = (await lignes(conn, "SELECT id, rarity_id, name FROM aromatic_rarities")).map(r => ({
    id: Number(r.id),
    rarity_id: String(r.rarity_id),
    name: r.name == null ? null : String(r.name),
  }));
  const ids = [
    ...new Set(paquet.mentions_raretes.map(m => lireMoleculeSurLeSite(m.molecule_sur_le_site)).filter((v): v is number => typeof v === "number")),
  ];
  const moleculesConnues = ids.length ? (await lignes(conn, "SELECT id FROM molecules WHERE id IN (?)", [ids])).map(r => Number(r.id)) : [];
  return { raretes, mentionsRaretes, moleculesConnues, tablesN4d: true };
}

/** L'état de la base que lit le plan ; les tables du lot N4d seulement si le paquet porte ses sections. */
export async function lireEtatBase(conn: PoolConnection, paquet?: Paquet): Promise<EtatBase> {
  const raretes = paquet && porteDesRaretes(paquet) ? await lireEtatRaretes(conn, paquet) : { raretes: [], mentionsRaretes: [], moleculesConnues: [], tablesN4d: true };
  const [colonnes] = await conn.query("SHOW COLUMNS FROM enonces");
  const noms = new Set((colonnes as Ligne[]).map(c => String(c.Field)));
  return {
    ...raretes,
    colonnesI1: CHAMPS_I1.every(([c]) => noms.has(c)),
    fiches: (await lignes(conn, "SELECT id, doi, title FROM bibliography_entries")) as Fiche[],
    entreesNotion: await lignes(conn, "SELECT * FROM entrees_notion"),
    documents: await lignes(conn, "SELECT * FROM documents_travail"),
    enonces: await lignes(
      conn,
      "SELECT *, DATE_FORMAT(date_verification, '%Y-%m-%d') AS date_verification FROM enonces"
    ),
    termes: await lignes(conn, "SELECT * FROM termes"),
    lieux: await lignes(conn, "SELECT * FROM lieux_periodes"),
    liensDocumentEntree: paires(await lignes(conn, "SELECT document_id, bibliography_entry_id FROM document_entree_liens"), "document_id", "bibliography_entry_id"),
    liensEnonceDocument: paires(await lignes(conn, "SELECT enonce_id, document_id FROM enonce_document_liens"), "enonce_id", "document_id"),
    liensEnonceEntree: paires(await lignes(conn, "SELECT enonce_id, bibliography_entry_id FROM enonce_entree_liens"), "enonce_id", "bibliography_entry_id"),
  };
}

// ── Aperçu ───────────────────────────────────────────────────────────────────

export type Apercu = ReturnType<typeof resumerPlan> & {
  empreinte: string;
  format: string | null;
  creeLe: string | null;
  origine: string | null;
  erreurs: string[];
  avertissements: string[];
};

function resumerPlan(plan: PlanImport) {
  const entree = (e: PlanEntree) => ({
    cle: e.cle,
    titre: e.titre,
    doi: e.doi,
    annee: e.annee,
    ficheId: e.ficheId,
    ficheTitre: e.ficheTitre,
    par: e.par,
    aliasDe: e.aliasDe,
    notionAction: e.notionAction,
    champs: e.champs,
  });
  return {
    comptes: plan.comptes,
    entreesPresentes: plan.entreesPresentes.map(entree),
    entreesNouvelles: plan.entreesNouvelles.map(entree),
    documents: plan.documents.map(d => ({
      notionId: d.cle,
      titre: d.libelle,
      type: d.valeurs.type as string | null,
      nature: d.valeurs.nature as string | null,
      action: d.action,
      champs: d.champs,
    })),
    enonces: plan.enonces.map(e => ({
      cle: e.cle,
      assertion: e.libelle,
      statut: e.valeurs.statut as string,
      typeRelation: e.valeurs.type_relation as string | null,
      action: e.action,
      champs: e.champs,
    })),
    /** Lot I1 : publics par la règle, ils ne le seront plus après cet import. */
    publicsMasques: plan.enonces.filter(e => e.masque === "public_par_la_regle").map(e => ({ cle: e.cle, assertion: e.libelle })),
    termes: plan.termes.map(t => ({ cle: t.cle, titre: t.libelle, action: t.action, champs: t.champs })),
    lieux: plan.lieux.map(l => ({ cle: l.cle, nom: l.libelle, action: l.action, champs: l.champs })),
    raretes: plan.raretes.map(r => ({ rarityId: r.rarityId, nom: r.nom, action: r.action, ficheId: r.ficheId })),
    mentions: plan.mentions.map(m => ({
      cle: m.cle,
      rarityId: m.rarityId,
      molecule: (m.valeurs.molecule_texte as string | null) ?? null,
      moleculeId: m.moleculeId,
      type: (m.valeurs.type as string | null) ?? null,
      action: m.action,
      champs: m.champs,
    })),
    conflits: plan.conflits,
  };
}

export async function apercuImport(conn: PoolConnection, texte: string, options: OptionsPlan = {}): Promise<Apercu> {
  const empreinte = empreinteDuTexte(texte);
  const { paquet, erreurs, avertissements } = lirePaquet(texte);
  if (!paquet || erreurs.length) {
    const vide = planifierImport(
      { format: "", cree_le: null, origine: null, entrees: [], documents: [], enonces: [], termes: [], lieux_periodes: [], raretes: [], mentions_raretes: [] },
      etatVide()
    );
    return { ...resumerPlan(vide), empreinte, format: paquet?.format ?? null, creeLe: paquet?.cree_le ?? null, origine: paquet?.origine ?? null, erreurs, avertissements };
  }
  const etat = await lireEtatBase(conn, paquet);
  const plan = planifierImport(paquet, etat, options);
  return {
    ...resumerPlan(plan),
    empreinte,
    format: paquet.format,
    creeLe: paquet.cree_le,
    origine: paquet.origine,
    erreurs: [...erreurs, ...erreursDeLaBase(paquet, etat, options.userId)],
    avertissements,
  };
}

// ── Application ──────────────────────────────────────────────────────────────

const LIBELLE_DU_MASQUE: Record<EtatDuMasque, string> = {
  nouveau: "nouvel énoncé",
  jamais_decide: "jamais décidé",
  public_par_la_regle: "public par la règle",
  regle_a_la_main: "réglé à la main",
};

type LigneJournal = { action: string; objet: string; cle: string | null; detail: string | null };

async function inserer(conn: PoolConnection, table: string, valeurs: Ligne): Promise<number> {
  const colonnes = Object.keys(valeurs);
  const [resultat] = await conn.query<ResultSetHeader>(
    `INSERT INTO \`${table}\` (${colonnes.map(c => `\`${c}\``).join(", ")}) VALUES (${colonnes.map(() => "?").join(", ")})`,
    colonnes.map(c => valeurs[c])
  );
  return resultat.insertId;
}

async function mettreAJour(conn: PoolConnection, table: string, id: number, valeurs: Ligne): Promise<void> {
  const colonnes = Object.keys(valeurs);
  if (!colonnes.length) return;
  await conn.query(
    `UPDATE \`${table}\` SET ${colonnes.map(c => `\`${c}\` = ?`).join(", ")} WHERE id = ?`,
    [...colonnes.map(c => valeurs[c]), id]
  );
}

/** Copie la ligne entière telle qu'elle est en base, avant de la remplacer. */
export async function archiverLigne(
  conn: PoolConnection,
  table: string,
  id: number,
  raison: string,
  origine: string,
  importId: number | null,
  cle: string | null = null
): Promise<void> {
  const [rows] = await conn.query(`SELECT * FROM \`${table}\` WHERE id = ? FOR UPDATE`, [id]);
  const ligne = (rows as Ligne[])[0];
  if (!ligne) return;
  await conn.query(
    "INSERT INTO archive_valeurs (table_nom, ligne_id, ligne_cle, valeurs, raison, origine, import_id) VALUES (?, ?, ?, ?, ?, ?, ?)",
    [table, id, cle, JSON.stringify(ligne), raison.slice(0, 255), origine.slice(0, 100), importId]
  );
}

async function insererPaires(conn: PoolConnection, table: string, colonnes: [string, string], paires: Array<[number, number]>, importId: number) {
  for (let i = 0; i < paires.length; i += 500) {
    const lot = paires.slice(i, i + 500);
    await conn.query(
      `INSERT IGNORE INTO \`${table}\` (\`${colonnes[0]}\`, \`${colonnes[1]}\`, import_id) VALUES ${lot.map(() => "(?, ?, ?)").join(", ")}`,
      lot.flatMap(([a, b]) => [a, b, importId])
    );
  }
}

export type ResultatImport = { importId: number; comptes: PlanImport["comptes"]; conflits: Conflit[]; journal: LigneJournal[] };

export class EmpreinteDifferente extends Error {}
export class PaquetIllisible extends Error {}

export async function appliquerImport(
  conn: PoolConnection,
  texte: string,
  options: { empreinteAttendue: string; userId: number | null; nomFichier?: string | null }
): Promise<ResultatImport> {
  const empreinte = empreinteDuTexte(texte);
  if (empreinte !== options.empreinteAttendue) {
    throw new EmpreinteDifferente("Le paquet n'est pas celui de l'aperçu : relancer l'aperçu.");
  }
  const { paquet, erreurs } = lirePaquet(texte);
  if (!paquet || erreurs.length) throw new PaquetIllisible(`Paquet refusé : ${erreurs.join(" ; ")}`);

  const nomFichier = options.nomFichier?.slice(0, 255) ?? null;
  const paquetOrigine = paquet.origine?.slice(0, 255) ?? null;
  await conn.beginTransaction();
  try {
    const etat = await lireEtatBase(conn, paquet);
    const erreursBase = erreursDeLaBase(paquet, etat, options.userId);
    if (erreursBase.length) throw new PaquetIllisible(`Paquet refusé : ${erreursBase.join(" ; ")}`);
    const plan = planifierImport(paquet, etat, { userId: options.userId });
    const importId = await inserer(conn, "sources_imports", {
      empreinte,
      format: paquet.format,
      paquet_cree_le: paquet.cree_le?.slice(0, 40) ?? null,
      paquet_origine: paquetOrigine,
      nom_fichier: nomFichier,
      statut: "en_cours",
      applique_par: options.userId,
    });
    const origine = `import des sources n° ${importId}`;
    const journal: LigneJournal[] = [];
    const noter = (action: string, objet: string, cle: string | null, detail: string | null = null) =>
      journal.push({ action, objet, cle, detail });

    // Entrées : fiches créées, fiches reliées, ce que dit le paquet.
    const ficheParCle = new Map<string, number>();
    for (const e of plan.entrees.filter(x => !x.aliasDe)) {
      let ficheId = e.ficheId;
      if (e.creer && e.insertion) {
        let insertion = e.insertion;
        const [pris] = await conn.query("SELECT id FROM bibliography_entries WHERE entry_key = ?", [insertion.entry_key]);
        if ((pris as Ligne[]).length) insertion = { ...insertion, entry_key: `${insertion.entry_key}-${importId}` };
        ficheId = await inserer(conn, "bibliography_entries", insertion);
        noter("cree", "fiche", e.cle, `bibliography_entries n° ${ficheId} : ${e.titre ?? ""}`.slice(0, 1000));
      }
      if (ficheId === null) {
        noter("ignore", "entree", e.cle, "ni fiche existante ni fiche créée");
        continue;
      }
      ficheParCle.set(e.cle, ficheId);
      if (e.notionAction === "cree") {
        await inserer(conn, "entrees_notion", {
          ...e.notion,
          bibliography_entry_id: ficheId,
          methode: METHODE_NOTION,
          creee_par_import: e.creer ? 1 : 0,
          rapprochee_par: e.creer ? "creation" : e.par,
          import_id: importId,
        });
        if (!e.creer) noter("relie", "entree", e.cle, `fiche ${ficheId} (par ${e.par})`);
      } else if (e.notionAction === "remplace" && e.notionAvant) {
        await archiverLigne(conn, "entrees_notion", Number(e.notionAvant.id), `import : ${e.champs.join(", ")}`, origine, importId, e.cle);
        await mettreAJour(conn, "entrees_notion", Number(e.notionAvant.id), { ...e.notion, import_id: importId });
        noter("remplace", "entree", e.cle, e.champs.join(", "));
      }
    }
    for (const e of plan.entrees.filter(x => x.aliasDe)) {
      const cible = ficheParCle.get(e.aliasDe!);
      if (cible !== undefined) ficheParCle.set(e.cle, cible);
    }

    // Documents
    const docParNotionId = new Map<string, number>();
    const [docsExistants] = await conn.query("SELECT id, notion_id FROM documents_travail");
    for (const d of docsExistants as Ligne[]) docParNotionId.set(String(d.notion_id), Number(d.id));
    for (const d of plan.documents) {
      if (d.action === "cree") {
        const id = await inserer(conn, "documents_travail", { ...d.valeurs, notion_id: d.cle, import_id: importId });
        docParNotionId.set(d.cle, id);
        noter("cree", "document", d.cle, d.libelle);
      } else if (d.action === "remplace" && d.avant) {
        const id = Number(d.avant.id);
        await archiverLigne(conn, "documents_travail", id, `import : ${d.champs.join(", ")}`, origine, importId, d.cle);
        await mettreAJour(conn, "documents_travail", id, { ...d.valeurs, import_id: importId });
        noter("remplace", "document", d.cle, d.champs.join(", "));
      }
    }

    // Termes et lieux-périodes
    for (const [table, objet, liste] of [["termes", "terme", plan.termes], ["lieux_periodes", "lieu", plan.lieux]] as const) {
      for (const l of liste) {
        if (l.action === "cree") {
          await inserer(conn, table, { ...l.valeurs, cle: l.cle, import_id: importId });
          noter("cree", objet, l.cle, l.libelle);
        } else if (l.action === "remplace" && l.avant) {
          await archiverLigne(conn, table, Number(l.avant.id), `import : ${l.champs.join(", ")}`, origine, importId, l.cle);
          await mettreAJour(conn, table, Number(l.avant.id), { ...l.valeurs, import_id: importId });
          noter("remplace", objet, l.cle, l.champs.join(", "));
        }
      }
    }

    // Énoncés
    const enonceParCle = new Map<string, number>();
    const [enoncesExistants] = await conn.query("SELECT id, cle FROM enonces");
    for (const e of enoncesExistants as Ligne[]) enonceParCle.set(String(e.cle), Number(e.id));
    /** Lot I1 : non public, au nom du compte qui applique. La condition redit l'état lu : un geste à la main fait entre-temps l'emporte. */
    const masquer = async (id: number, e: PlanEnonce) => {
      const [r] = await conn.query<ResultSetHeader>(
        "UPDATE enonces SET publique = 0, publie_le = CURRENT_TIMESTAMP, publie_par = ? WHERE id = ? AND (publie_par IS NULL OR publie_par = 0)",
        [options.userId, id]
      );
      if (r.affectedRows) noter("masque", "enonce", e.cle, `masqué par le paquet (compte ${options.userId}) ; avant : ${LIBELLE_DU_MASQUE[e.masque!]}`);
      else noter("conflit", "enonce", e.cle, "réglé à la main pendant l'import : non masqué");
    };
    for (const e of plan.enonces) {
      if (e.action === "cree") {
        const id = await inserer(conn, "enonces", { ...e.valeurs, cle: e.cle, import_id: importId });
        enonceParCle.set(e.cle, id);
        noter("cree", "enonce", e.cle, e.libelle);
        if (e.masque) await masquer(id, e);
      } else if (e.action === "remplace" && e.avant) {
        const id = Number(e.avant.id);
        await archiverLigne(conn, "enonces", id, `import : ${e.champs.join(", ")}`, origine, importId, e.cle);
        const { methode: _methode, ...valeurs } = e.valeurs;
        await mettreAJour(conn, "enonces", id, { ...valeurs, import_id: importId });
        noter("remplace", "enonce", e.cle, e.champs.join(", "));
        if (e.masque && e.masque !== "regle_a_la_main") await masquer(id, e);
      } else if (e.action === "ignore") {
        noter("ignore", "enonce", e.cle, "sans assertion");
      }
    }

    // Fiches RAR et mentions de molécules (lot N4d). Une fiche créée est cachée du site public
    // jusqu'à ce que Ted la complète ; une fiche existante n'est jamais réécrite.
    const rareteParId = new Map<string, number>();
    for (const r of plan.raretes) {
      if (r.action === "cree" && r.valeurs) {
        const id = await inserer(conn, "aromatic_rarities", r.valeurs);
        await conn.query("INSERT INTO raretes_masquees (aromatic_rarity_id, raison, origine) VALUES (?, ?, ?)", [
          id,
          RAISON_FICHE_A_COMPLETER,
          origine.slice(0, 100),
        ]);
        rareteParId.set(r.rarityId, id);
        noter("cree", "rarete", r.rarityId, `aromatic_rarities n° ${id} : ${r.nom ?? ""} ; cachée du site public (${RAISON_FICHE_A_COMPLETER})`.slice(0, 1000));
      } else if (r.action === "deja_la" && r.ficheId !== null) {
        rareteParId.set(r.rarityId, r.ficheId);
        noter("deja_la", "rarete", r.rarityId, `aromatic_rarities n° ${r.ficheId} : fiche existante, non réécrite`);
      } else if (r.action === "ignore") {
        noter("ignore", "rarete", r.rarityId, "non créée (voir les conflits)");
      }
    }
    for (const m of plan.mentions) {
      const ficheId = m.ficheId ?? (m.rarityId ? rareteParId.get(m.rarityId) : undefined);
      if (m.action === "ignore" || ficheId === undefined) {
        noter("ignore", "mention", m.cle, m.rarityId ? `fiche RAR « ${m.rarityId} » inconnue` : "sans fiche RAR");
        continue;
      }
      const valeurs: Ligne = { ...m.valeurs, aromatic_rarity_id: ficheId };
      const molecule = m.moleculeId !== null ? `molécule n° ${m.moleculeId}` : "à relier";
      if (m.action === "cree") {
        // Une mention est une note de Ted : provenance N (lot N4b, server/provenance-ecritures.test.ts).
        await conn.query(
          `INSERT INTO rarete_molecules
             (cle, aromatic_rarity_id, molecule_id, molecule_texte, marqueur_brut, type, commentaire, a_regarder, etiquettes, provenance, import_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            m.cle,
            valeurs.aromatic_rarity_id,
            valeurs.molecule_id,
            valeurs.molecule_texte,
            valeurs.marqueur_brut,
            valeurs.type,
            valeurs.commentaire,
            valeurs.a_regarder,
            valeurs.etiquettes,
            PROVENANCE_DE_L_ECRITURE.notesDeTed,
            importId,
          ]
        );
        noter("cree", "mention", m.cle, `${m.rarityId} : ${molecule}`);
      } else if (m.action === "remplace" && m.avant) {
        const id = Number(m.avant.id);
        await archiverLigne(conn, "rarete_molecules", id, `import : ${m.champs.join(", ")}`, origine, importId, m.cle);
        // La provenance n'est pas réécrite : une mise à jour ne la change pas (lot N4b).
        await mettreAJour(conn, "rarete_molecules", id, { ...valeurs, import_id: importId });
        noter("remplace", "mention", m.cle, `${m.champs.join(", ")} (${molecule})`);
      }
    }

    // Liens nouveaux
    const resoudre = <A, B>(liste: Array<[string, string]>, a: (k: string) => A | undefined, b: (k: string) => B | undefined) =>
      liste.flatMap(([x, y]) => {
        const ia = a(x);
        const ib = b(y);
        return ia === undefined || ib === undefined ? [] : [[ia, ib] as [A, B]];
      });
    const docEntree = resoudre(plan.liens.documentEntree, k => docParNotionId.get(k), k => ficheParCle.get(k));
    const enonceDoc = resoudre(plan.liens.enonceDocument, k => enonceParCle.get(k), k => docParNotionId.get(k));
    const enonceEntree = resoudre(plan.liens.enonceEntree, k => enonceParCle.get(k), k => ficheParCle.get(k));
    await insererPaires(conn, "document_entree_liens", ["document_id", "bibliography_entry_id"], docEntree as Array<[number, number]>, importId);
    await insererPaires(conn, "enonce_document_liens", ["enonce_id", "document_id"], enonceDoc as Array<[number, number]>, importId);
    await insererPaires(conn, "enonce_entree_liens", ["enonce_id", "bibliography_entry_id"], enonceEntree as Array<[number, number]>, importId);
    if (docEntree.length) noter("cree", "liens", null, `${docEntree.length} lien(s) document ↔ Entrée`);
    if (enonceDoc.length) noter("cree", "liens", null, `${enonceDoc.length} lien(s) énoncé ↔ document`);
    if (enonceEntree.length) noter("cree", "liens", null, `${enonceEntree.length} lien(s) énoncé ↔ Entrée`);

    for (const c of plan.conflits) noter("conflit", c.objet, c.cle, c.message);
    const inchanges =
      plan.documents.filter(d => d.action === "inchange").length +
      plan.enonces.filter(e => e.action === "inchange").length +
      plan.termes.filter(t => t.action === "inchange").length +
      plan.lieux.filter(l => l.action === "inchange").length +
      plan.mentions.filter(m => m.action === "inchange").length +
      plan.entrees.filter(e => e.notionAction === "inchange").length;
    if (inchanges) noter("inchange", "tout", null, `${inchanges} ligne(s) déjà à jour, non réécrites`);

    for (let i = 0; i < journal.length; i += 300) {
      const lot = journal.slice(i, i + 300);
      await conn.query(
        `INSERT INTO sources_import_journal (import_id, rang, action, objet, cle, detail) VALUES ${lot.map(() => "(?, ?, ?, ?, ?, ?)").join(", ")}`,
        lot.flatMap((l, j) => [importId, i + j + 1, l.action, l.objet, l.cle?.slice(0, 191) ?? null, l.detail])
      );
    }
    await conn.query("UPDATE sources_imports SET statut = 'applique', comptes = ?, fin = CURRENT_TIMESTAMP WHERE id = ?", [
      JSON.stringify(plan.comptes),
      importId,
    ]);
    await conn.commit();
    return { importId, comptes: plan.comptes, conflits: plan.conflits, journal };
  } catch (error) {
    await conn.rollback();
    // L'échec se note hors de la transaction annulée.
    try {
      const id = await inserer(conn, "sources_imports", {
        empreinte,
        format: paquet.format,
        paquet_cree_le: paquet.cree_le?.slice(0, 40) ?? null,
        paquet_origine: paquetOrigine,
        nom_fichier: nomFichier,
        statut: "echec",
        applique_par: options.userId,
      });
      await conn.query(
        "INSERT INTO sources_import_journal (import_id, rang, action, objet, cle, detail) VALUES (?, 1, 'echec', 'import', NULL, ?)",
        [id, String((error as Error).message ?? error).slice(0, 2000)]
      );
      await conn.query("UPDATE sources_imports SET fin = CURRENT_TIMESTAMP WHERE id = ?", [id]);
    } catch {
      // le journal d'échec est un confort : l'erreur d'origine prime
    }
    throw error;
  }
}
