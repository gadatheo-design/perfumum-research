/**
 * Inventaire des tables bibliographiques (lot L, étape 0).
 *
 *   DATABASE_URL=mysql://…/perfumum_test pnpm exec tsx tools/inventaire-bibliographie.ts
 *
 * Écrit docs/bibliographie/inventaire-tables.tsv : une ligne par table, avec
 *   - sa famille et son statut (« retenue », « à part », « écartée ») : la
 *     liste est écrite ici, dans TABLES ; docs/bibliographie/inventaire.md dit
 *     pourquoi ;
 *   - le nom de son export Drizzle, s'il existe ;
 *   - son nombre de lignes sur la base de test ;
 *   - ses colonnes utiles au rapprochement, rangées par rôle, ses clés
 *     étrangères déclarées et ses clés uniques (information_schema) ;
 *   - les procédures tRPC qui la lisent, celles qui l'écrivent, avec leur
 *     accès ; le code qui y touche sans être atteint par aucune procédure ;
 *   - les pages du client qui appellent ces procédures.
 *
 * Avec `--pourquoi <table>`, n'écrit rien : affiche, pour chaque procédure
 * rapprochée de la table, la chaîne d'appels suivie et la ligne de l'accès.
 * C'est le moyen de vérifier un rapprochement à la main.
 *
 * Avec `--controle`, n'écrit rien : affiche, pour chaque table, les fichiers
 * du serveur qui écrivent son nom (dans une chaîne, ou comme identifiant de
 * l'export Drizzle) sans qu'aucun accès y ait été relevé. Une ligne affichée
 * est soit un homonyme (une variable locale `citations`), soit un accès que
 * la lecture a manqué : à regarder.
 *
 * Le rapprochement table ↔ procédure est une lecture statique du serveur :
 *   1. l'arbre des routeurs est déroulé à partir de `appRouter`
 *      (`router({…})`, `mergeRouters(…)`, routeurs importés) ; chaque nom
 *      trouvé est comparé à ceux du serveur chargé (`allProcedures()`), qui
 *      donne aussi l'accès ;
 *   2. dans le corps de chaque procédure, puis dans chaque fonction qu'il
 *      nomme, de proche en proche et sans limite de profondeur, sont relevés
 *      les tables Drizzle utilisées et les noms de tables des chaînes SQL
 *      (`FROM x`, `JOIN x`, `INSERT INTO x`, `UPDATE x SET`, `DELETE FROM x`) ;
 *   3. écriture : `.insert(t)`, `.update(t)`, `.delete(t)` et les verbes SQL
 *      INSERT, REPLACE, UPDATE, DELETE, TRUNCATE, ALTER, DROP, CREATE. Le
 *      reste est une lecture.
 *
 * Ce que cette lecture ne voit pas :
 *   - un nom de table calculé (`FROM ${nom}`, `"FROM " + nom`). Quand le même
 *     corps écrit des noms de tables seuls (`["plant_molecules", …]`), ils
 *     sont pris pour la liste parcourue ; sinon rien n'est rapproché. Chaque
 *     cas est affiché à la fin, avec son fichier, sa ligne et les noms pris ;
 *   - une table Drizzle passée en argument à une fonction qui l'écrit
 *     (`vider(table)`, puis `db.delete(t)` dans `vider`), ou rangée dans une
 *     variable `let` : elle compte comme lue. Une constante locale
 *     (`const t = table`) est suivie ;
 *   - une table lue à travers une vue SQL ;
 *   - une fonction appelée par un nom calculé (`handlers[type]()`), ou reçue
 *     en argument.
 * Et ce qu'elle voit en trop : une fonction nommée dans un corps compte, même
 * si elle n'est appelée que dans une branche jamais prise ; une constante
 * de module nommée dans un corps compte tout entière.
 *
 * La base n'est que lue (information_schema et SELECT COUNT(*)). L'outil
 * refuse une base dont le nom ne finit pas par `_test`, et ne fait aucun
 * appel réseau.
 */
import fs from "node:fs";
import path from "node:path";
import ts from "typescript";
import type { RowDataPacket } from "mysql2";
import { createAppPool } from "../server/db/mysqlPool";
import { allProcedures, NETWORK_CUT } from "../server/test-support/appel-procedures";
import { callersByProcedure, readClientCalls } from "../server/test-support/appels-client";

const ROOT = path.resolve(import.meta.dirname, "..");
const SERVER = path.join(ROOT, "server");
const SCHEMA_MODULES = path.join(ROOT, "drizzle", "schema-modules");
const TARGET = path.join(ROOT, "docs", "bibliographie", "inventaire-tables.tsv");
const APPELS = path.join(ROOT, "docs", "bibliographie", "appels-sortants.tsv");

// ── Le périmètre ─────────────────────────────────────────────────────────────

type Statut = "retenue" | "à part" | "écartée";

/**
 * Les tables de l'inventaire, par famille. « à part » : un lien entre deux
 * entités qui porte une source en texte, sans clé vers un article.
 * « écartée » : bibliographique par le nom seulement.
 */
const TABLES: { famille: string; statut: Statut; tables: string[] }[] = [
  {
    famille: "articles",
    statut: "retenue",
    tables: [
      "bibliography_entries",
      "v3_references",
      "bibliography_sources",
      "bibliographie",
      "research_publications",
      "olfaction_memory_sources",
      "source_article_nez",
      "research_sources",
    ],
  },
  {
    famille: "liens article-entité",
    statut: "retenue",
    tables: [
      "bibliography_entity_links",
      "reference_entity_links",
      "bibliography_axis_links",
      "axis_reference_links",
      "axis_source_nez",
      "genomic_molecule_links",
      "genomic_plant_links",
      "publication_molecule_links",
      "publication_molecules",
      "publication_methods",
      "publication_extraction_methods",
      "publication_transformations",
      "evidence_bibliography_links",
      "olfaction_memory_article_sources",
      "research_entry_sources",
    ],
  },
  {
    famille: "extraits et énoncés",
    statut: "retenue",
    tables: ["research_claims", "molecule_evidence", "reference_notes"],
  },
  {
    famille: "citations entre articles",
    statut: "retenue",
    tables: ["reference_citations", "bibliography_cross_citations"],
  },
  {
    famille: "auteurs",
    statut: "retenue",
    tables: ["bibliography_authors", "bibliography_author_links", "researchers", "publication_researchers"],
  },
  {
    famille: "étiquettes",
    statut: "retenue",
    tables: ["reference_tags", "v3_reference_tag_links"],
  },
  {
    famille: "liens avec source",
    statut: "à part",
    tables: [
      "plant_molecules",
      "molecule_plant_sources",
      "variety_molecules",
      "tps_gene_molecules",
      "ghost_variety_molecule_links",
      "ghost_variety_plant_links",
      "descriptor_molecule_links",
      "descriptor_plant_links",
    ],
  },
  {
    famille: "contenus et contributions qui citent",
    statut: "à part",
    tables: [
      "olfaction_memory",
      "research_entries",
      "molecule_contributions",
      "plant_contributions",
      "recipe_contributions",
      "terroir_contributions",
      "olfactory_term_pilot_proposals",
      "pyrfume_datasets",
    ],
  },
  {
    famille: "sans article",
    statut: "écartée",
    tables: ["citations", "recettes_formules_reference", "material_sources", "olfaction_memory_article_concepts"],
  },
];

/**
 * Colonnes qui signalent une table bibliographique. Une table de la base qui
 * en porte une et ne figure pas dans TABLES est affichée à la fin : à ranger.
 */
const COLONNES_SIGNAL = /^(doi|pmid|pmcid|pmc_id|openalex_id|arxiv_id|.*_doi|bibliography_ids?|bibliography_entry_id|v3_reference_id|reference_id|publication_id|citation|citation_text|citation_context|source_url|bibliography_refs)$/i;

/** Tables qui portent une de ces colonnes sans être bibliographiques, et pourquoi. */
const SIGNAL_SANS_SUITE: Record<string, string> = {
  api_enrichments: "source_url : adresse d'une fiche GBIF, POWO, NCBI, Wikidata ou ITIS, pas d'un article",
  data_quality_remediation_cases: "source_url : adresse de la page où l'anomalie a été vue",
  ifra_restrictions: "source_url : adresse de la norme IFRA",
  pyrfume_ifra_restrictions: "source_url : adresse du jeu de données Pyrfume",
  pyrfume_olfactory_descriptors: "source_url : adresse du jeu de données Pyrfume",
  variety_historical_records: "source_url : adresse d'une archive, pas d'un article",
  variety_images: "source_url : adresse de l'image",
};

// ── Les colonnes utiles au rapprochement ─────────────────────────────────────

const ROLES_DE_COLONNE: { role: string; motif: RegExp }[] = [
  {
    role: "identifiants",
    motif: /^(doi|pmid|pmcid|pmc_id|openalex_id|arxiv_id|isbn|issn|wikidata_qid|orcid|entry_key|ref_code|claimId|sourceId|target_doi|source_doi|bib_doi|url|pdf_url|file_url|source_url|bib_url)$/,
  },
  {
    role: "notice",
    motif: /^(title|titre|authors?|auteur|lead_author|full_name|first_name|last_name|year|annee|publication_year|publication_date|published_at|journal|container_title|booktitle|publisher|editeur|abstract|entry_type|source_type|type|reference|reference_title|target_title|target_authors|target_year|target_journal|source_title|source_authors|source_year|bib_authors|bib_journal|name|display_name)$/,
  },
  {
    role: "cles",
    motif: /(_id|_ids|Id)$|^(entity_type|entity_name|genomic_axis|axis_primary_code|axes_secondary|relevant_axes|from_type|to_type)$/,
  },
  {
    role: "type_de_lien",
    motif: /^(link_type|relation_type|relationship_type|relevance|citation_type|study_type|note_type|role|match_method|claimType|marker_type|edge_type|evidence_type|source_type_link|is_primary|is_key_finding|is_main_source|is_primary_source|is_signature)$/,
  },
  {
    role: "texte",
    motif: /^(excerpt|quotes?|context|citation_context|claim|claim_summary|evidence|evidence_notes|evidence_source|notes|user_notes|annotation|content|idee_cle|key_findings|citation|citation_text|citation_apa|citation_bibtex|page_numbers?|page_reference|refs|source|source_reference|references|bibliography_refs|english_gloss_source|raw_source)$/,
  },
  {
    role: "poids",
    motif: /^(relevance_score|confidence|confidence_level|match_score|weight|verified|is_verified|quality|status|statut|read_status|importance|display_weight|is_highlighted|is_resolved|cited_by_count)$/,
  },
  {
    role: "dates_et_auteur",
    motif: /^(created_at|createdAt|updated_at|updatedAt|imported_at|fetched_at|verified_at|deprecated_at|access_date|created_by|added_by|verified_by)$/,
  },
];

const COLUMNS = [
  "famille",
  "table",
  "statut",
  "export_drizzle",
  "lignes",
  ...ROLES_DE_COLONNE.map(r => r.role),
  "cles_etrangeres",
  "cles_uniques",
  "lit",
  "ecrit",
  "hors_procedure",
  "pages_publiques",
  "pages_admin",
] as const;

// ── Les services bibliographiques ────────────────────────────────────────────

/** Un service se reconnaît à l'hôte et au début du chemin de l'adresse appelée. */
const SERVICES: { nom: string; motif: RegExp }[] = [
  { nom: "OpenAlex", motif: /^api\.openalex\.org(\/|$)/ },
  { nom: "Europe PMC", motif: /^(?:www\.)?europepmc\.org(\/|$)|^www\.ebi\.ac\.uk\/europepmc(\/|$)/ },
  { nom: "Semantic Scholar", motif: /^(?:[a-z0-9-]+\.)*semanticscholar\.org(\/|$)/ },
  { nom: "Crossref", motif: /^api\.crossref\.org(\/|$)/ },
  // PubChem (pubchem.ncbi.nlm.nih.gov) n'est pas demandé : il reste hors liste.
  { nom: "PubMed / NCBI", motif: /^(?!pubchem\.)(?:[a-z0-9-]+\.)*ncbi\.nlm\.nih\.gov(\/|$)/ },
  { nom: "Wikidata", motif: /^(?:[a-z0-9-]+\.)*wikidata\.org(\/|$)/ },
];
/** Une chaîne qui nomme un de ces services, appel ou non : pour le contrôle. */
const SERVICE_ECRIT = /api\.openalex\.org|europepmc|semanticscholar\.org|api\.crossref\.org|(?<!pubchem\.)ncbi\.nlm\.nih\.gov|wikidata\.org/i;
/** Une adresse rendue à la page pour qu'on la suive : pas un appel. */
const LIEN_RENDU =
  /wikidata\.org\/(?:wiki|entity)\/|pubmed\.ncbi\.nlm\.nih\.gov\/|ncbi\.nlm\.nih\.gov\/(?:pmc|Taxonomy|taxonomy|pubmed|nuccore)|europepmc\.org\/(?:article|abstract)|semanticscholar\.org\/paper/i;
/** Paramètres d'adresse gardés quand leur valeur est écrite : ils disent ce qui est appelé. */
const PARAMETRES_GARDES = new Set(["action", "db"]);

const COLONNES_APPELS = ["service", "fichier", "procedure", "acces", "type", "adresse", "par", "cache", "pages_publiques", "pages_admin"] as const;

/** Hôte et chemin d'une adresse lue, sans valeur : « eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?db=pubmed ». */
function adresseDe(texte: string): { hote: string; adresse: string } | undefined {
  const match = /^https?:\/\/([A-Za-z0-9.-]+)(\/[^?#]*)?(?:\?([^#]*))?/.exec(texte.trim());
  if (!match) return undefined;
  const hote = match[1].toLowerCase();
  const chemin = (match[2] ?? "").replace(/\/+$/, "");
  const gardes = (match[3] ?? "")
    .split("&")
    .filter(pair => {
      const [name, value] = pair.split("=");
      return PARAMETRES_GARDES.has(name) && !!value && /^[A-Za-z0-9_.-]+$/.test(value);
    })
    .sort();
  return { hote, adresse: hote + chemin + (gardes.length ? `?${gardes.join("&")}` : "") };
}

// ── Lecture statique du serveur ──────────────────────────────────────────────

type Verbe = "SELECT" | "INSERT" | "UPDATE" | "DELETE" | "DDL";
type Acces = { table: string; verbe: Verbe; fichier: string; ligne: number };
type Dynamique = { verbe: Verbe; fichier: string; ligne: number; noms: string[] };
type Faits = { acces: Acces[]; references: ts.Node[]; dynamiques: Dynamique[] };

type Site = { fichier: string; ligne: number };
/** Une adresse en cours de lecture, et l'endroit où son hôte est écrit. */
type Texte = { texte: string; site?: Site };
/** Une adresse passée à `fetch` : où elle est écrite, d'où part l'appel, par quelles aides, sous quels caches. */
type Sortie = { texte: string; site?: Site; depart: Site; par: string[]; caches: string[] };
type Fonction = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;
const VALEUR = "{…}";
const MAX_VARIANTES = 6;
const CACHE_OPENALEX = "mémoire du client OpenAlex";

const VERBES_DRIZZLE_ECRITURE: Record<string, Verbe> = { insert: "INSERT", update: "UPDATE", delete: "DELETE" };
const INCONNUE = "§";
const NOM_SQL = "`?([A-Za-z_][A-Za-z0-9_]*|§)`?";
const MOTS_APRES_TABLE = "WHERE|JOIN|LEFT|RIGHT|INNER|OUTER|CROSS|NATURAL|STRAIGHT_JOIN|ON|USING|GROUP|ORDER|LIMIT|UNION|HAVING|SET|VALUES|FOR|AS";

function listFiles(dir: string, keep: (name: string, full: string) => boolean): string[] {
  const found: string[] = [];
  const visit = (current: string) => {
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== "node_modules") visit(full);
      } else if (keep(entry.name, full)) found.push(full);
    }
  };
  visit(dir);
  return found.sort();
}

/** Fichiers du serveur lus : tout `server/`, sauf les tests et leurs outils. */
function serverFiles(): string[] {
  const testSupport = path.join(SERVER, "test-support") + path.sep;
  return listFiles(
    SERVER,
    (name, full) =>
      /\.tsx?$/.test(name) && !/\.(test|spec)\.tsx?$/.test(name) && !name.endsWith(".d.ts") && !full.startsWith(testSupport)
  );
}

function unwrap(node: ts.Expression): ts.Expression {
  let current = node;
  while (
    ts.isParenthesizedExpression(current) ||
    ts.isAsExpression(current) ||
    ts.isNonNullExpression(current) ||
    ts.isSatisfiesExpression(current) ||
    ts.isTypeAssertionExpression(current)
  ) {
    current = current.expression;
  }
  return current;
}

/** Vrai si l'identifiant désigne une valeur, et non le nom d'une déclaration ou d'une propriété. */
function isReference(node: ts.Identifier): boolean {
  const p = node.parent;
  if (ts.isPropertyAccessExpression(p) && p.name === node) return false;
  if (ts.isQualifiedName(p)) return false;
  if (
    (ts.isPropertyAssignment(p) ||
      ts.isMethodDeclaration(p) ||
      ts.isPropertyDeclaration(p) ||
      ts.isGetAccessorDeclaration(p) ||
      ts.isSetAccessorDeclaration(p) ||
      ts.isEnumMember(p) ||
      ts.isVariableDeclaration(p) ||
      ts.isParameter(p) ||
      ts.isFunctionDeclaration(p) ||
      ts.isFunctionExpression(p) ||
      ts.isClassDeclaration(p) ||
      ts.isClassExpression(p) ||
      ts.isEnumDeclaration(p) ||
      ts.isModuleDeclaration(p)) &&
    p.name === node
  ) {
    return false;
  }
  if (ts.isBindingElement(p)) return p.initializer === node;
  if (ts.isImportSpecifier(p) || ts.isImportClause(p) || ts.isNamespaceImport(p) || ts.isExportSpecifier(p)) return false;
  if (ts.isLabeledStatement(p) || ts.isBreakOrContinueStatement(p) || ts.isMetaProperty(p)) return false;
  if (ts.isJsxAttribute(p)) return false;
  return true;
}

type Lecture = {
  /** Nom complet de la procédure → expression qui la déclare. */
  procedures: Map<string, ts.Node>;
  /** Ce que la lecture de l'arbre des routeurs n'a pas su dérouler. */
  nonDeroules: string[];
  faitsDe(node: ts.Node): Faits;
  libelle(node: ts.Node): string;
  /** Déclarations de premier niveau du serveur, hors corps de procédure. */
  declarations: ts.Node[];
  /** Table → fichiers du serveur qui écrivent son nom (chaîne, ou identifiant de l'export Drizzle). */
  mentions(tables: Set<string>): Map<string, Set<string>>;
  /** Export Drizzle → nom SQL. */
  exportsDrizzle: Map<string, string>;
  /** Les adresses qu'un corps passe à `fetch`, lui-même ou par les fonctions qu'il appelle. */
  sortiesDe(node: ts.Node): Sortie[];
  fonctionsNommees(): ts.Node[];
  adressesEcrites(motif: RegExp): { site: Site; texte: string }[];
};

function readServer(knownTables: Set<string>): Lecture {
  const config = ts.readConfigFile(path.join(ROOT, "tsconfig.json"), ts.sys.readFile);
  const parsed = ts.parseJsonConfigFileContent(config.config, ts.sys, ROOT);
  const options: ts.CompilerOptions = {
    ...parsed.options,
    noEmit: true,
    incremental: false,
    tsBuildInfoFile: undefined,
    types: [],
  };
  const files = serverFiles();
  const program = ts.createProgram({ rootNames: [...files, path.join(ROOT, "drizzle", "schema.ts")], options });
  const checker = program.getTypeChecker();
  const relative = (file: ts.SourceFile) => path.relative(ROOT, file.fileName);
  const lineOf = (node: ts.Node) => {
    const file = node.getSourceFile();
    return file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;
  };
  const inRepo = (file: ts.SourceFile) => file.fileName.startsWith(ROOT + path.sep) && !file.fileName.includes(`${path.sep}node_modules${path.sep}`);

  // ── Tables Drizzle : déclaration → nom SQL ────────────────────────────────
  const tableOfDeclaration = new Map<ts.Node, string>();
  const exportsDrizzle = new Map<string, string>();
  for (const file of program.getSourceFiles()) {
    if (!file.fileName.startsWith(SCHEMA_MODULES + path.sep)) continue;
    for (const statement of file.statements) {
      if (!ts.isVariableStatement(statement)) continue;
      for (const declaration of statement.declarationList.declarations) {
        const init = declaration.initializer;
        if (!init || !ts.isCallExpression(init) || !ts.isIdentifier(init.expression) || init.expression.text !== "mysqlTable") continue;
        const first = init.arguments[0];
        if (!first || !ts.isStringLiteralLike(first) || !ts.isIdentifier(declaration.name)) continue;
        tableOfDeclaration.set(declaration, first.text);
        exportsDrizzle.set(declaration.name.text, first.text);
      }
    }
  }

  // ── Résolution d'un nom ───────────────────────────────────────────────────
  const isTopLevel = (declaration: ts.Node): boolean => {
    if (ts.isFunctionDeclaration(declaration) || ts.isClassDeclaration(declaration)) return ts.isSourceFile(declaration.parent);
    if (ts.isVariableDeclaration(declaration)) {
      const statement = declaration.parent.parent;
      return ts.isVariableStatement(statement) && ts.isSourceFile(statement.parent);
    }
    return false;
  };
  const dealias = (symbol: ts.Symbol): ts.Symbol => (symbol.flags & ts.SymbolFlags.Alias ? checker.getAliasedSymbol(symbol) : symbol);
  const isModule = (symbol: ts.Symbol) => (symbol.flags & (ts.SymbolFlags.ValueModule | ts.SymbolFlags.NamespaceModule)) !== 0;
  const exportOf = (module: ts.Symbol, name: string): ts.Symbol | undefined => {
    const found = checker.getExportsOfModule(module).find(candidate => candidate.name === name);
    return found && dealias(found);
  };
  /**
   * Module désigné par une expression : `await import("…")`, ou le nom d'un
   * import d'espace de noms (`import * as schema`).
   */
  const moduleOf = (expression: ts.Expression | undefined): ts.Symbol | undefined => {
    if (!expression) return undefined;
    let current = unwrap(expression);
    if (ts.isIdentifier(current)) {
      const symbol = checker.getSymbolAtLocation(current);
      const target = symbol && dealias(symbol);
      return target && isModule(target) ? target : undefined;
    }
    if (ts.isAwaitExpression(current)) current = unwrap(current.expression);
    if (!ts.isCallExpression(current) || current.expression.kind !== ts.SyntaxKind.ImportKeyword) return undefined;
    const argument = current.arguments[0];
    if (!argument || !ts.isStringLiteralLike(argument)) return undefined;
    const resolved = ts.resolveModuleName(argument.text, current.getSourceFile().fileName, options, ts.sys).resolvedModule;
    const file = resolved && program.getSourceFile(resolved.resolvedFileName);
    return file && checker.getSymbolAtLocation(file);
  };

  /**
   * Ce que désigne un identifiant : le symbole, et l'expression entière qui
   * le porte (`schema.table`, `db.fonction` pour un import d'espace de noms).
   */
  const resolve = (node: ts.Identifier): { symbol: ts.Symbol; expression: ts.Expression } | undefined => {
    const parent = node.parent;
    const local = ts.isShorthandPropertyAssignment(parent)
      ? checker.getShorthandAssignmentValueSymbol(parent)
      : checker.getSymbolAtLocation(node);
    if (!local) return undefined;
    const member = ts.isPropertyAccessExpression(parent) && parent.expression === node ? parent : undefined;

    // `const { a } = schema`, `const { a } = await import("x")` : `a` est un export du module.
    const declaration = local.declarations?.[0];
    if (declaration && ts.isBindingElement(declaration) && ts.isObjectBindingPattern(declaration.parent)) {
      const holder = declaration.parent.parent;
      const module = ts.isVariableDeclaration(holder) ? moduleOf(holder.initializer) : undefined;
      if (module) {
        const exported = declaration.propertyName ?? declaration.name;
        const symbol = ts.isIdentifier(exported) ? exportOf(module, exported.text) : undefined;
        return symbol && { symbol, expression: node };
      }
    }
    // `const m = await import("x")` puis `m.a`.
    if (declaration && ts.isVariableDeclaration(declaration) && member && declaration.initializer && !ts.isIdentifier(unwrap(declaration.initializer))) {
      const module = moduleOf(declaration.initializer);
      if (module) {
        const symbol = exportOf(module, member.name.text);
        return symbol && { symbol, expression: member };
      }
    }

    const target = dealias(local);
    if (isModule(target)) {
      if (!member) return undefined;
      const symbol = exportOf(target, member.name.text);
      return symbol && { symbol, expression: member };
    }
    return { symbol: target, expression: node };
  };

  /** Table Drizzle d'un symbole : la table elle-même, ou une constante qui la désigne (`const t = table`). */
  const tableOfSymbol = (symbol: ts.Symbol, depth = 0): string | undefined => {
    for (const declaration of symbol.declarations ?? []) {
      const table = tableOfDeclaration.get(declaration);
      if (table) return table;
      if (depth < 3 && ts.isVariableDeclaration(declaration) && declaration.initializer && ts.isVariableDeclarationList(declaration.parent) && declaration.parent.flags & ts.NodeFlags.Const) {
        const aliased = tableOfExpression(declaration.initializer, depth + 1);
        if (aliased) return aliased;
      }
    }
    return undefined;
  };

  /** Table Drizzle désignée par une expression (`table`, `schema.table`), s'il y en a une. */
  function tableOfExpression(expression: ts.Expression, depth = 0): string | undefined {
    const current = unwrap(expression);
    const head = ts.isIdentifier(current)
      ? current
      : ts.isPropertyAccessExpression(current) && ts.isIdentifier(current.expression)
        ? current.expression
        : undefined;
    if (!head) return undefined;
    const resolved = resolve(head);
    if (!resolved || resolved.expression !== current) return undefined;
    return tableOfSymbol(resolved.symbol, depth);
  }

  // ── Chaînes SQL ───────────────────────────────────────────────────────────
  const scanSql = (text: string, at: ts.Node, facts: Faits) => {
    if (!/\b(from|join|into|update|table)\b/i.test(text)) return;
    const fichier = relative(at.getSourceFile());
    const ligne = lineOf(at);
    const note = (name: string, verbe: Verbe) => {
      if (name === INCONNUE) facts.dynamiques.push({ verbe, fichier, ligne, noms: [] });
      else if (knownTables.has(name)) facts.acces.push({ table: name, verbe, fichier, ligne });
    };
    let sql = text
      .replace(/\s+/g, " ")
      .replace(/\bON DUPLICATE KEY UPDATE\b/gi, "ON DUPLICATE KEY")
      .replace(/\bFOR UPDATE\b/gi, "FOR");
    const writes: [RegExp, Verbe][] = [
      [new RegExp(`\\b(?:INSERT|REPLACE)\\s+(?:IGNORE\\s+)?INTO\\s+${NOM_SQL}`, "gi"), "INSERT"],
      [new RegExp(`\\bDELETE\\s+FROM\\s+${NOM_SQL}`, "gi"), "DELETE"],
      [new RegExp(`\\bTRUNCATE\\s+(?:TABLE\\s+)?${NOM_SQL}`, "gi"), "DELETE"],
      [new RegExp(`\\bUPDATE\\s+(?:IGNORE\\s+)?${NOM_SQL}(?:\\s+(?:AS\\s+)?[A-Za-z_]\\w*)?\\s+(?:SET|JOIN|INNER|LEFT)\\b`, "gi"), "UPDATE"],
      [new RegExp(`\\b(?:ALTER|DROP|CREATE)\\s+TABLE\\s+(?:IF\\s+(?:NOT\\s+)?EXISTS\\s+)?${NOM_SQL}`, "gi"), "DDL"],
    ];
    for (const [pattern, verbe] of writes) {
      sql = sql.replace(pattern, (_match, name: string) => {
        note(name, verbe);
        return " ";
      });
    }
    // `FROM a, b alias, c` : chaque nom de la liste compte.
    const reads = new RegExp(`\\b(?:FROM|JOIN)\\s+${NOM_SQL}`, "gi");
    const next = new RegExp(`^(?:\\s+(?:AS\\s+)?(?!(?:${MOTS_APRES_TABLE})\\b)[A-Za-z_]\\w*)?\\s*,\\s*${NOM_SQL}`, "i");
    for (let match = reads.exec(sql); match; match = reads.exec(sql)) {
      note(match[1], "SELECT");
      let rest = sql.slice(match.index + match[0].length);
      for (let more = next.exec(rest); more; more = next.exec(rest)) {
        note(more[1], "SELECT");
        rest = rest.slice(more[0].length);
      }
    }
  };

  // ── Faits d'un corps : accès aux tables, déclarations nommées ─────────────
  const procedureNodes = new Set<ts.Node>();
  const memo = new Map<ts.Node, Faits>();
  const faitsDe = (root: ts.Node): Faits => {
    const known = memo.get(root);
    if (known) return known;
    const facts: Faits = { acces: [], references: [], dynamiques: [] };
    memo.set(root, facts);
    const file = root.getSourceFile();
    const fichier = relative(file);
    const references = new Set<ts.Node>();
    /** Chaînes qui sont exactement un nom de table : `["plant_molecules", "genomic_plant_links"]`. */
    const exactNames: { table: string; ligne: number }[] = [];

    const visit = (node: ts.Node) => {
      // Le corps d'une procédure n'appartient qu'à elle.
      if (node !== root && procedureNodes.has(node)) return;
      if (ts.isTypeNode(node)) return;
      if (ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) {
        if (knownTables.has(node.text)) exactNames.push({ table: node.text, ligne: lineOf(node) });
        else scanSql(node.text, node, facts);
        return;
      }
      if (ts.isTemplateExpression(node)) {
        let text = node.head.text;
        for (const span of node.templateSpans) {
          const expression = unwrap(span.expression);
          const table = tableOfExpression(expression);
          const column = !table && ts.isPropertyAccessExpression(expression) ? tableOfExpression(expression.expression) : undefined;
          text += (table ?? (column ? `${column}.${(expression as ts.PropertyAccessExpression).name.text}` : INCONNUE)) + span.literal.text;
        }
        scanSql(text, node, facts);
      }
      if (ts.isIdentifier(node) && isReference(node)) {
        const resolved = resolve(node);
        if (resolved) {
          const table = tableOfSymbol(resolved.symbol);
          if (table) {
            const holder = resolved.expression.parent;
            const call = ts.isCallExpression(holder) && holder.arguments[0] === resolved.expression && ts.isPropertyAccessExpression(holder.expression) ? holder.expression.name.text : undefined;
            const isColumn = (ts.isPropertyAccessExpression(holder) || ts.isElementAccessExpression(holder)) && holder.expression === resolved.expression;
            // Dans une chaîne SQL : déjà lue avec elle. Suivie d'un point : une colonne.
            if (!ts.isTemplateSpan(holder) && !isColumn) {
              // `.insert(t)`, `.update(t)`, `.delete(t)` : une écriture. Tout le reste
              // (`.from(t)`, une jointure, `alias(t)`, la table passée en argument) : une lecture.
              const verbe = (call && VERBES_DRIZZLE_ECRITURE[call]) || "SELECT";
              facts.acces.push({ table, verbe, fichier, ligne: lineOf(node) });
            }
          } else {
            for (const declaration of resolved.symbol.declarations ?? []) {
              if (!inRepo(declaration.getSourceFile()) || !isTopLevel(declaration)) continue;
              if (declaration === root) continue;
              // Une déclaration qui contient ce corps : le routeur de la procédure.
              if (root.pos >= declaration.pos && root.end <= declaration.end && root.getSourceFile() === declaration.getSourceFile()) continue;
              references.add(declaration);
            }
          }
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(root);
    facts.references = [...references];
    // Nom de table calculé (`DELETE FROM ${nom}`) : les noms de tables écrits
    // seuls dans le même corps sont ceux de la liste parcourue.
    for (const dynamique of facts.dynamiques) {
      for (const { table, ligne } of exactNames) {
        if (!dynamique.noms.includes(table)) dynamique.noms.push(table);
        facts.acces.push({ table, verbe: dynamique.verbe, fichier, ligne });
      }
    }
    return facts;
  };

  // ── Appels sortants ───────────────────────────────────────────────────────
  //
  // Une adresse se lit comme un texte : les morceaux écrits, « {…} » pour une
  // valeur, « ⟦i⟧ » pour le paramètre i de la fonction en cours de lecture.
  // Le résumé d'une fonction est la liste des adresses qu'elle passe à `fetch`,
  // elle-même ou par les fonctions qu'elle appelle ; à chaque appel, les
  // paramètres sont remplacés par ce que l'appelant écrit.
  const siteOf = (node: ts.Node): Site => ({ fichier: relative(node.getSourceFile()), ligne: lineOf(node) });
  const inconnu = (): Texte[] => [{ texte: VALEUR }];
  const tidy = (texte: string) => texte.replace(/(?:\{…\})+/g, VALEUR);
  const literal = (text: string, at: ts.Node): Texte => ({ texte: text, site: text.includes("://") ? siteOf(at) : undefined });
  const union = (...lists: Texte[][]): Texte[] => {
    const out: Texte[] = [];
    for (const list of lists) {
      for (const item of list) {
        if (out.length < MAX_VARIANTES && !out.some(known => known.texte === item.texte)) out.push(item);
      }
    }
    return out;
  };
  const product = (a: Texte[], b: Texte[]): Texte[] => {
    const out: Texte[] = [];
    for (const x of a) {
      for (const y of b) out.push({ texte: tidy(x.texte + y.texte), site: x.site ?? y.site });
    }
    return union(out);
  };

  const isFonction = (node: ts.Node): node is Fonction =>
    (ts.isFunctionDeclaration(node) || ts.isFunctionExpression(node) || ts.isArrowFunction(node) || ts.isMethodDeclaration(node)) && !!node.body;
  const isChoice = (node: ts.Node): node is ts.BinaryExpression =>
    ts.isBinaryExpression(node) &&
    (node.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || node.operatorToken.kind === ts.SyntaxKind.BarBarToken);
  const fonctionOfExpression = (expression: ts.Expression, depth = 0): Fonction | undefined => {
    const current = unwrap(expression);
    if (isFonction(current)) return current;
    if (depth > 3) return undefined;
    if (isChoice(current)) return fonctionOfExpression(current.right, depth + 1) ?? fonctionOfExpression(current.left, depth + 1);
    if (ts.isConditionalExpression(current)) return fonctionOfExpression(current.whenTrue, depth + 1) ?? fonctionOfExpression(current.whenFalse, depth + 1);
    return undefined;
  };
  const fonctionOfSymbol = (symbol: ts.Symbol, depth = 0): Fonction | undefined => {
    for (const declaration of symbol.declarations ?? []) {
      if (!inRepo(declaration.getSourceFile())) continue;
      if (isFonction(declaration)) return declaration;
      if ((ts.isVariableDeclaration(declaration) || ts.isPropertyAssignment(declaration) || ts.isPropertyDeclaration(declaration)) && declaration.initializer) {
        const found = fonctionOfExpression(declaration.initializer);
        if (found) return found;
      }
      if (ts.isShorthandPropertyAssignment(declaration) && depth < 3) {
        const value = checker.getShorthandAssignmentValueSymbol(declaration);
        const found = value && fonctionOfSymbol(dealias(value), depth + 1);
        if (found) return found;
      }
    }
    return undefined;
  };
  /** Symbole d'une expression nommée : `f`, `module.f`, ou `objet.méthode` (par le type de l'objet). */
  const symbolOf = (expression: ts.Expression): ts.Symbol | undefined => {
    const current = unwrap(expression);
    if (ts.isIdentifier(current)) {
      const resolved = resolve(current);
      return resolved && resolved.expression === current ? resolved.symbol : undefined;
    }
    if (!ts.isPropertyAccessExpression(current)) return undefined;
    if (ts.isIdentifier(current.expression)) {
      const resolved = resolve(current.expression);
      if (resolved && resolved.expression === current) return resolved.symbol;
    }
    const symbol = checker.getSymbolAtLocation(current.name);
    return symbol && dealias(symbol);
  };
  const nomDe = (fn: Fonction): string => {
    if (fn.name && ts.isIdentifier(fn.name)) return fn.name.text;
    let holder: ts.Node = fn.parent;
    while (ts.isParenthesizedExpression(holder) || isChoice(holder) || ts.isConditionalExpression(holder)) holder = holder.parent;
    const named = holder as { name?: ts.Node };
    return named.name && ts.isIdentifier(named.name) ? named.name.text : `fonction de ${relative(fn.getSourceFile())}:${lineOf(fn)}`;
  };

  /** Remplace les paramètres d'un texte par ce que l'appelant écrit (ou par la valeur par défaut du paramètre). */
  const substitute = (texts: Texte[], fn: Fonction, args: readonly ts.Expression[], fonction: ts.Node | undefined, depth: number): Texte[] => {
    const out: Texte[][] = [];
    for (const text of texts) {
      const pieces = text.texte.split(/⟦(\d+)⟧/);
      let built: Texte[] = [{ texte: pieces[0], site: text.site }];
      for (let index = 1; index < pieces.length; index += 2) {
        const position = Number(pieces[index]);
        const argument = args[position];
        const fallback = fn.parameters[position]?.initializer;
        const value = argument ? evalTexte(argument, fonction, depth + 1) : fallback ? evalTexte(fallback, undefined, depth + 1) : inconnu();
        built = product(product(built, value), [{ texte: pieces[index + 1] }]);
      }
      out.push(built.map(item => ({ texte: item.texte, site: text.site ?? item.site })));
    }
    return union(...out);
  };

  const retours = new Map<Fonction, Texte[]>();
  /** Ce qu'une fonction rend, quand c'est un texte : `buildUrl(path)` rend « https://hôte⟦0⟧ ». */
  const retoursDe = (fn: Fonction): Texte[] => {
    const known = retours.get(fn);
    if (known) return known;
    retours.set(fn, inconnu());
    let out: Texte[] = [];
    if (!ts.isBlock(fn.body!)) out = evalTexte(fn.body as ts.Expression, fn);
    else {
      const visit = (node: ts.Node) => {
        if (node !== fn && (isFonction(node) || ts.isClassLike(node))) return;
        if (ts.isReturnStatement(node) && node.expression) out = union(out, evalTexte(node.expression, fn));
        ts.forEachChild(node, visit);
      };
      visit(fn.body!);
    }
    if (!out.length) out = inconnu();
    retours.set(fn, out);
    return out;
  };

  const texteOfSymbol = (symbol: ts.Symbol, fonction: ts.Node | undefined, depth: number): Texte[] => {
    for (const declaration of symbol.declarations ?? []) {
      if (ts.isParameter(declaration)) {
        const index = declaration.parent.parameters.indexOf(declaration);
        return declaration.parent === fonction && ts.isIdentifier(declaration.name) ? [{ texte: `⟦${index}⟧` }] : inconnu();
      }
      if (!inRepo(declaration.getSourceFile())) continue;
      if (ts.isPropertyAssignment(declaration)) return evalTexte(declaration.initializer, fonction, depth);
      if (!ts.isVariableDeclaration(declaration)) continue;
      let out = declaration.initializer ? evalTexte(declaration.initializer, fonction, depth) : [];
      const list = declaration.parent;
      if (ts.isVariableDeclarationList(list) && !(list.flags & ts.NodeFlags.Const) && ts.isIdentifier(declaration.name)) {
        // `let url = …; url += …` : chaque affectation dans la fonction compte.
        const name = declaration.name.text;
        let scope: ts.Node = declaration;
        while (scope.parent && !isFonction(scope) && !ts.isSourceFile(scope)) scope = scope.parent;
        const visit = (node: ts.Node) => {
          if (ts.isBinaryExpression(node) && ts.isIdentifier(node.left) && node.left.text === name && checker.getSymbolAtLocation(node.left) === symbol) {
            const kind = node.operatorToken.kind;
            if (kind === ts.SyntaxKind.EqualsToken) out = union(out, evalTexte(node.right, fonction, depth + 1));
            if (kind === ts.SyntaxKind.PlusEqualsToken) out = union(out, product(out.length ? out : inconnu(), evalTexte(node.right, fonction, depth + 1)));
          }
          ts.forEachChild(node, visit);
        };
        visit(scope);
      }
      if (out.length) return out;
    }
    return inconnu();
  };

  const TEXTE_INCHANGE = new Set(["toString", "trim", "valueOf"]);
  function evalTexte(expression: ts.Expression, fonction: ts.Node | undefined, depth = 0): Texte[] {
    if (depth > 14) return inconnu();
    const current = unwrap(expression);
    const next = (inner: ts.Expression) => evalTexte(inner, fonction, depth + 1);
    if (ts.isAwaitExpression(current)) return next(current.expression);
    if (ts.isStringLiteral(current) || ts.isNoSubstitutionTemplateLiteral(current)) return [literal(current.text, current)];
    if (ts.isTemplateExpression(current)) {
      let out: Texte[] = [literal(current.head.text, current)];
      for (const span of current.templateSpans) out = product(product(out, next(span.expression)), [literal(span.literal.text, current)]);
      return out;
    }
    if (ts.isBinaryExpression(current)) {
      if (current.operatorToken.kind === ts.SyntaxKind.PlusToken) return product(next(current.left), next(current.right));
      if (isChoice(current)) return union(next(current.left), next(current.right));
      return inconnu();
    }
    if (ts.isConditionalExpression(current)) return union(next(current.whenTrue), next(current.whenFalse));
    if (ts.isNewExpression(current)) {
      // `new URL(adresse)`, `new URL(chemin, base)`, `new Request(adresse)`.
      const [first, second] = current.arguments ?? [];
      if (!first) return inconnu();
      return second ? product(next(second), next(first)) : next(first);
    }
    if (ts.isCallExpression(current)) {
      const callee = unwrap(current.expression);
      if (ts.isPropertyAccessExpression(callee) && TEXTE_INCHANGE.has(callee.name.text) && current.arguments.length === 0) return next(callee.expression);
      if (ts.isIdentifier(callee) && callee.text === "String" && current.arguments.length === 1) return next(current.arguments[0]);
      const symbol = symbolOf(callee);
      const fn = symbol && fonctionOfSymbol(symbol);
      return fn ? substitute(retoursDe(fn), fn, current.arguments, fonction, depth) : inconnu();
    }
    if (ts.isPropertyAccessExpression(current) && current.name.text === "href") return next(current.expression);
    if (ts.isIdentifier(current) || ts.isPropertyAccessExpression(current)) {
      const symbol = symbolOf(current);
      return symbol ? texteOfSymbol(symbol, fonction, depth + 1) : inconnu();
    }
    return inconnu();
  }

  /** `fetch(…)`, `globalThis.fetch(…)` : l'appel qui part. Une fonction du dépôt nommée `fetch` n'en est pas un. */
  const estFetch = (callee: ts.Expression): boolean => {
    if (ts.isIdentifier(callee)) {
      if (callee.text !== "fetch") return false;
      const symbol = checker.getSymbolAtLocation(callee);
      return !symbol || !(dealias(symbol).declarations ?? []).some(declaration => inRepo(declaration.getSourceFile()));
    }
    return (
      ts.isPropertyAccessExpression(callee) &&
      callee.name.text === "fetch" &&
      ts.isIdentifier(callee.expression) &&
      ["globalThis", "window", "self"].includes(callee.expression.text)
    );
  };

  /**
   * Une fonction qui a un nom se lit quand on l'appelle, pas quand on passe
   * devant sa déclaration. Une fonction sans nom (un rappel, le corps d'une
   * procédure, une option passée à un appel) se lit sur place.
   */
  const estNommee = (node: ts.Node): boolean => {
    if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node) || ts.isClassLike(node) || ts.isAccessor(node) || ts.isConstructorDeclaration(node)) return true;
    if (!ts.isArrowFunction(node) && !ts.isFunctionExpression(node)) return false;
    let holder: ts.Node = node.parent;
    while (ts.isParenthesizedExpression(holder) || isChoice(holder) || ts.isConditionalExpression(holder) || ts.isAsExpression(holder)) holder = holder.parent;
    if (ts.isVariableDeclaration(holder) || ts.isPropertyDeclaration(holder)) return true;
    if (!ts.isPropertyAssignment(holder)) return false;
    // Dans un objet rangé ou rendu, la méthode s'atteint par son nom ; dans un objet passé à un appel, elle se lit ici.
    let owner: ts.Node = holder.parent.parent;
    while (ts.isParenthesizedExpression(owner) || ts.isAsExpression(owner) || ts.isSatisfiesExpression(owner)) owner = owner.parent;
    return !(ts.isCallExpression(owner) || ts.isNewExpression(owner));
  };

  const CACHE_COMMUN = "`cache` de server/cache.ts";
  const marqueursConnus = new Map<Fonction, string[]>();
  /** Le cache que désigne un nom : une table en mémoire, une aide, ou rien. */
  const cacheOfIdentifier = (node: ts.Identifier, depth: number): string[] => {
    const resolved = resolve(node);
    if (!resolved) return [];
    for (const declaration of resolved.symbol.declarations ?? []) {
      const file = declaration.getSourceFile();
      if (!inRepo(file)) continue;
      const fichier = relative(file);
      if (fichier === "server/cacheMonitor.ts") return [];
      const name = (declaration as { name?: ts.Node }).name;
      const nom = name && ts.isIdentifier(name) ? name.text : node.text;
      if (!/cache/i.test(nom)) continue;
      const fn = fonctionOfSymbol(resolved.symbol);
      if (fichier === "server/cache.ts") return fn && /^invalidate/.test(nom) ? [] : [CACHE_COMMUN];
      if (fichier === "server/_core/openalex.ts") return [CACHE_OPENALEX];
      if (fn) {
        const inner = depth < 3 ? marqueursDe(fn, depth + 1) : [];
        return inner.length ? inner : [`\`${nom}\` (${fichier})`];
      }
      if (ts.isVariableDeclaration(declaration) && declaration.initializer) {
        const init = unwrap(declaration.initializer);
        if (ts.isNewExpression(init) || ts.isObjectLiteralExpression(init)) return [`mémoire \`${nom}\` (${fichier})`];
      }
    }
    return [];
  };
  /** Les caches nommés dans le corps d'une fonction, sans descendre dans les fonctions nommées qu'il contient. */
  function marqueursDe(root: Fonction | ts.Node, depth = 0): string[] {
    const known = isFonction(root) ? marqueursConnus.get(root) : undefined;
    if (known) return known;
    const found = new Set<string>();
    if (isFonction(root)) marqueursConnus.set(root, []);
    const visit = (node: ts.Node) => {
      if (node !== root && (procedureNodes.has(node) || estNommee(node))) return;
      if (ts.isTypeNode(node)) return;
      if (ts.isIdentifier(node) && isReference(node) && /cache/i.test(node.text)) for (const label of cacheOfIdentifier(node, depth)) found.add(label);
      if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
        for (const match of node.text.matchAll(/\b(?:FROM|INTO|UPDATE|JOIN)\s+`?(\w*cache\w*)`?/gi)) {
          if (knownTables.has(match[1])) found.add(`table \`${match[1]}\``);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(root);
    const out = [...found].sort();
    if (isFonction(root)) marqueursConnus.set(root, out);
    return out;
  }

  const resumes = new Map<ts.Node, Sortie[]>();
  const enCours = new Set<ts.Node>();
  /** Les adresses qu'un corps passe à `fetch`, lui-même ou par les fonctions qu'il appelle. */
  const sortiesDe = (root: ts.Node): Sortie[] => {
    const known = resumes.get(root);
    if (known) return known;
    if (enCours.has(root)) return [];
    enCours.add(root);
    const fonction = isFonction(root) ? root : undefined;
    const out = new Map<string, Sortie>();
    const add = (sortie: Sortie) => {
      const key = `${sortie.texte}\n${sortie.depart.fichier}:${sortie.depart.ligne}\n${sortie.par.join(">")}`;
      if (!out.has(key) && out.size < 400) out.set(key, sortie);
    };
    const inherit = (fn: Fonction, args: readonly ts.Expression[] | undefined) => {
      const name = nomDe(fn);
      for (const sortie of sortiesDe(fn)) {
        const texts = args
          ? substitute([{ texte: sortie.texte, site: sortie.site }], fn, args, fonction, 0)
          : [{ texte: tidy(sortie.texte.replace(/⟦\d+⟧/g, VALEUR)), site: sortie.site }];
        for (const text of texts) add({ texte: text.texte, site: text.site, depart: sortie.depart, par: [name, ...sortie.par], caches: sortie.caches });
      }
    };
    const visit = (node: ts.Node) => {
      if (node !== root && (procedureNodes.has(node) || estNommee(node))) return;
      if (ts.isTypeNode(node)) return;
      if (ts.isCallExpression(node)) {
        const callee = unwrap(node.expression);
        if (estFetch(callee)) {
          for (const text of node.arguments[0] ? evalTexte(node.arguments[0], fonction) : inconnu()) {
            add({ texte: text.texte, site: text.site, depart: siteOf(node), par: [], caches: [] });
          }
        } else {
          const symbol = symbolOf(callee);
          const fn = symbol && fonctionOfSymbol(symbol);
          if (fn && fn !== root) inherit(fn, node.arguments);
        }
      } else if (ts.isIdentifier(node) && isReference(node)) {
        // Une fonction passée par son nom (`liste.map(lire)`) : elle sera appelée, avec des valeurs qu'on ne lit pas.
        const holder = node.parent;
        if ((ts.isCallExpression(holder) || ts.isNewExpression(holder)) && holder.arguments?.includes(node)) {
          const resolved = resolve(node);
          const fn = resolved && resolved.expression === node ? fonctionOfSymbol(resolved.symbol) : undefined;
          if (fn && fn !== root) inherit(fn, undefined);
        }
      }
      ts.forEachChild(node, visit);
    };
    visit(root);
    const caches = marqueursDe(root);
    const result = [...out.values()].map(sortie => ({ ...sortie, caches: [...new Set([...sortie.caches, ...caches])].sort() }));
    enCours.delete(root);
    resumes.set(root, result);
    return result;
  };

  /** Fonctions nommées du serveur : pour relever ce qui part sans être atteint par une procédure. */
  const fonctionsNommees = (): Fonction[] => {
    const found: Fonction[] = [];
    for (const fileName of files) {
      const file = program.getSourceFile(fileName);
      if (!file) continue;
      const visit = (node: ts.Node) => {
        if (procedureNodes.has(node)) return;
        if (isFonction(node) && estNommee(node)) found.push(node);
        ts.forEachChild(node, visit);
      };
      visit(file);
    }
    return found;
  };

  /** Chaque endroit du serveur où une adresse est écrite dans une chaîne. */
  const adressesEcrites = (motif: RegExp): { site: Site; texte: string }[] => {
    const found: { site: Site; texte: string }[] = [];
    for (const fileName of files) {
      const file = program.getSourceFile(fileName);
      if (!file) continue;
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
        if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
          if (motif.test(node.text)) found.push({ site: siteOf(ts.isStringLiteralLike(node) ? node : node.parent.kind === ts.SyntaxKind.TemplateSpan ? node.parent.parent : node.parent), texte: node.text });
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
    }
    return found;
  };

  // ── Arbre des routeurs ────────────────────────────────────────────────────
  const procedures = new Map<string, ts.Node>();
  const nonDeroules: string[] = [];
  const PROCEDURE_ENDS = new Set(["query", "mutation", "subscription"]);
  const unroll = (expression: ts.Expression, prefix: string, depth = 0) => {
    const where = () => `${prefix || "(racine)"} : ${relative(expression.getSourceFile())}:${lineOf(expression)}`;
    if (depth > 20) return void nonDeroules.push(`${where()} (trop profond)`);
    const current = unwrap(expression);
    const join = (name: string) => (prefix ? `${prefix}.${name}` : name);
    const members = (literal: ts.ObjectLiteralExpression) => {
      for (const property of literal.properties) {
        if (ts.isPropertyAssignment(property)) {
          const name = ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name) ? property.name.text : undefined;
          if (name === undefined) nonDeroules.push(`${where()} (nom calculé)`);
          else unroll(property.initializer, join(name), depth + 1);
        } else if (ts.isShorthandPropertyAssignment(property)) {
          const symbol = checker.getShorthandAssignmentValueSymbol(property);
          const declaration = symbol && dealias(symbol).declarations?.[0];
          if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer) {
            unroll(declaration.initializer, join(property.name.text), depth + 1);
          } else nonDeroules.push(`${join(property.name.text)} : ${relative(property.getSourceFile())}:${lineOf(property)}`);
        } else if (ts.isSpreadAssignment(property)) {
          unroll(property.expression, prefix, depth + 1);
        } else nonDeroules.push(`${where()} (membre ${ts.SyntaxKind[property.kind]})`);
      }
    };
    if (ts.isObjectLiteralExpression(current)) return members(current);
    if (ts.isCallExpression(current)) {
      const callee = current.expression;
      if (ts.isPropertyAccessExpression(callee) && PROCEDURE_ENDS.has(callee.name.text)) {
        // Deux routeurs fusionnés qui déclarent le même nom : le serveur sert le dernier, à regarder.
        if (procedures.has(prefix)) return void nonDeroules.push(`${where()} (nom déclaré deux fois)`);
        procedures.set(prefix, current);
        procedureNodes.add(current);
        return;
      }
      const name = ts.isIdentifier(callee) ? callee.text : ts.isPropertyAccessExpression(callee) ? callee.name.text : "";
      if (name === "router") {
        const argument = current.arguments[0] && unwrap(current.arguments[0]);
        if (argument && ts.isObjectLiteralExpression(argument)) return members(argument);
        if (argument) return unroll(argument, prefix, depth + 1);
      }
      if (name === "mergeRouters") {
        for (const argument of current.arguments) unroll(argument, prefix, depth + 1);
        return;
      }
      return void nonDeroules.push(`${where()} (appel ${name || "?"})`);
    }
    if (ts.isIdentifier(current)) {
      const symbol = checker.getSymbolAtLocation(current);
      const declaration = symbol && dealias(symbol).declarations?.[0];
      if (declaration && ts.isVariableDeclaration(declaration) && declaration.initializer) {
        return unroll(declaration.initializer, prefix, depth + 1);
      }
    }
    nonDeroules.push(`${where()} (${ts.SyntaxKind[current.kind]})`);
  };
  const routers = program.getSourceFile(path.join(SERVER, "routers.ts"));
  const appRouter = routers?.statements
    .flatMap(statement => (ts.isVariableStatement(statement) ? [...statement.declarationList.declarations] : []))
    .find(declaration => ts.isIdentifier(declaration.name) && declaration.name.text === "appRouter");
  if (!appRouter?.initializer) throw new Error("appRouter introuvable dans server/routers.ts");
  unroll(appRouter.initializer, "");

  // ── Déclarations de premier niveau du serveur ─────────────────────────────
  const declarations: ts.Node[] = [];
  for (const fileName of files) {
    const file = program.getSourceFile(fileName);
    if (!file) continue;
    for (const statement of file.statements) {
      if (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement) || ts.isInterfaceDeclaration(statement) || ts.isTypeAliasDeclaration(statement)) continue;
      if (ts.isVariableStatement(statement)) declarations.push(...statement.declarationList.declarations);
      else declarations.push(statement);
    }
  }

  const libelle = (node: ts.Node): string => {
    const file = relative(node.getSourceFile());
    const named = node as { name?: ts.Node };
    const name = named.name && ts.isIdentifier(named.name) ? named.name.text : `ligne ${lineOf(node)}`;
    return `${file}:${name}`;
  };

  const mentions = (tables: Set<string>): Map<string, Set<string>> => {
    const found = new Map<string, Set<string>>();
    const add = (table: string, file: ts.SourceFile) => {
      if (!found.has(table)) found.set(table, new Set());
      found.get(table)!.add(relative(file));
    };
    const words = new RegExp(`\\b(${[...tables].join("|")})\\b`, "g");
    for (const fileName of files) {
      const file = program.getSourceFile(fileName);
      if (!file) continue;
      const visit = (node: ts.Node) => {
        if (ts.isImportDeclaration(node) || ts.isTypeNode(node)) return;
        if (ts.isIdentifier(node) && isReference(node)) {
          const table = exportsDrizzle.get(node.text);
          const isColumn = ts.isPropertyAccessExpression(node.parent) && node.parent.expression === node;
          if (table && tables.has(table) && !isColumn) add(table, file);
        } else if (ts.isStringLiteralLike(node) || ts.isTemplateHead(node) || ts.isTemplateMiddle(node) || ts.isTemplateTail(node)) {
          for (const match of node.text.matchAll(words)) add(match[1], file);
        }
        ts.forEachChild(node, visit);
      };
      visit(file);
    }
    return found;
  };

  return { procedures, nonDeroules, faitsDe, libelle, declarations, mentions, exportsDrizzle, sortiesDe, fonctionsNommees, adressesEcrites };
}

// ── Base de test ─────────────────────────────────────────────────────────────

type Colonne = { table: string; colonne: string };

async function readDatabase() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("DATABASE_URL n'est pas définie : l'inventaire demande la base de test.");
  const name = decodeURIComponent(new URL(url).pathname.replace(/^\//, ""));
  if (!name.endsWith("_test")) throw new Error(`Base « ${name} » refusée : l'inventaire ne lit qu'une base dont le nom finit par « _test ».`);
  const pool = createAppPool(url, 2);
  try {
    const [[current]] = await pool.query<RowDataPacket[]>("SELECT DATABASE() AS nom");
    if (!String(current.nom).endsWith("_test")) throw new Error(`Base « ${current.nom} » refusée.`);
    const [tables] = await pool.query<RowDataPacket[]>(
      "SELECT TABLE_NAME AS t, TABLE_TYPE AS genre FROM information_schema.TABLES WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME"
    );
    const [columns] = await pool.query<RowDataPacket[]>(
      "SELECT TABLE_NAME AS t, COLUMN_NAME AS c FROM information_schema.COLUMNS WHERE TABLE_SCHEMA = DATABASE() ORDER BY TABLE_NAME, ORDINAL_POSITION"
    );
    const [foreign] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME AS t, COLUMN_NAME AS c, REFERENCED_TABLE_NAME AS rt, REFERENCED_COLUMN_NAME AS rc
         FROM information_schema.KEY_COLUMN_USAGE
        WHERE TABLE_SCHEMA = DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL
        ORDER BY TABLE_NAME, COLUMN_NAME, REFERENCED_TABLE_NAME`
    );
    const [unique] = await pool.query<RowDataPacket[]>(
      `SELECT TABLE_NAME AS t, INDEX_NAME AS i, COLUMN_NAME AS c
         FROM information_schema.STATISTICS
        WHERE TABLE_SCHEMA = DATABASE() AND NON_UNIQUE = 0 AND INDEX_NAME <> 'PRIMARY'
        ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`
    );
    const count = async (table: string): Promise<number> => {
      const [[row]] = await pool.query<RowDataPacket[]>(`SELECT COUNT(*) AS n FROM \`${table}\``);
      return Number(row.n);
    };
    const wanted = TABLES.flatMap(group => group.tables);
    const existing = new Set(tables.map(row => String(row.t)));
    const missing = wanted.filter(table => !existing.has(table));
    if (missing.length) throw new Error(`Tables de l'inventaire absentes de la base : ${missing.join(", ")}`);
    const lignes = new Map<string, number>();
    for (const table of wanted) lignes.set(table, await count(table));
    return {
      tables: existing,
      colonnes: columns.map(row => ({ table: String(row.t), colonne: String(row.c) }) as Colonne),
      etrangeres: foreign.map(row => ({ table: String(row.t), texte: `${row.c}→${row.rt}.${row.rc}` })),
      uniques: unique.map(row => ({ table: String(row.t), index: String(row.i), colonne: String(row.c) })),
      lignes,
    };
  } finally {
    await pool.end();
  }
}

// ── Assemblage ───────────────────────────────────────────────────────────────

const ACCESS_LABEL = { admin: "admin", protected: "connexion" } as const;
const sorted = (values: Iterable<string>) => [...new Set(values)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

async function main() {
  // Aucun appel sortant : l'inventaire ne dépend d'aucun service externe.
  globalThis.fetch = (async () => {
    throw new Error(NETWORK_CUT);
  }) as typeof fetch;

  const pourquoi = process.argv.includes("--pourquoi") ? process.argv[process.argv.indexOf("--pourquoi") + 1] : undefined;
  const base = await readDatabase();
  const lecture = readServer(base.tables);
  const served = allProcedures();
  const servedNames = new Set(served.map(p => p.name));

  // L'arbre lu doit être celui que le serveur sert.
  const absentes = served.filter(p => !lecture.procedures.has(p.name)).map(p => p.name);
  const enTrop = [...lecture.procedures.keys()].filter(name => !servedNames.has(name));

  // ── Fermeture : ce que chaque procédure atteint ───────────────────────────
  const wanted = new Set(TABLES.flatMap(group => group.tables));
  type Trouvaille = { procedure: string; verbes: Set<Verbe>; chemins: Map<Verbe, string> };
  const parTable = new Map<string, Map<string, Trouvaille>>();
  const reached = new Set<ts.Node>();
  const dynamiques = new Map<string, { procedures: Set<string>; noms: string[] }>();
  for (const procedure of served) {
    const start = lecture.procedures.get(procedure.name);
    if (!start) continue;
    const parent = new Map<ts.Node, ts.Node | undefined>([[start, undefined]]);
    const queue = [start];
    for (let index = 0; index < queue.length; index++) {
      const node = queue[index];
      reached.add(node);
      const facts = lecture.faitsDe(node);
      for (const dynamique of facts.dynamiques) {
        const key = `${dynamique.fichier}:${dynamique.ligne} (${dynamique.verbe})`;
        if (!dynamiques.has(key)) dynamiques.set(key, { procedures: new Set(), noms: dynamique.noms });
        dynamiques.get(key)!.procedures.add(procedure.name);
      }
      for (const acces of facts.acces) {
        if (!wanted.has(acces.table)) continue;
        if (!parTable.has(acces.table)) parTable.set(acces.table, new Map());
        const found = parTable.get(acces.table)!;
        if (!found.has(procedure.name)) found.set(procedure.name, { procedure: procedure.name, verbes: new Set(), chemins: new Map() });
        const entry = found.get(procedure.name)!;
        entry.verbes.add(acces.verbe);
        if (!entry.chemins.has(acces.verbe)) {
          const chain: string[] = [];
          for (let step: ts.Node | undefined = node; step && step !== start; step = parent.get(step)) chain.unshift(lecture.libelle(step));
          entry.chemins.set(acces.verbe, [...chain, `${acces.fichier}:${acces.ligne}`].join(" → "));
        }
      }
      for (const next of facts.references) {
        if (!parent.has(next)) {
          parent.set(next, node);
          queue.push(next);
        }
      }
    }
  }

  // ── Code qui touche une table sans être atteint par une procédure ─────────
  const horsProcedure = new Map<string, Set<string>>();
  for (const declaration of lecture.declarations) {
    if (reached.has(declaration)) continue;
    for (const acces of lecture.faitsDe(declaration).acces) {
      if (!wanted.has(acces.table)) continue;
      if (!horsProcedure.has(acces.table)) horsProcedure.set(acces.table, new Set());
      horsProcedure.get(acces.table)!.add(`${lecture.libelle(declaration)} (${acces.verbe === "SELECT" ? "lit" : acces.verbe})`);
    }
  }

  const accessOf = new Map(served.map(p => [p.name, p.access ? ACCESS_LABEL[p.access] : "publique"]));

  if (process.argv.includes("--controle")) {
    const seen = new Map<string, Set<string>>();
    for (const node of [...lecture.procedures.values(), ...lecture.declarations]) {
      for (const acces of lecture.faitsDe(node).acces) {
        if (!seen.has(acces.table)) seen.set(acces.table, new Set());
        seen.get(acces.table)!.add(acces.fichier);
      }
    }
    let lignes = 0;
    for (const [table, fichiers] of [...lecture.mentions(wanted)].sort(([a], [b]) => (a < b ? -1 : 1))) {
      const manques = sorted([...fichiers].filter(fichier => !seen.get(table)?.has(fichier)));
      if (manques.length) console.log(`${table} : nommée sans accès relevé dans ${manques.join(", ")}`);
      lignes += manques.length;
    }
    console.log(lignes ? `${lignes} fichiers à regarder.` : "Chaque fichier qui nomme une table de l'inventaire y a un accès relevé.");
    process.exit(0);
  }

  if (pourquoi) {
    const found = parTable.get(pourquoi);
    if (!wanted.has(pourquoi)) throw new Error(`« ${pourquoi} » n'est pas une table de l'inventaire.`);
    for (const entry of [...(found?.values() ?? [])].sort((a, b) => (a.procedure < b.procedure ? -1 : 1))) {
      console.log(`${entry.procedure} (${accessOf.get(entry.procedure)})`);
      for (const [verbe, chemin] of entry.chemins) console.log(`    ${verbe} : ${chemin}`);
    }
    for (const line of sorted(horsProcedure.get(pourquoi) ?? [])) console.log(`hors procédure : ${line}`);
    process.exit(0);
  }

  // ── Pages ─────────────────────────────────────────────────────────────────
  const calls = readClientCalls(served.map(p => p.name));
  const callers = callersByProcedure(calls);

  // ── Appels sortants vers un service bibliographique ───────────────────────
  type Appel = { service: string; procedure: string; sites: Set<string>; adresses: Set<string>; par: Set<string>; caches: Set<string>; sansCache: boolean };
  const appels = new Map<string, Appel>();
  const detail = new Map<string, string[]>();
  const horsListe = new Map<string, Set<string>>();
  const illisibles = new Map<string, Set<string>>();
  const departsAtteints = new Set<string>();
  const sitesAppeles = new Set<string>();
  const cle = (site: Site) => `${site.fichier}:${site.ligne}`;
  const serviceDe = (adresse: string) => SERVICES.find(service => service.motif.test(adresse))?.nom;
  for (const procedure of served) {
    const start = lecture.procedures.get(procedure.name);
    if (!start) continue;
    for (const sortie of lecture.sortiesDe(start)) {
      departsAtteints.add(cle(sortie.depart));
      const lue = adresseDe(sortie.texte);
      const par = sortie.par.length ? sortie.par.join(" → ") : "fetch";
      if (!lue) {
        if (!illisibles.has(cle(sortie.depart))) illisibles.set(cle(sortie.depart), new Set());
        illisibles.get(cle(sortie.depart))!.add(procedure.name);
        continue;
      }
      if (sortie.site) sitesAppeles.add(cle(sortie.site));
      const service = serviceDe(lue.adresse);
      if (!service) {
        if (!horsListe.has(lue.hote)) horsListe.set(lue.hote, new Set());
        horsListe.get(lue.hote)!.add(procedure.name);
        continue;
      }
      const key = `${service}\n${procedure.name}`;
      if (!appels.has(key)) appels.set(key, { service, procedure: procedure.name, sites: new Set(), adresses: new Set(), par: new Set(), caches: new Set(), sansCache: false });
      const entry = appels.get(key)!;
      const caches = sortie.caches.map(label =>
        label === CACHE_OPENALEX ? `${label}, ${sortie.par.some(name => /Doi/.test(name)) ? "30 j" : "24 h"}` : label
      );
      entry.sites.add(cle(sortie.site ?? sortie.depart));
      entry.adresses.add(lue.adresse);
      entry.par.add(par);
      for (const label of caches) entry.caches.add(label);
      if (!caches.length) entry.sansCache = true;
      if (!detail.has(procedure.name)) detail.set(procedure.name, []);
      detail.get(procedure.name)!.push(
        `${service} : ${lue.adresse}\n    écrite ${cle(sortie.site ?? sortie.depart)}, part ${cle(sortie.depart)}\n    par ${par}\n    cache : ${caches.join(" ; ") || "non"}`
      );
    }
  }

  // Ce qui part vers un de ces services sans être atteint par une procédure.
  const appelsHorsProcedure = new Set<string>();
  for (const fn of lecture.fonctionsNommees()) {
    for (const sortie of lecture.sortiesDe(fn)) {
      const lue = adresseDe(sortie.texte);
      const service = lue && serviceDe(lue.adresse);
      if (!lue || !service) continue;
      if (sortie.site) sitesAppeles.add(cle(sortie.site));
      if (!departsAtteints.has(cle(sortie.depart))) appelsHorsProcedure.add(`${cle(sortie.depart)} (${service}, ${lue.adresse})`);
    }
  }
  // Ce qui nomme un de ces services dans une chaîne sans qu'un appel y soit relevé.
  const ecritesSansAppel = lecture.adressesEcrites(SERVICE_ECRIT).filter(found => !sitesAppeles.has(cle(found.site)));
  const liensRendus = ecritesSansAppel.filter(found => LIEN_RENDU.test(found.texte));
  const aRegarder = ecritesSansAppel.filter(found => !LIEN_RENDU.test(found.texte));

  const typeOf = new Map(served.map(p => [p.name, p.type]));
  const rangDe = new Map(SERVICES.map((service, index) => [service.nom, index]));
  const lignesAppels = [...appels.values()].sort(
    (a, b) => rangDe.get(a.service)! - rangDe.get(b.service)! || (a.procedure < b.procedure ? -1 : a.procedure > b.procedure ? 1 : 0)
  );
  const cacheDe = (entry: Appel) =>
    entry.caches.size === 0 ? "non" : `${entry.sansCache ? "en partie : " : ""}${sorted(entry.caches).join(" ; ")}`;

  const voir = process.argv.includes("--appels") ? process.argv[process.argv.indexOf("--appels") + 1] : undefined;
  if (process.argv.includes("--appels")) {
    if (!voir || !servedNames.has(voir)) throw new Error("--appels demande le nom complet d'une procédure, par exemple bibliography.enrichFromDOI.");
    console.log(`${voir} (${accessOf.get(voir)}, ${typeOf.get(voir)})`);
    for (const line of sorted(detail.get(voir) ?? [])) console.log(`  ${line}`);
    if (!detail.has(voir)) console.log("  aucun appel relevé vers un service bibliographique.");
    process.exit(0);
  }

  const appelsTsv: string[] = [COLONNES_APPELS.join("\t")];
  for (const entry of lignesAppels) {
    const known = callers.get(entry.procedure);
    const pagesPubliques = [...(known?.habillage ? ["(habillage commun : toutes les pages)"] : []), ...(known?.pagesPubliques ?? [])];
    appelsTsv.push(
      [
        entry.service,
        sorted(entry.sites).join(" ; "),
        entry.procedure,
        accessOf.get(entry.procedure),
        typeOf.get(entry.procedure),
        sorted(entry.adresses).join(" ; "),
        sorted(entry.par).join(" ; "),
        cacheDe(entry),
        sorted(pagesPubliques).join(" "),
        sorted(known?.pagesAdmin ?? []).join(" "),
      ].join("\t")
    );
  }

  const exportDe = new Map<string, string[]>();
  for (const [name, table] of lecture.exportsDrizzle) exportDe.set(table, [...(exportDe.get(table) ?? []), name]);

  const lines: string[] = [COLUMNS.join("\t")];
  for (const group of TABLES) {
    for (const table of group.tables) {
      const found = [...(parTable.get(table)?.values() ?? [])].sort((a, b) => (a.procedure < b.procedure ? -1 : 1));
      const lit = found.filter(entry => entry.verbes.has("SELECT")).map(entry => `${entry.procedure} (${accessOf.get(entry.procedure)})`);
      const ecrit = found
        .filter(entry => [...entry.verbes].some(verbe => verbe !== "SELECT"))
        .map(entry => `${entry.procedure} (${accessOf.get(entry.procedure)} : ${sorted([...entry.verbes].filter(verbe => verbe !== "SELECT")).join("+")})`);
      const pagesPubliques = new Set<string>();
      const pagesAdmin = new Set<string>();
      for (const entry of found) {
        const known = callers.get(entry.procedure);
        if (known?.habillage) pagesPubliques.add("(habillage commun : toutes les pages)");
        for (const page of known?.pagesPubliques ?? []) pagesPubliques.add(page);
        for (const page of known?.pagesAdmin ?? []) pagesAdmin.add(page);
      }
      const colonnes = base.colonnes.filter(column => column.table === table).map(column => column.colonne);
      const parRole = ROLES_DE_COLONNE.map(({ motif }, index) =>
        colonnes
          // Une colonne va au premier rôle qui la reconnaît.
          .filter(colonne => motif.test(colonne) && !ROLES_DE_COLONNE.slice(0, index).some(previous => previous.motif.test(colonne)))
          .join(", ")
      );
      const uniques = new Map<string, string[]>();
      for (const row of base.uniques.filter(row => row.table === table)) uniques.set(row.index, [...(uniques.get(row.index) ?? []), row.colonne]);
      lines.push(
        [
          group.famille,
          table,
          group.statut,
          sorted(exportDe.get(table) ?? []).join(", "),
          String(base.lignes.get(table)),
          ...parRole,
          base.etrangeres.filter(row => row.table === table).map(row => row.texte).join(", "),
          [...uniques.values()].map(columns => `(${columns.join(", ")})`).join(" "),
          lit.join(", "),
          ecrit.join(", "),
          sorted(horsProcedure.get(table) ?? []).join(", "),
          sorted(pagesPubliques).join(" "),
          sorted(pagesAdmin).join(" "),
        ].join("\t")
      );
    }
  }

  fs.mkdirSync(path.dirname(TARGET), { recursive: true });
  fs.writeFileSync(TARGET, lines.join("\n") + "\n");
  fs.writeFileSync(APPELS, appelsTsv.join("\n") + "\n");

  const total = TABLES.reduce((sum, group) => sum + group.tables.length, 0);
  console.log(
    `${path.relative(ROOT, TARGET)} : ${total} tables (${TABLES.filter(g => g.statut === "retenue").reduce((s, g) => s + g.tables.length, 0)} retenues).\n` +
      `Procédures : ${served.length} servies, ${lecture.procedures.size} lues dans le code.`
  );
  if (absentes.length) console.log(`Procédures servies que la lecture du code n'a pas trouvées (${absentes.length}) :\n  ${absentes.join("\n  ")}`);
  if (enTrop.length) console.log(`Procédures lues dans le code que le serveur ne sert pas (${enTrop.length}) :\n  ${enTrop.join("\n  ")}`);
  if (lecture.nonDeroules.length) console.log(`Routeurs non déroulés :\n  ${lecture.nonDeroules.join("\n  ")}`);

  const rangees = new Set([...wanted, ...Object.keys(SIGNAL_SANS_SUITE)]);
  const aRanger = new Map<string, string[]>();
  for (const { table, colonne } of base.colonnes) {
    if (rangees.has(table) || !COLONNES_SIGNAL.test(colonne)) continue;
    aRanger.set(table, [...(aRanger.get(table) ?? []), colonne]);
  }
  if (aRanger.size) {
    console.log(`Tables hors inventaire qui portent une colonne bibliographique (à ranger dans TABLES ou SIGNAL_SANS_SUITE) :`);
    for (const [table, colonnes] of aRanger) console.log(`  ${table} : ${colonnes.join(", ")}`);
  }
  if (dynamiques.size) {
    console.log(`SQL dont le nom de table est calculé, ${dynamiques.size} endroits :`);
    for (const key of sorted(dynamiques.keys())) {
      const { procedures: names, noms } = dynamiques.get(key)!;
      const list = sorted(names);
      console.log(
        `  ${key} — ${list.slice(0, 3).join(", ")}${list.length > 3 ? `, … (${list.length} procédures)` : ""}\n` +
          `      ${noms.length ? `noms pris dans le même corps : ${sorted(noms).join(", ")}` : "aucun nom dans le même corps : non rapproché"}`
      );
    }
  }
  console.log(`\n${path.relative(ROOT, APPELS)} : ${lignesAppels.length} couples procédure × service.`);
  for (const service of SERVICES) {
    const rows = lignesAppels.filter(entry => entry.service === service.nom);
    const par = (acces: string) => rows.filter(entry => accessOf.get(entry.procedure) === acces);
    const sansCache = par("publique").filter(entry => entry.caches.size === 0 || entry.sansCache);
    console.log(
      `  ${service.nom} : ${rows.length} procédures (${par("publique").length} publiques, ${par("connexion").length} connexion, ${par("admin").length} admin)` +
        (sansCache.length ? `\n      publiques sans cache, ou en partie : ${sansCache.map(entry => entry.procedure).join(", ")}` : "")
    );
  }
  if (appelsHorsProcedure.size) console.log(`Appels vers un de ces services qu'aucune procédure n'atteint :\n  ${sorted(appelsHorsProcedure).join("\n  ")}`);
  console.log(`Chaînes qui nomment un de ces services sans appel relevé : ${liensRendus.length} liens rendus à la page, ${aRegarder.length} à regarder.`);
  for (const found of aRegarder) console.log(`  ${cle(found.site)} ${found.texte.replace(/\s+/g, " ").slice(0, 90)}`);
  if (illisibles.size) {
    console.log(`fetch dont l'adresse n'est pas lue (${illisibles.size} endroits) :`);
    for (const key of sorted(illisibles.keys())) {
      const list = sorted(illisibles.get(key)!);
      console.log(`  ${key} — ${list.slice(0, 3).join(", ")}${list.length > 3 ? `, … (${list.length} procédures)` : ""}`);
    }
  }
  if (horsListe.size) {
    console.log("Hors liste, hôtes appelés et nombre de procédures :");
    console.log(`  ${sorted(horsListe.keys()).map(hote => `${hote} (${horsListe.get(hote)!.size})`).join(", ")}`);
  }
  if (calls.inconnues.length) {
    console.log(`Appels du client à une procédure qui n'existe pas :\n${calls.inconnues.map(i => `  ${i.fichier}:${i.ligne} ${i.texte}`).join("\n")}`);
  }
  process.exit(0);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});
