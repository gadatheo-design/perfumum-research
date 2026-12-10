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
 *
 * Elle vaut aussi pour une liste qui choisit sa hauteur : sur un écran
 * tactile, un onglet fait 44 px au moins, et sort d'une liste de 28 ou de
 * 36 px. Une liste plus basse s'écrit `min-h-7`, pas `h-7`.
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

/** Les fichiers `.tsx` du client. */
function composants(dossier: string): string[] {
  return fs.readdirSync(dossier, { withFileTypes: true }).flatMap(entree => {
    const chemin = path.join(dossier, entree.name);
    if (entree.isDirectory()) return composants(chemin);
    return entree.name.endsWith(".tsx") ? [chemin] : [];
  });
}

describe("aucune liste d'onglets ne fixe sa hauteur", () => {
  const fichiers = composants(path.join(root, "client", "src"));
  /** Chaque `<TabsList …>` du client, avec ses classes écrites en clair. */
  const listes = fichiers.flatMap(fichier => {
    const texte = fs.readFileSync(fichier, "utf8");
    return [...texte.matchAll(/<TabsList\b([^>]*)>/g)].map(trouve => ({
      ou: `${path.relative(root, fichier)}:${texte.slice(0, trouve.index).split("\n").length}`,
      classes: [...(trouve[1] ?? "").matchAll(/["'`]([^"'`]*)["'`]/g)].flatMap(chaine => (chaine[1] ?? "").split(/\s+/)),
    }));
  });

  it("le test voit les listes du client", () => {
    expect(listes.length).toBeGreaterThan(100);
  });

  it("ni « h-9 », ni « h-7 », ni « h-[…] » : une hauteur minimale (min-h-…) à la place", () => {
    // Une classe de hauteur, préfixe d'écran compris (« md:h-10 »).
    const fixes = listes.filter(liste => liste.classes.some(classe => /^(?:[a-z0-9-]+:)*h-(\d|\[)/.test(classe)));
    expect(fixes.map(liste => `${liste.ou} — ${liste.classes.join(" ")}`)).toEqual([]);
  });
});
