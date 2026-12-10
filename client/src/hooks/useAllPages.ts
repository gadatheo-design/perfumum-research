/**
 * Chargement par pages des listes que le serveur ne renvoie plus d'un bloc
 * (lot B, étape 4 ; lot P pour les plantes) : molécules, plantes et liaisons
 * plante–molécule.
 *
 * Pour les écrans qui ont besoin de l'ensemble (sélecteurs, comparateurs,
 * graphes) : les pages (500 molécules ou plantes, 1 000 liaisons) sont demandées l'une après l'autre,
 * par petits groupes, et réunies. Préciser `fields` dès que l'écran n'utilise
 * que quelques colonnes : c'est ce qui allège vraiment le transfert.
 *
 * Pour un champ de recherche ou une liste à faire défiler, appeler
 * directement `trpc.molecules.listPage` avec `search`, `limit` et `offset`.
 */
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { inferRouterInputs, inferRouterOutputs } from "@trpc/server";
import type { AppRouter } from "../../../server/routers";
import { trpc } from "@/lib/trpc";
import { ALL_PAGES_SIZE, MOLECULE_PAGES_SIZE, loadAllPages } from "@shared/loadAllPages";

type Inputs = inferRouterInputs<AppRouter>;
type Outputs = inferRouterOutputs<AppRouter>;

/** Rend obligatoires les champs d'une ligne partielle (le serveur les renvoie quand on les demande). */
type Complete<T> = { [K in keyof T]-?: Exclude<T[K], undefined> };

type MoleculeRow = Complete<Outputs["molecules"]["listPage"]["items"][number]>;
export type MoleculeField = NonNullable<Exclude<Inputs["molecules"]["listPage"], void>["fields"]>[number];
/** Colonnes volumineuses, absentes quand `fields` n'est pas précisé. */
type HeavyMoleculeField =
  | "pubchemSynonyms"
  | "coconutOrganisms"
  | "coconutCitations"
  | "wikidataKgData"
  | "ifraData"
  | "references"
  | "inchi";
export type MoleculeListItem = Omit<MoleculeRow, HeavyMoleculeField>;

type LinkRow = Complete<Outputs["plantMoleculeLinks"]["listPage"]["items"][number]>;
export type PlantMoleculeLinkField = NonNullable<
  Exclude<Inputs["plantMoleculeLinks"]["listPage"], void>["fields"]
>[number];

type PlantRow = Complete<Outputs["plants"]["listPage"]["items"][number]>;
export type PlantField = NonNullable<Exclude<Inputs["plants"]["listPage"], void>["fields"]>[number];

const PAGE_SIZE = ALL_PAGES_SIZE;
/** Une plante entière pèse près de 2 Ko : le serveur n'en rend pas plus de 500 par page. */
const PLANT_PAGE_SIZE = 500;

interface AllOptions<K> {
  /** Colonnes voulues. Sans cette option : toutes, sauf les colonnes lourdes des molécules. */
  fields?: readonly K[];
  enabled?: boolean;
}

/** Toutes les molécules, triées par nom. */
export function useAllMolecules<K extends MoleculeField = never>(options: AllOptions<K> = {}) {
  const utils = trpc.useUtils();
  const fields = options.fields ? ([...options.fields].sort() as MoleculeField[]) : undefined;
  return useQuery({
    queryKey: ["toutes-les-molecules", fields?.join(",") ?? "defaut"],
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
    queryFn: () =>
      loadAllPages(
        offset => utils.molecules.listPage.fetch({ limit: MOLECULE_PAGES_SIZE, offset, fields }),
        MOLECULE_PAGES_SIZE
      ) as Promise<
        ([K] extends [never] ? MoleculeListItem : Pick<MoleculeRow, K | "id">)[]
      >,
  });
}

/**
 * Toutes les plantes, triées par nom (lot P). Remplace `plants.list`, qui
 * rendait la table entière d'un bloc, 59 colonnes par plante : toujours
 * préciser `fields`, un sélecteur ne lit que le nom.
 */
export function useAllPlants<K extends PlantField = never>(options: AllOptions<K> = {}) {
  const utils = trpc.useUtils();
  const fields = options.fields ? ([...options.fields].sort() as PlantField[]) : undefined;
  return useQuery({
    queryKey: ["toutes-les-plantes", fields?.join(",") ?? "defaut"],
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
    queryFn: () =>
      loadAllPages(
        offset => utils.plants.listPage.fetch({ limit: PLANT_PAGE_SIZE, offset, fields }),
        PLANT_PAGE_SIZE
      ) as Promise<([K] extends [never] ? PlantRow : Pick<PlantRow, K | "id">)[]>,
  });
}

/** Toutes les liaisons plante–molécule. */
export function useAllPlantMoleculeLinks<K extends PlantMoleculeLinkField = never>(options: AllOptions<K> = {}) {
  const utils = trpc.useUtils();
  const fields = options.fields ? ([...options.fields].sort() as PlantMoleculeLinkField[]) : undefined;
  return useQuery({
    queryKey: ["toutes-les-liaisons-plante-molecule", fields?.join(",") ?? "defaut"],
    enabled: options.enabled ?? true,
    staleTime: 5 * 60_000,
    queryFn: () =>
      loadAllPages(offset => utils.plantMoleculeLinks.listPage.fetch({ limit: PAGE_SIZE, offset, fields })) as Promise<
        ([K] extends [never] ? LinkRow : Pick<LinkRow, K | "plantId" | "moleculeId">)[]
      >,
  });
}

/** À appeler après une modification de molécule : les listes chargées par useAllMolecules sont redemandées. */
export function useInvalidateAllMolecules() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: ["toutes-les-molecules"] });
}
