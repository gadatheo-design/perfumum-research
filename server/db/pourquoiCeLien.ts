/**
 * Lot R1, partie 1 : « Pourquoi ce lien ? » — toutes les lignes de la vue relations qui relient
 * deux objets a et b, dans les deux sens, pour la route relations.pourquoi.
 *
 * Deux lectures de la vue (a → b, puis b → a) : chaque condition descend dans les branches de la
 * vue, comme pour relations.voisins (server/db/relationsVoisines.ts). Pour chaque ligne : sa
 * relation, son sens vu de a, son libellé, son sigle et son statut, sa preuve (l'article d'un lien
 * de la littérature), son origine (table et ligne), et des détails lus dans la ligne d'origine par
 * la liste blanche de shared/pourquoi.ts.
 *
 * Pour un visiteur, mêmes règles que relations.voisins : ni lien P ni lien N (sauf l'appui d'un
 * énoncé public sur un article, lot S1), aucune ligne dont la preuve est une fiche masquée ; un
 * énoncé non public, un type réservé, une plante masquée ou une fiche masquée de part
 * ou d'autre répond NOT_FOUND (la route le vérifie avant de lire). Les tables d'origine réservées
 * (notes de Ted) ne sont lues que pour l'administration.
 *
 * Lot S1 : quand un bout du lien est un énoncé, la réponse porte aussi ses champs de la liste
 * blanche (`enonce`) ; pour un visiteur, les seuls champs « pour tous ».
 *
 * L'ordre : le sigle le plus fort d'abord, puis la preuve la plus récente ; une page de 50 lignes
 * par défaut, 100 au plus. Les détails ne sont lus que pour les lignes de la page.
 */
import type { PoolConnection } from "mysql2/promise";
import { withMysqlConnection } from "./mysqlPool";
import { ENONCE_PUBLIC } from "./enoncesPublics";
import { BIN, LIENS_D_UN_VISITEUR, lireNoms } from "./relationsVoisines";
import { normalizeDoi } from "../_core/openalex";
import { unePhrase } from "../litterature/affichage";
import { STATUT_DE_PROVENANCE, estEtabli, lireProvenance, type Provenance } from "../../shared/provenance";
import { sansLienDesNotes } from "../../shared/enonces";
import { TYPE_RESERVE_SAUF_PUBLIC, adresseDe, libelleDuGroupe, type Sens } from "../../shared/relations";
import {
  champsDesDetails,
  ordonnerLignes,
  presenterDetails,
  siglesPresents,
  TABLES_DE_LA_VUE_RESERVEES,
  type BoutDuLien,
  type LignePourquoi,
  type Pourquoi,
  type PreuveDuLien,
} from "../../shared/pourquoi";

type LigneVue = { sens: Sens; relation: string; provenance: string; preuve_type: string | null; preuve_id: number | string | null; table_origine: string; ligne_origine: string };

export interface OptionsPourquoi {
  a: { type: string; id: number };
  b: { type: string; id: number };
  /** Vrai pour l'administration : liens P et N compris, rien de masqué, détails réservés. */
  admin: boolean;
  /** Fiches de bibliographie masquées à écarter (vide pour l'administration). */
  fichesMasquees: Set<number>;
  offset: number;
  limit: number;
}

async function lireLignes(conn: PoolConnection, { a, b, admin }: OptionsPourquoi): Promise<LigneVue[]> {
  const filtre = admin ? "" : ` AND ${LIENS_D_UN_VISITEUR}`;
  const colonnes = "relation, provenance, preuve_type, preuve_id, table_origine, ligne_origine";
  const meme = a.type === b.type && a.id === b.id;
  const [rows] = await conn.query(
    `SELECT 'sortant' AS sens, ${colonnes} FROM relations
      WHERE a_type = ? ${BIN} AND a_id = ? AND b_type = ? ${BIN} AND b_id = ?${filtre}` +
      (meme
        ? ""
        : ` UNION ALL
     SELECT 'entrant', ${colonnes} FROM relations
      WHERE a_type = ? ${BIN} AND a_id = ? AND b_type = ? ${BIN} AND b_id = ?${filtre}`),
    meme ? [a.type, a.id, b.type, b.id] : [a.type, a.id, b.type, b.id, b.type, b.id, a.type, a.id]
  );
  return rows as LigneVue[];
}

async function lirePreuves(conn: PoolConnection, ids: number[]): Promise<Map<number, PreuveDuLien>> {
  const preuves = new Map<number, PreuveDuLien>();
  if (!ids.length) return preuves;
  const [rows] = await conn.query("SELECT id, title, year, journal, doi FROM bibliography_entries WHERE id IN (?)", [ids]);
  for (const r of rows as Array<{ id: number; title: unknown; year: unknown; journal: unknown; doi: unknown }>) {
    const id = Number(r.id);
    preuves.set(id, {
      id,
      titre: String(r.title ?? "").slice(0, 500),
      annee: r.year === null || r.year === undefined ? null : Number(r.year),
      revue: r.journal ? String(r.journal) : null,
      doi: normalizeDoi(r.doi ? String(r.doi) : null),
      adresse: `/articles/${id}`,
    });
  }
  return preuves;
}

/**
 * Les lignes d'origine d'une page, table par table, colonnes de la liste blanche seulement. Clé :
 * `table:ligne_origine`. Une table réservée n'est lue que pour l'administration.
 */
async function lireOrigines(conn: PoolConnection, admin: boolean, lignes: LigneVue[]): Promise<Map<string, Record<string, unknown>>> {
  const parTable = new Map<string, Set<string>>();
  for (const l of lignes) (parTable.get(l.table_origine) ?? parTable.set(l.table_origine, new Set()).get(l.table_origine)!).add(String(l.ligne_origine));
  const origines = new Map<string, Record<string, unknown>>();
  for (const [table, cles] of parTable) {
    if (!admin && TABLES_DE_LA_VUE_RESERVEES.includes(table)) continue;
    const champs = champsDesDetails(table, admin);
    if (!champs.length) continue;
    const liste = champs.map(c => `\`${c}\``).join(", ");
    if (table === "plant_molecules") {
      // La ligne d'un couple : « plante-molécule » (la table n'a pas de colonne id).
      const paires = [...cles].map(c => c.split("-").map(Number)).filter(p => p.length === 2 && p.every(Number.isSafeInteger));
      if (!paires.length) continue;
      const [rows] = await conn.query(
        `SELECT plant_id, molecule_id, ${liste} FROM plant_molecules WHERE ${paires.map(() => "(plant_id = ? AND molecule_id = ?)").join(" OR ")}`,
        paires.flat()
      );
      for (const r of rows as Array<Record<string, unknown>>) origines.set(`${table}:${r.plant_id}-${r.molecule_id}`, r);
      continue;
    }
    const ids = [...cles].map(Number).filter(Number.isSafeInteger);
    if (!ids.length) continue;
    const [rows] = await conn.query(`SELECT id, ${liste} FROM \`${table}\` WHERE id IN (?)`, [ids]);
    for (const r of rows as Array<Record<string, unknown>>) {
      // Lot L3 : l'extrait d'un lien de la littérature, une phrase de 320 caractères au plus.
      if (table === "litterature_liens" && "extrait" in r) r.extrait = unePhrase(r.extrait as string | null);
      origines.set(`${table}:${r.id}`, r);
    }
  }
  return origines;
}

/** L'énoncé d'un bout du lien, par la liste blanche ; pour un visiteur, un énoncé public seulement. */
async function lireEnonce(conn: PoolConnection, id: number, admin: boolean): Promise<Pourquoi["enonce"]> {
  const colonnes = champsDesDetails("enonces", admin).map(c => `e.${c}`).join(", ");
  const [rows] = await conn.query(`SELECT ${colonnes} FROM enonces e WHERE ${admin ? "" : `${ENONCE_PUBLIC} AND `}e.id = ?`, [id]);
  const ligne = (rows as Array<Record<string, unknown>>)[0];
  if (!ligne) return null;
  // Le pilote rend une DATE à minuit, heure locale : la relire ainsi, pas en UTC.
  if (ligne.date_verification instanceof Date) {
    const d = ligne.date_verification;
    ligne.date_verification = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  }
  if (!admin) for (const [c, v] of Object.entries(ligne)) if (typeof v === "string") ligne[c] = sansLienDesNotes(v);
  return { id, details: presenterDetails("enonces", ligne, admin) };
}

export async function pourquoiCeLien(o: OptionsPourquoi): Promise<Pourquoi> {
  const bout = (x: { type: string; id: number }): BoutDuLien => ({ type: x.type, id: x.id, nom: null, adresse: adresseDe(x.type, x.id) });
  const vide: Pourquoi = { vue: false, a: bout(o.a), b: bout(o.b), total: 0, offset: o.offset, nextOffset: null, parSigle: {}, sigles: [], lignes: [] };
  try {
    return await withMysqlConnection(async conn => {
      const brutes = (await lireLignes(conn, o)).filter(
        l => o.admin || !(l.preuve_type === "article" && l.preuve_id !== null && o.fichesMasquees.has(Number(l.preuve_id)))
      );
      const preuves = await lirePreuves(conn, [...new Set(brutes.filter(l => l.preuve_type === "article" && l.preuve_id !== null).map(l => Number(l.preuve_id)))]);

      type Prete = { brute: LigneVue; sigle: Provenance; preuve: PreuveDuLien | null; origine: { table: string; ligne: string } };
      const pretes: Prete[] = brutes.map(l => ({
        brute: l,
        sigle: lireProvenance(l.provenance),
        preuve: l.preuve_type === "article" && l.preuve_id !== null ? (preuves.get(Number(l.preuve_id)) ?? null) : null,
        origine: { table: l.table_origine, ligne: String(l.ligne_origine) },
      }));
      const ordonnees = ordonnerLignes(pretes);
      const page = ordonnees.slice(o.offset, o.offset + o.limit);
      const origines = await lireOrigines(conn, o.admin, page.map(p => p.brute));

      const noms = await lireNoms(
        conn,
        o.admin,
        new Map<string, Set<number>>(o.a.type === o.b.type ? [[o.a.type, new Set([o.a.id, o.b.id])]] : [[o.a.type, new Set([o.a.id])], [o.b.type, new Set([o.b.id])]])
      );
      const avecNom = (x: { type: string; id: number }): BoutDuLien => ({ ...bout(x), nom: noms.get(`${x.type}:${x.id}`) ?? null });

      const lignes: LignePourquoi[] = page.map(p => ({
        relation: p.brute.relation,
        sens: p.brute.sens,
        libelle: libelleDuGroupe(p.brute.relation, p.brute.sens, o.b.type, o.admin),
        sigle: p.sigle,
        statut: STATUT_DE_PROVENANCE[p.sigle],
        etabli: estEtabli(p.sigle),
        preuve: p.preuve,
        origine: p.origine,
        details: presenterDetails(p.origine.table, origines.get(`${p.origine.table}:${p.origine.ligne}`) ?? {}, o.admin),
      }));
      const boutEnonce = [o.a, o.b].find(x => x.type === TYPE_RESERVE_SAUF_PUBLIC);
      const enonce = boutEnonce ? await lireEnonce(conn, boutEnonce.id, o.admin) : null;
      const parSigle: Pourquoi["parSigle"] = {};
      for (const p of ordonnees) parSigle[p.sigle] = (parSigle[p.sigle] ?? 0) + 1;
      const suivant = o.offset + page.length;
      return {
        vue: true,
        a: avecNom(o.a),
        b: avecNom(o.b),
        total: ordonnees.length,
        offset: o.offset,
        nextOffset: suivant < ordonnees.length ? suivant : null,
        parSigle,
        sigles: siglesPresents(ordonnees),
        lignes,
        enonce,
      };
    });
  } catch (erreur) {
    // La vue n'existe qu'après la migration du lot N4 : avant, rien à lire, jamais une erreur 500.
    if ((erreur as { code?: string })?.code === "ER_NO_SUCH_TABLE") return vide;
    throw erreur;
  }
}
