/**
 * Lot L2, étape 4 : rapprochements proposés, jamais appliqués seuls.
 *
 * Pour chaque énoncé, le sujet et l'objet sont rapprochés de ce que le site
 * connaît déjà :
 *   - plante (Taxon) ou molécule : d'abord par les identifiants lus dans le
 *     texte (Wikidata « Q… », PubChem « CID … »), puis par les noms et les
 *     synonymes (égalité après normalisation : accents, casse, ponctuation) ;
 *   - côté d'un ancien type de relation (« Entrée ↔ Contexte », ou un côté
 *     hors des six types) : thème (thematic_axes), terme ou lieu-période, par
 *     le nom.
 * Chaque proposition entre dans `rapprochements_proposes` avec le statut
 * « Candidate » et une confiance vide. Rien n'est appliqué : l'énoncé ne
 * change que lorsqu'un administrateur accepte, et sa ligne est d'abord
 * archivée. Aucune table existante n'est écrite.
 *
 * La recherche des DOI d'Entrées sans DOI par le titre est dans
 * ./doiParTitre.ts (suite 2 du lot L2, 12.12) : ses propositions entrent dans
 * la même table, sur bibliography_entries, avec la méthode « openalex-titre ».
 */
import type { PoolConnection, ResultSetHeader } from "mysql2/promise";
import { sqlInt } from "../db/sqlInt";
import { archiverLigne } from "./import";
import { noticeDeLArticle } from "./noticesDesEnonces";
import { normaliserTitre } from "./paquet";

type Ligne = Record<string, any>;

export const TYPES_OBJET = ["Entrée", "Contexte", "Terme", "Lieu-période", "Taxon", "Molécule"] as const;
export type TypeObjet = (typeof TYPES_OBJET)[number];
export const DECISIONS = ["Acceptée", "Rejetée"] as const;
export const STATUTS_RAPPROCHEMENT = ["Candidate", "Acceptée", "Rejetée"] as const;
export const ORIGINE_DECISION = "administration : rapprochements des sources";
/** Au plus tant de propositions par champ : au-delà, le nom est trop commun pour aider. */
export const PROPOSITIONS_PAR_CHAMP = 5;

export const RECHERCHE_DOI = {
  disponible: true as boolean,
  raison: "La recherche des DOI par le titre (OpenAlex) se lance plus bas, dans « DOI par le titre ».",
};

const SYNONYMES_DE_TYPE: Record<string, TypeObjet> = {
  entree: "Entrée",
  entrees: "Entrée",
  article: "Entrée",
  articles: "Entrée",
  source: "Entrée",
  sources: "Entrée",
  contexte: "Contexte",
  contextes: "Contexte",
  theme: "Contexte",
  themes: "Contexte",
  terme: "Terme",
  termes: "Terme",
  "lieu periode": "Lieu-période",
  "lieux periodes": "Lieu-période",
  "lieu periodes": "Lieu-période",
  taxon: "Taxon",
  taxons: "Taxon",
  plante: "Taxon",
  plantes: "Taxon",
  espece: "Taxon",
  especes: "Taxon",
  molecule: "Molécule",
  molecules: "Molécule",
  compose: "Molécule",
  composes: "Molécule",
};

/** Un libellé de type (« thème », « Plante ») → l'un des six types, ou null. */
export function typeCanonique(libelle: string | null | undefined): TypeObjet | null {
  return SYNONYMES_DE_TYPE[normaliserTitre(libelle)] ?? null;
}

function cotes(typeRelation: string | null | undefined): string[] {
  if (!typeRelation || !typeRelation.trim()) return [];
  return typeRelation
    .split(/\s*(?:↔|<->|<=>|⇄|→|->|—|–)\s*/)
    .map(s => s.trim())
    .filter(Boolean)
    .slice(0, 2);
}

/** « Taxon ↔ Molécule » → ["Taxon", "Molécule"] ; un côté inconnu ou absent → null. */
export function typesDesCotes(typeRelation: string | null | undefined): [TypeObjet | null, TypeObjet | null] {
  const c = cotes(typeRelation);
  return [typeCanonique(c[0]), typeCanonique(c[1])];
}

/** Un ancien type : un côté « Contexte » (thème, terme ou lieu, mêlés dans Notion) ou hors des six types. */
export function estAncienType(typeRelation: string | null | undefined): boolean {
  return cotes(typeRelation).some(c => {
    const t = typeCanonique(c);
    return t === null || t === "Contexte";
  });
}

/** Les identifiants Wikidata (Q…) et PubChem (CID …) écrits dans un texte, dans l'ordre. */
export function identifiantsDuTexte(texte: string | null | undefined): { wikidata: string[]; pubchem: number[] } {
  const t = texte ?? "";
  const wikidata = [...new Set([...t.matchAll(/\bQ[1-9]\d{0,9}\b/g)].map(m => m[0]))];
  const pubchem = [
    ...new Set(
      [...t.matchAll(/(?:\bCID\b|pubchem(?:\.ncbi\.nlm\.nih\.gov\/compound)?)\s*[:#=/]?\s*(\d{1,10})\b/gi)].map(m => Number(m[1]))
    ),
  ];
  return { wikidata, pubchem };
}

/** Les formes d'un nom à comparer : entier, sans la parenthèse, puis le contenu de chaque parenthèse. */
export function nomsATester(texte: string | null | undefined): string[] {
  if (!texte || !texte.trim()) return [];
  const formes = [
    normaliserTitre(texte),
    normaliserTitre(texte.replace(/\([^)]*\)/g, " ")),
    ...[...texte.matchAll(/\(([^)]*)\)/g)].map(m => normaliserTitre(m[1])),
  ];
  return [...new Set(formes.filter(f => f.length >= 2))];
}

// ── Les références du site ───────────────────────────────────────────────────

/** Une fiche du site visée par une proposition. */
export type CibleProposee = { type: TypeObjet; table: string; id: number; libelle: string };
type Cible = CibleProposee;
type Trouvee = Cible & { methode: string; indice: string };

/** Le libellé d'une plante dans une proposition : « nom (nom latin) ». */
export const libelleDePlante = (p: { name?: unknown; latin_name?: unknown }) =>
  p.latin_name ? `${p.name} (${p.latin_name})` : String(p.name ?? "");

/** L'indice d'une proposition, quand le champ trouve plus de fiches que le plafond. */
export const avecLeReste = (indice: string, reste: number) => (reste > 0 ? `${indice} ; ${reste} autre(s) non proposée(s)` : indice);

/**
 * Une proposition « Candidate » sur un champ d'énoncé, par INSERT IGNORE : une paire déjà
 * proposée, quel que soit son statut, ne l'est jamais deux fois (clé unique objet_table,
 * objet_id, champ, cible_cle). Rend vrai si la ligne est nouvelle.
 */
export async function insererProposition(
  conn: PoolConnection,
  p: {
    enonceId: number;
    /** Lot S1 : « contexte » (un axe), « appui » (un article). */
    champ: "sujet" | "objet" | "contexte" | "appui";
    /** Lot S1 : un article sans notice n'a pas encore d'identifiant ; sa clé est alors son DOI. */
    cible: CibleProposee | { type: "Axe" | "Article"; table: string; id: number | null; libelle: string };
    cle?: string;
    methode: string;
    indice: string;
  }
): Promise<boolean> {
  const [r] = await conn.query<ResultSetHeader>(
    `INSERT IGNORE INTO rapprochements_proposes
       (objet_table, objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice)
     VALUES ('enonces', ?, ?, ?, ?, ?, ?, ?, ?)`,
    [p.enonceId, p.champ, p.cible.type, p.cible.id, (p.cle ?? `${p.cible.table}:${p.cible.id}`).slice(0, 191), String(p.cible.libelle ?? "").slice(0, 500), p.methode, p.indice]
  );
  return r.affectedRows > 0;
}
type Fiche = Cible & { par: "nom" | "synonyme"; champ: string };
type Index = Map<string, Fiche[]>;

/** Ce qu'est une plante pour le générateur : la classe dit si une clé partagée peut la viser. */
export type ClasseDePlante = "espèce" | "libre" | "variété" | "matière";
type PlanteConnue = { classe: ClasseDePlante; masquee: boolean };

type References = {
  plantesParQid: Map<string, Cible[]>;
  moleculesParQid: Map<string, Cible[]>;
  moleculesParCid: Map<number, Cible[]>;
  plantes: Index;
  molecules: Index;
  contextes: Index;
  /** Chaque plante lue : sa classe (nature et rattachements) et si elle est masquée. */
  plantesConnues: Map<number, PlanteConnue>;
};

function ajouter(index: Index, nom: unknown, cible: Cible, par: "nom" | "synonyme", champ: string) {
  const cle = normaliserTitre(nom);
  if (cle.length < 2) return;
  const liste = index.get(cle) ?? [];
  if (!liste.some(c => c.table === cible.table && c.id === cible.id)) liste.push({ ...cible, par, champ });
  index.set(cle, liste);
}

/** Une clé (QID, CID) qui peut désigner plusieurs fiches : on les garde toutes, dans l'ordre de lecture. */
function ajouterA<K>(carte: Map<K, Cible[]>, cle: K, cible: Cible) {
  const liste = carte.get(cle) ?? [];
  if (!liste.some(c => c.table === cible.table && c.id === cible.id)) liste.push(cible);
  carte.set(cle, liste);
}

function listeJson(valeur: unknown): string[] {
  let v = valeur;
  if (typeof v === "string") {
    try {
      v = JSON.parse(v);
    } catch {
      return [];
    }
  }
  if (!Array.isArray(v)) return [];
  return v
    .map(x => (typeof x === "string" ? x : x && typeof x === "object" ? (x as Ligne).name ?? (x as Ligne).nom ?? null : null))
    .filter((x): x is string => typeof x === "string");
}

async function lignes(conn: PoolConnection, sql: string, params: unknown[] = []): Promise<Ligne[]> {
  const [rows] = await conn.query(sql, params);
  return rows as Ligne[];
}

async function compte(conn: PoolConnection, sql: string, params: unknown[]): Promise<number> {
  const [{ n }] = await lignes(conn, sql, params);
  return Number(n);
}
const aLaTable = async (conn: PoolConnection, table: string) =>
  (await compte(conn, "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ?", [table])) > 0;
const aLaColonne = async (conn: PoolConnection, table: string, colonne: string) =>
  (await compte(
    conn,
    "SELECT COUNT(*) AS n FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = ? AND COLUMN_NAME = ?",
    [table, colonne]
  )) > 0;

/**
 * La classe d'une plante (lot N4e) : « espèce » (nature 'espèce'), « matière » ou « variété »
 * (nature, sinon le type de son rattachement), « libre » (nature vide et sans rattachement).
 */
export function classeDePlante(nature: unknown, rattachement: unknown): ClasseDePlante {
  if (nature === "espèce") return "espèce";
  if (nature === "matière" || rattachement === "matiere_de") return "matière";
  if (nature === "variété" || rattachement === "variete_de") return "variété";
  return rattachement ? "variété" : "libre";
}

async function lireReferences(conn: PoolConnection): Promise<References> {
  const r: References = {
    plantesParQid: new Map(),
    moleculesParQid: new Map(),
    moleculesParCid: new Map(),
    plantes: new Map(),
    molecules: new Map(),
    contextes: new Map(),
    plantesConnues: new Map(),
  };
  // Sans les tables ni la colonne des lots N2 à N4 (une base plus ancienne), toute plante est libre.
  const masquees = new Set(
    (await aLaTable(conn, "plantes_masquees")) ? (await lignes(conn, "SELECT plant_id FROM plantes_masquees")).map(m => Number(m.plant_id)) : []
  );
  const rattachements = new Map(
    (await aLaTable(conn, "plante_rattachements"))
      ? (await lignes(conn, "SELECT plant_id, type FROM plante_rattachements")).map(x => [Number(x.plant_id), String(x.type)] as const)
      : []
  );
  const nature = (await aLaColonne(conn, "plants", "nature")) ? "CAST(nature AS CHAR) AS nature" : "NULL AS nature";
  for (const p of await lignes(conn, `SELECT id, name, latin_name, genus, species, synonyms, wikidata_qid, ${nature} FROM plants ORDER BY id`)) {
    const id = Number(p.id);
    const c: Cible = { type: "Taxon", table: "plants", id, libelle: libelleDePlante(p) };
    r.plantesConnues.set(id, { classe: classeDePlante(p.nature, rattachements.get(id)), masquee: masquees.has(id) });
    if (p.wikidata_qid) ajouterA(r.plantesParQid, String(p.wikidata_qid).trim(), c);
    ajouter(r.plantes, p.name, c, "nom", "nom");
    ajouter(r.plantes, p.latin_name, c, "nom", "nom latin");
    if (p.genus && p.species) ajouter(r.plantes, `${p.genus} ${p.species}`, c, "nom", "genre et espèce");
    for (const s of listeJson(p.synonyms)) ajouter(r.plantes, s, c, "synonyme", "synonyme");
  }
  for (const m of await lignes(conn, "SELECT id, name, name_en, wikidata_qid, pubchem_cid, pubchem_synonyms FROM molecules ORDER BY id")) {
    const c: Cible = { type: "Molécule", table: "molecules", id: Number(m.id), libelle: m.name };
    if (m.wikidata_qid) ajouterA(r.moleculesParQid, String(m.wikidata_qid).trim(), c);
    if (m.pubchem_cid != null) ajouterA(r.moleculesParCid, Number(m.pubchem_cid), c);
    ajouter(r.molecules, m.name, c, "nom", "nom");
    ajouter(r.molecules, m.name_en, c, "nom", "nom anglais");
    for (const s of listeJson(m.pubchem_synonyms)) ajouter(r.molecules, s, c, "synonyme", "synonyme PubChem");
  }
  for (const t of await lignes(conn, "SELECT id, axis_code, name FROM thematic_axes ORDER BY id")) {
    ajouter(r.contextes, t.name, { type: "Contexte", table: "thematic_axes", id: Number(t.id), libelle: `${t.axis_code} · ${t.name}` }, "nom", "thème");
  }
  for (const t of await lignes(conn, "SELECT id, titre FROM termes ORDER BY id")) {
    ajouter(r.contextes, t.titre, { type: "Terme", table: "termes", id: Number(t.id), libelle: t.titre }, "nom", "terme");
  }
  for (const l of await lignes(conn, "SELECT id, nom FROM lieux_periodes ORDER BY id")) {
    ajouter(r.contextes, l.nom, { type: "Lieu-période", table: "lieux_periodes", id: Number(l.id), libelle: l.nom }, "nom", "lieu-période");
  }
  return r;
}

/**
 * Les plantes qu'une clé peut viser (lot N4e) : la ou les fiches d'espèce ; sinon les fiches
 * libres (nature vide, sans rattachement) ; jamais une fiche masquée ni une matière. Une variété
 * n'est visée que par son propre nom (`name`), quand aucune espèce ni fiche libre ne répond ;
 * jamais par un QID, ni par le binôme qu'elle partage avec son espèce.
 */
export function plantesVisees<T extends Cible & { champ?: string }>(fiches: T[], connues: Map<number, PlanteConnue>, parQid: boolean): T[] {
  const visibles = fiches.filter(f => {
    const p = connues.get(f.id);
    return p && !p.masquee;
  });
  const de = (classe: ClasseDePlante) => visibles.filter(f => connues.get(f.id)?.classe === classe);
  const especes = de("espèce");
  if (especes.length) return especes;
  const libres = de("libre");
  if (libres.length) return libres;
  return parQid ? [] : de("variété").filter(f => f.champ === "nom");
}

/** Ce qu'on cherche pour un côté, d'après son type. */
function recherche(type: TypeObjet | null, libelle: string | undefined) {
  if (type === "Entrée") return null;
  if (type === "Taxon") return { plantes: true, molecules: false, contextes: [] as TypeObjet[], ancien: false };
  if (type === "Molécule") return { plantes: false, molecules: true, contextes: [] as TypeObjet[], ancien: false };
  if (type === "Terme" || type === "Lieu-période") return { plantes: false, molecules: false, contextes: [type], ancien: false };
  if (type === "Contexte" || (type === null && libelle)) {
    return { plantes: false, molecules: false, contextes: ["Contexte", "Terme", "Lieu-période"] as TypeObjet[], ancien: true };
  }
  // Pas de type de relation : on ne sait pas, on cherche plante et molécule.
  return { plantes: true, molecules: true, contextes: [] as TypeObjet[], ancien: false };
}

/** Une clé du champ qui ne désigne qu'une matière, une variété ou une fiche masquée. */
type SansCible = { designation: string; fiches: number[] };
type Recherche = { trouvees: Trouvee[]; sansCible: SansCible[]; designees: Set<string> };

function trouver(refs: References, valeur: string | null, surLeSite: string | null, type: TypeObjet | null, libelleType: string | undefined): Recherche {
  const r: Recherche = { trouvees: [], sansCible: [], designees: new Set() };
  const quoi = recherche(type, libelleType);
  if (!quoi) return r;
  const pousser = (c: Cible, methode: string, indice: string) => {
    if (!r.trouvees.some(t => t.table === c.table && t.id === c.id)) r.trouvees.push({ ...c, methode, indice });
  };
  /** Les plantes d'une clé : celles que la règle vise, sinon la clé est listée à part. */
  const plantes = <T extends Cible & { champ?: string }>(designation: string, fiches: T[], parQid: boolean): T[] => {
    for (const f of fiches) r.designees.add(`${f.table}:${f.id}`);
    const visees = plantesVisees(fiches, refs.plantesConnues, parQid);
    if (!visees.length && fiches.length && !r.sansCible.some(s => s.designation === designation)) {
      r.sansCible.push({ designation, fiches: fiches.map(f => f.id) });
    }
    return visees;
  };

  // 1. Les identifiants.
  if (quoi.plantes || quoi.molecules) {
    for (const [texte, ou] of [[valeur, "le texte"], [surLeSite, "« sur le site »"]] as const) {
      const ids = identifiantsDuTexte(texte);
      for (const q of ids.wikidata) {
        if (quoi.plantes) for (const p of plantes(q, refs.plantesParQid.get(q) ?? [], true)) pousser(p, "identifiant Wikidata", `${q} dans ${ou}`);
        if (quoi.molecules) for (const m of refs.moleculesParQid.get(q) ?? []) pousser(m, "identifiant Wikidata", `${q} dans ${ou}`);
      }
      if (quoi.molecules) {
        for (const cid of ids.pubchem) {
          for (const m of refs.moleculesParCid.get(cid) ?? []) pousser(m, "identifiant PubChem", `CID ${cid} dans ${ou}`);
        }
      }
    }
    if (r.trouvees.length) return r;
  }

  // 2. Les noms et les synonymes.
  for (const [texte, ou] of [[valeur, "le texte"], [surLeSite, "« sur le site »"]] as const) {
    for (const forme of nomsATester(texte)) {
      const index: Index[] = [];
      if (quoi.plantes) index.push(refs.plantes);
      if (quoi.molecules) index.push(refs.molecules);
      if (quoi.contextes.length) index.push(refs.contextes);
      for (const ix of index) {
        const fiches = ix.get(forme) ?? [];
        const visees = ix === refs.plantes ? plantes(forme, fiches, false) : fiches;
        for (const c of visees) {
          if (c.type !== "Taxon" && c.type !== "Molécule" && !quoi.contextes.includes(c.type)) continue;
          const methode = quoi.ancien ? "ancien type : nom" : c.par;
          pousser(c, methode, `« ${forme} » = ${c.champ} (${ou})`);
        }
      }
    }
  }
  return r;
}

// ── Proposer ─────────────────────────────────────────────────────────────────

/** Les méthodes de ce générateur (celles d'autres générateurs, « nom contenu », ont leur script). */
export const METHODES_L2 = ["identifiant Wikidata", "identifiant PubChem", "nom", "synonyme", "ancien type : nom"] as const;

/** Pourquoi une proposition en attente ne serait plus faite par la règle actuelle (lot N4e). */
export const RAISONS_HORS_REGLE_L2 = {
  matiere: "matière : jamais proposée, ni par un QID ni par un nom",
  variete: "variété : visée seulement par son propre nom, quand aucune espèce ni fiche libre ne répond",
  masquee: "fiche masquée du site public",
  especeDAbord: "une fiche d'espèce répond à la même clé",
  absente: "fiche absente",
  autre: "ni identifiant ni nom du champ ne la désignent plus",
} as const;

type OuDansLEnonce = { enonceId: number; cle: string; champ: "sujet" | "objet" };
export type PropositionL2 = OuDansLEnonce & { texte: string; cible: CibleProposee; methode: string; indice: string };

export type RapportRapprochements = {
  appliquer: boolean;
  entre: [number, number] | null;
  enonces: number;
  champsRelies: number;
  champsAcceptes: number;
  champsExamines: number;
  /** Propositions gardées sous le plafond, nouvelles ou déjà en base. */
  trouvees: number;
  /** Propositions écrites par cet appel (0 sans --appliquer). */
  nouvelles: number;
  ecrites: number;
  dejaProposees: number;
  parMethode: Record<string, number>;
  propositions: PropositionL2[];
  deja: Array<OuDansLEnonce & { cible: CibleProposee; statut: string; methode: string }>;
  clesSansCible: Array<OuDansLEnonce & SansCible & { classes: string[] }>;
  plafonnes: Array<OuDansLEnonce & { trouvees: number; proposees: number }>;
  enAttenteHorsRegle: Array<OuDansLEnonce & { cible: CibleProposee; cibleCle: string; methode: string; indice: string | null; raison: string }>;
  comptes: { propositions: number; parType: Record<string, number>; parMethode: Record<string, number>; dejaProposeesParStatut: Record<string, number> };
};

const plus = (o: Record<string, number>, k: string, n = 1) => {
  o[k] = (o[k] ?? 0) + n;
};

function raisonHorsRegle(refs: References, cible: CibleProposee, designees: Set<string>): string {
  if (cible.table === "plants") {
    const p = refs.plantesConnues.get(cible.id);
    if (!p) return RAISONS_HORS_REGLE_L2.absente;
    if (p.masquee) return RAISONS_HORS_REGLE_L2.masquee;
    if (p.classe === "matière") return RAISONS_HORS_REGLE_L2.matiere;
    if (p.classe === "variété") return RAISONS_HORS_REGLE_L2.variete;
    if (p.classe === "libre" && designees.has(`plants:${cible.id}`)) return RAISONS_HORS_REGLE_L2.especeDAbord;
  }
  return RAISONS_HORS_REGLE_L2.autre;
}

/**
 * Propose les fiches du site pour le sujet et l'objet des énoncés. Par défaut (le bouton de
 * /admin/sources/rapprochements), écrit les propositions ; avec `appliquer: false` (le --liste de
 * deploy/nettoyage/n4e-rapprochements.mjs), n'écrit rien et dit ce qu'il écrirait. `entre` borne
 * les identifiants d'énoncé (tests, essais).
 */
export async function proposerRapprochements(
  conn: PoolConnection,
  o: { appliquer?: boolean; entre?: [number, number] | null } = {}
): Promise<RapportRapprochements> {
  const appliquer = o.appliquer !== false;
  const entre = o.entre ?? null;
  const refs = await lireReferences(conn);
  const enonces = await lignes(
    conn,
    `SELECT id, cle, sujet, objet, type_relation, sujet_sur_le_site, objet_sur_le_site, sujet_ref_id, objet_ref_id FROM enonces${
      entre ? " WHERE id BETWEEN ? AND ?" : ""
    } ORDER BY id`,
    entre ?? []
  );
  type Existante = { statut: string; methode: string; cible: CibleProposee; indice: string | null };
  const existantes = new Map<string, Map<string, Existante>>();
  const acceptes = new Set<string>();
  for (const x of await lignes(
    conn,
    `SELECT objet_id, champ, cible_type, cible_id, cible_cle, cible_libelle, methode, indice, statut FROM rapprochements_proposes
      WHERE objet_table = 'enonces'${entre ? " AND objet_id BETWEEN ? AND ?" : ""} ORDER BY id`,
    entre ?? []
  )) {
    const champ = `${x.objet_id}:${x.champ}`;
    const [table] = String(x.cible_cle).split(":");
    const cible: CibleProposee = { type: x.cible_type, table, id: Number(x.cible_id), libelle: String(x.cible_libelle ?? "") };
    const parCible = existantes.get(champ) ?? new Map<string, Existante>();
    parCible.set(String(x.cible_cle), { statut: String(x.statut), methode: String(x.methode), cible, indice: x.indice ?? null });
    existantes.set(champ, parCible);
    if (x.statut === "Acceptée") acceptes.add(champ);
  }

  const r: RapportRapprochements = {
    appliquer,
    entre,
    enonces: enonces.length,
    champsRelies: 0,
    champsAcceptes: 0,
    champsExamines: 0,
    trouvees: 0,
    nouvelles: 0,
    ecrites: 0,
    dejaProposees: 0,
    parMethode: {},
    propositions: [],
    deja: [],
    clesSansCible: [],
    plafonnes: [],
    enAttenteHorsRegle: [],
    comptes: { propositions: 0, parType: {}, parMethode: {}, dejaProposeesParStatut: {} },
  };
  const classes = (fiches: number[]) =>
    fiches.map(id => {
      const p = refs.plantesConnues.get(id);
      return p ? (p.masquee ? "masquée" : p.classe) : "absente";
    });

  if (appliquer) await conn.beginTransaction();
  try {
    for (const e of enonces) {
      const enonceId = Number(e.id);
      const types = typesDesCotes(e.type_relation);
      const libelles = cotes(e.type_relation);
      for (const [i, champ] of (["sujet", "objet"] as const).entries()) {
        if (e[`${champ}_ref_id`] != null) {
          r.champsRelies++;
          continue;
        }
        if (acceptes.has(`${enonceId}:${champ}`)) {
          r.champsAcceptes++;
          continue;
        }
        r.champsExamines++;
        const ou: OuDansLEnonce = { enonceId, cle: String(e.cle), champ };
        const { trouvees: liste, sansCible, designees } = trouver(refs, e[champ], e[`${champ}_sur_le_site`], types[i], libelles[i]);
        const deCeChamp = existantes.get(`${enonceId}:${champ}`);
        const gardees = liste.slice(0, PROPOSITIONS_PAR_CHAMP);
        if (liste.length > gardees.length) r.plafonnes.push({ ...ou, trouvees: liste.length, proposees: gardees.length });
        for (const t of gardees) {
          r.trouvees++;
          const cible: CibleProposee = { type: t.type, table: t.table, id: t.id, libelle: t.libelle };
          const deja = deCeChamp?.get(`${t.table}:${t.id}`);
          if (deja) {
            r.deja.push({ ...ou, cible, statut: deja.statut, methode: deja.methode });
            continue;
          }
          const indice = avecLeReste(t.indice, liste.length - gardees.length);
          r.propositions.push({ ...ou, texte: String(e[champ] ?? ""), cible, methode: t.methode, indice });
          if (appliquer && (await insererProposition(conn, { enonceId, champ, cible, methode: t.methode, indice }))) {
            r.ecrites++;
            plus(r.parMethode, t.methode);
          }
        }
        for (const s of sansCible) r.clesSansCible.push({ ...ou, ...s, classes: classes(s.fiches) });
        // Les propositions des méthodes de ce générateur, en attente, que la règle ne ferait plus.
        for (const [cibleCle, x] of deCeChamp ?? []) {
          if (x.statut !== "Candidate" || !(METHODES_L2 as readonly string[]).includes(x.methode)) continue;
          if (liste.some(t => `${t.table}:${t.id}` === cibleCle)) continue;
          r.enAttenteHorsRegle.push({ ...ou, cible: x.cible, cibleCle, methode: x.methode, indice: x.indice, raison: raisonHorsRegle(refs, x.cible, designees) });
        }
      }
    }
    if (appliquer) await conn.commit();
  } catch (erreur) {
    if (appliquer) await conn.rollback();
    throw erreur;
  }
  r.nouvelles = r.ecrites;
  r.dejaProposees = r.deja.length;
  if (!appliquer) for (const p of r.propositions) plus(r.parMethode, p.methode);
  for (const p of r.propositions) plus(r.comptes.parType, p.cible.type);
  for (const d of r.deja) plus(r.comptes.dejaProposeesParStatut, d.statut);
  r.comptes.propositions = r.propositions.length;
  r.comptes.parMethode = { ...r.parMethode };
  return r;
}

// ── Le --liste du générateur (deploy/nettoyage/n4e-rapprochements.mjs) ───────

/** Le --liste montre le texte d'un champ coupé à tant de caractères. */
export const TEXTE_MAX_L2 = 120;
const couper = (t: unknown, max = TEXTE_MAX_L2) => {
  const s = String(t ?? "").replace(/\s+/g, " ").trim();
  return s.length > max ? `${s.slice(0, max)}…` : s;
};
const enListe = (o: Record<string, number>) =>
  Object.entries(o)
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], "fr"))
    .map(([k, n]) => `${k} ${n}`)
    .join(", ") || "aucun";
const decrireFiche = (c: CibleProposee) => `${c.type} ${c.table}:${c.id} ${c.libelle}`;
const decrireOu = (x: OuDansLEnonce) => `${x.cle} · ${x.champ}`;

/** Ce que le script affiche : pour Ted seul, dans le Shell (le texte des champs y figure). */
export function decrireRapprochements(r: RapportRapprochements): string {
  const L: string[] = [];
  L.push("=== Rapprochements des énoncés de Ted : identifiants, puis noms (générateur du lot L2, corrigé au lot N4e) ===", "");
  L.push(`Énoncés lus : ${r.enonces}${r.entre ? ` (identifiants ${r.entre[0]} à ${r.entre[1]})` : ""}.`);
  L.push(`Champs passés : reliés ${r.champsRelies}, avec un rapprochement accepté ${r.champsAcceptes} ; champs examinés : ${r.champsExamines}.`, "");
  L.push(
    `${r.propositions.length} propositions ${r.appliquer ? `nouvelles (écrites : ${r.ecrites})` : "à écrire"}, statut « Candidate » ; par type : ${enListe(r.comptes.parType)} ; par méthode : ${enListe(r.comptes.parMethode)}.`
  );
  if (r.propositions.length) {
    L.push("Une ligne par proposition : énoncé · champ → fiche visée · méthode · indice ; texte du champ :");
    for (const p of r.propositions) L.push(`  ${decrireOu(p)} → ${decrireFiche(p.cible)} · ${p.methode} · ${p.indice} ; « ${couper(p.texte)} »`);
  }
  L.push("");
  L.push(`Paires déjà proposées, jamais reproposées : ${r.deja.length}${r.deja.length ? ` (${enListe(r.comptes.dejaProposeesParStatut)})` : ""}.`);
  L.push(`Clés qui ne désignent qu'une matière, une variété ou une fiche masquée, listées et non proposées : ${r.clesSansCible.length}.`);
  for (const s of r.clesSansCible) {
    L.push(`  ${decrireOu(s)} · « ${s.designation} » : ${s.fiches.map((f, i) => `plants:${f} (${s.classes[i]})`).join(", ")}`);
  }
  L.push(`Champs plafonnés à ${PROPOSITIONS_PAR_CHAMP} propositions : ${r.plafonnes.length}.`);
  for (const p of r.plafonnes) L.push(`  ${decrireOu(p)} : ${p.trouvees} fiches trouvées, ${p.proposees} proposées`);
  L.push("");
  L.push(`Propositions des méthodes du lot L2 en attente que la règle actuelle ne ferait plus : ${r.enAttenteHorsRegle.length}. Rien n'y est rejeté d'office : à décider dans /admin/sources/rapprochements.`);
  for (const h of r.enAttenteHorsRegle) {
    L.push(`  ${decrireOu(h)} → ${decrireFiche(h.cible)} (méthode « ${h.methode} »${h.indice ? `, indice « ${h.indice} »` : ""}) : ${h.raison}`);
  }
  L.push("", r.appliquer ? `Écrit : ${r.ecrites} propositions « Candidate ». À décider dans /admin/sources/rapprochements.` : "Rien n'a été écrit (--appliquer pour écrire).");
  return L.join("\n");
}

// ── Lire ─────────────────────────────────────────────────────────────────────

export type FiltresRapprochements = {
  statut?: string;
  cibleType?: string;
  methode?: string;
  enonceId?: number;
  q?: string;
  limite?: number;
  decalage?: number;
};

export async function listeRapprochements(conn: PoolConnection, f: FiltresRapprochements) {
  const conditions = ["r.objet_table = 'enonces'"];
  const params: unknown[] = [];
  for (const [col, v] of [["r.statut", f.statut], ["r.cible_type", f.cibleType], ["r.methode", f.methode]] as const) {
    if (v) {
      conditions.push(`${col} = ?`);
      params.push(v);
    }
  }
  if (f.enonceId) {
    conditions.push("r.objet_id = ?");
    params.push(f.enonceId);
  }
  if (f.q) {
    conditions.push("(e.cle LIKE ? OR e.assertion LIKE ? OR r.cible_libelle LIKE ?)");
    params.push(`%${f.q}%`, `%${f.q}%`, `%${f.q}%`);
  }
  const where = `WHERE ${conditions.join(" AND ")}`;
  const limite = sqlInt(f.limite ?? 100, { min: 1, max: 500 });
  const decalage = sqlInt(f.decalage ?? 0, { min: 0, max: 1_000_000 });
  const [{ total }] = await lignes(conn, `SELECT COUNT(*) AS total FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id ${where}`, params);
  const rows = await lignes(
    conn,
    `SELECT r.*, e.cle AS enonce_cle, e.assertion AS enonce_assertion, e.type_relation, e.sujet, e.objet
       FROM rapprochements_proposes r JOIN enonces e ON e.id = r.objet_id ${where}
      ORDER BY e.cle, r.champ, r.id LIMIT ${limite} OFFSET ${decalage}`,
    params
  );
  return {
    total: Number(total),
    lignes: rows.map(r => ({
      id: Number(r.id),
      enonceId: Number(r.objet_id),
      enonceCle: r.enonce_cle as string,
      enonceAssertion: r.enonce_assertion as string,
      typeRelation: r.type_relation as string | null,
      champ: r.champ as string,
      valeur: (r.champ === "sujet" ? r.sujet : r.champ === "objet" ? r.objet : null) as string | null,
      cibleType: r.cible_type as string,
      cibleId: r.cible_id == null ? null : Number(r.cible_id),
      cibleCle: r.cible_cle as string,
      cibleLibelle: r.cible_libelle as string | null,
      methode: r.methode as string,
      indice: r.indice as string | null,
      statut: r.statut as string,
      confiance: r.confiance as string | null,
      justification: r.justification as string | null,
      decideLe: (r.decide_le ?? null) as Date | null,
      creeLe: r.cree_le as Date,
    })),
  };
}

const compter = async (conn: PoolConnection, sql: string) =>
  (await lignes(conn, sql)).map(r => ({ valeur: r.valeur as string | null, n: Number(r.n) }));

export async function resumeRapprochements(conn: PoolConnection) {
  const types = await compter(conn, "SELECT type_relation AS valeur, COUNT(*) AS n FROM enonces GROUP BY type_relation ORDER BY n DESC, valeur");
  const [{ n: sansDoi }] = await lignes(
    conn,
    `SELECT COUNT(*) AS n FROM entrees_notion en JOIN bibliography_entries be ON be.id = en.bibliography_entry_id
      WHERE (be.doi IS NULL OR be.doi = '') AND (en.doi IS NULL OR en.doi = '')`
  );
  return {
    // Les comptes servent de filtres à la liste des énoncés : les DOI par le titre (sur les fiches) ont leur section.
    parStatut: await compter(conn, "SELECT statut AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY statut ORDER BY valeur"),
    parCibleType: await compter(conn, "SELECT cible_type AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY cible_type ORDER BY valeur"),
    parMethode: await compter(conn, "SELECT methode AS valeur, COUNT(*) AS n FROM rapprochements_proposes WHERE objet_table = 'enonces' GROUP BY methode ORDER BY valeur"),
    typesRelation: types.map(t => ({ ...t, ancien: estAncienType(t.valeur), cotes: typesDesCotes(t.valeur) })),
    entreesSansDoi: Number(sansDoi),
    rechercheDoi: RECHERCHE_DOI,
  };
}

// ── Décider ──────────────────────────────────────────────────────────────────

export class ConflitRapprochement extends Error {}

type Decision = { decision: (typeof DECISIONS)[number]; justification: string; confiance?: string | null };

const surLEnonce = (r: Ligne) => r.objet_table === "enonces" && (r.champ === "sujet" || r.champ === "objet");

/** Le sujet et l'objet d'un énoncé n'ont qu'un pont accepté chacun ; son contexte en a autant qu'il faut. */
export async function refuserUnSecondPont(conn: PoolConnection, enonceId: number, champ: string, id: number | null): Promise<void> {
  if (champ !== "sujet" && champ !== "objet") return;
  const autres = await lignes(
    conn,
    "SELECT id FROM rapprochements_proposes WHERE objet_table = 'enonces' AND objet_id = ? AND champ = ? AND statut = 'Acceptée' AND id <> ?",
    [enonceId, champ, id ?? 0]
  );
  if (autres.length) {
    throw new ConflitRapprochement(`Le ${champ} de cet énoncé a déjà un rapprochement accepté (n° ${autres[0].id}) : le rejeter d'abord.`);
  }
}

/** Un pont accepté sur le sujet ou l'objet : l'énoncé, archivé d'abord, désigne la fiche. Ailleurs, rien. */
export async function relierLeChamp(conn: PoolConnection, r: Ligne): Promise<void> {
  if (!surLEnonce({ objet_table: "enonces", ...r })) return;
  await archiverLigne(conn, "enonces", r.objet_id, `rapprochement n° ${r.id} accepté : ${r.champ} → ${r.cible_type} ${r.cible_cle}`, ORIGINE_DECISION, null);
  await conn.query(`UPDATE enonces SET ${r.champ}_type = ?, ${r.champ}_ref_id = ? WHERE id = ?`, [r.cible_type, r.cible_id, r.objet_id]);
}

/** Décide, dans la transaction de l'appelant. `noticeId` : la notice d'une proposition d'article qui n'en avait pas. */
export async function deciderSansTransaction(conn: PoolConnection, id: number, d: Decision, userId: number | null, noticeId?: number): Promise<boolean> {
  const [r] = await lignes(conn, "SELECT * FROM rapprochements_proposes WHERE id = ? FOR UPDATE", [id]);
  if (!r) return false;
  if (r.cible_id === null && noticeId !== undefined) r.cible_id = noticeId;
  const acceptee = d.decision === "Acceptée";
  if (acceptee && r.objet_table === "enonces") await refuserUnSecondPont(conn, r.objet_id, r.champ, id);
  await archiverLigne(
    conn,
    "rapprochements_proposes",
    id,
    `décision : ${r.statut} → ${d.decision} — ${d.justification}${userId ? ` (compte ${userId})` : ""}`.slice(0, 255),
    ORIGINE_DECISION,
    null
  );
  await conn.query(
    "UPDATE rapprochements_proposes SET statut = ?, justification = ?, confiance = ?, cible_id = ?, decide_le = CURRENT_TIMESTAMP, decide_par = ? WHERE id = ?",
    [d.decision, d.justification, d.confiance ?? null, r.cible_id, userId, id]
  );
  if (surLEnonce(r)) {
    const [e] = await lignes(conn, `SELECT id, ${r.champ}_type AS t, ${r.champ}_ref_id AS ref FROM enonces WHERE id = ? FOR UPDATE`, [r.objet_id]);
    if (e && acceptee) {
      await relierLeChamp(conn, r);
    } else if (e && r.statut === "Acceptée" && e.ref != null && Number(e.ref) === Number(r.cible_id) && e.t === r.cible_type) {
      // Un rapprochement accepté puis rejeté : l'énoncé revient à « non rapproché ».
      await archiverLigne(conn, "enonces", e.id, `rapprochement n° ${id} rejeté après acceptation : ${r.champ} retiré`, ORIGINE_DECISION, null);
      await conn.query(`UPDATE enonces SET ${r.champ}_type = NULL, ${r.champ}_ref_id = NULL WHERE id = ?`, [e.id]);
    }
  } else if (r.objet_table === "enonces" && r.cible_type === "Article" && r.cible_id !== null) {
    // Lot S1 : un article accepté devient un appui de l'énoncé ; rejeté après coup, l'appui posé hors import est retiré.
    if (acceptee) {
      await conn.query("INSERT IGNORE INTO enonce_entree_liens (enonce_id, bibliography_entry_id, import_id) VALUES (?, ?, NULL)", [r.objet_id, r.cible_id]);
    } else if (r.statut === "Acceptée") {
      const [lien] = await lignes(conn, "SELECT id FROM enonce_entree_liens WHERE enonce_id = ? AND bibliography_entry_id = ? AND import_id IS NULL FOR UPDATE", [
        r.objet_id,
        r.cible_id,
      ]);
      if (lien) {
        await archiverLigne(conn, "enonce_entree_liens", Number(lien.id), `rapprochement n° ${id} rejeté après acceptation : appui retiré`, ORIGINE_DECISION, null);
        await conn.query("DELETE FROM enonce_entree_liens WHERE id = ?", [lien.id]);
      }
    }
  }
  return true;
}

export async function deciderRapprochement(conn: PoolConnection, id: number, d: Decision, userId: number | null): Promise<boolean> {
  // Lot S1 : accepter un article sans notice la crée d'abord (OpenAlex), hors de la transaction de la décision.
  let noticeId: number | undefined;
  if (d.decision === "Acceptée") {
    const [r] = await lignes(conn, "SELECT cible_cle FROM rapprochements_proposes WHERE id = ? AND objet_table = 'enonces' AND cible_type = 'Article' AND cible_id IS NULL", [id]);
    if (r) noticeId = (await noticeDeLArticle(conn, String(r.cible_cle), userId)).id;
  }
  await conn.beginTransaction();
  try {
    const fait = await deciderSansTransaction(conn, id, d, userId, noticeId);
    await conn.commit();
    return fait;
  } catch (error) {
    await conn.rollback();
    throw error;
  }
}
