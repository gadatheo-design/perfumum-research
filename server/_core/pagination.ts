/**
 * Pagination commune des procédures qui renvoyaient une table entière
 * (lot B, étape 4). Une réponse ne porte jamais plus de PAGE_LIMIT_MAX
 * lignes ; `total` permet à l'appelant de savoir ce qu'il reste.
 */
import { z } from "zod";
import { MOLECULE_PAGES_SIZE } from "../../shared/loadAllPages";

export const PAGE_LIMIT_DEFAULT = 100;
export const PAGE_LIMIT_MAX = 1000;

/** Champs `limit` et `offset` à étaler dans le schéma d'entrée d'une procédure. */
export const pageInput = {
  limit: z.number().int().min(1).max(PAGE_LIMIT_MAX).default(PAGE_LIMIT_DEFAULT),
  offset: z.number().int().min(0).default(0),
};

/** Plafond des pages de molécules : des lignes larges (lot P). */
export const MOLECULE_PAGE_LIMIT_MAX = MOLECULE_PAGES_SIZE;

/** `limit` et `offset` d'une procédure qui rend des molécules. */
export const moleculePageInput = {
  limit: z.number().int().min(1).max(MOLECULE_PAGE_LIMIT_MAX).default(PAGE_LIMIT_DEFAULT),
  offset: z.number().int().min(0).default(0),
};

export interface Page<T> {
  items: T[];
  /** Nombre total de lignes correspondant aux filtres, toutes pages confondues. */
  total: number;
  limit: number;
  offset: number;
  /** Décalage de la page suivante, ou null s'il n'y en a pas. */
  nextOffset: number | null;
}

export function toPage<T>(items: T[], total: number, limit: number, offset: number): Page<T> {
  const next = offset + items.length;
  return { items, total, limit, offset, nextOffset: next < total ? next : null };
}

/** Découpe une liste déjà chargée en mémoire (petites tables, listes filtrées). */
export function sliceToPage<T>(all: T[], limit: number, offset: number): Page<T> {
  return toPage(all.slice(offset, offset + limit), all.length, limit, offset);
}
