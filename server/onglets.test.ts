/**
 * Une liste d'onglets grandit avec ses rangées (lot E, retouches de l'étape 7, point 18 du rapport).
 *
 * `TabsList` avait une hauteur fixe, `h-9`. Une liste en grille dont les
 * onglets passent sur plusieurs rangées gardait donc 36 px : les rangées
 * suivantes sortaient de la liste et se cachaient sous le contenu de
 * l'onglet ouvert. Sur téléphone, `/molecules/1` montrait une rangée
 * d'onglets sur neuf.
 *
 * La règle : la hauteur de la liste est un minimum (`min-h-9`), pas une
 * hauteur (`h-auto`). Le garde-fou le vérifie dans Chromium, à 390 px.
 */
import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const source = fs.readFileSync(path.join(root, "client", "src", "components", "ui", "tabs.tsx"), "utf8");

/** Les classes de base de `TabsList` : la première chaîne passée à `cn(` dans la fonction. */
function classesDeLaListe(): string[] {
  const fonction = source.slice(source.indexOf("function TabsList("), source.indexOf("function TabsTrigger("));
  const classes = /cn\(\s*(?:\/\/[^\n]*\n\s*)*"([^"]+)"/.exec(fonction)?.[1];
  if (!classes) throw new Error("tabs.tsx : les classes de TabsList sont introuvables");
  return classes.split(/\s+/);
}

describe("TabsList : une hauteur minimale, pas une hauteur fixe", () => {
  it("le test lit bien les classes de la liste", () => {
    expect(classesDeLaListe()).toContain("inline-flex");
  });

  it("la liste porte « h-auto » et « min-h-9 », et plus aucune hauteur fixe", () => {
    const classes = classesDeLaListe();
    expect(classes).toContain("h-auto");
    expect(classes).toContain("min-h-9");
    expect(classes.filter(classe => /^h-(\d|\[)/.test(classe))).toEqual([]);
  });
});
