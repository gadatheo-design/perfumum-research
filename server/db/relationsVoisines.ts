/**
 * Lot N4b, 2.4 : les liens d'un objet, lus dans la vue relations (migration
 * 2026-12-20-lot-n4-relations.sql), pour la route relations.voisins et la section « Liens et
 * provenance » des fiches.
 *
 * Deux lectures de la vue, l'objet en a (liens sortants) puis en b (liens entrants) : chaque
 * condition descend dans les branches de la vue (MySQL 8.0.46 et TiDB 8.5 : une recherche par
 * index par branche, les branches d'un autre type éliminées). Les lignes d'un même objet lié se
 * réunissent : le sigle le plus fort (V, N, L, B, H, P), le nombre de preuves distinctes (les
 * articles des liens de la littérature sur un couple).
 *
 * Pour un visiteur :
 *   - aucun lien P (proposé) ;
 *   - aucun lien N (écrit par Ted : ses notes ; lot N4d, les mentions de molécules des fiches RAR),
 *     sauf l'appui d'un énoncé public sur un article (s_appuie_sur, lot S1) ;
 *   - aucun lien des notes de Ted (documents, lieux-périodes : tables réservées) — la condition sur
 *     le type écarte leurs branches, qui ne sont pas lues ; un énoncé, seulement s'il est public
 *     (lot S1 : server/db/enoncesPublics.ts, enonces.publique = 1) ;
 *   - aucune plante masquée (plantes_masquees), aucune fiche de bibliographie masquée
 *     (entrees_notion) ; la vue ne filtre pas, l'API filtre.
 * Un lien D n'est jamais dans la vue : la page qui le calcule le marque à part.
 *
 * Un groupe se lit par pages (VOISINS_PAR_GROUPE_MAX au plus) ; les noms ne sont lus que pour les
 * liens de la page. Sans la vue (migration pas jouée) : { vue: false }, rien d'autre.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { idsDesEnoncesPublics, nomsDesEnoncesPublics } from "./enoncesPublics";
import { RANG_DE_PROVENANCE, STATUT_DE_PROVENANCE, estEtabli, lireProvenance, provenancePlusForte, type Provenance } from "../../shared/provenance";
import {
  ORDRE_DES_RELATIONS,
  TYPES_RESERVES,
  TYPE_RESERVE_SAUF_PUBLIC,
  adresseDe,
  cleDuGroupe,
  libelleDuGroupe,
  type GroupeDeVoisins,
  type Sens,
  type TypeDObjet,
  type Voisins,
} from "../../shared/relations";

type Ligne = { sens: Sens; relation: string; autre_type: string; autre_id: number | string; provenance: string; preuve_type: string | null; preuve_id: number | string | null; table_origine: string; ligne_origine: string };

/** Le nom d'un objet lié, par type : la table et sa colonne. Les tables réservées ne se lisent que pour l'administration. */
const NOMS: Record<string, { table: string; colonne: string; reservee?: true }> = {
  plante: { table: "plants", colonne: "name" },
  "molécule": { table: "molecules", colonne: "name" },
  recette: { table: "recettes", colonne: "name" },
  "matière": { table: "raw_materials", colonne: "name" },
  tabac: { table: "tabacs", colonne: "name" },
  article: { table: "bibliography_entries", colonne: "title" },
  terroir: { table: "terroirs", colonne: "name" },
  "variété": { table: "plant_varieties", colonne: "name" },
  accord: { table: "accords", colonne: "name" },
  "lieu-période": { table: "lieux_periodes", colonne: "nom", reservee: true },
  document: { table: "documents_travail", colonne: "titre", reservee: true },
  "énoncé": { table: "enonces", colonne: "assertion", reservee: true },
  // Lot N4d : une fiche RAR ; ses liens (mentions, N) ne vont qu'à l'administration.
  "rareté": { table: "aromatic_rarities", colonne: "name" },
  // Lot S1 : ce sur quoi porte un énoncé.
  axe: { table: "research_axes", colonne: "name" },
  "thème": { table: "thematic_axes", colonne: "name" },
};
const NOM_MAX = 300;

export interface OptionsVoisins {
  type: TypeDObjet;
  id: number;
  /** Vrai pour l'administration : liens P et notes de Ted compris, rien de masqué. */
  admin: boolean;
  /** Plantes masquées à écarter (vide pour l'administration). */
  plantesMasquees: Set<number>;
  /** Fiches de bibliographie masquées à écarter (vide pour l'administration). */
  fichesMasquees: Set<number>;
  limit: number;
  /** Un seul groupe, lu à partir de `offset` (« Afficher la suite »). */
  groupe?: string;
  offset?: number;
}

const rang = (p: Provenance) => RANG_DE_PROVENANCE.indexOf(p);

/**
 * Les textes comparés aux colonnes de la vue portent une collation explicite : les littéraux de la
 * vue gardent celle de la connexion qui l'a créée (la console TiDB, le chargeur de la base de
 * test), qui n'est pas forcément celle du pool ; sans elle, MySQL refuse le mélange.
 */
export const BIN = "COLLATE utf8mb4_bin";

/** Pour un visiteur : ni lien proposé (P), ni note de Ted (N), sauf l'appui d'un énoncé sur un article. */
export const LIENS_D_UN_VISITEUR = `provenance <> 'P' ${BIN} AND (provenance <> 'N' ${BIN} OR relation = 's_appuie_sur' ${BIN})`;

async function lireLignes(conn: PoolConnection, { type, id, admin }: Pick<OptionsVoisins, "type" | "id" | "admin">): Promise<Ligne[]> {
  const reserves = TYPES_RESERVES.map(t => `${conn.escape(t)} ${BIN}`).join(", ");
  const filtre = (autre: "a_type" | "b_type") =>
    admin ? "" : ` AND ${LIENS_D_UN_VISITEUR} AND ${autre} NOT IN (${reserves})`;
  const [rows] = await conn.query(
    `SELECT 'sortant' AS sens, relation, b_type AS autre_type, b_id AS autre_id, provenance, preuve_type, preuve_id, table_origine, ligne_origine
       FROM relations WHERE a_type = ? ${BIN} AND a_id = ?${filtre("b_type")}
     UNION ALL
     SELECT 'entrant', relation, a_type, a_id, provenance, preuve_type, preuve_id, table_origine, ligne_origine
       FROM relations WHERE b_type = ? ${BIN} AND b_id = ?${filtre("a_type")}`,
    [type, id, type, id]
  );
  return rows as Ligne[];
}

/** Les lignes de la vue autour d'un objet que ce lecteur peut voir ; lues aussi par l'explorateur (server/db/sousGraphe.ts). */
export async function lignesVisibles(conn: PoolConnection, o: Pick<OptionsVoisins, "type" | "id" | "admin" | "plantesMasquees" | "fichesMasquees">): Promise<Ligne[]> {
  const lignes = await lireLignes(conn, o);
  if (o.admin) return lignes;
  const enoncesPublics = await idsDesEnoncesPublics(conn, lignes.filter(l => l.autre_type === TYPE_RESERVE_SAUF_PUBLIC).map(l => Number(l.autre_id)));
  return lignes.filter(l => {
    const autreId = Number(l.autre_id);
    if (l.autre_type === "plante" && o.plantesMasquees.has(autreId)) return false;
    if (l.autre_type === TYPE_RESERVE_SAUF_PUBLIC && !enoncesPublics.has(autreId)) return false;
    if (l.autre_type === "article" && o.fichesMasquees.has(autreId)) return false;
    return !(l.preuve_type === "article" && l.preuve_id !== null && o.fichesMasquees.has(Number(l.preuve_id)));
  });
}

export async function lireNoms(conn: PoolConnection, admin: boolean, ids: Map<string, Set<number>>): Promise<Map<string, string>> {
  const noms = new Map<string, string>();
  for (const [type, ensemble] of ids) {
    if (type === TYPE_RESERVE_SAUF_PUBLIC && !admin) {
      for (const [id, nom] of await nomsDesEnoncesPublics(conn, [...ensemble])) noms.set(`${type}:${id}`, nom.slice(0, NOM_MAX));
      continue;
    }
    const n = NOMS[type];
    if (!n || (n.reservee && !admin) || !ensemble.size) continue;
    try {
      const [rows] = await conn.query(`SELECT id, \`${n.colonne}\` AS nom FROM \`${n.table}\` WHERE id IN (?)`, [[...ensemble]]);
      for (const r of rows as Array<{ id: number; nom: unknown }>) {
        if (r.nom !== null && r.nom !== undefined) noms.set(`${type}:${Number(r.id)}`, String(r.nom).slice(0, NOM_MAX));
      }
    } catch (erreur) {
      // Une table absente de cette base (ancienne base sans la table) : pas de nom.
      if ((erreur as { code?: string })?.code !== "ER_NO_SUCH_TABLE") throw erreur;
    }
  }
  return noms;
}

export async function voisinsDe(o: OptionsVoisins): Promise<Voisins> {
  const vide: Voisins = { vue: false, objet: { type: o.type, id: o.id }, groupes: [], sigles: [] };
  try {
    return await withMysqlConnection(async conn => {
      const lignes = await lignesVisibles(conn, o);

      // Les lignes d'un même objet lié, réunies.
      type Reuni = { type: string; id: number; sigle: Provenance; preuves: Set<string> };
      const groupes = new Map<string, { relation: string; sens: Sens; type: string; liens: Map<string, Reuni> }>();
      for (const l of lignes) {
        const autreId = Number(l.autre_id);
        const cle = cleDuGroupe(l.relation, l.sens, l.autre_type);
        if (!groupes.has(cle)) groupes.set(cle, { relation: l.relation, sens: l.sens, type: l.autre_type, liens: new Map() });
        const liens = groupes.get(cle)!.liens;
        const k = `${l.autre_type}:${autreId}`;
        const sigle = lireProvenance(l.provenance);
        const ex = liens.get(k);
        if (ex) ex.sigle = provenancePlusForte(ex.sigle, sigle);
        else liens.set(k, { type: l.autre_type, id: autreId, sigle, preuves: new Set() });
        if (l.preuve_type && l.preuve_id !== null) liens.get(k)!.preuves.add(`${l.preuve_type}:${Number(l.preuve_id)}`);
      }

      // Les groupes dans l'ordre des relations, puis sortants d'abord ; les liens les plus sûrs d'abord.
      const ordre = (r: string) => {
        const i = (ORDRE_DES_RELATIONS as readonly string[]).indexOf(r);
        return i < 0 ? ORDRE_DES_RELATIONS.length : i;
      };
      const cles = [...groupes.keys()].sort((a, b) => {
        const ga = groupes.get(a)!;
        const gb = groupes.get(b)!;
        return ordre(ga.relation) - ordre(gb.relation) || (ga.sens === gb.sens ? 0 : ga.sens === "sortant" ? -1 : 1) || a.localeCompare(b);
      });
      const presents = new Set<Provenance>();
      const pages: Array<{ cle: string; g: { relation: string; sens: Sens; type: string }; tous: Reuni[]; page: Reuni[]; offset: number }> = [];
      for (const cle of cles) {
        const g = groupes.get(cle)!;
        const tous = [...g.liens.values()].sort((a, b) => rang(a.sigle) - rang(b.sigle) || b.preuves.size - a.preuves.size || a.id - b.id);
        for (const l of tous) presents.add(l.sigle);
        if (o.groupe !== undefined && cle !== o.groupe) continue;
        const offset = o.groupe !== undefined ? (o.offset ?? 0) : 0;
        pages.push({ cle, g, tous, page: tous.slice(offset, offset + o.limit), offset });
      }

      // Les noms des seuls liens montrés.
      const ids = new Map<string, Set<number>>();
      for (const p of pages) for (const l of p.page) (ids.get(l.type) ?? ids.set(l.type, new Set()).get(l.type)!).add(l.id);
      const noms = await lireNoms(conn, o.admin, ids);

      const resultat: GroupeDeVoisins[] = pages.map(({ cle, g, tous, page, offset }) => {
        const parSigle: GroupeDeVoisins["parSigle"] = {};
        for (const l of tous) parSigle[l.sigle] = (parSigle[l.sigle] ?? 0) + 1;
        const suivant = offset + page.length;
        return {
          cle,
          relation: g.relation,
          sens: g.sens,
          type: g.type,
          libelle: libelleDuGroupe(g.relation, g.sens, g.type, o.admin),
          total: tous.length,
          parSigle,
          liens: page.map(l => ({
            type: l.type,
            id: l.id,
            nom: noms.get(`${l.type}:${l.id}`) ?? null,
            adresse: adresseDe(l.type, l.id),
            sigle: l.sigle,
            statut: STATUT_DE_PROVENANCE[l.sigle],
            etabli: estEtabli(l.sigle),
            preuves: l.preuves.size,
          })),
          offset,
          nextOffset: suivant < tous.length ? suivant : null,
        };
      });
      return { vue: true, objet: { type: o.type, id: o.id }, groupes: resultat, sigles: [...presents].sort((a, b) => rang(a) - rang(b)) };
    });
  } catch (erreur) {
    // La vue n'existe qu'après la migration du lot N4 : avant, rien à lire, jamais une erreur 500.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return vide;
    throw erreur;
  }
}
