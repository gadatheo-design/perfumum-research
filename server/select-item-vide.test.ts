/**
 * Lot E0, suite du 06.12 — aucune entrée de liste déroulante à valeur vide.
 *
 * Radix refuse `<Select.Item value="">` : la valeur vide lui sert à vider la
 * sélection. La page plante dès que la liste s'ouvre ou se rend (« A
 * <Select.Item /> must have a value prop that is not an empty string »).
 * /reseau-plantes-terroirs a été corrigée au lot E0 ; il en restait 17
 * ailleurs, dont /galerie.
 *
 * Pour une entrée « Tous » ou « Aucun » : une valeur sentinelle non vide,
 * ramenée à "" dans l'état de la page (voir PlantTerroirNetwork.tsx).
 *
 * Le test lit le code source : ni base, ni navigateur.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const clientSrc = path.join(root, "client", "src");

function sourceFiles(directory: string): string[] {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const full = path.join(directory, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.tsx$/.test(entry.name) ? [full] : [];
  });
}

/** `<SelectItem … value="">`, `value=''`, `value={""}` ou `value={''}`, attributs sur plusieurs lignes compris. */
const EMPTY_ITEM = /<SelectItem\b[^>]*?\bvalue=(?:""|''|\{\s*""\s*\}|\{\s*''\s*\})/g;

describe("listes déroulantes : aucune entrée à valeur vide", () => {
  it("aucun <SelectItem value=\"\"> dans client/src", () => {
    const found: string[] = [];
    for (const file of sourceFiles(clientSrc)) {
      const source = fs.readFileSync(file, "utf8");
      for (const match of source.matchAll(EMPTY_ITEM)) {
        const line = source.slice(0, match.index).split("\n").length;
        found.push(`${path.relative(root, file)}:${line}`);
      }
    }
    expect(found).toEqual([]);
  });
});
