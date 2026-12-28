/**
 * Ce qui ne doit pas sortir d'une procédure publique (lot D0).
 *
 * Deux listes, tenues ici et nulle part ailleurs :
 *
 *   - TABLES_RESERVEES : les tables dont le contenu entier est réservé à
 *     l'administration (fournisseurs, stock, contributions reçues, comptes,
 *     statistiques de visite, notifications, journaux, gestion interne) ;
 *   - CHAMPS_SENSIBLES : les noms de champs qui ne doivent paraître dans
 *     aucune réponse publique, d'où que vienne la valeur.
 *
 * Une réponse est fouillée de deux façons :
 *   - par les noms de ses champs, à toute profondeur (`contactPerson` et
 *     `contact_person` sont le même champ) ;
 *   - par ses valeurs : la base de test sème `<colonne>-<n>` dans chaque
 *     colonne de texte (deploy/test-db/load.mjs). Une valeur
 *     `payment_terms-1` trahit donc la colonne même si la procédure l'a
 *     renommée.
 *
 * Pour ajouter une donnée à protéger : l'ajouter ici ; les tests
 * (server/champs-sensibles.test.ts) diront quelles procédures publiques la
 * laissent sortir.
 */

import { REQUETE_THEME_AXE } from "../db/enoncesPublics";
import { REQUETE_FICHES_MASQUEES } from "../db/fichesMasquees";

export type Domaine =
  | "fournisseurs"
  | "stock et inventaire"
  | "contributions reçues"
  | "comptes"
  | "statistiques de visite"
  | "notifications"
  | "journaux"
  | "gestion interne"
  | "notes de travail";

/** Tables réservées : aucune procédure publique ne les lit. */
export const TABLES_RESERVEES: Record<string, Domaine> = {
  extended_suppliers: "fournisseurs",
  extended_supplier_materials: "fournisseurs",
  verified_suppliers: "fournisseurs",
  supplier_alternative_links: "fournisseurs",
  inventory_entries: "stock et inventaire",
  plant_samples: "stock et inventaire",
  plant_contributions: "contributions reçues",
  molecule_contributions: "contributions reçues",
  recipe_contributions: "contributions reçues",
  terroir_contributions: "contributions reçues",
  users: "comptes",
  analytics_events: "statistiques de visite",
  notifications: "notifications",
  modification_history: "journaux",
  descriptor_link_audit_log: "journaux",
  data_quality_remediation_actions: "journaux",
  data_quality_remediation_cases: "journaux",
  classification_reviews: "journaux",
  classification_snapshots: "journaux",
  gestion_agenda: "gestion interne",
  gestion_budget: "gestion interne",
  gestion_mentorat: "gestion interne",
  // Lot L2 : les sources de Ted. Depuis le lot S1, une part des énoncés est publique, sous condition (LECTURES_CONDITIONNELLES).
  documents_travail: "notes de travail",
  document_entree_liens: "notes de travail",
  entrees_notion: "notes de travail",
  enonces: "notes de travail",
  enonce_document_liens: "notes de travail",
  enonce_entree_liens: "notes de travail",
  termes: "notes de travail",
  lieux_periodes: "notes de travail",
  theme_axe: "notes de travail",
  rapprochements_proposes: "notes de travail",
  // Lot N4d : les mentions de molécules des fiches RAR, tirées des notes de Ted.
  rarete_molecules: "notes de travail",
  sources_imports: "journaux",
  sources_import_journal: "journaux",
  archive_valeurs: "journaux",
  // Lot L3 : les tables de travail des liens de littérature. Seule litterature_liens est lue par
  // une procédure publique (la section « Littérature » des fiches), et ne porte rien de réservé.
  litterature_lots: "journaux",
  litterature_lot_journal: "journaux",
  litterature_fiches: "journaux",
  litterature_lotus_lectures: "gestion interne",
  litterature_lotus_enonces: "gestion interne",
  litterature_file: "gestion interne",
  litterature_reglages: "gestion interne",
  litterature_jugements: "gestion interne",
};

/**
 * Lectures d'une table réservée permises à une procédure publique, chacune
 * avec sa raison. Clé : `procédure table`.
 */
export const LECTURES_PERMISES: Record<string, string> = {
  "plantSamples.getByPlant plant_samples":
    "la fiche plante publique liste les échantillons de la plante ; les champs de stock sont retirés de la réponse publique (server/_core/publicView.ts)",
  "plantStatistics.getPlantWithDetails plant_samples":
    "même liste d'échantillons, dans la fiche plante ; mêmes champs retirés",
};

/** Champs sensibles, écrits comme dans la base ; comparés sans casse ni « _ ». */
export const CHAMPS_SENSIBLES: Record<string, Domaine> = {
  // Fournisseurs : courriels, téléphones, personnes de contact, conditions de paiement, prix.
  email: "fournisseurs",
  phone: "fournisseurs",
  contact_person: "fournisseurs",
  payment_terms: "fournisseurs",
  internal_notes: "fournisseurs",
  minimum_order: "fournisseurs",
  minimum_order_quantity: "fournisseurs",
  lead_time: "fournisseurs",
  price_rating: "fournisseurs",
  reliability_rating: "fournisseurs",
  last_contact_date: "fournisseurs",
  supplier_references: "fournisseurs",
  first_order_date: "fournisseurs",
  last_order_date: "fournisseurs",
  total_orders: "fournisseurs",
  price_per_kg: "fournisseurs",
  price_date: "fournisseurs",
  // Stock et inventaire.
  remaining_quantity: "stock et inventaire",
  current_quantity: "stock et inventaire",
  initial_quantity: "stock et inventaire",
  price_per_unit: "stock et inventaire",
  purchase_price: "stock et inventaire",
  purchase_date: "stock et inventaire",
  storage_location: "stock et inventaire",
  batch_number: "stock et inventaire",
  supplier_name: "stock et inventaire",
  stock: "stock et inventaire",
  price_per_ml: "stock et inventaire",
  // Contributions reçues.
  admin_notes: "contributions reçues",
  reviewed_by: "contributions reçues",
  user_name: "contributions reçues",
  // Comptes.
  open_id: "comptes",
  login_method: "comptes",
  last_signed_in: "comptes",
  // Notifications.
  is_read: "notifications",
  read_by: "notifications",
  read_at: "notifications",
  // Journaux.
  state_before: "journaux",
  state_after: "journaux",
  actor_user_id: "journaux",
  // Notes de travail (lot S1) : le texte des sources d'un énoncé, ses liens vers l'espace de notes.
  sources_texte: "notes de travail",
  sujet_sur_le_site: "notes de travail",
  objet_sur_le_site: "notes de travail",
};

/**
 * Lot I1 : les colonnes d'enonces que la carte publique d'un énoncé peut rendre, écrites une à une.
 * Une colonne ajoutée à la table n'est pas publique par défaut : la carte qui en rendrait une absente
 * d'ici fait échouer server/champs-sensibles.test.ts et server/lot-i1.test.ts. La clé y est courte.
 */
export const COLONNES_PUBLIQUES_D_UN_ENONCE = [
  "id",
  "cle",
  "assertion",
  "sujet",
  "predicat",
  "objet",
  "type_relation",
  "nature_du_lien",
  "portee",
  "statut",
  "niveau_preuve",
  "confiance",
  "reference_verifiee",
  "date_verification",
  "date_verification_texte",
  "justification",
  "conditions",
  "mecanisme",
  "type_transformation",
  "entree_avant_transformation",
  "entree_apres_transformation",
  "produits_emissions",
  "effet_olfactif",
  "echelle",
  "reversibilite",
  "processus_central",
  "etiquettes",
  "methode",
  "sujet_type",
  "sujet_ref_id",
  "objet_type",
  "objet_ref_id",
  "extrait",
  "cree_le",
  "modifie_le",
  "statut_modifie_le",
  "publique",
  "publie_le",
] as const;

/**
 * Champs dont le nom est sensible mais que des pages publiques affichent
 * légitimement. Clé : `procédure champ`. Chaque entrée donne sa raison.
 */
const NOTES_DES_TABACS =
  "colonne tabacs.internalNotes : malgré son nom, les pages publiques des tabacs l'affichent comme note descriptive ; laissée, à trancher (docs/RAPPORT-LOT-D0.md)";

export const CHAMPS_PERMIS: Record<string, string> = Object.fromEntries(
  [
    "tabacs.getById",
    "tabacs.getSuggestions",
    "tabacs.list",
    "tabacs.listByType",
    "tabacs.listWithTerroir",
    "tobacco.getVarieties",
    "tobacco.getVarietiesByType",
    "tobacco.getVarietiesWithMoleculeCount",
    "tobacco.getVarietyById",
  ].map(name => [`${name} internal_notes`, NOTES_DES_TABACS])
);

const normalize = (name: string) => name.replace(/_/g, "").toLowerCase();

const SENSITIVE_KEYS = new Map(Object.keys(CHAMPS_SENSIBLES).map(name => [normalize(name), name]));

/** `payment_terms-2`, `personne1@exemple.test` : valeurs semées dans une colonne sensible. */
const SEEDED_TEXT = new RegExp(`^(${Object.keys(CHAMPS_SENSIBLES).join("|")})-\\d+$`);
const SEEDED_EMAIL = /^personne\d+@exemple\.test$/;

/**
 * Champs sensibles présents dans une réponse, par nom ou par valeur semée.
 * Rend les noms tels que la liste les écrit, triés, sans doublon.
 */
export function sensitiveFieldsIn(output: unknown): string[] {
  const found = new Set<string>();
  const seen = new Set<unknown>();
  const visit = (value: unknown, depth: number) => {
    if (value === null || value === undefined || depth > 12) return;
    if (typeof value === "string") {
      const seeded = SEEDED_TEXT.exec(value);
      if (seeded) found.add(seeded[1]);
      else if (SEEDED_EMAIL.test(value)) found.add("email");
      else if (value.length > 1 && (value[0] === "{" || value[0] === "[")) {
        // Une colonne JSON rendue en texte : la fouiller aussi.
        try {
          visit(JSON.parse(value), depth + 1);
        } catch {
          /* pas du JSON */
        }
      }
      return;
    }
    if (typeof value !== "object" || seen.has(value)) return;
    seen.add(value);
    if (value instanceof Date || Buffer.isBuffer(value)) return;
    if (Array.isArray(value)) {
      // Les listes de la base de test sont courtes ; borne de prudence.
      for (const item of value.slice(0, 200)) visit(item, depth + 1);
      return;
    }
    if (value instanceof Map) {
      for (const [key, item] of value) {
        if (typeof key === "string") {
          const known = SENSITIVE_KEYS.get(normalize(key));
          if (known) found.add(known);
        }
        visit(item, depth + 1);
      }
      return;
    }
    for (const [key, item] of Object.entries(value as Record<string, unknown>)) {
      const known = SENSITIVE_KEYS.get(normalize(key));
      if (known) found.add(known);
      visit(item, depth + 1);
    }
  };
  visit(output, 0);
  return [...found].sort();
}

/**
 * Requêtes qui lisent une table réservée sans rien en rendre, permises à toute
 * procédure publique. Reconnues au texte exact : une autre lecture de la même
 * table reste signalée.
 */
export const REQUETES_PERMISES: Record<string, string> = {
  [REQUETE_FICHES_MASQUEES]:
    "lot L2 : les lectures publiques de la bibliographie écartent les fiches créées par l'import et pas encore publiées ; la requête ne lit que des identifiants, qui ne sortent pas (server/db/fichesMasquees.ts)",
  [REQUETE_THEME_AXE]:
    "lot S1 : quel axe de recherche porte quel thème, pour ranger les énoncés publics ; deux identifiants, sans note ni source (server/db/enoncesPublics.ts)",
};

/** Les alias sous lesquels une requête lit une table (FROM, JOIN) ; "" sans alias. */
function aliasDe(sql: string, table: string): string[] {
  const lectures = sql.matchAll(new RegExp(`\\b(?:FROM|JOIN)\\s+\`?${table}\`?(?:\\s+(?:AS\\s+)?(?!(?:WHERE|JOIN|LEFT|INNER|ON|GROUP|ORDER|LIMIT|UNION|FORCE|USE)\\b)([A-Za-z_]\\w*))?`, "gi"));
  return [...lectures].map(m => m[1] ?? "");
}

/** Chaque lecture d'enonces porte la condition « publique = 1 » de son alias, sans colonne réservée ni « * ». */
function litDesEnoncesPublics(sql: string): boolean {
  const alias = aliasDe(sql, "enonces");
  return (
    alias.length > 0 &&
    alias.every(a => a !== "" && new RegExp(`\\b${a}\\.publique = 1\\b`).test(sql)) &&
    !/sources_texte|sur_le_site|\bimport_id\b|\bpublie_par\b/.test(sql) &&
    !/(^|[\s,(])(\w+\.)?\*/.test(sql.replace(/COUNT\(\*\)/gi, ""))
  );
}

/**
 * Lot S1 : trois tables des notes de Ted qu'une procédure publique peut lire, sous condition ; toute
 * autre lecture reste signalée. Les énoncés publics ; leurs appuis ; les ponts acceptés d'un énoncé.
 */
const LECTURES_CONDITIONNELLES: Record<string, (sql: string) => boolean> = {
  enonces: litDesEnoncesPublics,
  enonce_entree_liens: litDesEnoncesPublics,
  rapprochements_proposes: sql => sql.includes("objet_table = 'enonces'") && sql.includes("statut = 'Acceptée'") && !sql.includes("Candidate"),
};

/** Tables réservées citées par une requête SQL. */
export function reservedTablesIn(sql: string): string[] {
  if (sql.trim() in REQUETES_PERMISES) return [];
  // « objet_table = 'enonces' » nomme la table sans la lire.
  const sansNoms = sql.replace(/'[a-z_]+'/g, "''");
  const found: string[] = [];
  for (const table of Object.keys(TABLES_RESERVEES)) {
    if (new RegExp(`(^|[^A-Za-z0-9_])${table}([^A-Za-z0-9_]|$)`).test(sansNoms) && !LECTURES_CONDITIONNELLES[table]?.(sql)) found.push(table);
  }
  return found;
}
