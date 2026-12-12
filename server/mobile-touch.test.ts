/**
 * La feuille tactile ne s'impose plus à tout le site (lot E, étape 7, point e).
 *
 * `client/src/mobile-touch.css` n'était dans aucune couche : elle l'emportait
 * sur toutes les classes Tailwind, sur tous les écrans. Tout bouton recevait
 * 44 px au moins et 20 px de marge intérieure, tout lien devenait
 * `inline-flex`, tout bouton d'icône `flex` — un `lg:hidden` n'y cachait rien.
 *
 * La règle, depuis l'étape 7 :
 *
 *   - toute la feuille est dans la couche `components` : une classe
 *     utilitaire Tailwind (couche `utilities`) l'emporte toujours ;
 *   - ce qui agrandit ou réarrange un élément pour le doigt n'existe que
 *     sur un écran tactile (`@media (pointer: coarse)`) ;
 *   - seules restent pour tous les écrans les deux règles d'accessibilité,
 *     qui ne dépendent pas du pointeur : le contour de l'élément atteint au
 *     clavier, et le respect de « réduire les animations ».
 *
 * Le garde-fou le vérifie dans Chromium, à la souris et au doigt.
 */
import fs from "node:fs";
import path from "node:path";
import postcss, { type AtRule, type ChildNode, type Rule } from "postcss";
import { describe, expect, it } from "vitest";

const root = path.resolve(import.meta.dirname, "..");
const feuille = postcss.parse(fs.readFileSync(path.join(root, "client", "src", "mobile-touch.css"), "utf8"));

const estAtRule = (noeud: ChildNode | postcss.Container | postcss.Document | undefined, nom: string): noeud is AtRule =>
  noeud !== undefined && noeud.type === "atrule" && (noeud as AtRule).name === nom;

/** Les conditions (`@media`, `@supports`, `@layer`) qui entourent une règle, de la plus proche à la plus lointaine. */
function enveloppes(regle: Rule): string[] {
  const trouvees: string[] = [];
  for (let parent = regle.parent; parent && parent.type !== "root"; parent = parent.parent) {
    if (parent.type === "atrule") trouvees.push(`@${(parent as AtRule).name} ${(parent as AtRule).params}`.trim());
  }
  return trouvees;
}

const regles: Rule[] = [];
feuille.walkRules(regle => {
  // Les étapes d'une animation (`from`, `to`) ne sont pas des règles de style.
  if (!estAtRule(regle.parent, "keyframes")) regles.push(regle);
});

/** Les règles d'accessibilité, valables quel que soit le pointeur. */
const POUR_TOUS_LES_ECRANS = [/^\*:focus-visible$/, /^\*,\s*\*::before,\s*\*::after$/];

describe("lot E, étape 7 : mobile-touch.css", () => {
  it("toute la feuille est dans la couche « components »", () => {
    const hauts = feuille.nodes.filter(noeud => noeud.type !== "comment");
    expect(hauts.map(noeud => (noeud.type === "atrule" ? `@${(noeud as AtRule).name} ${(noeud as AtRule).params}` : noeud.type))).toEqual(["@layer components"]);
    expect(regles.length).toBeGreaterThan(25);
  });

  it("aucune déclaration ne force sa priorité, hors « réduire les animations »", () => {
    const forcees: string[] = [];
    feuille.walkDecls(declaration => {
      const regle = declaration.parent as Rule;
      if (declaration.important && !enveloppes(regle).some(condition => condition.includes("prefers-reduced-motion"))) forcees.push(`${regle.selector} { ${declaration.prop} }`);
    });
    expect(forcees).toEqual([]);
  });

  it("ce qui agrandit ou réarrange pour le doigt ne vaut que sur un écran tactile", () => {
    const horsTactile = regles
      .filter(regle => !enveloppes(regle).some(condition => /@media .*\(pointer:\s*coarse\)/.test(condition)))
      .map(regle => regle.selector.replace(/\s+/g, " "));
    // Hors écran tactile, il ne reste que les deux règles d'accessibilité.
    expect(horsTactile.filter(selecteur => !POUR_TOUS_LES_ECRANS.some(motif => motif.test(selecteur)))).toEqual([]);
    expect(horsTactile).toHaveLength(POUR_TOUS_LES_ECRANS.length);
  });

  it("sur un écran tactile, les cibles gardent leurs 44 px", () => {
    const tactiles = regles.filter(regle => enveloppes(regle).some(condition => /\(pointer:\s*coarse\)/.test(condition)));
    const cible = (selecteur: RegExp) => tactiles.find(regle => selecteur.test(regle.selector));
    for (const selecteur of [/^button,/, /^a$/, /^label:has/]) {
      const regle = cible(selecteur);
      expect(regle, String(selecteur)).toBeDefined();
      expect(regle?.nodes.some(noeud => noeud.type === "decl" && noeud.prop === "min-height" && noeud.value === "44px"), String(selecteur)).toBe(true);
    }
  });

  it("la feuille est chargée après Tailwind, qui fixe l'ordre des couches", () => {
    const main = fs.readFileSync(path.join(root, "client", "src", "main.tsx"), "utf8");
    expect(main.indexOf('import "./index.css"')).toBeGreaterThan(-1);
    expect(main.indexOf('import "./mobile-touch.css"')).toBeGreaterThan(main.indexOf('import "./index.css"'));
  });
});
