/**
 * Listes entières (lot P, étape 5) : plus aucune page publique ne les appelle.
 *
 * `plants.list` rend la table des plantes d'un bloc ; elle est réservée à
 * l'export de l'administration. Une page publique qui l'appellerait encore
 * recevrait un refus : c'est arrivé à huit pages, qui l'écrivaient
 * `trpc.plants?.list` — une recherche de texte ne les avait pas vues. Ce test
 * lit le client comme le fait l'inventaire (syntaxe, imports suivis).
 *
 * `molecules.list` et `molecules.getAll` restent servies, dépréciées, tant
 * qu'elles existent : aucun fichier du client ne doit y revenir.
 */
import { describe, expect, it } from "vitest";
import { allProcedures } from "./test-support/appel-procedures";
import { callersByProcedure, readClientCalls } from "./test-support/appels-client";

const calls = readClientCalls(allProcedures().map(procedure => procedure.name));
const callers = callersByProcedure(calls);

const filesCalling = (name: string) =>
  [...calls.parFichier].filter(([, procedures]) => procedures.has(name)).map(([file]) => file).sort();

describe("listes entières", () => {
  it("plants.list n'est plus appelée par une page publique, ni par l'habillage commun", () => {
    const found = callers.get("plants.list");
    expect(found?.pagesPubliques ?? []).toEqual([]);
    expect(found?.habillage ?? false).toBe(false);
  });

  it("plants.list n'a plus que les deux exports de l'administration pour appelants", () => {
    expect(filesCalling("plants.list")).toEqual([
      "client/src/pages/AdminImportExport.tsx",
      "client/src/pages/ImportExportPlants.tsx",
    ]);
  });

  it.each(["molecules.list", "molecules.getAll", "plantMoleculeLinks.getAll"])("%s n'a plus aucun appelant", name => {
    expect(filesCalling(name)).toEqual([]);
  });
});
