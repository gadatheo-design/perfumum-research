/**
 * Texte SQL de trois requêtes à GROUP_CONCAT, partagé entre les procédures
 * qui les exécutent et deploy/verifier-tidb.mjs, qui les rejoue en lecture
 * seule sur la base déployée : le contrôle porte ainsi sur la requête même
 * de l'application, pas sur une copie qui pourrait s'en écarter.
 *
 * Les valeurs variables sont des « ? » (paramètres) ; LIMIT est écrit dans
 * le texte après validation par sqlInt().
 */
import { sqlInt } from "./sqlInt";

/**
 * Lot N3d, C10 : « la plante n'est pas masquée » (table plantes_masquees), pour les lectures
 * publiques. Le vérificateur n'en passe jamais : ses comptes restent ceux de toute la base. La
 * procédure ne le demande que si la table existe (`plantesMasqueesPresentes`).
 */
export function horsPlantesMasqueesSql(colonne: string): string {
  if (!/^[a-z_]+\.[a-z_]+$/.test(colonne)) throw new Error(`horsPlantesMasqueesSql : colonne invalide « ${colonne} »`);
  return `NOT EXISTS (SELECT 1 FROM plantes_masquees masque_n3d WHERE masque_n3d.plant_id = ${colonne})`;
}

/**
 * Lot N4a : les citations entre deux fiches de la bibliographie, dans le sens « citant → cité »
 * (bibliography_cross_citations, fiche cible renseignée ; « is_cited_by » se lit dans l'autre
 * sens ; « co_cited » n'est pas une citation). Lue par server/db/citationsEntreFiches.ts et rejouée
 * par le vérificateur.
 */
export const CITATIONS_ENTRE_FICHES_SQL = `
  SELECT c.id,
         IF(c.relation_type = 'is_cited_by', c.target_id, c.source_id) AS citing_id,
         IF(c.relation_type = 'is_cited_by', c.source_id, c.target_id) AS cited_id,
         c.data_source, c.fetched_at
    FROM bibliography_cross_citations c
   WHERE c.target_id IS NOT NULL AND c.relation_type IN ('cites', 'is_cited_by')`;

/** Statuts UICN retenus par défaut pour les molécules « exclusives ». */
export const EXCLUSIVE_DEFAULT_STATUSES = ["EX", "EW", "CR", "EN"] as const;

/**
 * plantVarieties.getExclusiveMolecules — molécules dont toutes les plantes
 * reliées ont un des statuts donnés. Paramètres : les statuts, une fois.
 */
export function exclusiveMoleculesSql(statusCount: number, opts: { horsLotL3?: boolean; horsPlantesMasquees?: boolean } = {}): string {
  const placeholders = Array.from({ length: sqlInt(statusCount, { min: 1, max: 20 }) }, () => "?").join(", ");
  // Le socle (vérificateur, lot L3) : sans les couples que « Appliquer » de la méthode A a créés.
  const horsLotL3 = opts.horsLotL3
    ? `
     AND NOT EXISTS (
       SELECT 1 FROM litterature_liens ll
        WHERE ll.methode = 'A' AND ll.couple_cree = 1 AND ll.plant_id = pm.plant_id AND ll.molecule_id = pm.molecule_id
     )`
    : "";
  return `SELECT
      m.id,
      m.name,
      m.family,
      m.chemical_class,
      m.cas_number,
      COUNT(DISTINCT pm.plant_id) AS total_plant_count,
      GROUP_CONCAT(DISTINCT p.conservation_status ORDER BY p.conservation_status SEPARATOR ',') AS statuses,
      GROUP_CONCAT(DISTINCT p.name ORDER BY p.name SEPARATOR ' | ') AS plant_names,
      GROUP_CONCAT(DISTINCT p.latin_name ORDER BY p.latin_name SEPARATOR ' | ') AS latin_names,
      GROUP_CONCAT(DISTINCT p.id ORDER BY p.id SEPARATOR ',') AS plant_ids,
      GROUP_CONCAT(DISTINCT NULLIF(TRIM(pm.source), '') ORDER BY pm.source SEPARATOR ' | ') AS link_sources,
      SUM(CASE WHEN pm.source IS NULL OR TRIM(pm.source) = '' THEN 1 ELSE 0 END) AS links_without_source
    FROM molecules m
    JOIN plant_molecules pm ON pm.molecule_id = m.id${horsLotL3}${opts.horsPlantesMasquees ? `
     AND ${horsPlantesMasqueesSql("pm.plant_id")}` : ""}
    JOIN plants p ON p.id = pm.plant_id
    GROUP BY m.id, m.name, m.family, m.chemical_class, m.cas_number
    HAVING COUNT(DISTINCT pm.plant_id) = COUNT(DISTINCT CASE WHEN p.conservation_status IN (${placeholders}) THEN pm.plant_id END)
    ORDER BY
      MIN(CASE p.conservation_status
        WHEN 'EX' THEN 1 WHEN 'EW' THEN 2 WHEN 'CR' THEN 3 WHEN 'EN' THEN 4 ELSE 5
      END),
      m.name
    LIMIT 200`;
}

/**
 * Couples plante–molécule créés par « Appliquer » de la méthode A (lot L3) : le vérificateur
 * les dit à part. Lecture seule.
 */
export function couplesCreesParL3Sql(): string {
  return "SELECT COUNT(DISTINCT plant_id, molecule_id) AS couples_crees FROM litterature_liens WHERE methode = 'A' AND couple_cree = 1";
}

/**
 * correlations.getCrossDomainMolecules — molécules présentes dans plusieurs
 * domaines. Paramètre : le nombre minimal de domaines.
 * (47 listes coupées par GROUP_CONCAT à la sonde du 24.11.)
 */
export function crossDomainMoleculesSql(limit: number): string {
  return `
        SELECT 
          m.id,
          m.name,
          m.family,
          m.cas_number as casNumber,
          m.formula,
          m.therapeuticProperties,
          m.olfactiveProfile,
          GROUP_CONCAT(DISTINCT p.category ORDER BY p.category SEPARATOR ',') AS domains,
          COUNT(DISTINCT 
            CASE 
              WHEN p.category = 'cannabis' THEN 'cannabis'
              WHEN p.category = 'tabac' THEN 'tabac'
              WHEN p.category IN ('aromatique','fleur','bois','resine','racine','autre') THEN 'parfum'
              ELSE NULL
            END
          ) AS domain_count,
          COUNT(DISTINCT p.id) AS plant_count,
          GROUP_CONCAT(DISTINCT p.name ORDER BY p.name SEPARATOR '|') AS plant_names
        FROM molecules m
        JOIN plant_molecules pm ON pm.molecule_id = m.id
        JOIN plants p ON p.id = pm.plant_id
        WHERE p.category IN ('cannabis','tabac','aromatique','fleur','bois','resine','racine','autre')
        GROUP BY m.id, m.name, m.family, m.cas_number, m.formula, m.therapeuticProperties, m.olfactiveProfile
        HAVING COUNT(DISTINCT 
          CASE 
            WHEN p.category = 'cannabis' THEN 'cannabis'
            WHEN p.category = 'tabac' THEN 'tabac'
            WHEN p.category IN ('aromatique','fleur','bois','resine','racine','autre') THEN 'parfum'
            ELSE NULL
          END
        ) >= ?
        ORDER BY plant_count DESC
        LIMIT ${sqlInt(limit, { min: 1, max: 200 })}`;
}

export const ENDANGERED_STATUSES = ["EX", "CR", "EN", "VU", "NT"] as const;

/**
 * plants.getEndangered — plantes menacées et leurs molécules. Paramètres :
 * les statuts. (19 listes coupées par GROUP_CONCAT à la sonde du 24.11.)
 */
export function endangeredPlantsSql(statusCount: number, opts: { horsPlantesMasquees?: boolean } = {}): string {
  const placeholders = Array.from({ length: sqlInt(statusCount, { min: 1, max: 20 }) }, () => "?").join(", ");
  return `SELECT p.id, p.name, p.latin_name, p.family, p.category, p.origin,
                  p.conservation_status, p.iucn_id, p.gbif_id, p.gbif_occurrence_count,
                  p.olfactive_signature,
                  COUNT(DISTINCT pm.molecule_id) as molecule_count,
                  GROUP_CONCAT(DISTINCT m.name ORDER BY pm.percentage DESC SEPARATOR ', ') as top_molecules
           FROM plants p
           LEFT JOIN plant_molecules pm ON pm.plant_id = p.id
           LEFT JOIN molecules m ON m.id = pm.molecule_id
           WHERE p.conservation_status IN (${placeholders})${opts.horsPlantesMasquees ? ` AND ${horsPlantesMasqueesSql("p.id")}` : ""}
           GROUP BY p.id, p.name, p.latin_name, p.family, p.category, p.origin,
                    p.conservation_status, p.iucn_id, p.gbif_id, p.gbif_occurrence_count,
                    p.olfactive_signature
           ORDER BY FIELD(p.conservation_status, 'EX', 'CR', 'EN', 'VU', 'NT'), p.name`;
}

/**
 * plants.getEndangered, une page (finitions L3, 15.12 : 2,33 Mo au facteur 10 des couples).
 * La requête est celle du vérificateur, suivie de LIMIT et OFFSET bornés ; l'ordre est complété
 * par l'identifiant pour que les pages se suivent sans trou ni doublon.
 */
export function endangeredPlantsPageSql(statusCount: number, limit: number, offset: number, opts: { horsPlantesMasquees?: boolean } = {}): string {
  return `${endangeredPlantsSql(statusCount, opts)}, p.id LIMIT ${sqlInt(limit, { min: 1, max: 200 })} OFFSET ${sqlInt(offset, { min: 0, max: 10_000_000 })}`;
}

/** Le nombre de plantes de plants.getEndangered. */
export function endangeredPlantsCountSql(statusCount: number, opts: { horsPlantesMasquees?: boolean } = {}): string {
  const placeholders = Array.from({ length: sqlInt(statusCount, { min: 1, max: 20 }) }, () => "?").join(", ");
  const hors = opts.horsPlantesMasquees ? ` AND ${horsPlantesMasqueesSql("p.id")}` : "";
  return `SELECT COUNT(*) AS n FROM plants p WHERE p.conservation_status IN (${placeholders})${hors}`;
}

