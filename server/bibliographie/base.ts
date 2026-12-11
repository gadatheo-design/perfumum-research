/**
 * Ce que le pilote lit dans la base (lot L, étape 2).
 *
 * Le pilote n'écrit rien. Ce n'est pas seulement une promesse : toutes ses lectures passent par
 * `lectureSeule()`, qui refuse toute instruction qui n'est pas un SELECT.
 *
 * Les tables lues sont celles de l'inventaire (docs/bibliographie/inventaire.md) : les entités
 * (plants, molecules, research_axes), les liens plante–molécule, et les tables de liens entre un
 * article et une entité.
 */
import { withMysqlConnection } from "../db/mysqlPool";
import { normalizeDoi } from "../_core/openalex";
import { construireDictionnaire, normaliser, termeAdmis, type Dictionnaire, type EntreeDictionnaire, type TypeEntite } from "./dictionnaire";

export type Ligne = Record<string, unknown>;

/** Lit des lignes. Les paramètres remplacent les « ? », dans l'ordre. */
export type LecteurBase = (sql: string, params?: readonly unknown[]) => Promise<Ligne[]>;

export class EcritureRefusee extends Error {
  constructor(sql: string) {
    super(`Le pilote ne fait que lire : instruction refusée (${sql.trim().slice(0, 60)}…).`);
    this.name = "EcritureRefusee";
  }
}

/** Une instruction du pilote est un SELECT, seul, sans verrou ni écriture de fichier. */
export function estUneLecture(sql: string): boolean {
  if (!/^\s*SELECT\b/i.test(sql)) return false;
  if (sql.includes(";")) return false;
  return !/\b(INSERT|UPDATE|DELETE|REPLACE|ALTER|DROP|CREATE|TRUNCATE|GRANT|CALL|LOAD)\s|\bINTO\s+(OUTFILE|DUMPFILE)\b|\bFOR\s+UPDATE\b|\bLOCK\s+IN\b/i.test(sql);
}

/** Enveloppe un lecteur : tout ce qui n'est pas une lecture lève `EcritureRefusee`, avant d'atteindre la base. */
export function lectureSeule(lire: LecteurBase): LecteurBase {
  return async (sql, params) => {
    if (!estUneLecture(sql)) throw new EcritureRefusee(sql);
    return lire(sql, params);
  };
}

/** Le lecteur du site : une connexion du pool par lecture, rendue même en cas d'erreur. */
export const lecteurDuSite: LecteurBase = lectureSeule(async (sql, params) =>
  withMysqlConnection(async conn => {
    const [rows] = await conn.query(sql, params ? [...params] : []);
    return Array.isArray(rows) ? (rows as Ligne[]) : [];
  })
);

// ─── Petites lectures de valeurs ─────────────────────────────────────────────

const texte = (value: unknown): string => (typeof value === "string" ? value.trim() : value === null || value === undefined ? "" : String(value).trim());

const entier = (value: unknown): number | null => {
  const n = typeof value === "number" ? value : Number(texte(value));
  return Number.isFinite(n) && texte(value) !== "" ? Math.trunc(n) : null;
};

/**
 * Une liste rangée dans une colonne : un tableau JSON déjà décodé, un texte JSON, ou un texte
 * séparé par des virgules, des points-virgules ou des retours à la ligne.
 */
export function listeDe(value: unknown): string[] {
  let source: unknown = value;
  if (typeof source === "string") {
    const brut = source.trim();
    if (!brut) return [];
    if (brut.startsWith("[")) {
      try {
        source = JSON.parse(brut);
      } catch {
        source = brut;
      }
    }
    if (typeof source === "string") return source.split(/[;,\n|]+/).map(part => part.trim()).filter(Boolean);
  }
  if (!Array.isArray(source)) return [];
  return source
    .map(item => (typeof item === "string" || typeof item === "number" ? String(item).trim() : ""))
    .filter(Boolean);
}

const qidDe = (value: unknown): string => /Q[1-9]\d*/i.exec(texte(value))?.[0].toUpperCase() ?? "";
const chiffresDe = (value: unknown): string => /(\d+)\s*$/.exec(texte(value))?.[1] ?? "";
const dateDe = (value: unknown): string => {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? "" : value.toISOString().slice(0, 10);
  return /^\d{4}-\d{2}-\d{2}/.exec(texte(value))?.[0] ?? "";
};

/**
 * Un synonyme de PubChem qui n'est pas un nom : numéro de registre, code de fournisseur, clé.
 * Ces « synonymes » ne se lisent pas dans une phrase, et certains sont des suites de chiffres.
 */
const IDENTIFIANT =
  /^(UNII|CHEBI|CHEMBL|SCHEMBL|DTXSID|DTXCID|NSC|EINECS|EC|FEMA|HSDB|CCRIS|BRN|AKOS|MFCD|ZINC|CAS|AI3|BIDD|BDBM|NCGC|TOX21|CS|HY|INCHI|STL|BBL|SBI|NCI|KBIO|SPECTRUM|PRESTWICK|GTPL|EN300|LMPR|LMFA|HMS|MLS|SMR|OPREA1|CCG|NSC|WLN|RTECS|DSSTOX|PUBCHEM|CID|SID)[\s:_#-]*[A-Z]?\d/i;

export function estUnIdentifiant(synonyme: string): boolean {
  const s = synonyme.trim();
  if (/^[A-Z]{14}-[A-Z]{10}-[A-Z]$/.test(s)) return true; // InChIKey
  if (/^Q\d+$/.test(s)) return true; // Wikidata
  if (/^[A-Z]{1,3}\d{4,}$/.test(s)) return true; // C09871, D81QY6I88E…
  if (/^\d[\d\s.-]*$/.test(s) && !/^\d{2,7}-\d{2}-\d$/.test(s)) return true; // une suite de chiffres qui n'est pas un CAS
  return IDENTIFIANT.test(s);
}

/** Nombre de synonymes de PubChem gardés par molécule : les premiers, qui sont les plus courants. */
export const SYNONYMES_PAR_MOLECULE = 40;

function synonymesUtiles(value: unknown): string[] {
  return listeDe(value)
    .filter(s => s.length <= 120 && !estUnIdentifiant(s))
    .slice(0, SYNONYMES_PAR_MOLECULE);
}

// ─── L'entité choisie ────────────────────────────────────────────────────────

export type EntitePilote = {
  type: TypeEntite;
  id: number;
  nom: string;
  /** Les noms sous lesquels une phrase peut la nommer. */
  termes: string[];
  /** Trois recherches au plus, dans l'ordre. */
  recherches: string[];
  wikidataQid: string;
  /** Pour un axe : son code (« AX4 ») et sa description. */
  code: string;
  description: string;
};

/** Garde les termes distincts une fois normalisés, dans l'ordre. */
function distincts(termes: readonly string[]): string[] {
  const vus = new Set<string>();
  const garde: string[] = [];
  for (const terme of termes) {
    const cle = normaliser(terme);
    if (!cle || vus.has(cle)) continue;
    vus.add(cle);
    garde.push(terme.trim());
  }
  return garde;
}

/** Les recherches d'une entité : des termes que le dictionnaire admet, trois au plus. */
function recherchesDe(termes: readonly string[]): string[] {
  return distincts(termes).filter(terme => termeAdmis(terme).admis).slice(0, 3);
}

function entiteDePlante(row: Ligne): EntitePilote {
  const nom = texte(row.latin_name) || texte(row.name);
  const synonymes = listeDe(row.synonyms);
  return {
    type: "plante",
    id: entier(row.id) ?? 0,
    nom,
    termes: distincts([texte(row.latin_name), texte(row.name), ...synonymes]),
    // Le nom latin, puis ses synonymes ; le nom commun ne sert pas à chercher.
    recherches: recherchesDe([texte(row.latin_name) || texte(row.name), ...synonymes]),
    wikidataQid: qidDe(row.wikidata_qid),
    code: "",
    description: "",
  };
}

function entiteDeMolecule(row: Ligne): EntitePilote {
  const synonymes = synonymesUtiles(row.pubchem_synonyms);
  const cas = texte(row.cas_number);
  const nom = texte(row.name);
  return {
    type: "molecule",
    id: entier(row.id) ?? 0,
    nom,
    termes: distincts([nom, texte(row.iupac_name), ...synonymes, cas]),
    // Le nom, le premier synonyme qui s'écrit autrement, le numéro CAS.
    recherches: recherchesDe([nom, synonymes.find(s => normaliser(s) !== normaliser(nom)) ?? "", cas]),
    wikidataQid: qidDe(row.wikidata_qid),
    code: "",
    description: "",
  };
}

function entiteDAxe(row: Ligne): EntitePilote {
  const nom = texte(row.name);
  const sujets = listeDe(row.key_topics);
  return {
    type: "axe",
    id: entier(row.id) ?? 0,
    nom,
    termes: distincts([nom, ...sujets]),
    recherches: recherchesDe([nom, ...sujets]),
    wikidataQid: qidDe(row.wikidata_qid),
    code: texte(row.code) || texte(row.axis_code),
    description: texte(row.description),
  };
}

const LECTURE_ENTITE: Record<TypeEntite, { colonnes: string; table: string; lire: (row: Ligne) => EntitePilote }> = {
  plante: { colonnes: "id, name, latin_name, synonyms, wikidata_qid, ncbi_tax_id", table: "plants", lire: entiteDePlante },
  molecule: {
    colonnes: "id, name, iupac_name, cas_number, pubchem_synonyms, wikidata_qid, inchi_key, chebi_id",
    table: "molecules",
    lire: entiteDeMolecule,
  },
  axe: { colonnes: "id, code, axis_code, name, description, key_topics, wikidata_qid", table: "research_axes", lire: entiteDAxe },
};

export async function lireEntite(lire: LecteurBase, type: TypeEntite, id: number): Promise<EntitePilote | null> {
  const lecture = LECTURE_ENTITE[type];
  const rows = await lire(`SELECT ${lecture.colonnes} FROM ${lecture.table} WHERE id = ?`, [id]);
  return rows[0] ? lecture.lire(rows[0]) : null;
}

export type EntiteTrouvee = { type: TypeEntite; id: number; nom: string; detail: string };

/**
 * Cherche une entité par son identifiant (un nombre) ou par un morceau de son nom ; un axe se
 * cherche aussi par son code. Vingt résultats au plus. Deux axes peuvent porter le même code :
 * les deux sont rendus, chacun avec son identifiant.
 */
export async function chercherEntites(lire: LecteurBase, type: TypeEntite, saisie: string): Promise<EntiteTrouvee[]> {
  const cherche = saisie.trim();
  if (!cherche) return [];
  const id = /^\d+$/.test(cherche) ? Number(cherche) : null;
  const motif = `%${cherche.replace(/[\\%_]/g, c => `\\${c}`)}%`;
  if (type === "plante") {
    const rows = await lire(
      `SELECT id, name, latin_name, wikidata_qid FROM plants WHERE ${id !== null ? "id = ?" : "(name LIKE ? OR latin_name LIKE ?)"} ORDER BY latin_name, id LIMIT 20`,
      id !== null ? [id] : [motif, motif]
    );
    return rows.map(row => ({
      type,
      id: entier(row.id) ?? 0,
      nom: texte(row.latin_name) || texte(row.name),
      detail: [texte(row.name), qidDe(row.wikidata_qid)].filter(Boolean).join(" · "),
    }));
  }
  if (type === "molecule") {
    const rows = await lire(
      `SELECT id, name, cas_number, wikidata_qid FROM molecules WHERE ${id !== null ? "id = ?" : "(name LIKE ? OR cas_number = ?)"} ORDER BY name, id LIMIT 20`,
      id !== null ? [id] : [motif, cherche]
    );
    return rows.map(row => ({
      type,
      id: entier(row.id) ?? 0,
      nom: texte(row.name),
      detail: [texte(row.cas_number), qidDe(row.wikidata_qid)].filter(Boolean).join(" · "),
    }));
  }
  const rows = await lire(
    `SELECT id, code, axis_code, name FROM research_axes WHERE ${id !== null ? "id = ?" : "(name LIKE ? OR code = ? OR axis_code = ?)"} ORDER BY code, id LIMIT 20`,
    id !== null ? [id] : [motif, cherche, cherche]
  );
  return rows.map(row => ({
    type,
    id: entier(row.id) ?? 0,
    nom: texte(row.name),
    detail: texte(row.code) || texte(row.axis_code),
  }));
}

// ─── Le référentiel : toutes les plantes et toutes les molécules ─────────────

export type PlanteConnue = { id: number; nom: string; qid: string; taxon: string };
export type MoleculeConnue = { id: number; nom: string; qid: string; inchikey: string; chebi: string };

export type Referentiel = {
  plantes: Map<number, PlanteConnue>;
  molecules: Map<number, MoleculeConnue>;
  plantesParQid: Map<string, number[]>;
  plantesParTaxon: Map<string, number[]>;
  moleculesParQid: Map<string, number[]>;
  moleculesParInchikey: Map<string, number[]>;
  moleculesParChebi: Map<string, number[]>;
  /** Les noms et synonymes de toutes les plantes et de toutes les molécules. */
  dictionnaire: Dictionnaire;
};

function ranger(index: Map<string, number[]>, cle: string, id: number): void {
  if (!cle) return;
  const liste = index.get(cle);
  if (liste) liste.push(id);
  else index.set(cle, [id]);
}

/** Taille d'une page de molécules : la colonne des synonymes est lourde. */
const PAGE_DE_MOLECULES = 1000;

export async function lireReferentiel(lire: LecteurBase): Promise<Referentiel> {
  const referentiel: Referentiel = {
    plantes: new Map(),
    molecules: new Map(),
    plantesParQid: new Map(),
    plantesParTaxon: new Map(),
    moleculesParQid: new Map(),
    moleculesParInchikey: new Map(),
    moleculesParChebi: new Map(),
    dictionnaire: construireDictionnaire([]),
  };
  const entrees: EntreeDictionnaire[] = [];

  for (const row of await lire("SELECT id, name, latin_name, synonyms, wikidata_qid, ncbi_tax_id FROM plants ORDER BY id")) {
    const id = entier(row.id);
    if (id === null) continue;
    const plante: PlanteConnue = {
      id,
      nom: texte(row.latin_name) || texte(row.name),
      qid: qidDe(row.wikidata_qid),
      taxon: chiffresDe(row.ncbi_tax_id),
    };
    referentiel.plantes.set(id, plante);
    ranger(referentiel.plantesParQid, plante.qid, id);
    ranger(referentiel.plantesParTaxon, plante.taxon, id);
    entrees.push({ type: "plante", id, nom: plante.nom, termes: [texte(row.latin_name), texte(row.name), ...listeDe(row.synonyms)] });
  }

  for (let apres = 0; ; ) {
    const rows = await lire(
      `SELECT id, name, cas_number, wikidata_qid, inchi_key, chebi_id, pubchem_synonyms FROM molecules WHERE id > ? ORDER BY id LIMIT ${PAGE_DE_MOLECULES}`,
      [apres]
    );
    for (const row of rows) {
      const id = entier(row.id);
      if (id === null) continue;
      const molecule: MoleculeConnue = {
        id,
        nom: texte(row.name),
        qid: qidDe(row.wikidata_qid),
        inchikey: texte(row.inchi_key).toUpperCase(),
        chebi: chiffresDe(row.chebi_id),
      };
      referentiel.molecules.set(id, molecule);
      ranger(referentiel.moleculesParQid, molecule.qid, id);
      ranger(referentiel.moleculesParInchikey, molecule.inchikey, id);
      ranger(referentiel.moleculesParChebi, molecule.chebi, id);
      entrees.push({ type: "molecule", id, nom: molecule.nom, termes: [molecule.nom, ...synonymesUtiles(row.pubchem_synonyms), texte(row.cas_number)] });
    }
    const dernier = entier(rows[rows.length - 1]?.id);
    if (rows.length < PAGE_DE_MOLECULES || dernier === null || dernier <= apres) break;
    apres = dernier;
  }

  referentiel.dictionnaire = construireDictionnaire(entrees);
  return referentiel;
}

// ─── Les liens plante–molécule ───────────────────────────────────────────────

/**
 * Les liens plante–molécule de l'entité, dans les trois tables qui en portent : pour une plante,
 * l'identifiant de la molécule → où le lien est écrit ; pour une molécule, celui de la plante.
 */
export async function liensPlanteMolecule(lire: LecteurBase, entite: { type: TypeEntite; id: number }): Promise<Map<number, string>> {
  const liens = new Map<number, string>();
  if (entite.type === "axe") return liens;
  const [moi, autre] = entite.type === "plante" ? ["plant_id", "molecule_id"] : ["molecule_id", "plant_id"];
  const noter = (id: number | null, ou: string) => {
    if (id === null) return;
    liens.set(id, liens.has(id) ? `${liens.get(id)} ; ${ou}` : ou);
  };
  for (const row of await lire(`SELECT ${autre} AS autre, role, source FROM plant_molecules WHERE ${moi} = ?`, [entite.id])) {
    noter(entier(row.autre), ["plant_molecules", texte(row.role), texte(row.source) && `source ${texte(row.source)}`].filter(Boolean).join(", "));
  }
  for (const row of await lire(`SELECT ${autre} AS autre FROM perfumum_plant_molecules WHERE ${moi} = ?`, [entite.id])) {
    noter(entier(row.autre), "perfumum_plant_molecules");
  }
  for (const row of await lire(`SELECT ${autre} AS autre FROM molecule_plant_sources WHERE ${moi} = ?`, [entite.id])) {
    noter(entier(row.autre), "molecule_plant_sources");
  }
  return liens;
}

// ─── Les liens entre un article et l'entité ──────────────────────────────────

export type LienEnBase = {
  /** La table du lien, ou « table.colonne » pour une liste rangée dans la fiche. */
  table: string;
  lienId: number | null;
  type: string;
  note: string;
  /** Date du lien, « AAAA-MM-JJ », ou vide si la table n'en porte pas. */
  date: string;
  /** La table des fiches, ou vide si la cible du lien n'est pas déclarée. */
  tableFiches: string;
  ficheId: number | null;
  titre: string;
  annee: number | null;
  doi: string;
  pmid: string;
  revue: string;
};

type SourceDeLiens = { table: string; pour: readonly TypeEntite[]; sql: string; params: (entite: { type: TypeEntite; id: number }) => unknown[]; tableFiches: string };

const typeDEntite = (entite: { type: TypeEntite }) => (entite.type === "plante" ? "plant" : "molecule");

const FICHE_BIBLIO = "b.id AS fiche_id, b.title AS titre, b.year AS annee, b.doi AS doi, b.pmid AS pmid, b.journal AS revue";
const FICHE_V3 = "r.id AS fiche_id, r.title AS titre, r.year AS annee, r.doi AS doi, NULL AS pmid, r.container_title AS revue";
const FICHE_PUBLICATION = "p.id AS fiche_id, p.title AS titre, p.year AS annee, p.doi AS doi, NULL AS pmid, p.journal AS revue";
const SANS_FICHE = "l.reference_id AS fiche_id, NULL AS titre, NULL AS annee, NULL AS doi, NULL AS pmid, NULL AS revue";

/** Les tables de liens lues par la méthode D (docs/bibliographie/inventaire.md, section 3.2). */
export const SOURCES_DE_LIENS: readonly SourceDeLiens[] = [
  {
    table: "bibliography_entity_links",
    pour: ["plante", "molecule"],
    tableFiches: "bibliography_entries",
    sql: `SELECT l.id AS lien_id, l.link_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${FICHE_BIBLIO}
          FROM bibliography_entity_links l LEFT JOIN bibliography_entries b ON b.id = l.bibliography_id
          WHERE l.entity_type = ? AND l.entity_id = ? ORDER BY l.id`,
    params: entite => [typeDEntite(entite), entite.id],
  },
  {
    table: "reference_entity_links",
    pour: ["plante", "molecule"],
    tableFiches: "v3_references",
    sql: `SELECT l.id AS lien_id, l.link_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${FICHE_V3}
          FROM reference_entity_links l LEFT JOIN v3_references r ON r.id = l.reference_id
          WHERE l.entity_type = ? AND l.entity_id = ? ORDER BY l.id`,
    params: entite => [typeDEntite(entite), entite.id],
  },
  {
    table: "genomic_plant_links",
    pour: ["plante"],
    tableFiches: "",
    sql: `SELECT l.id AS lien_id, l.link_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${SANS_FICHE}
          FROM genomic_plant_links l WHERE l.plant_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
  {
    table: "genomic_molecule_links",
    pour: ["molecule"],
    tableFiches: "",
    sql: `SELECT l.id AS lien_id, l.link_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${SANS_FICHE}
          FROM genomic_molecule_links l WHERE l.molecule_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
  {
    table: "publication_molecule_links",
    pour: ["molecule"],
    tableFiches: "research_publications",
    sql: `SELECT l.id AS lien_id, l.relationship_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${FICHE_PUBLICATION}
          FROM publication_molecule_links l LEFT JOIN research_publications p ON p.id = l.publication_id
          WHERE l.molecule_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
  {
    table: "publication_molecules",
    pour: ["molecule"],
    tableFiches: "research_publications",
    sql: `SELECT l.id AS lien_id, l.study_type AS type_lien, l.notes AS note, NULL AS date_lien, ${FICHE_PUBLICATION}
          FROM publication_molecules l LEFT JOIN research_publications p ON p.id = l.publication_id
          WHERE l.molecule_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
  {
    table: "bibliography_axis_links",
    pour: ["axe"],
    tableFiches: "bibliography_entries",
    sql: `SELECT l.id AS lien_id, l.relevance AS type_lien, l.notes AS note, l.created_at AS date_lien, ${FICHE_BIBLIO}
          FROM bibliography_axis_links l LEFT JOIN bibliography_entries b ON b.id = l.bibliography_id
          WHERE l.axis_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
  {
    table: "axis_reference_links",
    pour: ["axe"],
    tableFiches: "v3_references",
    sql: `SELECT l.id AS lien_id, l.link_type AS type_lien, l.notes AS note, l.created_at AS date_lien, ${FICHE_V3}
          FROM axis_reference_links l LEFT JOIN v3_references r ON r.id = l.reference_id
          WHERE l.axis_id = ? ORDER BY l.id`,
    params: entite => [entite.id],
  },
];

function lienDe(row: Ligne, table: string, tableFiches: string): LienEnBase {
  return {
    table,
    lienId: entier(row.lien_id),
    type: texte(row.type_lien),
    note: texte(row.note),
    date: dateDe(row.date_lien),
    tableFiches,
    ficheId: entier(row.fiche_id),
    titre: texte(row.titre),
    annee: entier(row.annee),
    doi: normalizeDoi(texte(row.doi)) ?? "",
    pmid: chiffresDe(row.pmid),
    revue: texte(row.revue),
  };
}

/** Tous les liens déjà en base entre un article et l'entité, table par table. */
export async function liensEnBase(lire: LecteurBase, entite: { type: TypeEntite; id: number }): Promise<LienEnBase[]> {
  const liens: LienEnBase[] = [];
  for (const source of SOURCES_DE_LIENS) {
    if (!source.pour.includes(entite.type)) continue;
    for (const row of await lire(source.sql, source.params(entite))) liens.push(lienDe(row, source.table, source.tableFiches));
  }
  // Des liens sont aussi rangés dans la fiche elle-même, en liste d'identifiants.
  const colonne = entite.type === "plante" ? "linked_plant_ids" : entite.type === "molecule" ? "linked_molecule_ids" : null;
  if (colonne) {
    const rows = await lire(
      `SELECT b.id AS fiche_id, b.title AS titre, b.year AS annee, b.doi AS doi, b.pmid AS pmid, b.journal AS revue,
              b.created_at AS date_lien, b.${colonne} AS identifiants
       FROM bibliography_entries b WHERE b.${colonne} IS NOT NULL ORDER BY b.id`
    );
    for (const row of rows) {
      if (!listeDe(row.identifiants).includes(String(entite.id))) continue;
      liens.push({ ...lienDe(row, `bibliography_entries.${colonne}`, "bibliography_entries"), lienId: null, type: "", note: "" });
    }
  }
  return liens;
}

// ─── Toutes les fiches qui portent un DOI ────────────────────────────────────

export type FicheAvecDoi = { id: number; cle: string; titre: string; annee: number | null; doiEcrit: string; doi: string };

/** Les fiches de bibliography_entries qui portent un DOI, pour « Contrôler tous les DOI ». */
export async function fichesAvecDoi(lire: LecteurBase): Promise<FicheAvecDoi[]> {
  const rows = await lire(
    "SELECT id, entry_key, title, year, doi FROM bibliography_entries WHERE doi IS NOT NULL AND doi <> '' ORDER BY id"
  );
  return rows.map(row => ({
    id: entier(row.id) ?? 0,
    cle: texte(row.entry_key),
    titre: texte(row.title),
    annee: entier(row.year),
    doiEcrit: texte(row.doi),
    doi: normalizeDoi(texte(row.doi)) ?? "",
  }));
}
