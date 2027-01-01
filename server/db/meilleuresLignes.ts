/**
 * Lot L0 : ramasser, trier, couper, dans cet ordre, pour une table de la recherche générale.
 *
 * 1. Une première lecture ne ramène que l'identifiant et les colonnes cherchées, pour toutes les
 *    lignes visibles : ce qu'est un mot se décide en un seul endroit (shared/comparerLesMots.ts), et
 *    non dans une condition SQL que MySQL 8 et TiDB liraient chacun à leur façon. Molécules, plantes et
 *    recettes viennent d'une mémoire (lot S2, colonnesFouillees.ts).
 * 2. Le classement ne garde que les lignes qui portent un mot cherché ; à rang égal, l'ordre
 *    alphabétique du nom, puis l'identifiant : deux recherches identiques rendent la même page.
 * 3. Seules les premières lignes sont lues en entier.
 */
import { inArray } from "drizzle-orm";
import type { MySqlColumn, MySqlTable } from "drizzle-orm/mysql-core";
import { HORS_RESULTAT, type classeur, type Classement, type Texte } from "../../shared/comparerLesMots";
import { comparerNaturel } from "../../shared/ordreNaturel";
import type { RaisonDuResultat } from "../../shared/raisonDuResultat";
import { raisonDuClassement } from "./colonnesFouillees";
import type { getDb } from "./core";

type Base = NonNullable<Awaited<ReturnType<typeof getDb>>>;
type Classer = ReturnType<typeof classeur>;
export type LigneClassee<T> = { ligne: T; classement: Classement; raison: RaisonDuResultat | null };
type Resultat<T> = { lignes: Array<LigneClassee<T>>; trouvees: number };

interface AClasser {
  id: number;
  nom: string | null;
  textes: ReadonlyArray<string | null | Texte>;
}

/** Trier, puis couper. `noms` : voir `classeur`. */
export function classerLesLignes<L extends AClasser>(toutes: L[], classer: Classer, limite: number, noms = 1): { premieres: Array<{ ligne: L; classement: Classement }>; trouvees: number } {
  const retenues = toutes
    .map(ligne => ({ ligne, classement: classer(ligne.textes, noms) }))
    .filter(l => l.classement.rang < HORS_RESULTAT)
    .sort((a, b) => a.classement.rang - b.classement.rang || comparerNaturel(a.ligne.nom, b.ligne.nom) || a.ligne.id - b.ligne.id);
  return { premieres: retenues.slice(0, limite), trouvees: retenues.length };
}

/** Lit en entier les lignes retenues, dans leur ordre. Une ligne retirée depuis n'est pas rendue. */
export async function lireEnEntier<T extends MySqlTable & { id: MySqlColumn }>(
  db: Base,
  table: T,
  premieres: Array<{ id: number; classement: Classement; raison: RaisonDuResultat | null }>
): Promise<Array<LigneClassee<T["$inferSelect"]>>> {
  if (!premieres.length) return [];
  const entieres = (await db.select().from(table as MySqlTable).where(inArray(table.id, premieres.map(l => l.id)))) as Array<T["$inferSelect"]>;
  const parId = new Map(entieres.map(l => [Number((l as { id: unknown }).id), l]));
  return premieres.flatMap(({ id, classement, raison }) => (parId.has(id) ? [{ ligne: parId.get(id)!, classement, raison }] : []));
}

export async function meilleuresLignes<T extends MySqlTable & { id: MySqlColumn }>(
  db: Base,
  table: T,
  /** Le nom d'abord, puis les champs secondaires, chacun sous le nom que lui donne un résultat. */
  champs: Array<[libelle: string, colonne: MySqlColumn]>,
  classer: Classer,
  limite: number
): Promise<Resultat<T["$inferSelect"]>> {
  const colonnes: Record<string, MySqlColumn> = { id: table.id };
  champs.forEach(([, colonne], i) => (colonnes[`c${i}`] = colonne));
  const toutes = ((await db.select(colonnes).from(table as MySqlTable)) as Array<Record<string, unknown>>).map(l => {
    const textes = champs.map((_, i) => (l[`c${i}`] ?? null) as string | null);
    return { id: Number(l.id), nom: textes[0], textes };
  });
  const { premieres, trouvees } = classerLesLignes(toutes, classer, limite);
  const libelles = champs.map(([libelle]) => libelle);
  return { lignes: await lireEnEntier(db, table, premieres.map(({ ligne, classement }) => ({ id: ligne.id, classement, raison: raisonDuClassement(libelles, classement) }))), trouvees };
}
