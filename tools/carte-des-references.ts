/**
 * Lot N1, étape 0 : fabrique la carte des références entre tables
 * (deploy/nettoyage/references.json), lue par les scripts de
 * deploy/nettoyage/.
 *
 *   pnpm carte-des-references            réécrit le fichier
 *   pnpm carte-des-references --verifier n'écrit rien ; échoue s'il diffère
 *
 * Source : le schéma du dépôt (deploy/schema/, migrations comprises), ses clés
 * étrangères, des règles de nom de colonne et les choix écrits ci-dessous,
 * chacun avec sa raison (lus dans le SQL de server/). Aucune base n'est lue.
 * La carte pour un humain : docs/donnees/carte-des-references.md.
 */
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
// @ts-expect-error — module .mjs sans déclarations de types
import { tablesDuDepot } from "../deploy/nettoyage/schema-sql.mjs";

type Colonne = { nom: string; type: string; nulle: boolean };
type Table = { nom: string; colonnes: Colonne[]; primaire: string[]; uniques: string[][]; etrangeres: { colonne: string; table: string; cible: string }[] };

const racine = path.resolve(import.meta.dirname, "..");
export const FICHIER = "deploy/nettoyage/references.json";

/** Les fiches visées : table → colonne du nom (pour repérer les fiches de test). */
export const CIBLES: Record<string, { cle: string; nom: string }> = {
  plants: { cle: "id", nom: "name" },
  molecules: { cle: "id", nom: "name" },
  recettes: { cle: "id", nom: "name" },
  raw_materials: { cle: "id", nom: "name" },
  bibliography_entries: { cle: "id", nom: "title" },
  tabacs: { cle: "id", nom: "name" },
  terroirs: { cle: "id", nom: "name" },
  traditions_olfactives: { cle: "id", nom: "name" },
  // Lot N4 (décision 6) : un lieu-période peut en contenir un autre (lieux_periodes.parent_id).
  // La table reste une table de travail du lot L2 : ce qui la désigne est compté, jamais retiré.
  lieux_periodes: { cle: "id", nom: "nom" },
  // Lot N4d : les fiches RAR, que désignent leurs mentions de molécules (rarete_molecules) et
  // leurs masques (raretes_masquees), deux tables de travail : ce qui les désigne est compté.
  aromatic_rarities: { cle: "id", nom: "name" },
};

/** Journaux : comptés à part, jamais modifiés. */
const JOURNAUX: Record<string, string> = {
  analytics_events: "journal des consultations (brief)",
  modification_history: "historique des modifications : garder la trace d'une fiche disparue",
  descriptor_link_audit_log: "journal d'audit des liens de descripteurs",
  fusions: "lot N2 : trace des fusions ; la fiche absorbée n'existe plus, la gardée est suivie à part",
  nettoyage_cles: "lots N2 et N3 : clés des fiches créées par le nettoyage (E01 à E18 au lot N2, E19 à E155 au lot N3, à partir de E156 au lot N4f), suivies à travers fusions",
};

/** Tables de travail des lots L2 et L3 (migrations de deploy/schema/migrations/) et l'archive. */
const TRAVAIL_PREFIXES = ["sources_", "litterature_"];
const TRAVAIL_TABLES = [
  "archive_valeurs",
  "documents_travail",
  "document_entree_liens",
  "entrees_notion",
  "enonces",
  "enonce_document_liens",
  "enonce_entree_liens",
  "termes",
  "lieux_periodes",
  "theme_axe",
  "rapprochements_proposes",
  "plantes_masquees",
  "rarete_molecules",
  "raretes_masquees",
  // Lot V1 : concept_origines désigne une ligne d'un glossaire, jamais une fiche.
  "concepts",
  "concept_libelles",
  "concept_liens",
  "concept_origines",
];

/** Colonnes qui portent un code interne, pas un identifiant du site (brief). */
const CODES_INTERNES = [
  { table: "lost_molecules", colonne: "molecule_id", raison: "code interne (« mol-nicotine »)" },
  { table: "lost_molecules", colonne: "linked_molecule_id", raison: "code interne des molécules perdues (brief)" },
  { table: "biotech_molecules", colonne: "molecule_id", raison: "code interne (« BM_001 »)" },
];

/** Règles de nom : colonne entière → table visée. */
const REGLES: Array<[RegExp, string]> = [
  [/^(molecule[123]?|terpene[12]|dominant_molecule|base_molecule|source_molecule|product_molecule|linked_molecule|related_molecule)_id$|^moleculeId$/, "molecules"],
  [/^(plant|alternative_plant|threatened_plant|linked_plant)_id$|^plantId$/, "plants"],
  [/^(recette|parent_recette)_id$|^recetteId$/, "recettes"],
  [/^raw_material_id$/, "raw_materials"],
  [/^bibliography_(entry_)?id$/, "bibliography_entries"],
  [/^tabac_id$|^tabacId$/, "tabacs"],
  [/^terroir_id$|^native_terroir$/, "terroirs"],
  [/^civilisationId$/, "traditions_olfactives"],
  [/^aromatic_rarity_id$/, "aromatic_rarities"],
];

/** Clés simples ajoutées à la main (le nom ne suffit pas). */
const CLES_AJOUTEES: Array<{ table: string; colonne: string; cible: string; raison: string }> = [
  { table: "recipe_contributions", colonne: "recipe_id", cible: "recettes", raison: "server/routers/recipe-contributions.ts : contribution à une fiche recette" },
  { table: "bibliography_cross_citations", colonne: "source_id", cible: "bibliography_entries", raison: "server/routers/crossref.ts : l'article qui cite" },
  { table: "bibliography_cross_citations", colonne: "target_id", cible: "bibliography_entries", raison: "server/routers/crossref.ts : LEFT JOIN bibliography_entries ON id = target_id" },
  { table: "plante_rattachements", colonne: "espece_id", cible: "plants", raison: "lot N2 : la fiche d'espèce d'une variété ou d'une matière" },
  { table: "lieux_periodes", colonne: "parent_id", cible: "lieux_periodes", raison: "lot N4 (décision 6) : le lieu-période qui contient celui-ci (Vuelta Abajo dans Cuba)" },
];

/** Colonnes au nom trompeur, ou qui visent une autre table : hors de la carte. */
const HORS_CARTE: Array<{ table: string; colonne: string; raison: string }> = [
  { table: "accord_civilisations", colonne: "civilisation_id", raison: "vise la table civilisations (server/db/graphs.ts), pas traditions_olfactives" },
  { table: "cigarillo_recipe_ingredients", colonne: "recipe_id", raison: "vise cigarillo_recipes" },
  { table: "cigarillo_molecule_links", colonne: "cigarillo_recipe_id", raison: "vise cigarillo_recipes" },
  { table: "final_recipe_terp_profiles", colonne: "final_recipe_id", raison: "vise final_recipes" },
  { table: "molecule_evidence", colonne: "lost_molecule_id", raison: "vise lost_molecules" },
  { table: "terroirs", colonne: "terroir_id", raison: "code texte du terroir lui-même (varchar)" },
  { table: "final_recipes", colonne: "recipe_id", raison: "code texte de la recette finale (varchar)" },
];

/** Liens à type d'entité, relevés dans le code (valeur du type → table visée). */
const LIENS_A_TYPE: Array<{
  table: string; colonneType: string; colonneId: string; types: Record<string, string>; typesHorsCarte: string[]; raison: string; aussiDans?: Record<string, string[]>;
}> = [
  {
    table: "bibliography_entity_links", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", plant: "plants", terroir: "terroirs", recette: "recettes", raw_material: "raw_materials" },
    typesHorsCarte: ["variety", "region", "accord", "civilization"],
    raison: "enum du schéma ; server/routers/bibliography.ts. « civilization » est lu avec un identifiant de plante (server/routers/bibliography-sources.ts) : à trancher, hors carte. « raw_material » : lot N3d, une fiche reportée vers les matières garde ses liens d'articles",
  },
  {
    table: "citations", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", recipe: "recettes" }, typesHorsCarte: ["prototype", "accord"],
    raison: "server/routers/citations.ts",
  },
  {
    table: "story_elements", colonneType: "entity_type", colonneId: "entity_id",
    types: { plant: "plants", molecule: "molecules", recipe: "recettes", raw_material: "raw_materials", terroir: "terroirs", reference: "bibliography_entries" },
    typesHorsCarte: ["experience"],
    raison: "server/routers/storylines.ts (CASE se.entity_type … et z.enum à l'écriture)",
  },
  {
    table: "reference_entity_links", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", recette: "recettes", plant: "plants", tradition: "traditions_olfactives", terroir: "terroirs" },
    typesHorsCarte: ["leaf_economy", "prototype", "supplier"],
    raison: "server/routers/reference-entity-links.ts",
  },
  {
    table: "data_quality_remediation_cases", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", plant: "plants", bibliography: "bibliography_entries" },
    typesHorsCarte: ["plant_terroir", "molecule_link", "plant_link", "descripteur (link_type)"],
    raison: "server/routers/data-quality-remediation.ts",
  },
  {
    table: "sparql_saved_queries", colonneType: "linked_entity_type", colonneId: "linked_entity_id",
    types: { molecule: "molecules", plant: "plants", recette: "recettes" }, typesHorsCarte: [],
    raison: "server/routers/sparql-saved-queries.ts",
  },
  {
    table: "enonces", colonneType: "sujet_type", colonneId: "sujet_ref_id",
    types: { Taxon: "plants", "Molécule": "molecules" }, typesHorsCarte: ["Contexte", "Terme", "Lieu-période", "Entrée"],
    raison: "server/sources/rapprochements.ts (lot L2)",
  },
  {
    table: "enonces", colonneType: "objet_type", colonneId: "objet_ref_id",
    types: { Taxon: "plants", "Molécule": "molecules" }, typesHorsCarte: ["Contexte", "Terme", "Lieu-période", "Entrée"],
    raison: "server/sources/rapprochements.ts (lot L2)",
  },
  {
    table: "rapprochements_proposes", colonneType: "cible_type", colonneId: "cible_id",
    types: { Taxon: "plants", "Molécule": "molecules", Article: "bibliography_entries" },
    typesHorsCarte: ["Contexte", "Terme", "Lieu-période", "DOI", "Aucun", "Axe", "Thème"],
    raison: "server/sources/rapprochements.ts, server/sources/doiParTitre.ts (lot L2), server/sources/liensEnonces.ts (lot S1)",
  },
  {
    table: "rapprochements_proposes", colonneType: "objet_table", colonneId: "objet_id",
    types: { bibliography_entries: "bibliography_entries" }, typesHorsCarte: ["enonces"],
    raison: "le type est un nom de table (lot L2)",
  },
  {
    table: "litterature_liens", colonneType: "entite_type", colonneId: "entite_id",
    types: { plante: "plants", molecule: "molecules", couple: "plants" }, typesHorsCarte: ["axe"],
    raison: "server/litterature/file.ts ; « couple » (méthode A) : entite_id est la plante (lot L3)",
  },
  {
    table: "litterature_liens", colonneType: "entite_type", colonneId: "entite_id2",
    types: { couple: "molecules" }, typesHorsCarte: ["plante", "molecule", "axe"],
    raison: "« couple » (méthode A) : entite_id2 est la molécule ; 0 pour les autres types (lot L3)",
  },
  {
    table: "litterature_file", colonneType: "entite_type", colonneId: "entite_id",
    types: { plante: "plants", molecule: "molecules" }, typesHorsCarte: ["axe"],
    raison: "server/litterature/file.ts (lot L3)",
  },
  {
    table: "litterature_lots", colonneType: "entite_type", colonneId: "entite_id",
    types: { plante: "plants", molecule: "molecules" }, typesHorsCarte: ["axe"],
    raison: "server/litterature/ (lot L3)",
  },
  {
    table: "fusions", colonneType: "table_nom", colonneId: "garde_id",
    types: { plants: "plants", molecules: "molecules", recettes: "recettes", raw_materials: "raw_materials", bibliography_entries: "bibliography_entries" }, typesHorsCarte: [],
    raison: "lot N2 : le type est un nom de table ; la fiche gardée d'une fusion",
  },
  {
    table: "nettoyage_cles", colonneType: "table_nom", colonneId: "ligne_id",
    types: { plants: "plants", molecules: "molecules", recettes: "recettes", raw_materials: "raw_materials", bibliography_entries: "bibliography_entries" }, typesHorsCarte: [],
    raison: "lot N2 : le type est un nom de table ; la fiche créée sous une clé E01…",
  },
  {
    table: "analytics_events", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", plant: "plants", recette: "recettes", recipe: "recettes" }, typesHorsCarte: [],
    raison: "journal des consultations",
  },
  {
    table: "modification_history", colonneType: "entity_type", colonneId: "entity_id",
    types: { molecule: "molecules", recette: "recettes", tradition: "traditions_olfactives", matiere: "raw_materials" },
    typesHorsCarte: ["accord", "famille", "prototype", "synergie"],
    raison: "server/routers/history.ts",
  },
];

/** Colonnes de type et d'identifiant sans valeur de type connue : hors carte, dites dans la carte humaine. */
const TYPES_HORS_CARTE: Array<{ table: string; colonne: string; raison: string }> = [
  { table: "molecule_evidence", colonne: "entity_id", raison: "varchar(100) ; types plant, animal, material, reference : identifiants externes, pas ceux du site" },
  { table: "notifications", colonne: "entity_id", raison: "type libre (varchar), aucune valeur écrite par le code de main" },
  { table: "user_notes", colonne: "entity_id", raison: "type libre (varchar), aucune valeur lue par le code de main" },
  { table: "olfactory_term_pilot_proposals", colonne: "candidate_entity_id", raison: "propositions du pilote Zenodo, type libre" },
  { table: "research_edges", colonne: "from_id", raison: "graphe sans valeur de type fixée dans le code" },
  { table: "research_edges", colonne: "to_id", raison: "graphe sans valeur de type fixée dans le code" },
  { table: "descriptor_link_audit_log", colonne: "target_entity_id", raison: "journal d'audit" },
  { table: "descriptor_link_audit_log", colonne: "archived_target_id", raison: "journal d'audit" },
  { table: "fusions", colonne: "absorbe_id", raison: "lot N2 : la fiche absorbée, retirée par la fusion ; elle manque par définition" },
];

/** Identifiants rangés en texte : colonne → table visée. */
const TEXTE: Array<{ table: string; colonne: string; cible: string }> = [
  { table: "bibliography_entries", colonne: "linked_molecule_ids", cible: "molecules" },
  { table: "bibliography_entries", colonne: "linked_plant_ids", cible: "plants" },
  { table: "bibliography_entries", colonne: "linked_recette_ids", cible: "recettes" },
  { table: "research_entries", colonne: "linked_molecule_ids", cible: "molecules" },
  { table: "research_entries", colonne: "linked_plant_ids", cible: "plants" },
  { table: "research_entries", colonne: "linked_recette_ids", cible: "recettes" },
  { table: "research_entries", colonne: "bibliography_ids", cible: "bibliography_entries" },
  { table: "olfaction_memory", colonne: "related_molecule_ids", cible: "molecules" },
  { table: "olfaction_memory", colonne: "related_plant_ids", cible: "plants" },
  { table: "olfactive_archives", colonne: "molecule_ids", cible: "molecules" },
  { table: "olfactive_archives", colonne: "plant_ids", cible: "plants" },
  { table: "heritage_chemotypes_timeline", colonne: "linked_main_molecule_ids", cible: "molecules" },
  { table: "heritage_chemotypes_timeline", colonne: "linked_molecule_ids", cible: "molecules" },
  { table: "cinema_smellscapes", colonne: "linked_molecule_ids", cible: "molecules" },
  { table: "cinema_smellscapes", colonne: "linked_plant_ids", cible: "plants" },
  { table: "cinema_smellscapes", colonne: "linked_recipe_ids", cible: "recettes" },
  { table: "shared_collections", colonne: "molecule_ids", cible: "molecules" },
];

/** Colonnes « …_ids » qui visent une table hors de la carte. */
const TEXTE_HORS_CARTE: Array<{ table: string; colonne: string; raison: string }> = [
  { table: "research_entries", colonne: "linked_prototype_ids", raison: "vise des prototypes" },
  { table: "olfaction_memory", colonne: "related_archive_ids", raison: "vise olfactive_archives" },
  { table: "civilizational_timeline", colonne: "related_event_ids", raison: "vise civilizational_timeline" },
  { table: "civilizational_timeline", colonne: "trade_route_ids", raison: "vise historical_trade_routes" },
  { table: "final_recipes", colonne: "terp_profile_ids", raison: "vise terp_profiles" },
  { table: "technical_protocols", colonne: "related_protocol_ids", raison: "vise technical_protocols" },
  { table: "storylines", colonne: "cross_storyline_ids", raison: "vise storylines" },
];

/**
 * Tables de liaison : une ligne n'y vaut que par le lien. Une référence
 * absente y fait retirer la ligne, même si la colonne accepte NULL.
 */
const LIAISONS_NULLABLES = new Set([
  "olfactive_emissions",
  "descriptor_molecule_links",
  "descriptor_plant_links",
  "journey_items",
]);

/** Doublons exacts : tables de liens et colonnes de leur clé (brief, puis carte). */
const DOUBLONS_CHOISIS: Array<{ table: string; cle: string[]; symetrique?: boolean; raison: string }> = [
  { table: "citations", cle: ["entity_type", "entity_id", "format", "citation_text"], raison: "même texte de citation pour la même fiche" },
  { table: "olfactive_emissions", cle: ["plant_id", "molecule_id", "tabac_id", "plant_part", "extraction_method", "analysis_method", "source_table", "source_id"], raison: "même émission, même partie, même méthode, même source" },
  { table: "descriptor_molecule_links", cle: ["descriptor_id", "molecule_id", "source"], raison: "même descripteur, même molécule, même source" },
  { table: "descriptor_plant_links", cle: ["descriptor_id", "plant_id", "source"], raison: "même descripteur, même plante, même source" },
  { table: "molecule_plant_sources", cle: ["molecule_id", "plant_id", "plant_part"], raison: "même molécule, même plante, même partie" },
  { table: "raw_material_molecules", cle: ["raw_material_id", "molecule_id"], raison: "même matière, même molécule" },
  { table: "molecule_synergies", cle: ["molecule1_id", "molecule2_id"], symetrique: true, raison: "une paire, quel que soit l'ordre (brief)" },
];

/** Tables de liens écartées du contrôle de doublons, avec leur raison. */
const DOUBLONS_ECARTES: Record<string, string> = {
  plant_molecules: "LOTUS : le lot N1 n'y touche pas (clé unique plant_id, molecule_id de toute façon)",
};

// ---------------------------------------------------------------------------

const estEntier = (c: Colonne) => /^(tiny|small|medium|big)?int\b/.test(c.type) || /^int/.test(c.type);
const estTravail = (t: string) => TRAVAIL_TABLES.includes(t) || TRAVAIL_PREFIXES.some(p => t.startsWith(p));
const cleDe = (t: string, c: string) => `${t}.${c}`;

function categorie(table: string): "journal" | "travail" | "fiche" | null {
  if (JOURNAUX[table]) return "journal";
  if (estTravail(table)) return "travail";
  if (CIBLES[table]) return "fiche";
  return null;
}

/** Ce que n1-orphelins fait d'une ligne dont la fiche visée manque. */
function action(table: string, nulles: boolean[]): { categorie: string; action: string } {
  const c = categorie(table);
  if (c === "journal" || c === "travail") return { categorie: c, action: "compter" };
  if (c === "fiche") return { categorie: c, action: "signaler" };
  if (LIAISONS_NULLABLES.has(table) || nulles.every(n => !n)) return { categorie: "liaison", action: "retirer" };
  return { categorie: "reference-facultative", action: "signaler" };
}

/**
 * Comment désigner une ligne : son id ; sinon les colonnes d'une clé unique,
 * de la clé primaire, ou, sans clé, toutes ses colonnes.
 */
function ligne(t: Table): string | string[] {
  if (t.colonnes.some(c => c.nom === "id") && t.primaire.join() === "id") return "id";
  return t.uniques[0] ?? (t.primaire.length ? t.primaire : t.colonnes.map(c => c.nom));
}

export function fabriquer() {
  const tables: Map<string, Table> = tablesDuDepot(racine);
  const colonne = (t: string, c: string) => tables.get(t)?.colonnes.find(x => x.nom === c);
  const exiger = (t: string, c: string) => {
    if (!colonne(t, c)) throw new Error(`colonne absente du schéma : ${t}.${c}`);
    return colonne(t, c)!;
  };
  for (const [t] of Object.entries(CIBLES)) if (!tables.has(t)) throw new Error(`table visée absente : ${t}`);

  const exclues = new Set([...CODES_INTERNES, ...HORS_CARTE].map(x => cleDe(x.table, x.colonne)));
  const references: Array<Record<string, unknown>> = [];

  // 1. Clés simples : clés étrangères, règles de nom, ajouts.
  const cles = new Map<string, { table: string; colonne: string; cible: string; origine: string }>();
  for (const t of tables.values()) {
    for (const fk of t.etrangeres) {
      if (CIBLES[fk.table] && fk.cible === "id") cles.set(cleDe(t.nom, fk.colonne), { table: t.nom, colonne: fk.colonne, cible: fk.table, origine: "clé étrangère du schéma" });
    }
    for (const c of t.colonnes) {
      const k = cleDe(t.nom, c.nom);
      if (cles.has(k) || exclues.has(k) || !estEntier(c)) continue;
      const regle = REGLES.find(([re]) => re.test(c.nom));
      if (regle) cles.set(k, { table: t.nom, colonne: c.nom, cible: regle[1], origine: "nom de la colonne" });
    }
  }
  for (const a of CLES_AJOUTEES) {
    exiger(a.table, a.colonne);
    cles.set(cleDe(a.table, a.colonne), { table: a.table, colonne: a.colonne, cible: a.cible, origine: a.raison });
  }
  for (const k of exclues) cles.delete(k);
  // Identifiant qu'une autre table peut porter : une ligne qui le vise n'est pas retirée.
  const AUSSI_DANS: Record<string, { table: string; raison: string }> = {
    "bibliography_entity_links.bibliography_id": {
      table: "bibliography_sources",
      raison: "server/routers/bibliography-sources.ts joint cette colonne à bibliography_sources : à trancher au lot N2",
    },
  };
  for (const r of [...cles.values()].sort((a, b) => cleDe(a.table, a.colonne).localeCompare(cleDe(b.table, b.colonne)))) {
    const c = exiger(r.table, r.colonne);
    references.push({
      genre: "cle", table: r.table, colonne: r.colonne, cible: r.cible, nulle: c.nulle,
      ...action(r.table, [c.nulle]), ligne: ligne(tables.get(r.table)!), origine: r.origine,
      ...(AUSSI_DANS[cleDe(r.table, r.colonne)] ? { aussiDans: AUSSI_DANS[cleDe(r.table, r.colonne)] } : {}),
    });
  }

  // 2. Liens à type d'entité.
  for (const l of LIENS_A_TYPE) {
    exiger(l.table, l.colonneType);
    const c = exiger(l.table, l.colonneId);
    references.push({
      genre: "type", table: l.table, colonneType: l.colonneType, colonneId: l.colonneId, types: l.types, typesHorsCarte: l.typesHorsCarte,
      nulle: c.nulle, ...action(l.table, [c.nulle]), ligne: ligne(tables.get(l.table)!), origine: l.raison,
    });
  }

  // 3. Identifiants rangés en texte : comptés, jamais retirés (lot N4).
  for (const x of TEXTE) {
    const c = exiger(x.table, x.colonne);
    references.push({ genre: "texte", table: x.table, colonne: x.colonne, cible: x.cible, format: c.type, categorie: categorie(x.table) ?? "texte", action: "compter", origine: "nom de la colonne ; converti en liens au lot N4" });
  }

  // 4. Doublons : tables choisies, puis toute autre table de liens de la carte
  //    (deux clés simples « liaison » ou plus), clé = ses références.
  const doublons: Array<Record<string, unknown>> = [];
  for (const d of DOUBLONS_CHOISIS) {
    d.cle.forEach(c => exiger(d.table, c));
    doublons.push({ table: d.table, cle: d.cle, symetrique: Boolean(d.symetrique), ligne: ligne(tables.get(d.table)!), uniqueDejaEnBase: tables.get(d.table)!.uniques.some(u => u.length === d.cle.length && u.every(c => d.cle.includes(c))), raison: d.raison });
  }
  const parTable = new Map<string, string[]>();
  for (const r of references) if (r.genre === "cle" && r.action === "retirer") parTable.set(r.table as string, [...(parTable.get(r.table as string) ?? []), r.colonne as string]);
  for (const [t, cols] of [...parTable].sort()) {
    if (cols.length < 2 || doublons.some(d => d.table === t) || DOUBLONS_ECARTES[t]) continue;
    const table = tables.get(t)!;
    if (ligne(table) !== "id") continue;
    const unique = table.uniques.some(u => u.length === cols.length && u.every(c => cols.includes(c)));
    doublons.push({ table: t, cle: cols, symetrique: false, ligne: "id", uniqueDejaEnBase: unique, raison: "table de liens de la carte : mêmes références" });
  }

  return {
    commentaire: "Carte des références entre tables (lot N1). Fabriquée par tools/carte-des-references.ts ; ne pas modifier à la main. Lecture humaine : docs/donnees/carte-des-references.md.",
    cibles: CIBLES,
    journaux: JOURNAUX,
    travail: { prefixes: TRAVAIL_PREFIXES, tables: TRAVAIL_TABLES },
    codesInternes: CODES_INTERNES,
    horsCarte: [...HORS_CARTE, ...TYPES_HORS_CARTE, ...TEXTE_HORS_CARTE],
    references,
    doublons,
    doublonsEcartes: DOUBLONS_ECARTES,
  };
}


/** Les tableaux de la carte humaine (docs/donnees/carte-des-references.md), tirés de la carte. */
export const CARTE_HUMAINE = "docs/donnees/carte-des-references.md";
const DEBUT_TABLEAUX = "## Les tableaux";
const FIN_TABLEAUX = "## Tables lues par main";

export function tableauxDeLaCarte(carte: ReturnType<typeof fabriquer>): string {
  const refs = carte.references as Array<Record<string, any>>;
  const oui = (b: unknown) => (b ? "oui" : "non");
  const cles = refs.filter(r => r.genre === "cle");
  const types = refs.filter(r => r.genre === "type");
  const texte = refs.filter(r => r.genre === "texte");
  const l: string[] = [DEBUT_TABLEAUX, "", "Les colonnes sont écrites `table.colonne`.", ""];
  l.push(`### Clés simples (${cles.length})`, "", "| Colonne | Fiche visée | NULL permis | Catégorie | N1 fait | Origine |", "|---|---|---|---|---|---|");
  for (const r of cles) l.push(`| \`${r.table}.${r.colonne}\` | ${r.cible} | ${oui(r.nulle)} | ${r.categorie} | ${r.action} | ${r.origine} |`);
  l.push("", `### Liens à type d'entité (${types.length})`, "", "| Colonnes (type → identifiant) | Valeurs de type lues | Valeurs hors carte | Catégorie | N1 fait | Source |", "|---|---|---|---|---|---|");
  for (const r of types)
    l.push(
      `| \`${r.table}.${r.colonneType}\` → \`${r.table}.${r.colonneId}\` | ${Object.entries(r.types).map(([k, v]) => `${k} → ${v}`).join(", ")} | ${(r.typesHorsCarte as string[]).join(", ") || "—"} | ${r.categorie} | ${r.action} | ${r.origine} |`
    );
  l.push("", `### Identifiants rangés en texte (${texte.length})`, "", "| Colonne | Fiche visée | Type SQL |", "|---|---|---|");
  for (const r of texte) l.push(`| \`${r.table}.${r.colonne}\` | ${r.cible} | ${r.format} |`);
  l.push("", "### Hors de la carte", "", "| Colonne | Raison |", "|---|---|");
  for (const h of [...carte.codesInternes, ...carte.horsCarte]) l.push(`| ${h.table}.${h.colonne} | ${h.raison} |`);
  l.push("", "### Doublons exacts : tables et clés", "", "| Table | Clé | Ordre indifférent | Clé unique déjà en base | Raison |", "|---|---|---|---|---|");
  for (const d of carte.doublons as Array<Record<string, any>>) l.push(`| ${d.table} | ${(d.cle as string[]).join(", ")} | ${oui(d.symetrique)} | ${oui(d.uniqueDejaEnBase)} | ${d.raison} |`);
  return l.join("\n") + "\n\n";
}

/** La carte humaine, ses tableaux refaits ; le texte écrit à la main autour reste tel quel. */
export function carteHumaine(actuelle: string, carte: ReturnType<typeof fabriquer>): string {
  const debut = actuelle.indexOf(DEBUT_TABLEAUX);
  const fin = actuelle.indexOf(FIN_TABLEAUX);
  if (debut < 0 || fin < debut) throw new Error(`${CARTE_HUMAINE} : sections « ${DEBUT_TABLEAUX} » et « ${FIN_TABLEAUX} » introuvables.`);
  return actuelle.slice(0, debut) + tableauxDeLaCarte(carte) + actuelle.slice(fin);
}

export function texteDeLaCarte(): string {
  return JSON.stringify(fabriquer(), null, 2) + "\n";
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const fichier = path.join(racine, FICHIER);
  const texte = texteDeLaCarte();
  const humaine = path.join(racine, CARTE_HUMAINE);
  const texteHumain = carteHumaine(readFileSync(humaine, "utf8"), JSON.parse(texte));
  if (process.argv.includes("--verifier")) {
    const actuel = readFileSync(fichier, "utf8");
    if (actuel !== texte || readFileSync(humaine, "utf8") !== texteHumain) {
      console.error(`${FICHIER} ou ${CARTE_HUMAINE} n'est pas à jour : relancer « pnpm carte-des-references ».`);
      process.exit(1);
    }
    console.log(`${FICHIER} est à jour.`);
  } else {
    writeFileSync(fichier, texte);
    writeFileSync(humaine, texteHumain);
    const carte = JSON.parse(texte);
    console.log(`${FICHIER} : ${carte.references.length} références, ${carte.doublons.length} tables de doublons.`);
  }
}
