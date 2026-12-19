/**
 * Recherche rapide, faite par la base (lot P).
 *
 * Remplace, dans la recherche de l'en-tête, le téléchargement de listes
 * entières filtrées dans le navigateur. Pour chaque type : les premiers
 * résultats (20 au plus) et le total de ceux qui correspondent.
 *
 * Champs fouillés, sans tenir compte de la casse ni des accents :
 *   - molécules : nom, nom anglais, nom IUPAC, numéro CAS, synonymes
 *     (PubChem), famille, profil olfactif ;
 *   - plantes : nom, nom latin, synonymes, famille ;
 *   - recettes : nom, description, catégorie.
 * Les noms qui commencent par la saisie viennent d'abord, puis l'ordre
 * alphabétique naturel. Aucune colonne lourde n'est renvoyée.
 */
import type { RowDataPacket } from "mysql2/promise";
import { etHorsPlantesMasqueesTexte } from "./plantesMasquees";
import { withMysqlConnection } from "./mysqlPool";
import { cleNaturelleSql, COLLATION_NATURELLE, motifCommencePar, motifContient } from "./ordreNaturel";
import { sqlInt } from "./sqlInt";

export const QUICK_SEARCH_LIMIT = 20;
export const QUICK_SEARCH_QUERY_MAX = 200;

export type QuickSearchGroup<T> = { items: T[]; total: number };

export type QuickSearchResult = {
  query: string;
  molecules: QuickSearchGroup<{ id: number; name: string; family: string | null; casNumber: string | null }>;
  plants: QuickSearchGroup<{ id: number; name: string; latinName: string | null; family: string | null }>;
  recettes: QuickSearchGroup<{ id: number; name: string; category: string | null }>;
  /** Somme des totaux. */
  total: number;
};

type Source = {
  table: string;
  /** Colonnes renvoyées, écrites dans le code : `colonne AS nom`. */
  select: string;
  /** Colonne du nom affiché : sert au rang et au tri. */
  name: string;
  /** Expressions fouillées (colonnes de texte, ou JSON converti en texte). */
  searched: string[];
};

const SOURCES = {
  molecules: {
    table: "molecules",
    select: "id, name, family, cas_number AS casNumber",
    name: "name",
    searched: ["name", "name_en", "iupac_name", "cas_number", "CAST(pubchem_synonyms AS CHAR)", "family", "olfactiveProfile"],
  },
  plants: {
    table: "plants",
    select: "id, name, latin_name AS latinName, family",
    name: "name",
    searched: ["name", "latin_name", "CAST(synonyms AS CHAR)", "family"],
  },
  recettes: {
    table: "recettes",
    select: "id, name, category",
    name: "name",
    // `category` est une énumération : TiDB refuse COLLATE sur une énumération, d'où la conversion.
    searched: ["name", "description", "CAST(category AS CHAR)"],
  },
} as const satisfies Record<string, Source>;

async function searchIn<T>(source: Source, query: string, limit: number, filtre = ""): Promise<QuickSearchGroup<T>> {
  const contains = motifContient(query);
  const where = `(${source.searched.map(expression => `${expression} COLLATE ${COLLATION_NATURELLE} LIKE ?`).join(" OR ")})${filtre}`;
  const params = source.searched.map(() => contains);
  return withMysqlConnection(async connection => {
    const [items] = await connection.query<RowDataPacket[]>(
      `SELECT ${source.select} FROM ${source.table}
        WHERE ${where}
        ORDER BY (${source.name} COLLATE ${COLLATION_NATURELLE} LIKE ?) DESC, ${cleNaturelleSql(source.name)}, id
        LIMIT ${sqlInt(limit, { min: 1, max: QUICK_SEARCH_LIMIT })}`,
      [...params, motifCommencePar(query)]
    );
    const [totals] = await connection.query<RowDataPacket[]>(`SELECT COUNT(*) AS total FROM ${source.table} WHERE ${where}`, params);
    return { items: items as unknown as T[], total: Number(totals[0]?.total ?? 0) };
  });
}

/** `masquer` : sans les plantes masquées (lot N3d, C10), ni dans la liste ni dans le total. */
export async function quickSearch(rawQuery: string, limit: number = QUICK_SEARCH_LIMIT, masquer = false): Promise<QuickSearchResult> {
  const query = rawQuery.trim();
  const empty = { items: [], total: 0 };
  if (!query) return { query, molecules: empty, plants: empty, recettes: empty, total: 0 };
  const horsMasquees = masquer ? await etHorsPlantesMasqueesTexte("plants.id") : "";
  const [molecules, plants, recettes] = await Promise.all([
    searchIn<QuickSearchResult["molecules"]["items"][number]>(SOURCES.molecules, query, limit),
    searchIn<QuickSearchResult["plants"]["items"][number]>(SOURCES.plants, query, limit, horsMasquees),
    searchIn<QuickSearchResult["recettes"]["items"][number]>(SOURCES.recettes, query, limit),
  ]);
  return { query, molecules, plants, recettes, total: molecules.total + plants.total + recettes.total };
}
