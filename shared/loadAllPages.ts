/**
 * Réunit toutes les pages d'une liste paginée (voir server/_core/pagination.ts
 * et client/src/hooks/useAllPages.ts). Les pages sont demandées par petits
 * groupes, dans l'ordre, pour ne pas ouvrir des dizaines de requêtes d'un coup.
 */
export const ALL_PAGES_SIZE = 1000;
const CONCURRENCY = 4;

export interface PageOf<T> {
  items: T[];
  total: number;
}

export async function loadAllPages<T>(
  fetchPage: (offset: number) => Promise<PageOf<T>>,
  pageSize: number = ALL_PAGES_SIZE
): Promise<T[]> {
  const first = await fetchPage(0);
  const all = [...first.items];
  const offsets: number[] = [];
  for (let offset = pageSize; offset < first.total; offset += pageSize) offsets.push(offset);
  for (let i = 0; i < offsets.length; i += CONCURRENCY) {
    const pages = await Promise.all(offsets.slice(i, i + CONCURRENCY).map(fetchPage));
    for (const page of pages) all.push(...page.items);
  }
  return all;
}
