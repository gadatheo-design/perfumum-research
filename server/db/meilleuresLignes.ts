/**
 * Lot L0 : ramasser, trier, couper, dans cet ordre, pour une table de la recherche générale.
 *
 * 1. Une première lecture ne ramène que l'identifiant et les colonnes cherchées, pour toutes les
 *    lignes visibles : ce qu'est un mot se décide en un seul endroit (shared/comparerLesMots.ts), et
 *    non dans une condition SQL que MySQL 8 et TiDB liraient chacun à leur façon.
 * 2. Le classement ne garde que les lignes qui portent un mot cherché ; à rang égal, l'ordre
 *    alphabétique du nom, puis l'identifiant : deux recherches identiques rendent la même page.
 * 3. Seules les premières lignes sont lues en entier.
 */
import { inArray, type SQL } from "drizzle-orm";
import type { MySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { HORS_RESULTAT, type Classement } from "../../shared/comparerLesMots";
import { comparerNaturel } from "../../shared/ordreNaturel";
import type { getDb } from "./core";

type Base = NonNullable<Awaited<ReturnType<typeof getDb>>>;
export type LigneClassee<T> = { ligne: T; classement: Classement };

export async function meilleuresLignes<T extends MySqlTable & { id: MySqlColumn }>(
  db: Base,
  table: T,
  /** Le nom d'abord, puis les champs secondaires. */
  champs: [MySqlColumn, ...MySqlColumn[]],
  classer: (champs: Array<string | null>) => Classement,
  limite: number,
  condition?: SQL
): Promise<{ lignes: Array<LigneClassee<T["$inferSelect"]>>; trouvees: number }> {
  const colonnes: Record<string, MySqlColumn> = { id: table.id };
  champs.forEach((colonne, i) => (colonnes[`c${i}`] = colonne));
  const toutes = (await db.select(colonnes).from(table as MySqlTable).where(condition)) as Array<Record<string, unknown>>;

  const retenues = toutes
    .map(l => {
      const valeurs = champs.map((_, i) => (l[`c${i}`] ?? null) as string | null);
      return { id: Number(l.id), nom: valeurs[0], classement: classer(valeurs) };
    })
    .filter(l => l.classement.rang < HORS_RESULTAT)
    .sort((a, b) => a.classement.rang - b.classement.rang || comparerNaturel(a.nom, b.nom) || a.id - b.id);
  const premieres = retenues.slice(0, limite);
  if (!premieres.length) return { lignes: [], trouvees: 0 };

  const entieres = (await db.select().from(table as MySqlTable).where(inArray(table.id, premieres.map(l => l.id)))) as Array<T["$inferSelect"]>;
  const parId = new Map(entieres.map(l => [Number((l as { id: unknown }).id), l]));
  return {
    // Une ligne retirée entre les deux lectures n'est pas rendue.
    lignes: premieres.flatMap(({ id, classement }) => (parId.has(id) ? [{ ligne: parId.get(id)!, classement }] : [])),
    trouvees: retenues.length,
  };
}
